/**
 * [INPUT]: depends on types from ./types, color helpers from ./color, theme resolver from ./themes, font stacks from ./fonts, Markdown parser from ./markdown, layout from ./typography, backgrounds from ./backgrounds, decorMarks from ./decorMarks, rendererBlocks from ./rendererBlocks, decor helpers from ./rendererDecor, qrcode from ./qrcode, textures from ./textures, verticalLayout from ./verticalLayout
 * [OUTPUT]: exports renderPosterCanvas
 * [POS]: primary Canvas 2D poster rendering engine inside core/, rendering editorial Markdown (with inline code & callout blocks) + photos + drop caps + seals + adaptive QR footer + customizable decor marks + light overlays + 1x/2x zero-brand posters
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  FloatingTextBox,
  PosterFont,
  PosterInput,
  PosterRatio,
  PosterRenderOptions,
  PosterTheme,
  PosterTypography,
  RenderResult,
  ResolvedBackground,
} from './types';

export interface ResolvedTextBoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
  padX: number;
  padY: number;
  innerLeft: number;
  innerTop: number;
  innerWidth: number;
  innerHeight: number;
  innerCenterX: number;
}

/** Pure geometry resolver for Word/Canva-style floating text boxes */
export function resolveFloatingTextBoxRect(
  tb: FloatingTextBox,
  canvasW: number,
  canvasH: number,
): ResolvedTextBoxRect {
  const hasCard = Boolean(tb.bgStyle && tb.bgStyle !== 'none');
  const padX = hasCard ? 28 : 10;
  const padY = hasCard ? 24 : 8;
  const w = Math.max(180, Math.round(canvasW * Math.max(0.22, Math.min(0.94, tb.w))));
  const h = Math.max(96, Math.round(canvasH * Math.max(0.1, Math.min(0.92, tb.h))));
  const x = Math.round(Math.max(12, Math.min(canvasW - w - 12, tb.x * canvasW - w / 2)));
  const y = Math.round(Math.max(12, Math.min(canvasH - h - 12, tb.y * canvasH - h / 2)));
  const innerLeft = x + padX;
  const innerTop = y + padY;
  const innerWidth = Math.max(120, w - padX * 2);
  const innerHeight = Math.max(48, h - padY * 2);
  return {
    x,
    y,
    w,
    h,
    padX,
    padY,
    innerLeft,
    innerTop,
    innerWidth,
    innerHeight,
    innerCenterX: innerLeft + innerWidth / 2,
  };
}
import { resolveCardSurfaceTheme, resolveEffectiveTheme } from './color';
import { drawCanvasElements } from './canvasElements';
import { resolvePosterBackground } from './themes';
import {
  FALLBACK_LATIN_STACK,
  FALLBACK_MONO_STACK,
  FALLBACK_SANS_STACK,
  getFontStack,
} from './fonts';
import {
  parseMarkdownBlocks,
  parseStampBadgeSpec,
  stripMarkdownBlockMarkers,
} from './markdown';
import { computeAutoFontSize } from './typography';
import {
  drawPosterBackground,
  type StagePaintOptions,
} from './backgrounds';
import {
  drawOpeningDecorMark,
  drawSlideIndicator,
  drawStageTopDecor,
  resolveEffectiveDecorMark,
} from './decorMarks';
import { drawDiagramBlock } from './diagram';
import { getFilteredPhotoSource } from './ditherFilter';
import { roughRoundedRect } from './roughDraw';
import { layoutMarkdownBlocks } from './rendererBlocks';
import {
  drawCalloutBox,
  drawEditorialDivider,
  drawFooterBar,
  drawRoundedRect,
  drawTokensLine,
  fitSingleLine,
} from './rendererDecor';
import {
  drawCodeBlockBox,
  drawEditorialStampBadge,
  drawInlineImageBlock,
  drawInlineImageRow,
  drawOrderedBadge,
  drawTableBlock,
  drawTaskCheckbox,
  drawUnorderedBullet,
  measureStampBadge,
} from './rendererMedia';
import { drawGhostWatermark } from './stageExtras';
import { applyShowcaseTiltTransform } from './stageShowcase';
import { resolveQrRenderState } from './qrcode';
import { drawLightOverlay, drawSealStamp } from './textures';
import { renderVerticalPoster } from './verticalLayout';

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
  const fontStack = getFontStack(font, typography.latinFontId);
  const rawBody = input.text.trim();
  const hasBodyText = rawBody.length > 0;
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
    typography.inkOverride,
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

  const filteredPhotoImage =
    options.photoImage
      ? (getFilteredPhotoSource(
          options.photoImage,
          typography.photoFilter,
          effectiveTheme.ink,
          effectiveTheme.surface ?? effectiveTheme.bg,
          effectiveTheme.accent,
        ) as HTMLImageElement | HTMLCanvasElement)
      : null;

  const stageOptions: StagePaintOptions = {
    transparentCard: options.transparentCard ?? typography.transparentCard,
    photoImage: filteredPhotoImage,
    photoMode: options.photoMode,
    photoAspectRatio: typography.photoAspectRatio,
    photoFocalX: typography.photoFocalX,
    photoFocalY: typography.photoFocalY,
    emptyBody: !hasBodyText,
    sealText: options.author?.sealText,
    sealStyle: options.author?.sealStyle,
    fontStack,
    paperStack: typography.paperStack,
    bookmarkRibbon: typography.bookmarkRibbon,
    paperTexture: typography.paperTexture,
    cardRadius: typography.cardRadius,
    framePresentation: typography.framePresentation,
    decorMarkStyle: typography.decorMarkStyle,
    cardElevation: typography.cardElevation,
    customDate: options.author?.customDate,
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
      options.author?.customDate,
    );
    if (input.elements && input.elements.length > 0) {
      drawCanvasElements(ctx, input.elements, W, H, effectiveTheme, {
        fontStack,
        fonts: options.fonts,
        latinFontId: typography.latinFontId,
        skipElementId: options.skipElementId,
        inlineImages: options.inlineImages,
        photoFilter: typography.photoFilter,
      });
    }

    return {
      canvas,
      logicalWidth: W,
      logicalHeight: H,
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
      truncated: vMetrics.truncated,
      effectiveFontSize: vMetrics.effectiveFontSize,
      interactiveRects: {
        logicalWidth: W,
        logicalHeight: H,
        inlineImages: [],
        textRect: { x: frame.left, y: frame.top, w: frame.width, h: Math.max(120, frame.bottom - frame.top) },
        effectiveFontSize: vMetrics.effectiveFontSize,
        centerAlign: false,
        isDarkSurface: Boolean(effectiveTheme.dark),
        surfaceBg: effectiveTheme.surface ?? effectiveTheme.bg,
        inkColor: effectiveTheme.ink,
      },
    };
  }

  // Horizontal editorial Markdown layout path (empty body renders cleanly as pure visual canvas)
  const blocks = hasBodyText ? parseMarkdownBlocks(rawBody, typography.panguSpacing) : [];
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

  const isDnaCover = Boolean(options.slideMeta?.isCover && typography.seriesDnaLock);
  const centerAlign =
    isDnaCover ||
    typography.align === 'center' ||
    (typography.align === 'theme' && probeFrame.defaultCenter);
  const enableDropCap = Boolean(
    typography.dropCap && !centerAlign && !isCinemaSub && !options.slideMeta?.isCover,
  );

  const hasHeadingFirst = blocks[0]?.type === 'heading';
  const rawDecorPlan = resolveEffectiveDecorMark(
    typography.decorMarkStyle,
    typography.showDecorMark,
    probeFrame.quoteStyle,
    hasHeadingFirst,
  );
  const decorPlan = hasBodyText
    ? rawDecorPlan
    : {
        stageTopMark: rawDecorPlan.stageTopMark,
        openingMark: 'none' as const,
        reserveHeight: 0,
        needsTopChrome: rawDecorPlan.stageTopMark !== 'none',
      };
  const showSlideBadge = Boolean(
    options.slideMeta &&
      options.slideMeta.total > 1 &&
      typography.slideNumberStyle !== 'none',
  );
  const kickerReserve =
    kickerText || showSlideBadge || decorPlan.needsTopChrome ? 54 : 0;
  const baseFooterReserve = attrText && authorActive ? 132 : attrText || authorActive ? 92 : 0;
  const footerReserve = qrState.active
    ? Math.max(baseFooterReserve, attrText && authorActive ? 142 : 122)
    : baseFooterReserve;
  const quoteReserve = decorPlan.reserveHeight;

  const activeTextBox = hasBodyText ? typography.textBox : undefined;
  const probeH = ratio.height ?? ratio.minHeight;
  const probeTextBox = activeTextBox ? resolveFloatingTextBoxRect(activeTextBox, W, probeH) : null;
  const boxScale =
    activeTextBox?.scale && Number.isFinite(activeTextBox.scale)
      ? Math.max(0.45, Math.min(2.4, activeTextBox.scale))
      : 1;

  const baseSize = computeAutoFontSize(rawBody, ratio.id, effectiveTheme.layout);
  let fontSize = Math.round(baseSize * typography.fontScale * boxScale);
  const minAdaptiveSize = activeTextBox ? 14 : ratio.height ? 23 : fontSize;
  const boldWeight = font.boldWeight ?? Math.max(font.weight, 700);

  const layoutWidth = probeTextBox ? probeTextBox.innerWidth : probeFrame.width;
  const fixedAvailH = probeTextBox
    ? Math.max(48, probeTextBox.innerHeight - quoteReserve)
    : ratio.height
      ? probeFrame.bottom - probeFrame.top - kickerReserve - footerReserve - quoteReserve
      : undefined;

  let laidOut = layoutMarkdownBlocks(
    pctx,
    blocks,
    fontSize,
    typography.lineHeight,
    typography.letterSpacing,
    layoutWidth,
    fontStack,
    font.weight,
    boldWeight,
    {
      availHeight: fixedAvailH,
      enableDropCap,
      isCover: options.slideMeta?.isCover,
      inlineImages: options.inlineImages,
      orderedListStyle: typography.orderedListStyle,
      inlineImageAspectRatio: typography.inlineImageAspectRatio,
      imageRowMode: typography.imageRowMode,
    },
  );

  while (
    (ratio.height || probeTextBox) &&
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
      layoutWidth,
      fontStack,
      font.weight,
      boldWeight,
      {
        availHeight: fixedAvailH,
        enableDropCap,
        isCover: options.slideMeta?.isCover,
        inlineImages: options.inlineImages,
        orderedListStyle: typography.orderedListStyle,
        inlineImageAspectRatio: typography.inlineImageAspectRatio,
        imageRowMode: typography.imageRowMode,
      },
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

  // Pass 1: Elements placed "衬于文字下方" (behind text)
  if (input.elements && input.elements.length > 0) {
    drawCanvasElements(ctx, input.elements, W, H, effectiveTheme, {
      fontStack,
      activeFontId: font.id,
      activeFontWeight: font.weight,
      fonts: options.fonts,
      latinFontId: typography.latinFontId,
      skipElementId: options.skipElementId,
      layer: 'behind',
      inlineImages: options.inlineImages,
      photoFilter: typography.photoFilter,
      highlightStyle: typography.highlightStyle,
      orderedListStyle: typography.orderedListStyle,
      sketchStyle: typography.sketchStyle,
    });
  }

  const effectiveCenterAlign = isCinemaSub ? true : centerAlign;
  const suppressStageTopDots =
    effectiveTheme.layout === 'calendar' || effectiveTheme.layout === 'terminal';

  if (decorPlan.stageTopMark === 'mac-dots' && !suppressStageTopDots) {
    drawStageTopDecor(
      ctx,
      effectiveTheme,
      frame.left,
      frame.kickerY - 6,
      Boolean(effectiveTheme.dark),
    );
  }

  if (kickerText) {
    ctx.save();
    ctx.font = `500 22px ${FALLBACK_SANS_STACK}`;
    ctx.fillStyle = effectiveTheme.muted;
    const fitted = fitSingleLine(ctx, kickerText, frame.width - 140);
    const kw = ctx.measureText(fitted).width;
    const auroraHasDots =
      effectiveTheme.layout.startsWith('aurora') &&
      typography.decorMarkStyle === 'theme' &&
      typography.showDecorMark;
    const leftOccupied =
      auroraHasDots || (decorPlan.stageTopMark === 'mac-dots' && !suppressStageTopDots);
    const kx = leftOccupied
      ? showSlideBadge
        ? (W - kw) / 2
        : frame.right - kw
      : effectiveCenterAlign
        ? (W - kw) / 2
        : frame.left;
    ctx.fillText(fitted, kx, frame.kickerY);
    ctx.restore();
  }

  if (showSlideBadge) {
    const pageY = frame.photoRect ? frame.top - 6 : frame.kickerY;
    drawSlideIndicator(
      ctx,
      typography.slideNumberStyle,
      options.slideMeta,
      effectiveTheme,
      frame.right,
      pageY,
    );
  }

  const finalTextBox = activeTextBox ? resolveFloatingTextBoxRect(activeTextBox, W, H) : null;
  const textLeft = finalTextBox ? finalTextBox.innerLeft : frame.left;
  const textWidth = finalTextBox ? finalTextBox.innerWidth : frame.width;
  const textCenterX = finalTextBox ? finalTextBox.innerCenterX : W / 2;

  const textTheme: PosterTheme =
    activeTextBox?.bgStyle === 'card'
      ? {
          ...effectiveTheme,
          dark: false,
          surface: '#FFFDF8',
          ink: '#181426',
          soft: '#4B4563',
          muted: '#7A7390',
          rule: 'rgba(24, 20, 38, 0.14)',
        }
      : activeTextBox?.bgStyle === 'dark'
        ? {
            ...effectiveTheme,
            dark: true,
            surface: '#141120',
            ink: '#F8F7FC',
            soft: '#D4CFE6',
            muted: '#9F97BC',
            rule: 'rgba(255, 255, 255, 0.16)',
          }
        : effectiveTheme;

  const contentTop = finalTextBox ? finalTextBox.innerTop : frame.top + kickerReserve;
  const contentBottom = finalTextBox
    ? finalTextBox.innerTop + finalTextBox.innerHeight
    : frame.bottom - footerReserve;
  const usableHeight = Math.max(0, contentBottom - contentTop);
  const blockH = quoteReserve + laidOut.totalHeight;
  const verticalFactor = finalTextBox
    ? 0.5
    : isCinemaSub || typography.verticalAlign === 'bottom'
      ? 1
      : typography.verticalAlign === 'top'
        ? 0
        : 0.45;
  const verticalOffset =
    !finalTextBox && typography.verticalAlign === 'top' && !isCinemaSub
      ? 8
      : Math.max(
          0,
          (usableHeight - blockH) * verticalFactor -
            (!finalTextBox && typography.verticalAlign === 'bottom' && !isCinemaSub ? 8 : 0),
        );
  const blockStart = contentTop + verticalOffset;
  const quoteStartY = blockStart + quoteReserve;

  // Optional Word/Canva-style floating text box card backdrop + rounded clip
  if (finalTextBox && activeTextBox?.bgStyle && activeTextBox.bgStyle !== 'none') {
    ctx.save();
    const bgMode = activeTextBox.bgStyle;
    const isDarkTheme = Boolean(effectiveTheme.dark || typography.cardSurface === 'obsidian');
    ctx.shadowColor = bgMode === 'dark' ? 'rgba(0, 0, 0, 0.32)' : 'rgba(24, 20, 38, 0.14)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle =
      bgMode === 'card'
        ? 'rgba(255, 253, 248, 0.94)'
        : bgMode === 'dark'
          ? 'rgba(20, 17, 32, 0.88)'
          : isDarkTheme
            ? 'rgba(20, 17, 32, 0.54)'
            : 'rgba(255, 255, 255, 0.72)';
    drawRoundedRect(ctx, finalTextBox.x, finalTextBox.y, finalTextBox.w, finalTextBox.h, 22);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle =
      bgMode === 'dark' || (bgMode === 'glass' && isDarkTheme)
        ? 'rgba(255, 255, 255, 0.18)'
        : 'rgba(24, 20, 38, 0.09)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  if (finalTextBox) {
    ctx.save();
    drawRoundedRect(ctx, finalTextBox.x, finalTextBox.y, finalTextBox.w, finalTextBox.h, 22);
    ctx.clip();
  }

  drawOpeningDecorMark(
    ctx,
    decorPlan.openingMark,
    textTheme,
    textLeft,
    textCenterX,
    effectiveCenterAlign,
    quoteStartY,
    ratio.id === '16:9' || W > H * 1.15,
  );

  // Precompute centered block-rail origin for each contiguous list group when centerAlign is active
  const centeredListOriginX = new Map<number, number>();
  if (effectiveCenterAlign) {
    const groupMaxRowW = new Map<number, number>();
    for (const item of laidOut.positioned) {
      if (item.block.type !== 'list' || item.listGroupId === undefined) continue;
      const maxLineW = item.lines.reduce((m, ln) => Math.max(m, ln.width), 0);
      const rowW = item.indentX + maxLineW;
      const prev = groupMaxRowW.get(item.listGroupId) ?? 0;
      if (rowW > prev) groupMaxRowW.set(item.listGroupId, rowW);
    }
    for (const [gid, maxRowW] of groupMaxRowW.entries()) {
      const clampedW = Math.min(textWidth, maxRowW);
      centeredListOriginX.set(gid, textLeft + Math.max(0, Math.round((textWidth - clampedW) / 2)));
    }
  }

  const cornerBadgeBlock = blocks.find(
    (b): b is Extract<(typeof blocks)[number], { type: 'corner-badge' }> =>
      b.type === 'corner-badge',
  );
  const activeCornerBadge =
    cornerBadgeBlock?.badge ??
    (typography.stampBadge ? parseStampBadgeSpec(typography.stampBadge) : null);

  if (typography.sketchStyle && !isCinemaSub) {
    roughRoundedRect(
      ctx,
      Math.max(18, frame.left - 26),
      Math.max(18, frame.top - 22),
      Math.min(W - 36, frame.width + 52),
      Math.min(H - 36, frame.bottom - frame.top + 44),
      18,
      {
        color: effectiveTheme.rule,
        lineWidth: 1.6,
        roughness: 1.35,
        seed: 77,
      },
    );
  }

  const layoutBlocks: { y: number; height: number; type: string }[] = [];
  const interactiveInlineImages: Array<{
    src: string;
    index: number;
    x: number;
    y: number;
    w: number;
    h: number;
    rowGroup?: number;
    rowLength?: number;
    rowIndex?: number;
    rowRect?: { x: number; y: number; w: number; h: number };
  }> = [];
  let inlineImageIndex = 0;
  let inlineRowGroupIndex = 0;
  let y = quoteStartY;
  for (const item of laidOut.positioned) {
    const blockStartY = y;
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
      imageDrawW,
      imageDrawH,
      imageCaption,
      imageCaptions,
      imageCellWidths,
      imageRowGap = 14,
      imageCaptionSize = 16,
    } = item;

    if (block.type === 'divider') {
      const midY = y + lineH / 2;
      const lineW = Math.min(220, textWidth * 0.36);
      const cx = effectiveCenterAlign ? textCenterX : textLeft + lineW / 2;
      drawEditorialDivider(ctx, cx, midY, lineW, textTheme, typography.sketchStyle);
      layoutBlocks.push({ y: blockStartY, height, type: block.type });
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'diagram') {
      drawDiagramBlock(
        ctx,
        block.diagram,
        textLeft,
        y,
        textWidth,
        bSize,
        textTheme,
        typography.sketchStyle,
      );
      layoutBlocks.push({ y: blockStartY, height, type: block.type });
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'table' && tableHeaders && tableRows && tableColWidths) {
      drawTableBlock(
        ctx,
        textLeft,
        y,
        textWidth,
        height,
        tableHeaders,
        tableRows,
        block.alignments,
        tableColWidths,
        tableRowH,
        bSize,
        textTheme,
        fontStack,
        font.weight,
        boldWeight,
        typography.sketchStyle,
      );
      layoutBlocks.push({ y: blockStartY, height, type: block.type });
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'codeblock' && codeLines) {
      drawCodeBlockBox(
        ctx,
        textLeft,
        y,
        textWidth,
        height,
        block.lang,
        codeLines,
        bSize,
        lineH,
        codePadX,
        codePadY,
        codeHeaderH,
        textTheme,
        codeGutterW,
      );
      layoutBlocks.push({ y: blockStartY, height, type: block.type });
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'image' && imageDrawW && imageDrawH) {
      const imgX = textLeft + Math.round((textWidth - imageDrawW) / 2);
      const hasCustomInlineAspect =
        typeof typography.inlineImageAspectRatio === 'number' &&
        Number.isFinite(typography.inlineImageAspectRatio);
      drawInlineImageBlock(
        ctx,
        options.inlineImages?.[block.src],
        imgX,
        y,
        imageDrawW,
        imageDrawH,
        imageCaption ?? '',
        imageCaptionSize,
        textTheme,
        fontStack,
        block.layout,
        typography.photoFilter,
        hasCustomInlineAspect,
      );
      interactiveInlineImages.push({
        src: block.src,
        index: inlineImageIndex++,
        x: imgX,
        y,
        w: imageDrawW,
        h: imageDrawH,
      });
      layoutBlocks.push({ y: blockStartY, height, type: block.type });
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'image-row' && imageDrawW && imageDrawH) {
      const cellWidths =
        imageCellWidths && imageCellWidths.length === block.items.length
          ? imageCellWidths
          : block.items.map(() =>
              Math.floor((imageDrawW - imageRowGap * (block.items.length - 1)) / block.items.length),
            );
      drawInlineImageRow(
        ctx,
        block.items.map((it) => options.inlineImages?.[it.src]),
        textLeft,
        y,
        cellWidths,
        imageDrawH,
        imageRowGap,
        imageCaptions ?? block.items.map(() => ''),
        imageCaptionSize,
        textTheme,
        fontStack,
        typography.photoFilter,
      );
      const rowGroup = inlineRowGroupIndex++;
      const rowRect = { x: textLeft, y, w: imageDrawW, h: imageDrawH };
      let cellX = textLeft;
      block.items.forEach((it, cellIdx) => {
        const cw = cellWidths[cellIdx] ?? 120;
        interactiveInlineImages.push({
          src: it.src,
          index: inlineImageIndex++,
          x: cellX,
          y,
          w: cw,
          h: imageDrawH,
          rowGroup,
          rowLength: block.items.length,
          rowIndex: cellIdx,
          rowRect,
        });
        cellX += cw + imageRowGap;
      });
      layoutBlocks.push({ y: blockStartY, height, type: block.type });
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'callout') {
      drawCalloutBox(
        ctx,
        textLeft,
        y,
        textWidth,
        height,
        block.kind,
        block.title,
        bSize,
        textTheme,
        typography.sketchStyle,
      );
      y += calloutPadY + calloutHeaderH;
    }

    const isHeading = block.type === 'heading';
    const isQuote = block.type === 'quote';
    const isCompletedTask = block.type === 'list' && block.checked === true;
    const activeStack = isBilingual ? FALLBACK_LATIN_STACK : fontStack;
    const italicPrefix = isBilingual ? 'italic ' : '';
    const regularSpec = `${italicPrefix}${isHeading ? boldWeight : font.weight} ${bSize}px ${activeStack}`;
    const boldSpec = `${italicPrefix}${boldWeight} ${bSize}px ${activeStack}`;
    const textColor = isCompletedTask
      ? textTheme.muted
      : isQuote || isBilingual
        ? textTheme.soft
        : textTheme.ink;

    if (isQuote && !effectiveCenterAlign) {
      ctx.save();
      ctx.fillStyle = textTheme.accent;
      drawRoundedRect(ctx, textLeft + 2, y + 6, 4.5, Math.max(20, height - 14), 2.5);
      ctx.fill();
      ctx.restore();
    }

    const listOriginX =
      block.type === 'list' && effectiveCenterAlign && listGroupId !== undefined
        ? (centeredListOriginX.get(listGroupId) ?? textLeft)
        : textLeft;

    if (block.type === 'list') {
      const markerX = listOriginX + markerOffsetX;
      if (block.checked !== undefined) {
        drawTaskCheckbox(ctx, block.checked, markerX, y, bSize, lineH, textTheme, markerSlotW);
      } else if (block.ordered) {
        drawOrderedBadge(
          ctx,
          block.marker,
          markerX,
          y,
          bSize,
          lineH,
          textTheme,
          block.depth,
          markerSlotW,
          typography.orderedListStyle,
          fontStack,
        );
      } else {
        drawUnorderedBullet(
          ctx,
          markerX,
          y,
          bSize,
          lineH,
          textTheme,
          block.depth,
          markerSlotW,
        );
      }
    }

    if (dropCap) {
      ctx.save();
      ctx.font = `${boldWeight} ${dropCap.size}px ${fontStack}`;
      ctx.fillStyle = textTheme.accent;
      ctx.textBaseline = 'top';
      ctx.fillText(dropCap.char, textLeft, y + Math.round(lineH * 0.14));
      ctx.restore();
    }

    if (isCinemaSub) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
    }

    const lineCenterAlign = effectiveCenterAlign && block.type !== 'list';

    lines.forEach((ln, lineIdx) => {
      y += lineH;
      const baselineY = y - lineH * 0.28;
      const dropOffset = dropCap && lineIdx < 2 ? dropCap.width : 0;
      const lx = lineCenterAlign
        ? textCenterX - ln.width / 2
        : (block.type === 'list' ? listOriginX : textLeft) +
          calloutPadX +
          indentX +
          dropOffset;
      drawTokensLine(
        ctx,
        ln,
        lx,
        baselineY,
        bSize,
        typography.letterSpacing,
        textTheme,
        typography.highlightStyle,
        regularSpec,
        boldSpec,
        textColor,
        lineCenterAlign,
        isCompletedTask,
        typography.sketchStyle,
      );
    });

    if (isCinemaSub) {
      ctx.restore();
    }

    if (dropCap && lines.length < 2) {
      y += (2 - lines.length) * lineH;
    }

    layoutBlocks.push({ y: blockStartY, height, type: block.type });
    y += calloutPadY + gapAfter;
  }

  if (finalTextBox) {
    ctx.restore();
  }

  if (activeCornerBadge && !isCinemaSub) {
    const metrics = measureStampBadge(ctx, activeCornerBadge, Math.max(36, fontSize));
    const badgeX = frame.right - metrics.width - (showSlideBadge ? 84 : 4);
    const badgeY = frame.kickerY - 4;
    drawEditorialStampBadge(
      ctx,
      activeCornerBadge,
      badgeX,
      badgeY,
      Math.max(36, fontSize),
      effectiveTheme,
      true,
    );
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

  // Pass 2: Elements placed "浮于文字上方" (front, default)
  if (input.elements && input.elements.length > 0) {
    drawCanvasElements(ctx, input.elements, W, H, effectiveTheme, {
      fontStack,
      activeFontId: font.id,
      activeFontWeight: font.weight,
      fonts: options.fonts,
      latinFontId: typography.latinFontId,
      skipElementId: options.skipElementId,
      layer: 'front',
      inlineImages: options.inlineImages,
      photoFilter: typography.photoFilter,
      highlightStyle: typography.highlightStyle,
      orderedListStyle: typography.orderedListStyle,
      sketchStyle: typography.sketchStyle,
    });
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
      options.author?.customDate,
    );
    ctx.restore();
  }

  if (isTiltShowcase) {
    ctx.restore();
  }

  const textRectTop = Math.max(0, Math.min(contentTop, blockStart));
  const textRectH = Math.max(120, contentBottom - textRectTop);

  return {
    canvas,
    logicalWidth: W,
    logicalHeight: H,
    pixelWidth: canvas.width,
    pixelHeight: canvas.height,
    truncated: laidOut.truncated,
    effectiveFontSize: fontSize,
    layoutBlocks,
    interactiveRects: {
      logicalWidth: W,
      logicalHeight: H,
      photoRect: frame.photoRect
        ? {
            x: frame.photoRect.x,
            y: frame.photoRect.y,
            w: frame.photoRect.w,
            h: frame.photoRect.h,
          }
        : undefined,
      inlineImages: interactiveInlineImages,
      textRect: finalTextBox
        ? {
            x: finalTextBox.x,
            y: finalTextBox.y,
            w: finalTextBox.w,
            h: finalTextBox.h,
          }
        : {
            x: frame.left,
            y: textRectTop,
            w: frame.width,
            h: textRectH,
          },
      effectiveFontSize: fontSize,
      centerAlign: effectiveCenterAlign,
      isDarkSurface: Boolean(
        textTheme.dark || (activeTextBox?.bgStyle !== 'card' && typography.cardSurface === 'obsidian'),
      ),
      surfaceBg:
        textTheme.surface ??
        (resolvedBg?.kind === 'solid'
          ? resolvedBg.color
          : resolvedBg?.kind === 'gradient'
            ? resolvedBg.from
            : textTheme.bg),
      inkColor: textTheme.ink,
    },
  };
}
