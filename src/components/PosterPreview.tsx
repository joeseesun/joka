/**
 * [INPUT]: depends on lucide-react icons
 * [OUTPUT]: exports PosterPreview live canvas image preview stage with floating glass HUD dock, slide navigation, drag-and-drop upload, hover double-click copy cue, pulse badge, and social feed preview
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
  Smartphone,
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
  isCoverSlide?: boolean;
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
  isCoverSlide = false,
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
      className="joka-stage-bg relative flex h-full min-h-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/85 p-4 shadow-[0_10px_32px_-14px_rgba(45,29,88,0.08)] md:p-6"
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
        <div className="pointer-events-none absolute inset-4 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#7C3AED] bg-white/88 text-[#6D28D9] shadow-xl backdrop-blur-md">
          <ImagePlus size={28} />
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
            className="absolute left-2 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/90 bg-white/90 text-[#181426] shadow-[0_8px_20px_-6px_rgba(45,29,88,0.18)] backdrop-blur-md transition hover:bg-white hover:ring-1 hover:ring-[#7C3AED]/30 disabled:opacity-30"
          >
            <ChevronLeft size={16} />
          </button>
        )}

        {previewUrl ? (
          feedMode ? (
            <div className="my-auto w-full max-w-[330px] overflow-hidden rounded-2xl border border-[#E6E3F0] bg-white shadow-[0_24px_56px_-16px_rgba(45,29,88,0.24)]">
              <div className="flex items-center gap-2 px-3 py-2.5">
                <span className="h-6 w-6 rounded-full bg-[#7C3AED]" />
                <span className="text-[12px] font-semibold text-[#181426]">
                  信息流预览
                </span>
                <span className="ml-auto rounded-full bg-[#F5F4FA] px-2 py-0.5 text-[10px] font-medium text-[#57506E]">
                  双击复制
                </span>
              </div>
              <div className="bg-[#F8F7FC]">
                <img
                  src={previewUrl}
                  alt="信息流预览图"
                  onDoubleClick={handleImgDoubleClick}
                  className={`max-h-[calc(100vh-310px)] w-full cursor-pointer object-contain transition-transform duration-200 ${
                    copyPulse ? 'scale-[0.98]' : 'scale-100'
                  }`}
                />
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5 text-[#57506E]">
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
                className={`max-h-[calc(100vh-195px)] w-auto max-w-full cursor-pointer rounded-xl object-contain shadow-[0_26px_64px_-18px_rgba(32,20,68,0.28),0_4px_16px_-4px_rgba(32,20,68,0.10)] ring-1 ring-[#181426]/6 transition-transform duration-200 ${
                  copyPulse ? 'scale-[0.985]' : 'scale-100'
                }`}
              />
              <span
                className={`pointer-events-none absolute bottom-3 right-3 rounded-full bg-[#1B1530]/80 px-2.5 py-0.5 text-[10px] font-medium text-white shadow-sm ring-1 ring-white/15 backdrop-blur-md transition-opacity duration-150 ${
                  copyPulse ? 'opacity-0' : 'opacity-0 group-hover:opacity-100'
                }`}
              >
                双击复制
              </span>
              {copyPulse && (
                <span className="pointer-events-none absolute inline-flex items-center gap-1.5 rounded-full bg-[#1B1530]/92 px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-xl ring-1 ring-white/15 backdrop-blur-md">
                  <Check size={13} className="text-[#02CBDA]" />
                  <span>已复制</span>
                </span>
              )}
            </div>
          )
        ) : (
          <div className="flex items-center gap-2 text-sm text-[#57506E]">
            <Loader2 size={16} className="animate-spin text-[#7C3AED]" />
            <span>正在排版渲染…</span>
          </div>
        )}

        {slideTotal > 1 && (
          <button
            type="button"
            aria-label="下一张"
            disabled={slideIndex >= slideTotal - 1}
            onClick={onNextSlide}
            className="absolute right-2 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/90 bg-white/90 text-[#181426] shadow-[0_8px_20px_-6px_rgba(45,29,88,0.18)] backdrop-blur-md transition hover:bg-white hover:ring-1 hover:ring-[#7C3AED]/30 disabled:opacity-30"
          >
            <ChevronRight size={16} />
          </button>
        )}
      </div>

      {slideTotal > 1 && (
        <div className="mt-2 flex items-center gap-1.5">
          {Array.from({ length: slideTotal }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`切换到第 ${idx + 1} 张`}
              onClick={() => onSelectSlide(idx)}
              className={`h-1.5 rounded-full transition-all ${
                idx === slideIndex
                  ? 'w-5 bg-[#7C3AED]'
                  : 'w-1.5 bg-[#C9C3DE] hover:bg-[#9E95BE]'
              }`}
            />
          ))}
        </div>
      )}

      {/* 底部悬浮毛玻璃 HUD Dock */}
      <div className="mt-2.5 flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-full border border-white/85 bg-white/85 px-2.5 py-1.5 text-[11px] text-[#57506E] shadow-[0_10px_28px_-10px_rgba(45,29,88,0.16)] backdrop-blur-xl">
        {slideTotal > 1 && (
          <span className="rounded-full bg-[#181426] px-2.5 py-0.5 font-semibold text-white">
            {isCoverSlide && slideIndex === 0
              ? `封面 · 第 1 / ${slideTotal} 张`
              : `第 ${slideIndex + 1} / ${slideTotal} 张`}
          </span>
        )}
        {pixelWidth > 0 && (
          <span className="rounded-full bg-[#F5F4FA] px-2.5 py-0.5 font-mono text-[10.5px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0]">
            {pixelWidth} × {pixelHeight}
          </span>
        )}
        <span className="rounded-full bg-[#F5F4FA] px-2.5 py-0.5 font-medium text-[#57506E] ring-1 ring-[#E6E3F0]">
          {fontBusy ? (
            <span className="inline-flex items-center gap-1 text-[#7C3AED]">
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
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ring-1 transition ${
            feedMode
              ? 'bg-[#181426] text-white ring-[#181426]'
              : 'bg-white text-[#57506E] ring-[#E6E3F0] hover:bg-[#F7F6FC] hover:text-[#181426]'
          }`}
        >
          <Smartphone size={11} />
          <span>{feedMode ? '退出信息流' : '信息流预览'}</span>
        </button>
        {truncated && slideTotal === 1 && (
          <>
            <button
              type="button"
              onClick={onSwitchAutoRatio}
              className="inline-flex items-center gap-1 rounded-full bg-[#EFFBFD] px-2.5 py-0.5 font-medium text-[#0E7490] ring-1 ring-[#A5F3FC] transition hover:bg-[#CFFAFE]"
            >
              <MoveVertical size={11} aria-hidden="true" />
              <span>切至自适应长图</span>
            </button>
            <button
              type="button"
              onClick={onSwitchCarouselMode}
              className="inline-flex items-center gap-1 rounded-full bg-[#F5F0FF] px-2.5 py-0.5 font-medium text-[#6D28D9] ring-1 ring-[#DDD6FE] transition hover:bg-[#EDE9FE]"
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
