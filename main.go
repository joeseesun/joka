/**
 * [INPUT]: depends on context, mygo (app, window, tray, dock, global shortcut), internal/grab (selection capture), runtime, settings.go, updater.go
 * [OUTPUT]: provides the Joka binary: a menu bar + configurable Dock desktop app whose shortcut turns any selected text into a poster
 * [POS]: composition root. It wires the shortcut → grab → studio window flow, background updater loop, and macOS Dock activation policy sync.
 *        studio.go is the page's API, settings.go the shortcut's & Dock mode's persistence, tray.go the menu bar icon.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"context"
	"encoding/base64"
	"errors"
	"log"
	"runtime"
	"strings"
	"time"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/plugins/permissionflow"

	"github.com/joeseesun/joka/internal/grab"
)

// ============================================================
// 全局状态：工作室窗口只建一次，关闭即隐藏
// ============================================================

var (
	studioWin    *mygo.Window
	quitting     bool // OnBeforeQuit and OnClose run on the main thread
	studio       = &Studio{}
	updateCtx    context.Context
	updateCancel context.CancelFunc
)

func main() {
	if !mygo.App.RequestSingleInstanceLock() {
		return // the running Joka shows its studio
	}
	updateCtx, updateCancel = context.WithCancel(context.Background())
	mygo.Bind(studio)
	if runtime.GOOS == "darwin" {
		mygo.App.SetActivationPolicy(mygo.ActivationPolicyAccessory)
	}
	mygo.App.OnWindowAllClosed(func() {}) // keep Joka running in menu bar (and Dock if configured) when the studio window is hidden
	mygo.App.OnActivate(func(hasVisibleWindows bool) {
		if !hasVisibleWindows {
			showStudio()
		}
	})
	mygo.App.Dock.SetMenu(mygo.NewMenu([]*mygo.MenuItem{
		{Label: "打开工作室", Click: func(*mygo.MenuItem, *mygo.Window) { showStudio() }},
		{Label: "偏好设置…", Click: func(*mygo.MenuItem, *mygo.Window) {
			showStudio()
			emitSettingsTab("ai")
		}},
	}))
	mygo.App.OnSecondInstance(func([]string, string) { showStudio() })
	mygo.App.OnBeforeQuit(func(*mygo.QuitEvent) {
		quitting = true
		if updateCancel != nil {
			updateCancel()
		}
	})
	mygo.App.WhenReady(ready)
	if err := mygo.App.Run(); err != nil {
		log.Fatal(err)
	}
}

func ready() {
	studioWin = mygo.NewWindow(mygo.WindowOptions{
		Title:             "Joka",
		Width:             1220,
		Height:            790,
		MinWidth:          760,
		MinHeight:         560,
		TitleBarStyle:     mygo.TitleBarHidden,
		HideWindowButtons: true,
		BackgroundColor:   "#F5F4FA", // the studio's cool porcelain backdrop, so the window never flashes white
		StateKey:          "studio",
		Hidden:          true,
		URL:             "/",
	})
	studioWin.OnClose(func(e *mygo.CloseEvent) {
		if !quitting {
			e.PreventDefault()
			hideStudio()
		}
	})
	setupTray()
	initial := loadSettings()
	syncUpdaterProxy(initial.Proxy)
	studio.registerShortcut(initial.Shortcut)
	studio.registerAuxShortcuts(initial)
	startUpdateLoop(updateCtx)
	// The first launch shows the studio, where Joka explains its shortcut.
	if !mygo.App.WasOpenedAtLogin() {
		showStudio()
	} else {
		syncDockPolicy(initial.DockMode, false)
	}
}

func syncDockPolicy(mode string, studioVisible bool) {
	if runtime.GOOS != "darwin" {
		return
	}
	want := mygo.ActivationPolicyAccessory
	if dockVisibleFor(mode, studioVisible) {
		want = mygo.ActivationPolicyRegular
	}
	if mygo.App.ActivationPolicy() == want {
		return
	}
	mygo.App.SetActivationPolicy(want)
}

func applyDockMode(mode string) {
	if runtime.GOOS != "darwin" {
		return
	}
	visible := studioWin != nil && studioWin.IsVisible()
	syncDockPolicy(mode, visible)
	if visible && studioWin != nil {
		studioWin.Show()
		studioWin.Focus()
		mygo.App.Focus()
	}
}

func showStudio() {
	if studioWin == nil {
		return
	}
	syncDockPolicy(loadSettings().DockMode, true)
	if runtime.GOOS == "darwin" {
		mygo.App.Show()
	}
	studioWin.Show()
	studioWin.Focus()
	mygo.App.Focus()
}

func hideStudio() {
	if studioWin != nil {
		studioWin.Hide()
	}
	mode := loadSettings().DockMode
	if runtime.GOOS == "darwin" && !dockVisibleFor(mode, false) {
		// Hide the app first so macOS restores the previous foreground app's menu bar and focus cleanly before leaving the Dock.
		mygo.App.Hide()
	}
	syncDockPolicy(mode, false)
}

// ============================================================
// 划词 / 剪贴板 → 海报或 AI 组图：快捷键在主线程触发，抓取在 goroutine 里完成
// ============================================================

// grabWithClipboardFallback grabs the frontmost app's active selection first. When nothing is
// selected, it falls back to reading text/HTML/images from the system clipboard (respecting
// password-manager privacy guards). When allowStale is false, each clipboard changeCount is
// consumed at most once so stale clipboard items are never re-imported repeatedly.
func grabWithClipboardFallback(allowStale bool) (grab.Capture, bool, error) {
	c, err := grab.Grab(grab.Default())
	if errors.Is(err, grab.ErrPrivate) {
		return c, false, err
	}
	canFallback := (err == nil && c.IsEmpty()) || (allowStale && errors.Is(err, grab.ErrNoAccess))
	if canFallback {
		clipCap, count := grab.ReadClipboardContent(grab.Default())
		if !clipCap.IsEmpty() && (allowStale || studio.consumeFreshClipboard(count)) {
			clipCap.Source.Own = false
			return clipCap, true, nil
		}
	}
	return c, false, err
}

// captureSelection grabs the frontmost app's selection (falling back to fresh clipboard text/HTML/images),
// then shows it in the studio. Grab waits for the app to answer ⌘C, so it never runs on the main thread.
func captureSelection() {
	go func() {
		c, fromClipboard, err := grabWithClipboardFallback(false)
		d := Delivery{Capture: c, FromClipboard: fromClipboard}
		switch {
		case errors.Is(err, grab.ErrNoAccess):
			d.Notice = NoticeNoAccess
		case errors.Is(err, grab.ErrPrivate):
			d.Notice = NoticePrivate
		case err != nil:
			log.Print("grab: ", err)
			d.Notice = NoticeEmpty
		case c.Source.Own:
			d.Notice = "" // the studio is already in front: just keep it there
		case c.IsEmpty():
			d.Notice = NoticeEmpty
		}
		seq := studio.queueDelivery(d)
		showStudio()
		time.Sleep(60 * time.Millisecond)
		studio.notifyCaptured(seq)
	}()
}

// captureToAiCards grabs the active selection or current clipboard text, opens AI Studio,
// fills the input box, and automatically triggers AI card generation.
func captureToAiCards() {
	go func() {
		c, fromClipboard, err := grabWithClipboardFallback(true)
		d := Delivery{Mode: "ai", Capture: c, FromClipboard: fromClipboard}
		switch {
		case errors.Is(err, grab.ErrPrivate):
			d.Notice = NoticePrivate
		case strings.TrimSpace(c.Text) == "" && strings.TrimSpace(c.HTML) == "":
			d.Notice = NoticeAIEmpty
		}
		seq := studio.queueDelivery(d)
		showStudio()
		time.Sleep(60 * time.Millisecond)
		studio.notifyCaptured(seq)
	}()
}

// captureSilentSelection grabs the selection (or fresh clipboard content) and renders directly
// to the clipboard inside the hidden studio WebView without stealing window focus (#70).
func captureSilentSelection() {
	go func() {
		c, fromClipboard, err := grabWithClipboardFallback(false)
		if err != nil || c.Source.Own || c.IsEmpty() {
			pulseTraySilentFeedback(false)
			return
		}
		studio.deliver(Delivery{Mode: "silent", Capture: c, FromClipboard: fromClipboard})
	}()
}

// collectSelectionToBasket appends the current selection (or fresh clipboard content) into
// the Multi-Grab Collector Basket without popping open the studio window (#14).
func collectSelectionToBasket() {
	go func() {
		c, _, err := grabWithClipboardFallback(false)
		if err != nil || c.Source.Own || c.IsEmpty() {
			return
		}
		_, _ = studio.addToBasket(c)
	}()
}

// captureAreaOCR yields only the studio window (without thrashing App.Hide / Dock policy) so macOS
// screencapture crosshair never fights focus, then runs offline Vision OCR + structured table reconstruction (#12 + R31).
func captureAreaOCR() {
	go func() {
		wasVisible := studioWin != nil && studioWin.IsVisible()
		if wasVisible && studioWin != nil {
			studioWin.Hide()
			time.Sleep(220 * time.Millisecond)
		}
		res, err := grab.CaptureAreaOCR(updateCtx)
		if errors.Is(err, grab.ErrOCRCanceled) {
			if wasVisible {
				showStudio()
			}
			return
		}
		d := Delivery{Mode: "ocr"}
		if err != nil {
			log.Print("ocr: ", err)
			d.Notice = NoticeOCRError
			d.ErrorMessage = err.Error()
		} else if strings.TrimSpace(res.Text) == "" {
			if runtime.GOOS == "darwin" && !permissionflow.Allowed(permissionflow.ScreenRecording) {
				d.Notice = NoticeOCRNoScreen
			} else {
				d.Notice = NoticeOCREmpty
			}
		} else {
			d.Capture = grab.Capture{
				Text:   res.Text,
				Source: grab.Source{App: "截屏 OCR"},
			}
			d.OCRPlainText = res.PlainText
			d.IsOCRTable = res.IsTable
		}
		seq := studio.queueDelivery(d)
		showStudio()
		time.Sleep(60 * time.Millisecond)
		studio.notifyCaptured(seq)
	}()
}

// captureAreaScreenshot captures a screen region as PNG and delivers it straight to the studio
// as a framed silk mockup card without leaving Joka (O21).
func captureAreaScreenshot() {
	go func() {
		wasVisible := studioWin != nil && studioWin.IsVisible()
		if wasVisible && studioWin != nil {
			studioWin.Hide()
			time.Sleep(220 * time.Millisecond)
		}
		pngBytes, err := grab.CaptureAreaScreenshotPNG(updateCtx)
		if errors.Is(err, grab.ErrOCRCanceled) {
			if wasVisible {
				showStudio()
			}
			return
		}
		d := Delivery{Mode: "screenshot"}
		if err != nil {
			log.Print("screenshot: ", err)
			d.Notice = NoticeOCRError
			d.ErrorMessage = err.Error()
		} else if len(pngBytes) == 0 {
			d.Notice = NoticeEmpty
		} else {
			d.Capture = grab.Capture{
				Images: []grab.CapturedImage{
					{
						MimeType: "image/png",
						Data:     base64.StdEncoding.EncodeToString(pngBytes),
						Alt:      "屏幕截图",
					},
				},
				Source: grab.Source{App: "截屏套卡"},
			}
		}
		seq := studio.queueDelivery(d)
		showStudio()
		time.Sleep(60 * time.Millisecond)
		studio.notifyCaptured(seq)
	}()
}
