/**
 * [INPUT]: depends on react, lucide-react, core/types, core/fonts (resolveSlideFont), core/renderer (renderPosterCanvas)
 * [OUTPUT]: exports SlideAlbumView responsive contact-sheet grid for viewing, reordering, quick-editing, adding, and deleting multi-slide cards
 * [POS]: alternate album grid view inside PosterPreview stage, synced with Markdown === pagination
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  PhotoMode,
  PosterFont,
  PosterInput,
  PosterRatio,
  PosterSlide,
  PosterTheme,
  ResolvedBackground,
  UserPrefs,
} from '../core/types';
import { preloadCanvasElements } from '../core/canvasElements';
import { resolveCardSurfaceTheme, resolveEffectiveTheme } from '../core/color';
import { resolveSlideFont } from '../core/fonts';
import { renderPosterCanvas } from '../core/renderer';
import {
  filterElementsForSlide,
  hasSlideOverride,
  resolveSlidePhotoAssets,
  resolveSlidePhotoConfig,
  resolveSlideTypography,
} from '../core/slideState';

interface SlideAlbumViewProps {
  slides: PosterSlide[];
  activeIndex: number;
  input: PosterInput;
  prefs: UserPrefs;
  fonts: PosterFont[];
  activeTheme: PosterTheme;
  activeRatio: PosterRatio;
  resolvedBackground: ResolvedBackground | null;
  avatarImage: HTMLImageElement | null;
  photoImage: HTMLImageElement | null;
  photoDataUrl?: string | null;
  inlineImages?: Record<string, HTMLImageElement | null>;
  inlineImageUrls?: Record<string, string>;
  qrImage: HTMLImageElement | null;
  photoMode: PhotoMode;
  onSelectSlide: (index: number) => void;
  onEditSlideText: (index: number, nextText: string) => void;
  onDeleteSlide: (index: number) => void;
  onMoveSlide: (from: number, to: number) => void;
  onAddSlide: () => void;
}

interface ThumbEntry {
  url: string;
  truncated: boolean;
}

export function SlideAlbumView({
  slides,
  activeIndex,
  input,
  prefs,
  fonts,
  activeTheme,
  activeRatio,
  resolvedBackground,
  avatarImage,
  photoImage,
  photoDataUrl,
  inlineImages,
  inlineImageUrls,
  qrImage,
  photoMode,
  onSelectSlide,
  onEditSlideText,
  onDeleteSlide,
  onMoveSlide,
  onAddSlide,
}: SlideAlbumViewProps) {
  const [thumbs, setThumbs] = useState<Record<number, ThumbEntry>>({});
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draftText, setDraftText] = useState('');

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];

    const renderAll = async () => {
      const next: Record<number, ThumbEntry> = {};
      if (input.elements && input.elements.length > 0) {
        const effTheme = resolveCardSurfaceTheme(
          resolveEffectiveTheme(activeTheme, resolvedBackground),
          prefs.typography.cardSurface,
          prefs.typography.accentOverride,
          prefs.typography.inkOverride,
        );
        await preloadCanvasElements(input.elements, effTheme, inlineImages);
        if (cancelled) return;
      }
      for (let i = 0; i < slides.length; i++) {
        if (cancelled) return;
        const sl = slides[i]!;
        const slideFont = resolveSlideFont(
          fonts,
          prefs.fontId,
          prefs.slideFontOverrides,
          i,
        );
        const slideElements = filterElementsForSlide(input.elements, i, slides.length);
        const slidePhotoCfg = resolveSlidePhotoConfig(
          input,
          i,
          photoDataUrl ?? null,
          photoMode,
        );
        const slidePhotoAssets = resolveSlidePhotoAssets(
          slidePhotoCfg,
          inlineImages,
          inlineImageUrls,
          photoImage,
          photoDataUrl ?? null,
        );
        const slideTypo = resolveSlideTypography(
          prefs.typography,
          prefs.slideOverrides,
          i,
          slides.length,
          slidePhotoCfg,
        );
        const res = renderPosterCanvas(
          { ...input, text: sl.text, elements: slideElements },
          activeTheme,
          slideFont,
          activeRatio,
          { ...slideTypo, exportScale: 1 },
          {
            backgroundOverride: resolvedBackground,
            author: prefs.author,
            qrCode: prefs.qrCode,
            qrImage,
            avatarImage,
            photoImage: slidePhotoAssets.photoImage,
            inlineImages,
            photoMode: slidePhotoAssets.photoMode,
            fonts,
            slideMeta:
              sl.total > 1
                ? { index: sl.index, total: sl.total, isCover: sl.isCover }
                : undefined,
          },
        );
        const blob = await new Promise<Blob | null>((resolve) =>
          res.canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.86),
        );
        res.canvas.width = 0;
        res.canvas.height = 0;
        if (cancelled) return;
        if (blob) {
          const url = URL.createObjectURL(blob);
          urls.push(url);
          next[i] = { url, truncated: res.truncated };
        }
        await new Promise<void>((r) => window.requestAnimationFrame(() => r()));
      }
      if (!cancelled) {
        setThumbs(next);
      }
    };

    void renderAll();

    return () => {
      cancelled = true;
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [
    slides,
    input,
    prefs,
    fonts,
    activeTheme,
    activeRatio,
    resolvedBackground,
    avatarImage,
    photoImage,
    photoDataUrl,
    inlineImages,
    inlineImageUrls,
    qrImage,
    photoMode,
  ]);

  const startEdit = (idx: number) => {
    setEditingIdx(idx);
    setDraftText(slides[idx]?.text ?? '');
  };

  const commitEdit = () => {
    if (editingIdx === null) return;
    if (draftText.trim()) {
      onEditSlideText(editingIdx, draftText.trim());
    }
    setEditingIdx(null);
  };

  return (
    <div className="relative h-full w-full overflow-y-auto px-1 py-2">
      <div className="mx-auto grid max-w-[920px] grid-cols-2 gap-3.5 lg:grid-cols-3">
        {slides.map((sl, idx) => {
          const thumb = thumbs[idx];
          const isCurrent = idx === activeIndex;
          const customFontId = prefs.slideFontOverrides?.[idx];
          const customFont = customFontId
            ? fonts.find((f) => f.id === customFontId)
            : undefined;
          const hasCustomLayout = hasSlideOverride(prefs.slideOverrides?.[idx]);
          const slideElCount = filterElementsForSlide(input.elements, idx, slides.length).length;
          const slidePhotoCfg = resolveSlidePhotoConfig(
            input,
            idx,
            photoDataUrl ?? null,
            photoMode,
          );
          const hasSlidePhoto = Boolean(slidePhotoCfg && slidePhotoCfg.mode !== 'none');

          return (
            <div
              key={`${idx}-${sl.total}`}
              className={`group flex flex-col overflow-hidden rounded-2xl border bg-white transition ${
                isCurrent
                  ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/20 shadow-[0_12px_28px_-14px_rgba(124,58,237,0.35)]'
                  : 'border-[#E6E3F0] hover:border-[#C4B5FD]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 border-b border-[#F2EFF8] px-3 py-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums ${
                      isCurrent
                        ? 'bg-[#7C3AED] text-white'
                        : 'bg-[#F3F1FA] text-[#57506E]'
                    }`}
                  >
                    {sl.isCover && idx === 0
                      ? '01 封面'
                      : String(idx + 1).padStart(2, '0')}
                  </span>
                  {customFont && (
                    <span className="truncate rounded-full bg-[#F5F0FF] px-1.5 py-0.5 text-[10px] font-medium text-[#6D28D9]">
                      {customFont.name}
                    </span>
                  )}
                  {hasCustomLayout && (
                    <span className="shrink-0 rounded-full bg-[#EFFBFD] px-1.5 py-0.5 text-[10px] font-medium text-[#0E7490]">
                      独立排版
                    </span>
                  )}
                  {(hasSlidePhoto || slideElCount > 0) && (
                    <span className="shrink-0 rounded-full bg-[#F5F4FA] px-1.5 py-0.5 text-[10px] font-medium text-[#57506E]">
                      {hasSlidePhoto && slideElCount > 0
                        ? `图+${slideElCount}`
                        : hasSlidePhoto
                          ? '配图'
                          : `${slideElCount}元素`}
                    </span>
                  )}
                </div>
                {thumb?.truncated && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-amber-600">
                    <AlertTriangle size={11} />
                    <span>偏满</span>
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => onSelectSlide(idx)}
                className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden bg-[#F7F6FC] p-2.5 text-left"
              >
                {thumb?.url ? (
                  <img
                    src={thumb.url}
                    alt={`第 ${idx + 1} 张海报缩略图`}
                    className="max-h-full max-w-full rounded-lg object-contain shadow-sm"
                  />
                ) : (
                  <span className="text-[11px] text-[#8C85A3]">渲染中…</span>
                )}
              </button>

              <div className="flex items-center justify-between gap-1 border-t border-[#F2EFF8] bg-white px-2.5 py-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="前移一页"
                    disabled={idx === 0}
                    onClick={() => onMoveSlide(idx, idx - 1)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E3F0] bg-white text-[#57506E] transition hover:bg-[#F5F4FA] disabled:opacity-30"
                  >
                    <ArrowLeft size={12} />
                  </button>
                  <button
                    type="button"
                    aria-label="后移一页"
                    disabled={idx === slides.length - 1}
                    onClick={() => onMoveSlide(idx, idx + 1)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E3F0] bg-white text-[#57506E] transition hover:bg-[#F5F4FA] disabled:opacity-30"
                  >
                    <ArrowRight size={12} />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(idx)}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2 text-[11px] font-medium text-[#181426] transition hover:border-[#C4B5FD] hover:bg-[#FAF9FE]"
                  >
                    <Pencil size={11} />
                    <span>编辑</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`删除第 ${idx + 1} 张`}
                    disabled={slides.length <= 1}
                    onClick={() => onDeleteSlide(idx)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E3F0] bg-white text-[#8C85A3] transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={onAddSlide}
          className="flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#D8D2EC] bg-white/60 p-4 text-[#57506E] transition hover:border-[#7C3AED] hover:bg-[#FAF8FF] hover:text-[#6D28D9]"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F3F1FA]">
            <Plus size={18} />
          </span>
          <span className="text-[12.5px] font-semibold">新增一页卡片</span>
          <span className="text-[11px] text-[#8C85A3]">自动追加 === 分页</span>
        </button>
      </div>

      {editingIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`编辑第 ${editingIdx + 1} 张内容`}
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#181426]/45 p-4 backdrop-blur-xs"
          onClick={() => setEditingIdx(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[520px] rounded-2xl border border-[#E6E3F0] bg-white p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[13px] font-bold text-[#181426]">
                编辑第 {editingIdx + 1} / {slides.length} 张卡片
              </span>
              <button
                type="button"
                aria-label="关闭卡片编辑器"
                onClick={() => setEditingIdx(null)}
                className="rounded-lg p-1 text-[#8C85A3] hover:bg-[#F3F1FA] hover:text-[#181426]"
              >
                <X size={15} />
              </button>
            </div>
            <textarea
              rows={8}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              className="w-full resize-y rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-3 text-[13px] leading-relaxed text-[#181426] outline-none focus:border-[#7C3AED] focus:bg-white"
            />
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingIdx(null)}
                className="rounded-lg border border-[#E6E3F0] bg-white px-3 py-1.5 text-[12px] font-medium text-[#57506E] hover:bg-[#F5F4FA]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={commitEdit}
                className="inline-flex items-center gap-1 rounded-lg bg-[#7C3AED] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#6D28D9]"
              >
                <Check size={13} />
                <span>保存修改</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
