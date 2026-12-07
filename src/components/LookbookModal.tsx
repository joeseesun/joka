/**
 * [INPUT]: depends on core/types, core/lookbookGenerator (generateLookbookBatch, recipeSignature, LookbookCategory, LookbookRecipe), logoMark from ../assets/logo.png, and LookbookCard
 * [OUTPUT]: exports LookbookModal frameless curation gallery with live style-batch composition ("换一批" + "上一批"), category filters, apply, copy, and download
 * [POS]: on-demand recipe exploration overlay inside components/. Delegates combinatorial composition to core/lookbookGenerator.ts and card rendering to LookbookCard.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Undo2, X } from 'lucide-react';
import logoMark from '../assets/logo.png';
import type {
  AuthorProfile,
  PhotoMode,
  PosterFont,
  PosterInput,
  PosterRatio,
  PosterTypography,
  QrCodeConfig,
} from '../core/types';
import {
  generateLookbookBatch,
  recipeSignature,
  type LookbookCategory,
  type LookbookRecipe,
} from '../core/lookbookGenerator';
import { LookbookCard, type LookbookRenderContext } from './LookbookCard';

export type { LookbookRecipe } from '../core/lookbookGenerator';

const LOOKBOOK_FILTERS: { id: 'all' | LookbookCategory; label: string }[] = [
  { id: 'all', label: '全部推荐' },
  { id: 'light', label: '浅色雅致' },
  { id: 'dark', label: '暗夜质感' },
  { id: 'editorial', label: '书报复古' },
  { id: 'minimal', label: '现代极简' },
];

const BATCH_SIZE = 8;

interface LookbookModalProps {
  open: boolean;
  input: PosterInput;
  ratio: PosterRatio;
  baseTypography: PosterTypography;
  author: AuthorProfile;
  qrCode?: QrCodeConfig;
  qrImage?: HTMLImageElement | null;
  avatarImage?: HTMLImageElement | null;
  photoImage?: HTMLImageElement | null;
  inlineImages?: Record<string, HTMLImageElement | null>;
  photoMode?: PhotoMode;
  fonts: PosterFont[];
  fallbackFont: PosterFont;
  onClose: () => void;
  onApplyRecipe: (recipe: LookbookRecipe) => void;
  onNotify: (
    msg: string,
    tone?: 'info' | 'success' | 'error',
    action?: { label: string; onAction: () => void },
  ) => void;
}

const GALLERY_RATIO_3x4: PosterRatio = {
  id: '3:4',
  name: '3:4 竖版',
  platformHint: '',
  width: 1080,
  height: 1440,
  minHeight: 1440,
};

export function LookbookModal({
  open,
  input,
  ratio,
  baseTypography,
  author,
  qrCode,
  qrImage,
  avatarImage,
  photoImage,
  inlineImages,
  photoMode,
  fonts,
  fallbackFont,
  onClose,
  onApplyRecipe,
  onNotify,
}: LookbookModalProps) {
  const [filter, setFilter] = useState<'all' | LookbookCategory>('all');
  const [batchHistory, setBatchHistory] = useState<LookbookRecipe[][]>(() => [
    generateLookbookBatch({ filter: 'all', batchSize: BATCH_SIZE, seed: 0 }),
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const seedRef = useRef(0);

  const activeRecipes = batchHistory[historyIndex] ?? batchHistory[0] ?? [];

  const handleSelectFilter = (nextFilter: 'all' | LookbookCategory) => {
    setFilter(nextFilter);
    seedRef.current = 0;
    setBatchHistory([
      generateLookbookBatch({ filter: nextFilter, batchSize: BATCH_SIZE, seed: 0 }),
    ]);
    setHistoryIndex(0);
  };

  const handleShuffle = useCallback(() => {
    seedRef.current += 1 + Math.floor(Math.random() * 97);
    const current = batchHistory[historyIndex] ?? [];
    const previousSignatures = new Set(current.map(recipeSignature));
    const fresh = generateLookbookBatch({
      filter,
      batchSize: BATCH_SIZE,
      seed: seedRef.current,
      previousSignatures,
    });
    const nextHistory = [...batchHistory.slice(Math.max(0, historyIndex - 8), historyIndex + 1), fresh];
    setBatchHistory(nextHistory);
    setHistoryIndex(nextHistory.length - 1);
  }, [batchHistory, filter, historyIndex]);

  const handlePrevBatch = () => {
    if (historyIndex > 0) {
      setHistoryIndex((i) => i - 1);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key.toLowerCase() === 'r' || e.key === ' ')) {
        e.preventDefault();
        handleShuffle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, handleShuffle]);

  // 渲染上下文：任一输入变化即换新对象，缩略图缓存随之失效
  const ctx: LookbookRenderContext = useMemo(
    () => ({
      input,
      sampleText: [input.text, input.attribution, input.kicker].join(' '),
      previewRatio: ratio.id === 'auto' ? GALLERY_RATIO_3x4 : ratio,
      exportRatio: ratio,
      baseTypography,
      author,
      qrCode,
      qrImage,
      avatarImage,
      photoImage,
      inlineImages,
      photoMode,
      thumbCache: new Map(),
    }),
    [input, ratio, baseTypography, author, qrCode, qrImage, avatarImage, photoImage, inlineImages, photoMode],
  );

  if (!open) return null;

  const handleApply = (recipe: LookbookRecipe) => {
    onApplyRecipe(recipe);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="灵感画廊"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140F24]/55 p-3 backdrop-blur-md md:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-[1080px] flex-col overflow-hidden rounded-2xl border border-white/80 bg-[#F6F5FB] shadow-[0_28px_72px_-16px_rgba(20,15,36,0.45)]">
        <div className="flex flex-col gap-2.5 border-b border-[#E6E3F0] bg-white/85 px-5 py-3.5 backdrop-blur-md">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src={logoMark}
                alt=""
                aria-hidden="true"
                className="h-6 w-6 shrink-0 object-contain"
              />
              <div className="min-w-0">
                <h2 className="text-[14px] font-bold text-[#181426]">灵感画廊</h2>
                <p className="truncate text-[11px] text-[#57506E]">
                  用你的文字实时试装 · 点击「换一批」持续混搭新封面 · 点海报直接套用
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {historyIndex > 0 && (
                <button
                  type="button"
                  onClick={handlePrevBatch}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E6E3F0] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#57506E] transition hover:border-[#D4CEE6] hover:text-[#181426]"
                >
                  <Undo2 size={12} />
                  <span>上一批</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleShuffle}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F5F0FF] px-3.5 py-1.5 text-[12px] font-semibold text-[#6D28D9] transition hover:bg-[#EDE9FE]"
              >
                <RefreshCw size={13} />
                <span>换一批</span>
              </button>
              <button
                type="button"
                aria-label="关闭灵感画廊"
                onClick={onClose}
                className="rounded-xl p-1.5 text-[#8C85A3] transition hover:bg-[#ECE9F5] hover:text-[#181426]"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {LOOKBOOK_FILTERS.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectFilter(item.id)}
                  className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'bg-[#181426] text-white'
                      : 'border border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#D4CEE6] hover:text-[#181426]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-5 overflow-y-auto px-6 py-5 sm:grid-cols-3 lg:grid-cols-4">
          {activeRecipes.map((recipe) => (
            <LookbookCard
              key={recipe.id}
              recipe={recipe}
              font={fonts.find((f) => f.id === recipe.fontId) ?? fallbackFont}
              ctx={ctx}
              onApply={handleApply}
              onNotify={onNotify}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
