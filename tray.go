/**
 * [INPUT]: depends on mygo.NewTray and resources/tray.png (a 32×32 template icon, embedded)
 * [OUTPUT]: provides setupTray and updateTrayShortcut
 * [POS]: the menu bar entry of Joka, the way in besides the shortcut. main.go creates it once.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"context"
	_ "embed"
	"log"
	"strings"

	"github.com/egoist/mygo"
)

//go:embed resources/tray.png
var trayIcon []byte

var trayMenu *mygo.Menu

func setupTray() {
	trayMenu = mygo.NewMenu([]*mygo.MenuItem{
		{ID: "capture", Label: "从选中文字生成海报", Click: func(*mygo.MenuItem, *mygo.Window) { captureSelection() }},
		{Label: "打开工作室", Click: func(*mygo.MenuItem, *mygo.Window) { showStudio() }},
		{Label: "打开导出文件夹", Click: func(*mygo.MenuItem, *mygo.Window) { _ = studio.OpenFolder("") }},
		mygo.Separator(),
		{Label: "偏好设置…", Click: func(*mygo.MenuItem, *mygo.Window) {
			showStudio()
			emitSettingsTab("ai")
		}},
		{Label: "检查更新…", Click: func(*mygo.MenuItem, *mygo.Window) {
			showStudio()
			emitSettingsTab("about")
		}},
		{Label: "开启辅助功能权限…", Click: func(*mygo.MenuItem, *mygo.Window) {
			go func() { _, _ = studio.GrantAccess(context.Background()) }()
		}},
		mygo.Separator(),
		{Label: "退出 Joka", Role: mygo.RoleQuit},
	})
	if _, err := mygo.NewTray(mygo.TrayOptions{
		ID:             "joka",
		Icon:           trayIcon,
		IconIsTemplate: true,
		ToolTip:        "Joka · 划词生成海报",
		Menu:           trayMenu,
	}); err != nil {
		log.Print("tray: ", err)
	}
}

// updateTrayShortcut shows the current shortcut next to the capture item.
func updateTrayShortcut(accelerator string) {
	if trayMenu == nil {
		return
	}
	if item := trayMenu.ItemByID("capture"); item != nil {
		item.SetSubtitle(prettyAccelerator(accelerator))
	}
}

// prettyAccelerator turns "Alt+Shift+P" into "⌥⇧P".
func prettyAccelerator(a string) string {
	r := strings.NewReplacer("CmdOrCtrl+", "⌘", "CommandOrControl+", "⌘", "Command+", "⌘", "Cmd+", "⌘",
		"Control+", "⌃", "Ctrl+", "⌃", "Option+", "⌥", "Alt+", "⌥", "Shift+", "⇧")
	return r.Replace(a)
}
