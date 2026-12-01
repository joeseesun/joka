/**
 * [INPUT]: depends on mygo.App.Path (the user data directory) and encoding/json
 * [OUTPUT]: provides Settings, loadSettings, saveSettings, DefaultShortcut
 * [POS]: the Go-side settings file (settings.json in Application Support/Joka).
 *        Only what Go needs before the page loads lives here; poster styles stay in the page's storage.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"encoding/json"
	"log"
	"os"
	"path/filepath"

	"github.com/egoist/mygo"
)

// DefaultShortcut is InkCard's shortcut, which leaves Jot's ⌘⇧J/⌘⇧K free.
const DefaultShortcut = "Alt+Shift+P"

// Settings are the preferences Go reads at launch.
type Settings struct {
	Shortcut string `json:"shortcut"`
}

func settingsPath() string {
	dir, err := mygo.App.Path(mygo.PathUserData)
	if err != nil {
		return ""
	}
	return filepath.Join(dir, "settings.json")
}

func loadSettings() Settings {
	s := Settings{Shortcut: DefaultShortcut}
	if b, err := os.ReadFile(settingsPath()); err == nil {
		_ = json.Unmarshal(b, &s)
	}
	if s.Shortcut == "" {
		s.Shortcut = DefaultShortcut
	}
	return s
}

func saveSettings(s Settings) {
	b, _ := json.MarshalIndent(s, "", "  ")
	if err := os.WriteFile(settingsPath(), b, 0o644); err != nil {
		log.Print("settings: ", err)
	}
}
