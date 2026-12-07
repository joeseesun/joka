/**
 * [INPUT]: depends on CardElevation, CardRadiusPreset, PhotoMode, PosterTheme from ./types, ContentFrame from ./backgrounds, drawCardElevationFill from ./decorMarks, drawCoverImage from ./textures, FALLBACK_SANS_STACK from ./fonts
 * [OUTPUT]: exports drawStackedPaperUnderlay, drawSilkBookmarkRibbon, drawGhostWatermark, drawPhotoBanner, drawCalendarStage, drawTicketStage, drawPlacardStage
 * [POS]: tactile physical card props, photo banners, and 3 signature stage painters (calendar, ticket, placard) inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { CardElevation, CardRadiusPreset, PhotoMode, PosterTheme } from './types';
import type { ContentFrame } from './backgrounds';
import { drawCardElevationFill } from './decorMarks';
import { resolvePosterDate } from './dateFormat';
import { FALLBACK_SANS_STACK } from './fonts';
import { drawCoverImage } from './textures';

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

/** Draws 2 subtle offset paper sheets underneath floating cards for multi-page physical depth. */
export function drawStackedPaperUnderlay(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  dark: boolean,
): void {
  const layers = [
    { angle: -0.022, dx: -6, dy: 8, alpha: dark ? 0.16 : 0.72 },
    { angle: 0.016, dx: 6, dy: 5, alpha: dark ? 0.24 : 0.86 },
  ];
  for (const layer of layers) {
    ctx.save();
    ctx.translate(x + w / 2 + layer.dx, y + h / 2 + layer.dy);
    ctx.rotate(layer.angle);
    ctx.shadowColor = dark ? 'rgba(0,0,0,0.35)' : 'rgba(20,18,16,0.09)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = dark
      ? `rgba(34, 37, 48, ${layer.alpha})`
      : `rgba(255, 253, 249, ${layer.alpha})`;
    roundedRect(ctx, -w / 2, -h / 2, w, h, radius);
    ctx.fill();
    ctx.restore();
  }
}

/** Draws a tactile swallowtail silk bookmark ribbon hanging from the card's top-right edge. */
export function drawSilkBookmarkRibbon(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  cardY: number,
  cardW: number,
  accentColor: string,
): void {
  const rw = 34;
  const rh = 76;
  const rx = cardX + cardW - 64;
  const ry = cardY - 4;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 5;

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.lineTo(rx + rw, ry);
  ctx.lineTo(rx + rw, ry + rh);
  ctx.lineTo(rx + rw / 2, ry + rh - 14);
  ctx.lineTo(rx, ry + rh);
  ctx.closePath();
  ctx.fill();

  // Subtle silk highlight sheen along center-left fold
  const sheen = ctx.createLinearGradient(rx, ry, rx + rw, ry);
  sheen.addColorStop(0, 'rgba(0,0,0,0.08)');
  sheen.addColorStop(0.32, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.65, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = sheen;
  ctx.fill();
  ctx.restore();
}

/** Paints a monumental ultra-low-opacity lead character anchored in the background corner. */
export function drawGhostWatermark(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  char: string,
  fontStack: string,
  dark: boolean,
): void {
  if (!char.trim()) return;
  ctx.save();
  const size = Math.round(Math.min(W, H) * 0.48);
  ctx.font = `700 ${size}px ${fontStack}`;
  ctx.fillStyle = dark
    ? 'rgba(255, 255, 255, 0.045)'
    : 'rgba(24, 22, 18, 0.042)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(char, W * 0.96, H * 0.96);
  ctx.restore();
}

function drawCardShadowBase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  fill: string,
  backdropIsDark: boolean,
  drawPathFn?: () => void,
  elevation: CardElevation = 'soft',
): void {
  const path = () => {
    if (drawPathFn) drawPathFn();
    else roundedRect(ctx, x, y, w, h, radius);
  };
  drawCardElevationFill(ctx, path, fill, backdropIsDark, elevation);
}

export function drawCalendarStage(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  theme: PosterTheme,
  isWide: boolean,
  showDecorMark: boolean,
  backdropIsDark: boolean,
  paperStack: boolean,
  radiusPreset: CardRadiusPreset = 'theme',
  cardElevation: CardElevation = 'soft',
  customDate?: string,
): ContentFrame {
  const inset = isWide ? 46 : 56;
  const cardW = W - inset * 2;
  const cardH = H - inset * 2;
  const radius = radiusPreset === 'sharp' ? 2 : radiusPreset === 'rounded' ? 28 : 18;
  if (paperStack) {
    drawStackedPaperUnderlay(ctx, inset, inset, cardW, cardH, radius, backdropIsDark);
  }
  drawCardShadowBase(
    ctx,
    inset,
    inset,
    cardW,
    cardH,
    radius,
    theme.surface ?? '#FDFBF7',
    backdropIsDark,
    undefined,
    cardElevation,
  );

  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.5;
  roundedRect(ctx, inset, inset, cardW, cardH, radius);
  ctx.stroke();

  const padX = inset + (isWide ? 84 : 74);
  const now = resolvePosterDate(customDate);
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const headerTop = inset + (isWide ? 36 : 48);

  ctx.save();
  ctx.fillStyle = theme.accent;
  ctx.font = `700 ${isWide ? 64 : 76}px Georgia, "Times New Roman", serif`;
  ctx.textBaseline = 'top';
  ctx.fillText(String(now.getDate()).padStart(2, '0'), padX, headerTop);

  ctx.fillStyle = theme.muted;
  ctx.font = `600 18px ${FALLBACK_SANS_STACK}`;
  ctx.textAlign = 'right';
  ctx.fillText(
    `${now.getFullYear()} · ${months[now.getMonth()]} · ${days[now.getDay()]}`,
    W - padX,
    headerTop + 12,
  );
  ctx.restore();

  const ruleY = headerTop + (isWide ? 76 : 92);
  ctx.fillStyle = theme.rule;
  ctx.fillRect(padX, ruleY, W - padX * 2, 1.5);

  return {
    left: padX,
    right: W - padX,
    top: ruleY + (isWide ? 44 : 52),
    bottom: H - inset - (isWide ? 56 : 74),
    width: W - padX * 2,
    defaultCenter: false,
    quoteStyle: showDecorMark ? 'bar' : 'none',
    kickerY: ruleY + (isWide ? 34 : 40),
    footerRuleYOffset: 26,
    cardRect: { x: inset, y: inset, w: cardW, h: cardH, radius },
  };
}

export function drawTicketStage(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  theme: PosterTheme,
  isWide: boolean,
  showDecorMark: boolean,
  backdropIsDark: boolean,
  paperStack: boolean,
  radiusPreset: CardRadiusPreset = 'theme',
  cardElevation: CardElevation = 'soft',
): ContentFrame {
  const inset = isWide ? 46 : 56;
  const x = inset;
  const y = inset;
  const w = W - inset * 2;
  const h = H - inset * 2;
  const r = radiusPreset === 'sharp' ? 2 : radiusPreset === 'rounded' ? 28 : 18;
  const notchY = H - inset - (isWide ? 96 : 122);
  const notchR = 18;

  const traceTicketPath = () => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, notchY - notchR);
    ctx.arc(x + w, notchY, notchR, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, notchY + notchR);
    ctx.arc(x, notchY, notchR, Math.PI / 2, -Math.PI / 2, true);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  };

  if (paperStack) {
    drawStackedPaperUnderlay(ctx, x, y, w, h, r, backdropIsDark);
  }
  drawCardShadowBase(
    ctx,
    x,
    y,
    w,
    h,
    r,
    theme.surface ?? '#FBF8F1',
    backdropIsDark,
    traceTicketPath,
    cardElevation,
  );

  ctx.save();
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.5;
  traceTicketPath();
  ctx.stroke();

  // Dashed perforation line
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(x + notchR + 12, notchY);
  ctx.lineTo(x + w - notchR - 12, notchY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Pure geometric stub barcode in bottom stub area
  const padX = inset + (isWide ? 82 : 70);
  if (showDecorMark) {
    const barY = notchY + (isWide ? 28 : 38);
    const barH = isWide ? 30 : 38;
    const widths = [3, 1.5, 5, 2, 4, 1.5, 2, 6, 1.5, 3, 2, 5, 1.5, 4, 2];
    let bx = padX;
    ctx.fillStyle = theme.muted;
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < widths.length; i++) {
      const bw = widths[i]!;
      ctx.fillRect(bx, barY, bw, barH);
      bx += bw + (i % 2 === 0 ? 4 : 6);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = theme.accent;
    ctx.font = `600 16px "Courier New", Courier, monospace`;
    ctx.textAlign = 'right';
    ctx.fillText('ADMIT ONE · NO. 01', W - padX, barY + barH * 0.68);
  }
  ctx.restore();

  return {
    left: padX,
    right: W - padX,
    top: inset + (isWide ? 64 : 84),
    bottom: notchY - 26,
    width: W - padX * 2,
    defaultCenter: false,
    quoteStyle: showDecorMark ? 'serif' : 'none',
    kickerY: inset + 48,
    footerRuleYOffset: 24,
    cardRect: { x, y, w, h, radius: r },
  };
}

export function drawPlacardStage(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  theme: PosterTheme,
  isWide: boolean,
  showDecorMark: boolean,
  backdropIsDark: boolean,
  paperStack: boolean,
  radiusPreset: CardRadiusPreset = 'theme',
  cardElevation: CardElevation = 'soft',
): ContentFrame {
  const inset = isWide ? 48 : 58;
  const cardW = W - inset * 2;
  const cardH = H - inset * 2;
  const radius = radiusPreset === 'sharp' ? 2 : radiusPreset === 'rounded' ? 28 : 6;
  if (paperStack) {
    drawStackedPaperUnderlay(ctx, inset, inset, cardW, cardH, radius, backdropIsDark);
  }
  drawCardShadowBase(
    ctx,
    inset,
    inset,
    cardW,
    cardH,
    radius,
    theme.surface ?? '#FFFFFF',
    backdropIsDark,
    undefined,
    cardElevation,
  );

  const innerM = inset + 26;
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(innerM, innerM, W - innerM * 2, H - innerM * 2);

  const padX = innerM + (isWide ? 70 : 54);
  if (showDecorMark) {
    ctx.fillStyle = theme.accent;
    ctx.fillRect(padX, innerM + 26, 22, 6);
  }

  return {
    left: padX,
    right: W - padX,
    top: innerM + (isWide ? 62 : 78),
    bottom: H - innerM - (isWide ? 54 : 68),
    width: W - padX * 2,
    defaultCenter: false,
    quoteStyle: 'none',
    kickerY: innerM + 36,
    footerRuleYOffset: 24,
    cardRect: { x: inset, y: inset, w: cardW, h: cardH, radius },
  };
}

export function drawPhotoBanner(
  ctx: CanvasRenderingContext2D,
  scaled: ContentFrame,
  H: number,
  photoImage: HTMLImageElement | HTMLCanvasElement,
  photoMode: PhotoMode,
  photoAspectRatio?: number,
  focalX = 0.5,
  focalY = 0.5,
  emptyBody = false,
): ContentFrame {
  if (photoMode !== 'top' && photoMode !== 'polaroid') return scaled;
  const isPolaroidPhoto = photoMode === 'polaroid';
  const photoX = scaled.left;
  const photoW = scaled.width;
  const availH = Math.max(220, scaled.bottom - scaled.top - (isPolaroidPhoto ? 34 : 12));
  const hasCustomAspect =
    typeof photoAspectRatio === 'number' &&
    Number.isFinite(photoAspectRatio) &&
    photoAspectRatio >= 0.55 &&
    photoAspectRatio <= 3.0;
  const maxBannerH = emptyBody
    ? Math.round(availH)
    : Math.round(Math.min(H * (isPolaroidPhoto ? 0.58 : 0.62), photoW * 1.55));
  const minBannerH = Math.max(120, Math.round(photoW * 0.25));
  const iw =
    ('naturalWidth' in photoImage ? photoImage.naturalWidth : photoImage.width) || photoImage.width || 16;
  const ih =
    ('naturalHeight' in photoImage ? photoImage.naturalHeight : photoImage.height) || photoImage.height || 9;
  const photoH = hasCustomAspect
    ? Math.max(minBannerH, Math.min(maxBannerH, Math.round(photoW / photoAspectRatio!)))
    : emptyBody
      ? Math.max(minBannerH, Math.min(maxBannerH, Math.round(photoW * (ih / iw))))
      : Math.round(
          Math.min(H * (isPolaroidPhoto ? 0.36 : 0.32), photoW * (isPolaroidPhoto ? 0.66 : 0.56)),
        );
  const photoY = emptyBody
    ? Math.round(scaled.top + Math.max(0, (availH - photoH) * 0.42))
    : scaled.top;
  const photoRadius = isPolaroidPhoto ? 6 : 12;

  if (isPolaroidPhoto) {
    const framePad = 14;
    ctx.save();
    ctx.shadowColor = 'rgba(20, 18, 16, 0.14)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#FFFFFF';
    roundedRect(
      ctx,
      photoX - framePad,
      photoY - framePad,
      photoW + framePad * 2,
      photoH + framePad * 2 + 18,
      8,
    );
    ctx.fill();
    ctx.restore();
  }

  drawCoverImage(ctx, photoImage, photoX, photoY, photoW, photoH, photoRadius, focalX, focalY);
  return {
    ...scaled,
    photoRect: { x: photoX, y: photoY, w: photoW, h: photoH, radius: photoRadius },
    top: photoY + photoH + (isPolaroidPhoto ? 44 : 28),
  };
}
