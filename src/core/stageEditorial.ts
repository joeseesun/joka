/**
 * [INPUT]: depends on CardElevation, CardRadiusPreset, PosterTheme from ./types, ContentFrame/roundedRect from ./stagePrimitives, drawCardElevationFill from ./decorMarks, drawGlassSpecularBorder/drawRadialVignette from ./textures, drawStackedPaperUnderlay from ./stageExtras, resolvePosterDate from ./dateFormat, FALLBACK_MONO_STACK/FALLBACK_SANS_STACK from ./fonts
 * [OUTPUT]: exports drawMagazineCoverStage, drawSwissPosterStage, drawAcidZineStage, drawReceiptMemoStage, drawMuseumGoldStage, drawSpotlightCardStage
 * [POS]: 6 high-impact editorial, Bauhaus, acid zine, thermal receipt, museum gold, and Keynote spotlight stage painters inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { CardElevation, CardRadiusPreset, PosterTheme } from './types';
import { roundedRect, type ContentFrame } from './stagePrimitives';
import { drawCardElevationFill } from './decorMarks';
import { drawGlassSpecularBorder, drawRadialVignette } from './textures';
import { drawStackedPaperUnderlay } from './stageExtras';
import { resolvePosterDate } from './dateFormat';
import { FALLBACK_MONO_STACK, FALLBACK_SANS_STACK } from './fonts';

function cardRadiusFromPreset(preset: CardRadiusPreset, fallback: number): number {
  if (preset === 'sharp') return 2;
  if (preset === 'rounded') return Math.max(fallback, 28);
  return fallback;
}

/** 1. 大刊封面：极细刊头双线、期号编目条与高反差顶部色带。 */
export function drawMagazineCoverStage(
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
  const inset = isWide ? 44 : 52;
  const cardW = W - inset * 2;
  const cardH = H - inset * 2;
  const radius = cardRadiusFromPreset(radiusPreset, 12);

  if (paperStack) {
    drawStackedPaperUnderlay(ctx, inset, inset, cardW, cardH, radius, backdropIsDark);
  }
  drawCardElevationFill(
    ctx,
    () => roundedRect(ctx, inset, inset, cardW, cardH, radius),
    theme.surface ?? '#FFFFFF',
    backdropIsDark,
    cardElevation,
  );

  ctx.save();
  roundedRect(ctx, inset, inset, cardW, cardH, radius);
  ctx.clip();

  // Bold editorial top stripe
  ctx.fillStyle = theme.accent;
  ctx.fillRect(inset, inset, cardW, isWide ? 10 : 12);
  ctx.restore();

  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.25;
  roundedRect(ctx, inset, inset, cardW, cardH, radius);
  ctx.stroke();

  const padX = inset + (isWide ? 76 : 64);
  const now = resolvePosterDate(customDate);
  const issueCode = `EDITION · ${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}`;
  const mastY = inset + (isWide ? 34 : 42);

  ctx.save();
  ctx.font = `700 17px ${FALLBACK_SANS_STACK}`;
  ctx.fillStyle = theme.accent;
  ctx.textBaseline = 'top';
  ctx.fillText('JOKA JOURNAL', padX, mastY);

  ctx.font = `600 15px ${FALLBACK_MONO_STACK}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'right';
  ctx.fillText(issueCode, W - padX, mastY + 2);
  ctx.restore();

  const ruleY = mastY + (isWide ? 36 : 42);
  ctx.fillStyle = theme.ink;
  ctx.fillRect(padX, ruleY, W - padX * 2, 2);
  ctx.fillStyle = theme.rule;
  ctx.fillRect(padX, ruleY + 6, W - padX * 2, 1);

  return {
    left: padX,
    right: W - padX,
    top: ruleY + (isWide ? 42 : 52),
    bottom: H - inset - (isWide ? 54 : 68),
    width: W - padX * 2,
    defaultCenter: false,
    quoteStyle: showDecorMark ? 'bar' : 'none',
    kickerY: ruleY + 34,
    footerRuleYOffset: 24,
    cardRect: { x: inset, y: inset, w: cardW, h: cardH, radius },
  };
}

/** 2. 包豪斯海报：非对称几何色块、秩序格线与校准十字。 */
export function drawSwissPosterStage(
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
  const inset = isWide ? 42 : 50;
  const cardW = W - inset * 2;
  const cardH = H - inset * 2;
  const radius = cardRadiusFromPreset(radiusPreset, 4);

  if (paperStack) {
    drawStackedPaperUnderlay(ctx, inset, inset, cardW, cardH, radius, backdropIsDark);
  }
  drawCardElevationFill(
    ctx,
    () => roundedRect(ctx, inset, inset, cardW, cardH, radius),
    theme.surface ?? '#F8F7F3',
    backdropIsDark,
    cardElevation,
  );

  ctx.save();
  roundedRect(ctx, inset, inset, cardW, cardH, radius);
  ctx.clip();

  // Bauhaus left color block + right architectural grid header
  const bandH = isWide ? 52 : 66;
  const blockW = Math.round(cardW * 0.24);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(inset, inset, blockW, bandH);

  // Subtle vertical structural guide
  ctx.fillStyle = theme.rule;
  ctx.fillRect(inset + blockW, inset, 1.5, cardH);
  ctx.fillRect(inset, inset + bandH, cardW, 1.5);

  ctx.font = `700 14px ${FALLBACK_MONO_STACK}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.fillText('BAUHAUS / 01', inset + 22, inset + bandH / 2);

  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'right';
  ctx.fillText('FORM FOLLOWS THOUGHT', inset + cardW - 28, inset + bandH / 2);
  ctx.restore();

  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 1.5;
  roundedRect(ctx, inset, inset, cardW, cardH, radius);
  ctx.stroke();

  const padX = inset + (isWide ? 76 : 64);
  const topAnchor = inset + bandH;
  return {
    left: padX,
    right: W - padX,
    top: topAnchor + (isWide ? 48 : 62),
    bottom: H - inset - (isWide ? 56 : 70),
    width: W - padX * 2,
    defaultCenter: false,
    quoteStyle: showDecorMark ? 'dot' : 'none',
    kickerY: topAnchor + 36,
    footerRuleYOffset: 26,
    cardRect: { x: inset, y: inset, w: cardW, h: cardH, radius },
  };
}

/** 3. 酸性刊物：高对比硬核粗框、硬边位移投影与荧光顶栏。 */
export function drawAcidZineStage(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  theme: PosterTheme,
  isWide: boolean,
  showDecorMark: boolean,
  _backdropIsDark: boolean,
  paperStack: boolean,
  radiusPreset: CardRadiusPreset = 'theme',
): ContentFrame {
  const inset = isWide ? 48 : 56;
  const cardW = W - inset * 2 - 12;
  const cardH = H - inset * 2 - 12;
  const radius = cardRadiusFromPreset(radiusPreset, 4);

  if (paperStack) {
    ctx.save();
    ctx.fillStyle = theme.accent;
    roundedRect(ctx, inset + 20, inset + 20, cardW, cardH, radius);
    ctx.fill();
    ctx.restore();
  }

  // Signature neo-brutalist hard offset shadow
  ctx.save();
  ctx.fillStyle = '#0E0E11';
  roundedRect(ctx, inset + 12, inset + 12, cardW, cardH, radius);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = theme.surface ?? '#141519';
  roundedRect(ctx, inset, inset, cardW, cardH, radius);
  ctx.fill();
  ctx.clip();

  // Electric acid header strip
  const barH = isWide ? 44 : 52;
  ctx.fillStyle = theme.accent;
  ctx.fillRect(inset, inset, cardW, barH);
  ctx.fillStyle = '#0E0E11';
  ctx.fillRect(inset, inset + barH, cardW, 2.5);

  ctx.font = `700 15px ${FALLBACK_MONO_STACK}`;
  ctx.fillStyle = '#0E0E11';
  ctx.textBaseline = 'middle';
  ctx.fillText('ARCHIVE // ZINE.04', inset + 28, inset + barH / 2);
  ctx.textAlign = 'right';
  ctx.fillText('PRESS · VOL.26', inset + cardW - 28, inset + barH / 2);
  ctx.restore();

  ctx.strokeStyle = '#0E0E11';
  ctx.lineWidth = 3;
  roundedRect(ctx, inset, inset, cardW, cardH, radius);
  ctx.stroke();

  const padX = inset + (isWide ? 74 : 62);
  const rightBound = inset + cardW - (isWide ? 74 : 62);
  const topAnchor = inset + barH;
  return {
    left: padX,
    right: rightBound,
    top: topAnchor + (isWide ? 46 : 58),
    bottom: inset + cardH - (isWide ? 54 : 68),
    width: rightBound - padX,
    defaultCenter: false,
    quoteStyle: showDecorMark ? 'bar' : 'none',
    kickerY: topAnchor + 36,
    footerRuleYOffset: 24,
    cardRect: { x: inset, y: inset, w: cardW, h: cardH, radius },
  };
}

/** 4. 灵感小票：热敏纸锯齿上下沿、等宽票据刊头与底部矢量条形码。 */
export function drawReceiptMemoStage(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  theme: PosterTheme,
  isWide: boolean,
  showDecorMark: boolean,
  backdropIsDark: boolean,
  _paperStack: boolean,
  _radiusPreset: CardRadiusPreset = 'theme',
  cardElevation: CardElevation = 'soft',
  customDate?: string,
): ContentFrame {
  const insetX = isWide ? 88 : 74;
  const insetY = isWide ? 44 : 56;
  const cardW = W - insetX * 2;
  const cardH = H - insetY * 2;
  const toothW = 20;
  const toothH = 11;
  const teethCount = Math.max(12, Math.round(cardW / toothW));
  const stepX = cardW / teethCount;

  const traceReceipt = () => {
    ctx.beginPath();
    ctx.moveTo(insetX, insetY + toothH);
    for (let i = 0; i < teethCount; i++) {
      ctx.lineTo(insetX + (i + 0.5) * stepX, insetY);
      ctx.lineTo(insetX + (i + 1) * stepX, insetY + toothH);
    }
    ctx.lineTo(insetX + cardW, insetY + cardH - toothH);
    for (let i = teethCount - 1; i >= 0; i--) {
      ctx.lineTo(insetX + (i + 0.5) * stepX, insetY + cardH);
      ctx.lineTo(insetX + i * stepX, insetY + cardH - toothH);
    }
    ctx.closePath();
  };

  drawCardElevationFill(
    ctx,
    traceReceipt,
    theme.surface ?? '#FAF8F3',
    backdropIsDark,
    cardElevation,
  );

  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.2;
  traceReceipt();
  ctx.stroke();

  const padX = insetX + (isWide ? 64 : 56);
  const now = resolvePosterDate(customDate);
  const dateText = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const headerY = insetY + toothH + (isWide ? 28 : 34);

  ctx.save();
  ctx.font = `700 16px ${FALLBACK_MONO_STACK}`;
  ctx.fillStyle = theme.ink;
  ctx.textBaseline = 'top';
  ctx.fillText('JOKA // RECEIPT NOTE', padX, headerY);

  ctx.font = `500 15px ${FALLBACK_MONO_STACK}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'right';
  ctx.fillText(dateText, insetX + cardW - (padX - insetX), headerY + 1);

  const dashY = headerY + 34;
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(padX, dashY);
  ctx.lineTo(insetX + cardW - (padX - insetX), dashY);
  ctx.stroke();

  // Bottom vector barcode decoration
  const barY = insetY + cardH - toothH - 42;
  const barW = 148;
  const barX = insetX + (cardW - barW) / 2;
  ctx.setLineDash([]);
  ctx.fillStyle = theme.muted;
  const widths = [3, 1.5, 4, 2, 1.5, 3.5, 2, 4, 1.5, 2.5, 3, 1.5, 4, 2, 3, 2, 1.5, 4, 2.5, 2];
  let cursor = barX;
  for (let i = 0; i < widths.length && cursor < barX + barW; i++) {
    const bw = widths[i]!;
    if (i % 2 === 0) ctx.fillRect(cursor, barY, bw, 18);
    cursor += bw + 3.6;
  }
  ctx.restore();

  const rightBound = insetX + cardW - (padX - insetX);
  return {
    left: padX,
    right: rightBound,
    top: dashY + (isWide ? 36 : 44),
    bottom: insetY + cardH - toothH - (isWide ? 62 : 70),
    width: rightBound - padX,
    defaultCenter: false,
    quoteStyle: showDecorMark ? 'rule' : 'none',
    kickerY: dashY + 26,
    footerRuleYOffset: 24,
    cardRect: { x: insetX, y: insetY, w: cardW, h: cardH, radius: 2 },
  };
}

/** 5. 黑金典藏：丝绒深墨双层鎏金线框与四角几何菱形徽饰。 */
export function drawMuseumGoldStage(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  theme: PosterTheme,
  isWide: boolean,
  showDecorMark: boolean,
): ContentFrame {
  drawRadialVignette(ctx, W, H, 'rgba(218, 178, 102, 0.08)');
  const m = isWide ? 44 : 54;
  const inner = m + 12;

  ctx.save();
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(m, m, W - m * 2, H - m * 2);

  ctx.strokeStyle = 'rgba(218, 178, 102, 0.16)';
  ctx.lineWidth = 1;
  ctx.strokeRect(inner, inner, W - inner * 2, H - inner * 2);

  // Corner Art Deco gold diamonds
  ctx.fillStyle = theme.accent;
  const corners: [number, number][] = [
    [m, m],
    [W - m, m],
    [m, H - m],
    [W - m, H - m],
  ];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx + 6, cy);
    ctx.lineTo(cx, cy + 6);
    ctx.lineTo(cx - 6, cy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const padX = inner + (isWide ? 76 : 62);
  return {
    left: padX,
    right: W - padX,
    top: inner + (isWide ? 62 : 82),
    bottom: H - inner - (isWide ? 60 : 78),
    width: W - padX * 2,
    defaultCenter: true,
    quoteStyle: showDecorMark ? 'serif' : 'none',
    kickerY: inner + 42,
    footerRuleYOffset: 28,
  };
}

/** 6. 苹果发布会：顶部聚光灯锥形光束、暗夜曜石玻璃卡与高光细边。 */
export function drawSpotlightCardStage(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  theme: PosterTheme,
  isWide: boolean,
  showDecorMark: boolean,
  paperStack: boolean,
  radiusPreset: CardRadiusPreset = 'theme',
  cardElevation: CardElevation = 'deep',
): ContentFrame {
  // Overhead stage spotlight glow
  ctx.save();
  const beam = ctx.createRadialGradient(W * 0.5, -H * 0.05, 10, W * 0.5, H * 0.18, Math.max(W, H) * 0.72);
  beam.addColorStop(0, 'rgba(139, 92, 246, 0.24)');
  beam.addColorStop(0.45, 'rgba(56, 189, 248, 0.09)');
  beam.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = beam;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  const inset = isWide ? 48 : 56;
  const cardW = W - inset * 2;
  const cardH = H - inset * 2;
  const radius = cardRadiusFromPreset(radiusPreset, 26);

  if (paperStack) {
    drawStackedPaperUnderlay(ctx, inset, inset, cardW, cardH, radius, true);
  }
  drawCardElevationFill(
    ctx,
    () => roundedRect(ctx, inset, inset, cardW, cardH, radius),
    theme.surface ?? '#141720',
    true,
    cardElevation,
  );
  drawGlassSpecularBorder(ctx, inset, inset, cardW, cardH, radius, true);

  // Center luminous keynote pill beam at top of card
  ctx.save();
  const pillW = 64;
  ctx.fillStyle = theme.accent;
  roundedRect(ctx, W / 2 - pillW / 2, inset + 26, pillW, 5, 3);
  ctx.fill();
  ctx.restore();

  const padX = inset + (isWide ? 82 : 68);
  return {
    left: padX,
    right: W - padX,
    top: inset + (isWide ? 74 : 92),
    bottom: H - inset - (isWide ? 60 : 76),
    width: W - padX * 2,
    defaultCenter: true,
    quoteStyle: showDecorMark ? 'dot' : 'none',
    kickerY: inset + 54,
    footerRuleYOffset: 26,
    cardRect: { x: inset, y: inset, w: cardW, h: cardH, radius },
  };
}
