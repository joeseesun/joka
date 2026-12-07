//go:build darwin && !ios

/**
 * [INPUT]: depends on Default from darwin.go and the system pasteboard (pbcopy/pbpaste)
 * [OUTPUT]: provides an integration test of the macOS System, run with JOKA_E2E=1
 * [POS]: proves the purego calls of darwin.go against the real frameworks; skipped by default,
 *        because it replaces the user's clipboard for a moment.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package grab

import (
	"os"
	"os/exec"
	"runtime"
	"strings"
	"testing"
)

func pbcopy(t *testing.T, s string) {
	cmd := exec.Command("pbcopy")
	cmd.Env = append(os.Environ(), "LANG=en_US.UTF-8") // pbcopy drops non-ASCII text in the C locale
	cmd.Stdin = strings.NewReader(s)
	if err := cmd.Run(); err != nil {
		t.Fatal(err)
	}
}

func pbpaste(t *testing.T) string {
	cmd := exec.Command("pbpaste")
	cmd.Env = append(os.Environ(), "LANG=en_US.UTF-8")
	out, err := cmd.Output()
	if err != nil {
		t.Fatal(err)
	}
	return string(out)
}

func TestDarwinSystem(t *testing.T) {
	if os.Getenv("JOKA_E2E") == "" {
		t.Skip("set JOKA_E2E=1: this test replaces the clipboard for a moment")
	}
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	sys := Default()
	defer sys.Begin()()

	saved := pbpaste(t)
	defer pbcopy(t, saved)

	pbcopy(t, "原来的剪贴板")
	before := sys.ChangeCount()
	clip := sys.Backup()
	pbcopy(t, "划词复制的内容")
	if sys.ChangeCount() == before {
		t.Fatal("ChangeCount did not move after pbcopy")
	}
	if text, _, _ := sys.ReadClipboard(); text != "划词复制的内容" {
		t.Fatalf("ReadClipboard = %q", text)
	}
	clip.Restore()
	if got := pbpaste(t); got != "原来的剪贴板" {
		t.Fatalf("after Restore the clipboard holds %q", got)
	}

	src := sys.Frontmost()
	t.Logf("frontmost: %+v, trusted: %v", src, sys.Trusted())
	if src.BundleID == "" {
		t.Error("Frontmost returned no bundle identifier")
	}
	text, ok := sys.SelectedText()
	t.Logf("selected text: %q (ok=%v)", text, ok)
}
