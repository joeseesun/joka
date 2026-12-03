/**
 * [INPUT]: depends on mygo (app, window, tray, dock, global shortcut), internal/grab (selection capture)
 * [OUTPUT]: provides the Joka binary: a standard Dock + menu bar desktop app whose shortcut turns any selected text into a poster
 * [POS]: composition root. It wires the shortcut → grab → studio window flow.
 *        studio.go is the page's API, settings.go the shortcut's persistence, tray.go the menu bar icon.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"errors"
	"log"

	"github.com/egoist/mygo"

	"github.com/joeseesun/joka/internal/grab"
)

// ============================================================
// 全局状态：工作室窗口只建一次，关闭即隐藏
// ============================================================

var (
	studioWin *mygo.Window
	quitting  bool // OnBeforeQuit and OnClose run on the main thread
	studio    = &Studio{}
)

func main() {
	if !mygo.App.RequestSingleInstanceLock() {
		return // the running Joka shows its studio
	}
	mygo.Bind(studio)
	mygo.App.OnWindowAllClosed(func() {}) // keep Joka running in Dock & menu bar when the studio window is hidden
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
	mygo.App.OnBeforeQuit(func(*mygo.QuitEvent) { quitting = true })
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
			studioWin.Hide()
		}
	})
	setupTray()
	initial := loadSettings()
	syncUpdaterProxy(initial.Proxy)
	studio.registerShortcut(initial.Shortcut)
	// The first launch shows the studio, where Joka explains its shortcut.
	if !mygo.App.WasOpenedAtLogin() {
		showStudio()
	}
}

func showStudio() {
	if studioWin == nil {
		return
	}
	studioWin.Show()
	studioWin.Focus()
	mygo.App.Focus()
}

// ============================================================
// 划词 → 海报：快捷键在主线程触发，抓取在 goroutine 里完成
// ============================================================

// captureSelection grabs the frontmost app's selection, then shows it in the
// studio. Grab waits for the app to answer ⌘C, so it never runs on the main thread.
func captureSelection() {
	go func() {
		c, err := grab.Grab(grab.Default())
		d := Delivery{Capture: c}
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
		case c.Text == "":
			d.Notice = NoticeEmpty
		}
		studio.deliver(d)
		showStudio()
	}()
}
