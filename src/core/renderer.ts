/**
 * [INPUT]: depends on types from ./types, color helpers from ./color, theme resolver from ./themes, font stacks from ./fonts, Markdown parser from ./markdown, layout from ./typography, backgrounds from ./backgrounds, decorMarks from ./decorMarks, rendererBlocks from ./rendererBlocks, decor helpers from ./rendererDecor, qrcode from ./qrcode, textures from ./textures, verticalLayout from ./verticalLayout
 * [OUTPUT]: exports renderPosterCanvas
 * [POS]: primary Canvas 2D poster rendering engine inside core/, rendering editorial Markdown (with inline code & callout blocks) + photos + drop caps + seals + adaptive QR footer + customizable decor marks + light overlays + 1x/2x zero-brand posters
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

  const isDnaCover = Boolean(options.slideMeta?.isCover && typography.seriesDnaLock);
  const centerAlign =
    isDnaCover ||
    typography.align === 'center' ||
    (typography.align === 'theme' && probeFrame.defaultCenter);
  const enableDropCap = Boolean(
    typography.dropCap && !centerAlign && !isCinemaSub && !options.slideMeta?.isCover,
  );

  const hasHeadingFirst = blocks[0]?.type === 'heading';
  const decorPlan = resolveEffectiveDecorMark(
    typography.decorMarkStyle,
    typography.showDecorMark,
    probeFrame.quoteStyle,
    hasHeadingFirst,
  );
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
    {
      availHeight: fixedAvailH,
      enableDropCap,
      isCover: options.slideMeta?.isCover,
      inlineImages: options.inlineImages,
      orderedListStyle: typography.orderedListStyle,
    },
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
      {
        availHeight: fixedAvailH,
        enableDropCap,
        isCover: options.slideMeta?.isCover,
        inlineImages: options.inlineImages,
        orderedListStyle: typography.orderedListStyle,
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

  const contentTop = frame.top + kickerReserve;
  const contentBottom = frame.bottom - footerReserve;
  const usableHeight = Math.max(0, contentBottom - contentTop);
  const blockH = quoteReserve + laidOut.totalHeight;
  const verticalFactor =
    isCinemaSub || typography.verticalAlign === 'bottom'
      ? 1
      : typography.verticalAlign === 'top'
        ? 0
        : 0.45;
  const verticalOffset =
    typography.verticalAlign === 'top' && !isCinemaSub
      ? 8
      : Math.max(
          0,
          (usableHeight - blockH) * verticalFactor -
            (typography.verticalAlign === 'bottom' && !isCinemaSub ? 8 : 0),
        );
  const blockStart = contentTop + verticalOffset;
  const quoteStartY = blockStart + quoteReserve;

  drawOpeningDecorMark(
    ctx,
    decorPlan.openingMark,
    effectiveTheme,
    frame.left,
    W / 2,
    effectiveCenterAlign,
    quoteStartY,
    ratio.id === '16:9',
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
      const clampedW = Math.min(frame.width, maxRowW);
      centeredListOriginX.set(gid, frame.left + Math.max(0, Math.round((frame.width - clampedW) / 2)));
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
      imageRowGap = 14,
      imageCaptionSize = 16,
    } = item;

    if (block.type === 'divider') {
      const midY = y + lineH / 2;
      const lineW = Math.min(220, frame.width * 0.36);
      const cx = effectiveCenterAlign ? W / 2 : frame.left + lineW / 2;
      drawEditorialDivider(ctx, cx, midY, lineW, effectiveTheme, typography.sketchStyle);
      layoutBlocks.push({ y: blockStartY, height, type: block.type });
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'diagram') {
      drawDiagramBlock(
        ctx,
        block.diagram,
        frame.left,
        y,
        frame.width,
        bSize,
        effectiveTheme,
        typography.sketchStyle,
      );
      layoutBlocks.push({ y: blockStartY, height, type: block.type });
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'table' && tableHeaders && tableRows && tableColWidths) {
      drawTableBlock(
        ctx,
        frame.left,
        y,
        frame.width,
        height,
        tableHeaders,
        tableRows,
        block.alignments,
        tableColWidths,
        tableRowH,
        bSize,
        effectiveTheme,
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
        frame.left,
        y,
        frame.width,
        height,
        block.lang,
        codeLines,
        bSize,
        lineH,
        codePadX,
        codePadY,
        codeHeaderH,
        effectiveTheme,
        codeGutterW,
      );
      layoutBlocks.push({ y: blockStartY, height, type: block.type });
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'image' && imageDrawW && imageDrawH) {
      const imgX = frame.left + Math.round((frame.width - imageDrawW) / 2);
      drawInlineImageBlock(
        ctx,
        options.inlineImages?.[block.src],
        imgX,
        y,
        imageDrawW,
        imageDrawH,
        imageCaption ?? '',
        imageCaptionSize,
        effectiveTheme,
        fontStack,
        block.layout,
        typography.photoFilter,
      );
      layoutBlocks.push({ y: blockStartY, height, type: block.type });
      y += height + gapAfter;
      continue;
    }

    if (block.type === 'image-row' && imageDrawW && imageDrawH) {
      drawInlineImageRow(
        ctx,
        options.inlineImages?.[block.items[0].src],
        options.inlineImages?.[block.items[1].src],
        frame.left,
        y,
        imageDrawW,
        imageDrawH,
        imageRowGap,
        imageCaptions ?? ['', ''],
        imageCaptionSize,
        effectiveTheme,
        fontStack,
        typography.photoFilter,
      );
      layoutBlocks.push({ y: blockStartY, height, type: block.type });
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
      ? effectiveTheme.muted
      : isQuote || isBilingual
        ? effectiveTheme.soft
        : effectiveTheme.ink;

    if (isQuote && !effectiveCenterAlign) {
      ctx.save();
      ctx.fillStyle = effectiveTheme.accent;
      drawRoundedRect(ctx, frame.left + 2, y + 6, 4.5, Math.max(20, height - 14), 2.5);
      ctx.fill();
      ctx.restore();
    }

    const listOriginX =
      block.type === 'list' && effectiveCenterAlign && listGroupId !== undefined
        ? (centeredListOriginX.get(listGroupId) ?? frame.left)
        : frame.left;

    if (block.type === 'list') {
      const markerX = listOriginX + markerOffsetX;
      if (block.checked !== undefined) {
        drawTaskCheckbox(ctx, block.checked, markerX, y, bSize, lineH, effectiveTheme, markerSlotW);
      } else if (block.ordered) {
        drawOrderedBadge(
          ctx,
          block.marker,
          markerX,
          y,
          bSize,
          lineH,
          effectiveTheme,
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
          effectiveTheme,
          block.depth,
          markerSlotW,
        );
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

    const lineCenterAlign = effectiveCenterAlign && block.type !== 'list';

    lines.forEach((ln, lineIdx) => {
      y += lineH;
      const baselineY = y - lineH * 0.28;
      const dropOffset = dropCap && lineIdx < 2 ? dropCap.width : 0;
      const lx = lineCenterAlign
        ? (W - ln.width) / 2
        : (block.type === 'list' ? listOriginX : frame.left) +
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
        effectiveTheme,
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

  return {
    canvas,
    logicalWidth: W,
    logicalHeight: H,
    pixelWidth: canvas.width,
    pixelHeight: canvas.height,
    truncated: laidOut.truncated,
    effectiveFontSize: fontSize,
    layoutBlocks,
  };
}
