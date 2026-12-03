/**
 * [INPUT]: depends on mygo.App.Path, encoding/json, os, path/filepath, sync
 * [OUTPUT]: provides Settings, AIProviderConfig, loadSettings, saveSettings, DefaultShortcut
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

// DefaultShortcut is Joka's global capture accelerator, leaving ⌘⇧J/⌘⇧K free.
const DefaultShortcut = "Alt+Shift+P"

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
	Shortcut          string                      `json:"shortcut"`
	ActiveProvider    string                      `json:"activeProvider,omitempty"`
	ActiveModel       string                      `json:"activeModel,omitempty"`
	ModelChosen       bool                        `json:"modelChosen,omitempty"`
	AutoPicked        string                      `json:"autoPicked,omitempty"`
	Providers         map[string]AIProviderConfig `json:"providers,omitempty"`
	Proxy             string                      `json:"proxy,omitempty"`
	AutoCheckUpdate   *bool                       `json:"autoCheckUpdate,omitempty"`
	ExportDir         string                      `json:"exportDir,omitempty"`
	AutoSaveToDefault bool                        `json:"autoSaveToDefault,omitempty"`
	AutoRevealExport  bool                        `json:"autoRevealExport,omitempty"`
}

var settingsMu sync.Mutex

func boolPtr(v bool) *bool {
	return &v
}

func defaultSettings() Settings {
	return Settings{
		Shortcut:        DefaultShortcut,
		AutoCheckUpdate: boolPtr(true),
		Providers:       map[string]AIProviderConfig{},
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
	if s.AutoCheckUpdate == nil {
		s.AutoCheckUpdate = boolPtr(true)
	}
	if s.Providers == nil {
		s.Providers = map[string]AIProviderConfig{}
	}
	s.Proxy = strings.TrimSpace(s.Proxy)
	s.ActiveProvider = strings.TrimSpace(s.ActiveProvider)
	s.ActiveModel = strings.TrimSpace(s.ActiveModel)
	s.AutoPicked = strings.TrimSpace(s.AutoPicked)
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
