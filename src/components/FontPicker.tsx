/**
 * [INPUT]: depends on PosterFont, FontCategory, LatinFontId from ../core/types, FONT_CATEGORIES, LATIN_FONT_PRESETS, FALLBACK_SANS_STACK, FALLBACK_SERIF_STACK, and loadPosterFont from ../core/fonts, ToggleSwitch from ./ui/ToggleSwitch
 * [OUTPUT]: exports FontPicker component with Visual DNA Latin/CJK pairing, series DNA lock, category tabs, live font-name glyph previews, and local font import
 * [POS]: font selection, Visual DNA pairing, & custom TTF/OTF/WOFF2 uploader inside components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Check, Loader2, Trash2, Upload } from 'lucide-react';
import type { FontCategory, LatinFontId, PosterFont } from '../core/types';
import {
  FALLBACK_SANS_STACK,
  FALLBACK_SERIF_STACK,
  FONT_CATEGORIES,
  LATIN_FONT_PRESETS,
  loadPosterFont,
} from '../core/fonts';
import { ToggleSwitch } from './ui/ToggleSwitch';

interface FontPickerProps {
  fonts: PosterFont[];
  selectedFontId: string;
  activeSlideFontId?: string;
  slideIndex?: number;
  slideTotal?: number;
  loadingFontId: string | null;
  fontScale?: number;
  globalFontScale?: number;
  latinFontId?: LatinFontId;
  seriesDnaLock?: boolean;
  onChangeFontScale?: (scale: number, scope?: 'single' | 'all') => void;
  onChangeLatinFont?: (id: LatinFontId) => void;
  onChangeSeriesDnaLock?: (locked: boolean) => void;
  onSelectFont: (id: string) => void;
  onSelectSlideFont?: (slideIndex: number, id: string) => void;
  onImportFont: (file: File) => Promise<void>;
  onDeleteCustomFont: (id: string) => Promise<void>;
}

const FONT_SCALE_PRESETS = [
  { scale: 0.95, label: '精巧 95%' },
  { scale: 1.15, label: '适中 115%' },
  { scale: 1.3, label: '醒目 130%' },
];

export function FontPicker({
  fonts,
  selectedFontId,
  activeSlideFontId,
  slideIndex = 0,
  slideTotal = 1,
  loadingFontId,
  fontScale,
  globalFontScale,
  latinFontId = 'auto',
  seriesDnaLock = true,
  onChangeFontScale,
  onChangeLatinFont,
  onChangeSeriesDnaLock,
  onSelectFont,
  onSelectSlideFont,
  onImportFont,
  onDeleteCustomFont,
}: FontPickerProps) {
  const [scope, setScope] = useState<'single' | 'all'>('single');
  const [activeCategory, setActiveCategory] = useState<'all' | FontCategory>('all');
  const [importing, setImporting] = useState(false);
  const [loadedFamilies, setLoadedFamilies] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isMultiSlide = slideTotal > 1;
  const effectiveScope: 'single' | 'all' = isMultiSlide ? scope : 'all';
  const currentSelectedFontId =
    effectiveScope === 'single' ? (activeSlideFontId ?? selectedFontId) : selectedFontId;
  const currentFontScale =
    effectiveScope === 'single' ? fontScale : (globalFontScale ?? fontScale);

  useEffect(() => {
    const controller = new AbortController();
    const remoteFonts = fonts.filter((f) => f.sources?.length);
    let cursor = 0;

    const worker = async () => {
      while (!controller.signal.aborted && cursor < remoteFonts.length) {
        const font = remoteFonts[cursor++]!;
        const family = await loadPosterFont(font, font.name, controller.signal);
        if (family && !controller.signal.aborted) {
          setLoadedFamilies((prev) =>
            prev[font.id] === family ? prev : { ...prev, [font.id]: family },
          );
        }
      }
    };

    const concurrency = Math.min(3, remoteFonts.length);
    for (let i = 0; i < concurrency; i++) {
      void worker();
    }

    return () => {
      controller.abort();
    };
  }, [fonts]);

  const visibleFonts =
    activeCategory === 'all'
      ? fonts
      : fonts.filter((f) => f.category === activeCategory);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      await onImportFont(file);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-3">
      {isMultiSlide && (
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F2F0F9] p-1">
          <button
            type="button"
            onClick={() => setScope('single')}
            className={`rounded-lg py-1 text-[11px] font-semibold transition-colors ${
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
            className={`rounded-lg py-1 text-[11px] font-semibold transition-colors ${
              scope === 'all'
                ? 'bg-white text-[#181426] shadow-2xs ring-1 ring-[#E6E3F0]'
                : 'text-[#57506E] hover:text-[#181426]'
            }`}
          >
            应用全部 {slideTotal} 张
          </button>
        </div>
      )}

      {typeof currentFontScale === 'number' && onChangeFontScale && (
        <div className="space-y-2 rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[#181426]">
              {effectiveScope === 'single' ? `第 ${slideIndex + 1} 张字号大小` : '字号大小'}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="减小字号"
                disabled={currentFontScale <= 0.75}
                onClick={() =>
                  onChangeFontScale(
                    Math.max(0.75, Math.round((currentFontScale - 0.05) * 100) / 100),
                    effectiveScope,
                  )
                }
                className="rounded-md border border-[#E6E3F0] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#57506E] transition hover:border-[#C4B5FD] disabled:opacity-40"
              >
                A-
              </button>
              <span className="min-w-[40px] text-center font-mono text-[11.5px] font-semibold text-[#6D28D9] tabular-nums">
                {Math.round(currentFontScale * 100)}%
              </span>
              <button
                type="button"
                aria-label="增大字号"
                disabled={currentFontScale >= 1.45}
                onClick={() =>
                  onChangeFontScale(
                    Math.min(1.45, Math.round((currentFontScale + 0.05) * 100) / 100),
                    effectiveScope,
                  )
                }
                className="rounded-md border border-[#E6E3F0] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#57506E] transition hover:border-[#C4B5FD] disabled:opacity-40"
              >
                A+
              </button>
            </div>
          </div>
          <input
            type="range"
            min={0.75}
            max={1.45}
            step={0.05}
            value={currentFontScale}
            onChange={(e) => onChangeFontScale(Number(e.target.value), effectiveScope)}
            className="joka-range w-full"
          />
          <div className="flex items-center gap-1.5">
            {FONT_SCALE_PRESETS.map((p) => (
              <button
                key={p.scale}
                type="button"
                onClick={() => onChangeFontScale(p.scale, effectiveScope)}
                className={`flex-1 rounded-lg border py-1 text-[10.5px] font-medium transition ${
                  Math.abs(currentFontScale - p.scale) < 0.01
                    ? 'border-[#7C3AED] bg-[#F5F0FF] font-semibold text-[#6D28D9]'
                    : 'border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#D4CEE6]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {onChangeLatinFont && (
        <div className="space-y-2.5 rounded-xl border border-[#E6E3F0] bg-[#FAF9FE] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[#181426]">
              Visual DNA · 西文与数字配对
            </span>
            <span className="rounded bg-[#F0EBFF] px-1.5 py-0.5 text-[10px] font-medium text-[#6D28D9]">
              混排增强
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {LATIN_FONT_PRESETS.map((lp) => {
              const active = latinFontId === lp.id;
              return (
                <button
                  key={lp.id}
                  type="button"
                  onClick={() => onChangeLatinFont(lp.id)}
                  className={`flex flex-col rounded-lg border px-2 py-1.5 text-left transition ${
                    active
                      ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                      : 'border-[#E6E3F0] bg-white text-[#181426] hover:border-[#D4CEE6] hover:bg-[#F9F8FD]'
                  }`}
                >
                  <span className="truncate text-[11.5px] font-semibold">{lp.name}</span>
                  <span className="truncate text-[10px] text-[#8C85A3]">{lp.tag}</span>
                </button>
              );
            })}
          </div>
          {onChangeSeriesDnaLock && (
            <label className="flex cursor-pointer items-center justify-between gap-2 border-t border-[#ECE9F5] pt-2 text-[11.5px] text-[#57506E]">
              <span>多图封面与内页 DNA 视觉锁定</span>
              <ToggleSwitch
                checked={seriesDnaLock}
                onChange={onChangeSeriesDnaLock}
                ariaLabel="多图封面与内页 DNA 视觉锁定"
              />
            </label>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setActiveCategory('all')}
          className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
            activeCategory === 'all'
              ? 'bg-[#181426] text-white shadow-2xs'
              : 'bg-[#F3F1FA] text-[#57506E] hover:bg-[#EAE6F6] hover:text-[#181426]'
          }`}
        >
          全部 ({fonts.length})
        </button>
        {FONT_CATEGORIES.map((cat) => {
          const count = fonts.filter((f) => f.category === cat.id).length;
          if (cat.id === 'custom' && count === 0) return null;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                activeCategory === cat.id
                  ? 'bg-[#181426] text-white shadow-2xs'
                  : 'bg-[#F3F1FA] text-[#57506E] hover:bg-[#EAE6F6] hover:text-[#181426]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {visibleFonts.map((f) => {
          const active = f.id === currentSelectedFontId;
          const busy = loadingFontId === f.id;
          const previewFamily = f.isCustom ? f.family : loadedFamilies[f.id];
          const fallbackStack = f.sans ? FALLBACK_SANS_STACK : FALLBACK_SERIF_STACK;
          return (
            <div
              key={f.id}
              className={`group relative flex flex-col justify-between rounded-xl border p-2.5 text-left transition ${
                active
                  ? 'border-[#7C3AED] bg-[#F6F2FF] shadow-[0_6px_16px_-8px_rgba(124,58,237,0.3)] ring-1 ring-[#7C3AED]/20'
                  : 'border-[#E6E3F0] bg-white hover:border-[#D4CEE6] hover:bg-[#F9F8FD]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (effectiveScope === 'single' && onSelectSlideFont) {
                    onSelectSlideFont(slideIndex, f.id);
                  } else {
                    onSelectFont(f.id);
                  }
                }}
                className="w-full text-left focus:outline-none"
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="truncate text-[13px] font-semibold text-[#181426]"
                    style={
                      previewFamily
                        ? { fontFamily: `"${previewFamily}", ${fallbackStack}` }
                        : undefined
                    }
                  >
                    {f.name}
                  </span>
                  {busy ? (
                    <Loader2 size={13} className="shrink-0 animate-spin text-[#7C3AED]" />
                  ) : active ? (
                    <Check size={13} className="shrink-0 text-[#7C3AED]" />
                  ) : null}
                </div>
                <div className="mt-1 flex items-center justify-between gap-1">
                  <span className="truncate text-[11px] text-[#8C85A3]">{f.tag}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      f.bundledOffline
                        ? 'bg-[#EDE9FE] text-[#6D28D9]'
                        : 'bg-[#F5F4FA] text-[#57506E]'
                    }`}
                  >
                    {f.isCustom ? '本地' : f.bundledOffline ? '离线内置' : '开源'}
                  </span>
                </div>
              </button>
              {f.isCustom && (
                <button
                  type="button"
                  onClick={() => void onDeleteCustomFont(f.id)}
                  aria-label="移除此本地字体"
                  className="absolute right-1.5 top-1.5 hidden rounded-md bg-white/95 p-1 text-[#8C85A3] shadow-xs transition hover:text-rose-600 group-hover:inline-flex"
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-dashed border-[#D6CFE8] bg-[#F7F6FC] p-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept=".ttf,.otf,.woff,.woff2"
          onChange={handleFileChange}
          className="hidden"
        />
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-[#181426]">
              导入本地字体（如仓耳今楷等）
            </p>
            <p className="text-[11px] text-[#8C85A3]">
              支持 .ttf / .otf / .woff2，离线持久保存在本地
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#181426] shadow-2xs transition hover:border-[#7C3AED] hover:text-[#6D28D9] disabled:opacity-60"
          >
            {importing ? (
              <Loader2 size={13} className="animate-spin text-[#7C3AED]" />
            ) : (
              <Upload size={13} />
            )}
            <span>导入</span>
          </button>
        </div>
      </div>
    </div>
  );
}
