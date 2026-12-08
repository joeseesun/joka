/**
 * [INPUT]: depends on lucide-react icons, logoMark from ../assets/logo.png, ExportFormat from ../core/types, Tooltip/Popover/ShortcutList from ../components/ui/, UpdatePill from ../components/UpdatePill, prettyShortcut/hideWindowNative from ../native/bridge, IS_MAC/prettyCombo/resolveShortcutMap/ShortcutMap/StudioActionId from ../lib/shortcuts, UpdateState from ./useStudioIntegrations
 * [OUTPUT]: exports StudioHeader frameless draggable toolbar: brand logo, clickable capture shortcut pill, undo/redo, AI Studio trigger, Lookbook, non-intrusive UpdatePill, More popover, Settings gear button, export controls with busy states & dynamic shortcuts, and far-right close button
 * [POS]: top action bar of src/studio/App.tsx replacing the native window titlebar. Header uses joka-drag-region while interactive button clusters use joka-no-drag.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import {
  Camera,
  Copy,
  Dices,
  Download,
  Eraser,
  Feather,
  FolderDown,
  GalleryHorizontalEnd,
  HeartHandshake,
  Inbox,
  Keyboard,
  Loader2,
  MoreHorizontal,
  Redo2,
  RefreshCw,
  ScanText,
  Settings,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import logoMark from '../assets/logo.png';
import type { ExportFormat } from '../core/types';
import {
  IS_MAC,
  prettyCombo,
  resolveShortcutMap,
  type ShortcutMap,
  type StudioActionId,
} from '../lib/shortcuts';
import { Tooltip } from '../components/ui/Tooltip';
import { Popover } from '../components/ui/Popover';
import { ShortcutList } from '../components/ui/ShortcutList';
import { UpdatePill } from '../components/UpdatePill';
import { hideWindowNative, prettyShortcut } from '../native/bridge';
import type { SettingsTabId } from '../components/settings/SettingsModal';
import type { UpdateState } from './useStudioIntegrations';

interface StudioHeaderProps {
  themeName: string;
  ratioName: string;
  shortcut: string;
  dockMode?: string;
  customShortcuts: ShortcutMap;
  exportReady: boolean;
  exportingSingle: boolean;
  exportingAll: boolean;
  slideCount: number;
  exportFormat: ExportFormat;
  canUndo: boolean;
  canRedo: boolean;
  basketCount?: number;
  onFlushBasket?: () => void;
  onClearBasket?: () => void;
  onTriggerAreaOCR?: () => void;
  onTriggerAreaScreenshot?: () => void;
  updateState: UpdateState;
  dismissedUpdateKey: string | null;
  onDismissUpdatePill: (key: string) => void;
  onInstallUpdate: () => Promise<void>;
  onRelaunch: () => void;
  onSkipUpdate: (version: string) => Promise<void>;
  onUndo: () => void;
  onRedo: () => void;
  hasCanvasContent?: boolean;
  onClearCanvas?: () => void;
  onOpenAiStudio: () => void;
  onOpenLookbook: () => void;
  onRandomInspiration: () => void;
  onOpenSettings: (tab?: SettingsTabId) => void;
  onCheckUpdate: () => void;
  onCopy: () => void;
  onDownloadAll: () => void;
  onDownload: () => void;
}

const MENU_ITEM =
  'flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[12px] font-medium text-[#181426] transition hover:bg-[#F5F4FA]';

export function StudioHeader({
  themeName,
  ratioName,
  shortcut,
  dockMode,
  customShortcuts,
  exportReady,
  exportingSingle,
  exportingAll,
  slideCount,
  exportFormat,
  canUndo,
  canRedo,
  basketCount = 0,
  onFlushBasket,
  onClearBasket,
  onTriggerAreaOCR,
  onTriggerAreaScreenshot,
  updateState,
  dismissedUpdateKey,
  onDismissUpdatePill,
  onInstallUpdate,
  onRelaunch,
  onSkipUpdate,
  onUndo,
  onRedo,
  hasCanvasContent = false,
  onClearCanvas,
  onOpenAiStudio,
  onOpenLookbook,
  onRandomInspiration,
  onOpenSettings,
  onCheckUpdate,
  onCopy,
  onDownloadAll,
  onDownload,
}: StudioHeaderProps) {
  const hasUpdate =
    updateState.phase === 'available' || updateState.phase === 'ready';
  const shortcutMap = resolveShortcutMap(customShortcuts);
  const tipKey = (id: StudioActionId): string | undefined => {
    const combo = shortcutMap[id]?.[0];
    return combo ? prettyCombo(combo) : undefined;
  };

  return (
    <header className="joka-drag-region relative z-30 flex h-13 shrink-0 items-center justify-between gap-3 rounded-2xl border border-[#ECE9F5] bg-white px-3.5 shadow-[0_6px_24px_-8px_rgba(45,29,88,0.10)]">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex shrink-0 items-center gap-2">
          <img
            src={logoMark}
            alt="Joka"
            className="h-7 w-7 shrink-0 rounded-lg object-contain"
          />
          <h1 className="shrink-0 text-[15px] font-bold tracking-tight text-[#181426]">
            Joka
          </h1>
        </div>

        {shortcut && (
          <div className="joka-no-drag hidden sm:inline-flex">
            <Tooltip content="点击修改全局划词快捷键" side="bottom" align="left">
              <button
                type="button"
                onClick={() => onOpenSettings('shortcuts')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E6E3F0] bg-[#F7F6FC] px-2.5 py-0.5 text-[11px] font-medium text-[#57506E] transition hover:border-[#C4B5FD] hover:bg-[#F4F0FF] hover:text-[#181426]"
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-[#02CBDA]"
                />
                <span>划词</span>
                <kbd className="font-mono font-semibold text-[#181426]">
                  {prettyShortcut(shortcut)}
                </kbd>
              </button>
            </Tooltip>
          </div>
        )}

        {basketCount > 0 && onFlushBasket && (
          <div className="joka-no-drag inline-flex items-center gap-0.5 rounded-full border border-[#DDD6FE] bg-[#F5F0FF] p-0.5 text-[11px] font-semibold text-[#6D28D9]">
            <Tooltip content="把摘录篮全部片段合成多图组图" side="bottom">
              <button
                type="button"
                onClick={onFlushBasket}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 transition hover:bg-white"
              >
                <Inbox size={12} />
                <span>摘录篮 {basketCount} · 合成组图</span>
              </button>
            </Tooltip>
            {onClearBasket && (
              <Tooltip content="清空摘录篮" side="bottom">
                <button
                  type="button"
                  aria-label="清空摘录篮"
                  onClick={onClearBasket}
                  className="rounded-full p-1 text-[#8C85A3] transition hover:bg-white hover:text-rose-600"
                >
                  <Trash2 size={11} />
                </button>
              </Tooltip>
            )}
          </div>
        )}

        <span className="hidden truncate rounded-full bg-[#F5F4FA] px-2.5 py-0.5 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] xl:inline-block">
          {themeName} · {ratioName}
        </span>
      </div>

      <div className="joka-no-drag flex shrink-0 items-center gap-1.5">
        <div className="mr-0.5 hidden items-center gap-0.5 rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-0.5 sm:inline-flex">
          <Tooltip content="撤销" shortcut={IS_MAC ? '⌘Z' : 'Ctrl+Z'} side="bottom">
            <button
              type="button"
              aria-label="撤销样式更改"
              disabled={!canUndo}
              onClick={onUndo}
              className="rounded-lg p-1.5 text-[#57506E] transition hover:bg-white hover:text-[#181426] hover:shadow-2xs disabled:opacity-30"
            >
              <Undo2 size={13} />
            </button>
          </Tooltip>
          <Tooltip content="重做" shortcut={IS_MAC ? '⇧⌘Z' : 'Ctrl+Shift+Z'} side="bottom">
            <button
              type="button"
              aria-label="重做样式更改"
              disabled={!canRedo}
              onClick={onRedo}
              className="rounded-lg p-1.5 text-[#57506E] transition hover:bg-white hover:text-[#181426] hover:shadow-2xs disabled:opacity-30"
            >
              <Redo2 size={13} />
            </button>
          </Tooltip>
        </div>

        <Tooltip content="AI 创作与小红书拆多图" shortcut={tipKey('aiStudio')} side="bottom">
          <button
            type="button"
            aria-label="AI 创作"
            onClick={onOpenAiStudio}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#DFD5FA] bg-[#F4F0FF] px-3 text-[12px] font-semibold text-[#6D28D9] transition hover:border-[#C4B5FD] hover:bg-[#EBE4FF]"
          >
            <Feather size={13} className="text-[#7C3AED]" />
            <span className="hidden md:inline">AI 创作</span>
          </button>
        </Tooltip>

        <Tooltip content="灵感画廊" shortcut={tipKey('lookbook')} side="bottom">
          <button
            type="button"
            aria-label="灵感画廊"
            onClick={onOpenLookbook}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#E6E3F0] bg-white px-2.5 text-[12px] font-semibold text-[#181426] transition hover:border-[#D4CEE6] hover:bg-[#F7F6FC]"
          >
            <GalleryHorizontalEnd size={13} className="text-[#7C3AED]" />
            <span className="hidden lg:inline">灵感画廊</span>
          </button>
        </Tooltip>

        <Tooltip content="随机灵感" shortcut={tipKey('random')} side="bottom">
          <button
            type="button"
            aria-label="随机灵感"
            onClick={onRandomInspiration}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E6E3F0] bg-white text-[#57506E] transition hover:border-[#D4CEE6] hover:bg-[#F7F6FC] hover:text-[#7C3AED]"
          >
            <Dices size={14} />
          </button>
        </Tooltip>

        <UpdatePill
          updateState={updateState}
          dismissedUpdateKey={dismissedUpdateKey}
          onDismissForSession={onDismissUpdatePill}
          onInstallUpdate={onInstallUpdate}
          onRelaunch={onRelaunch}
          onSkipVersion={onSkipUpdate}
        />

        <Popover label="更多" trigger={<MoreHorizontal size={14} />}>
          {(close) => (
            <>
              {onTriggerAreaOCR && (
                <button
                  type="button"
                  className={MENU_ITEM}
                  onClick={() => {
                    onTriggerAreaOCR();
                    close();
                  }}
                >
                  <ScanText size={13} className="text-[#7C3AED]" />
                  <span className="flex-1 whitespace-nowrap">区域截屏离线 OCR</span>
                  <kbd className="rounded bg-[#F5F4FA] px-1.5 py-0.5 font-mono text-[10px] text-[#8C85A3]">
                    ⌥⇧⌘S
                  </kbd>
                </button>
              )}
              {onTriggerAreaScreenshot && (
                <button
                  type="button"
                  className={MENU_ITEM}
                  onClick={() => {
                    onTriggerAreaScreenshot();
                    close();
                  }}
                >
                  <Camera size={13} className="text-[#7C3AED]" />
                  <span className="flex-1 whitespace-nowrap">区域截屏直出丝绸卡</span>
                </button>
              )}
              <button
                type="button"
                className={MENU_ITEM}
                onClick={() => {
                  onRandomInspiration();
                  close();
                }}
              >
                <Dices size={13} className="text-[#7C3AED]" />
                <span className="flex-1">随机灵感</span>
                {tipKey('random') && (
                  <kbd className="rounded bg-[#F5F4FA] px-1.5 py-0.5 font-mono text-[10px] text-[#8C85A3]">
                    {tipKey('random')}
                  </kbd>
                )}
              </button>
              {onClearCanvas && (
                <button
                  type="button"
                  disabled={!hasCanvasContent}
                  className={`${MENU_ITEM} disabled:opacity-40`}
                  onClick={() => {
                    onClearCanvas();
                    close();
                  }}
                >
                  <Eraser size={13} className="text-rose-500" />
                  <span className="flex-1 whitespace-nowrap">清空画布内容</span>
                  <kbd className="rounded bg-[#F5F4FA] px-1.5 py-0.5 font-mono text-[10px] text-[#8C85A3]">
                    {IS_MAC ? '⇧⌘⌫' : 'Ctrl+Shift+⌫'}
                  </kbd>
                </button>
              )}
              <button
                type="button"
                className={MENU_ITEM}
                onClick={() => {
                  onOpenSettings('shortcuts');
                  close();
                }}
              >
                <Keyboard size={13} className="text-[#7C3AED]" />
                <span className="flex-1">自定义快捷键…</span>
              </button>
              <button
                type="button"
                className={MENU_ITEM}
                onClick={() => {
                  onCheckUpdate();
                  onOpenSettings('about');
                  close();
                }}
              >
                <RefreshCw size={13} className="text-[#7C3AED]" />
                <span className="flex-1">检查在线更新</span>
                {hasUpdate && (
                  <span className="h-2 w-2 rounded-full bg-[#02CBDA]" />
                )}
              </button>
              <button
                type="button"
                className={MENU_ITEM}
                onClick={() => {
                  onOpenSettings('about');
                  close();
                }}
              >
                <HeartHandshake size={13} className="text-[#7C3AED]" />
                <span className="flex-1">赞赏与关注公众号</span>
              </button>
              <div className="my-1 border-t border-[#ECE9F5]" />
              <ShortcutList customShortcuts={customShortcuts} />
            </>
          )}
        </Popover>

        <Tooltip content="偏好设置" shortcut={tipKey('settings')} side="bottom">
          <button
            type="button"
            aria-label="打开偏好设置"
            onClick={() => onOpenSettings('general')}
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E6E3F0] bg-white text-[#57506E] transition hover:border-[#D4CEE6] hover:bg-[#F7F6FC] hover:text-[#181426]"
          >
            <Settings size={14} />
            {hasUpdate && (
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#02CBDA] ring-2 ring-white"
              />
            )}
          </button>
        </Tooltip>

        <div className="mx-0.5 hidden h-4 w-px bg-[#E6E3F0] sm:block" />

        <Tooltip content="复制图片" shortcut={tipKey('copy')} side="bottom">
          <button
            type="button"
            aria-label="复制图片"
            onClick={onCopy}
            disabled={!exportReady}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#E6E3F0] bg-white px-2.5 text-[12px] font-semibold text-[#181426] shadow-2xs transition hover:border-[#D4CEE6] hover:bg-[#F7F6FC] disabled:opacity-50"
          >
            <Copy size={13} className="text-[#57506E]" />
            <span className="hidden md:inline">复制</span>
          </button>
        </Tooltip>

        {slideCount > 1 && (
          <Tooltip content="导出全部组图到文件夹" shortcut={tipKey('downloadZip')} side="bottom">
            <button
              type="button"
              onClick={onDownloadAll}
              disabled={!exportReady || exportingAll}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#E6E3F0] bg-white px-2.5 text-[12px] font-semibold text-[#181426] shadow-2xs transition hover:border-[#D4CEE6] hover:bg-[#F7F6FC] disabled:opacity-50"
            >
              {exportingAll ? (
                <Loader2 size={13} className="animate-spin text-[#7C3AED]" />
              ) : (
                <FolderDown size={13} className="text-[#57506E]" />
              )}
              <span>{exportingAll ? '导出中…' : `全部 ${slideCount} 张`}</span>
            </button>
          </Tooltip>
        )}

        <Tooltip content="保存当前海报" shortcut={tipKey('download')} side="bottom">
          <button
            type="button"
            onClick={onDownload}
            disabled={!exportReady || exportingSingle}
            className="joka-btn-primary inline-flex h-8 items-center gap-1.5 rounded-xl px-3.5 text-[12px] font-semibold text-white disabled:opacity-50"
          >
            {exportingSingle ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Download size={13} />
            )}
            <span>{exportingSingle ? '导出中…' : `下载 ${exportFormat.toUpperCase()}`}</span>
          </button>
        </Tooltip>

        <Tooltip
          content={IS_MAC && dockMode === 'always' ? '隐藏窗口' : '隐藏到菜单栏'}
          shortcut={IS_MAC ? '⌘W' : 'Ctrl+W'}
          side="bottom"
          align="right"
        >
          <button
            type="button"
            aria-label="隐藏窗口"
            onClick={hideWindowNative}
            className="ml-0.5 inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] text-[#57506E] transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
          >
            <X size={14} />
          </button>
        </Tooltip>
      </div>
    </header>
  );
}
