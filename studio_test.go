/**
 * [INPUT]: depends on testing, os, path/filepath, and studio.go helpers (sanitizeEntryName, writeFolderFiles, FolderFile)
 * [OUTPUT]: Go unit tests for batch folder export sanitization, collision-free folder creation, and file writing
 * [POS]: root test suite alongside ai_test.go
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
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
