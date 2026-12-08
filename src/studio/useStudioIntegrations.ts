/**
 * [INPUT]: depends on react, bridge APIs (getNativeSettings, saveNativeSettings, hasAPIKeysNative, detectLocalAgentsNative, getAppInfoNative, getUpdateStatusNative, checkUpdateNative, installUpdateNative, skipUpdateVersionNative, relaunchAppNative, subscribeUpdateProgress, subscribeUpdateState, subscribeOpenSettings, setOpenAtLoginNative), aiProviders (AI_PRESETS, mergeProviders, agentProviderId), shortcuts (loadCustomShortcuts, saveCustomShortcuts), draftHistory, releaseNotes (isNewerVersion)
 * [OUTPUT]: exports UpdateState and useStudioIntegrations hook managing settings, API key flags, local AI agents, silent delta updates, custom shortcuts, and draft history
 * [POS]: coordinator hook inside src/studio/ keeping App.tsx modular and well under 800 lines
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useState } from 'react';
import type { PosterInput } from '../core/types';
import { AI_PRESETS, mergeProviders, agentProviderId } from '../lib/aiProviders';
import {
  deleteDraftSnapshot,
  listDraftHistory,
  saveDraftSnapshot,
  type DraftSnapshot,
} from '../lib/draftHistory';
import { isNewerVersion } from '../lib/releaseNotes';
import {
  loadCustomShortcuts,
  saveCustomShortcuts,
  type ShortcutMap,
} from '../lib/shortcuts';
import {
  checkUpdateNative,
  detectLocalAgentsNative,
  detectLocalServersNative,
  getAppInfoNative,
  getNativeSettings,
  getUpdateStatusNative,
  hasAPIKeysNative,
  installUpdateNative,
  isDesktopRuntime,
  relaunchAppNative,
  saveNativeSettings,
  setOpenAtLoginNative,
  skipUpdateVersionNative,
  subscribeOpenSettings,
  subscribeUpdateProgress,
  subscribeUpdateState,
  type AppInfo,
  type FoundAgent,
  type FoundLocalServer,
  type Settings,
  type UpdateCheckResult,
  type UpdateProgressEvent,
  type UpdateSnapshot,
} from '../native/bridge';
import type { SettingsTabId } from '../components/settings/SettingsModal';

export interface UpdateState {
  phase: 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'error';
  info: UpdateCheckResult | null;
  progress: UpdateProgressEvent | null;
  error: string | null;
  autoDownloaded?: boolean;
}

const VALID_UPDATE_PHASES = new Set<UpdateState['phase']>([
  'idle',
  'checking',
  'latest',
  'available',
  'downloading',
  'ready',
  'error',
]);

function snapshotToUpdateState(snap: UpdateSnapshot): UpdateState {
  const phase = VALID_UPDATE_PHASES.has(snap.phase as UpdateState['phase'])
    ? (snap.phase as UpdateState['phase'])
    : 'idle';
  const latest = snap.latestVersion?.trim() ?? '';
  return {
    phase,
    info: latest
      ? {
          enabled: snap.enabled,
          available: true,
          currentVersion: snap.currentVersion,
          latestVersion: latest,
          notes: snap.notes,
          date: snap.date,
        }
      : {
          enabled: snap.enabled,
          available: false,
          currentVersion: snap.currentVersion,
        },
    progress:
      phase === 'downloading' || phase === 'ready'
        ? {
            phase,
            percent: snap.percent ?? (phase === 'ready' ? 100 : 0),
            downloaded: snap.downloaded ?? 0,
            total: snap.total ?? 0,
            error: snap.error,
          }
        : null,
    error: snap.error ?? null,
    autoDownloaded: snap.autoDownloaded,
  };
}

export function useStudioIntegrations({
  ready,
  showToast,
  onOpenSettingsFromMenu,
}: {
  ready: boolean;
  showToast: (
    msg: string,
    tone?: 'success' | 'info' | 'error',
    action?: { label: string; onAction: () => void },
  ) => void;
  onOpenSettingsFromMenu: (tab: SettingsTabId) => void;
}) {
  const [nativeSettings, setNativeSettings] = useState<Settings>({
    shortcut: 'Alt+CmdOrCtrl+P',
    dockMode: 'auto',
    autoCheckUpdate: true,
    autoDownloadUpdate: true,
    providers: {},
  });
  const [dismissedUpdateKey, setDismissedUpdateKey] = useState<string | null>(null);
  const [keyState, setKeyState] = useState<Record<string, boolean>>({});
  const [agents, setAgents] = useState<FoundAgent[]>([]);
  const [agentsChecking, setAgentsChecking] = useState(false);
  const [localServers, setLocalServers] = useState<FoundLocalServer[]>([]);
  const [localServersChecking, setLocalServersChecking] = useState(false);
  const [customShortcuts, setCustomShortcuts] = useState<ShortcutMap>({});
  const [draftHistory, setDraftHistory] = useState<DraftSnapshot[]>([]);
  const [appInfo, setAppInfo] = useState<AppInfo>({
    version: '0.7.0',
    openAtLogin: false,
    updaterEnabled: false,
    platform: 'darwin',
    defaultExportDir: '',
  });
  const [updateState, setUpdateState] = useState<UpdateState>({
    phase: 'idle',
    info: null,
    progress: null,
    error: null,
  });

  const refreshKeyState = useCallback(async (extraIds: string[] = []) => {
    const ids = Array.from(
      new Set([
        ...AI_PRESETS.map((p) => p.id),
        ...extraIds,
      ]),
    );
    const res = await hasAPIKeysNative(ids);
    setKeyState(res);
    return res;
  }, []);

  const refreshLocalServers = useCallback(async () => {
    setLocalServersChecking(true);
    try {
      const found = await detectLocalServersNative();
      setLocalServers(found);
      if (found.length > 0) {
        await refreshKeyState(found.map((s) => s.id));
      }
      return found;
    } finally {
      setLocalServersChecking(false);
    }
  }, [refreshKeyState]);

  const persistNativeSettings = useCallback(async (next: Settings, strict = false) => {
    if (strict && isDesktopRuntime()) {
      const saved = await saveNativeSettings(next);
      setNativeSettings(saved);
      return;
    }
    const saved = await saveNativeSettings(next).catch(() => next);
    setNativeSettings(saved);
  }, []);

  const refreshAgents = useCallback(
    async (curSettings?: Settings, curKeys?: Record<string, boolean>) => {
      setAgentsChecking(true);
      try {
        const found = await detectLocalAgentsNative();
        setAgents(found);

        const s = curSettings ?? nativeSettings;
        const k = curKeys ?? keyState;
        const providers = mergeProviders(s.providers, found);
        const readyAgent = found.find((a) => a.login === 'ready');
        const hasConfiguredApiKey = Object.values(k).some(Boolean);
        if (readyAgent && !s.modelChosen && !s.activeProvider && !hasConfiguredApiKey) {
          const pickedId = agentProviderId(readyAgent.kind);
          await persistNativeSettings({
            ...s,
            providers,
            activeProvider: pickedId,
            autoPicked: pickedId,
          });
        }
      } finally {
        setAgentsChecking(false);
      }
    },
    [keyState, nativeSettings, persistNativeSettings],
  );

  const checkForUpdate = useCallback(
    async (manual = false) => {
      setUpdateState((prev) => ({ ...prev, phase: 'checking', error: null }));
      try {
        const res = await checkUpdateNative();
        if (!res.enabled && manual) {
          setUpdateState({
            phase: 'idle',
            info: res,
            progress: null,
            error: null,
          });
          showToast('开发预览版未启用自动更新，正式签名安装包支持一键在线更新', 'info');
          return;
        }
        if (res.available) {
          setUpdateState((prev) => ({
            ...prev,
            phase: prev.phase === 'ready' && prev.info?.latestVersion === res.latestVersion ? 'ready' : 'available',
            info: res,
            progress: prev.phase === 'ready' && prev.info?.latestVersion === res.latestVersion ? prev.progress : null,
            error: null,
          }));
          if (manual) {
            showToast(`发现新版本 v${res.latestVersion}，可在设置中立即更新`, 'info');
          }
        } else {
          setUpdateState({
            phase: manual ? 'latest' : 'idle',
            info: res,
            progress: null,
            error: null,
          });
          if (manual) {
            showToast(`当前已是最新版本 v${res.currentVersion}`, 'success');
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '检查更新失败';
        setUpdateState((prev) => ({ ...prev, phase: 'error', error: msg }));
        if (manual) showToast(`检查更新失败：${msg}`, 'error');
      }
    },
    [showToast],
  );

  const installUpdate = useCallback(async () => {
    setUpdateState((prev) => ({
      ...prev,
      phase: 'downloading',
      progress: { phase: 'downloading', percent: 0, downloaded: 0, total: 0 },
      error: null,
    }));
    try {
      await installUpdateNative();
      setUpdateState((prev) => ({
        ...prev,
        phase: 'ready',
        progress: { phase: 'ready', percent: 100, downloaded: 0, total: 0 },
      }));
      showToast('新版本下载并校验完成，点击重启即可生效', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '下载更新失败';
      setUpdateState((prev) => ({ ...prev, phase: 'error', error: msg }));
      showToast(msg, 'error');
    }
  }, [showToast]);

  const skipUpdate = useCallback(
    async (version: string) => {
      const target = version.trim();
      if (!target) return;
      try {
        await skipUpdateVersionNative(target);
        setNativeSettings((prev) => ({ ...prev, skippedVersion: target }));
        setUpdateState((prev) =>
          prev.info?.latestVersion === target && prev.phase !== 'ready'
            ? {
                phase: 'idle',
                info: {
                  enabled: prev.info.enabled,
                  available: false,
                  currentVersion: prev.info.currentVersion,
                },
                progress: null,
                error: null,
              }
            : prev,
        );
        showToast(`已跳过 v${target}，后续新版本会再提醒`, 'info');
      } catch (err) {
        showToast(err instanceof Error ? err.message : '跳过版本失败', 'error');
      }
    },
    [showToast],
  );

  const dismissUpdatePill = useCallback((key: string) => {
    setDismissedUpdateKey(key);
  }, []);

  const toggleOpenAtLogin = useCallback(
    async (enabled: boolean) => {
      try {
        const actual = await setOpenAtLoginNative(enabled);
        setAppInfo((prev) => ({ ...prev, openAtLogin: actual }));
        showToast(actual ? '已开启开机自动启动' : '已关闭开机自动启动', 'info');
      } catch (err) {
        showToast(err instanceof Error ? err.message : '设置开机自启失败', 'error');
      }
    },
    [showToast],
  );

  const updateCustomShortcuts = useCallback(async (next: ShortcutMap) => {
    setCustomShortcuts(next);
    await saveCustomShortcuts(next);
  }, []);

  const recordDraftSnapshot = useCallback(
    async (input: PosterInput, label?: string) => {
      const updated = await saveDraftSnapshot(input, label);
      setDraftHistory(updated);
    },
    [],
  );

  const removeDraftSnapshot = useCallback(async (id: string) => {
    const updated = await deleteDraftSnapshot(id);
    setDraftHistory(updated);
  }, []);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    (async () => {
      const [s, info, keys, shortcuts, drafts, updateSnap] = await Promise.all([
        getNativeSettings(),
        getAppInfoNative(),
        refreshKeyState(),
        loadCustomShortcuts(),
        listDraftHistory(),
        getUpdateStatusNative(),
      ]);
      if (!active) return;
      let latestSettings = s;
      const curVer = info.version.trim();
      const prevSeen = (s.lastSeenVersion ?? '').trim();
      if (curVer) {
        if (!prevSeen) {
          latestSettings = { ...s, lastSeenVersion: curVer };
          void saveNativeSettings(latestSettings).catch(() => {});
        } else if (isNewerVersion(curVer, prevSeen)) {
          latestSettings = { ...s, lastSeenVersion: curVer };
          void saveNativeSettings(latestSettings).catch(() => {});
          showToast(`Joka 已更新至 v${curVer}`, 'success', {
            label: '查看更新日志',
            onAction: () => onOpenSettingsFromMenu('about'),
          });
        }
      }
      setNativeSettings(latestSettings);
      setAppInfo(info);
      setCustomShortcuts(shortcuts);
      setDraftHistory(drafts);
      if (updateSnap.phase && updateSnap.phase !== 'idle') {
        setUpdateState(snapshotToUpdateState(updateSnap));
      }
      void refreshAgents(latestSettings, keys);
      void refreshLocalServers();
    })();
    return () => {
      active = false;
    };
  }, [onOpenSettingsFromMenu, ready, refreshKeyState, refreshLocalServers, showToast]);

  useEffect(() => {
    const unsubProgress = subscribeUpdateProgress((ev) => {
      setUpdateState((prev) => ({
        ...prev,
        phase:
          ev.phase === 'ready'
            ? 'ready'
            : ev.phase === 'error'
              ? 'error'
              : 'downloading',
        progress: ev,
        error: ev.error ?? prev.error,
      }));
    });
    const unsubState = subscribeUpdateState((snap) => {
      setUpdateState(snapshotToUpdateState(snap));
    });
    const unsubSettings = subscribeOpenSettings((tab) => {
      const valid: SettingsTabId =
        tab === 'ai' ||
        tab === 'shortcuts' ||
        tab === 'general' ||
        tab === 'advanced' ||
        tab === 'about'
          ? tab
          : 'general';
      onOpenSettingsFromMenu(valid);
    });
    return () => {
      unsubProgress();
      unsubState();
      unsubSettings();
    };
  }, [onOpenSettingsFromMenu]);

  return {
    nativeSettings,
    persistNativeSettings,
    keyState,
    refreshKeyState,
    agents,
    agentsChecking,
    refreshAgents,
    localServers,
    localServersChecking,
    refreshLocalServers,
    customShortcuts,
    updateCustomShortcuts,
    draftHistory,
    recordDraftSnapshot,
    removeDraftSnapshot,
    appInfo,
    toggleOpenAtLogin,
    updateState,
    dismissedUpdateKey,
    dismissUpdatePill,
    checkForUpdate,
    installUpdate,
    skipUpdate,
    relaunchApp: relaunchAppNative,
  };
}
