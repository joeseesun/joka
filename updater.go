/**
 * [INPUT]: depends on mygo.Updater, mygo.App, context, sync, time
 * [OUTPUT]: provides UpdateCheckResult, UpdateProgressEvent, UpdateProgress/OpenSettingsEvent events, and Studio CheckUpdate/InstallUpdate/RelaunchApp methods
 * [POS]: signed online auto-updater bridge inside package main. Wraps mygo.Updater so the About tab & tray menu trigger updates seamlessly.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"context"
	"errors"
	"strings"
	"sync"
	"time"

	"github.com/egoist/mygo"
)

// UpdateCheckResult summarizes whether an Ed25519-signed update is available.
type UpdateCheckResult struct {
	Enabled        bool   `json:"enabled"`
	Available      bool   `json:"available"`
	CurrentVersion string `json:"currentVersion"`
	LatestVersion  string `json:"latestVersion,omitempty"`
	Notes          string `json:"notes,omitempty"`
	Date           string `json:"date,omitempty"`
}

// UpdateProgressEvent notifies the page while downloading and installing an update.
type UpdateProgressEvent struct {
	Phase      string `json:"phase"` // "downloading" | "ready" | "error"
	Percent    int    `json:"percent"`
	Downloaded int64  `json:"downloaded"`
	Total      int64  `json:"total"`
	Error      string `json:"error,omitempty"`
}

// UpdateProgress tells the page how far the update download has progressed.
var UpdateProgress = mygo.NewEvent[UpdateProgressEvent]("update-progress")

// OpenSettingsEvent asks the page to open the Settings modal on a named section ("general", "ai", "shortcuts", "about").
var OpenSettingsEvent = mygo.NewEvent[string]("open-settings")

var (
	updaterMu     sync.Mutex
	cachedUpdate  *mygo.Update
	updateRunning bool
)

func emitSettingsTab(tab string) {
	if studioWin != nil {
		_ = OpenSettingsEvent.Emit(studioWin, tab)
	}
}

func emitUpdateProgress(ev UpdateProgressEvent) {
	if studioWin != nil {
		_ = UpdateProgress.Emit(studioWin, ev)
	}
}

// CheckUpdate checks the signed GitHub release feed for a newer version.
func (s *Studio) CheckUpdate(ctx context.Context) (UpdateCheckResult, error) {
	cur := strings.TrimSpace(mygo.App.Version())
	if cur == "" {
		cur = "0.2.0"
	}
	res := UpdateCheckResult{
		Enabled:        mygo.Updater.Enabled(),
		CurrentVersion: cur,
	}
	if !res.Enabled {
		return res, nil
	}
	syncUpdaterProxy(loadSettings().Proxy)

	cctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()

	up, err := mygo.Updater.Check(cctx)
	if err != nil {
		if errors.Is(err, mygo.ErrUpdatesDisabled) {
			res.Enabled = false
			return res, nil
		}
		return res, err
	}
	updaterMu.Lock()
	cachedUpdate = up
	updaterMu.Unlock()

	if up == nil {
		return res, nil
	}
	res.Available = true
	res.LatestVersion = up.Version
	res.Notes = up.Notes
	if !up.Date.IsZero() {
		res.Date = up.Date.Format("2006-01-02")
	}
	return res, nil
}

// InstallUpdate downloads, verifies, and stages the pending update for relaunch.
func (s *Studio) InstallUpdate(ctx context.Context) error {
	if !mygo.Updater.Enabled() {
		return errors.New("当前构建未启用在线更新，请前往官网下载最新版")
	}
	updaterMu.Lock()
	if updateRunning {
		updaterMu.Unlock()
		return errors.New("正在下载更新，请稍候")
	}
	up := cachedUpdate
	updateRunning = true
	updaterMu.Unlock()

	defer func() {
		updaterMu.Lock()
		updateRunning = false
		updaterMu.Unlock()
	}()

	var err error
	if up == nil {
		up, err = mygo.Updater.Check(ctx)
		if err != nil {
			emitUpdateProgress(UpdateProgressEvent{Phase: "error", Error: err.Error()})
			return err
		}
		if up == nil {
			return errors.New("当前已经是最新版本")
		}
		updaterMu.Lock()
		cachedUpdate = up
		updaterMu.Unlock()
	}

	var lastPct = -1
	var lastEmit time.Time
	emitUpdateProgress(UpdateProgressEvent{Phase: "downloading", Percent: 0})

	err = up.Install(ctx, func(downloaded, total int64) {
		pct := 0
		if total > 0 {
			pct = int(downloaded * 100 / total)
			if pct > 100 {
				pct = 100
			}
		}
		now := time.Now()
		if pct != lastPct && (pct == 100 || now.Sub(lastEmit) >= 120*time.Millisecond) {
			lastPct = pct
			lastEmit = now
			emitUpdateProgress(UpdateProgressEvent{
				Phase:      "downloading",
				Percent:    pct,
				Downloaded: downloaded,
				Total:      total,
			})
		}
	})
	if err != nil {
		emitUpdateProgress(UpdateProgressEvent{Phase: "error", Error: err.Error()})
		return err
	}
	emitUpdateProgress(UpdateProgressEvent{Phase: "ready", Percent: 100})
	return nil
}

// RelaunchApp restarts Joka so a staged update takes effect immediately.
func (s *Studio) RelaunchApp() {
	mygo.App.Relaunch()
}
