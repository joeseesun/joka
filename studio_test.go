/**
 * [INPUT]: depends on testing, os, path/filepath, studio.go helpers (sanitizeEntryName, writeFolderFiles, FolderFile), settings.go helpers (DockMode*, normalizeDockMode, dockVisibleFor, normalizeSettings, defaultSettings), and updater.go helpers (shouldSkipBackgroundUpdate)
 * [OUTPUT]: Go unit tests for batch folder export sanitization, collision-free folder creation, file writing, macOS Dock mode policy normalization, and background updater skip/staging rules
 * [POS]: root test suite alongside ai_test.go
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"context"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestSanitizeEntryName(t *testing.T) {
	cases := []struct {
		raw      string
		fallback string
		want     string
	}{
		{"我的海报-2026-12-02", "fallback", "我的海报-2026-12-02"},
		{"../evil.png", "poster-01.png", "evil.png"},
		{"a/b\\c:d*e?f\"g<h>i|j.png", "poster-01.png", "a-b-c-d-e-f-g-h-i-j.png"},
		{"   ...   ", "joka-posters", "joka-posters"},
		{"..", "joka-posters", "joka-posters"},
		{"", "joka-posters", "joka-posters"},
	}
	for _, tc := range cases {
		if got := sanitizeEntryName(tc.raw, tc.fallback); got != tc.want {
			t.Errorf("sanitizeEntryName(%q, %q) = %q, want %q", tc.raw, tc.fallback, got, tc.want)
		}
	}
}

func TestWriteFolderFiles(t *testing.T) {
	parent := t.TempDir()

	if _, err := writeFolderFiles(parent, "empty", nil); err == nil {
		t.Fatal("expected error when files is empty")
	}

	files := []FolderFile{
		{Name: "slide-01.png", Data: []byte("png-1")},
		{Name: "../nested/slide-02.png", Data: []byte("png-2")},
	}
	dir1, err := writeFolderFiles(parent, "demo-2slides", files)
	if err != nil {
		t.Fatalf("first writeFolderFiles failed: %v", err)
	}
	if filepath.Base(dir1) != "demo-2slides" {
		t.Fatalf("unexpected first folder name: %q", dir1)
	}

	got1, err := os.ReadFile(filepath.Join(dir1, "slide-01.png"))
	if err != nil || string(got1) != "png-1" {
		t.Fatalf("unexpected slide-01.png: %q, err=%v", string(got1), err)
	}
	got2, err := os.ReadFile(filepath.Join(dir1, "nested-slide-02.png"))
	if err != nil || string(got2) != "png-2" {
		t.Fatalf("unexpected sanitized slide-02.png: %q, err=%v", string(got2), err)
	}

	// Second export with the same folder name must auto-suffix without overwriting dir1.
	dir2, err := writeFolderFiles(parent, "demo-2slides", []FolderFile{
		{Name: "slide-01.png", Data: []byte("png-new")},
	})
	if err != nil {
		t.Fatalf("second writeFolderFiles failed: %v", err)
	}
	if filepath.Base(dir2) != "demo-2slides-2" {
		t.Fatalf("expected demo-2slides-2, got %q", dir2)
	}
	got1After, err := os.ReadFile(filepath.Join(dir1, "slide-01.png"))
	if err != nil || string(got1After) != "png-1" {
		t.Fatalf("first folder was modified: %q, err=%v", string(got1After), err)
	}
	gotNew, err := os.ReadFile(filepath.Join(dir2, "slide-01.png"))
	if err != nil || string(gotNew) != "png-new" {
		t.Fatalf("unexpected second folder file: %q, err=%v", string(gotNew), err)
	}
}

func TestWriteUniqueFile(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "exports")
	p1, err := writeUniqueFile(dir, "全局体检-2026-12-02.png", []byte("first"))
	if err != nil {
		t.Fatalf("first writeUniqueFile failed: %v", err)
	}
	if filepath.Base(p1) != "全局体检-2026-12-02.png" {
		t.Fatalf("unexpected first file path: %q", p1)
	}
	p2, err := writeUniqueFile(dir, "全局体检-2026-12-02.png", []byte("second"))
	if err != nil {
		t.Fatalf("second writeUniqueFile failed: %v", err)
	}
	if filepath.Base(p2) != "全局体检-2026-12-02-2.png" {
		t.Fatalf("unexpected second file path: %q", p2)
	}
	b1, _ := os.ReadFile(p1)
	b2, _ := os.ReadFile(p2)
	if string(b1) != "first" || string(b2) != "second" {
		t.Fatalf("unexpected file contents: %q / %q", string(b1), string(b2))
	}
	p3, err := writeUniqueFile(dir, "../nested/evil.png", []byte("safe"))
	if err != nil {
		t.Fatalf("sanitized writeUniqueFile failed: %v", err)
	}
	if filepath.Dir(p3) != dir || filepath.Base(p3) != "nested-evil.png" {
		t.Fatalf("expected file inside export dir, got %q", p3)
	}
}

func TestNormalizeExportSettings(t *testing.T) {
	s := normalizeSettings(Settings{
		ExportDir:         "  /tmp/joka-out  ",
		AutoSaveToDefault: true,
		AutoRevealExport:  true,
	})
	if s.ExportDir != "/tmp/joka-out" {
		t.Fatalf("expected trimmed ExportDir, got %q", s.ExportDir)
	}
	if !s.AutoSaveToDefault || !s.AutoRevealExport {
		t.Fatal("expected AutoSaveToDefault and AutoRevealExport to stay true")
	}
	def := defaultSettings()
	if def.AutoSaveToDefault || def.AutoRevealExport {
		t.Fatal("expected default AutoSaveToDefault and AutoRevealExport to be false")
	}
}

func TestNormalizeDockModeAndVisibility(t *testing.T) {
	if def := defaultSettings(); def.DockMode != DockModeAuto {
		t.Fatalf("expected default DockMode %q, got %q", DockModeAuto, def.DockMode)
	}

	normCases := []struct {
		raw  string
		want string
	}{
		{"", DockModeAuto},
		{"  auto ", DockModeAuto},
		{"AUTO", DockModeAuto},
		{"always", DockModeAlways},
		{"  Always ", DockModeAlways},
		{"never", DockModeNever},
		{" NEVER\t", DockModeNever},
		{"unknown", DockModeAuto},
	}
	for _, tc := range normCases {
		if got := normalizeDockMode(tc.raw); got != tc.want {
			t.Errorf("normalizeDockMode(%q) = %q, want %q", tc.raw, got, tc.want)
		}
	}

	visCases := []struct {
		mode          string
		studioVisible bool
		want          bool
	}{
		{DockModeAuto, false, false},
		{DockModeAuto, true, true},
		{DockModeAlways, false, true},
		{DockModeAlways, true, true},
		{DockModeNever, false, false},
		{DockModeNever, true, false},
	}
	for _, tc := range visCases {
		if got := dockVisibleFor(tc.mode, tc.studioVisible); got != tc.want {
			t.Errorf("dockVisibleFor(%q, %v) = %v, want %v", tc.mode, tc.studioVisible, got, tc.want)
		}
	}

	if got := normalizeSettings(Settings{DockMode: "  ALWAYS "}).DockMode; got != DockModeAlways {
		t.Fatalf("expected normalizeSettings to preserve explicit DockMode, got %q", got)
	}
	if got := normalizeSettings(Settings{DockMode: "bogus"}).DockMode; got != DockModeAuto {
		t.Fatalf("expected normalizeSettings to default invalid DockMode to %q, got %q", DockModeAuto, got)
	}
}

func TestNormalizeUpdateSettings(t *testing.T) {
	def := defaultSettings()
	if def.AutoCheckUpdate == nil || !*def.AutoCheckUpdate {
		t.Fatal("expected default AutoCheckUpdate to be true")
	}
	if def.AutoDownloadUpdate == nil || !*def.AutoDownloadUpdate {
		t.Fatal("expected default AutoDownloadUpdate to be true")
	}

	s := normalizeSettings(Settings{
		AutoCheckUpdate:    boolPtr(false),
		AutoDownloadUpdate: boolPtr(false),
		SkippedVersion:     "  0.5.1  ",
		LastSeenVersion:    "  0.5.0\n",
	})
	if s.AutoCheckUpdate == nil || *s.AutoCheckUpdate {
		t.Fatal("expected explicit false AutoCheckUpdate to be preserved")
	}
	if s.AutoDownloadUpdate == nil || *s.AutoDownloadUpdate {
		t.Fatal("expected explicit false AutoDownloadUpdate to be preserved")
	}
	if s.SkippedVersion != "0.5.1" || s.LastSeenVersion != "0.5.0" {
		t.Fatalf("expected trimmed versions, got skipped=%q lastSeen=%q", s.SkippedVersion, s.LastSeenVersion)
	}

	empty := normalizeSettings(Settings{})
	if empty.AutoCheckUpdate == nil || !*empty.AutoCheckUpdate {
		t.Fatal("expected nil AutoCheckUpdate to normalize to true")
	}
	if empty.AutoDownloadUpdate == nil || !*empty.AutoDownloadUpdate {
		t.Fatal("expected nil AutoDownloadUpdate to normalize to true")
	}
}

func TestShouldSkipBackgroundUpdate(t *testing.T) {
	cases := []struct {
		latest      string
		skipped     string
		staged      string
		wantSkip    bool
		wantStaged  bool
	}{
		{"0.6.0", "", "", false, false},
		{"0.6.0", "0.6.0", "", true, false},
		{" 0.6.0 ", "0.6.0", "0.6.0", true, true},
		{"0.6.1", "0.6.0", "", false, false},
		{"0.6.1", "", "0.6.0", false, false},
		{"", "0.6.0", "0.6.0", false, false},
	}
	for _, tc := range cases {
		skip, staged := shouldSkipBackgroundUpdate(tc.latest, tc.skipped, tc.staged)
		if skip != tc.wantSkip || staged != tc.wantStaged {
			t.Errorf("shouldSkipBackgroundUpdate(%q, %q, %q) = (%v, %v), want (%v, %v)",
				tc.latest, tc.skipped, tc.staged, skip, staged, tc.wantSkip, tc.wantStaged)
		}
	}
}

func TestStudioFetchImage(t *testing.T) {
	pngBytes, _ := base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=")
	var gotReferer string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotReferer = r.Header.Get("Referer")
		if r.URL.Path == "/ok.png" {
			w.Header().Set("Content-Type", "image/png")
			_, _ = w.Write(pngBytes)
			return
		}
		w.Header().Set("Content-Type", "text/html")
		_, _ = w.Write([]byte("<html>not an image</html>"))
	}))
	defer srv.Close()

	s := &Studio{}
	img, err := s.FetchImage(context.Background(), srv.URL+"/ok.png", "https://example.com/post")
	if err != nil {
		t.Fatalf("FetchImage failed: %v", err)
	}
	if img.MimeType != "image/png" || img.Data == "" {
		t.Fatalf("unexpected image payload: %+v", img)
	}
	if gotReferer != "https://example.com/post" {
		t.Fatalf("expected Referer forwarded, got %q", gotReferer)
	}

	if _, err := s.FetchImage(context.Background(), srv.URL+"/html", ""); err == nil {
		t.Fatal("expected non-image HTML response to be rejected")
	}
	if _, err := s.FetchImage(context.Background(), "file:///etc/passwd", ""); err == nil {
		t.Fatal("expected file:// scheme to be rejected")
	}
}

func TestStudioFetchCachedFontAndCapturedImageMode(t *testing.T) {
	if got := normalizeCapturedImageMode(""); got != CapturedImageModeFloating {
		t.Fatalf("expected default floating mode, got %q", got)
	}
	if got := normalizeCapturedImageMode("backdrop"); got != CapturedImageModeBackdrop {
		t.Fatalf("expected backdrop mode, got %q", got)
	}
	if got := normalizeCapturedImageMode("hero"); got != CapturedImageModeHero {
		t.Fatalf("expected hero mode, got %q", got)
	}

	hits := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits++
		w.Header().Set("Content-Type", "text/css; charset=utf-8")
		_, _ = w.Write([]byte("@font-face{font-family:'Test';src:url('./a.woff2');}"))
	}))
	defer srv.Close()

	s := &Studio{}
	first, err := s.FetchCachedFont(context.Background(), srv.URL+"/test-cache.css")
	if err != nil {
		t.Fatalf("first FetchCachedFont failed: %v", err)
	}
	if first.FromCache || first.Data == "" || hits != 1 {
		t.Fatalf("expected network fetch on miss, got fromCache=%v hits=%d", first.FromCache, hits)
	}

	second, err := s.FetchCachedFont(context.Background(), srv.URL+"/test-cache.css")
	if err != nil {
		t.Fatalf("second FetchCachedFont failed: %v", err)
	}
	if !second.FromCache || second.Data != first.Data || hits != 1 {
		t.Fatalf("expected disk cache hit without network call, got fromCache=%v hits=%d", second.FromCache, hits)
	}
}

func TestNormalizeSettingsAIShortcutAndConsumeFreshClipboard(t *testing.T) {
	cfg := normalizeSettings(Settings{})
	if cfg.Shortcut != DefaultShortcut {
		t.Fatalf("Shortcut = %q, want %q", cfg.Shortcut, DefaultShortcut)
	}
	if cfg.AIShortcut != DefaultAIShortcut {
		t.Fatalf("AIShortcut = %q, want %q", cfg.AIShortcut, DefaultAIShortcut)
	}

	s := &Studio{}
	if !s.consumeFreshClipboard(10) {
		t.Fatalf("first clipboard changeCount should be fresh")
	}
	if s.consumeFreshClipboard(10) {
		t.Fatalf("repeated clipboard changeCount should not be consumed twice")
	}
	if !s.consumeFreshClipboard(11) {
		t.Fatalf("new clipboard changeCount should be fresh")
	}
	s.markClipboardCountConsumed(12)
	if s.consumeFreshClipboard(12) {
		t.Fatalf("self-authored clipboard changeCount should be skipped")
	}
}
