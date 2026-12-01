/**
 * [INPUT]: depends on types from ./types, color helpers from ./color, theme resolver from ./themes, font stacks from ./fonts, Markdown parser from ./markdown, layout from ./typography, backgrounds from ./backgrounds, decor helpers from ./rendererDecor, qrcode from ./qrcode, textures from ./textures, verticalLayout from ./verticalLayout
 * [OUTPUT]: exports renderPosterCanvas
 * [POS]: primary Canvas 2D poster rendering engine inside core/, rendering editorial Markdown (with inline code & callout blocks) + photos + drop caps + seals + adaptive QR footer + light overlays + 1x/2x zero-brand posters
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  PosterFont,
  PosterInput,
  PosterRatio,
  PosterRenderOptions,
  PosterTheme,
  PosterTypography,
  RenderResult,
  ResolvedBackground,
} from './types';
import { resolveCardSurfaceTheme, resolveEffectiveTheme } from './color';
import { resolvePosterBackground } from './themes';
import {
  FALLBACK_LATIN_STACK,
  FALLBACK_MONO_STACK,
  FALLBACK_SANS_STACK,
  getFontStack,
} from './fonts';
import {
  type MarkdownBlock,
  parseMarkdownBlocks,
  stripMarkdownBlockMarkers,
} from './markdown';
import {
  computeAutoFontSize,
  layoutStyledRuns,
  type LayoutLine,
} from './typography';
import {
  drawPosterBackground,
  type StagePaintOptions,
} from './backgrounds';
import {
  drawCalloutBox,
  drawEditorialDivider,
  drawFooterBar,
  drawOrderedBadge,
  drawRoundedRect,
  drawTokensLine,
  type DropCapMeta,
  extractDropCap,
  fitSingleLine,
  getInlineCodeMetrics,
} from './rendererDecor';
import { drawGhostWatermark } from './stageExtras';
import { applyShowcaseTiltTransform } from './stageShowcase';
import { resolveQrRenderState } from './qrcode';
import { drawLightOverlay, drawSealStamp } from './textures';
import { renderVerticalPoster } from './verticalLayout';

interface PositionedBlock {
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

function layoutMarkdownBlocks(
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

function normalizeRenderOptions(
  backgroundOrOptions?: ResolvedBackground | PosterRenderOptions | null,
): PosterRenderOptions {
  if (!backgroundOrOptions) {
    return backgroundOrOptions === null ? { backgroundOverride: null } : {};
  }
  if ('kind' in backgroundOrOptions) {
    return { backgroundOverride: backgroundOrOptions };
  }
  return backgroundOrOptions;
}

/**
 * Renders a pure editorial Markdown / plain-text poster canvas with optional photo,
 * drop cap, highlight brush, personal seal/author bar, light overlay, and 1x/2x export.
 */
export function renderPosterCanvas(
  input: PosterInput,
  theme: PosterTheme,
  font: PosterFont,
  ratio: PosterRatio,
  typography: PosterTypography,
  backgroundOrOptions?: ResolvedBackground | PosterRenderOptions | null,
): RenderResult {
  const options = normalizeRenderOptions(backgroundOrOptions);
  const qrState = resolveQrRenderState(options.qrCode, options.qrImage, options.slideMeta);
  const W = ratio.width;
  const fontStack = getFontStack(font);
  const rawBody = input.text.trim() || '请选中网页文字，或在此输入你喜欢的句子。';
  const plainCharCount = [...rawBody.replace(/[#>*=\-:\s]/g, '')].length;

  const isCinemaSub = Boolean(
    options.photoImage && options.photoMode === 'cinema-sub' && !theme.isVertical,
  );
  const isBackdropPhoto = Boolean(
    options.photoImage && options.photoMode === 'backdrop',
  );
  const resolvedBg =
    options.backgroundOverride === undefined
      ? resolvePosterBackground(typography)
      : options.backgroundOverride;
  const polarityTheme = resolveEffectiveTheme(
    theme,
    isBackdropPhoto && !theme.surface
      ? { kind: 'solid', color: '#141518' }
      : resolvedBg,
  );
  const surfaceTheme = resolveCardSurfaceTheme(
    polarityTheme,
    typography.cardSurface,
    typography.accentOverride,
  );
  const effectiveTheme = isCinemaSub
    ? {
        ...surfaceTheme,
        dark: true,
        ink: '#FBF6E8',
        soft: '#E2D8C3',
        muted: '#B6AA92',
        accent: '#F5B841',
        rule: 'rgba(251, 246, 232, 0.24)',
        highlightBg: 'rgba(245, 184, 65, 0.34)',
        highlightTextColor: undefined,
      }
    : surfaceTheme;

  const stageOptions: StagePaintOptions = {
    transparentCard: options.transparentCard ?? typography.transparentCard,
    photoImage: options.photoImage,
    photoMode: options.photoMode,
    sealText: options.author?.sealText,
    sealStyle: options.author?.sealStyle,
    fontStack,
    paperStack: typography.paperStack,
    bookmarkRibbon: typography.bookmarkRibbon,
    paperTexture: typography.paperTexture,
    cardRadius: typography.cardRadius,
    framePresentation: typography.framePresentation,
  };

  const leadChar =
    rawBody
      .replace(/^[#>*=\-:\s]+/gm, '')
      .trim()
      .match(/[\u4e00-\u9fffA-Za-z]/)?.[0] ?? '';

  // Vertical 古籍竖排 path
  if (effectiveTheme.isVertical) {
    const H = ratio.height ?? ratio.minHeight;
    const scale = typography.exportScale;
    const canvas = document.createElement('canvas');
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    const frame = drawPosterBackground(
      ctx,
      W,
      H,
      effectiveTheme,
      ratio,
      typography.showDecorMark,
      typography.paddingPreset,
      resolvedBg,
      stageOptions,
    );
    const vMetrics = renderVerticalPoster(
      ctx,
      frame,
      stripMarkdownBlockMarkers(rawBody),
      typography.showAttribution ? input.attribution : '',
      effectiveTheme,
      fontStack,
      font.weight,
      typography,
      options.author,
      qrState,
    );
    drawLightOverlay(
      ctx,
      W,
      H,
      typography.lightOverlay,
      Boolean(effectiveTheme.dark),
    );
    return {
      canvas,
      logicalWidth: W,
      logicalHeight: H,
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
      truncated: vMetrics.truncated,
      effectiveFontSize: vMetrics.effectiveFontSize,
    };
  }

  // Horizontal editorial Markdown layout path
  const blocks = parseMarkdownBlocks(rawBody, typography.panguSpacing);
  const kickerText = typography.showKicker ? input.kicker.trim() : '';
  const attrText = typography.showAttribution ? input.attribution.trim() : '';
  const authorActive = Boolean(
    options.author?.enabled &&
      (options.author.name.trim() ||
        options.author.handle.trim() ||
        options.author.showDate ||
        options.author.showReadingMeta ||
        options.avatarImage),
  );

  const probe = document.createElement('canvas');
  const pctx = probe.getContext('2d')!;
  const probeFrame = drawPosterBackground(
    pctx,
    W,
    ratio.height ?? ratio.minHeight,
    effectiveTheme,
    ratio,
    typography.showDecorMark,
    typography.paddingPreset,
    resolvedBg,
    stageOptions,
  );

  const centerAlign =
    typography.align === 'center' ||
    (typography.align === 'theme' && probeFrame.defaultCenter);
  const enableDropCap = Boolean(
    typography.dropCap && !centerAlign && !isCinemaSub && !options.slideMeta?.isCover,
  );

  const kickerReserve = kickerText || (options.slideMeta && options.slideMeta.total > 1) ? 54 : 0;
  const baseFooterReserve = attrText && authorActive ? 132 : attrText || authorActive ? 92 : 0;
  const footerReserve = qrState.active
    ? Math.max(baseFooterReserve, attrText && authorActive ? 142 : 122)
    : baseFooterReserve;
  const hasHeadingFirst = blocks[0]?.type === 'heading';
  const quoteReserve = hasHeadingFirst
    ? 0
    : probeFrame.quoteStyle === 'serif'
      ? 64
      : probeFrame.quoteStyle === 'bar' || probeFrame.quoteStyle === 'dot'
        ? 36
        : 0;

  const baseSize = computeAutoFontSize(rawBody, ratio.id, effectiveTheme.layout);
  let fontSize = Math.round(baseSize * typography.fontScale);
  const minAdaptiveSize = ratio.height ? 23 : fontSize;
  const boldWeight = font.boldWeight ?? Math.max(font.weight, 700);

  const fixedAvailH = ratio.height
    ? probeFrame.bottom - probeFrame.top - kickerReserve - footerReserve - quoteReserve
    : undefined;

  let laidOut = layoutMarkdownBlocks(
    pctx,
    blocks,
    fontSize,
    typography.lineHeight,
    typography.letterSpacing,
    probeFrame.width,
    fontStack,
    font.weight,
    boldWeight,
    { availHeight: fixedAvailH, enableDropCap, isCover: options.slideMeta?.isCover },
  );

  while (
    ratio.height &&
    fixedAvailH &&
    (laidOut.truncated || laidOut.totalHeight > fixedAvailH) &&
    fontSize > minAdaptiveSize
  ) {
    fontSize -= 2;
    laidOut = layoutMarkdownBlocks(
      pctx,
      blocks,
      fontSize,
      typography.lineHeight,
      typography.letterSpacing,
      probeFrame.width,
      fontStack,
      font.weight,
      boldWeight,
      { availHeight: fixedAvailH, enableDropCap, isCover: options.slideMeta?.isCover },
    );
  }

  const fixedChromeH =
    (ratio.height ?? ratio.minHeight) - (probeFrame.bottom - probeFrame.top);
  const H = ratio.height
    ? ratio.height
    : Math.max(
        ratio.minHeight,
        fixedChromeH + kickerReserve + quoteReserve + laidOut.totalHeight + footerReserve + 84,
      );

  const scale = typography.exportScale;
  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.textBaseline = 'alphabetic';

  const frame = drawPosterBackground(
    ctx,
    W,
    H,
    effectiveTheme,
    ratio,
    typography.showDecorMark,
    typography.paddingPreset,
    resolvedBg,
    stageOptions,
  );

  const isTiltShowcase = Boolean(
    typography.framePresentation === 'tilt' &&
      effectiveTheme.surface &&
      !isBackdropPhoto &&
      !isCinemaSub &&
      !stageOptions.transparentCard,
  );

  if (isTiltShowcase) {
    ctx.save();
    applyShowcaseTiltTransform(ctx, W, H);
  }

  if (typography.watermarkGlyph && leadChar && !isCinemaSub) {
    drawGhostWatermark(
      ctx,
      W,
      H,
      leadChar,
      fontStack,
      Boolean(effectiveTheme.dark || typography.cardSurface === 'obsidian'),
    );
  }

  const effectiveCenterAlign = isCinemaSub ? true : centerAlign;

  if (kickerText) {
    ctx.save();
    ctx.font = `500 22px ${FALLBACK_SANS_STACK}`;
    ctx.fillStyle = effectiveTheme.muted;
    const fitted = fitSingleLine(ctx, kickerText, frame.width - 140);
    const kw = ctx.measureText(fitted).width;
    const kx = effectiveTheme.layout.startsWith('aurora')
      ? frame.right - kw
      : effectiveCenterAlign
        ? (W - kw) / 2
        : frame.left;
    ctx.fillText(fitted, kx, frame.kickerY);
    ctx.restore();
  }

  if (options.slideMeta && options.slideMeta.total > 1) {
    ctx.save();
    ctx.font = `600 18px ${FALLBACK_SANS_STACK}`;
    ctx.fillStyle = effectiveTheme.muted;
    ctx.textAlign = 'right';
    const pageLabel = `${String(options.slideMeta.index + 1).padStart(2, '0')} / ${String(options.slideMeta.total).padStart(2, '0')}`;
    const pageY = frame.photoRect ? frame.top - 6 : frame.kickerY;
    ctx.fillText(pageLabel, frame.right, pageY);
    ctx.restore();
  }

  const contentTop = frame.top + kickerReserve;
  const contentBottom = frame.bottom - footerReserve;
  const usableHeight = Math.max(0, contentBottom - contentTop);
  const blockH = quoteReserve + laidOut.totalHeight;
  const blockStart = isCinemaSub
    ? contentTop + Math.max(0, usableHeight - blockH)
    : contentTop + Math.max(0, (usableHeight - blockH) * 0.45);
  const quoteStartY = blockStart + quoteReserve;

  if (!hasHeadingFirst) {
    if (frame.quoteStyle === 'serif') {
      ctx.save();
      ctx.fillStyle = effectiveTheme.accent;
      ctx.globalAlpha = 0.85;
      ctx.font = `700 ${ratio.id === '16:9' ? 92 : 112}px Georgia, serif`;
      const qMark = '“';
      const qw = ctx.measureText(qMark).width;
      ctx.fillText(qMark, effectiveCenterAlign ? (W - qw) / 2 : frame.left - 6, quoteStartY + 4);
      ctx.restore();
    } else if (frame.quoteStyle === 'bar') {
      ctx.fillStyle = effectiveTheme.accent;
      ctx.fillRect(effectiveCenterAlign ? W / 2 - 28 : frame.left, quoteStartY - 26, 56, 5);
    } else if (frame.quoteStyle === 'dot') {
      ctx.fillStyle = effectiveTheme.accent;
      ctx.beginPath();
      ctx.arc(effectiveCenterAlign ? W / 2 : frame.left + 5, quoteStartY - 22, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  let y = quoteStartY;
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
      dropCap,
      calloutHeaderH = 0,
      calloutPadX = 0,
      calloutPadY = 0,
    } = item;

    if (block.type === 'divider') {
      const midY = y + lineH / 2;
      const lineW = Math.min(220, frame.width * 0.36);
      const cx = effectiveCenterAlign ? W / 2 : frame.left + lineW / 2;
      drawEditorialDivider(ctx, cx, midY, lineW, effectiveTheme);
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'callout') {
      drawCalloutBox(
        ctx,
        frame.left,
        y,
        frame.width,
        height,
        block.kind,
        block.title,
        bSize,
        effectiveTheme,
      );
      y += calloutPadY + calloutHeaderH;
    }

    const isHeading = block.type === 'heading';
    const isQuote = block.type === 'quote';
    const activeStack = isBilingual ? FALLBACK_LATIN_STACK : fontStack;
    const italicPrefix = isBilingual ? 'italic ' : '';
    const regularSpec = `${italicPrefix}${isHeading ? boldWeight : font.weight} ${bSize}px ${activeStack}`;
    const boldSpec = `${italicPrefix}${boldWeight} ${bSize}px ${activeStack}`;
    const textColor = isQuote || isBilingual ? effectiveTheme.soft : effectiveTheme.ink;

    if (isQuote && !effectiveCenterAlign) {
      ctx.save();
      ctx.fillStyle = effectiveTheme.accent;
      drawRoundedRect(ctx, frame.left + 2, y + 6, 4.5, Math.max(20, height - 14), 2.5);
      ctx.fill();
      ctx.restore();
    }

    if (block.type === 'list' && !effectiveCenterAlign) {
      if (block.ordered) {
        drawOrderedBadge(ctx, block.marker, frame.left, y, bSize, lineH, effectiveTheme);
      } else {
        ctx.save();
        ctx.fillStyle = effectiveTheme.accent;
        ctx.beginPath();
        ctx.arc(frame.left + 9, y + lineH * 0.48, Math.max(3.5, bSize * 0.1), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    if (dropCap) {
      ctx.save();
      ctx.font = `${boldWeight} ${dropCap.size}px ${fontStack}`;
      ctx.fillStyle = effectiveTheme.accent;
      ctx.textBaseline = 'top';
      ctx.fillText(dropCap.char, frame.left, y + Math.round(lineH * 0.14));
      ctx.restore();
    }

    if (isCinemaSub) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
    }

    lines.forEach((ln, lineIdx) => {
      y += lineH;
      const baselineY = y - lineH * 0.28;
      const dropOffset = dropCap && lineIdx < 2 ? dropCap.width : 0;
      const lx = effectiveCenterAlign
        ? (W - ln.width) / 2
        : frame.left + calloutPadX + indentX + dropOffset;
      drawTokensLine(
        ctx,
        ln,
        lx,
        baselineY,
        bSize,
        typography.letterSpacing,
        effectiveTheme,
        typography.highlightStyle,
        regularSpec,
        boldSpec,
        textColor,
        effectiveCenterAlign,
      );
    });

    if (isCinemaSub) {
      ctx.restore();
    }

    if (dropCap && lines.length < 2) {
      y += (2 - lines.length) * lineH;
    }

    y += calloutPadY + gapAfter;
  }

  drawFooterBar(
    ctx,
    frame,
    W,
    effectiveTheme,
    fontStack,
    effectiveCenterAlign,
    attrText,
    options.author,
    options.avatarImage,
    plainCharCount,
    qrState,
  );

  if (
    typography.showDecorMark &&
    options.author?.sealText?.trim() &&
    (effectiveTheme.layout === 'bookpage' ||
      effectiveTheme.layout === 'letterpress' ||
      effectiveTheme.layout === 'forest')
  ) {
    drawSealStamp(
      ctx,
      frame.right - 36,
      qrState.active ? frame.bottom - footerReserve - 20 : frame.bottom - 52,
      34,
      effectiveTheme.accent,
      options.author.sealText,
      options.author.sealStyle,
      fontStack,
    );
  }

  if (typography.lightOverlay !== 'none' && !isCinemaSub) {
    ctx.save();
    if ((stageOptions.transparentCard || isTiltShowcase) && frame.cardRect) {
      drawRoundedRect(
        ctx,
        frame.cardRect.x,
        frame.cardRect.y,
        frame.cardRect.w,
        frame.cardRect.h,
        frame.cardRect.radius,
      );
      ctx.clip();
    }
    drawLightOverlay(
      ctx,
      W,
      H,
      typography.lightOverlay,
      Boolean(effectiveTheme.dark),
    );
    ctx.restore();
  }

  if (isTiltShowcase) {
    ctx.restore();
  }

  return {
    canvas,
    logicalWidth: W,
    logicalHeight: H,
    pixelWidth: canvas.width,
    pixelHeight: canvas.height,
    truncated: laidOut.truncated,
    effectiveFontSize: fontSize,
  };
}
