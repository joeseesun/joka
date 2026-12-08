/**
 * [INPUT]: depends on react, lucide-react, Settings/FoundAgent/FoundLocalServer/AppInfo/Status from ../../native/bridge, ShortcutMap from ../../lib/shortcuts, ExportFormat/UserPrefs from ../../core/types, settingsSearch, and 5 progressive-disclosure section subpanels
 * [OUTPUT]: exports SettingsModal full-window independent Settings workspace (Linear/Apple Settings style with ← 返回画布 frameless bar, instant search navigation, and 5 calm progressive-disclosure sections) and re-exports SettingsTabId
 * [POS]: full-window settings view inside src/components/settings/, seamlessly taking over the studio window without losing canvas state
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Cpu,
  Globe,
  HeartHandshake,
  Keyboard,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { ExportFormat, UserPrefs } from '../../core/types';
import type {
  AppInfo,
  FoundAgent,
  FoundLocalServer,
  Settings,
  Status,
} from '../../native/bridge';
import type { UpdateState } from '../../studio/useStudioIntegrations';
import type { ShortcutMap } from '../../lib/shortcuts';
import { AboutSupportPanel } from './AboutSupportPanel';
import { AdvancedSettingsPanel } from './AdvancedSettingsPanel';
import { AiModelSettings } from './AiModelSettings';
import { GeneralSettingsPanel } from './GeneralSettingsPanel';
import { ShortcutSettingsPanel } from './ShortcutSettingsPanel';
import {
  searchSettingsItems,
  type SettingsTabId,
} from './settingsSearch';

export type { SettingsTabId };

interface NavItemDef {
  id: SettingsTabId;
  group: 'core' | 'system';
  label: string;
  subtitle: string;
  desc: string;
  icon: typeof Cpu;
}

const NAV_ITEMS: NavItemDef[] = [
  {
    id: 'general',
    group: 'core',
    label: '常规与工作流',
    subtitle: '开机启动、Dock 显隐、抓图方式与文件导出偏好',
    desc: '启动、抓图与导出',
    icon: SlidersHorizontal,
  },
  {
    id: 'ai',
    group: 'core',
    label: 'AI 与本机模型',
    subtitle: '本机免 Key CLI、本机推理服务自动探测与云端 API 模型管理',
    desc: '本机推理、CLI 与 API',
    icon: Cpu,
  },
  {
    id: 'shortcuts',
    group: 'core',
    label: '快捷键与权限',
    subtitle: '系统抓取与 OCR 授权状态、全局热键与工作室键位定制',
    desc: '权限、热键与键位',
    icon: Keyboard,
  },
  {
    id: 'advanced',
    group: 'system',
    label: '图库与高级网络',
    subtitle: 'Unsplash 图库接入、网络代理与后台自动更新策略',
    desc: 'Unsplash、代理与策略',
    icon: Globe,
  },
  {
    id: 'about',
    group: 'system',
    label: '关于与更新',
    subtitle: '当前版本信息、在线更新检查、更新日志与联系作者',
    desc: '更新日志与支持',
    icon: HeartHandshake,
  },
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
  localServers: FoundLocalServer[];
  localServersChecking: boolean;
  onDetectLocalServers: () => Promise<void>;
  nativeStatus: Status | null;
  onSetGlobalShortcut: (accelerator: string) => Promise<void>;
  onSetAiShortcut: (accelerator: string) => Promise<void>;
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
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setSearchQuery('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    contentRef.current?.scrollTo({ top: 0 });
  }, [open, tab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (searchQuery.trim()) {
          setSearchQuery('');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, searchQuery, onClose]);

  const searchResults = useMemo(
    () => searchSettingsItems(searchQuery),
    [searchQuery],
  );

  if (!open) return null;

  const hasUpdateDot =
    updateState.phase === 'available' || updateState.phase === 'ready';
  const activeNav = NAV_ITEMS.find((i) => i.id === tab) ?? NAV_ITEMS[0]!;
  const coreNavItems = NAV_ITEMS.filter((i) => i.group === 'core');
  const systemNavItems = NAV_ITEMS.filter((i) => i.group === 'system');
  const needsPermissionsDot = Boolean(
    props.nativeStatus && !props.nativeStatus.trusted,
  );

  const renderNavButton = (item: NavItemDef) => {
    const Icon = item.icon;
    const active = tab === item.id;
    const showDot =
      (item.id === 'about' && hasUpdateDot) ||
      (item.id === 'shortcuts' && needsPermissionsDot);
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onChangeTab(item.id);
          setSearchQuery('');
        }}
        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
          active
            ? 'bg-white text-[#181426] shadow-2xs ring-1 ring-[#DFD5FA]'
            : 'text-[#57506E] hover:bg-white/75 hover:text-[#181426]'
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
            <span className="truncate text-[12.5px] font-semibold leading-tight">
              {item.label}
            </span>
            {showDot && (
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  item.id === 'about' ? 'bg-[#02CBDA]' : 'bg-[#F59E0B]'
                }`}
              />
            )}
          </div>
          <p className="truncate text-[10.5px] text-[#8C85A3]">{item.desc}</p>
        </div>
      </button>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Joka 设置中心"
      className="fixed inset-0 z-50 flex flex-col bg-[#F5F4FA] text-[#181426]"
    >
      {/* 顶部无边框可拖拽顶栏：← 返回画布 + 当前分类标题 + 版本号 */}
      <header className="joka-drag-region flex h-13 shrink-0 items-center justify-between gap-4 border-b border-[#E6E3F0] bg-white/90 px-4 backdrop-blur-md">
        <div className="joka-no-drag flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E6E3F0] bg-[#FAF9FE] px-3 text-[12px] font-semibold text-[#181426] transition-colors hover:border-[#C4B5FD] hover:bg-[#F4F0FF] hover:text-[#6D28D9]"
          >
            <ArrowLeft size={13} />
            <span>返回画布</span>
            <kbd className="ml-0.5 rounded bg-white px-1 py-0.5 font-mono text-[9.5px] text-[#8C85A3] ring-1 ring-[#E6E3F0]">
              Esc
            </kbd>
          </button>
        </div>

        <div className="min-w-0 flex-1 text-center">
          <h2 className="truncate text-[13.5px] font-bold text-[#181426]">
            {activeNav.label}
          </h2>
          <p className="hidden truncate text-[11px] text-[#8C85A3] sm:block">
            {activeNav.subtitle}
          </p>
        </div>

        <div className="joka-no-drag flex shrink-0 items-center gap-2">
          <span className="rounded-full border border-[#DFD5FA] bg-[#F4F0FF] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#6D28D9]">
            Joka v{props.appInfo.version}
          </span>
        </div>
      </header>

      {/* 全窗双栏工作区：左侧固定导航 + 实时搜索，右侧宽敞阅读列 */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside className="flex w-[244px] shrink-0 flex-col border-r border-[#E6E3F0] bg-[#FAF9FE] p-3">
          {/* 实时搜索设置项 */}
          <div className="relative mb-3">
            <Search
              size={12.5}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8C85A3]"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchResults.length > 0) {
                  e.preventDefault();
                  onChangeTab(searchResults[0]!.tab);
                  setSearchQuery('');
                }
              }}
              placeholder="搜索设置（如 代理 / Qwen / 抓图）"
              className="h-8 w-full rounded-xl border border-[#E6E3F0] bg-white pl-7 pr-7 text-[11.5px] text-[#181426] outline-none transition-colors focus:border-[#7C3AED]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="清除搜索"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#8C85A3] hover:bg-[#F5F4FA] hover:text-[#181426]"
              >
                <X size={11} />
              </button>
            )}
          </div>

          {searchQuery.trim() ? (
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden">
              {searchResults.length > 0 ? (
                searchResults.map((hit) => (
                  <button
                    key={hit.id}
                    type="button"
                    onClick={() => {
                      onChangeTab(hit.tab);
                      setSearchQuery('');
                    }}
                    className="flex w-full flex-col items-start rounded-xl border border-[#ECE9F5] bg-white px-3 py-2 text-left transition-colors hover:border-[#C4B5FD] hover:bg-[#F4F0FF]"
                  >
                    <div className="flex w-full items-center justify-between gap-1.5">
                      <span className="truncate text-[12px] font-semibold text-[#181426]">
                        {hit.title}
                      </span>
                      <span className="shrink-0 whitespace-nowrap rounded-md bg-[#F5F4FA] px-1.5 py-0.5 text-[9.5px] font-medium text-[#6D28D9]">
                        {hit.tabLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-[#57506E]">
                      {hit.desc}
                    </p>
                  </button>
                ))
              ) : (
                <p className="px-2 py-4 text-center text-[11.5px] text-[#8C85A3]">
                  未找到与「{searchQuery.trim()}」相关的设置项
                </p>
              )}
            </div>
          ) : (
            <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden">
              <div className="space-y-1">
                <p className="px-2 text-[10.5px] font-bold tracking-wide text-[#8C85A3]">
                  常用设置
                </p>
                {coreNavItems.map(renderNavButton)}
              </div>

              <div className="space-y-1 border-t border-[#ECE9F5] pt-3">
                <p className="px-2 text-[10.5px] font-bold tracking-wide text-[#8C85A3]">
                  进阶与系统
                </p>
                {systemNavItems.map(renderNavButton)}
              </div>
            </nav>
          )}

          <p className="mt-2 border-t border-[#ECE9F5] px-2 pt-2.5 text-[10.5px] text-[#8C85A3]">
            所有修改自动保存 · ⌘K 快速搜设置
          </p>
        </aside>

        <main
          ref={contentRef}
          className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-white"
        >
          <div
            className={`mx-auto w-full px-6 py-6 sm:px-8 ${
              tab === 'ai' ? 'max-w-[940px]' : 'max-w-[760px]'
            }`}
          >
            {tab === 'general' && (
              <GeneralSettingsPanel
                appInfo={props.appInfo}
                nativeSettings={props.nativeSettings}
                onToggleOpenAtLogin={props.onToggleOpenAtLogin}
                onSaveNativeSettings={props.onSaveNativeSettings}
                exportFormat={props.prefs.typography.exportFormat}
                onChangeExportFormat={props.onChangeDefaultExportFormat}
                onNotify={props.onNotify}
              />
            )}

            {tab === 'ai' && (
              <AiModelSettings
                nativeSettings={props.nativeSettings}
                onSaveNativeSettings={props.onSaveNativeSettings}
                keyState={props.keyState}
                onRefreshKeys={props.onRefreshKeys}
                agents={props.agents}
                agentsChecking={props.agentsChecking}
                onDetectAgents={props.onDetectAgents}
                localServers={props.localServers}
                localServersChecking={props.localServersChecking}
                onDetectLocalServers={props.onDetectLocalServers}
                onNotify={props.onNotify}
              />
            )}

            {tab === 'shortcuts' && (
              <ShortcutSettingsPanel
                appInfo={props.appInfo}
                nativeStatus={props.nativeStatus}
                onGrantAccess={props.onGrantAccess}
                shortcutValue={props.nativeSettings.shortcut || 'Alt+CmdOrCtrl+P'}
                aiShortcut={props.nativeSettings.aiShortcut || 'Alt+CmdOrCtrl+G'}
                silentShortcut={
                  props.nativeSettings.silentShortcut || 'Alt+Shift+CmdOrCtrl+P'
                }
                ocrShortcut={
                  props.nativeSettings.ocrShortcut || 'Alt+Shift+CmdOrCtrl+S'
                }
                basketShortcut={
                  props.nativeSettings.basketShortcut || 'Alt+CmdOrCtrl+A'
                }
                onSetGlobalShortcut={props.onSetGlobalShortcut}
                onSetAiShortcut={props.onSetAiShortcut}
                customShortcuts={props.customShortcuts}
                onSaveCustomShortcuts={props.onSaveCustomShortcuts}
                onNotify={props.onNotify}
              />
            )}

            {tab === 'advanced' && (
              <AdvancedSettingsPanel
                nativeSettings={props.nativeSettings}
                onSaveNativeSettings={props.onSaveNativeSettings}
                onNotify={props.onNotify}
              />
            )}

            {tab === 'about' && (
              <AboutSupportPanel
                appInfo={props.appInfo}
                autoCheckUpdate={props.nativeSettings.autoCheckUpdate !== false}
                autoDownloadUpdate={
                  props.nativeSettings.autoDownloadUpdate !== false
                }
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
        </main>
      </div>
    </div>
  );
}
