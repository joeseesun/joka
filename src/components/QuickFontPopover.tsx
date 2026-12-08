/**
 * [INPUT]: depends on react, lucide-react, PosterFont from ../core/types
 * [OUTPUT]: exports QuickFontPopover inline HUD font switcher supporting global or single-slide font application
 * [POS]: floating font selector anchored to PosterPreview's HUD pill inside src/components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, RotateCcw, X } from 'lucide-react';
import type { PosterFont } from '../core/types';

interface QuickFontPopoverProps {
  open: boolean;
  fonts: PosterFont[];
  globalFontId: string;
  activeSlideFontId: string;
  slideIndex: number;
  slideTotal: number;
  hasOverride: boolean;
  loadingFontId: string | null;
  fontScale?: number;
  globalFontScale?: number;
  onChangeFontScale?: (scale: number, scope?: 'single' | 'all') => void;
  onClose: () => void;
  onSelectAll: (fontId: string) => void;
  onSelectSingle: (slideIndex: number, fontId: string) => void;
  onResetSingle: (slideIndex: number) => void;
}

export function QuickFontPopover({
  open,
  fonts,
  globalFontId,
  activeSlideFontId,
  slideIndex,
  slideTotal,
  hasOverride,
  loadingFontId,
  fontScale,
  globalFontScale,
  onChangeFontScale,
  onClose,
  onSelectAll,
  onSelectSingle,
  onResetSingle,
}: QuickFontPopoverProps) {
  const [scope, setScope] = useState<'all' | 'single'>(slideTotal > 1 ? 'single' : 'all');
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setScope(slideTotal > 1 ? 'single' : 'all');
  }, [open, slideTotal]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, onClose]);

  if (!open) return null;

  const effectiveScope = slideTotal > 1 ? scope : 'all';
  const currentId = effectiveScope === 'single' ? activeSlideFontId : globalFontId;
  const activeScale =
    effectiveScope === 'single' ? fontScale : (globalFontScale ?? fontScale);

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label="快捷切换字体"
      className="w-[304px] rounded-2xl border border-[#E6E3F0] bg-white p-3 text-[#181426] shadow-[0_22px_54px_-14px_rgba(24,20,38,0.34)]"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[12px] font-bold text-[#181426]">快捷切换字体</span>
        <div className="flex items-center gap-1.5">
          {slideTotal > 1 && hasOverride && (
            <button
              type="button"
              onClick={() => {
                onResetSingle(slideIndex);
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[#E6E3F0] bg-[#FAF9FE] px-2 py-0.5 text-[10.5px] font-medium text-[#6D28D9] transition hover:border-[#C4B5FD]"
            >
              <RotateCcw size={10} />
              <span>恢复统一字体</span>
            </button>
          )}
          <button
            type="button"
            aria-label="关闭字体弹窗"
            onClick={onClose}
            className="rounded-lg p-1 text-[#8C85A3] transition hover:bg-[#F3F1FA] hover:text-[#181426]"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {slideTotal > 1 && (
        <div className="mb-2.5 grid grid-cols-2 gap-1 rounded-xl bg-[#F3F1FA] p-1">
          <button
            type="button"
            onClick={() => setScope('single')}
            className={`rounded-lg py-1 text-[11px] font-semibold transition ${
              scope === 'single'
                ? 'bg-white text-[#6D28D9] shadow-2xs ring-1 ring-[#DDD6FE]'
                : 'text-[#57506E] hover:text-[#181426]'
            }`}
          >
            仅修改第 {slideIndex + 1} 张
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`rounded-lg py-1 text-[11px] font-semibold transition ${
              scope === 'all'
                ? 'bg-white text-[#181426] shadow-2xs ring-1 ring-[#E6E3F0]'
                : 'text-[#57506E] hover:text-[#181426]'
            }`}
          >
            应用全部 {slideTotal} 张
          </button>
        </div>
      )}

      {typeof activeScale === 'number' && onChangeFontScale && (
        <div className="mb-2 flex items-center gap-2 rounded-xl border border-[#ECE9F5] bg-[#FAF9FE] px-2.5 py-1.5">
          <span className="shrink-0 text-[11px] font-semibold text-[#57506E]">
            {effectiveScope === 'single' ? '本页字号' : '字号'}
          </span>
          <button
            type="button"
            aria-label="减小字号"
            disabled={activeScale <= 0.75}
            onClick={() =>
              onChangeFontScale(
                Math.max(0.75, Math.round((activeScale - 0.05) * 100) / 100),
                effectiveScope,
              )
            }
            className="rounded border border-[#E6E3F0] bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-[#57506E] disabled:opacity-40"
          >
            A-
          </button>
          <input
            type="range"
            min={0.75}
            max={1.45}
            step={0.05}
            value={activeScale}
            onChange={(e) => onChangeFontScale(Number(e.target.value), effectiveScope)}
            className="joka-range min-w-0 flex-1"
          />
          <button
            type="button"
            aria-label="增大字号"
            disabled={activeScale >= 1.45}
            onClick={() =>
              onChangeFontScale(
                Math.min(1.45, Math.round((activeScale + 0.05) * 100) / 100),
                effectiveScope,
              )
            }
            className="rounded border border-[#E6E3F0] bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-[#57506E] disabled:opacity-40"
          >
            A+
          </button>
          <span className="min-w-[34px] text-right font-mono text-[10.5px] font-semibold text-[#6D28D9] tabular-nums">
            {Math.round(activeScale * 100)}%
          </span>
        </div>
      )}

      <div className="max-h-[240px] space-y-1 overflow-y-auto pr-0.5">
        {fonts.map((font) => {
          const active = currentId === font.id;
          const busy = loadingFontId === font.id;
          return (
            <button
              key={font.id}
              type="button"
              onClick={() => {
                if (effectiveScope === 'single') {
                  onSelectSingle(slideIndex, font.id);
                } else {
                  onSelectAll(font.id);
                }
                onClose();
              }}
              className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left transition ${
                active
                  ? 'border-[#7C3AED] bg-[#F5F0FF] ring-1 ring-[#7C3AED]/15'
                  : 'border-transparent hover:border-[#E6E3F0] hover:bg-[#F8F7FC]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E6E3F0] bg-white text-[13px] font-semibold text-[#181426]"
                  style={{ fontFamily: font.family }}
                >
                  永
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-semibold text-[#181426]">
                    {font.name}
                  </p>
                  <p className="truncate text-[10px] text-[#8C85A3]">{font.tag}</p>
                </div>
              </div>
              {busy ? (
                <Loader2 size={13} className="shrink-0 animate-spin text-[#7C3AED]" />
              ) : active ? (
                <Check size={13} className="shrink-0 text-[#7C3AED]" />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
