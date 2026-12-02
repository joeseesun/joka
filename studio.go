/**
 * [INPUT]: depends on mygo (Clipboard, Dialog, Shell, App paths, events), permissionflow, internal/grab, settings.go, ai_llm.go, ai_agents.go, updater.go
 * [OUTPUT]: provides Studio (bound to the page as src/mygo.ts), Delivery, Status, AppInfo, AICompleteRequest/Result, and the Captured event
 * [POS]: the page's only door to the system. The page renders posters; Go copies, saves, grabs, stores secrets, runs local CLI/HTTP AI, and updates.
 *        A capture waits in `pending` until the page takes it, so a page still loading misses nothing.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"context"
	"errors"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/plugins/permissionflow"

	"github.com/joeseesun/joka/internal/grab"
)

// Notices explain why a capture holds no text.
const (
	NoticeNoAccess = "no-access" // Accessibility is not granted
	NoticePrivate  = "private"   // a password manager is in front
	NoticeEmpty    = "empty"     // nothing is selected
)

// Delivery is one shortcut press, as the studio receives it.
type Delivery struct {
	Seq     int          `json:"seq"`
	Capture grab.Capture `json:"capture"`
	Notice  string       `json:"notice"`
}

// Status is what the studio shows about the shortcut and the permission.
type Status struct {
	Shortcut      string `json:"shortcut"`      // an accelerator, as "Alt+Shift+P"
	ShortcutError string `json:"shortcutError"` // why the shortcut could not be registered
	Trusted       bool   `json:"trusted"`       // Accessibility is granted
}

// AppInfo exposes read-only runtime metadata to the settings & about panels.
type AppInfo struct {
	Version        string `json:"version"`
	OpenAtLogin    bool   `json:"openAtLogin"`
	UpdaterEnabled bool   `json:"updaterEnabled"`
	Platform       string `json:"platform"`
}

// AICompleteRequest configures one AI writing, splitting, polishing, or caption generation call.
type AICompleteRequest struct {
	Provider  AIProviderConfig `json:"provider"`
	System    string           `json:"system"`
	User      string           `json:"user"`
	MaxTokens int              `json:"maxTokens,omitempty"`
}

// AICompleteResult returns the generated text and elapsed latency in milliseconds.
type AICompleteResult struct {
	Text      string `json:"text"`
	LatencyMs int64  `json:"latencyMs"`
}

// AITestResult verifies a provider or local CLI connection.
type AITestResult struct {
	OK        bool   `json:"ok"`
	Reply     string `json:"reply,omitempty"`
	Error     string `json:"error,omitempty"`
	LatencyMs int64  `json:"latencyMs"`
}

// Captured tells the page a new Delivery waits: it calls Studio.Take.
var Captured = mygo.NewEvent[int]("captured")

// Studio is the API of the poster studio page.
type Studio struct {
	mu          sync.Mutex
	seq         int
	pending     *Delivery
	shortcut    string
	shortcutErr string
}

func (s *Studio) deliver(d Delivery) {
	s.mu.Lock()
	s.seq++
	d.Seq = s.seq
	s.pending = &d
	s.mu.Unlock()
	if studioWin != nil {
		_ = Captured.Emit(studioWin, d.Seq)
	}
}

// Take returns the capture that waits for the page, once; nil when none waits.
func (s *Studio) Take() *Delivery {
	s.mu.Lock()
	defer s.mu.Unlock()
	d := s.pending
	s.pending = nil
	return d
}

// Status reports the shortcut and whether Accessibility is granted.
func (s *Studio) Status() Status {
	s.mu.Lock()
	defer s.mu.Unlock()
	return Status{Shortcut: s.shortcut, ShortcutError: s.shortcutErr, Trusted: permissionflow.Allowed(permissionflow.Accessibility)}
}

// SetShortcut replaces the global shortcut and remembers it.
func (s *Studio) SetShortcut(accelerator string) (Status, error) {
	accelerator = strings.TrimSpace(accelerator)
	if accelerator == "" {
		return s.Status(), errors.New("快捷键不能为空")
	}
	if err := s.registerShortcut(accelerator); err != nil {
		return s.Status(), err
	}
	cur := loadSettings()
	cur.Shortcut = accelerator
	if err := saveSettings(cur); err != nil {
		return s.Status(), err
	}
	return s.Status(), nil
}

// registerShortcut swaps the old shortcut for accelerator; the old one stays on failure.
func (s *Studio) registerShortcut(accelerator string) error {
	s.mu.Lock()
	old := s.shortcut
	s.mu.Unlock()
	if old == accelerator && mygo.GlobalShortcut.IsRegistered(old) {
		return nil
	}
	err := mygo.GlobalShortcut.Register(accelerator, captureSelection)
	s.mu.Lock()
	defer s.mu.Unlock()
	if err != nil {
		s.shortcutErr = err.Error()
		return err
	}
	if old != "" && old != accelerator {
		mygo.GlobalShortcut.Unregister(old)
	}
	s.shortcut, s.shortcutErr = accelerator, ""
	updateTrayShortcut(accelerator)
	return nil
}

// GrantAccess opens System Settings at Accessibility, with Joka ready to drag
// into the list, and waits until the user grants it.
func (s *Studio) GrantAccess(ctx context.Context) (bool, error) {
	st, err := permissionflow.Request(ctx, permissionflow.Accessibility)
	if err == nil && st != permissionflow.Granted {
		st, err = permissionflow.Guide(ctx, permissionflow.Accessibility, permissionflow.GuideOptions{Name: "Joka"})
	}
	return st == permissionflow.Granted, err
}

// CopyImage puts a PNG poster on the clipboard.
func (s *Studio) CopyImage(png []byte) error {
	return mygo.Clipboard.WriteImage(png)
}

// SaveImage asks where to save a poster and writes it there. It returns the
// path, or "" when the user cancels.
func (s *Studio) SaveImage(name string, data []byte) (string, error) {
	dir, _ := mygo.App.Path(mygo.PathDownloads)
	path, err := mygo.Dialog.Save(mygo.SaveDialogOptions{
		Parent:      studioWin,
		DefaultPath: filepath.Join(dir, filepath.Base(name)),
	})
	if err != nil || path == "" {
		return "", err
	}
	return path, os.WriteFile(path, data, 0o644)
}

// Reveal shows a saved poster in Finder.
func (s *Studio) Reveal(path string) {
	mygo.Shell.ShowItemInFolder(path)
}

// HideWindow hides the studio window back to the menu bar tray.
func (s *Studio) HideWindow() {
	if studioWin != nil {
		studioWin.Hide()
	}
}

// AppInfo reports version, login item, updater capability, and OS platform.
func (s *Studio) AppInfo() AppInfo {
	ver := strings.TrimSpace(mygo.App.Version())
	if ver == "" {
		ver = "0.2.1"
	}
	return AppInfo{
		Version:        ver,
		OpenAtLogin:    mygo.App.OpenAtLogin(),
		UpdaterEnabled: mygo.Updater.Enabled(),
		Platform:       runtime.GOOS,
	}
}

// SetOpenAtLogin updates whether Joka opens automatically when signing in.
func (s *Studio) SetOpenAtLogin(enabled bool) (bool, error) {
	if err := mygo.App.SetOpenAtLogin(enabled); err != nil {
		msg := err.Error()
		if strings.Contains(msg, "Login Items") {
			return mygo.App.OpenAtLogin(), errors.New("请在「系统设置 → 通用 → 登录项」中允许 Joka 开机启动")
		}
		if strings.Contains(msg, "app bundle") {
			return mygo.App.OpenAtLogin(), errors.New("仅正式安装的 Joka.app 支持设置开机自动启动")
		}
		return mygo.App.OpenAtLogin(), err
	}
	return mygo.App.OpenAtLogin(), nil
}

// OpenExternal opens an HTTP(S) URL in the system default browser.
func (s *Studio) OpenExternal(rawURL string) error {
	u, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") {
		return errors.New("仅支持打开 http/https 链接")
	}
	return mygo.Shell.OpenExternal(u.String())
}

// GetSettings returns the current Go-side settings.
func (s *Studio) GetSettings() Settings {
	return loadSettings()
}

// SaveSettings persists settings, applies proxy changes, and updates the global shortcut if changed.
func (s *Studio) SaveSettings(next Settings) (Settings, error) {
	prev := loadSettings()
	next = normalizeSettings(next)
	if next.Shortcut != prev.Shortcut {
		if err := s.registerShortcut(next.Shortcut); err != nil {
			return prev, err
		}
	}
	if err := saveSettings(next); err != nil {
		return prev, err
	}
	syncUpdaterProxy(next.Proxy)
	return next, nil
}

// HasAPIKey checks whether an API key exists in Keychain or environment for providerID.
func (s *Studio) HasAPIKey(providerID string) bool {
	return hasAPIKey(providerID)
}

// HasAPIKeys checks key presence for a batch of provider IDs in one IPC call.
func (s *Studio) HasAPIKeys(providerIDs []string) map[string]bool {
	out := make(map[string]bool, len(providerIDs))
	for _, id := range providerIDs {
		out[id] = hasAPIKey(id)
	}
	return out
}

// SetAPIKey stores or deletes an API key in the OS Keychain / Credential Manager.
func (s *Studio) SetAPIKey(providerID, key string) error {
	return setAPIKey(providerID, key)
}

// ListProviderModels fetches available model IDs from an OpenAI/Anthropic compatible endpoint.
func (s *Studio) ListProviderModels(ctx context.Context, cfg AIProviderConfig) ([]string, error) {
	settings := loadSettings()
	return listProviderModels(ctx, cfg, getAPIKey(cfg.ID), settings.Proxy)
}

// DetectAgents scans the machine for installed local AI CLI tools and their login states.
func (s *Studio) DetectAgents(ctx context.Context) []FoundAgent {
	return detectLocalAgents(ctx)
}

// AIComplete runs a prompt against a configured HTTP provider or local CLI agent.
func (s *Studio) AIComplete(ctx context.Context, req AICompleteRequest) (AICompleteResult, error) {
	started := time.Now()
	settings := loadSettings()
	var (
		text string
		err  error
	)
	if req.Provider.Protocol == "cli" || strings.HasPrefix(req.Provider.ID, "cli-") {
		kind := strings.TrimPrefix(req.Provider.ID, "cli-")
		text, err = runLocalAgent(ctx, kind, req.Provider.Model, req.System, req.User, settings.Proxy)
	} else {
		text, err = completeHTTP(ctx, req.Provider, getAPIKey(req.Provider.ID), req.System, req.User, settings.Proxy, req.MaxTokens)
	}
	if err != nil {
		return AICompleteResult{}, err
	}
	return AICompleteResult{
		Text:      text,
		LatencyMs: time.Since(started).Milliseconds(),
	}, nil
}

// AITest performs a quick ping check against an HTTP provider or local CLI agent.
func (s *Studio) AITest(ctx context.Context, cfg AIProviderConfig) AITestResult {
	started := time.Now()
	res, err := s.AIComplete(ctx, AICompleteRequest{
		Provider:  cfg,
		System:    "Reply with one short word only.",
		User:      "ping",
		MaxTokens: 64,
	})
	elapsed := time.Since(started).Milliseconds()
	if err != nil {
		return AITestResult{OK: false, Error: err.Error(), LatencyMs: elapsed}
	}
	reply := strings.TrimSpace(res.Text)
	if len(reply) > 36 {
		reply = reply[:36]
	}
	return AITestResult{OK: true, Reply: reply, LatencyMs: elapsed}
}
