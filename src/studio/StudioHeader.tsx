/**
 * [INPUT]: depends on lucide-react icons, logoMark from ../assets/logo.png, ExportFormat from ../core/types, Tooltip/Popover/ShortcutList from ../components/ui/, prettyShortcut from ../native/bridge
 * [OUTPUT]: exports StudioHeader floating glass toolbar: brand logo, capture shortcut chip, undo/redo, lookbook, quick random inspiration, more popover, copy, and primary solid-violet export
 * [POS]: top action bar of src/studio/App.tsx. It is a z-30 stacking context without overflow-hidden so its Popover and Tooltips float cleanly above the preview stage and control panel.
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
import logoMark from '../assets/logo.png';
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
  'flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[12px] font-medium text-[#181426] transition hover:bg-[#F5F4FA]';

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
    <header className="relative z-30 flex h-13 shrink-0 items-center justify-between gap-3 rounded-2xl border border-white/85 bg-white/85 px-3.5 shadow-[0_6px_24px_-8px_rgba(45,29,88,0.10)] backdrop-blur-xl">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex shrink-0 items-center gap-2">
          <img
            src={logoMark}
            alt="Joka"
            className="h-7 w-7 shrink-0 rounded-lg object-contain drop-shadow-[0_2px_6px_rgba(124,58,237,0.22)]"
          />
          <h1 className="shrink-0 text-[15px] font-bold tracking-tight text-[#181426]">
            Joka
          </h1>
        </div>

        {shortcut && (
          <Tooltip content="在任意 App 选中文字，按快捷键生成海报" side="bottom" align="left">
            <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-[#E6E3F0] bg-[#F7F6FC] px-2.5 py-0.5 text-[11px] font-medium text-[#57506E] sm:inline-flex">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-[#02CBDA] shadow-[0_0_6px_rgba(2,203,218,0.85)]"
              />
              <span>划词</span>
              <kbd className="font-mono font-semibold text-[#181426]">
                {prettyShortcut(shortcut)}
              </kbd>
            </span>
          </Tooltip>
        )}

        <span className="hidden truncate rounded-full bg-[#F5F4FA] px-2.5 py-0.5 text-[11px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0] xl:inline-block">
          {themeName} · {ratioName}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <div className="mr-0.5 hidden items-center gap-0.5 rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-0.5 sm:inline-flex">
          <Tooltip content="撤销" shortcut="⌘Z" side="bottom">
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
          <Tooltip content="重做" shortcut="⇧⌘Z" side="bottom">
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

        <Tooltip content="灵感画廊" shortcut="G" side="bottom">
          <button
            type="button"
            aria-label="灵感画廊"
            onClick={onOpenLookbook}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#DFD5FA] bg-[#F4F0FF] px-3 text-[12px] font-semibold text-[#6D28D9] shadow-2xs transition hover:border-[#C4B5FD] hover:bg-[#EBE4FF]"
          >
            <Sparkles size={13} className="text-[#7C3AED]" />
            <span className="hidden lg:inline">灵感画廊</span>
          </button>
        </Tooltip>

        <Tooltip content="随机灵感" shortcut="R" side="bottom">
          <button
            type="button"
            aria-label="随机灵感"
            onClick={onRandomInspiration}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E6E3F0] bg-white text-[#57506E] transition hover:border-[#D4CEE6] hover:bg-[#F7F6FC] hover:text-[#7C3AED]"
          >
            <Dices size={14} />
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
                <Dices size={13} className="text-[#7C3AED]" />
                <span className="flex-1">随机灵感</span>
                <kbd className="rounded bg-[#F5F4FA] px-1.5 py-0.5 font-mono text-[10px] text-[#8C85A3]">
                  R
                </kbd>
              </button>
              <div className="my-1 border-t border-[#ECE9F5]" />
              <ShortcutList />
            </>
          )}
        </Popover>

        <div className="mx-0.5 hidden h-4 w-px bg-[#E6E3F0] sm:block" />

        <Tooltip content="复制图片" shortcut="⇧⌘C" side="bottom">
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
          <button
            type="button"
            onClick={onDownloadZip}
            disabled={!exportReady}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#E6E3F0] bg-white px-2.5 text-[12px] font-semibold text-[#181426] shadow-2xs transition hover:border-[#D4CEE6] hover:bg-[#F7F6FC] disabled:opacity-50"
          >
            <Archive size={13} className="text-[#57506E]" />
            <span>全部 {slideCount} 张</span>
          </button>
        )}

        <button
          type="button"
          onClick={onDownload}
          disabled={!exportReady}
          className="joka-btn-primary inline-flex h-8 items-center gap-1.5 rounded-xl px-3.5 text-[12px] font-semibold text-white disabled:opacity-50"
        >
          <Download size={13} />
          <span>下载 {exportFormat.toUpperCase()}</span>
        </button>
      </div>
    </header>
  );
}
