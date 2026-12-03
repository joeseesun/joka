/**
 * [INPUT]: depends on mygo.NewTray, resources/tray.png (a 32×32 template icon, embedded), and updater.go (isUpdateReady)
 * [OUTPUT]: provides setupTray, updateTrayShortcut, and updateTrayUpdateStatus
 * [POS]: the menu bar entry of Joka, the way in besides the shortcut. main.go creates it once; updater.go keeps the update item synced.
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
		{ID: "update", Label: "检查更新…", Click: func(*mygo.MenuItem, *mygo.Window) {
			if isUpdateReady() {
				mygo.App.Relaunch()
				return
			}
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

// updateTrayUpdateStatus reflects background update readiness inside the menu bar tray.
func updateTrayUpdateStatus(phase, version string) {
	if trayMenu == nil {
		return
	}
	item := trayMenu.ItemByID("update")
	if item == nil {
		return
	}
	v := strings.TrimSpace(version)
	switch {
	case phase == "ready" && v != "":
		item.SetLabel("重启并更新到 v" + v)
		item.SetSubtitle("已静默下载 · 退出也会生效")
		item.SetBadge("就绪")
	case phase == "downloading" && v != "":
		item.SetLabel("正在下载更新 v" + v + "…")
		item.SetSubtitle("后台静默下载增量包")
		item.SetBadge("")
	case phase == "available" && v != "":
		item.SetLabel("发现新版本 v" + v + "…")
		item.SetSubtitle("点击查看更新内容")
		item.SetBadge("新")
	default:
		item.SetLabel("检查更新…")
		item.SetSubtitle("")
		item.SetBadge("")
	}
}

// prettyAccelerator turns accelerators like "Alt+CmdOrCtrl+P" into Apple HIG canonical "⌥⌘P".
func prettyAccelerator(a string) string {
	var ctrl, alt, shift, cmd bool
	var rest []string
	for _, part := range strings.Split(a, "+") {
		switch strings.TrimSpace(part) {
		case "":
		case "Control", "Ctrl":
			ctrl = true
		case "Option", "Alt":
			alt = true
		case "Shift":
			shift = true
		case "CmdOrCtrl", "CommandOrControl", "Command", "Cmd", "Super":
			cmd = true
		default:
			rest = append(rest, strings.TrimSpace(part))
		}
	}
	var b strings.Builder
	if ctrl {
		b.WriteString("⌃")
	}
	if alt {
		b.WriteString("⌥")
	}
	if shift {
		b.WriteString("⇧")
	}
	if cmd {
		b.WriteString("⌘")
	}
	b.WriteString(strings.Join(rest, "+"))
	return b.String()
}
