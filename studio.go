/**
 * [INPUT]: depends on mygo (Clipboard, Dialog, Shell, App paths, events), permissionflow, internal/grab, settings.go, ai_llm.go, ai_agents.go, updater.go
 * [OUTPUT]: provides Studio (bound to the page as src/mygo.ts), Delivery, Status, AppInfo, FolderFile, AICompleteRequest/Result, and the Captured event
 * [POS]: the page's only door to the system. The page renders posters; Go copies, saves single posters or batch folders (dialog or direct auto-save), chooses/opens export folders, grabs, stores secrets, runs local CLI/HTTP AI, and updates.
 *        A capture waits in `pending` until the page takes it, so a page still loading misses nothing.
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
	NoticeNoAccess    = "no-access"     // Accessibility is not granted
	NoticePrivate     = "private"       // a password manager is in front
	NoticeEmpty       = "empty"         // nothing is selected and no fresh clipboard content
	NoticeAIEmpty     = "ai-empty"      // neither selection nor clipboard holds text for AI cards
	NoticeOCREmpty    = "ocr-empty"     // area screenshot contained no recognizable text
	NoticeOCRNoScreen = "ocr-no-screen" // macOS Screen Recording permission not granted
	NoticeOCRError    = "ocr-error"     // OCR process returned an error
)

// Delivery is one shortcut press, as the studio receives it.
type Delivery struct {
	Seq           int            `json:"seq"`
	Mode          string         `json:"mode,omitempty"` // "" | "silent" | "ocr" | "basket" | "screenshot" | "ai"
	Capture       grab.Capture   `json:"capture"`
	FromClipboard bool           `json:"fromClipboard,omitempty"`
	BasketItems   []grab.Capture `json:"basketItems,omitempty"`
	OCRPlainText  string         `json:"ocrPlainText,omitempty"`
	IsOCRTable    bool           `json:"isOcrTable,omitempty"`
	Notice        string         `json:"notice"`
	ErrorMessage  string         `json:"errorMessage,omitempty"`
}

// BasketItemPreview is a lightweight summary of one collected item in the Multi-Grab Basket.
type BasketItemPreview struct {
	ID         string `json:"id"`
	Preview    string `json:"preview"`
	SourceApp  string `json:"sourceApp"`
	ImageCount int    `json:"imageCount"`
}

// BasketSnapshot reports the current Multi-Grab Collector Basket state.
type BasketSnapshot struct {
	Count int                 `json:"count"`
	Items []BasketItemPreview `json:"items"`
}

// BasketUpdated tells the page whenever the Multi-Grab Collector Basket changes.
var BasketUpdated = mygo.NewEvent[BasketSnapshot]("basketUpdated")

// Status is what the studio shows about the shortcut and the permission.
type Status struct {
	Shortcut               string `json:"shortcut"`               // an accelerator, as "Alt+Shift+P"
	ShortcutError          string `json:"shortcutError"`          // why the shortcut could not be registered
	Trusted                bool   `json:"trusted"`                // Accessibility is granted
	ScreenRecordingTrusted bool   `json:"screenRecordingTrusted"` // Screen Recording is granted (macOS OCR)
}

// AppInfo exposes read-only runtime metadata to the settings & about panels.
type AppInfo struct {
	Version          string `json:"version"`
	OpenAtLogin      bool   `json:"openAtLogin"`
	UpdaterEnabled   bool   `json:"updaterEnabled"`
	Platform         string `json:"platform"`
	DefaultExportDir string `json:"defaultExportDir"`
}

// AICompleteRequest configures one AI writing, splitting, polishing, or caption generation call.
type AICompleteRequest struct {
	Provider  AIProviderConfig `json:"provider"`
	System    string           `json:"system"`
	User      string           `json:"user"`
	MaxTokens int              `json:"maxTokens,omitempty"`
	StreamID  string           `json:"streamId,omitempty"`
}

// AIStreamEvent delivers incremental text chunks for an in-flight streaming AI request.
type AIStreamEvent struct {
	StreamID string `json:"streamId"`
	Delta    string `json:"delta,omitempty"`
	Done     bool   `json:"done,omitempty"`
	Error    string `json:"error,omitempty"`
}

// AIStream pushes incremental AI generation chunks to the studio page.
var AIStream = mygo.NewEvent[AIStreamEvent]("aiStream")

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
	mu               sync.Mutex
	seq              int
	pending          *Delivery
	shortcut         string
	shortcutErr      string
	aiStreamMu       sync.Mutex
	aiStreams        map[string]context.CancelFunc
	auxShortcuts     []string
	basket        []basketEntry
	lastClipCount int
	hasClipCount  bool
}

type basketEntry struct {
	id      string
	hash    string
	capture grab.Capture
}

const maxBasketItems = 12

func hashCapture(c grab.Capture) string {
	h := sha256.New()
	h.Write([]byte(strings.TrimSpace(c.Text)))
	h.Write([]byte{0})
	h.Write([]byte(strings.TrimSpace(c.HTML)))
	for _, img := range c.Images {
		h.Write([]byte{1})
		if len(img.Data) > 128 {
			h.Write([]byte(img.Data[:128]))
		} else {
			h.Write([]byte(img.Data))
		}
	}
	return hex.EncodeToString(h.Sum(nil))
}

func (s *Studio) basketSnapshotLocked() BasketSnapshot {
	items := make([]BasketItemPreview, 0, len(s.basket))
	for _, e := range s.basket {
		preview := strings.TrimSpace(e.capture.Text)
		if preview == "" && len(e.capture.Images) > 0 {
			preview = fmt.Sprintf("[图片 × %d]", len(e.capture.Images))
		}
		preview = strings.ReplaceAll(preview, "\n", " ")
		runes := []rune(preview)
		if len(runes) > 42 {
			preview = string(runes[:41]) + "…"
		}
		items = append(items, BasketItemPreview{
			ID:         e.id,
			Preview:    preview,
			SourceApp:  e.capture.Source.App,
			ImageCount: len(e.capture.Images),
		})
	}
	return BasketSnapshot{Count: len(items), Items: items}
}

func (s *Studio) emitBasketLocked() BasketSnapshot {
	snap := s.basketSnapshotLocked()
	updateTrayBasketCount(snap.Count)
	if studioWin != nil {
		_ = BasketUpdated.Emit(studioWin, snap)
	}
	return snap
}

func (s *Studio) addToBasket(c grab.Capture) (int, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	h := hashCapture(c)
	for _, e := range s.basket {
		if e.hash == h {
			return len(s.basket), false
		}
	}
	if len(s.basket) >= maxBasketItems {
		s.basket = s.basket[1:]
	}
	s.basket = append(s.basket, basketEntry{
		id:      fmt.Sprintf("b-%d", time.Now().UnixNano()),
		hash:    h,
		capture: c,
	})
	snap := s.emitBasketLocked()
	return snap.Count, true
}

// BasketStatus returns the current collected basket items.
func (s *Studio) BasketStatus() BasketSnapshot {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.basketSnapshotLocked()
}

// RemoveBasketItem deletes one collected item from the basket by ID.
func (s *Studio) RemoveBasketItem(id string) BasketSnapshot {
	s.mu.Lock()
	defer s.mu.Unlock()
	next := s.basket[:0]
	for _, e := range s.basket {
		if e.id != id {
			next = append(next, e)
		}
	}
	s.basket = next
	return s.emitBasketLocked()
}

// ClearBasket empties all collected items in the basket.
func (s *Studio) ClearBasket() BasketSnapshot {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.basket = nil
	return s.emitBasketLocked()
}

// FlushBasketToStudio stitches all basket items into a multi-slide delivery and clears the basket.
func (s *Studio) FlushBasketToStudio() int {
	s.mu.Lock()
	if len(s.basket) == 0 {
		s.mu.Unlock()
		return 0
	}
	items := make([]grab.Capture, 0, len(s.basket))
	for _, e := range s.basket {
		items = append(items, e.capture)
	}
	s.basket = nil
	s.emitBasketLocked()
	s.mu.Unlock()

	s.deliver(Delivery{
		Mode:        "basket",
		BasketItems: items,
		Capture:     items[0],
	})
	showStudio()
	return len(items)
}

// TriggerAreaOCR starts an interactive macOS area screenshot + offline Vision OCR capture.
func (s *Studio) TriggerAreaOCR() {
	captureAreaOCR()
}

// TriggerAreaScreenshot starts an interactive macOS area screenshot framed straight into a silk card (O21).
func (s *Studio) TriggerAreaScreenshot() {
	captureAreaScreenshot()
}

// NotifySilentCopied updates the tray feedback briefly after a headless silent copy completes.
func (s *Studio) NotifySilentCopied(ok bool) {
	pulseTraySilentFeedback(ok)
}

func (s *Studio) registerAuxShortcuts(cfg Settings) map[string]error {
	s.mu.Lock()
	for _, old := range s.auxShortcuts {
		mygo.GlobalShortcut.Unregister(old)
	}
	s.auxShortcuts = nil
	s.mu.Unlock()

	pairs := []struct {
		acc string
		fn  func()
	}{
		{cfg.AIShortcut, captureToAiCards},
		{cfg.SilentShortcut, captureSilentSelection},
		{cfg.OCRShortcut, captureAreaOCR},
		{cfg.BasketShortcut, collectSelectionToBasket},
	}
	var registered []string
	errs := map[string]error{}
	seen := map[string]bool{strings.TrimSpace(cfg.Shortcut): true}
	for _, p := range pairs {
		acc := strings.TrimSpace(p.acc)
		if acc == "" {
			continue
		}
		if seen[acc] {
			errs[acc] = errors.New("快捷键与其他全局快捷键冲突")
			continue
		}
		if err := mygo.GlobalShortcut.Register(acc, p.fn); err != nil {
			errs[acc] = err
			continue
		}
		seen[acc] = true
		registered = append(registered, acc)
	}
	s.mu.Lock()
	s.auxShortcuts = registered
	s.mu.Unlock()
	updateTrayAuxShortcuts(cfg)
	return errs
}

func (s *Studio) queueDelivery(d Delivery) int {
	s.mu.Lock()
	s.seq++
	d.Seq = s.seq
	s.pending = &d
	seq := d.Seq
	s.mu.Unlock()
	return seq
}

func (s *Studio) notifyCaptured(seq int) {
	if studioWin != nil {
		_ = Captured.Emit(studioWin, seq)
	}
}

func (s *Studio) deliver(d Delivery) {
	seq := s.queueDelivery(d)
	s.notifyCaptured(seq)
}

// Take returns the capture that waits for the page, once; nil when none waits.
func (s *Studio) Take() *Delivery {
	s.mu.Lock()
	defer s.mu.Unlock()
	d := s.pending
	s.pending = nil
	return d
}

// Status reports the shortcut and whether Accessibility / Screen Recording are granted.
func (s *Studio) Status() Status {
	s.mu.Lock()
	defer s.mu.Unlock()
	screenOK := true
	if runtime.GOOS == "darwin" {
		screenOK = permissionflow.Allowed(permissionflow.ScreenRecording)
	}
	return Status{
		Shortcut:               s.shortcut,
		ShortcutError:          s.shortcutErr,
		Trusted:                permissionflow.Allowed(permissionflow.Accessibility),
		ScreenRecordingTrusted: screenOK,
	}
}

// GrantScreenRecording opens System Settings at Screen Recording, with Joka ready to enable.
func (s *Studio) GrantScreenRecording(ctx context.Context) (bool, error) {
	if runtime.GOOS != "darwin" {
		return true, nil
	}
	st, err := permissionflow.Request(ctx, permissionflow.ScreenRecording)
	if err == nil && st != permissionflow.Granted {
		st, err = permissionflow.Guide(ctx, permissionflow.ScreenRecording, permissionflow.GuideOptions{Name: "Joka"})
	}
	return st == permissionflow.Granted, err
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

// CopyImage puts a PNG poster on the clipboard and marks its pasteboard changeCount
// as self-authored so pressing the global capture shortcut never re-imports Joka's own export.
func (s *Studio) CopyImage(png []byte) error {
	if err := mygo.Clipboard.WriteImage(png); err != nil {
		return err
	}
	s.markClipboardCountConsumed(grab.ClipboardChangeCount(grab.Default()))
	return nil
}

func (s *Studio) markClipboardCountConsumed(count int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastClipCount = count
	s.hasClipCount = true
}

// consumeFreshClipboard returns true once per distinct pasteboard changeCount so a
// freshly copied clipboard text/HTML/image is auto-imported on shortcut press without repeating stale items.
func (s *Studio) consumeFreshClipboard(count int) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.hasClipCount && s.lastClipCount == count {
		return false
	}
	s.lastClipCount = count
	s.hasClipCount = true
	return true
}

// FolderFile is one rendered image written into a batch-exported folder.
type FolderFile struct {
	Name string `json:"name"`
	Data []byte `json:"data"`
}

func resolveExportDir(s Settings) string {
	if custom := strings.TrimSpace(s.ExportDir); custom != "" {
		return custom
	}
	dir, _ := mygo.App.Path(mygo.PathDownloads)
	return dir
}

func writeUniqueFile(dir, name string, data []byte) (string, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	safeName := sanitizeEntryName(name, "Joka海报.png")
	ext := filepath.Ext(safeName)
	stem := strings.TrimSuffix(safeName, ext)
	if stem == "" {
		stem = "Joka海报"
	}
	for i := 1; i <= 1000; i++ {
		candidateName := stem + ext
		if i > 1 {
			candidateName = fmt.Sprintf("%s-%d%s", stem, i, ext)
		}
		candidate := filepath.Join(dir, candidateName)
		f, err := os.OpenFile(candidate, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
		if err != nil {
			if os.IsExist(err) {
				continue
			}
			return "", err
		}
		_, writeErr := f.Write(data)
		closeErr := f.Close()
		if writeErr != nil {
			return "", writeErr
		}
		if closeErr != nil {
			return "", closeErr
		}
		return candidate, nil
	}
	return "", errors.New("无法生成唯一文件名，请清理导出目录后重试")
}

// SaveImage writes a poster image either directly into the configured default
// folder (when AutoSaveToDefault is enabled) or after asking via the OS save
// panel. It returns the saved file path, or "" when canceled.
func (s *Studio) SaveImage(name string, data []byte) (string, error) {
	cur := loadSettings()
	dir := resolveExportDir(cur)
	safeName := sanitizeEntryName(name, "Joka海报.png")
	var (
		savedPath string
		err       error
	)
	if cur.AutoSaveToDefault && dir != "" {
		savedPath, err = writeUniqueFile(dir, safeName, data)
	} else {
		var path string
		path, err = mygo.Dialog.Save(mygo.SaveDialogOptions{
			Parent:      studioWin,
			DefaultPath: filepath.Join(dir, safeName),
		})
		if err != nil || path == "" {
			return "", err
		}
		if err = os.WriteFile(path, data, 0o644); err != nil {
			return "", err
		}
		savedPath = path
	}
	if err != nil || savedPath == "" {
		return "", err
	}
	if cur.AutoRevealExport {
		mygo.Shell.ShowItemInFolder(savedPath)
	}
	return savedPath, nil
}

func sanitizeEntryName(raw, fallback string) string {
	var b strings.Builder
	for _, r := range raw {
		switch r {
		case '/', '\\', ':', '*', '?', '"', '<', '>', '|', '\x00':
			b.WriteByte('-')
		default:
			if r < 0x20 {
				continue
			}
			b.WriteRune(r)
		}
	}
	cleaned := strings.Trim(b.String(), ".- \t\r\n")
	if cleaned == "" || cleaned == "." || cleaned == ".." {
		return fallback
	}
	return cleaned
}

func writeFolderFiles(parentDir, folderName string, files []FolderFile) (string, error) {
	if len(files) == 0 {
		return "", errors.New("没有可导出的图片")
	}
	cleanFolder := sanitizeEntryName(folderName, "joka-posters")
	var targetDir string
	for i := 1; i <= 1000; i++ {
		candidateName := cleanFolder
		if i > 1 {
			candidateName = fmt.Sprintf("%s-%d", cleanFolder, i)
		}
		candidate := filepath.Join(parentDir, candidateName)
		err := os.Mkdir(candidate, 0o755)
		if err == nil {
			targetDir = candidate
			break
		}
		if !os.IsExist(err) {
			return "", err
		}
	}
	if targetDir == "" {
		return "", errors.New("无法创建导出文件夹，请更换目录后重试")
	}
	for i, f := range files {
		fileName := sanitizeEntryName(f.Name, fmt.Sprintf("poster-%02d.png", i+1))
		if err := os.WriteFile(filepath.Join(targetDir, fileName), f.Data, 0o644); err != nil {
			return "", err
		}
	}
	return targetDir, nil
}

// SaveFolder writes all exported poster images into a newly created subfolder
// without compression — either directly inside the default export folder (when
// AutoSaveToDefault is enabled) or after picking a parent folder. It returns
// the created folder path, or "" when canceled.
func (s *Studio) SaveFolder(folderName string, files []FolderFile) (string, error) {
	if len(files) == 0 {
		return "", errors.New("没有可导出的图片")
	}
	cur := loadSettings()
	dir := resolveExportDir(cur)
	cleanFolder := sanitizeEntryName(folderName, "Joka海报")
	var (
		savedPath string
		err       error
	)
	if cur.AutoSaveToDefault && dir != "" {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return "", err
		}
		savedPath, err = writeFolderFiles(dir, cleanFolder, files)
	} else {
		var chosen []string
		chosen, err = mygo.Dialog.Open(mygo.OpenDialogOptions{
			Parent:            studioWin,
			Title:             "选择导出位置",
			Message:           fmt.Sprintf("将在所选目录下创建文件夹「%s」并保存 %d 张图片", cleanFolder, len(files)),
			ButtonLabel:       "导出到这里",
			DefaultPath:       dir,
			Directory:         true,
			CreateDirectories: true,
		})
		if err != nil || len(chosen) == 0 || chosen[0] == "" {
			return "", err
		}
		savedPath, err = writeFolderFiles(chosen[0], cleanFolder, files)
	}
	if err != nil || savedPath == "" {
		return "", err
	}
	if cur.AutoRevealExport {
		mygo.Shell.ShowItemInFolder(savedPath)
	}
	return savedPath, nil
}

// ChooseExportDir lets the user pick a default directory for saving posters.
func (s *Studio) ChooseExportDir() (string, error) {
	dir := resolveExportDir(loadSettings())
	chosen, err := mygo.Dialog.Open(mygo.OpenDialogOptions{
		Parent:            studioWin,
		Title:             "选择默认导出位置",
		ButtonLabel:       "设为默认位置",
		DefaultPath:       dir,
		Directory:         true,
		CreateDirectories: true,
	})
	if err != nil || len(chosen) == 0 || chosen[0] == "" {
		return "", err
	}
	return chosen[0], nil
}

// OpenFolder opens a folder in Finder/Explorer, defaulting to the configured export directory.
func (s *Studio) OpenFolder(path string) error {
	target := strings.TrimSpace(path)
	if target == "" {
		target = resolveExportDir(loadSettings())
	}
	if target == "" {
		return errors.New("未找到可用的导出目录")
	}
	if err := os.MkdirAll(target, 0o755); err != nil {
		return err
	}
	return mygo.Shell.OpenPath(target)
}

// Reveal shows a saved poster in Finder.
func (s *Studio) Reveal(path string) {
	mygo.Shell.ShowItemInFolder(path)
}

// HideWindow hides the studio window back to the menu bar tray (and updates macOS Dock policy).
func (s *Studio) HideWindow() {
	hideStudio()
}

// AppInfo reports version, login item, updater capability, OS platform, and default downloads dir.
func (s *Studio) AppInfo() AppInfo {
	downloadsDir, _ := mygo.App.Path(mygo.PathDownloads)
	return AppInfo{
		Version:          currentAppVersion(),
		OpenAtLogin:      mygo.App.OpenAtLogin(),
		UpdaterEnabled:   mygo.Updater.Enabled(),
		Platform:         runtime.GOOS,
		DefaultExportDir: downloadsDir,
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

func boolVal(v *bool, fallback bool) bool {
	if v == nil {
		return fallback
	}
	return *v
}

// SaveSettings persists settings, applies proxy/Dock/update policy changes, and updates the global shortcut if changed.
func (s *Studio) SaveSettings(next Settings) (Settings, error) {
	prev := loadSettings()
	next = normalizeSettings(next)
	if next.Shortcut != prev.Shortcut {
		if err := s.registerShortcut(next.Shortcut); err != nil {
			return prev, err
		}
	}
	auxChanged := next.AIShortcut != prev.AIShortcut ||
		next.SilentShortcut != prev.SilentShortcut ||
		next.OCRShortcut != prev.OCRShortcut ||
		next.BasketShortcut != prev.BasketShortcut ||
		next.Shortcut != prev.Shortcut
	if auxChanged {
		errs := s.registerAuxShortcuts(next)
		if next.AIShortcut != prev.AIShortcut {
			if err := errs[strings.TrimSpace(next.AIShortcut)]; err != nil {
				s.registerAuxShortcuts(prev)
				return prev, err
			}
		}
	}
	if err := saveSettings(next); err != nil {
		return prev, err
	}
	syncUpdaterProxy(next.Proxy)
	if next.DockMode != prev.DockMode {
		applyDockMode(next.DockMode)
	}
	if boolVal(next.AutoCheckUpdate, true) &&
		(!boolVal(prev.AutoCheckUpdate, true) ||
			(boolVal(next.AutoDownloadUpdate, true) && !boolVal(prev.AutoDownloadUpdate, true))) {
		notifyUpdateSettingsChanged()
	}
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

// DetectLocalServers probes standard loopback ports for running OpenAI-compatible local inference frameworks (LM Studio, oMLX, vLLM, llama.cpp, MLX, Ollama, Jan, etc.).
func (s *Studio) DetectLocalServers(ctx context.Context) []FoundLocalServer {
	return detectLocalServers(ctx)
}

// ProbeLocalServer probes a user-specified loopback port or URL for an OpenAI-compatible local inference server and returns its loaded model list.
func (s *Studio) ProbeLocalServer(ctx context.Context, target, apiKey string) (FoundLocalServer, error) {
	return probeLocalServer(ctx, target, apiKey)
}

// CancelAIStream aborts an in-flight streaming AI request by its StreamID.
func (s *Studio) CancelAIStream(streamID string) {
	id := strings.TrimSpace(streamID)
	if id == "" {
		return
	}
	s.aiStreamMu.Lock()
	cancel := s.aiStreams[id]
	delete(s.aiStreams, id)
	s.aiStreamMu.Unlock()
	if cancel != nil {
		cancel()
	}
}

// AIComplete runs a prompt against a configured HTTP provider or local CLI agent.
// When req.StreamID is non-empty, text deltas are pushed incrementally via AIStream events and the request can be cancelled via CancelAIStream.
func (s *Studio) AIComplete(ctx context.Context, req AICompleteRequest) (AICompleteResult, error) {
	started := time.Now()
	settings := loadSettings()
	streamID := strings.TrimSpace(req.StreamID)
	isCLI := req.Provider.Protocol == "cli" || strings.HasPrefix(req.Provider.ID, "cli-")

	if streamID != "" {
		streamCtx, cancel := context.WithCancel(ctx)
		s.aiStreamMu.Lock()
		if s.aiStreams == nil {
			s.aiStreams = make(map[string]context.CancelFunc)
		}
		if prev := s.aiStreams[streamID]; prev != nil {
			prev()
		}
		s.aiStreams[streamID] = cancel
		s.aiStreamMu.Unlock()

		defer func() {
			cancel()
			s.aiStreamMu.Lock()
			delete(s.aiStreams, streamID)
			s.aiStreamMu.Unlock()
		}()

		emitStream := func(ev AIStreamEvent) {
			if studioWin != nil {
				AIStream.Emit(studioWin, ev)
			}
		}
		coalescer := newStreamCoalescer(func(chunk string) {
			emitStream(AIStreamEvent{
				StreamID: streamID,
				Delta:    chunk,
			})
		})

		var (
			text string
			err  error
		)
		if isCLI {
			kind := strings.TrimPrefix(req.Provider.ID, "cli-")
			text, err = runLocalAgentStream(streamCtx, kind, req.Provider.Model, req.System, req.User, settings.Proxy, coalescer.Push)
		} else {
			text, err = completeHTTPStream(streamCtx, req.Provider, getAPIKey(req.Provider.ID), req.System, req.User, settings.Proxy, req.MaxTokens, coalescer.Push)
		}
		coalescer.Flush()
		if err != nil {
			emitStream(AIStreamEvent{
				StreamID: streamID,
				Done:     true,
				Error:    err.Error(),
			})
			return AICompleteResult{}, err
		}
		emitStream(AIStreamEvent{
			StreamID: streamID,
			Done:     true,
		})
		return AICompleteResult{
			Text:      text,
			LatencyMs: time.Since(started).Milliseconds(),
		}, nil
	}

	var (
		text string
		err  error
	)
	if isCLI {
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

const maxRemoteImageBytes = 12 * 1024 * 1024

// FetchImage downloads an HTTP(S) image on behalf of the page so selected web images
// bypass WKWebView CORS / hotlink restrictions and never taint Canvas exports.
func (s *Studio) FetchImage(ctx context.Context, rawURL, referer string) (grab.CapturedImage, error) {
	trimmed := strings.TrimSpace(rawURL)
	parsed, err := url.Parse(trimmed)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return grab.CapturedImage{}, errors.New("仅支持 http/https 图片地址")
	}
	settings := loadSettings()
	client := newHTTPClient(settings.Proxy, 12*time.Second)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, trimmed, nil)
	if err != nil {
		return grab.CapturedImage{}, err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15")
	req.Header.Set("Accept", "image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8")
	if ref := strings.TrimSpace(referer); ref != "" {
		if refURL, rErr := url.Parse(ref); rErr == nil && (refURL.Scheme == "http" || refURL.Scheme == "https") {
			req.Header.Set("Referer", ref)
		}
	}
	resp, err := client.Do(req)
	if err != nil {
		return grab.CapturedImage{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return grab.CapturedImage{}, fmt.Errorf("图片下载失败（HTTP %d）", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxRemoteImageBytes+1))
	if err != nil {
		return grab.CapturedImage{}, err
	}
	if len(body) == 0 {
		return grab.CapturedImage{}, errors.New("图片内容为空")
	}
	if len(body) > maxRemoteImageBytes {
		return grab.CapturedImage{}, errors.New("图片体积超过 12MB 限制")
	}
	mime := strings.TrimSpace(strings.Split(resp.Header.Get("Content-Type"), ";")[0])
	if !strings.HasPrefix(mime, "image/") {
		detected := http.DetectContentType(body)
		if strings.HasPrefix(detected, "image/") {
			mime = detected
		} else {
			return grab.CapturedImage{}, fmt.Errorf("目标内容不是有效图片（%s）", detected)
		}
	}
	return grab.CapturedImage{
		MimeType: mime,
		Data:     base64.StdEncoding.EncodeToString(body),
	}, nil
}
