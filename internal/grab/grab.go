/**
 * [INPUT]: depends on the System interface, which darwin.go implements with purego and other.go stubs
 * [OUTPUT]: exports Capture, CapturedImage, Source, System, Grab, ReadClipboardContent, ReadClipboardImages, ClipboardChangeCount, ErrPrivate, ErrNoAccess, CleanTitle
 * [POS]: the capture policy of internal/grab. It decides when to read Accessibility, when to send ⌘C for text/HTML/images, and when to read pre-copied clipboard text/HTML/images.
 *        It holds no platform code, so grab_test.go drives it with a fake System.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package grab

import (
	"errors"
	"regexp"
	"runtime"
	"strings"
	"time"
)

// ============================================================
// 数据：一次划词的结果与它的来源
// ============================================================

// Source is the frontmost app at the moment the shortcut fired.
type Source struct {
	App      string `json:"app"`
	BundleID string `json:"bundleId"`
	Title    string `json:"title"` // the focused window's title, cleaned of the browser's name
	URL      string `json:"url"`   // the page's address, for browsers that tell it
	Own      bool   `json:"-"`     // Joka itself is in front: there is nothing to grab
}

// CapturedImage is one image captured from the clipboard or a selected image file.
type CapturedImage struct {
	MimeType string `json:"mimeType"`
	Data     string `json:"data"` // base64-encoded image bytes
	Alt      string `json:"alt,omitempty"`
}

// Capture is the selection of the frontmost app, as the studio receives it.
type Capture struct {
	Text   string          `json:"text"`
	HTML   string          `json:"html"`             // rich selection from browsers, Mail and Notes; the page turns it into Markdown
	Images []CapturedImage `json:"images,omitempty"` // clipboard bitmap images or selected Finder image files
	Source Source          `json:"source"`
}

// IsEmpty reports whether the capture carries no usable text, HTML, or image payload.
func (c Capture) IsEmpty() bool {
	return strings.TrimSpace(c.Text) == "" && strings.TrimSpace(c.HTML) == "" && len(c.Images) == 0
}

// ErrPrivate means the frontmost app is a password manager. Joka never reads it.
var ErrPrivate = errors.New("grab: the frontmost app is private")

// ErrNoAccess means the app lacks the Accessibility permission. Without it
// macOS drops synthetic key presses and hides other apps' selections.
var ErrNoAccess = errors.New("grab: Accessibility permission is missing")

// ============================================================
// 平台接口：darwin.go 用 purego 实现，测试用假实现
// ============================================================

// Clip is a snapshot of the clipboard to put back after a synthetic copy.
// Restore puts it back; Discard frees it when the clipboard never changed.
type Clip interface {
	Restore()
	Discard()
}

// System is what Grab needs from the operating system.
type System interface {
	Begin() (end func()) // an autorelease scope for the calls that follow, on this thread
	Trusted() bool
	Frontmost() Source
	SelectedText() (text string, ok bool) // ok is false when Accessibility can't tell
	WaitModifiersUp(max time.Duration)
	ChangeCount() int
	Backup() Clip
	SendCopy()
	ReadClipboard() (text, html string, images []CapturedImage)
}

// ============================================================
// 策略：先读辅助功能，富文本或图文来源再发 ⌘C，读完恢复剪贴板
// ============================================================

// browserApps are web browsers whose AXWebArea carries the active page URL.
var browserApps = map[string]bool{
	"com.apple.Safari": true, "com.apple.SafariTechnologyPreview": true,
	"com.google.Chrome": true, "com.google.Chrome.canary": true, "org.chromium.Chromium": true,
	"company.thebrowser.Browser": true, "company.thebrowser.dia": true,
	"com.microsoft.edgemac": true, "com.brave.Browser": true, "com.vivaldi.Vivaldi": true,
	"org.mozilla.firefox": true, "com.operasoftware.Opera": true, "app.zen-browser.zen": true,
}

// richApps answer ⌘C with HTML (bold, lists, links, images) or embedded image data.
var richApps = map[string]bool{
	"com.apple.Safari": true, "com.apple.SafariTechnologyPreview": true,
	"com.google.Chrome": true, "com.google.Chrome.canary": true, "org.chromium.Chromium": true,
	"company.thebrowser.Browser": true, "company.thebrowser.dia": true,
	"com.microsoft.edgemac": true, "com.brave.Browser": true, "com.vivaldi.Vivaldi": true,
	"org.mozilla.firefox": true, "com.operasoftware.Opera": true, "app.zen-browser.zen": true,
	"com.apple.mail": true, "com.apple.Notes": true, "md.obsidian": true, "notion.id": true,
	"com.electron.lark": true, "com.bytedance.lark": true, "com.larksuite.larkApp": true,
	"com.tencent.xinWeChat": true, "abnerworks.Typora": true, "net.shinyfrog.bear": true,
	"com.lukilabs.lukiapp": true, "com.tinyspeck.slackmacgap": true, "com.hnc.Discord": true,
	"ru.keepcoder.Telegram": true,
}

// mediaApps commonly select images or image files with no AXSelectedText.
var mediaApps = map[string]bool{
	"com.apple.finder": true, "com.apple.Preview": true, "com.apple.Photos": true,
	"com.tencent.xinWeChat": true, "com.electron.lark": true, "com.bytedance.lark": true,
	"com.larksuite.larkApp": true,
}

// privateApps are password managers: Joka never sends them ⌘C.
var privateApps = map[string]bool{
	"com.1password.1password": true, "com.agilebits.onepassword7": true,
	"com.apple.keychainaccess": true, "com.apple.Passwords": true,
	"com.bitwarden.desktop": true, "com.lastpass.LastPass": true, "com.dashlane.Dashlane": true,
}

// IsBrowser reports whether bundleID belongs to a web browser.
func IsBrowser(bundleID string) bool {
	return browserApps[bundleID]
}

const (
	copyTimeout  = 450 * time.Millisecond // apps that never answer ⌘C give up here
	pollInterval = 15 * time.Millisecond
	settleDelay  = 30 * time.Millisecond // some apps write the pasteboard's types in steps
	modifierWait = 600 * time.Millisecond
)

// Grab reads the selection of the frontmost app. It blocks for up to half a
// second: call it on a goroutine, never on the main thread.
func Grab(sys System) (Capture, error) {
	// AppKit's autorelease pools belong to a thread: keep the goroutine on one.
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	defer sys.Begin()()

	src := sys.Frontmost()
	if src.Own {
		return Capture{Source: src}, nil
	}
	if privateApps[src.BundleID] {
		return Capture{Source: src}, ErrPrivate
	}
	if !sys.Trusted() {
		return Capture{Source: src}, ErrNoAccess
	}
	ax, axOK := sys.SelectedText()
	// Accessibility answered and nothing is selected: leave the clipboard alone
	// (except media/file apps where images or files can be selected without AXSelectedText).
	if axOK && strings.TrimSpace(ax) == "" && !mediaApps[src.BundleID] {
		return Capture{Source: src}, nil
	}
	if axOK && strings.TrimSpace(ax) != "" && !richApps[src.BundleID] {
		return Capture{Text: ax, Source: src}, nil
	}

	// Wait until the user releases capture modifiers (e.g. ⌥⌘): a ⌘C sent while held would misfire.
	sys.WaitModifiersUp(modifierWait)
	before := sys.ChangeCount()
	clip := sys.Backup()
	sys.SendCopy()
	c := Capture{Source: src}
	if waitChange(sys, before) {
		time.Sleep(settleDelay)
		c.Text, c.HTML, c.Images = sys.ReadClipboard()
		clip.Restore()
	} else {
		clip.Discard()
	}
	if strings.TrimSpace(c.Text) == "" && len(c.Images) == 0 && axOK && strings.TrimSpace(ax) != "" {
		c.Text, c.HTML = ax, ""
	}
	return c, nil
}

// ReadClipboardContent reads text, HTML, and images currently on the system clipboard
// without sending ⌘C. Callers use it as a fallback when no selection is active, or for
// clipboard-driven workflows such as one-key AI card generation.
func ReadClipboardContent(sys System) (Capture, int) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	defer sys.Begin()()

	count := sys.ChangeCount()
	text, html, images := sys.ReadClipboard()
	return Capture{
		Text:   text,
		HTML:   html,
		Images: images,
	}, count
}

// ReadClipboardImages reads any image currently on the system clipboard without sending ⌘C.
// Kept for callers that only care about image payloads.
func ReadClipboardImages(sys System) ([]CapturedImage, int) {
	c, count := ReadClipboardContent(sys)
	return c.Images, count
}

// ClipboardChangeCount returns the current OS pasteboard change count without reading payloads.
func ClipboardChangeCount(sys System) int {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	defer sys.Begin()()

	return sys.ChangeCount()
}

func waitChange(sys System, before int) bool {
	deadline := time.Now().Add(copyTimeout)
	for time.Now().Before(deadline) {
		if sys.ChangeCount() != before {
			return true
		}
		time.Sleep(pollInterval)
	}
	return false
}

// ============================================================
// 标题清洗："页面 - Google Chrome - 个人" → "页面"
// ============================================================

var browserSuffix = regexp.MustCompile(` [-—–] (Google Chrome|Microsoft Edge|Mozilla Firefox|Brave|Vivaldi|Opera|Safari|Arc)( [-—–] .*)?$`)

// CleanTitle drops the app's name that browsers append to a window title.
func CleanTitle(title, app string) string {
	t := strings.TrimSpace(title)
	for _, sep := range []string{" - ", " — ", " – "} {
		t = strings.TrimSuffix(t, sep+app)
	}
	return strings.TrimSpace(browserSuffix.ReplaceAllString(t, ""))
}
