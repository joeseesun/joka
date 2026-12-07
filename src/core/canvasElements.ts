/**
 * [INPUT]: depends on CanvasElement, CanvasElementLayer, LatinFontId, PhotoFilterKind, PosterFont, PosterTheme from ./types, getFontStack from ./fonts, drawArtTextCentered/textPresetById from ./textPresets, renderTokenizedSvg from ./vectorShapes, drawCoverImage from ./textures, getFilteredPhotoSource from ./ditherFilter
 * [OUTPUT]: exports computeElementDrawSize, isFreeTextElement, wrapFreeTextLines, resolveElementColor, reorderCanvasElement, preloadCanvasElement, preloadCanvasElements, drawCanvasElements
 * [POS]: zero-taint SVG/FreeText/ArtText/FloatingImage-to-Canvas-2D overlay renderer with front/behind Z-order layering, exact WYSIWYG drawing geometry, pure Z-order reordering, and LRU decoded-image cache inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  CanvasElement,
  CanvasElementLayer,
  HighlightStyle,
  LatinFontId,
  OrderedListStyle,
  PhotoFilterKind,
  PosterFont,
  PosterTheme,
} from './types';
import { getFontStack } from './fonts';
import { getFilteredPhotoSource } from './ditherFilter';
import {
  drawFreeTextCardBackdrop,
  drawFreeTextMarkdownElement,
  estimateMarkdownFreeTextHeight,
  hasMarkdownSyntax,
} from './freeTextMarkdown';
import { drawArtTextCentered, textPresetById } from './textPresets';
import { drawCoverImage } from './textures';
import { renderTokenizedSvg } from './vectorShapes';

const elementImageCache = new Map<string, HTMLImageElement>();
const elementPendingCache = new Map<string, Promise<HTMLImageElement | null>>();
const MAX_ELEMENT_CACHE = 96;

export type LayerReorderOp = 'top' | 'up' | 'down' | 'bottom';

/**
 * Pure Figma-style Z-order reordering within an element's layer group ('front' | 'behind').
 * Later indices render visually on top of earlier indices.
 */
export function reorderCanvasElement(
  elements: CanvasElement[],
  id: string,
  op: LayerReorderOp,
): CanvasElement[] {
  const idx = elements.findIndex((el) => el.id === id);
  if (idx === -1) return elements;
  const target = elements[idx]!;
  const targetLayer: CanvasElementLayer = target.layer ?? 'front';

  // Find indices of all elements belonging to the same visual layer
  const sameLayerIndices: number[] = [];
  elements.forEach((el, i) => {
    if ((el.layer ?? 'front') === targetLayer) sameLayerIndices.push(i);
  });
  const posInLayer = sameLayerIndices.indexOf(idx);
  if (posInLayer === -1 || sameLayerIndices.length <= 1) return elements;

  const next = [...elements];
  if (op === 'up') {
    if (posInLayer >= sameLayerIndices.length - 1) return elements;
    const swapIdx = sameLayerIndices[posInLayer + 1]!;
    [next[idx], next[swapIdx]] = [next[swapIdx]!, next[idx]!];
    return next;
  }
  if (op === 'down') {
    if (posInLayer <= 0) return elements;
    const swapIdx = sameLayerIndices[posInLayer - 1]!;
    [next[idx], next[swapIdx]] = [next[swapIdx]!, next[idx]!];
    return next;
  }
  const [item] = next.splice(idx, 1);
  if (!item) return elements;
  if (op === 'top') {
    next.push(item);
    return next;
  }
  // 'bottom'
  next.unshift(item);
  return next;
}

export function isFreeTextElement(el: CanvasElement): boolean {
  return el.kind === 'text' && (!el.textPresetId || el.textPresetId === 'free');
}

/**
 * Shared WYSIWYG geometry computation for renderer and overlay hit-boxes.
 * Preserves exact thin/tall freehand drawing strokes without inflating narrow widths.
 */
export function computeElementDrawSize(
  el: Pick<
    CanvasElement,
    | 'kind'
    | 'size'
    | 'aspect'
    | 'textContent'
    | 'fontSize'
    | 'lineHeight'
    | 'boxHeight'
    | 'textPresetId'
    | 'textBgStyle'
  >,
  logicalWidth: number,
  fallbackAspect = 1,
  logicalHeight?: number,
): { width: number; height: number } {
  const isDrawing = el.kind === 'drawing';
  const minSize = isDrawing ? 0.004 : 0.04;
  const maxSize = isDrawing ? 1.0 : 0.94;
  const minW = isDrawing ? 6 : 24;
  const minH = isDrawing ? 6 : 20;
  const minAspect = isDrawing ? 0.005 : 0.05;

  const drawW = Math.max(
    minW,
    Math.round(logicalWidth * Math.max(minSize, Math.min(maxSize, el.size))),
  );

  if (el.kind === 'text' && (!el.textPresetId || el.textPresetId === 'free')) {
    const fSize = Math.max(16, Math.min(180, el.fontSize ?? 44));
    const lh = Math.max(1.05, Math.min(2.2, el.lineHeight ?? 1.35));
    const hasCard = Boolean(el.textBgStyle && el.textBgStyle !== 'none');
    const padX = hasCard ? 28 : 10;
    const padY = hasCard ? 24 : 8;
    const innerW = Math.max(40, drawW - padX * 2);
    const sampleTxt = el.textContent || '双击输入文字';
    const contentH = hasMarkdownSyntax(sampleTxt)
      ? estimateMarkdownFreeTextHeight(sampleTxt, fSize, lh, innerW, padY)
      : (() => {
          const estLines = estimateFreeTextLineCount(sampleTxt, fSize, innerW);
          return Math.max(
            Math.round(fSize * lh + padY * 2),
            Math.round(estLines * fSize * lh + padY * 2),
          );
        })();
    const explicitH =
      el.boxHeight && logicalHeight && logicalHeight > 0
        ? Math.max(64, Math.round(logicalHeight * Math.max(0.08, Math.min(0.92, el.boxHeight))))
        : 0;
    const drawH = Math.max(contentH, explicitH);
    return { width: drawW, height: drawH };
  }

  const aspect =
    Number.isFinite(el.aspect) && el.aspect > minAspect ? el.aspect : fallbackAspect;
  const drawH = Math.max(minH, Math.round(drawW / aspect));
  return { width: drawW, height: drawH };
}

function charVisualWidthFactor(ch: string): number {
  if (/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch)) return 1.02;
  if (ch === ' ') return 0.34;
  if (/[A-Z]/.test(ch)) return 0.68;
  return 0.56;
}

function estimateFreeTextLineCount(text: string, fontSize: number, maxWidth: number): number {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  let lines = 0;
  for (const para of paragraphs) {
    if (!para) {
      lines += 1;
      continue;
    }
    let curW = 0;
    let paraLines = 1;
    for (const ch of para) {
      const cw = fontSize * charVisualWidthFactor(ch);
      if (curW > 0 && curW + cw > maxWidth) {
        paraLines += 1;
        curW = cw;
      } else {
        curW += cw;
      }
    }
    lines += paraLines;
  }
  return Math.max(1, lines);
}

/** Pure CJK + Latin line wrapper for Canvas 2D freeform text elements */
export function wrapFreeTextLines(
  text: string,
  maxWidth: number,
  measureWidth: (s: string) => number,
): string[] {
  const out: string[] = [];
  const safeW = Math.max(32, maxWidth);
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');

  for (const para of paragraphs) {
    if (para === '') {
      out.push('');
      continue;
    }
    let line = '';
    const chars = [...para];
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i]!;
      const next = line + ch;
      if (line.length > 0 && measureWidth(next) > safeW) {
        // Soft break at last ASCII space for Latin words when sensible
        const lastSpace = line.lastIndexOf(' ');
        if (lastSpace > 0 && /[A-Za-z0-9]/.test(ch) && lastSpace >= line.length - 14) {
          out.push(line.slice(0, lastSpace));
          line = line.slice(lastSpace + 1) + ch;
        } else {
          out.push(line);
          line = ch === ' ' ? '' : ch;
        }
      } else {
        line = next;
      }
    }
    if (line.length > 0 || out.length === 0) {
      out.push(line);
    }
  }
  return out.length > 0 ? out : [''];
}

export function resolveElementColor(
  el: CanvasElement,
  theme: PosterTheme,
): { color: string; altColor: string } {
  if (el.colorMode === 'custom' && el.customColor) {
    return { color: el.customColor, altColor: theme.ink };
  }
  if (el.colorMode === 'theme-ink') {
    return { color: theme.ink, altColor: theme.accent };
  }
  return { color: theme.accent, altColor: theme.ink };
}

function buildElementSvgUrl(el: CanvasElement, theme: PosterTheme): string {
  const { color, altColor } = resolveElementColor(el, theme);
  const svg = renderTokenizedSvg(el.viewBox, el.svgBody, color, altColor);
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function loadCachedImage(url: string): Promise<HTMLImageElement | null> {
  if (!url || typeof Image === 'undefined') return Promise.resolve(null);
  const hit = elementImageCache.get(url);
  if (hit && hit.complete && hit.naturalWidth > 0) {
    return Promise.resolve(hit);
  }
  const pending = elementPendingCache.get(url);
  if (pending) return pending;

  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      elementPendingCache.delete(url);
      if (elementImageCache.size >= MAX_ELEMENT_CACHE) {
        const firstKey = elementImageCache.keys().next().value;
        if (firstKey) elementImageCache.delete(firstKey);
      }
      elementImageCache.set(url, img);
      resolve(img);
    };
    img.onerror = () => {
      elementPendingCache.delete(url);
      resolve(null);
    };
    img.src = url;
  });
  elementPendingCache.set(url, p);
  return p;
}

export function preloadCanvasElement(
  el: CanvasElement,
  theme: PosterTheme,
  inlineImages?: Record<string, HTMLImageElement | null>,
): Promise<HTMLImageElement | null> {
  if (el.kind === 'text' || typeof Image === 'undefined') return Promise.resolve(null);
  if (el.kind === 'image') {
    if (!el.imageSrc) return Promise.resolve(null);
    if (inlineImages?.[el.imageSrc]) return Promise.resolve(inlineImages[el.imageSrc]!);
    return loadCachedImage(el.imageSrc);
  }
  return loadCachedImage(buildElementSvgUrl(el, theme));
}

export async function preloadCanvasElements(
  elements: CanvasElement[] | undefined,
  theme: PosterTheme,
  inlineImages?: Record<string, HTMLImageElement | null>,
): Promise<void> {
  if (!elements || elements.length === 0) return;
  await Promise.all(elements.map((el) => preloadCanvasElement(el, theme, inlineImages)));
}

export function drawCanvasElements(
  ctx: CanvasRenderingContext2D,
  elements: CanvasElement[] | undefined,
  W: number,
  H: number,
  theme: PosterTheme,
  options?: {
    fontStack?: string;
    activeFontId?: string;
    activeFontWeight?: number;
    fonts?: PosterFont[];
    latinFontId?: LatinFontId;
    skipElementId?: string | null;
    layer?: CanvasElementLayer;
    inlineImages?: Record<string, HTMLImageElement | null>;
    photoFilter?: PhotoFilterKind;
    highlightStyle?: HighlightStyle;
    orderedListStyle?: OrderedListStyle;
    sketchStyle?: boolean;
  },
): void {
  if (!elements || elements.length === 0) return;
  const targetLayer = options?.layer;
  const skipId = options?.skipElementId;
  const fontStack = options?.fontStack;
  const activeFontId = options?.activeFontId;
  const activeFontWeight = options?.activeFontWeight;
  const fonts = options?.fonts;
  const latinFontId = options?.latinFontId;
  const inlineImages = options?.inlineImages;
  const photoFilter = options?.photoFilter ?? 'none';

  for (const el of elements) {
    if (skipId && el.id === skipId) continue;
    const elLayer: CanvasElementLayer = el.layer ?? 'front';
    if (targetLayer && elLayer !== targetLayer) continue;

    const { width: drawW, height: computedH } = computeElementDrawSize(el, W, 1, H);
    const cx = Math.round(W * el.x);
    const cy = Math.round(H * el.y);

    if (el.kind === 'text') {
      if (isFreeTextElement(el)) {
        const useActivePosterFont = !el.fontId || (activeFontId && el.fontId === activeFontId);
        const chosenFont =
          !useActivePosterFont && el.fontId && fonts
            ? fonts.find((f) => f.id === el.fontId)
            : undefined;
        const activeFontStack = useActivePosterFont
          ? fontStack || '"LXGW WenKai", "Noto Sans SC", sans-serif'
          : chosenFont
            ? getFontStack(chosenFont, latinFontId)
            : fontStack || '"LXGW WenKai", "Noto Sans SC", sans-serif';
        const fSize = Math.max(16, Math.min(180, el.fontSize ?? 44));
        const lh = Math.max(1.05, Math.min(2.2, el.lineHeight ?? 1.35));
        const lineH = fSize * lh;
        const regularWeight = useActivePosterFont
          ? activeFontWeight ?? 400
          : chosenFont?.weight ?? 400;
        const boldWeight = chosenFont?.boldWeight ?? 700;
        const weight = el.fontWeight === 'bold' ? boldWeight : regularWeight;
        const italic = el.fontItalic ? 'italic ' : '';
        const bgStyle = el.textBgStyle ?? 'none';
        const padX = bgStyle !== 'none' ? 28 : 10;
        const padY = bgStyle !== 'none' ? 24 : 8;
        const innerW = Math.max(40, drawW - padX * 2);
        const trackingPx = el.letterSpacing ? fSize * el.letterSpacing : 0;
        const text = el.textContent ?? '';
        if (!text.trim()) continue;

        const resolvedColor =
          el.colorMode === 'custom' && el.customColor
            ? el.customColor
            : el.colorMode === 'theme-accent'
              ? bgStyle === 'accent'
                ? '#FFFFFF'
                : theme.accent
              : bgStyle === 'dark'
                ? '#F8F7FC'
                : bgStyle === 'accent'
                  ? '#FFFFFF'
                  : bgStyle === 'light'
                    ? '#181426'
                    : theme.ink;

        // Route Markdown-formatted freeform text through Joka's full editorial Markdown engine
        if (hasMarkdownSyntax(text)) {
          drawFreeTextMarkdownElement(ctx, el, drawW, H, cx, cy, theme, {
            fontStack: activeFontStack,
            regularWeight,
            boldWeight,
            resolvedInk: resolvedColor,
            highlightStyle: options?.highlightStyle ?? 'marker',
            orderedListStyle: options?.orderedListStyle ?? 'underline',
            sketchStyle: options?.sketchStyle,
          });
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0.08, Math.min(1, el.opacity ?? 1));
        ctx.font = `${italic}${weight} ${fSize}px ${activeFontStack}`;
        const measureTracked = (s: string) =>
          ctx.measureText(s).width + (trackingPx > 0 ? Math.max(0, [...s].length - 1) * trackingPx : 0);
        const lines = wrapFreeTextLines(text, innerW, measureTracked);
        const contentH = Math.max(
          Math.round(lineH + padY * 2),
          Math.round(lines.length * lineH + padY * 2),
        );
        const explicitH = el.boxHeight
          ? Math.max(64, Math.round(H * Math.max(0.08, Math.min(0.92, el.boxHeight))))
          : 0;
        const boxH = Math.max(contentH, explicitH);

        ctx.translate(cx, cy);
        if (el.rotation) {
          ctx.rotate((el.rotation * Math.PI) / 180);
        }

        drawFreeTextCardBackdrop(ctx, { drawW, boxH, bgStyle, theme });

        ctx.fillStyle = resolvedColor;
        ctx.textBaseline = 'middle';
        const align = el.textAlign ?? 'left';
        const startY = -((lines.length - 1) * lineH) / 2;

        if (trackingPx > 0.2) {
          ctx.textAlign = 'left';
          lines.forEach((ln, idx) => {
            const lineW = measureTracked(ln);
            let cursorX =
              align === 'center'
                ? -lineW / 2
                : align === 'right'
                  ? drawW / 2 - padX - lineW
                  : -drawW / 2 + padX;
            const ly = startY + idx * lineH;
            for (const ch of [...ln]) {
              ctx.fillText(ch, cursorX, ly);
              cursorX += ctx.measureText(ch).width + trackingPx;
            }
          });
        } else {
          ctx.textAlign = align;
          const drawX =
            align === 'center' ? 0 : align === 'right' ? drawW / 2 - padX : -drawW / 2 + padX;
          lines.forEach((ln, idx) => {
            ctx.fillText(ln, drawX, startY + idx * lineH);
          });
        }
        ctx.restore();
        continue;
      }

      const preset = textPresetById(el.textPresetId ?? el.assetId);
      if (!preset) continue;
      const overrideColor =
        el.colorMode === 'custom' && el.customColor
          ? el.customColor
          : el.colorMode === 'theme-ink'
            ? theme.ink
            : undefined;
      ctx.save();
      ctx.globalAlpha = Math.max(0.08, Math.min(1, el.opacity ?? 1));
      ctx.translate(cx, cy);
      if (el.rotation) {
        ctx.rotate((el.rotation * Math.PI) / 180);
      }
      if (el.flipX) {
        ctx.scale(-1, 1);
      }
      drawArtTextCentered(
        ctx,
        el.textContent ?? preset.sample,
        preset,
        drawW,
        fontStack,
        overrideColor,
      );
      ctx.restore();
      continue;
    }

    if (el.kind === 'image') {
      const src = el.imageSrc;
      if (!src) continue;
      const img = inlineImages?.[src] ?? elementImageCache.get(src);
      if (!img || !img.complete || img.naturalWidth === 0) {
        void loadCachedImage(src);
        continue;
      }
      const aspect =
        Number.isFinite(el.aspect) && el.aspect > 0.15
          ? el.aspect
          : img.naturalWidth / Math.max(1, img.naturalHeight);
      const drawH = Math.max(24, Math.round(drawW / aspect));
      const frameStyle = el.frameStyle ?? 'rounded';
      const paintSrc = getFilteredPhotoSource(
        img,
        photoFilter,
        theme.ink,
        theme.surface ?? theme.bg,
        theme.accent,
      ) as HTMLImageElement | HTMLCanvasElement;

      ctx.save();
      ctx.globalAlpha = Math.max(0.08, Math.min(1, el.opacity ?? 1));
      ctx.translate(cx, cy);
      if (el.rotation) {
        ctx.rotate((el.rotation * Math.PI) / 180);
      }
      if (el.flipX) {
        ctx.scale(-1, 1);
      }

      if (frameStyle === 'polaroid') {
        const pad = Math.max(10, Math.round(drawW * 0.04));
        const botExtra = Math.max(18, Math.round(drawW * 0.075));
        ctx.save();
        ctx.shadowColor = 'rgba(20, 18, 28, 0.20)';
        ctx.shadowBlur = 22;
        ctx.shadowOffsetY = 8;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(
            -drawW / 2 - pad,
            -drawH / 2 - pad,
            drawW + pad * 2,
            drawH + pad * 2 + botExtra,
            8,
          );
        } else {
          ctx.rect(
            -drawW / 2 - pad,
            -drawH / 2 - pad,
            drawW + pad * 2,
            drawH + pad * 2 + botExtra,
          );
        }
        ctx.fill();
        ctx.restore();
        drawCoverImage(ctx, paintSrc, -drawW / 2, -drawH / 2, drawW, drawH, 4);
      } else if (frameStyle === 'shadow') {
        const radius = Math.max(8, Math.round(Math.min(drawW, drawH) * 0.04));
        ctx.save();
        ctx.shadowColor = theme.dark ? 'rgba(0,0,0,0.48)' : 'rgba(24, 20, 48, 0.22)';
        ctx.shadowBlur = 28;
        ctx.shadowOffsetY = 12;
        ctx.fillStyle = 'rgba(0,0,0,0.01)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-drawW / 2, -drawH / 2, drawW, drawH, radius);
        else ctx.rect(-drawW / 2, -drawH / 2, drawW, drawH);
        ctx.fill();
        ctx.restore();
        drawCoverImage(ctx, paintSrc, -drawW / 2, -drawH / 2, drawW, drawH, radius);
      } else if (frameStyle === 'circle') {
        const d = Math.min(drawW, drawH);
        const r = d / 2;
        ctx.save();
        ctx.shadowColor = theme.dark ? 'rgba(0,0,0,0.45)' : 'rgba(24, 20, 48, 0.20)';
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 10;
        ctx.fillStyle = 'rgba(0,0,0,0.01)';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.clip();
        drawCoverImage(ctx, paintSrc, -r, -r, d, d, 0);
        ctx.restore();
      } else if (frameStyle === 'arch') {
        const archR = Math.min(drawW / 2, drawH * 0.55);
        const botR = Math.max(6, Math.round(Math.min(drawW, drawH) * 0.03));
        const traceArch = () => {
          ctx.beginPath();
          ctx.moveTo(-drawW / 2, -drawH / 2 + archR);
          ctx.arcTo(-drawW / 2, -drawH / 2, 0, -drawH / 2, archR);
          ctx.arcTo(drawW / 2, -drawH / 2, drawW / 2, -drawH / 2 + archR, archR);
          ctx.lineTo(drawW / 2, drawH / 2 - botR);
          ctx.quadraticCurveTo(drawW / 2, drawH / 2, drawW / 2 - botR, drawH / 2);
          ctx.lineTo(-drawW / 2 + botR, drawH / 2);
          ctx.quadraticCurveTo(-drawW / 2, drawH / 2, -drawW / 2, drawH / 2 - botR);
          ctx.closePath();
        };
        ctx.save();
        ctx.shadowColor = theme.dark ? 'rgba(0,0,0,0.45)' : 'rgba(24, 20, 48, 0.18)';
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 10;
        ctx.fillStyle = 'rgba(0,0,0,0.01)';
        traceArch();
        ctx.fill();
        ctx.restore();
        ctx.save();
        traceArch();
        ctx.clip();
        drawCoverImage(ctx, paintSrc, -drawW / 2, -drawH / 2, drawW, drawH, 0);
        ctx.restore();
      } else if (frameStyle === 'rounded') {
        const radius = Math.max(8, Math.round(Math.min(drawW, drawH) * 0.04));
        drawCoverImage(ctx, paintSrc, -drawW / 2, -drawH / 2, drawW, drawH, radius);
      } else {
        // 'clean': no crop border, ideal for transparent cutouts / logos
        drawCoverImage(ctx, paintSrc, -drawW / 2, -drawH / 2, drawW, drawH, 0);
      }

      ctx.restore();
      continue;
    }

    const url = buildElementSvgUrl(el, theme);
    const img = elementImageCache.get(url);
    if (!img || !img.complete || img.naturalWidth === 0) {
      void preloadCanvasElement(el, theme);
      continue;
    }
    const drawH = computedH;

    ctx.save();
    ctx.globalAlpha = Math.max(0.08, Math.min(1, el.opacity ?? 1));
    ctx.translate(cx, cy);
    if (el.rotation) {
      ctx.rotate((el.rotation * Math.PI) / 180);
    }
    if (el.flipX) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }
}
