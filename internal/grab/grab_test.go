/**
 * [INPUT]: depends on Grab, CleanTitle and the System interface from grab.go
 * [OUTPUT]: provides unit tests of the capture policy, with a fake System
 * [POS]: the test of internal/grab. It runs without a window and without macOS permissions.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package grab

import (
	"errors"
	"testing"
	"time"
)

type fakeClip struct{ restored *bool }

func (c fakeClip) Restore() { *c.restored = true }
func (c fakeClip) Discard() {}

type fake struct {
	src        Source
	trusted    bool
	ax         string
	axOK       bool
	copyText   string
	copyHTML   string
	copyImages []CapturedImage
	answers    bool // the app answers ⌘C
	count      int
	copies     int
	restored   bool
}

func (f *fake) Begin() func()                 { return func() {} }
func (f *fake) Trusted() bool                 { return f.trusted }
func (f *fake) Frontmost() Source             { return f.src }
func (f *fake) SelectedText() (string, bool)  { return f.ax, f.axOK }
func (f *fake) WaitModifiersUp(time.Duration) {}
func (f *fake) ChangeCount() int              { return f.count }
func (f *fake) Backup() Clip                  { return fakeClip{&f.restored} }
func (f *fake) ReadClipboard() (string, string, []CapturedImage) {
	return f.copyText, f.copyHTML, f.copyImages
}
func (f *fake) SendCopy() {
	f.copies++
	if f.answers {
		f.count++
	}
}

func TestPlainAppUsesAccessibility(t *testing.T) {
	f := &fake{src: Source{BundleID: "com.apple.TextEdit"}, trusted: true, ax: "好句子", axOK: true}
	c, err := Grab(f)
	if err != nil || c.Text != "好句子" || f.copies != 0 {
		t.Fatalf("got %+v %v, copies %d", c, err, f.copies)
	}
}

func TestEmptySelectionLeavesClipboard(t *testing.T) {
	f := &fake{src: Source{BundleID: "com.google.Chrome"}, trusted: true, ax: " ", axOK: true}
	c, _ := Grab(f)
	if c.Text != "" || f.copies != 0 {
		t.Fatalf("got %+v, copies %d", c, f.copies)
	}
}

func TestBrowserCopiesHTMLAndRestores(t *testing.T) {
	f := &fake{src: Source{BundleID: "com.google.Chrome"}, trusted: true, ax: "a", axOK: true,
		answers: true, copyText: "a", copyHTML: "<b>a</b>"}
	c, _ := Grab(f)
	if c.HTML != "<b>a</b>" || !f.restored {
		t.Fatalf("got %+v, restored %v", c, f.restored)
	}
}

func TestUnansweredCopyFallsBackToAccessibility(t *testing.T) {
	f := &fake{src: Source{BundleID: "com.apple.Safari"}, trusted: true, ax: "慢", axOK: true}
	c, _ := Grab(f)
	if c.Text != "慢" || f.restored {
		t.Fatalf("got %+v, restored %v", c, f.restored)
	}
}

func TestNoAccessibilityAnswerSendsCopy(t *testing.T) {
	f := &fake{src: Source{BundleID: "com.tinyspeck.slackmacgap"}, trusted: true,
		answers: true, copyText: "from slack"}
	c, _ := Grab(f)
	if c.Text != "from slack" || f.copies != 1 {
		t.Fatalf("got %+v, copies %d", c, f.copies)
	}
}

func TestFinderImageSelectionCopiesImagesEvenWithEmptyAX(t *testing.T) {
	f := &fake{
		src:        Source{BundleID: "com.apple.finder", App: "Finder"},
		trusted:    true,
		ax:         "",
		axOK:       true,
		answers:    true,
		copyImages: []CapturedImage{{MimeType: "image/png", Data: "iVBORw0KGgo=", Alt: "cover"}},
	}
	c, err := Grab(f)
	if err != nil || len(c.Images) != 1 || c.Images[0].Alt != "cover" || !f.restored {
		t.Fatalf("got %+v %v restored=%v", c, err, f.restored)
	}
}

func TestBrowserMixedTextAndImageCapture(t *testing.T) {
	f := &fake{
		src:        Source{BundleID: "com.google.Chrome"},
		trusted:    true,
		ax:         "第一行\n第二行",
		axOK:       true,
		answers:    true,
		copyText:   "第一行\n第二行",
		copyHTML:   "<p>第一行<br>第二行</p><img src=\"https://example.com/a.png\">",
		copyImages: []CapturedImage{{MimeType: "image/png", Data: "AAAA"}},
	}
	c, err := Grab(f)
	if err != nil || c.Text != "第一行\n第二行" || len(c.Images) != 1 || !f.restored {
		t.Fatalf("got %+v %v restored=%v", c, err, f.restored)
	}
}

func TestPrivateAndUntrusted(t *testing.T) {
	if _, err := Grab(&fake{src: Source{BundleID: "com.1password.1password"}, trusted: true}); !errors.Is(err, ErrPrivate) {
		t.Fatalf("private: %v", err)
	}
	if _, err := Grab(&fake{src: Source{BundleID: "x"}}); !errors.Is(err, ErrNoAccess) {
		t.Fatalf("untrusted: %v", err)
	}
	f := &fake{src: Source{Own: true}, trusted: true}
	if c, err := Grab(f); err != nil || c.Text != "" || f.copies != 0 {
		t.Fatalf("own: %+v %v", c, err)
	}
}

func TestReadClipboardImagesAndChangeCount(t *testing.T) {
	f := &fake{
		count:      42,
		copyImages: []CapturedImage{{MimeType: "image/png", Data: "iVBORw0KGgo=", Alt: "shot"}},
	}
	imgs, count := ReadClipboardImages(f)
	if count != 42 || len(imgs) != 1 || imgs[0].Alt != "shot" || f.copies != 0 {
		t.Fatalf("got imgs=%+v count=%d copies=%d", imgs, count, f.copies)
	}
	if got := ClipboardChangeCount(f); got != 42 {
		t.Fatalf("ClipboardChangeCount = %d, want 42", got)
	}
}

func TestReadClipboardContentReadsTextHTMLAndImages(t *testing.T) {
	f := &fake{
		count:      77,
		copyText:   "一段剪贴板里的长文",
		copyHTML:   "<p>一段剪贴板里的长文</p>",
		copyImages: []CapturedImage{{MimeType: "image/png", Data: "AAAA", Alt: "img"}},
	}
	c, count := ReadClipboardContent(f)
	if count != 77 || c.Text != "一段剪贴板里的长文" || c.HTML != "<p>一段剪贴板里的长文</p>" || len(c.Images) != 1 || f.copies != 0 {
		t.Fatalf("got c=%+v count=%d copies=%d", c, count, f.copies)
	}
	if c.IsEmpty() {
		t.Fatalf("expected non-empty capture")
	}
	if !(Capture{Text: " \n\t "}).IsEmpty() {
		t.Fatalf("expected whitespace-only capture to be empty")
	}
}

func TestCleanTitle(t *testing.T) {
	cases := map[[2]string]string{
		{"置身事内 - Google Chrome - 个人", "Google Chrome"}: "置身事内",
		{"Notes — Safari", "Safari"}:                   "Notes",
		{"main.go", "Zed"}:                             "main.go",
	}
	for in, want := range cases {
		if got := CleanTitle(in[0], in[1]); got != want {
			t.Errorf("CleanTitle(%q) = %q, want %q", in[0], got, want)
		}
	}
}
