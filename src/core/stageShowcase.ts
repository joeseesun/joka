/**
 * [INPUT]: depends on CardElevation, CardRadiusPreset, PaperTextureKind, PosterTheme, ResolvedBackground from ./types, computeLinearGradientCoords from ./color, drawCardElevationFill from ./decorMarks, ContentFrame from ./backgrounds, texture helpers from ./textures, drawStackedPaperUnderlay from ./stageExtras, FALLBACK_SANS_STACK from ./fonts
 * [OUTPUT]: exports resolveCardRadius, applyShowcaseTiltTransform, paintStageBackdrop, drawPassePartoutMat, drawVinylStage, drawChatStage, drawTerminalStage, drawCinemaSubtitleStage
 * [POS]: showcase framing (tilt/mat), shared stage backdrop painter, cinema subtitle stage, and 3 signature stage painters (vinyl, chat, terminal) inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  CardElevation,
  CardRadiusPreset,
  PaperTextureKind,
  PosterTheme,
  ResolvedBackground,
} from './types';
import type { ContentFrame } from './backgrounds';
import { computeLinearGradientCoords } from './color';
import { drawCardElevationFill } from './decorMarks';
import { FALLBACK_SANS_STACK } from './fonts';
import {
  createPaperNoisePattern,
  drawAuraMeshBackground,
  drawCoverImage,
  drawPaperTexture,
} from './textures';
import { drawSceneBackground } from './sceneBackgrounds';
import { drawSilkFlowBackground } from './silkBackdrop';
import { drawStackedPaperUnderlay } from './stageExtras';

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

export function resolveCardRadius(
  baseRadius: number,
  preset: CardRadiusPreset = 'theme',
): number {
  if (preset === 'sharp') return 2;
  if (preset === 'rounded') return Math.max(28, baseRadius + 10);
  return baseRadius;
}

export function applyShowcaseTiltTransform(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
): void {
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.032);
  ctx.scale(0.93, 0.93);
  ctx.translate(-W / 2, -H / 2);
}

/** Draws a museum 45-degree beveled passe-partout frame mat around the poster stage. */
export function drawPassePartoutMat(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  inset: number,
  dark: boolean,
): void {
  ctx.save();
  ctx.fillStyle = dark ? '#18191E' : '#F4F1EA';
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.rect(inset, inset, W - inset * 2, H - inset * 2);
  ctx.fill('evenodd');

  // Inner 45-degree bevel highlight/shadow
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.14)' : 'rgba(20,18,16,0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
  ctx.strokeStyle = dark ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(inset - 3, inset - 3, W - (inset - 3) * 2, H - (inset - 3) * 2);
  ctx.restore();
}

function drawCardBase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  fill: string,
  backdropIsDark: boolean,
  paperStack: boolean,
  elevation: CardElevation = 'soft',
): void {
  if (paperStack) {
    drawStackedPaperUnderlay(ctx, x, y, w, h, radius, backdropIsDark);
  }
  drawCardElevationFill(
    ctx,
    () => roundedRect(ctx, x, y, w, h, radius),
    fill,
    backdropIsDark,
    elevation,
  );
}

export function drawVinylStage(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  theme: PosterTheme,
  isWide: boolean,
  showDecorMark: boolean,
  backdropIsDark: boolean,
  paperStack: boolean,
  radiusPreset: CardRadiusPreset,
  cardElevation: CardElevation = 'soft',
): ContentFrame {
  const inset = isWide ? 48 : 58;
  const cardW = W - inset * 2;
  const cardH = H - inset * 2;
  const radius = resolveCardRadius(18, radiusPreset);

  // Peeking vinyl disc behind top-right of sleeve
  const discR = Math.round(Math.min(cardW, cardH) * 0.24);
  const discCx = inset + cardW - Math.round(discR * 0.65);
  const discCy = inset + Math.round(discR * 0.72);
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#0B0B0D';
  ctx.beginPath();
  ctx.arc(discCx, discCy, discR, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let r = discR * 0.44; r < discR * 0.94; r += 8) {
    ctx.beginPath();
    ctx.arc(discCx, discCy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(discCx, discCy, discR * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0B0B0D';
  ctx.beginPath();
  ctx.arc(discCx, discCy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawCardBase(
    ctx,
    inset,
    inset,
    cardW,
    cardH,
    radius,
    theme.surface ?? '#1C1B20',
    backdropIsDark,
    paperStack,
    cardElevation,
  );
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.5;
  roundedRect(ctx, inset, inset, cardW, cardH, radius);
  ctx.stroke();

  const padX = inset + (isWide ? 88 : 74);
  if (showDecorMark) {
    ctx.save();
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(padX + 6, inset + 52, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.muted;
    ctx.font = `600 16px ${FALLBACK_SANS_STACK}`;
    ctx.fillText('SIDE A · 33⅓ RPM', padX + 22, inset + 58);
    ctx.restore();
  }

  return {
    left: padX,
    right: W - padX,
    top: inset + (isWide ? 86 : 108),
    bottom: H - inset - (isWide ? 60 : 78),
    width: W - padX * 2,
    defaultCenter: false,
    quoteStyle: showDecorMark ? 'dot' : 'none',
    kickerY: inset + 58,
    footerRuleYOffset: 26,
    cardRect: { x: inset, y: inset, w: cardW, h: cardH, radius },
  };
}

export function drawChatStage(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  theme: PosterTheme,
  isWide: boolean,
  showDecorMark: boolean,
  backdropIsDark: boolean,
  paperStack: boolean,
  radiusPreset: CardRadiusPreset,
  cardElevation: CardElevation = 'soft',
): ContentFrame {
  const inset = isWide ? 48 : 56;
  const cardW = W - inset * 2;
  const tailH = 26;
  const cardH = H - inset * 2 - tailH;
  const radius = resolveCardRadius(30, radiusPreset);

  const traceBubble = () => {
    roundedRect(ctx, inset, inset, cardW, cardH, radius);
  };
  if (paperStack) {
    drawStackedPaperUnderlay(ctx, inset, inset, cardW, cardH, radius, backdropIsDark);
  }
  drawCardBase(
    ctx,
    inset,
    inset,
    cardW,
    cardH,
    radius,
    theme.surface ?? '#FFFFFF',
    backdropIsDark,
    false,
    cardElevation,
  );
  void traceBubble;

  // Speech bubble tail on bottom-left
  ctx.save();
  ctx.fillStyle = theme.surface ?? '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(inset + 52, inset + cardH - 2);
  ctx.lineTo(inset + 38, inset + cardH + tailH);
  ctx.lineTo(inset + 86, inset + cardH - 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const padX = inset + (isWide ? 86 : 70);
  if (showDecorMark) {
    ctx.save();
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.arc(padX + 10, inset + 48, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(padX + 10, inset + 48, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return {
    left: padX,
    right: W - padX,
    top: inset + (isWide ? 72 : 94),
    bottom: inset + cardH - (isWide ? 56 : 72),
    width: W - padX * 2,
    defaultCenter: false,
    quoteStyle: 'none',
    kickerY: inset + 52,
    footerRuleYOffset: 24,
    cardRect: { x: inset, y: inset, w: cardW, h: cardH, radius },
  };
}

export function drawTerminalStage(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  theme: PosterTheme,
  isWide: boolean,
  showDecorMark: boolean,
  backdropIsDark: boolean,
  paperStack: boolean,
  radiusPreset: CardRadiusPreset,
  cardElevation: CardElevation = 'soft',
): ContentFrame {
  const inset = isWide ? 46 : 54;
  const cardW = W - inset * 2;
  const cardH = H - inset * 2;
  const radius = resolveCardRadius(18, radiusPreset);

  drawCardBase(
    ctx,
    inset,
    inset,
    cardW,
    cardH,
    radius,
    theme.surface ?? '#131722',
    backdropIsDark,
    paperStack,
    cardElevation,
  );
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.5;
  roundedRect(ctx, inset, inset, cardW, cardH, radius);
  ctx.stroke();

  const headerH = isWide ? 48 : 56;
  ctx.fillStyle = theme.rule;
  ctx.fillRect(inset, inset + headerH, cardW, 1);

  const padX = inset + (isWide ? 82 : 64);
  if (showDecorMark) {
    const dotY = inset + headerH / 2;
    ['#EF4444', '#F59E0B', '#10B981'].forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(inset + 32 + i * 20, dotY, 5.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return {
    left: padX,
    right: W - padX,
    top: inset + headerH + (isWide ? 44 : 58),
    bottom: H - inset - (isWide ? 54 : 72),
    width: W - padX * 2,
    defaultCenter: false,
    quoteStyle: showDecorMark ? 'bar' : 'none',
    kickerY: inset + headerH / 2 + 6,
    footerRuleYOffset: 26,
    cardRect: { x: inset, y: inset, w: cardW, h: cardH, radius },
  };
}

export function drawCinemaSubtitleStage(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  photoImage: HTMLImageElement | HTMLCanvasElement,
  isWide: boolean,
  focalX = 0.5,
  focalY = 0.5,
): ContentFrame {
  drawCoverImage(ctx, photoImage, 0, 0, W, H, 0, focalX, focalY);

  // Bottom cinematic vignette for crisp subtitle legibility
  const vig = ctx.createLinearGradient(0, H * 0.42, 0, H);
  vig.addColorStop(0, 'rgba(6, 6, 8, 0)');
  vig.addColorStop(0.55, 'rgba(6, 6, 8, 0.56)');
  vig.addColorStop(1, 'rgba(6, 6, 8, 0.88)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, H * 0.42, W, H * 0.58);

  const barH = isWide ? 42 : 68;
  ctx.fillStyle = '#070708';
  ctx.fillRect(0, 0, W, barH);
  ctx.fillRect(0, H - barH, W, barH);

  const padX = isWide ? 110 : 78;
  return {
    left: padX,
    right: W - padX,
    top: Math.round(H * 0.48),
    bottom: H - barH - (isWide ? 30 : 42),
    width: W - padX * 2,
    defaultCenter: true,
    quoteStyle: 'none',
    kickerY: barH + 34,
    footerRuleYOffset: 20,
  };
}

export function paintStageBackdrop(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  theme: PosterTheme,
  backgroundOverride: ResolvedBackground | null | undefined,
  options: {
    isTransparentStage: boolean;
    isBackdropPhoto: boolean;
    photoImage: HTMLImageElement | HTMLCanvasElement | null;
    backdropIsDark: boolean;
    paperTexture: PaperTextureKind;
    focalX?: number;
    focalY?: number;
  },
): void {
  const {
    isTransparentStage,
    isBackdropPhoto,
    photoImage,
    backdropIsDark,
    paperTexture,
    focalX = 0.5,
    focalY = 0.5,
  } = options;
  const layout = theme.layout;

  if (isTransparentStage) {
    ctx.clearRect(0, 0, W, H);
    return;
  }

  if (isBackdropPhoto && photoImage) {
    ctx.save();
    if ('filter' in ctx) {
      ctx.filter = 'blur(34px) brightness(0.66)';
    }
    drawCoverImage(ctx, photoImage, -48, -48, W + 96, H + 96, 0, focalX, focalY);
    ctx.restore();
    ctx.fillStyle = 'rgba(10, 10, 14, 0.34)';
    ctx.fillRect(0, 0, W, H);
  } else if (backgroundOverride) {
    if (backgroundOverride.kind === 'solid') {
      ctx.fillStyle = backgroundOverride.color;
      ctx.fillRect(0, 0, W, H);
    } else if (backgroundOverride.kind === 'gradient') {
      const { x0, y0, x1, y1 } = computeLinearGradientCoords(
        W,
        H,
        backgroundOverride.angle,
      );
      const grad = ctx.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, backgroundOverride.from);
      if (backgroundOverride.via) {
        grad.addColorStop(0.5, backgroundOverride.via);
      }
      grad.addColorStop(1, backgroundOverride.to);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      const grain = createPaperNoisePattern(
        ctx,
        backdropIsDark,
        backdropIsDark ? 0.024 : 0.014,
      );
      if (grain) {
        ctx.save();
        ctx.fillStyle = grain;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
    } else if (backgroundOverride.kind === 'scene') {
      drawSceneBackground(ctx, W, H, backgroundOverride.presetId);
    } else if (backgroundOverride.kind === 'silk') {
      drawSilkFlowBackground(ctx, W, H, backgroundOverride);
    } else {
      drawAuraMeshBackground(
        ctx,
        W,
        H,
        backgroundOverride.bg,
        backgroundOverride.meshColors,
        backdropIsDark,
      );
    }
  } else if (
    theme.meshColors &&
    (layout.startsWith('aurora') || layout === 'sunset-silk')
  ) {
    drawAuraMeshBackground(
      ctx,
      W,
      H,
      theme.bg,
      theme.meshColors,
      Boolean(theme.dark),
    );
  } else if (theme.bg2) {
    const grad = ctx.createLinearGradient(0, 0, W * 0.45, H);
    grad.addColorStop(0, theme.bg);
    grad.addColorStop(1, theme.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);
  }

  // Silk flow fields stay pure photographic satin: suppress paper grain/texture noise
  const isSilkBackdrop = backgroundOverride?.kind === 'silk';

  if (
    !isSilkBackdrop &&
    paperTexture !== 'none' &&
    (theme.category === 'literary' ||
      theme.category === 'mood' ||
      layout === 'klein' ||
      layout === 'vermilion' ||
      layout === 'swiss' ||
      layout === 'polaroid')
  ) {
    const noise = createPaperNoisePattern(
      ctx,
      backdropIsDark,
      backdropIsDark ? 0.038 : 0.028,
    );
    if (noise) {
      ctx.save();
      ctx.fillStyle = noise;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  if (!isSilkBackdrop && paperTexture !== 'auto' && paperTexture !== 'none') {
    drawPaperTexture(ctx, W, H, paperTexture, backdropIsDark);
  }
}
