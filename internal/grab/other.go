//go:build !darwin || ios

/**
 * [INPUT]: depends on nothing
 * [OUTPUT]: provides Default, a System that grabs nothing
 * [POS]: the fallback of internal/grab for platforms without a capture yet (Windows, Linux).
 *        Grab then reports ErrNoAccess, and the studio opens empty.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package grab

import "time"

type noSystem struct{}

type noClip struct{}

func (noClip) Restore() {}
func (noClip) Discard() {}

// Default is the System of the running platform.
func Default() System { return noSystem{} }

func (noSystem) Begin() func()                   { return func() {} }
func (noSystem) Trusted() bool                   { return false }
func (noSystem) Frontmost() Source               { return Source{} }
func (noSystem) SelectedText() (string, bool)    { return "", false }
func (noSystem) WaitModifiersUp(time.Duration)   {}
func (noSystem) ChangeCount() int                { return 0 }
func (noSystem) Backup() Clip                    { return noClip{} }
func (noSystem) SendCopy()                       {}
func (noSystem) ReadClipboard() (string, string, []CapturedImage) { return "", "", nil }
