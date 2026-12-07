/**
 * [INPUT]: depends on context, crypto/sha256, encoding/base64, encoding/hex, errors, fmt, io, net/http, net/url, os, path/filepath, strings, time, and loadSettings/newHTTPClient
 * [OUTPUT]: provides CachedFontAsset and (*Studio).FetchCachedFont for durable disk-cached online font CSS & WOFF2/TTF retrieval under UserCacheDir/Joka/fonts
 * [POS]: Go-side offline font cache helper in package main; once an online font slice is fetched, subsequent offline sessions load it straight from disk
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const maxCachedFontBytes = 28 * 1024 * 1024

// CachedFontAsset returns a base64-encoded font file or CSS stylesheet retrieved from local disk cache or network.
type CachedFontAsset struct {
	Data      string `json:"data"`
	MimeType  string `json:"mimeType"`
	FromCache bool   `json:"fromCache"`
}

func fontCacheDir() (string, error) {
	base, err := os.UserCacheDir()
	if err != nil || strings.TrimSpace(base) == "" {
		base = os.TempDir()
	}
	dir := filepath.Join(base, "Joka", "fonts")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	return dir, nil
}

func fontCacheKey(rawURL string) (string, string) {
	sum := sha256.Sum256([]byte(rawURL))
	hash := hex.EncodeToString(sum[:16])
	lower := strings.ToLower(rawURL)
	if idx := strings.IndexAny(lower, "?#"); idx >= 0 {
		lower = lower[:idx]
	}
	switch {
	case strings.HasSuffix(lower, ".css"):
		return hash + ".css", "text/css; charset=utf-8"
	case strings.HasSuffix(lower, ".woff2"):
		return hash + ".woff2", "font/woff2"
	case strings.HasSuffix(lower, ".woff"):
		return hash + ".woff", "font/woff"
	case strings.HasSuffix(lower, ".otf"):
		return hash + ".otf", "font/otf"
	case strings.HasSuffix(lower, ".ttf"):
		return hash + ".ttf", "font/ttf"
	default:
		return hash + ".bin", "application/octet-stream"
	}
}

// FetchCachedFont loads a remote font CSS/WOFF2/TTF asset from durable local cache if present,
// or downloads it (respecting proxy settings) and persists it to ~/Library/Caches/Joka/fonts/.
func (s *Studio) FetchCachedFont(ctx context.Context, rawURL string) (CachedFontAsset, error) {
	trimmed := strings.TrimSpace(rawURL)
	parsed, err := url.Parse(trimmed)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return CachedFontAsset{}, errors.New("仅支持 http/https 字体资源地址")
	}

	dir, dirErr := fontCacheDir()
	filename, defaultMime := fontCacheKey(trimmed)
	cachePath := ""
	if dirErr == nil {
		cachePath = filepath.Join(dir, filename)
		if cached, rErr := os.ReadFile(cachePath); rErr == nil && len(cached) > 0 {
			return CachedFontAsset{
				Data:      base64.StdEncoding.EncodeToString(cached),
				MimeType:  defaultMime,
				FromCache: true,
			}, nil
		}
	}

	settings := loadSettings()
	client := newHTTPClient(settings.Proxy, 18*time.Second)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, trimmed, nil)
	if err != nil {
		return CachedFontAsset{}, err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15")
	req.Header.Set("Accept", "text/css,font/woff2,font/ttf,application/octet-stream,*/*;q=0.8")

	resp, err := client.Do(req)
	if err != nil {
		return CachedFontAsset{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return CachedFontAsset{}, fmt.Errorf("字体资源下载失败（HTTP %d）", resp.StatusCode)
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, maxCachedFontBytes+1))
	if err != nil {
		return CachedFontAsset{}, err
	}
	if len(body) == 0 || len(body) > maxCachedFontBytes {
		return CachedFontAsset{}, errors.New("字体资源为空或超出体积限制")
	}

	mimeType := strings.TrimSpace(resp.Header.Get("Content-Type"))
	if mimeType == "" {
		mimeType = defaultMime
	}

	if cachePath != "" {
		tmp := cachePath + ".tmp"
		if wErr := os.WriteFile(tmp, body, 0o644); wErr == nil {
			if rErr := os.Rename(tmp, cachePath); rErr != nil {
				_ = os.Remove(tmp)
			}
		}
	}

	return CachedFontAsset{
		Data:      base64.StdEncoding.EncodeToString(body),
		MimeType:  mimeType,
		FromCache: false,
	}, nil
}
