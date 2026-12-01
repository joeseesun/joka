/**
 * [INPUT]: depends on lucide-react icons
 * [OUTPUT]: exports PosterPreview live canvas image preview component with slide navigation, drag-and-drop upload, hover double-click copy cue, pulse badge, and live social feed frame preview
 * [POS]: left-pane live poster preview stage inside components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  ImagePlus,
  Layers,
  Loader2,
  MessageCircle,
  MoveVertical,
} from 'lucide-react';

interface PosterPreviewProps {
  previewUrl: string | null;
  pixelWidth: number;
  pixelHeight: number;
  fontBusy: boolean;
  fontName: string;
  truncated: boolean;
  slideIndex: number;
  slideTotal: number;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  onSelectSlide: (index: number) => void;
  onSwitchAutoRatio: () => void;
  onSwitchCarouselMode: () => void;
  onDropImageFile: (file: File) => void;
  onDoubleClickCopy: () => void;
}

export function PosterPreview({
  previewUrl,
  pixelWidth,
  pixelHeight,
  fontBusy,
  fontName,
  truncated,
  slideIndex,
  slideTotal,
  onPrevSlide,
  onNextSlide,
  onSelectSlide,
  onSwitchAutoRatio,
  onSwitchCarouselMode,
  onDropImageFile,
  onDoubleClickCopy,
}: PosterPreviewProps) {
  const [dragging, setDragging] = useState(false);
  const [feedMode, setFeedMode] = useState(false);
  const [copyPulse, setCopyPulse] = useState(false);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const handleImgDoubleClick = () => {
    if (!previewUrl) return;
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    setCopyPulse(true);
    pulseTimerRef.current = window.setTimeout(() => setCopyPulse(false), 520);
    onDoubleClickCopy();
  };

  return (
    <div
      className="relative flex h-full min-h-0 flex-1 flex-col items-center justify-center overflow-hidden bg-[#F1EDE5] p-5 md:p-7"
      onDragEnter={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = [...e.dataTransfer.files].find((f) =>
          f.type.startsWith('image/'),
        );
        if (file) onDropImageFile(file);
      }}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-4 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-orange-500 bg-white/85 text-orange-800 backdrop-blur-xs">
          <ImagePlus size={26} />
          <p className="text-[13px] font-semibold">松开即可将图片嵌入海报</p>
        </div>
      )}

      <div className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-auto">
        {slideTotal > 1 && (
          <button
            type="button"
            aria-label="上一张"
            disabled={slideIndex <= 0}
            onClick={onPrevSlide}
            className="absolute left-2 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-stone-200/90 bg-white/90 text-stone-700 shadow-sm transition hover:bg-white disabled:opacity-30"
          >
            <ChevronLeft size={16} />
          </button>
        )}

        {previewUrl ? (
          feedMode ? (
            <div className="my-auto w-full max-w-[330px] overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl">
              <div className="flex items-center gap-2 px-3 py-2.5">
                <span className="h-6 w-6 rounded-full bg-gradient-to-br from-orange-400 to-rose-400" />
                <span className="text-[12px] font-semibold text-stone-800">
                  信息流预览
                </span>
                <span className="ml-auto rounded-full bg-stone-100 px-2 py-0.5 text-[10px] text-stone-500">
                  双击复制
                </span>
              </div>
              <div className="bg-stone-50">
                <img
                  src={previewUrl}
                  alt="信息流预览图"
                  onDoubleClick={handleImgDoubleClick}
                  className={`max-h-[calc(100vh-290px)] w-full cursor-pointer object-contain transition-transform duration-200 ${
                    copyPulse ? 'scale-[0.98]' : 'scale-100'
                  }`}
                />
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5 text-stone-500">
                <div className="flex items-center gap-3.5">
                  <span className="inline-flex items-center gap-1 text-[11px]">
                    <Heart size={13} />
                    <span>128</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px]">
                    <MessageCircle size={13} />
                    <span>24</span>
                  </span>
                </div>
                <Bookmark size={13} />
              </div>
            </div>
          ) : (
            <div className="group relative my-auto flex max-h-full max-w-full items-center justify-center">
              <img
                src={previewUrl}
                alt="文字海报预览"
                onDoubleClick={handleImgDoubleClick}
                className={`max-h-[calc(100vh-175px)] w-auto max-w-full cursor-pointer rounded-xl object-contain shadow-[0_22px_60px_-15px_rgba(24,20,16,0.28)] ring-1 ring-black/5 transition-transform duration-200 ${
                  copyPulse ? 'scale-[0.985]' : 'scale-100'
                }`}
              />
              <span
                className={`pointer-events-none absolute bottom-3 right-3 rounded-full bg-stone-900/75 px-2.5 py-0.5 text-[10px] font-medium text-white shadow-sm ring-1 ring-white/15 backdrop-blur-xs transition-opacity duration-150 ${
                  copyPulse ? 'opacity-0' : 'opacity-0 group-hover:opacity-100'
                }`}
              >
                双击复制
              </span>
              {copyPulse && (
                <span className="pointer-events-none absolute inline-flex items-center gap-1 rounded-full bg-stone-900/90 px-3 py-1 text-[12px] font-semibold text-white shadow-lg ring-1 ring-white/15 backdrop-blur-xs">
                  <Check size={13} className="text-emerald-400" />
                  <span>已复制</span>
                </span>
              )}
            </div>
          )
        ) : (
          <div className="flex items-center gap-2 text-sm text-stone-500">
            <Loader2 size={16} className="animate-spin" />
            <span>正在排版渲染…</span>
          </div>
        )}

        {slideTotal > 1 && (
          <button
            type="button"
            aria-label="下一张"
            disabled={slideIndex >= slideTotal - 1}
            onClick={onNextSlide}
            className="absolute right-2 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-stone-200/90 bg-white/90 text-stone-700 shadow-sm transition hover:bg-white disabled:opacity-30"
          >
            <ChevronRight size={16} />
          </button>
        )}
      </div>

      {slideTotal > 1 && (
        <div className="mt-2.5 flex items-center gap-1.5">
          {Array.from({ length: slideTotal }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`切换到第 ${idx + 1} 张`}
              onClick={() => onSelectSlide(idx)}
              className={`h-1.5 rounded-full transition-all ${
                idx === slideIndex
                  ? 'w-5 bg-stone-800'
                  : 'w-1.5 bg-stone-400/50 hover:bg-stone-500'
              }`}
            />
          ))}
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-[11px] text-stone-500">
        {slideTotal > 1 && (
          <span className="rounded-full bg-stone-900 px-2.5 py-0.5 font-semibold text-white">
            第 {slideIndex + 1} / {slideTotal} 张
          </span>
        )}
        {pixelWidth > 0 && (
          <span className="rounded-full bg-white/80 px-2.5 py-0.5 font-medium text-stone-600 ring-1 ring-stone-200/80">
            {pixelWidth} × {pixelHeight} px
          </span>
        )}
        <span className="rounded-full bg-white/80 px-2.5 py-0.5 font-medium text-stone-600 ring-1 ring-stone-200/80">
          {fontBusy ? (
            <span className="inline-flex items-center gap-1 text-orange-600">
              <Loader2 size={11} className="animate-spin" />
              正在按需加载「{fontName}」字形…
            </span>
          ) : (
            `字体：${fontName}`
          )}
        </span>
        <button
          type="button"
          onClick={() => setFeedMode((f) => !f)}
          className={`rounded-full px-2.5 py-0.5 font-medium ring-1 transition ${
            feedMode
              ? 'bg-stone-900 text-white ring-stone-900'
              : 'bg-white/80 text-stone-600 ring-stone-200/80 hover:bg-white'
          }`}
        >
          {feedMode ? '退出信息流' : '信息流预览'}
        </button>
        {truncated && slideTotal === 1 && (
          <>
            <button
              type="button"
              onClick={onSwitchAutoRatio}
              className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-medium text-amber-800 ring-1 ring-amber-300 transition hover:bg-amber-200"
            >
              <MoveVertical size={11} aria-hidden="true" />
              <span>切至自适应长图</span>
            </button>
            <button
              type="button"
              onClick={onSwitchCarouselMode}
              className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-0.5 font-medium text-orange-800 ring-1 ring-orange-300 transition hover:bg-orange-200"
            >
              <Layers size={11} aria-hidden="true" />
              <span>拆为多图组图</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
