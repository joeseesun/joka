/**
 * [INPUT]: depends on mygo.App.Path, encoding/json, os, path/filepath, strings, sync
 * [OUTPUT]: provides Settings, AIProviderConfig, DockMode constants, normalizeDockMode, dockVisibleFor, loadSettings, saveSettings, DefaultShortcut
 * [POS]: the Go-side settings file (settings.json in Application Support/Joka).
 *        API keys never enter settings.json; they live in mygo.Secrets (Keychain / Credential Manager).
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"encoding/json"
	"log"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/egoist/mygo"
)

// DefaultShortcut is Joka's global capture accelerator (⌥⌘P on macOS).
const (
	DefaultShortcut       = "Alt+CmdOrCtrl+P"
	DefaultAIShortcut     = "Alt+CmdOrCtrl+G"
	DefaultSilentShortcut = "Alt+Shift+CmdOrCtrl+P"
	DefaultOCRShortcut    = "Alt+Shift+CmdOrCtrl+S"
	DefaultBasketShortcut = "Alt+CmdOrCtrl+A"
)

// macOS Dock 图标显示策略。
const (
	DockModeAuto   = "auto"   // 仅在工作室窗口打开时显示在程序坞
	DockModeAlways = "always" // 始终常驻程序坞与菜单栏
	DockModeNever  = "never"  // 仅菜单栏模式，全程不进程序坞
)

// 快捷抓图（选中图片按全局快捷键）进入画布时的默认放置方式。
const (
	CapturedImageModeFloating = "floating" // 默认：自由浮动图（不覆盖现有排版）
	CapturedImageModeHero     = "hero"     // 设为顶部配图
	CapturedImageModeBackdrop = "backdrop" // 铺为全幅画布背景（置于编辑框背后）
)

// AIProviderConfig stores one AI provider or local CLI endpoint configuration without secrets.
type AIProviderConfig struct {
	ID       string   `json:"id"`
	Name     string   `json:"name"`
	Group    string   `json:"group"`    // "cli" | "provider" | "relay" | "local"
	Protocol string   `json:"protocol"` // "cli" | "openai" | "anthropic"
	BaseURL  string   `json:"baseUrl"`
	Model    string   `json:"model"`
	Models   []string `json:"models,omitempty"`
	NeedsKey bool     `json:"needsKey"`
	KeyURL   string   `json:"keyUrl,omitempty"`
}

// Settings are the Go-side studio preferences persisted in Application Support/Joka/settings.json.
type Settings struct {
	Shortcut           string                      `json:"shortcut"`
	AIShortcut         string                      `json:"aiShortcut,omitempty"`
	SilentShortcut     string                      `json:"silentShortcut,omitempty"`
	OCRShortcut        string                      `json:"ocrShortcut,omitempty"`
	BasketShortcut     string                      `json:"basketShortcut,omitempty"`
	DockMode           string                      `json:"dockMode,omitempty"`
	ActiveProvider     string                      `json:"activeProvider,omitempty"`
	ActiveModel        string                      `json:"activeModel,omitempty"`
	ModelChosen        bool                        `json:"modelChosen,omitempty"`
	AutoPicked         string                      `json:"autoPicked,omitempty"`
	Providers          map[string]AIProviderConfig `json:"providers,omitempty"`
	Proxy              string                      `json:"proxy,omitempty"`
	AutoCheckUpdate    *bool                       `json:"autoCheckUpdate,omitempty"`
	AutoDownloadUpdate *bool                       `json:"autoDownloadUpdate,omitempty"`
	SkippedVersion     string                      `json:"skippedVersion,omitempty"`
	LastSeenVersion    string                      `json:"lastSeenVersion,omitempty"`
	ExportDir          string                      `json:"exportDir,omitempty"`
	AutoSaveToDefault  bool                        `json:"autoSaveToDefault,omitempty"`
	AutoRevealExport   bool                        `json:"autoRevealExport,omitempty"`
	UnsplashProxy      string                      `json:"unsplashProxy,omitempty"`
	CapturedImageMode  string                      `json:"capturedImageMode,omitempty"`
}

var settingsMu sync.Mutex

func boolPtr(v bool) *bool {
	return &v
}

func defaultSettings() Settings {
	return Settings{
		Shortcut:           DefaultShortcut,
		AIShortcut:         DefaultAIShortcut,
		SilentShortcut:     DefaultSilentShortcut,
		OCRShortcut:        DefaultOCRShortcut,
		BasketShortcut:     DefaultBasketShortcut,
		DockMode:           DockModeAuto,
		CapturedImageMode:  CapturedImageModeFloating,
		AutoCheckUpdate:    boolPtr(true),
		AutoDownloadUpdate: boolPtr(true),
		Providers:          map[string]AIProviderConfig{},
	}
}

func normalizeDockMode(mode string) string {
	switch strings.ToLower(strings.TrimSpace(mode)) {
	case DockModeAlways:
		return DockModeAlways
	case DockModeNever:
		return DockModeNever
	default:
		return DockModeAuto
	}
}

func normalizeCapturedImageMode(mode string) string {
	switch strings.ToLower(strings.TrimSpace(mode)) {
	case CapturedImageModeHero:
		return CapturedImageModeHero
	case CapturedImageModeBackdrop:
		return CapturedImageModeBackdrop
	default:
		return CapturedImageModeFloating
	}
}

func dockVisibleFor(mode string, studioVisible bool) bool {
	switch normalizeDockMode(mode) {
	case DockModeAlways:
		return true
	case DockModeNever:
		return false
	default:
		return studioVisible
	}
}

func settingsPath() string {
	dir, err := mygo.App.Path(mygo.PathUserData)
	if err != nil {
		return ""
	}
	return filepath.Join(dir, "settings.json")
}

func normalizeSettings(s Settings) Settings {
	if strings.TrimSpace(s.Shortcut) == "" {
		s.Shortcut = DefaultShortcut
	}
	if strings.TrimSpace(s.AIShortcut) == "" {
		s.AIShortcut = DefaultAIShortcut
	}
	if strings.TrimSpace(s.SilentShortcut) == "" {
		s.SilentShortcut = DefaultSilentShortcut
	}
	if strings.TrimSpace(s.OCRShortcut) == "" {
		s.OCRShortcut = DefaultOCRShortcut
	}
	if strings.TrimSpace(s.BasketShortcut) == "" {
		s.BasketShortcut = DefaultBasketShortcut
	}
	s.DockMode = normalizeDockMode(s.DockMode)
	s.CapturedImageMode = normalizeCapturedImageMode(s.CapturedImageMode)
	if s.AutoCheckUpdate == nil {
		s.AutoCheckUpdate = boolPtr(true)
	}
	if s.AutoDownloadUpdate == nil {
		s.AutoDownloadUpdate = boolPtr(true)
	}
	if s.Providers == nil {
		s.Providers = map[string]AIProviderConfig{}
	}
	s.Proxy = strings.TrimSpace(s.Proxy)
	s.ActiveProvider = strings.TrimSpace(s.ActiveProvider)
	s.ActiveModel = strings.TrimSpace(s.ActiveModel)
	s.AutoPicked = strings.TrimSpace(s.AutoPicked)
	s.SkippedVersion = strings.TrimSpace(s.SkippedVersion)
	s.LastSeenVersion = strings.TrimSpace(s.LastSeenVersion)
	s.ExportDir = strings.TrimSpace(s.ExportDir)
	return s
}

func loadSettings() Settings {
	settingsMu.Lock()
	defer settingsMu.Unlock()
	s := defaultSettings()
	path := settingsPath()
	if path == "" {
		return s
	}
	if b, err := os.ReadFile(path); err == nil {
		_ = json.Unmarshal(b, &s)
	}
	return normalizeSettings(s)
}

func saveSettings(s Settings) error {
	settingsMu.Lock()
	defer settingsMu.Unlock()
	path := settingsPath()
	if path == "" {
		return nil
	}
	s = normalizeSettings(s)
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		log.Print("settings mkdir: ", err)
		return err
	}
	b, err := json.MarshalIndent(s, "", "  ")
	if err != nil {
		return err
	}
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		log.Print("settings write: ", err)
		return err
	}
	if err := os.Rename(tmp, path); err != nil {
		_ = os.Remove(tmp)
		return os.WriteFile(path, b, 0o600)
	}
	return nil
}
