/**
 * [INPUT]: depends on mygo (Clipboard, Dialog, Shell, App paths, events), permissionflow, internal/grab
 * [OUTPUT]: provides Studio (bound to the page as src/mygo.ts), Delivery, Status and the Captured event
 * [POS]: the page's only door to the system. The page renders posters; Go copies, saves and grabs.
 *        A capture waits in `pending` until the page takes it, so a page still loading misses nothing.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"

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
	saveSettings(Settings{Shortcut: accelerator})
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
