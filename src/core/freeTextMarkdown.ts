/**
 * [INPUT]: depends on CanvasElement/HighlightStyle/OrderedListStyle/PosterTheme from ./types, parseMarkdownBlocks from ./markdown, layoutMarkdownBlocks from ./rendererBlocks, drawCalloutBox/drawEditorialDivider/drawRoundedRect/drawTokensLine from ./rendererDecor, drawCodeBlockBox/drawOrderedBadge/drawTableBlock/drawTaskCheckbox/drawUnorderedBullet from ./rendererMedia, FALLBACK_LATIN_STACK from ./fonts
 * [OUTPUT]: exports hasMarkdownSyntax, estimateMarkdownFreeTextHeight, and drawFreeTextMarkdownElement so any freeform canvas text element natively renders Markdown headings, bullet/ordered/task lists, quotes, callouts, highlights, bold/italic/code, tables, and code blocks
 * [POS]: Markdown rendering bridge for freeform CanvasElement text boxes inside src/core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  CanvasElement,
  HighlightStyle,
  OrderedListStyle,
  PosterTheme,
} from './types';
import { FALLBACK_LATIN_STACK } from './fonts';
import { parseMarkdownBlocks } from './markdown';
import { layoutMarkdownBlocks } from './rendererBlocks';
import {
  drawCalloutBox,
  drawEditorialDivider,
  drawRoundedRect,
  drawTokensLine,
} from './rendererDecor';
import {
  drawCodeBlockBox,
  drawOrderedBadge,
  drawTableBlock,
  drawTaskCheckbox,
  drawUnorderedBullet,
} from './rendererMedia';

const MARKDOWN_SYNTAX_RE =
  /(?:^|\n)\s*(?:#{1,6}\s+|[-*+•]\s+|\d+[.)、]\s+|[一二三四五六七八九十]+[、.]\s+|>\s*|```|---\s*$|::|\|.*\|)|(\*\*|==|~~|`)[^\n`]+?\1|\*[^\s*][^\n*]*?\*/m;

export function hasMarkdownSyntax(text: string): boolean {
  if (!text) return false;
  return MARKDOWN_SYNTAX_RE.test(text);
}

/**
 * Estimates vertical height for a Markdown-containing freeform text element so overlay
 * selection bounds stay tight without running a Canvas 2D measurement pass.
 */
export function estimateMarkdownFreeTextHeight(
  text: string,
  fontSize: number,
  lineHeight: number,
  innerW: number,
  padY: number,
): number {
  const blocks = parseMarkdownBlocks(text, true);
  if (blocks.length === 0) return Math.round(fontSize * lineHeight + padY * 2);
  let total = 0;
  blocks.forEach((b, idx) => {
    const scale =
      b.type === 'heading' ? (b.level === 1 ? 1.32 : b.level === 2 ? 1.15 : 1.04) : 1;
    const fSize = Math.round(fontSize * scale);
    const lh = b.type === 'heading' ? Math.min(lineHeight, 1.4) : lineHeight;
    if (b.type === 'divider') {
      total += Math.round(fSize * 0.9);
    } else if (b.type === 'codeblock') {
      const codeLines = Math.max(1, b.lines.length);
      total += Math.round(codeLines * Math.max(18, fSize * 0.68) * 1.55 + 48);
    } else if (b.type === 'table') {
      total += Math.round((b.rows.length + 1) * Math.max(36, fSize * 1.45) + 12);
    } else {
      const raw =
        'runs' in b
          ? b.runs.map((r) => r.text).join('')
          : '';
      const indent = b.type === 'list' ? fSize * 1.4 : b.type === 'quote' ? fSize * 0.8 : 0;
      const effW = Math.max(40, innerW - indent);
      const paras = raw.split('\n');
      let lines = 0;
      for (const p of paras) {
        if (!p) {
          lines += 1;
          continue;
        }
        let w = 0;
        let pLines = 1;
        for (const ch of p) {
          const cw = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch)
            ? fSize * 1.02
            : fSize * 0.58;
          if (w > 0 && w + cw > effW) {
            pLines += 1;
            w = cw;
          } else {
            w += cw;
          }
        }
        lines += pLines;
      }
      total += Math.round(Math.max(1, lines) * fSize * lh);
      if (b.type === 'callout') total += Math.round(fSize * 1.6);
    }
    if (idx < blocks.length - 1) {
      const next = blocks[idx + 1];
      if (b.type === 'list' && next?.type === 'list') {
        total += Math.round(fontSize * 0.24);
      } else {
        total += Math.round(fontSize * 0.48);
      }
    }
  });
  return Math.max(Math.round(fontSize * lineHeight + padY * 2), total + padY * 2);
}

export interface FreeTextBackdropPaintOptions {
  drawW: number;
  boxH: number;
  bgStyle: NonNullable<CanvasElement['textBgStyle']>;
  theme: PosterTheme;
}

export function drawFreeTextCardBackdrop(
  ctx: CanvasRenderingContext2D,
  { drawW, boxH, bgStyle, theme }: FreeTextBackdropPaintOptions,
): void {
  if (bgStyle === 'none') return;
  const radius = 22;
  ctx.save();
  ctx.shadowColor = bgStyle === 'dark' ? 'rgba(0, 0, 0, 0.32)' : 'rgba(24, 20, 38, 0.14)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle =
    bgStyle === 'light'
      ? 'rgba(255, 253, 248, 0.94)'
      : bgStyle === 'dark'
        ? 'rgba(20, 17, 32, 0.88)'
        : bgStyle === 'glass'
          ? theme.dark
            ? 'rgba(20, 17, 32, 0.54)'
            : 'rgba(255, 255, 255, 0.72)'
          : theme.accent;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-drawW / 2, -boxH / 2, drawW, boxH, radius);
  else ctx.rect(-drawW / 2, -boxH / 2, drawW, boxH);
  ctx.fill();
  if (bgStyle !== 'accent') {
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle =
      bgStyle === 'dark' || (bgStyle === 'glass' && theme.dark)
        ? 'rgba(255, 255, 255, 0.18)'
        : 'rgba(24, 20, 38, 0.09)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFreeTextMarkdownElement(
  ctx: CanvasRenderingContext2D,
  el: CanvasElement,
  drawW: number,
  H: number,
  cx: number,
  cy: number,
  theme: PosterTheme,
  opts: {
    fontStack: string;
    regularWeight: number;
    boldWeight: number;
    resolvedInk: string;
    highlightStyle: HighlightStyle;
    orderedListStyle: OrderedListStyle;
    sketchStyle?: boolean;
  },
): void {
  const fSize = Math.max(16, Math.min(180, el.fontSize ?? 44));
  const lh = Math.max(1.05, Math.min(2.2, el.lineHeight ?? 1.38));
  const bgStyle = el.textBgStyle ?? 'none';
  const padX = bgStyle !== 'none' ? 28 : 10;
  const padY = bgStyle !== 'none' ? 24 : 8;
  const innerW = Math.max(60, drawW - padX * 2);
  const letterSpacing = el.letterSpacing ?? 0;
  const blocks = parseMarkdownBlocks(el.textContent ?? '', true);
  if (blocks.length === 0) return;

  const isDarkCard = bgStyle === 'dark' || bgStyle === 'accent';
  const localTheme: PosterTheme =
    bgStyle === 'light'
      ? {
          ...theme,
          dark: false,
          surface: '#FFFDF8',
          ink: opts.resolvedInk,
          soft: '#4B4563',
          muted: '#7A7390',
          rule: 'rgba(24, 20, 38, 0.14)',
        }
      : isDarkCard
        ? {
            ...theme,
            dark: true,
            surface: '#141120',
            ink: opts.resolvedInk,
            soft: '#D4CFE6',
            muted: '#9F97BC',
            rule: 'rgba(255, 255, 255, 0.16)',
            accent: bgStyle === 'accent' ? '#FFFFFF' : theme.accent,
          }
        : {
            ...theme,
            ink: opts.resolvedInk,
          };

  const baseWeight = el.fontWeight === 'bold' ? opts.boldWeight : opts.regularWeight;
  const italicBase = el.fontItalic ? 'italic ' : '';

  const laidOut = layoutMarkdownBlocks(
    ctx,
    blocks,
    fSize,
    lh,
    letterSpacing,
    innerW,
    opts.fontStack,
    baseWeight,
    opts.boldWeight,
    {
      orderedListStyle: opts.orderedListStyle,
    },
  );

  const contentH = Math.max(Math.round(fSize * lh + padY * 2), Math.round(laidOut.totalHeight + padY * 2));
  const explicitH = el.boxHeight
    ? Math.max(64, Math.round(H * Math.max(0.08, Math.min(0.92, el.boxHeight))))
    : 0;
  const boxH = Math.max(contentH, explicitH);

  ctx.save();
  ctx.globalAlpha = Math.max(0.08, Math.min(1, el.opacity ?? 1));
  ctx.translate(cx, cy);
  if (el.rotation) {
    ctx.rotate((el.rotation * Math.PI) / 180);
  }

  drawFreeTextCardBackdrop(ctx, { drawW, boxH, bgStyle, theme });

  const textLeft = -drawW / 2 + padX;
  const textRight = drawW / 2 - padX;
  const textCenterX = 0;
  const align = el.textAlign ?? 'left';
  const centerAlign = align === 'center';
  const rightAlign = align === 'right';

  // Center list groups cleanly when align === 'center'
  const centeredListOriginX = new Map<number, number>();
  if (centerAlign) {
    const groupMaxRowW = new Map<number, number>();
    for (const item of laidOut.positioned) {
      if (item.block.type !== 'list' || item.listGroupId === undefined) continue;
      const maxLineW = item.lines.reduce((m, ln) => Math.max(m, ln.width), 0);
      const rowW = item.indentX + maxLineW;
      if (rowW > (groupMaxRowW.get(item.listGroupId) ?? 0)) {
        groupMaxRowW.set(item.listGroupId, rowW);
      }
    }
    for (const [gid, maxRowW] of groupMaxRowW.entries()) {
      const clampedW = Math.min(innerW, maxRowW);
      centeredListOriginX.set(gid, textLeft + Math.max(0, Math.round((innerW - clampedW) / 2)));
    }
  }

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  let y = -laidOut.totalHeight / 2;

  for (const item of laidOut.positioned) {
    const {
      block,
      lines,
      fontSize: bSize,
      lineH,
      height,
      indentX,
      gapAfter,
      isBilingual,
      calloutHeaderH = 0,
      calloutPadX = 0,
      calloutPadY = 0,
      markerOffsetX = 0,
      markerSlotW = 0,
      listGroupId,
      codeLines,
      codePadX = 22,
      codePadY = 16,
      codeHeaderH = 0,
      codeGutterW = 0,
      tableHeaders,
      tableRows,
      tableColWidths,
      tableRowH = 40,
    } = item;

    if (block.type === 'divider') {
      const midY = y + lineH / 2;
      const lineW = Math.min(200, innerW * 0.42);
      const dcx = centerAlign ? textCenterX : rightAlign ? textRight - lineW / 2 : textLeft + lineW / 2;
      drawEditorialDivider(ctx, dcx, midY, lineW, localTheme, opts.sketchStyle);
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'table' && tableHeaders && tableRows && tableColWidths) {
      drawTableBlock(
        ctx,
        textLeft,
        y,
        innerW,
        height,
        tableHeaders,
        tableRows,
        block.alignments,
        tableColWidths,
        tableRowH,
        bSize,
        localTheme,
        opts.fontStack,
        baseWeight,
        opts.boldWeight,
        opts.sketchStyle,
      );
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'codeblock' && codeLines) {
      drawCodeBlockBox(
        ctx,
        textLeft,
        y,
        innerW,
        height,
        block.lang,
        codeLines,
        bSize,
        lineH,
        codePadX,
        codePadY,
        codeHeaderH,
        localTheme,
        codeGutterW,
      );
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'callout') {
      drawCalloutBox(
        ctx,
        textLeft,
        y,
        innerW,
        height,
        block.kind,
        block.title,
        bSize,
        localTheme,
        opts.sketchStyle,
      );
      y += calloutPadY + calloutHeaderH;
    }

    const isHeading = block.type === 'heading';
    const isQuote = block.type === 'quote';
    const isCompletedTask = block.type === 'list' && block.checked === true;
    const activeStack = isBilingual ? FALLBACK_LATIN_STACK : opts.fontStack;
    const italicPrefix = isBilingual ? 'italic ' : italicBase;
    const regularSpec = `${italicPrefix}${isHeading ? opts.boldWeight : baseWeight} ${bSize}px ${activeStack}`;
    const boldSpec = `${italicPrefix}${opts.boldWeight} ${bSize}px ${activeStack}`;
    const textColor = isCompletedTask
      ? localTheme.muted
      : isQuote || isBilingual
        ? localTheme.soft
        : localTheme.ink;

    if (isQuote && !centerAlign) {
      ctx.save();
      ctx.fillStyle = localTheme.accent;
      drawRoundedRect(ctx, textLeft + 2, y + 6, 4.5, Math.max(20, height - 14), 2.5);
      ctx.fill();
      ctx.restore();
    }

    const listOriginX =
      block.type === 'list' && centerAlign && listGroupId !== undefined
        ? (centeredListOriginX.get(listGroupId) ?? textLeft)
        : textLeft;

    if (block.type === 'list') {
      const markerX = listOriginX + markerOffsetX;
      if (block.checked !== undefined) {
        drawTaskCheckbox(ctx, block.checked, markerX, y, bSize, lineH, localTheme, markerSlotW);
      } else if (block.ordered) {
        drawOrderedBadge(
          ctx,
          block.marker,
          markerX,
          y,
          bSize,
          lineH,
          localTheme,
          block.depth,
          markerSlotW,
          opts.orderedListStyle,
          opts.fontStack,
        );
      } else {
        drawUnorderedBullet(
          ctx,
          markerX,
          y,
          bSize,
          lineH,
          localTheme,
          block.depth,
          markerSlotW,
        );
      }
    }

    const lineCenterAlign = centerAlign && block.type !== 'list';
    lines.forEach((ln) => {
      y += lineH;
      const baselineY = y - lineH * 0.28;
      const lx = lineCenterAlign
        ? textCenterX - ln.width / 2
        : rightAlign && block.type !== 'list'
          ? textRight - ln.width - calloutPadX
          : (block.type === 'list' ? listOriginX : textLeft) + calloutPadX + indentX;
      drawTokensLine(
        ctx,
        ln,
        lx,
        baselineY,
        bSize,
        letterSpacing,
        localTheme,
        opts.highlightStyle,
        regularSpec,
        boldSpec,
        textColor,
        lineCenterAlign,
        isCompletedTask,
        opts.sketchStyle,
      );
    });

    y += calloutPadY + gapAfter;
  }

  ctx.restore();
}
