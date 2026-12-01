/**
 * [INPUT]: depends on PosterFont and FontCategory from ../core/types, FONT_CATEGORIES, FALLBACK_SANS_STACK, FALLBACK_SERIF_STACK, and loadPosterFont from ../core/fonts
 * [OUTPUT]: exports FontPicker component with category tabs, live font-name glyph previews, and local font import
 * [POS]: font selection & custom TTF/OTF/WOFF2 uploader inside components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Check, Loader2, Trash2, Upload } from 'lucide-react';
import type { FontCategory, PosterFont } from '../core/types';
import {
  FALLBACK_SANS_STACK,
  FALLBACK_SERIF_STACK,
  FONT_CATEGORIES,
  loadPosterFont,
} from '../core/fonts';

interface FontPickerProps {
  fonts: PosterFont[];
  selectedFontId: string;
  loadingFontId: string | null;
  onSelectFont: (id: string) => void;
  onImportFont: (file: File) => Promise<void>;
  onDeleteCustomFont: (id: string) => Promise<void>;
}

export function FontPicker({
  fonts,
  selectedFontId,
  loadingFontId,
  onSelectFont,
  onImportFont,
  onDeleteCustomFont,
}: FontPickerProps) {
  const [activeCategory, setActiveCategory] = useState<'all' | FontCategory>('all');
  const [importing, setImporting] = useState(false);
  const [loadedFamilies, setLoadedFamilies] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
          const active = f.id === selectedFontId;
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
                onClick={() => onSelectFont(f.id)}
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
                  <span className="rounded bg-[#F5F4FA] px-1.5 py-0.5 text-[10px] font-medium text-[#57506E]">
                    {f.isCustom ? '本地' : '开源'}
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
