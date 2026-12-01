/**
 * [INPUT]: depends on core types/themes/fonts/renderer and lib/export copyCanvasToClipboard
 * [OUTPUT]: exports LookbookCard memoized single-recipe thumbnail card, LookbookRecipe and LookbookRenderContext types
 * [POS]: one cell of LookbookModal. Each card loads its own font and renders through a shared idle-time queue, one canvas per frame. A loaded font re-renders only this card. Full resolution renders only on copy.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { memo, useEffect, useRef, useState } from 'react';
import { Check, Copy, Loader2 } from 'lucide-react';
import type {
  AuthorProfile,
  CardRadiusPreset,
  CardSurfaceStyle,
  FramePresentation,
  HighlightStyle,
  LightOverlayKind,
  PaperTextureKind,
  PhotoMode,
  PosterBackground,
  PosterFont,
  PosterInput,
  PosterRatio,
  PosterThemeId,
  PosterTypography,
  QrCodeConfig,
} from '../core/types';
import { POSTER_THEMES, resolvePosterBackground } from '../core/themes';
import { loadPosterFont } from '../core/fonts';
import { renderPosterCanvas } from '../core/renderer';
import { copyCanvasToClipboard } from '../lib/export';

export interface LookbookRecipe {
  id: string;
  title: string;
  tag: string;
  themeId: PosterThemeId;
  fontId: string;
  background: PosterBackground;
  lightOverlay: LightOverlayKind;
  highlightStyle: HighlightStyle;
  dropCap?: boolean;
  cardSurface?: CardSurfaceStyle;
  paperTexture?: PaperTextureKind;
  cardRadius?: CardRadiusPreset;
  framePresentation?: FramePresentation;
  paperStack?: boolean;
  bookmarkRibbon?: boolean;
  watermarkGlyph?: boolean;
}

/** 一次画廊打开期间所有卡片共享的渲染输入；对象身份变化即缓存失效 */
export interface LookbookRenderContext {
  input: PosterInput;
  sampleText: string;
  previewRatio: PosterRatio;
  exportRatio: PosterRatio;
  baseTypography: PosterTypography;
  author: AuthorProfile;
  qrCode?: QrCodeConfig;
  qrImage?: HTMLImageElement | null;
  avatarImage?: HTMLImageElement | null;
  photoImage?: HTMLImageElement | null;
  photoMode?: PhotoMode;
  /** key: recipeId|family → 已缩放缩略图 */
  thumbCache: Map<string, HTMLCanvasElement>;
}

// ============================================================
//  常量
// ============================================================

/** 卡片最宽约 320 CSS px，按 2x 屏取 640 */
const THUMB_WIDTH = 640;
/** 网络字体超过该时长仍未就绪，先用系统字体出图，字体到达后再重绘 */
const FONT_GRACE_MS = 900;

// ============================================================
//  全局空闲渲染队列：一帧只画一张，避免主线程长任务
// ============================================================

let renderQueue: Promise<void> = Promise.resolve();

function enqueueIdle(task: () => void, isCancelled: () => boolean): void {
  renderQueue = renderQueue.then(
    () =>
      new Promise<void>((resolve) => {
        if (isCancelled()) {
          resolve();
          return;
        }
        const run = () => {
          try {
            if (!isCancelled()) task();
          } finally {
            resolve();
          }
        };
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(run, { timeout: 150 });
        } else {
          window.setTimeout(run, 16);
        }
      }),
  );
}

// ============================================================
//  纯函数
// ============================================================

export function buildRecipeTypography(
  base: PosterTypography,
  recipe: LookbookRecipe,
): PosterTypography {
  return {
    ...base,
    exportScale: 1,
    background: recipe.background,
    ambientGradientId:
      recipe.background.mode === 'mesh' && recipe.background.presetId
        ? recipe.background.presetId
        : 'theme',
    lightOverlay: recipe.lightOverlay,
    highlightStyle: recipe.highlightStyle,
    dropCap: Boolean(recipe.dropCap),
    cardSurface: recipe.cardSurface ?? 'theme',
    paperTexture: recipe.paperTexture ?? 'auto',
    cardRadius: recipe.cardRadius ?? 'theme',
    framePresentation: recipe.framePresentation ?? 'flat',
    paperStack: Boolean(recipe.paperStack),
    bookmarkRibbon: Boolean(recipe.bookmarkRibbon),
    watermarkGlyph: Boolean(recipe.watermarkGlyph),
  };
}

function systemFallback(font: PosterFont): PosterFont {
  if (!font.sources?.length) return font;
  return { ...font, family: font.sans ? 'PingFang SC' : 'Songti SC' };
}

function renderRecipe(
  ctx: LookbookRenderContext,
  recipe: LookbookRecipe,
  font: PosterFont,
  ratio: PosterRatio,
  exportScale: 1 | 2,
): HTMLCanvasElement {
  const theme = POSTER_THEMES.find((t) => t.id === recipe.themeId) ?? POSTER_THEMES[0]!;
  const typo = { ...buildRecipeTypography(ctx.baseTypography, recipe), exportScale };
  return renderPosterCanvas(ctx.input, theme, font, ratio, typo, {
    backgroundOverride: resolvePosterBackground(typo),
    author: ctx.author,
    qrCode: ctx.qrCode,
    qrImage: ctx.qrImage,
    avatarImage: ctx.avatarImage,
    photoImage: ctx.photoImage,
    photoMode: ctx.photoMode,
  }).canvas;
}

function downscale(source: HTMLCanvasElement): HTMLCanvasElement {
  const thumb = document.createElement('canvas');
  thumb.width = THUMB_WIDTH;
  thumb.height = Math.round((source.height / source.width) * THUMB_WIDTH);
  const g = thumb.getContext('2d');
  if (g) {
    g.imageSmoothingQuality = 'high';
    g.drawImage(source, 0, 0, thumb.width, thumb.height);
  }
  return thumb;
}

// ============================================================
//  组件
// ============================================================

interface LookbookCardProps {
  recipe: LookbookRecipe;
  font: PosterFont;
  ctx: LookbookRenderContext;
  onApply: (recipe: LookbookRecipe) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

type FontPhase = 'loading' | 'grace-over' | 'done';

export const LookbookCard = memo(function LookbookCard({
  recipe,
  font,
  ctx,
  onApply,
  onNotify,
}: LookbookCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isRemote = Boolean(font.sources?.length);
  const [family, setFamily] = useState<string | null>(isRemote ? null : font.family);
  const [phase, setPhase] = useState<FontPhase>(isRemote ? 'loading' : 'done');
  const [drawn, setDrawn] = useState(false);
  const [aspect, setAspect] = useState(
    `${ctx.previewRatio.width} / ${ctx.previewRatio.height ?? Math.round(ctx.previewRatio.width * (4 / 3))}`,
  );
  const [copyState, setCopyState] = useState<'idle' | 'copying' | 'copied'>('idle');

  // 字体加载：不传 signal——中途 abort 会让 fonts.ts 丢弃已下载的字体
  useEffect(() => {
    if (!isRemote) return;
    let alive = true;
    const grace = window.setTimeout(() => {
      if (alive) setPhase((p) => (p === 'loading' ? 'grace-over' : p));
    }, FONT_GRACE_MS);
    void loadPosterFont(font, ctx.sampleText).then((loaded) => {
      if (!alive) return;
      setFamily(loaded);
      setPhase('done');
    });
    return () => {
      alive = false;
      window.clearTimeout(grace);
    };
  }, [font, isRemote, ctx.sampleText]);

  // 缩略图：命中缓存直接画，否则排进空闲队列
  useEffect(() => {
    if (phase === 'loading') return;
    const renderFont = family ? { ...font, family } : systemFallback(font);
    const key = `${recipe.id}|${renderFont.family}`;
    let cancelled = false;

    const paint = (thumb: HTMLCanvasElement) => {
      const el = canvasRef.current;
      if (!el) return;
      el.width = thumb.width;
      el.height = thumb.height;
      el.getContext('2d')?.drawImage(thumb, 0, 0);
      setAspect(`${thumb.width} / ${thumb.height}`);
      setDrawn(true);
    };

    const cached = ctx.thumbCache.get(key);
    if (cached) {
      paint(cached);
      return;
    }
    enqueueIdle(
      () => {
        const thumb = downscale(renderRecipe(ctx, recipe, renderFont, ctx.previewRatio, 1));
        ctx.thumbCache.set(key, thumb);
        paint(thumb);
      },
      () => cancelled,
    );
    return () => {
      cancelled = true;
    };
  }, [ctx, recipe, font, family, phase]);

  const handleCopy = async () => {
    if (copyState === 'copying') return;
    setCopyState('copying');
    try {
      const loaded = isRemote ? (family ?? (await loadPosterFont(font, ctx.sampleText))) : font.family;
      const renderFont = loaded ? { ...font, family: loaded } : systemFallback(font);
      const canvas = renderRecipe(ctx, recipe, renderFont, ctx.exportRatio, 2);
      const res = await copyCanvasToClipboard(canvas);
      if (res.ok) {
        setCopyState('copied');
        window.setTimeout(() => setCopyState((s) => (s === 'copied' ? 'idle' : s)), 1800);
        onNotify(`已复制「${recipe.title}」高清海报`, 'success');
      } else {
        setCopyState('idle');
        onNotify('当前页面限制剪贴板写入，可点海报选用后下载', 'error');
      }
    } catch {
      setCopyState('idle');
      onNotify('复制失败，请重试', 'error');
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-label={`选用「${recipe.title}」`}
        onClick={() => onApply(recipe)}
        className="group relative block w-full cursor-pointer rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F6F5FB]"
      >
        <div
          className="relative w-full overflow-hidden rounded-xl bg-[#ECE9F6] shadow-[0_12px_28px_-10px_rgba(32,20,68,0.22)] ring-1 ring-[#181426]/8 transition-[transform,box-shadow] duration-200 group-hover:-translate-y-1 group-hover:shadow-[0_20px_38px_-12px_rgba(124,58,237,0.28)]"
          style={{ aspectRatio: aspect }}
        >
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className={`absolute inset-0 h-full w-full transition-opacity duration-300 ${
              drawn ? 'opacity-100' : 'opacity-0'
            }`}
          />
          {!drawn && (
            <span className="absolute inset-0 flex items-center justify-center text-[#8C85A3]">
              <Loader2 size={16} className="animate-spin text-[#7C3AED]" />
            </span>
          )}
        </div>
        <span className="pointer-events-none absolute inset-x-0 bottom-3 flex translate-y-1 justify-center opacity-0 transition duration-200 group-hover:translate-y-0 group-hover:opacity-100">
          <span className="rounded-full bg-[#1B1530]/88 px-3 py-1 text-[11px] font-medium text-white shadow-md ring-1 ring-white/15 backdrop-blur-md">
            选用此方案
          </span>
        </span>
      </button>

      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <p className="truncate text-[12px] font-semibold text-[#181426]">{recipe.title}</p>
          <p className="truncate text-[10px] text-[#8C85A3]">{recipe.tag}</p>
        </div>
        <button
          type="button"
          aria-label={`复制「${recipe.title}」高清图`}
          disabled={copyState === 'copying'}
          onClick={() => void handleCopy()}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] font-medium text-[#57506E] transition hover:border-[#D4CEE6] hover:bg-[#F7F6FC] hover:text-[#181426] disabled:opacity-60"
        >
          {copyState === 'copying' ? (
            <Loader2 size={11} className="animate-spin text-[#7C3AED]" />
          ) : copyState === 'copied' ? (
            <Check size={11} className="text-emerald-600" />
          ) : (
            <Copy size={11} />
          )}
          <span>{copyState === 'copied' ? '已复制' : '复制'}</span>
        </button>
      </div>
    </div>
  );
});
