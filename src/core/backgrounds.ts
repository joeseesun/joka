/**
 * [INPUT]: depends on PaddingPreset, PosterRatio, PosterTheme, ResolvedBackground from ./types, color helpers from ./color, stagePrimitives, textures from ./textures, stageExtras from ./stageExtras, stageShowcase from ./stageShowcase, stageEditorial from ./stageEditorial
 * [OUTPUT]: re-exports ContentFrame & StagePaintOptions from ./stagePrimitives and exports drawPosterBackground stage painter for all 32 styles + solid/gradient/mesh/photo/transparent/showcase overrides
 * [POS]: visual stage painter inside core/, rendering tactile zero-brand backgrounds with elevation options and padding presets
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  PaddingPreset,
  PosterRatio,
  PosterTheme,
  ResolvedBackground,
} from './types';
import { isBackgroundDark } from './color';
import {
  applyPaddingScale,
  drawElevatedCard,
  roundedRect,
  type ContentFrame,
  type StagePaintOptions,
} from './stagePrimitives';
import {
  createDotGridPattern,
  drawBookSpineShadow,
  drawCornerBrackets,
  drawCornerCrosses,
  drawGlassSpecularBorder,
  drawInkWashCorner,
  drawPaperTexture,
  drawRadialVignette,
  drawSealStamp,
} from './textures';
import {
  drawCalendarStage,
  drawPhotoBanner,
  drawPlacardStage,
  drawSilkBookmarkRibbon,
  drawStackedPaperUnderlay,
  drawTicketStage,
} from './stageExtras';
import {
  applyShowcaseTiltTransform,
  drawChatStage,
  drawCinemaSubtitleStage,
  drawPassePartoutMat,
  drawTerminalStage,
  drawVinylStage,
  paintStageBackdrop,
  resolveCardRadius,
} from './stageShowcase';
import {
  drawAcidZineStage,
  drawMagazineCoverStage,
  drawMuseumGoldStage,
  drawReceiptMemoStage,
  drawSpotlightCardStage,
  drawSwissPosterStage,
} from './stageEditorial';

export type { ContentFrame, StagePaintOptions } from './stagePrimitives';

/**
 * Paints the complete background, frame, texture, and subtle ornament for the chosen theme.
 * Strictly renders zero brand names, zero URLs, and zero hardcoded labels.
 */
export function drawPosterBackground(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  theme: PosterTheme,
  ratio: PosterRatio,
  showDecorMark: boolean,
  paddingPreset: PaddingPreset = 'normal',
  backgroundOverride?: ResolvedBackground | null,
  stageOptions?: StagePaintOptions,
): ContentFrame {
  const isWide = ratio.id === '16:9' || W > H * 1.15;
  const layout = theme.layout;
  const photoImage = stageOptions?.photoImage ?? null;
  const photoMode = stageOptions?.photoMode ?? 'none';

  if (photoImage && photoMode === 'cinema-sub' && !theme.isVertical) {
    const cinemaFrame = drawCinemaSubtitleStage(
      ctx,
      W,
      H,
      photoImage,
      isWide,
      stageOptions?.photoFocalX,
      stageOptions?.photoFocalY,
    );
    return applyPaddingScale(cinemaFrame, W, H, paddingPreset);
  }

  const isBackdropPhoto = Boolean(photoImage && photoMode === 'backdrop');
  const isTransparentStage = Boolean(
    stageOptions?.transparentCard && theme.surface && !isBackdropPhoto,
  );
  const paperTexture = stageOptions?.paperTexture ?? 'auto';
  const radiusPreset = stageOptions?.cardRadius ?? 'theme';
  const framePresentation = stageOptions?.framePresentation ?? 'flat';
  const cardElevation = stageOptions?.cardElevation ?? 'soft';
  const stageShowDecor =
    (stageOptions?.decorMarkStyle ?? 'theme') === 'theme' ? showDecorMark : false;
  const isTiltShowcase = Boolean(
    framePresentation === 'tilt' &&
      theme.surface &&
      !isBackdropPhoto &&
      !isTransparentStage,
  );
  const backdropIsDark = isBackdropPhoto
    ? true
    : backgroundOverride
      ? isBackgroundDark(backgroundOverride)
      : Boolean(theme.dark);

  // 1. Base Backdrop & Atmosphere
  paintStageBackdrop(ctx, W, H, theme, backgroundOverride, {
    isTransparentStage,
    isBackdropPhoto,
    photoImage,
    backdropIsDark,
    paperTexture,
    focalX: stageOptions?.photoFocalX,
    focalY: stageOptions?.photoFocalY,
  });

  if (isTiltShowcase) {
    ctx.save();
    applyShowcaseTiltTransform(ctx, W, H);
  }

  let frame: ContentFrame;

  // 2. Layout-Specific Stage Architecture
  if (layout === 'pure-canvas') {
    const padX = isWide ? 72 : 64;
    const padY = isWide ? 56 : 68;
    frame = {
      left: padX,
      right: W - padX,
      top: padY,
      bottom: H - padY,
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: 'none',
      kickerY: padY - 12,
      footerRuleYOffset: 22,
    };
  } else if (layout === 'gallery') {
    const inset = isWide ? 46 : 56;
    const radius = resolveCardRadius(18, radiusPreset);
    if (stageOptions?.paperStack) {
      drawStackedPaperUnderlay(ctx, inset, inset, W - inset * 2, H - inset * 2, radius, backdropIsDark);
    }
    drawElevatedCard(
      ctx,
      inset,
      inset,
      W - inset * 2,
      H - inset * 2,
      radius,
      theme.surface ?? '#FFFFFF',
      backdropIsDark,
      cardElevation,
    );
    ctx.strokeStyle = backgroundOverride
      ? backdropIsDark
        ? 'rgba(255,255,255,0.22)'
        : 'rgba(255,255,255,0.75)'
      : theme.rule;
    ctx.lineWidth = 1.5;
    roundedRect(ctx, inset, inset, W - inset * 2, H - inset * 2, radius);
    ctx.stroke();

    const padX = inset + (isWide ? 96 : 82);
    frame = {
      left: padX,
      right: W - padX,
      top: inset + (isWide ? 72 : 96),
      bottom: H - inset - (isWide ? 68 : 88),
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: stageShowDecor ? 'serif' : 'none',
      kickerY: inset + 56,
      footerRuleYOffset: 30,
      cardRect: { x: inset, y: inset, w: W - inset * 2, h: H - inset * 2, radius },
    };
  } else if (layout === 'swiss') {
    const m = isWide ? 56 : 68;
    drawCornerCrosses(ctx, m, m, W - m * 2, H - m * 2, theme.muted, 10);
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(m + 24, m + 56);
    ctx.lineTo(W - m - 24, m + 56);
    ctx.moveTo(m + 24, H - m - 56);
    ctx.lineTo(W - m - 24, H - m - 56);
    ctx.stroke();

    if (stageShowDecor) {
      ctx.fillStyle = theme.accent;
      ctx.fillRect(m + 24, m + 28, 34, 8);
    }

    const padX = m + (isWide ? 64 : 44);
    frame = {
      left: padX,
      right: W - padX,
      top: m + 88,
      bottom: H - m - 84,
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: stageShowDecor ? 'bar' : 'none',
      kickerY: m + 42,
      footerRuleYOffset: 26,
    };
  } else if (layout === 'obsidian') {
    if (theme.dark) {
      drawRadialVignette(ctx, W, H, 'rgba(226, 168, 86, 0.065)');
    }
    const m = isWide ? 54 : 68;
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(m, m, W - m * 2, H - m * 2);

    const padX = isWide ? 132 : 112;
    frame = {
      left: padX,
      right: W - padX,
      top: isWide ? 102 : 132,
      bottom: H - (isWide ? 96 : 120),
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: stageShowDecor ? 'bar' : 'none',
      kickerY: m + 48,
      footerRuleYOffset: 28,
    };
  } else if (layout === 'monolith') {
    const padX = isWide ? 120 : 96;
    if (stageShowDecor) {
      ctx.fillStyle = theme.accent;
      ctx.fillRect(padX, isWide ? 68 : 92, 56, 8);
    }
    frame = {
      left: padX,
      right: W - padX,
      top: isWide ? 116 : 148,
      bottom: H - (isWide ? 88 : 110),
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: 'none',
      kickerY: isWide ? 82 : 106,
      footerRuleYOffset: 28,
    };
  } else if (layout === 'bookpage') {
    drawBookSpineShadow(ctx, W, H);
    const padX = isWide ? 136 : 116;
    frame = {
      left: padX,
      right: W - padX,
      top: isWide ? 96 : 126,
      bottom: H - (isWide ? 86 : 108),
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: stageShowDecor ? 'serif' : 'none',
      kickerY: isWide ? 74 : 96,
      footerRuleYOffset: 28,
    };
  } else if (layout === 'washi' || layout === 'tategaki') {
    if (theme.dark) {
      drawRadialVignette(ctx, W, H, 'rgba(226, 184, 107, 0.055)');
    } else {
      drawInkWashCorner(ctx, W, H);
    }
    const m = isWide ? 44 : 52;
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(m, m, W - m * 2, H - m * 2);
    ctx.strokeRect(m + 8, m + 8, W - (m + 8) * 2, H - (m + 8) * 2);

    if (stageShowDecor && layout === 'washi') {
      drawSealStamp(
        ctx,
        W - m - 56,
        H - m - 56,
        34,
        theme.accent,
        stageOptions?.sealText ?? '',
        stageOptions?.sealStyle ?? 'zhuwen',
        stageOptions?.fontStack ?? 'serif',
      );
    }

    const padX = m + (isWide ? 84 : 68);
    frame = {
      left: padX,
      right: W - padX,
      top: m + (isWide ? 64 : 84),
      bottom: H - m - (isWide ? 64 : 84),
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: stageShowDecor && layout === 'washi' ? 'serif' : 'none',
      kickerY: m + 46,
      footerRuleYOffset: 28,
    };
  } else if (layout === 'letterpress') {
    const m = isWide ? 48 : 60;
    ctx.strokeStyle = theme.dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(m + 1, m + 1, W - m * 2, H - m * 2);
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(m, m, W - m * 2, H - m * 2);

    const padX = m + (isWide ? 80 : 62);
    frame = {
      left: padX,
      right: W - padX,
      top: m + (isWide ? 64 : 84),
      bottom: H - m - (isWide ? 64 : 84),
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: stageShowDecor ? 'serif' : 'none',
      kickerY: m + 48,
      footerRuleYOffset: 28,
    };
  } else if (layout === 'notebook') {
    const dots = createDotGridPattern(
      ctx,
      theme.dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(47, 93, 138, 0.14)',
      30,
    );
    if (dots) {
      ctx.save();
      ctx.fillStyle = dots;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    const padX = isWide ? 128 : 108;
    ctx.strokeStyle = theme.dark
      ? 'rgba(248, 113, 113, 0.30)'
      : 'rgba(209, 91, 86, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX - 30, 0);
    ctx.lineTo(padX - 30, H);
    ctx.stroke();

    frame = {
      left: padX,
      right: W - padX,
      top: isWide ? 88 : 114,
      bottom: H - (isWide ? 80 : 102),
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: stageShowDecor ? 'bar' : 'none',
      kickerY: isWide ? 68 : 88,
      footerRuleYOffset: 28,
    };
  } else if (layout === 'broadsheet') {
    const m = isWide ? 54 : 68;
    ctx.fillStyle = theme.ink;
    ctx.fillRect(m, m, W - m * 2, 4);
    ctx.fillRect(m, m + 9, W - m * 2, 1.5);
    ctx.fillRect(m, H - m - 10, W - m * 2, 1.5);
    ctx.fillRect(m, H - m - 4, W - m * 2, 4);

    const padX = m + (isWide ? 60 : 32);
    frame = {
      left: padX,
      right: W - padX,
      top: m + (isWide ? 64 : 84),
      bottom: H - m - (isWide ? 60 : 78),
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: stageShowDecor ? 'serif' : 'none',
      kickerY: m + 42,
      footerRuleYOffset: 24,
    };
  } else if (layout.startsWith('aurora')) {
    const inset = isWide ? 46 : 54;
    const cardW = W - inset * 2;
    const cardH = H - inset * 2;
    const radius = resolveCardRadius(30, radiusPreset);
    if (stageOptions?.paperStack) {
      drawStackedPaperUnderlay(ctx, inset, inset, cardW, cardH, radius, backdropIsDark);
    }
    drawElevatedCard(
      ctx,
      inset,
      inset,
      cardW,
      cardH,
      radius,
      theme.surface ?? '#FFFFFF',
      backdropIsDark,
      cardElevation,
    );

    drawGlassSpecularBorder(ctx, inset, inset, cardW, cardH, radius, Boolean(theme.dark));

    const padX = inset + (isWide ? 88 : 68);
    if (stageShowDecor) {
      const dotY = inset + 46;
      const dotColors = theme.dark
        ? ['rgba(255,255,255,0.28)', 'rgba(255,255,255,0.18)', 'rgba(255,255,255,0.12)']
        : ['#FCA5A5', '#FCD34D', '#86EFAC'];
      dotColors.forEach((c, idx) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(padX + idx * 19, dotY, 5.2, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    frame = {
      left: padX,
      right: W - padX,
      top: inset + (isWide ? 86 : 106),
      bottom: H - inset - (isWide ? 62 : 76),
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: stageShowDecor ? 'bar' : 'none',
      kickerY: inset + 52,
      footerRuleYOffset: 26,
      cardRect: { x: inset, y: inset, w: cardW, h: cardH, radius },
    };
  } else if (layout === 'sunset-silk') {
    const padX = isWide ? 132 : 104;
    frame = {
      left: padX,
      right: W - padX,
      top: isWide ? 96 : 124,
      bottom: H - (isWide ? 84 : 106),
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: stageShowDecor ? 'serif' : 'none',
      kickerY: isWide ? 70 : 92,
      footerRuleYOffset: 28,
    };
  } else if (layout === 'apple-note') {
    const inset = isWide ? 44 : 52;
    const cardW = W - inset * 2;
    const cardH = H - inset * 2;
    const radius = resolveCardRadius(26, radiusPreset);
    if (stageOptions?.paperStack) {
      drawStackedPaperUnderlay(ctx, inset, inset, cardW, cardH, radius, backdropIsDark);
    }
    drawElevatedCard(
      ctx,
      inset,
      inset,
      cardW,
      cardH,
      radius,
      theme.surface ?? '#FFFFFF',
      backdropIsDark,
      cardElevation,
    );

    ctx.save();
    roundedRect(ctx, inset, inset, cardW, 12, Math.min(6, radius));
    ctx.clip();
    ctx.fillStyle = theme.accent;
    ctx.fillRect(inset, inset, cardW, 12);
    ctx.restore();

    const padX = inset + (isWide ? 84 : 66);
    frame = {
      left: padX,
      right: W - padX,
      top: inset + (isWide ? 72 : 92),
      bottom: H - inset - (isWide ? 60 : 76),
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: stageShowDecor ? 'bar' : 'none',
      kickerY: inset + 54,
      footerRuleYOffset: 26,
      cardRect: { x: inset, y: inset, w: cardW, h: cardH, radius },
    };
  } else if (layout === 'polaroid') {
    const m = isWide ? 44 : 54;
    const bottomFrame = isWide ? 124 : 168;
    const radius = resolveCardRadius(10, radiusPreset);
    if (stageOptions?.paperStack) {
      drawStackedPaperUnderlay(ctx, m, m, W - m * 2, H - m * 2, radius, backdropIsDark);
    }
    drawElevatedCard(
      ctx,
      m,
      m,
      W - m * 2,
      H - m * 2,
      radius,
      '#FFFFFF',
      backdropIsDark,
      cardElevation,
    );

    const innerPad = 32;
    ctx.fillStyle = '#FAF8F4';
    ctx.fillRect(
      m + innerPad,
      m + innerPad,
      W - (m + innerPad) * 2,
      H - m * 2 - innerPad - bottomFrame,
    );
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(
      m + innerPad,
      m + innerPad,
      W - (m + innerPad) * 2,
      H - m * 2 - innerPad - bottomFrame,
    );

    const padX = m + innerPad + (isWide ? 74 : 58);
    frame = {
      left: padX,
      right: W - padX,
      top: m + innerPad + (isWide ? 54 : 74),
      bottom: H - m - bottomFrame + 28,
      width: W - padX * 2,
      defaultCenter: false,
      quoteStyle: stageShowDecor ? 'serif' : 'none',
      kickerY: m + innerPad + 42,
      footerRuleYOffset: 22,
      cardRect: { x: m, y: m, w: W - m * 2, h: H - m * 2, radius },
    };
  } else if (layout === 'klein' || layout === 'vermilion') {
    const m = isWide ? 48 : 58;
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(m, m, W - m * 2, H - m * 2);
    if (layout === 'vermilion') {
      drawCornerBrackets(ctx, m, m, W - m * 2, H - m * 2, theme.accent, 24, 3);
    }
    const padX = m + (isWide ? 80 : 62);
    frame = {
      left: padX,
      right: W - padX,
      top: m + (isWide ? 68 : 88),
      bottom: H - m - (isWide ? 64 : 84),
      width: W - padX * 2,
      defaultCenter: layout === 'vermilion',
      quoteStyle: stageShowDecor ? (layout === 'klein' ? 'bar' : 'serif') : 'none',
      kickerY: m + 46,
      footerRuleYOffset: 26,
    };
  } else if (layout === 'cinema') {
    if (theme.dark) {
      drawRadialVignette(ctx, W, H, 'rgba(229, 169, 59, 0.05)');
    }
    const barH = isWide ? 44 : 62;
    ctx.fillStyle = '#070708';
    ctx.fillRect(0, 0, W, barH);
    ctx.fillRect(0, H - barH, W, barH);

    const padX = isWide ? 140 : 108;
    frame = {
      left: padX,
      right: W - padX,
      top: barH + (isWide ? 54 : 78),
      bottom: H - barH - (isWide ? 54 : 74),
      width: W - padX * 2,
      defaultCenter: true,
      quoteStyle: stageShowDecor ? 'dot' : 'none',
      kickerY: barH + 44,
      footerRuleYOffset: 26,
    };
  } else if (layout === 'calendar') {
    frame = drawCalendarStage(
      ctx,
      W,
      H,
      theme,
      isWide,
      stageShowDecor,
      backdropIsDark,
      Boolean(stageOptions?.paperStack),
      radiusPreset,
      cardElevation,
      stageOptions?.customDate,
    );
  } else if (layout === 'ticket') {
    frame = drawTicketStage(
      ctx,
      W,
      H,
      theme,
      isWide,
      stageShowDecor,
      backdropIsDark,
      Boolean(stageOptions?.paperStack),
      radiusPreset,
      cardElevation,
    );
  } else if (layout === 'placard') {
    frame = drawPlacardStage(
      ctx,
      W,
      H,
      theme,
      isWide,
      stageShowDecor,
      backdropIsDark,
      Boolean(stageOptions?.paperStack),
      radiusPreset,
      cardElevation,
    );
  } else if (layout === 'vinyl') {
    frame = drawVinylStage(
      ctx,
      W,
      H,
      theme,
      isWide,
      stageShowDecor,
      backdropIsDark,
      Boolean(stageOptions?.paperStack),
      radiusPreset,
      cardElevation,
    );
  } else if (layout === 'chat') {
    frame = drawChatStage(
      ctx,
      W,
      H,
      theme,
      isWide,
      stageShowDecor,
      backdropIsDark,
      Boolean(stageOptions?.paperStack),
      radiusPreset,
      cardElevation,
    );
  } else if (layout === 'terminal') {
    frame = drawTerminalStage(
      ctx,
      W,
      H,
      theme,
      isWide,
      stageShowDecor,
      backdropIsDark,
      Boolean(stageOptions?.paperStack),
      radiusPreset,
      cardElevation,
    );
  } else if (layout === 'magazine-cover') {
    frame = drawMagazineCoverStage(
      ctx,
      W,
      H,
      theme,
      isWide,
      stageShowDecor,
      backdropIsDark,
      Boolean(stageOptions?.paperStack),
      radiusPreset,
      cardElevation,
      stageOptions?.customDate,
    );
  } else if (layout === 'swiss-poster') {
    frame = drawSwissPosterStage(
      ctx,
      W,
      H,
      theme,
      isWide,
      stageShowDecor,
      backdropIsDark,
      Boolean(stageOptions?.paperStack),
      radiusPreset,
      cardElevation,
    );
  } else if (layout === 'acid-zine') {
    frame = drawAcidZineStage(
      ctx,
      W,
      H,
      theme,
      isWide,
      stageShowDecor,
      backdropIsDark,
      Boolean(stageOptions?.paperStack),
      radiusPreset,
    );
  } else if (layout === 'receipt-memo') {
    frame = drawReceiptMemoStage(
      ctx,
      W,
      H,
      theme,
      isWide,
      stageShowDecor,
      backdropIsDark,
      Boolean(stageOptions?.paperStack),
      radiusPreset,
      cardElevation,
      stageOptions?.customDate,
    );
  } else if (layout === 'museum-gold') {
    frame = drawMuseumGoldStage(ctx, W, H, theme, isWide, stageShowDecor);
  } else if (layout === 'spotlight-card') {
    frame = drawSpotlightCardStage(
      ctx,
      W,
      H,
      theme,
      isWide,
      stageShowDecor,
      Boolean(stageOptions?.paperStack),
      radiusPreset,
      cardElevation,
    );
  } else {
    // forest
    if (theme.dark) {
      drawRadialVignette(ctx, W, H, 'rgba(212, 180, 117, 0.05)');
    }
    const m = isWide ? 46 : 56;
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(m, m, W - m * 2, H - m * 2);
    drawCornerBrackets(ctx, m, m, W - m * 2, H - m * 2, theme.accent, 28, 3.5);

    const padX = m + (isWide ? 82 : 66);
    frame = {
      left: padX,
      right: W - padX,
      top: m + (isWide ? 66 : 86),
      bottom: H - m - (isWide ? 64 : 84),
      width: W - padX * 2,
      defaultCenter: true,
      quoteStyle: stageShowDecor ? 'serif' : 'none',
      kickerY: m + 46,
      footerRuleYOffset: 26,
    };
  }

  if (
    frame.cardRect &&
    paperTexture !== 'auto' &&
    paperTexture !== 'none'
  ) {
    ctx.save();
    roundedRect(
      ctx,
      frame.cardRect.x,
      frame.cardRect.y,
      frame.cardRect.w,
      frame.cardRect.h,
      frame.cardRect.radius,
    );
    ctx.clip();
    drawPaperTexture(
      ctx,
      W,
      H,
      paperTexture,
      Boolean(theme.dark || (theme.surface && theme.ink.startsWith('#F'))),
    );
    ctx.restore();
  }

  if (stageOptions?.bookmarkRibbon && frame.cardRect) {
    drawSilkBookmarkRibbon(
      ctx,
      frame.cardRect.x,
      frame.cardRect.y,
      frame.cardRect.w,
      theme.accent,
    );
  }

  let scaled = applyPaddingScale(frame, W, H, paddingPreset);

  if (photoImage && !theme.isVertical) {
    scaled = drawPhotoBanner(
      ctx,
      scaled,
      H,
      photoImage,
      photoMode,
      stageOptions?.photoAspectRatio,
      stageOptions?.photoFocalX,
      stageOptions?.photoFocalY,
      stageOptions?.emptyBody,
    );
  }

  if (isTiltShowcase) {
    ctx.restore();
  }

  if (framePresentation === 'mat' && !isTransparentStage) {
    drawPassePartoutMat(ctx, W, H, isWide ? 24 : 30, backdropIsDark);
  }

  return scaled;
}
