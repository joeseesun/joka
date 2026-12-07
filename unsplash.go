/**
 * [INPUT]: depends on context, encoding/base64, encoding/json, errors, fmt, io, net/http, net/url, strings, time, internal/grab, settings.go, ai_llm.go
 * [OUTPUT]: provides UnsplashPhoto, UnsplashStatus, Studio.GetUnsplashStatus, Studio.SaveUnsplashConfig, Studio.SearchUnsplash, Studio.DownloadUnsplashPhoto
 * [POS]: Go-side Unsplash stock photo search & download backend (ported from qiaomu-cover-design unsplash.ts) using macOS Keychain & configured proxy without CORS limits
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/joeseesun/joka/internal/grab"
)

const (
	unsplashDefaultBase = "https://api.unsplash.com"
	unsplashUTM         = "utm_source=joka_poster_studio&utm_medium=referral"
	unsplashProviderID  = "unsplash"
	maxUnsplashImgBytes = 14 * 1024 * 1024
)

// UnsplashPhoto represents one searchable photo result from Unsplash.
type UnsplashPhoto struct {
	ID        string `json:"id"`
	Thumb     string `json:"thumb"`
	Regular   string `json:"regular"`
	Width     int    `json:"width"`
	Height    int    `json:"height"`
	Author    string `json:"author"`
	AuthorURL string `json:"authorUrl"`
	Page      string `json:"page"`
	Download  string `json:"download"`
	Color     string `json:"color"`
	Alt       string `json:"alt"`
}

// UnsplashStatus reports whether an Unsplash key or proxy is configured.
type UnsplashStatus struct {
	Configured bool   `json:"configured"`
	HasKey     bool   `json:"hasKey"`
	Proxy      string `json:"proxy"`
}

func resolveUnsplashSource() (baseURL, key, proxy string) {
	cfg := loadSettings()
	proxy = strings.TrimRight(strings.TrimSpace(cfg.UnsplashProxy), "/")
	key = getAPIKey(unsplashProviderID)
	if proxy != "" {
		return proxy, key, proxy
	}
	return unsplashDefaultBase, key, ""
}

// GetUnsplashStatus returns whether Unsplash search is ready to use.
func (s *Studio) GetUnsplashStatus() UnsplashStatus {
	_, key, proxy := resolveUnsplashSource()
	hasKey := key != ""
	return UnsplashStatus{
		Configured: hasKey || proxy != "",
		HasKey:     hasKey,
		Proxy:      proxy,
	}
}

// SaveUnsplashConfig stores the optional Access Key in the OS Keychain and optional proxy in settings.json.
func (s *Studio) SaveUnsplashConfig(key string, clearKey bool, proxy string) (UnsplashStatus, error) {
	if clearKey {
		if err := setAPIKey(unsplashProviderID, ""); err != nil {
			return s.GetUnsplashStatus(), err
		}
	} else if trimmedKey := strings.TrimSpace(key); trimmedKey != "" {
		if err := setAPIKey(unsplashProviderID, trimmedKey); err != nil {
			return s.GetUnsplashStatus(), err
		}
	}

	cur := loadSettings()
	cur.UnsplashProxy = strings.TrimRight(strings.TrimSpace(proxy), "/")
	if err := saveSettings(cur); err != nil {
		return s.GetUnsplashStatus(), err
	}
	return s.GetUnsplashStatus(), nil
}

type rawUnsplashPhoto struct {
	ID             string `json:"id"`
	Width          int    `json:"width"`
	Height         int    `json:"height"`
	Color          string `json:"color"`
	AltDescription string `json:"alt_description"`
	Description    string `json:"description"`
	URLs           struct {
		Small   string `json:"small"`
		Regular string `json:"regular"`
	} `json:"urls"`
	User struct {
		Name  string `json:"name"`
		Links struct {
			HTML string `json:"html"`
		} `json:"links"`
	} `json:"user"`
	Links struct {
		HTML             string `json:"html"`
		DownloadLocation string `json:"download_location"`
	} `json:"links"`
}

// SearchUnsplash searches Unsplash photos (or fetches popular photos when query is empty).
func (s *Studio) SearchUnsplash(ctx context.Context, query string, page int) ([]UnsplashPhoto, error) {
	baseURL, key, proxy := resolveUnsplashSource()
	if key == "" && proxy == "" {
		return nil, errors.New("请先配置免费的 Unsplash Access Key 或代理地址")
	}
	if page < 1 {
		page = 1
	}

	q := strings.TrimSpace(query)
	var endpoint string
	if q != "" {
		endpoint = fmt.Sprintf("%s/search/photos?query=%s&per_page=24&page=%d", baseURL, url.QueryEscape(q), page)
	} else {
		endpoint = fmt.Sprintf("%s/photos?per_page=24&page=%d&order_by=popular", baseURL, page)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	if proxy == "" && key != "" {
		req.Header.Set("Authorization", "Client-ID "+key)
		req.Header.Set("Accept-Version", "v1")
	}

	client := newHTTPClient(loadSettings().Proxy, 18*time.Second)
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("连接 Unsplash 失败：%w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusUnauthorized {
		return nil, errors.New("Unsplash Access Key 无效，请检查后重新保存")
	}
	if resp.StatusCode == http.StatusForbidden || resp.StatusCode == http.StatusTooManyRequests {
		return nil, errors.New("Unsplash 接口请求已达每小时上限，请稍后再试")
	}
	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("Unsplash 接口返回 HTTP %d", resp.StatusCode)
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, 4*1024*1024))
	if err != nil {
		return nil, err
	}

	var rows []rawUnsplashPhoto
	if q != "" {
		var wrapped struct {
			Results []rawUnsplashPhoto `json:"results"`
		}
		if err := json.Unmarshal(body, &wrapped); err != nil {
			return nil, fmt.Errorf("解析 Unsplash 结果失败：%w", err)
		}
		rows = wrapped.Results
	} else {
		if err := json.Unmarshal(body, &rows); err != nil {
			return nil, fmt.Errorf("解析 Unsplash 精选失败：%w", err)
		}
	}

	out := make([]UnsplashPhoto, 0, len(rows))
	for _, r := range rows {
		if r.URLs.Small == "" || r.URLs.Regular == "" {
			continue
		}
		color := r.Color
		if color == "" {
			color = "#E5E7EB"
		}
		alt := strings.TrimSpace(r.AltDescription)
		if alt == "" {
			alt = strings.TrimSpace(r.Description)
		}
		out = append(out, UnsplashPhoto{
			ID:        r.ID,
			Thumb:     r.URLs.Small,
			Regular:   r.URLs.Regular,
			Width:     r.Width,
			Height:    r.Height,
			Author:    r.User.Name,
			AuthorURL: r.User.Links.HTML + "?" + unsplashUTM,
			Page:      r.Links.HTML + "?" + unsplashUTM,
			Download:  r.Links.DownloadLocation,
			Color:     color,
			Alt:       alt,
		})
	}
	return out, nil
}

// DownloadUnsplashPhoto downloads the 1080px regular image and pings Unsplash's download endpoint per API terms.
func (s *Studio) DownloadUnsplashPhoto(ctx context.Context, photo UnsplashPhoto) (grab.CapturedImage, error) {
	if strings.TrimSpace(photo.Regular) == "" {
		return grab.CapturedImage{}, errors.New("图片链接无效")
	}
	parsed, err := url.Parse(photo.Regular)
	if err != nil || (parsed.Scheme != "https" && parsed.Scheme != "http") {
		return grab.CapturedImage{}, errors.New("不支持的图片链接协议")
	}

	client := newHTTPClient(loadSettings().Proxy, 25*time.Second)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, photo.Regular, nil)
	if err != nil {
		return grab.CapturedImage{}, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return grab.CapturedImage{}, fmt.Errorf("下载 Unsplash 图片失败：%w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return grab.CapturedImage{}, fmt.Errorf("下载图片返回 HTTP %d", resp.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, maxUnsplashImgBytes))
	if err != nil || len(raw) == 0 {
		return grab.CapturedImage{}, errors.New("读取图片内容失败")
	}

	// Best-effort download attribution ping per Unsplash API guidelines
	if dl := strings.TrimSpace(photo.Download); dl != "" {
		baseURL, key, proxy := resolveUnsplashSource()
		pingURL := dl
		if proxy != "" {
			pingURL = strings.Replace(dl, unsplashDefaultBase, baseURL, 1)
		}
		go func() {
			pingCtx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
			defer cancel()
			pingReq, pErr := http.NewRequestWithContext(pingCtx, http.MethodGet, pingURL, nil)
			if pErr != nil {
				return
			}
			if proxy == "" && key != "" {
				pingReq.Header.Set("Authorization", "Client-ID "+key)
				pingReq.Header.Set("Accept-Version", "v1")
			}
			pingResp, pErr := client.Do(pingReq)
			if pErr == nil && pingResp != nil {
				_ = pingResp.Body.Close()
			}
		}()
	}

	mime := resp.Header.Get("Content-Type")
	if idx := strings.Index(mime, ";"); idx != -1 {
		mime = strings.TrimSpace(mime[:idx])
	}
	if !strings.HasPrefix(mime, "image/") {
		mime = "image/jpeg"
	}
	alt := strings.TrimSpace(photo.Alt)
	if alt == "" && photo.Author != "" {
		alt = "Photo by " + photo.Author
	}
	return grab.CapturedImage{
		MimeType: mime,
		Data:     base64.StdEncoding.EncodeToString(raw),
		Alt:      alt,
	}, nil
}
