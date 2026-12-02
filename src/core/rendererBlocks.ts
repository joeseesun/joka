/**
 * [INPUT]: depends on FALLBACK_LATIN_STACK/FALLBACK_MONO_STACK from ./fonts, MarkdownBlock from ./markdown, layoutStyledRuns/LayoutLine from ./typography, extractDropCap/getInlineCodeMetrics/DropCapMeta from ./rendererDecor
 * [OUTPUT]: exports PositionedBlock and layoutMarkdownBlocks editorial block measurement engine
 * [POS]: Markdown block-level measuring & height budgeting pass consumed by renderer.ts inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { FALLBACK_LATIN_STACK, FALLBACK_MONO_STACK } from './fonts';
import type { MarkdownBlock } from './markdown';
import {
  extractDropCap,
  getInlineCodeMetrics,
  type DropCapMeta,
} from './rendererDecor';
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
  },
): { positioned: PositionedBlock[]; totalHeight: number; truncated: boolean } {
  const positioned: PositionedBlock[] = [];
  let totalHeight = 0;
  let truncated = false;
  let dropCapUsed = false;

  for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
    const block = blocks[bIdx]!;
    const isLast = bIdx === blocks.length - 1;

    if (block.type === 'divider') {
      const h = 36;
      const gapAfter = isLast ? 0 : Math.round(baseFontSize * 0.45);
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

    if (block.type === 'heading') {
      isHeading = true;
      const scale =
        block.level === 1 ? (options.isCover ? 1.48 : 1.32) : 1.15;
      fontSize = Math.round(baseFontSize * scale);
      lineRatio = Math.min(lineHeightRatio, 1.42);
    } else if (block.type === 'quote') {
      fontSize = Math.max(22, Math.round(baseFontSize * 0.94));
      indentX = 28;
    } else if (block.type === 'callout') {
      fontSize = Math.max(22, Math.round(baseFontSize * 0.9));
      calloutPadX = 24;
      calloutPadY = 16;
      calloutHeaderH = Math.round(fontSize * 0.95) + 12;
      lineRatio = Math.min(lineHeightRatio, 1.75);
    } else if (block.type === 'bilingual') {
      isBilingual = true;
      fontSize = Math.max(20, Math.round(baseFontSize * 0.78));
      lineRatio = Math.min(lineHeightRatio, 1.55);
      blockStack = FALLBACK_LATIN_STACK;
    } else if (block.type === 'list') {
      indentX = 36;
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
    const { codeFontSize, padX: codePadX } = getInlineCodeMetrics(fontSize);
    const codeSpec = `500 ${codeFontSize}px ${FALLBACK_MONO_STACK}`;

    const measureFn = (txt: string, bold: boolean, code?: boolean) => {
      if (code) {
        ctx.font = codeSpec;
        const w = ctx.measureText(txt).width;
        return /^[ \t]+$/.test(txt) ? w : w + codePadX * 2;
      }
      ctx.font = bold || isHeading ? boldSpec : regularSpec;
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
    const nextBlock = blocks[bIdx + 1];
    const gapAfter = isLast
      ? 0
      : isBilingual
        ? Math.round(baseFontSize * 0.32)
        : block.type === 'list' && nextBlock?.type === 'list'
          ? Math.round(baseFontSize * 0.25)
          : block.type === 'heading'
            ? Math.round(baseFontSize * 0.42)
            : Math.round(baseFontSize * 0.56);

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
    });

    totalHeight += blockHeight + gapAfter;
    if (laid.truncated) {
      truncated = true;
      break;
    }
  }

  return { positioned, totalHeight, truncated };
}
