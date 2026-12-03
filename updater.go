/**
 * [INPUT]: depends on mygo.Updater, mygo.App, context, log, strings, sync, time, settings.go, tray.go
 * [OUTPUT]: provides UpdateCheckResult, UpdateProgressEvent, UpdateSnapshot, UpdateProgress/UpdateStateEvent/OpenSettingsEvent events, startUpdateLoop, notifyUpdateSettingsChanged, isUpdateReady, currentAppVersion, shouldSkipBackgroundUpdate, and Studio update methods
 * [POS]: signed online auto-updater engine inside package main. Runs silent periodic delta checks/downloads in the background, syncs tray state, and exposes live status to the UI.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"context"
	"errors"
	"log"
	"strings"
	"sync"
	"time"

	"github.com/egoist/mygo"
)

const (
	fallbackAppVersion  = "0.5.1"
	updateInitialDelay  = 12 * time.Second
	updateCheckInterval = 4 * time.Hour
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

// UpdateSnapshot mirrors the full auto-update lifecycle state for both background and manual flows.
type UpdateSnapshot struct {
	Enabled        bool   `json:"enabled"`
	Phase          string `json:"phase"` // "idle" | "checking" | "latest" | "available" | "downloading" | "ready" | "error"
	CurrentVersion string `json:"currentVersion"`
	LatestVersion  string `json:"latestVersion,omitempty"`
	Notes          string `json:"notes,omitempty"`
	Date           string `json:"date,omitempty"`
	Percent        int    `json:"percent,omitempty"`
	Downloaded     int64  `json:"downloaded,omitempty"`
	Total          int64  `json:"total,omitempty"`
	Error          string `json:"error,omitempty"`
	AutoDownloaded bool   `json:"autoDownloaded,omitempty"`
}

// UpdateProgress tells the page how far the update download has progressed.
var UpdateProgress = mygo.NewEvent[UpdateProgressEvent]("update-progress")

// UpdateStateEvent broadcasts live background/manual update snapshot changes to the studio UI.
var UpdateStateEvent = mygo.NewEvent[UpdateSnapshot]("update-state")

// OpenSettingsEvent asks the page to open the Settings modal on a named section ("general", "ai", "shortcuts", "about").
var OpenSettingsEvent = mygo.NewEvent[string]("open-settings")

var (
	updaterMu      sync.Mutex
	cachedUpdate   *mygo.Update
	updateRunning  bool
	updateChecking bool
	stagedVersion  string
	updateSnapshot UpdateSnapshot
	updateWakeCh   = make(chan struct{}, 1)
)

func currentAppVersion() string {
	if cur := strings.TrimSpace(mygo.App.Version()); cur != "" {
		return cur
	}
	return fallbackAppVersion
}

func shouldSkipBackgroundUpdate(latest, skipped, staged string) (skip bool, alreadyStaged bool) {
	l := strings.TrimSpace(latest)
	s := strings.TrimSpace(skipped)
	st := strings.TrimSpace(staged)
	if l != "" && l == st {
		return true, true
	}
	if l != "" && l == s {
		return true, false
	}
	return false, false
}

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

func publishUpdateSnapshot(snap UpdateSnapshot) {
	if snap.Phase == "" {
		snap.Phase = "idle"
	}
	if snap.CurrentVersion == "" {
		snap.CurrentVersion = currentAppVersion()
	}
	updaterMu.Lock()
	updateSnapshot = snap
	updaterMu.Unlock()

	if studioWin != nil {
		_ = UpdateStateEvent.Emit(studioWin, snap)
	}
	updateTrayUpdateStatus(snap.Phase, snap.LatestVersion)
}

func isUpdateReady() bool {
	updaterMu.Lock()
	defer updaterMu.Unlock()
	return stagedVersion != ""
}

func notifyUpdateSettingsChanged() {
	select {
	case updateWakeCh <- struct{}{}:
	default:
	}
}

func startUpdateLoop(ctx context.Context) {
	if !mygo.Updater.Enabled() {
		return
	}
	publishUpdateSnapshot(UpdateSnapshot{
		Enabled:        true,
		Phase:          "idle",
		CurrentVersion: currentAppVersion(),
	})

	go func() {
		delay := time.NewTimer(updateInitialDelay)
		select {
		case <-ctx.Done():
			delay.Stop()
			return
		case <-delay.C:
		}
		runBackgroundUpdateCycle(ctx)

		ticker := time.NewTicker(updateCheckInterval)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				runBackgroundUpdateCycle(ctx)
			case <-updateWakeCh:
				runBackgroundUpdateCycle(ctx)
			}
		}
	}()
}

func formatUpdateDate(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.Format("2006-01-02")
}

func runBackgroundUpdateCycle(ctx context.Context) {
	if !mygo.Updater.Enabled() || ctx.Err() != nil {
		return
	}
	s := loadSettings()
	if s.AutoCheckUpdate != nil && !*s.AutoCheckUpdate {
		return
	}

	updaterMu.Lock()
	if updateRunning || updateChecking {
		updaterMu.Unlock()
		return
	}
	updateChecking = true
	updaterMu.Unlock()

	syncUpdaterProxy(s.Proxy)
	cctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	up, err := mygo.Updater.Check(cctx)
	cancel()

	updaterMu.Lock()
	updateChecking = false
	staged := stagedVersion
	updaterMu.Unlock()

	if err != nil || up == nil {
		return
	}

	skip, alreadyStaged := shouldSkipBackgroundUpdate(up.Version, s.SkippedVersion, staged)
	if alreadyStaged || skip {
		return
	}

	updaterMu.Lock()
	cachedUpdate = up
	updaterMu.Unlock()

	availSnap := UpdateSnapshot{
		Enabled:        true,
		Phase:          "available",
		CurrentVersion: currentAppVersion(),
		LatestVersion:  up.Version,
		Notes:          up.Notes,
		Date:           formatUpdateDate(up.Date),
	}
	publishUpdateSnapshot(availSnap)

	if s.AutoDownloadUpdate == nil || *s.AutoDownloadUpdate {
		if err := installCachedUpdate(ctx, true); err != nil && ctx.Err() == nil {
			log.Print("updater background download: ", err)
			publishUpdateSnapshot(availSnap)
		}
	}
}

func installCachedUpdate(ctx context.Context, silent bool) error {
	if !mygo.Updater.Enabled() {
		return errors.New("当前构建未启用在线更新，请前往官网下载最新版")
	}

	updaterMu.Lock()
	if updateRunning {
		updaterMu.Unlock()
		return errors.New("正在下载更新，请稍候")
	}
	up := cachedUpdate
	staged := stagedVersion
	prevSnap := updateSnapshot
	if up != nil && staged == up.Version {
		updaterMu.Unlock()
		publishUpdateSnapshot(UpdateSnapshot{
			Enabled:        true,
			Phase:          "ready",
			CurrentVersion: currentAppVersion(),
			LatestVersion:  up.Version,
			Notes:          up.Notes,
			Date:           formatUpdateDate(up.Date),
			Percent:        100,
			AutoDownloaded: prevSnap.AutoDownloaded || silent,
		})
		return nil
	}
	updateRunning = true
	updaterMu.Unlock()

	defer func() {
		updaterMu.Lock()
		updateRunning = false
		updaterMu.Unlock()
	}()

	var err error
	if up == nil {
		syncUpdaterProxy(loadSettings().Proxy)
		cctx, cancel := context.WithTimeout(ctx, 20*time.Second)
		up, err = mygo.Updater.Check(cctx)
		cancel()
		if err != nil {
			if !silent {
				publishUpdateSnapshot(UpdateSnapshot{
					Enabled:        true,
					Phase:          "error",
					CurrentVersion: currentAppVersion(),
					Error:          err.Error(),
				})
				emitUpdateProgress(UpdateProgressEvent{Phase: "error", Error: err.Error()})
			}
			return err
		}
		if up == nil {
			return errors.New("当前已经是最新版本")
		}
		updaterMu.Lock()
		cachedUpdate = up
		updaterMu.Unlock()
	}

	cur := currentAppVersion()
	date := formatUpdateDate(up.Date)
	baseSnap := UpdateSnapshot{
		Enabled:        true,
		Phase:          "downloading",
		CurrentVersion: cur,
		LatestVersion:  up.Version,
		Notes:          up.Notes,
		Date:           date,
		AutoDownloaded: silent,
	}

	var lastPct = -1
	var lastEmit time.Time
	publishUpdateSnapshot(baseSnap)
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
		if pct != lastPct && (pct == 100 || now.Sub(lastEmit) >= 150*time.Millisecond) {
			lastPct = pct
			lastEmit = now
			ev := UpdateProgressEvent{
				Phase:      "downloading",
				Percent:    pct,
				Downloaded: downloaded,
				Total:      total,
			}
			emitUpdateProgress(ev)
			snap := baseSnap
			snap.Percent = pct
			snap.Downloaded = downloaded
			snap.Total = total
			publishUpdateSnapshot(snap)
		}
	})
	if err != nil {
		if silent {
			publishUpdateSnapshot(UpdateSnapshot{
				Enabled:        true,
				Phase:          "available",
				CurrentVersion: cur,
				LatestVersion:  up.Version,
				Notes:          up.Notes,
				Date:           date,
			})
		} else {
			publishUpdateSnapshot(UpdateSnapshot{
				Enabled:        true,
				Phase:          "error",
				CurrentVersion: cur,
				LatestVersion:  up.Version,
				Notes:          up.Notes,
				Date:           date,
				Error:          err.Error(),
			})
			emitUpdateProgress(UpdateProgressEvent{Phase: "error", Error: err.Error()})
		}
		return err
	}

	updaterMu.Lock()
	stagedVersion = up.Version
	updaterMu.Unlock()

	publishUpdateSnapshot(UpdateSnapshot{
		Enabled:        true,
		Phase:          "ready",
		CurrentVersion: cur,
		LatestVersion:  up.Version,
		Notes:          up.Notes,
		Date:           date,
		Percent:        100,
		AutoDownloaded: silent,
	})
	emitUpdateProgress(UpdateProgressEvent{Phase: "ready", Percent: 100})
	return nil
}

// GetUpdateStatus returns the current auto-updater snapshot for initial frontend hydration.
func (s *Studio) GetUpdateStatus() UpdateSnapshot {
	updaterMu.Lock()
	snap := updateSnapshot
	updaterMu.Unlock()

	if snap.CurrentVersion == "" {
		snap.CurrentVersion = currentAppVersion()
	}
	if snap.Phase == "" {
		snap.Phase = "idle"
		snap.Enabled = mygo.Updater.Enabled()
	}
	return snap
}

// SkipUpdateVersion persists a skipped release version so background checks stay quiet until a newer version ships.
func (s *Studio) SkipUpdateVersion(version string) error {
	v := strings.TrimSpace(version)
	cfg := loadSettings()
	cfg.SkippedVersion = v
	if err := saveSettings(cfg); err != nil {
		return err
	}

	updaterMu.Lock()
	snap := updateSnapshot
	staged := stagedVersion
	updaterMu.Unlock()

	if staged == "" && snap.LatestVersion == v {
		publishUpdateSnapshot(UpdateSnapshot{
			Enabled:        mygo.Updater.Enabled(),
			Phase:          "idle",
			CurrentVersion: currentAppVersion(),
		})
	}
	return nil
}

// CheckUpdate checks the signed GitHub release feed for a newer version.
func (s *Studio) CheckUpdate(ctx context.Context) (UpdateCheckResult, error) {
	cur := currentAppVersion()
	res := UpdateCheckResult{
		Enabled:        mygo.Updater.Enabled(),
		CurrentVersion: cur,
	}
	if !res.Enabled {
		return res, nil
	}

	updaterMu.Lock()
	running := updateRunning
	snap := updateSnapshot
	staged := stagedVersion
	updaterMu.Unlock()

	if running && snap.LatestVersion != "" {
		res.Available = true
		res.LatestVersion = snap.LatestVersion
		res.Notes = snap.Notes
		res.Date = snap.Date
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

	if up == nil {
		if staged == "" {
			publishUpdateSnapshot(UpdateSnapshot{
				Enabled:        true,
				Phase:          "latest",
				CurrentVersion: cur,
			})
		}
		return res, nil
	}

	date := formatUpdateDate(up.Date)
	res.Available = true
	res.LatestVersion = up.Version
	res.Notes = up.Notes
	res.Date = date

	updaterMu.Lock()
	cachedUpdate = up
	staged = stagedVersion
	updaterMu.Unlock()

	if up.Version == staged && staged != "" {
		publishUpdateSnapshot(UpdateSnapshot{
			Enabled:        true,
			Phase:          "ready",
			CurrentVersion: cur,
			LatestVersion:  up.Version,
			Notes:          up.Notes,
			Date:           date,
			Percent:        100,
			AutoDownloaded: snap.AutoDownloaded,
		})
		return res, nil
	}

	publishUpdateSnapshot(UpdateSnapshot{
		Enabled:        true,
		Phase:          "available",
		CurrentVersion: cur,
		LatestVersion:  up.Version,
		Notes:          up.Notes,
		Date:           date,
	})
	return res, nil
}

// InstallUpdate downloads, verifies, and stages the pending update for relaunch.
func (s *Studio) InstallUpdate(ctx context.Context) error {
	return installCachedUpdate(ctx, false)
}

// RelaunchApp restarts Joka so a staged update takes effect immediately.
func (s *Studio) RelaunchApp() {
	mygo.App.Relaunch()
}
