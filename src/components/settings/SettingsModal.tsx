/**
 * [INPUT]: depends on react, lucide-react, Settings/FoundAgent/AppInfo/UpdateCheckResult/UpdateProgressEvent/Status from ../../native/bridge, ShortcutMap from ../../lib/shortcuts, UserPrefs from ../../core/types, and section subpanels
 * [OUTPUT]: exports SettingsModal (SubCast-inspired 4-tab desktop settings sheet) and SettingsTabId
 * [POS]: top-level modal overlay inside src/components/settings/; strictly solid-color styling and custom UI primitives
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect } from 'react';
import { Cpu, HeartHandshake, Keyboard, SlidersHorizontal, X } from 'lucide-react';
import type { ExportFormat, UserPrefs } from '../../core/types';
import type {
  AppInfo,
  FoundAgent,
  Settings,
  Status,
} from '../../native/bridge';
import type { UpdateState } from '../../studio/useStudioIntegrations';
import type { ShortcutMap } from '../../lib/shortcuts';
import { AiModelSettings } from './AiModelSettings';
import { ShortcutSettingsPanel } from './ShortcutSettingsPanel';
import { GeneralSettingsPanel } from './GeneralSettingsPanel';
import { AboutSupportPanel } from './AboutSupportPanel';

export type SettingsTabId = 'ai' | 'shortcuts' | 'general' | 'about';

const NAV_ITEMS: {
  id: SettingsTabId;
  label: string;
  desc: string;
  icon: typeof Cpu;
}[] = [
  { id: 'ai', label: 'AI 模型', desc: '本机 Agent 与 API', icon: Cpu },
  { id: 'shortcuts', label: '快捷键', desc: '全局划词与工作室', icon: Keyboard },
  { id: 'general', label: '通用设置', desc: '启动、导出与代理', icon: SlidersHorizontal },
  { id: 'about', label: '关于与支持', desc: '更新日志、更新与赞赏', icon: HeartHandshake },
];

interface SettingsModalProps {
  open: boolean;
  tab: SettingsTabId;
  onChangeTab: (tab: SettingsTabId) => void;
  onClose: () => void;
  nativeSettings: Settings;
  onSaveNativeSettings: (next: Settings) => Promise<void>;
  keyState: Record<string, boolean>;
  onRefreshKeys: () => Promise<void>;
  agents: FoundAgent[];
  agentsChecking: boolean;
  onDetectAgents: () => Promise<void>;
  nativeStatus: Status | null;
  onSetGlobalShortcut: (accelerator: string) => Promise<void>;
  onGrantAccess: () => Promise<void>;
  customShortcuts: ShortcutMap;
  onSaveCustomShortcuts: (next: ShortcutMap) => Promise<void>;
  appInfo: AppInfo;
  onToggleOpenAtLogin: (enabled: boolean) => Promise<void>;
  prefs: UserPrefs;
  onChangeDefaultExportFormat: (fmt: ExportFormat) => void;
  updateState: UpdateState;
  onCheckUpdate: (manual?: boolean) => Promise<void>;
  onInstallUpdate: () => Promise<void>;
  onSkipUpdate: (version: string) => Promise<void>;
  onRelaunch: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

export function SettingsModal(props: SettingsModalProps) {
  const { open, tab, onChangeTab, onClose, updateState } = props;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const hasUpdateDot =
    updateState.phase === 'available' || updateState.phase === 'ready';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Joka 偏好设置"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181426]/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-[min(640px,86vh)] w-full max-w-[860px] overflow-hidden rounded-2xl border border-[#E6E3F0] bg-white shadow-[0_28px_72px_-16px_rgba(24,20,38,0.38)]"
        onClick={(e) => e.stopPropagation()}
      >
        <aside className="flex w-52 shrink-0 flex-col border-r border-[#ECE9F5] bg-[#F7F6FC] p-3">
          <div className="mb-3 flex items-center justify-between px-2 pt-1">
            <h2 className="text-[14px] font-bold text-[#181426]">偏好设置</h2>
            <span className="rounded-full bg-[#EDE9FE] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#6D28D9]">
              v{props.appInfo.version}
            </span>
          </div>

          <nav className="flex-1 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                    active
                      ? 'bg-[#FFFFFF] text-[#181426] shadow-xs ring-1 ring-[#DFD5FA]'
                      : 'text-[#57506E] hover:bg-white/60 hover:text-[#181426]'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? 'bg-[#7C3AED] text-white'
                        : 'bg-[#ECE9F5] text-[#57506E]'
                    }`}
                  >
                    <Icon size={14} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12.5px] font-semibold leading-tight">
                        {item.label}
                      </span>
                      {item.id === 'about' && hasUpdateDot && (
                        <span
                          aria-label="有新版本"
                          className="h-2 w-2 rounded-full bg-[#02CBDA]"
                        />
                      )}
                    </div>
                    <p className="truncate text-[10.5px] text-[#8C85A3]">
                      {item.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>

          <p className="px-2 pt-2 text-[10.5px] text-[#8C85A3]">
            按 Esc 关闭设置
          </p>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col bg-white">
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#ECE9F5] px-5">
            <div>
              <h3 className="text-[14px] font-bold text-[#181426]">
                {NAV_ITEMS.find((i) => i.id === tab)?.label}
              </h3>
            </div>
            <button
              type="button"
              aria-label="关闭设置"
              onClick={onClose}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E3F0] bg-white text-[#57506E] transition hover:bg-[#F5F4FA] hover:text-[#181426]"
            >
              <X size={14} />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            {tab === 'ai' && (
              <AiModelSettings
                nativeSettings={props.nativeSettings}
                onSaveNativeSettings={props.onSaveNativeSettings}
                keyState={props.keyState}
                onRefreshKeys={props.onRefreshKeys}
                agents={props.agents}
                agentsChecking={props.agentsChecking}
                onDetectAgents={props.onDetectAgents}
                onNotify={props.onNotify}
              />
            )}

            {tab === 'shortcuts' && (
              <ShortcutSettingsPanel
                nativeStatus={props.nativeStatus}
                shortcutValue={props.nativeSettings.shortcut || 'Alt+CmdOrCtrl+P'}
                silentShortcut={props.nativeSettings.silentShortcut || 'Alt+Shift+CmdOrCtrl+P'}
                ocrShortcut={props.nativeSettings.ocrShortcut || 'Alt+Shift+CmdOrCtrl+S'}
                basketShortcut={props.nativeSettings.basketShortcut || 'Alt+CmdOrCtrl+A'}
                onSetGlobalShortcut={props.onSetGlobalShortcut}
                customShortcuts={props.customShortcuts}
                onSaveCustomShortcuts={props.onSaveCustomShortcuts}
                onNotify={props.onNotify}
              />
            )}

            {tab === 'general' && (
              <GeneralSettingsPanel
                appInfo={props.appInfo}
                nativeStatus={props.nativeStatus}
                nativeSettings={props.nativeSettings}
                onToggleOpenAtLogin={props.onToggleOpenAtLogin}
                onGrantAccess={props.onGrantAccess}
                onSaveNativeSettings={props.onSaveNativeSettings}
                exportFormat={props.prefs.typography.exportFormat}
                onChangeExportFormat={props.onChangeDefaultExportFormat}
                onNotify={props.onNotify}
              />
            )}

            {tab === 'about' && (
              <AboutSupportPanel
                appInfo={props.appInfo}
                autoCheckUpdate={props.nativeSettings.autoCheckUpdate !== false}
                autoDownloadUpdate={props.nativeSettings.autoDownloadUpdate !== false}
                onToggleAutoCheck={(v) =>
                  void props.onSaveNativeSettings({
                    ...props.nativeSettings,
                    autoCheckUpdate: v,
                  })
                }
                onToggleAutoDownload={(v) =>
                  void props.onSaveNativeSettings({
                    ...props.nativeSettings,
                    autoDownloadUpdate: v,
                  })
                }
                updateState={props.updateState}
                onCheckUpdate={props.onCheckUpdate}
                onInstallUpdate={props.onInstallUpdate}
                onSkipUpdate={props.onSkipUpdate}
                onRelaunch={props.onRelaunch}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
