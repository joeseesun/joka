/**
 * [INPUT]: depends on lucide-react icons, ExportFormat from ../core/types, Tooltip/Popover/ShortcutList from ../components/ui/, prettyShortcut from ../native/bridge
 * [OUTPUT]: exports StudioHeader top toolbar: undo/redo, lookbook, copy, export as primary actions; the global capture shortcut chip; random inspiration and shortcut sheet folded into the "更多" Popover
 * [POS]: top action bar of src/studio/App.tsx. It is a z-30 stacking context so its Popover and Tooltips float above the preview stage and control panel.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import {
  Archive,
  Copy,
  Dices,
  Download,
  MoreHorizontal,
  Redo2,
  Sparkles,
  Undo2,
} from 'lucide-react';
import type { ExportFormat } from '../core/types';
import { Tooltip } from '../components/ui/Tooltip';
import { Popover } from '../components/ui/Popover';
import { ShortcutList } from '../components/ui/ShortcutList';
import { prettyShortcut } from '../native/bridge';

interface StudioHeaderProps {
  themeName: string;
  ratioName: string;
  shortcut: string;
  exportReady: boolean;
  slideCount: number;
  exportFormat: ExportFormat;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenLookbook: () => void;
  onRandomInspiration: () => void;
  onCopy: () => void;
  onDownloadZip: () => void;
  onDownload: () => void;
}

const MENU_ITEM =
  'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] font-medium text-stone-700 transition hover:bg-stone-100';

export function StudioHeader({
  themeName,
  ratioName,
  shortcut,
  exportReady,
  slideCount,
  exportFormat,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenLookbook,
  onRandomInspiration,
  onCopy,
  onDownloadZip,
  onDownload,
}: StudioHeaderProps) {
  return (
    <header className="relative z-30 flex h-13 shrink-0 items-center justify-between gap-3 border-b border-stone-200/80 bg-white px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <h1 className="shrink-0 text-[14px] font-bold tracking-tight text-stone-900">
          Joka
        </h1>
        {shortcut && (
          <span
            title="在任意 App 选中文字，按快捷键生成海报"
            className="hidden shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 sm:inline-flex"
          >
            划词
            <kbd className="font-mono">{prettyShortcut(shortcut)}</kbd>
          </span>
        )}
        <span className="hidden truncate rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-500 xl:inline-block">
          {themeName} · {ratioName}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <div className="mr-1 hidden items-center gap-0.5 rounded-lg border border-stone-200 bg-white p-0.5 sm:inline-flex">
          <Tooltip content="撤销" shortcut="⌘Z" side="bottom">
            <button
              type="button"
              aria-label="撤销样式更改"
              disabled={!canUndo}
              onClick={onUndo}
              className="rounded-md p-1 text-stone-600 transition hover:bg-stone-100 disabled:opacity-30"
            >
              <Undo2 size={13} />
            </button>
          </Tooltip>
          <Tooltip content="重做" shortcut="⇧⌘Z" side="bottom">
            <button
              type="button"
              aria-label="重做样式更改"
              disabled={!canRedo}
              onClick={onRedo}
              className="rounded-md p-1 text-stone-600 transition hover:bg-stone-100 disabled:opacity-30"
            >
              <Redo2 size={13} />
            </button>
          </Tooltip>
        </div>

        <Tooltip content="灵感画廊" shortcut="G" side="bottom">
          <button
            type="button"
            aria-label="灵感画廊"
            onClick={onOpenLookbook}
            className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50/70 px-2.5 py-1.5 text-[12px] font-medium text-orange-800 transition hover:bg-orange-100"
          >
            <Sparkles size={13} />
            <span className="hidden lg:inline">灵感画廊</span>
          </button>
        </Tooltip>

        <Popover label="更多" trigger={<MoreHorizontal size={14} />}>
          {(close) => (
            <>
              <button
                type="button"
                className={MENU_ITEM}
                onClick={() => {
                  onRandomInspiration();
                  close();
                }}
              >
                <Dices size={13} className="text-stone-500" />
                <span className="flex-1">随机灵感</span>
                <kbd className="font-mono text-[10px] text-stone-400">R</kbd>
              </button>
              <div className="my-1 border-t border-stone-100" />
              <ShortcutList />
            </>
          )}
        </Popover>

        <Tooltip content="复制图片" shortcut="⇧⌘C" side="bottom">
          <button
            type="button"
            aria-label="复制图片"
            onClick={onCopy}
            disabled={!exportReady}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-stone-800 shadow-2xs transition hover:bg-stone-50 disabled:opacity-50"
          >
            <Copy size={13} />
            <span className="hidden md:inline">复制</span>
          </button>
        </Tooltip>

        {slideCount > 1 && (
          <button
            type="button"
            onClick={onDownloadZip}
            disabled={!exportReady}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-stone-800 shadow-2xs transition hover:bg-stone-50 disabled:opacity-50"
          >
            <Archive size={13} />
            <span>全部 {slideCount} 张</span>
          </button>
        )}

        <button
          type="button"
          onClick={onDownload}
          disabled={!exportReady}
          className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-[12px] font-semibold text-white shadow-xs transition hover:bg-stone-800 disabled:opacity-50"
        >
          <Download size={13} />
          <span>下载 {exportFormat.toUpperCase()}</span>
        </button>

      </div>
    </header>
  );
}
