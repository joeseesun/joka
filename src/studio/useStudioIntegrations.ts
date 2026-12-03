/**
 * [INPUT]: depends on react, bridge APIs (getNativeSettings, saveNativeSettings, hasAPIKeysNative, detectLocalAgentsNative, getAppInfoNative, checkUpdateNative, installUpdateNative, relaunchAppNative, subscribeUpdateProgress, subscribeOpenSettings, setOpenAtLoginNative), aiProviders (AI_PRESETS, mergeProviders, agentProviderId), shortcuts (loadCustomShortcuts, saveCustomShortcuts), draftHistory
 * [OUTPUT]: exports useStudioIntegrations hook managing settings, API key flags, local AI agents, signed updates, custom shortcuts, and draft history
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
import {
  loadCustomShortcuts,
  saveCustomShortcuts,
  type ShortcutMap,
} from '../lib/shortcuts';
import {
  checkUpdateNative,
  detectLocalAgentsNative,
  getAppInfoNative,
  getNativeSettings,
  hasAPIKeysNative,
  installUpdateNative,
  relaunchAppNative,
  saveNativeSettings,
  setOpenAtLoginNative,
  subscribeOpenSettings,
  subscribeUpdateProgress,
  type AppInfo,
  type FoundAgent,
  type Settings,
  type UpdateCheckResult,
  type UpdateProgressEvent,
} from '../native/bridge';
import type { SettingsTabId } from '../components/settings/SettingsModal';

interface UpdateState {
  phase: 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'error';
  info: UpdateCheckResult | null;
  progress: UpdateProgressEvent | null;
  error: string | null;
}

export function useStudioIntegrations({
  ready,
  showToast,
  onOpenSettingsFromMenu,
}: {
  ready: boolean;
  showToast: (msg: string, tone?: 'success' | 'info' | 'error') => void;
  onOpenSettingsFromMenu: (tab: SettingsTabId) => void;
}) {
  const [nativeSettings, setNativeSettings] = useState<Settings>({
    shortcut: 'Alt+CmdOrCtrl+P',
    autoCheckUpdate: true,
    providers: {},
  });
  const [keyState, setKeyState] = useState<Record<string, boolean>>({});
  const [agents, setAgents] = useState<FoundAgent[]>([]);
  const [agentsChecking, setAgentsChecking] = useState(false);
  const [customShortcuts, setCustomShortcuts] = useState<ShortcutMap>({});
  const [draftHistory, setDraftHistory] = useState<DraftSnapshot[]>([]);
  const [appInfo, setAppInfo] = useState<AppInfo>({
    version: '0.5.0',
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

  const refreshKeyState = useCallback(async () => {
    const ids = AI_PRESETS.filter((p) => p.needsKey).map((p) => p.id);
    const res = await hasAPIKeysNative(ids);
    setKeyState(res);
    return res;
  }, []);

  const persistNativeSettings = useCallback(async (next: Settings) => {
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
          setUpdateState({
            phase: 'available',
            info: res,
            progress: null,
            error: null,
          });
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
      const [s, info, keys, shortcuts, drafts] = await Promise.all([
        getNativeSettings(),
        getAppInfoNative(),
        refreshKeyState(),
        loadCustomShortcuts(),
        listDraftHistory(),
      ]);
      if (!active) return;
      setNativeSettings(s);
      setAppInfo(info);
      setCustomShortcuts(shortcuts);
      setDraftHistory(drafts);
      void refreshAgents(s, keys);
      if (info.updaterEnabled && s.autoCheckUpdate !== false) {
        window.setTimeout(() => {
          if (active) void checkForUpdate(false);
        }, 2800);
      }
    })();
    return () => {
      active = false;
    };
  }, [ready, refreshKeyState]);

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
    const unsubSettings = subscribeOpenSettings((tab) => {
      const valid: SettingsTabId =
        tab === 'ai' || tab === 'shortcuts' || tab === 'general' || tab === 'about'
          ? tab
          : 'ai';
      onOpenSettingsFromMenu(valid);
    });
    return () => {
      unsubProgress();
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
    customShortcuts,
    updateCustomShortcuts,
    draftHistory,
    recordDraftSnapshot,
    removeDraftSnapshot,
    appInfo,
    toggleOpenAtLogin,
    updateState,
    checkForUpdate,
    installUpdate,
    relaunchApp: relaunchAppNative,
  };
}
