/**
 * [INPUT]: depends on OrderedListStyle from ./types, FALLBACK_LATIN_STACK/FALLBACK_MONO_STACK from ./fonts, MarkdownBlock from ./markdown, layoutStyledRuns/LayoutLine from ./typography, extractDropCap/getInlineCodeMetrics/DropCapMeta from ./rendererDecor, measureOrderedBadgeSlot from ./rendererMedia
 * [OUTPUT]: exports PositionedBlock, computeListMarkerColumn, and layoutMarkdownBlocks editorial block measurement engine
 * [POS]: Markdown block-level measuring & height budgeting pass (with 4 ordered badge styles, uniform list hanging-indent rails, nested lists, checkboxes, code blocks, and single/2-up inline images) consumed by renderer.ts inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { OrderedListStyle, StampBadgeSpec } from './types';
import { computeAdaptiveImageRowLayout } from './aspectSnap';
import { FALLBACK_LATIN_STACK, FALLBACK_MONO_STACK } from './fonts';
import type { MarkdownBlock } from './markdown';
import { measureDiagramBlock } from './diagram';
import { detectCodeLanguage } from './syntaxHighlight';
import {
  extractDropCap,
  getInlineCodeMetrics,
  type DropCapMeta,
} from './rendererDecor';
import { measureOrderedBadgeSlot, measureStampBadge } from './rendererMedia';
import { layoutStyledRuns, type LayoutLine } from './typography';

export interface PositionedBlock {
  block: MarkdownBlock;
  lines: LayoutLine[];
  fontSize: number;
  lineH: number;
  height: number;
  indentX: number;
  gapAfter: number;
  isBilingual?: boolean;
  dropCap?: DropCapMeta;
  calloutHeaderH?: number;
  calloutPadX?: number;
  calloutPadY?: number;
  /** List marker layout metadata for collision-free hanging indents */
  markerOffsetX?: number;
  markerSlotW?: number;
  listGroupId?: number;
  /** Fenced code block layout metadata */
  codeLines?: string[];
  codePadX?: number;
  codePadY?: number;
  codeHeaderH?: number;
  codeGutterW?: number;
  /** Editorial table layout metadata */
  tableHeaders?: string[];
  tableRows?: string[][];
  tableColWidths?: number[];
  tableRowH?: number;
  /** Inline image layout metadata */
  imageDrawW?: number;
  imageDrawH?: number;
  imageCaption?: string;
  imageCaptions?: string[];
  imageCellWidths?: number[];
  imageRowGap?: number;
  imageCaptionSize?: number;
}

const GENERIC_ALT_RE = /^(?:image|img|photo|picture|screenshot|图片|配图|截图|插图)(?:[\s_-]*\d+)?$/i;

function measureSingleListMarker(
  ctx: CanvasRenderingContext2D,
  block: Extract<MarkdownBlock, { type: 'list' }>,
  fontSize: number,
  orderedListStyle: OrderedListStyle,
  fontStack: string,
): { slotW: number; gutter: number } {
  if (block.checked !== undefined) {
    const boxSize = Math.max(17, Math.round(fontSize * 0.58));
    return {
      slotW: boxSize,
      gutter: Math.max(14, Math.round(fontSize * 0.36)),
    };
  }
  if (block.ordered) {
    return measureOrderedBadgeSlot(
      ctx,
      block.marker,
      fontSize,
      block.depth,
      orderedListStyle,
      fontStack,
    );
  }
  const slotW = Math.max(14, Math.round(fontSize * 0.32));
  return {
    slotW,
    gutter: Math.max(14, Math.round(fontSize * 0.34)),
  };
}

/**
 * Computes collision-free hanging indent metrics for a list item, aligned to sibling
 * items in the same contiguous list group so all body lines share one crisp vertical rail.
 */
export function computeListMarkerColumn(
  ctx: CanvasRenderingContext2D,
  blocks: MarkdownBlock[],
  blockIndex: number,
  fontSize: number,
  orderedListStyle: OrderedListStyle = 'underline',
  fontStack = FALLBACK_LATIN_STACK,
): { markerOffsetX: number; markerSlotW: number; indentX: number; listGroupId: number } {
  const target = blocks[blockIndex];
  if (!target || target.type !== 'list') {
    return { markerOffsetX: 0, markerSlotW: 0, indentX: 0, listGroupId: -1 };
  }

  let groupStart = blockIndex;
  while (groupStart > 0 && blocks[groupStart - 1]?.type === 'list') {
    groupStart -= 1;
  }
  let groupEnd = blockIndex;
  while (groupEnd + 1 < blocks.length && blocks[groupEnd + 1]?.type === 'list') {
    groupEnd += 1;
  }

  const targetKind =
    target.checked !== undefined ? 'task' : target.ordered ? 'ordered' : 'unordered';
  let maxSlotW = 0;
  let gutter = Math.max(14, Math.round(fontSize * 0.36));

  for (let i = groupStart; i <= groupEnd; i++) {
    const item = blocks[i]!;
    if (item.type !== 'list' || item.depth !== target.depth) continue;
    const itemKind =
      item.checked !== undefined ? 'task' : item.ordered ? 'ordered' : 'unordered';
    if (itemKind !== targetKind) continue;
    const m = measureSingleListMarker(ctx, item, fontSize, orderedListStyle, fontStack);
    if (m.slotW > maxSlotW) maxSlotW = m.slotW;
    if (m.gutter > gutter) gutter = m.gutter;
  }

  const nestIndent = target.depth * Math.round(fontSize * 0.92);
  return {
    markerOffsetX: nestIndent,
    markerSlotW: maxSlotW,
    indentX: nestIndent + maxSlotW + gutter,
    listGroupId: groupStart,
  };
}

function wrapCodeLines(
  ctx: CanvasRenderingContext2D,
  rawLines: string[],
  maxWidth: number,
  codeFontSpec: string,
): string[] {
  ctx.font = codeFontSpec;
  const out: string[] = [];
  for (const raw of rawLines) {
    if (!raw) {
      out.push('');
      continue;
    }
    if (ctx.measureText(raw).width <= maxWidth) {
      out.push(raw);
      continue;
    }
    const leadMatch = raw.match(/^([ ]+)/);
    const contPrefix = leadMatch ? `${leadMatch[1]}  ` : '  ';
    let cur = '';
    for (const ch of [...raw]) {
      const candidate = cur + ch;
      if (cur && ctx.measureText(candidate).width > maxWidth) {
        out.push(cur);
        cur = contPrefix + ch;
      } else {
        cur = candidate;
      }
    }
    if (cur) out.push(cur);
  }
  return out;
}

export function layoutMarkdownBlocks(
  ctx: CanvasRenderingContext2D,
  blocks: MarkdownBlock[],
  baseFontSize: number,
  lineHeightRatio: number,
  letterSpacing: number,
  maxWidth: number,
  fontStack: string,
  regularWeight: number,
  boldWeight: number,
  options: {
    availHeight?: number;
    enableDropCap?: boolean;
    isCover?: boolean;
    inlineImages?: Record<string, HTMLImageElement | null>;
    orderedListStyle?: OrderedListStyle;
    inlineImageAspectRatio?: number;
    imageRowMode?: 'adaptive' | 'equal';
  },
): { positioned: PositionedBlock[]; totalHeight: number; truncated: boolean } {
  const positioned: PositionedBlock[] = [];
  let totalHeight = 0;
  let truncated = false;
  let dropCapUsed = false;

  for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
    const block = blocks[bIdx]!;
    const isLast = bIdx === blocks.length - 1;
    const nextBlock = blocks[bIdx + 1];

    if (block.type === 'divider') {
      const h = 36;
      const gapAfter = isLast ? 0 : Math.round(baseFontSize * 0.48);
      if (options.availHeight && totalHeight + h > options.availHeight && positioned.length > 0) {
        truncated = true;
        break;
      }
      positioned.push({
        block,
        lines: [],
        fontSize: baseFontSize,
        lineH: h,
        height: h,
        indentX: 0,
        gapAfter,
      });
      totalHeight += h + gapAfter;
      continue;
    }

    if (block.type === 'corner-badge') {
      continue;
    }

    if (block.type === 'table') {
      const colCount = Math.max(1, block.headers.length);
      const headerTexts = block.headers.map((runs) => runs.map((r) => r.text).join(''));
      const bodyTexts = block.rows.map((row) =>
        row.map((runs) => runs.map((r) => r.text).join('')),
      );
      let tSize = Math.max(16, Math.round(baseFontSize * (colCount >= 4 ? 0.62 : 0.72)));
      const padX = 12;
      const measureCols = (fs: number) => {
        ctx.font = `${boldWeight} ${fs}px ${fontStack}`;
        const widths = headerTexts.map((h) => Math.ceil(ctx.measureText(h).width) + padX * 2);
        ctx.font = `${regularWeight} ${fs}px ${fontStack}`;
        for (const row of bodyTexts) {
          for (let c = 0; c < colCount; c++) {
            const w = Math.ceil(ctx.measureText(row[c] ?? '').width) + padX * 2;
            if (w > widths[c]!) widths[c] = w;
          }
        }
        return widths;
      };
      let naturalWidths = measureCols(tSize);
      let sumW = naturalWidths.reduce((a, b) => a + b, 0);
      if (sumW > maxWidth && tSize > 15) {
        tSize = Math.max(15, Math.round(tSize * Math.max(0.78, maxWidth / sumW)));
        naturalWidths = measureCols(tSize);
        sumW = naturalWidths.reduce((a, b) => a + b, 0);
      }
      const scaleW = sumW > 0 ? maxWidth / sumW : 1;
      const colWidths = naturalWidths.map((w) => Math.max(48, Math.floor(w * scaleW)));
      const usedW = colWidths.reduce((a, b) => a + b, 0);
      colWidths[colWidths.length - 1]! += Math.max(0, Math.floor(maxWidth) - usedW);

      const rowH = Math.max(38, Math.round(tSize * 2.05));
      const remainingH = options.availHeight ? options.availHeight - totalHeight : undefined;
      let visibleRows = bodyTexts;
      if (remainingH !== undefined) {
        const maxRows = Math.floor(remainingH / rowH) - 1;
        if (maxRows < 0 && positioned.length > 0) {
          truncated = true;
          break;
        }
        if (maxRows >= 0 && bodyTexts.length > maxRows) {
          visibleRows = bodyTexts.slice(0, maxRows);
          truncated = true;
        }
      }
      const blockHeight = (visibleRows.length + 1) * rowH;
      const gapAfter = isLast ? 0 : Math.round(baseFontSize * 0.58);
      positioned.push({
        block,
        lines: [],
        fontSize: tSize,
        lineH: rowH,
        height: blockHeight,
        indentX: 0,
        gapAfter,
        tableHeaders: headerTexts,
        tableRows: visibleRows,
        tableColWidths: colWidths,
        tableRowH: rowH,
      });
      totalHeight += blockHeight + gapAfter;
      if (truncated) break;
      continue;
    }

    if (block.type === 'diagram') {
      const diagH = measureDiagramBlock(ctx, block.diagram, maxWidth, baseFontSize);
      const gapAfter = isLast ? 0 : Math.round(baseFontSize * 0.62);
      if (
        options.availHeight !== undefined &&
        positioned.length > 0 &&
        totalHeight + diagH > options.availHeight
      ) {
        truncated = true;
        break;
      }
      positioned.push({
        block,
        lines: [],
        fontSize: baseFontSize,
        lineH: diagH,
        height: diagH,
        indentX: 0,
        gapAfter,
      });
      totalHeight += diagH + gapAfter;
      continue;
    }

    if (block.type === 'codeblock') {
      const resolvedLang = detectCodeLanguage(block.lines, block.lang);
      const codeFontSize = Math.max(15, Math.round(baseFontSize * 0.64));
      const codeLineH = Math.round(codeFontSize * 1.54);
      const codePadX = 20;
      const codePadY = 16;
      const codeHeaderH = resolvedLang ? Math.round(codeFontSize * 1.15) + 12 : 0;
      const showGutter = block.lines.length >= 2;
      const codeGutterW = showGutter
        ? Math.max(36, String(block.lines.length).length * Math.round(codeFontSize * 0.65) + 22)
        : 0;
      const codeFontSpec = `500 ${codeFontSize}px ${FALLBACK_MONO_STACK}`;
      const wrapped = wrapCodeLines(
        ctx,
        block.lines,
        Math.max(120, maxWidth - codePadX * 2 - codeGutterW),
        codeFontSpec,
      );
      const remainingH = options.availHeight ? options.availHeight - totalHeight : undefined;
      const availCodeH =
        remainingH !== undefined ? remainingH - codePadY * 2 - codeHeaderH : undefined;
      let visibleLines = wrapped;
      if (availCodeH !== undefined) {
        const maxCodeLines = Math.floor(availCodeH / codeLineH);
        if (maxCodeLines <= 0 && positioned.length > 0) {
          truncated = true;
          break;
        }
        if (maxCodeLines > 0 && wrapped.length > maxCodeLines) {
          visibleLines = [...wrapped.slice(0, maxCodeLines - 1), '…'];
          truncated = true;
        }
      }
      const blockHeight = codePadY * 2 + codeHeaderH + Math.max(1, visibleLines.length) * codeLineH;
      const gapAfter = isLast ? 0 : Math.round(baseFontSize * 0.58);
      positioned.push({
        block,
        lines: [],
        fontSize: codeFontSize,
        lineH: codeLineH,
        height: blockHeight,
        indentX: 0,
        gapAfter,
        codeLines: visibleLines,
        codePadX,
        codePadY,
        codeHeaderH,
        codeGutterW,
      });
      totalHeight += blockHeight + gapAfter;
      if (truncated) break;
      continue;
    }

    if (block.type === 'image') {
      const img = options.inlineImages?.[block.src] ?? null;
      const natW = img && img.naturalWidth > 0 ? img.naturalWidth : 16;
      const natH = img && img.naturalHeight > 0 ? img.naturalHeight : 9;
      const hasCustomInlineAspect =
        typeof options.inlineImageAspectRatio === 'number' &&
        Number.isFinite(options.inlineImageAspectRatio) &&
        options.inlineImageAspectRatio >= 0.55 &&
        options.inlineImageAspectRatio <= 3.0;
      const aspect = hasCustomInlineAspect
        ? 1 / options.inlineImageAspectRatio!
        : block.layout === 'wide'
          ? 9 / 16
          : block.layout === 'card'
            ? 3 / 4
            : natH / natW;
      const caption = block.alt && !GENERIC_ALT_RE.test(block.alt) ? block.alt : '';
      const captionSize = Math.max(15, Math.round(baseFontSize * 0.56));
      const captionReserve = caption ? captionSize + 18 : 0;

      const remainingH = options.availHeight ? options.availHeight - totalHeight : undefined;
      const maxImgH = options.availHeight
        ? Math.max(160, Math.round(options.availHeight * (hasCustomInlineAspect ? 0.62 : 0.46)))
        : Math.round(maxWidth * 1.35);
      const budgetImgH =
        remainingH !== undefined
          ? Math.min(maxImgH, Math.max(120, remainingH - captionReserve))
          : maxImgH;

      let drawW = Math.round(maxWidth);
      let drawH = Math.round(drawW * aspect);
      if (hasCustomInlineAspect || block.layout === 'wide' || block.layout === 'card') {
        drawH = Math.max(100, Math.min(drawH, Math.round(budgetImgH)));
      } else if (drawH > budgetImgH) {
        drawH = Math.max(110, Math.round(budgetImgH));
        drawW = Math.min(Math.round(maxWidth), Math.max(140, Math.round(drawH / aspect)));
      }
      const blockHeight = drawH + captionReserve;
      if (
        options.availHeight &&
        totalHeight + blockHeight > options.availHeight &&
        positioned.length > 0
      ) {
        truncated = true;
        break;
      }

      const gapAfter = isLast ? 0 : Math.round(baseFontSize * 0.6);
      positioned.push({
        block,
        lines: [],
        fontSize: baseFontSize,
        lineH: drawH,
        height: blockHeight,
        indentX: 0,
        gapAfter,
        imageDrawW: drawW,
        imageDrawH: drawH,
        imageCaption: caption || undefined,
        imageCaptionSize: captionSize,
      });
      totalHeight += blockHeight + gapAfter;
      continue;
    }

    if (block.type === 'image-row') {
      const gap = block.items.length >= 3 ? 10 : 14;
      const captions = block.items.map((it) =>
        it.alt && !GENERIC_ALT_RE.test(it.alt) ? it.alt : '',
      );
      const captionSize = Math.max(14, Math.round(baseFontSize * 0.52));
      const captionReserve = captions.some(Boolean) ? captionSize + 18 : 0;

      const naturalRatios = block.items.map((it) => {
        const el = options.inlineImages?.[it.src];
        return el && el.naturalWidth > 0 && el.naturalHeight > 0
          ? el.naturalWidth / el.naturalHeight
          : 4 / 3;
      });

      const remainingH = options.availHeight ? options.availHeight - totalHeight : undefined;
      const hasCustomRowAspect =
        typeof options.inlineImageAspectRatio === 'number' &&
        Number.isFinite(options.inlineImageAspectRatio) &&
        options.inlineImageAspectRatio >= 0.55 &&
        options.inlineImageAspectRatio <= 3.0;
      const maxRowH = options.availHeight
        ? Math.max(150, Math.round(options.availHeight * (hasCustomRowAspect ? 0.56 : 0.44)))
        : Math.round(maxWidth * 0.72);
      const effectiveMaxH =
        remainingH !== undefined
          ? Math.max(120, Math.min(maxRowH, remainingH - captionReserve))
          : maxRowH;

      const { cellWidths, rowHeight } = computeAdaptiveImageRowLayout(
        naturalRatios,
        maxWidth,
        gap,
        {
          equalSplit: options.imageRowMode === 'equal',
          maxRowH: effectiveMaxH,
          minRowH: 110,
          customRowAspect: hasCustomRowAspect ? options.inlineImageAspectRatio : undefined,
        },
      );

      const blockHeight = rowHeight + captionReserve;
      if (
        options.availHeight &&
        totalHeight + blockHeight > options.availHeight &&
        positioned.length > 0
      ) {
        truncated = true;
        break;
      }
      const gapAfter = isLast ? 0 : Math.round(baseFontSize * 0.6);
      positioned.push({
        block,
        lines: [],
        fontSize: baseFontSize,
        lineH: rowHeight,
        height: blockHeight,
        indentX: 0,
        gapAfter,
        imageDrawW: Math.round(maxWidth),
        imageDrawH: rowHeight,
        imageCaptions: captions,
        imageCellWidths: cellWidths,
        imageRowGap: gap,
        imageCaptionSize: captionSize,
      });
      totalHeight += blockHeight + gapAfter;
      continue;
    }

    let fontSize = baseFontSize;
    let isHeading = false;
    let isBilingual = false;
    let indentX = 0;
    let lineRatio = lineHeightRatio;
    let blockStack = fontStack;
    let activeRuns = block.runs;
    let dropCap: DropCapMeta | undefined;
    let calloutHeaderH = 0;
    let calloutPadX = 0;
    let calloutPadY = 0;
    let markerOffsetX: number | undefined;
    let markerSlotW: number | undefined;
    let listGroupId: number | undefined;

    if (block.type === 'heading') {
      isHeading = true;
      const scale =
        block.level === 1
          ? options.isCover
            ? 1.48
            : 1.32
          : block.level === 2
            ? 1.15
            : 1.04;
      fontSize = Math.round(baseFontSize * scale);
      lineRatio = Math.min(lineHeightRatio, 1.4);
    } else if (block.type === 'quote') {
      fontSize = Math.max(22, Math.round(baseFontSize * 0.94));
      indentX = Math.max(26, Math.round(fontSize * 0.68));
      lineRatio = Math.max(1.42, Math.min(lineHeightRatio, 1.72));
    } else if (block.type === 'callout') {
      fontSize = Math.max(22, Math.round(baseFontSize * 0.9));
      calloutPadX = 24;
      calloutPadY = 16;
      calloutHeaderH = Math.round(fontSize * 0.95) + 12;
      lineRatio = Math.min(lineHeightRatio, 1.7);
    } else if (block.type === 'bilingual') {
      isBilingual = true;
      fontSize = Math.max(20, Math.round(baseFontSize * 0.78));
      lineRatio = Math.min(lineHeightRatio, 1.55);
      blockStack = FALLBACK_LATIN_STACK;
    } else if (block.type === 'list') {
      const col = computeListMarkerColumn(
        ctx,
        blocks,
        bIdx,
        fontSize,
        options.orderedListStyle ?? 'underline',
        fontStack,
      );
      markerOffsetX = col.markerOffsetX;
      markerSlotW = col.markerSlotW;
      indentX = col.indentX;
      listGroupId = col.listGroupId;
      // Tighter intra-item line-height so wrapped lines visually group with their own bullet/number
      lineRatio = Math.max(1.36, Math.min(lineHeightRatio * 0.84, 1.56));
    } else if (
      block.type === 'paragraph' &&
      options.enableDropCap &&
      !dropCapUsed
    ) {
      const extracted = extractDropCap(block.runs);
      if (extracted) {
        dropCapUsed = true;
        const dropSize = Math.round(baseFontSize * 2.18);
        ctx.font = `${boldWeight} ${dropSize}px ${fontStack}`;
        const charW = ctx.measureText(extracted.char).width;
        dropCap = {
          char: extracted.char,
          size: dropSize,
          width: Math.ceil(charW + Math.max(12, baseFontSize * 0.34)),
        };
        activeRuns = extracted.restRuns;
      }
    }

    const lineH = Math.round(fontSize * lineRatio);
    const italicPrefix = isBilingual ? 'italic ' : '';
    const regularSpec = `${italicPrefix}${isHeading ? boldWeight : regularWeight} ${fontSize}px ${blockStack}`;
    const boldSpec = `${italicPrefix}${boldWeight} ${fontSize}px ${blockStack}`;
    const italicRegularSpec = `italic ${isHeading ? boldWeight : regularWeight} ${fontSize}px ${blockStack}`;
    const italicBoldSpec = `italic ${boldWeight} ${fontSize}px ${blockStack}`;
    const { codeFontSize, padX: codePadX } = getInlineCodeMetrics(fontSize);
    const codeSpec = `500 ${codeFontSize}px ${FALLBACK_MONO_STACK}`;

    const measureFn = (
      txt: string,
      bold: boolean,
      code?: boolean,
      italic?: boolean,
      badge?: StampBadgeSpec,
    ) => {
      if (badge) {
        return measureStampBadge(ctx, badge, fontSize).width + 4;
      }
      if (code) {
        ctx.font = codeSpec;
        const w = ctx.measureText(txt).width;
        return /^[ \t]+$/.test(txt) ? w : w + codePadX * 2;
      }
      if (italic) {
        ctx.font = bold || isHeading ? italicBoldSpec : italicRegularSpec;
      } else {
        ctx.font = bold || isHeading ? boldSpec : regularSpec;
      }
      return ctx.measureText(txt).width;
    };

    const extraBlockChrome = calloutPadY * 2 + calloutHeaderH;
    const remainingH = options.availHeight ? options.availHeight - totalHeight : undefined;
    const availLinesH =
      remainingH !== undefined ? remainingH - extraBlockChrome : undefined;
    const maxLines =
      availLinesH !== undefined ? Math.max(1, Math.floor(availLinesH / lineH)) : undefined;

    if (availLinesH !== undefined && availLinesH < lineH && positioned.length > 0) {
      truncated = true;
      break;
    }

    const availBlockW =
      block.type === 'callout'
        ? Math.max(140, maxWidth - calloutPadX * 2)
        : Math.max(120, maxWidth - indentX);

    const laid = layoutStyledRuns(
      measureFn,
      activeRuns,
      availBlockW,
      letterSpacing,
      maxLines,
      dropCap ? { count: 2, width: dropCap.width } : undefined,
    );

    const minLines = dropCap ? Math.max(2, laid.lines.length) : laid.lines.length;
    const blockHeight = extraBlockChrome + minLines * lineH;

    let gapAfter = 0;
    if (!isLast) {
      if (isBilingual) {
        gapAfter = Math.round(baseFontSize * 0.32);
      } else if (block.type === 'list') {
        if (nextBlock?.type === 'list') {
          // Sub-item hugs parent closer; sibling items get clear Gestalt separation
          gapAfter =
            nextBlock.depth > block.depth
              ? Math.round(baseFontSize * 0.24)
              : Math.round(baseFontSize * 0.44);
        } else {
          gapAfter = Math.round(baseFontSize * 0.64);
        }
      } else if (block.type === 'heading') {
        gapAfter = Math.round(baseFontSize * 0.42);
      } else if (nextBlock?.type === 'list') {
        gapAfter = Math.round(baseFontSize * 0.52);
      } else {
        gapAfter = Math.round(baseFontSize * 0.58);
      }
    }

    positioned.push({
      block,
      lines: laid.lines,
      fontSize,
      lineH,
      height: blockHeight,
      indentX,
      gapAfter,
      isBilingual,
      dropCap,
      calloutHeaderH: calloutHeaderH || undefined,
      calloutPadX: calloutPadX || undefined,
      calloutPadY: calloutPadY || undefined,
      markerOffsetX,
      markerSlotW,
      listGroupId,
    });

    totalHeight += blockHeight + gapAfter;
    if (laid.truncated) {
      truncated = true;
      break;
    }
  }

  return { positioned, totalHeight, truncated };
}
