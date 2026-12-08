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
	"fmt"
	"log"
	"strings"
	"time"

	"github.com/egoist/mygo"
)

//go:embed resources/tray.png
var trayIcon []byte

var (
	trayMenu *mygo.Menu
	trayInst *mygo.Tray
)

func setupTray() {
	trayMenu = mygo.NewMenu([]*mygo.MenuItem{
		{ID: "capture", Label: "从选区/剪贴板生成海报", Click: func(*mygo.MenuItem, *mygo.Window) { captureSelection() }},
		{ID: "ai-cards", Label: "AI 从选区/剪贴板生成卡片", Click: func(*mygo.MenuItem, *mygo.Window) { captureToAiCards() }},
		{ID: "silent", Label: "静默出图直接复制", Click: func(*mygo.MenuItem, *mygo.Window) { captureSilentSelection() }},
		{ID: "ocr", Label: "区域截屏 OCR 转卡片", Click: func(*mygo.MenuItem, *mygo.Window) { captureAreaOCR() }},
		{ID: "shot", Label: "区域截屏直出丝绸卡", Click: func(*mygo.MenuItem, *mygo.Window) { captureAreaScreenshot() }},
		mygo.Separator(),
		{ID: "basket-add", Label: "收集选中内容到摘录篮", Click: func(*mygo.MenuItem, *mygo.Window) { collectSelectionToBasket() }},
		{ID: "basket-flush", Label: "摘录篮：一键成组图", Click: func(*mygo.MenuItem, *mygo.Window) {
			if studio.FlushBasketToStudio() == 0 {
				showStudio()
			}
		}},
		{ID: "basket-clear", Label: "清空摘录篮", Click: func(*mygo.MenuItem, *mygo.Window) { studio.ClearBasket() }},
		mygo.Separator(),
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
	t, err := mygo.NewTray(mygo.TrayOptions{
		ID:             "joka",
		Icon:           trayIcon,
		IconIsTemplate: true,
		ToolTip:        "Joka · 划词生成海报",
		Menu:           trayMenu,
	})
	if err != nil {
		log.Print("tray: ", err)
		return
	}
	trayInst = t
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

func updateTrayAuxShortcuts(cfg Settings) {
	if trayMenu == nil {
		return
	}
	if item := trayMenu.ItemByID("ai-cards"); item != nil {
		item.SetSubtitle(prettyAccelerator(cfg.AIShortcut))
	}
	if item := trayMenu.ItemByID("silent"); item != nil {
		item.SetSubtitle(prettyAccelerator(cfg.SilentShortcut))
	}
	if item := trayMenu.ItemByID("ocr"); item != nil {
		item.SetSubtitle(prettyAccelerator(cfg.OCRShortcut))
	}
	if item := trayMenu.ItemByID("basket-add"); item != nil {
		item.SetSubtitle(prettyAccelerator(cfg.BasketShortcut))
	}
}

func updateTrayBasketCount(count int) {
	if trayMenu != nil {
		if item := trayMenu.ItemByID("basket-flush"); item != nil {
			if count > 0 {
				item.SetLabel(fmt.Sprintf("摘录篮（%d 条）· 一键成组图", count))
				item.SetBadge(fmt.Sprintf("%d", count))
			} else {
				item.SetLabel("摘录篮：一键成组图")
				item.SetBadge("")
			}
		}
	}
	if trayInst != nil {
		if count > 0 {
			trayInst.SetTitle(fmt.Sprintf(" %d", count))
		} else {
			trayInst.SetTitle("")
		}
	}
}

func pulseTraySilentFeedback(ok bool) {
	if trayInst == nil {
		return
	}
	if ok {
		trayInst.SetTitle(" ✓")
	} else {
		trayInst.SetTitle(" ×")
	}
	go func() {
		time.Sleep(1600 * time.Millisecond)
		snap := studio.BasketStatus()
		if snap.Count > 0 {
			trayInst.SetTitle(fmt.Sprintf(" %d", snap.Count))
		} else {
			trayInst.SetTitle("")
		}
	}()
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
