/**
 * [INPUT]: depends on LightOverlayKind, PaperTextureKind, and SealStyle from ./types
 * [OUTPUT]: exports createPaperNoisePattern, createDotGridPattern, drawPaperTexture, drawAuraMeshBackground, drawInkWashCorner, drawBookSpineShadow, drawRadialVignette, drawCornerCrosses, drawCornerBrackets, drawHollowSealMark, drawSealStamp, drawLightOverlay, drawGlassSpecularBorder, drawCoverImage
 * [POS]: procedural texture, paper grain, tactile shadow, light overlay, seal stamp, and geometric ornament helper inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { LightOverlayKind, PaperTextureKind, SealStyle } from './types';
import { resolvePosterDate } from './dateFormat';

const noisePatternCache = new Map<string, CanvasPattern>();
const dotPatternCache = new Map<string, CanvasPattern>();
const texturePatternCache = new Map<string, CanvasPattern>();

/** Generates a subtle procedural paper/film grain pattern without external image requests. */
export function createPaperNoisePattern(
  ctx: CanvasRenderingContext2D,
  dark = false,
  alpha = 0.032,
): CanvasPattern | null {
  const key = `${dark ? 'd' : 'l'}:${alpha}`;
  const cached = noisePatternCache.get(key);
  if (cached) return cached;

  const tile = document.createElement('canvas');
  tile.width = 160;
  tile.height = 160;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  const img = tctx.createImageData(160, 160);
  const data = img.data;
  let seed = 42197;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < data.length; i += 4) {
    const v = nextRand();
    if (v > 0.54) {
      const shade = dark ? 255 : 22;
      data[i] = shade;
      data[i + 1] = shade - 3;
      data[i + 2] = shade - 6;
      data[i + 3] = Math.round((v - 0.54) * 2.15 * alpha * 255);
    } else {
      data[i + 3] = 0;
    }
  }
  tctx.putImageData(img, 0, 0);

  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) noisePatternCache.set(key, pattern);
  return pattern;
}

/** Generates a fine architectural dot-grid pattern for notebook layouts. */
export function createDotGridPattern(
  ctx: CanvasRenderingContext2D,
  color = 'rgba(47, 93, 138, 0.14)',
  spacing = 32,
): CanvasPattern | null {
  const key = `${color}:${spacing}`;
  const cached = dotPatternCache.get(key);
  if (cached) return cached;

  const tile = document.createElement('canvas');
  tile.width = spacing;
  tile.height = spacing;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  tctx.fillStyle = color;
  tctx.beginPath();
  tctx.arc(spacing / 2, spacing / 2, 1.35, 0, Math.PI * 2);
  tctx.fill();

  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) dotPatternCache.set(key, pattern);
  return pattern;
}

/** Draws selectable procedural paper textures (cotton fibers, linen weave, architectural grid, halftone). */
export function drawPaperTexture(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: PaperTextureKind,
  dark = false,
): void {
  if (kind === 'auto' || kind === 'none') return;
  const key = `${kind}:${dark ? 'd' : 'l'}`;
  let pattern = texturePatternCache.get(key);

  if (!pattern) {
    const tile = document.createElement('canvas');
    const size = kind === 'grid' ? 36 : kind === 'halftone' ? 20 : 120;
    tile.width = size;
    tile.height = size;
    const tctx = tile.getContext('2d');
    if (!tctx) return;

    const ink = dark ? '255, 255, 255' : '28, 25, 21';

    if (kind === 'cotton') {
      let seed = 13379;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      tctx.strokeStyle = `rgba(${ink}, ${dark ? 0.045 : 0.038})`;
      tctx.lineWidth = 0.8;
      for (let i = 0; i < 42; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const len = 8 + rand() * 14;
        const angle = rand() * Math.PI * 2;
        tctx.beginPath();
        tctx.moveTo(x, y);
        tctx.quadraticCurveTo(
          x + Math.cos(angle + 0.5) * len * 0.5,
          y + Math.sin(angle + 0.5) * len * 0.5,
          x + Math.cos(angle) * len,
          y + Math.sin(angle) * len,
        );
        tctx.stroke();
      }
    } else if (kind === 'linen') {
      tctx.strokeStyle = `rgba(${ink}, ${dark ? 0.038 : 0.032})`;
      tctx.lineWidth = 1;
      for (let p = 0; p < size; p += 6) {
        tctx.beginPath();
        tctx.moveTo(p, 0);
        tctx.lineTo(p, size);
        tctx.moveTo(0, p);
        tctx.lineTo(size, p);
        tctx.stroke();
      }
    } else if (kind === 'grid') {
      tctx.strokeStyle = `rgba(${ink}, ${dark ? 0.055 : 0.048})`;
      tctx.lineWidth = 1;
      tctx.beginPath();
      tctx.moveTo(size - 0.5, 0);
      tctx.lineTo(size - 0.5, size);
      tctx.moveTo(0, size - 0.5);
      tctx.lineTo(size, size - 0.5);
      tctx.stroke();
    } else if (kind === 'halftone') {
      tctx.fillStyle = `rgba(${ink}, ${dark ? 0.055 : 0.045})`;
      tctx.beginPath();
      tctx.arc(size * 0.25, size * 0.25, 1.3, 0, Math.PI * 2);
      tctx.arc(size * 0.75, size * 0.75, 1.3, 0, Math.PI * 2);
      tctx.fill();
    }

    const created = ctx.createPattern(tile, 'repeat');
    if (!created) return;
    texturePatternCache.set(key, created);
    pattern = created;
  }

  ctx.save();
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Draws multi-center radial aurora mesh blobs with subtle film dither to avoid banding. */
export function drawAuraMeshBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseBg: string,
  meshColors: [string, string, string],
  dark = false,
): void {
  ctx.fillStyle = baseBg;
  ctx.fillRect(0, 0, w, h);

  const blobs: [number, number, number, string][] = [
    [w * 0.14, h * 0.16, Math.max(w, h) * 0.62, meshColors[0]],
    [w * 0.86, h * 0.24, Math.max(w, h) * 0.56, meshColors[1]],
    [w * 0.48, h * 0.88, Math.max(w, h) * 0.66, meshColors[2]],
  ];

  for (const [cx, cy, radius, color] of blobs) {
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = dark ? 0.55 : 0.9;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  const grain = createPaperNoisePattern(ctx, dark, dark ? 0.032 : 0.02);
  if (grain) {
    ctx.save();
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

/** Draws faint sumi-ink atmospheric wash gradients in opposite corners for washi paper. */
export function drawInkWashCorner(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  const topRight = ctx.createRadialGradient(
    w * 0.94,
    h * 0.06,
    8,
    w * 0.94,
    h * 0.06,
    w * 0.56,
  );
  topRight.addColorStop(0, 'rgba(40, 37, 32, 0.07)');
  topRight.addColorStop(0.5, 'rgba(40, 37, 32, 0.022)');
  topRight.addColorStop(1, 'rgba(40, 37, 32, 0)');
  ctx.fillStyle = topRight;
  ctx.fillRect(0, 0, w, h);

  const bottomLeft = ctx.createRadialGradient(
    w * 0.04,
    h * 0.95,
    8,
    w * 0.04,
    h * 0.95,
    w * 0.46,
  );
  bottomLeft.addColorStop(0, 'rgba(40, 37, 32, 0.055)');
  bottomLeft.addColorStop(1, 'rgba(40, 37, 32, 0)');
  ctx.fillStyle = bottomLeft;
  ctx.fillRect(0, 0, w, h);
}

/** Draws a tactile left-edge book gutter/spine shadow for hardcover book-page aesthetics. */
export function drawBookSpineShadow(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  const spine = ctx.createLinearGradient(0, 0, Math.min(84, w * 0.08), 0);
  spine.addColorStop(0, 'rgba(60, 48, 34, 0.12)');
  spine.addColorStop(0.32, 'rgba(60, 48, 34, 0.04)');
  spine.addColorStop(1, 'rgba(60, 48, 34, 0)');
  ctx.fillStyle = spine;
  ctx.fillRect(0, 0, Math.min(84, w * 0.08), h);
}

/** Draws an atmospheric spotlight & edge vignette for obsidian and cinema themes. */
export function drawRadialVignette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  glowColor = 'rgba(255, 255, 255, 0.045)',
): void {
  const spot = ctx.createRadialGradient(
    w * 0.5,
    h * 0.28,
    0,
    w * 0.5,
    h * 0.28,
    Math.max(w, h) * 0.72,
  );
  spot.addColorStop(0, glowColor);
  spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);
}

/** Draws delicate Swiss international-style corner registration crosshairs. */
export function drawCornerCrosses(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  arm = 11,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  const pts: [number, number][] = [
    [x, y],
    [x + w, y],
    [x, y + h],
    [x + w, y + h],
  ];
  for (const [cx, cy] of pts) {
    ctx.beginPath();
    ctx.moveTo(cx - arm, cy);
    ctx.lineTo(cx + arm, cy);
    ctx.moveTo(cx, cy - arm);
    ctx.lineTo(cx, cy + arm);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws refined L-shaped corner brackets for framed editorial themes. */
export function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  len = 26,
  lineWidth = 3,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  const corners: [number, number, number, number][] = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * len, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * len);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws a pure geometric vermilion seal-style ornament without any brand text. */
export function drawHollowSealMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, size, size, 5);
  else ctx.rect(x, y, size, size);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.globalAlpha = 0.85;
  const inner = size * 0.28;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x + inner, y + inner, size - inner * 2, size - inner * 2, 2);
  else ctx.rect(x + inner, y + inner, size - inner * 2, size - inner * 2);
  ctx.fill();
  ctx.restore();
}

/** Draws a classical 1–4 character square seal stamp (朱文/白文) or falls back to hollow mark. */
export function drawSealStamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  sealText: string,
  sealStyle: SealStyle,
  fontStack: string,
): void {
  const chars = [...sealText.trim()].slice(0, 4);
  if (chars.length === 0) {
    drawHollowSealMark(ctx, x, y, size, color);
    return;
  }

  ctx.save();
  const radius = Math.max(4, size * 0.14);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, size, size, radius);
  else ctx.rect(x, y, size, size);

  if (sealStyle === 'baiwen') {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.9;
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.8, size * 0.065);
    ctx.globalAlpha = 0.88;
    ctx.stroke();
  }

  ctx.fillStyle = sealStyle === 'baiwen' ? '#FAF6EE' : color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (chars.length === 1) {
    ctx.font = `700 ${Math.round(size * 0.56)}px ${fontStack}`;
    ctx.fillText(chars[0]!, x + size / 2, y + size / 2 + 1);
  } else if (chars.length === 2) {
    ctx.font = `700 ${Math.round(size * 0.37)}px ${fontStack}`;
    ctx.fillText(chars[0]!, x + size / 2, y + size * 0.31);
    ctx.fillText(chars[1]!, x + size / 2, y + size * 0.7);
  } else {
    ctx.font = `700 ${Math.round(size * 0.34)}px ${fontStack}`;
    const rightX = x + size * 0.69;
    const leftX = x + size * 0.31;
    const topY = y + size * 0.32;
    const botY = y + size * 0.7;
    ctx.fillText(chars[0]!, rightX, topY);
    ctx.fillText(chars[1]!, rightX, botY);
    if (chars.length === 3) {
      ctx.fillText(chars[2]!, leftX, y + size * 0.51);
    } else {
      ctx.fillText(chars[2]!, leftX, topY);
      ctx.fillText(chars[3]!, leftX, botY);
    }
  }
  ctx.restore();
}

/** Draws diagonal specular glass rim for frosted aurora cards. */
export function drawGlassSpecularBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  dark: boolean,
): void {
  ctx.save();
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  if (dark) {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
    grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.07)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.18)');
  } else {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.4)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.8)');
  }
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, radius);
  else ctx.rect(x, y, w, h);
  ctx.stroke();
  ctx.restore();
}

/** Draws subtle photographic light/shadow overlays (blinds, dappled leaves, light leak, paper fold). */
export function drawLightOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: LightOverlayKind,
  dark = false,
  customDate?: string,
): void {
  if (kind === 'none') return;
  ctx.save();

  if (kind === 'blinds') {
    // Soft localized upper-corner warm window light shafts (clean center, never muddy gray stripes)
    const fade = ctx.createRadialGradient(w * 0.18, h * 0.08, 0, w * 0.24, h * 0.14, Math.max(w, h) * 0.62);
    fade.addColorStop(0, dark ? 'rgba(255, 245, 224, 0.10)' : 'rgba(255, 252, 242, 0.42)');
    fade.addColorStop(0.55, dark ? 'rgba(255, 245, 224, 0.04)' : 'rgba(255, 250, 236, 0.16)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.save();
    ctx.translate(w * 0.35, h * 0.18);
    ctx.rotate(-0.46);
    const beamStep = Math.max(120, Math.round(Math.min(w, h) * 0.16));
    const span = Math.max(w, h) * 1.1;
    for (let offset = -span * 0.45; offset < span * 0.35; offset += beamStep) {
      const shaft = ctx.createLinearGradient(0, offset, 0, offset + beamStep * 0.72);
      shaft.addColorStop(0, 'rgba(255, 255, 255, 0)');
      shaft.addColorStop(0.45, dark ? 'rgba(255, 246, 228, 0.055)' : 'rgba(255, 252, 240, 0.28)');
      shaft.addColorStop(0.7, dark ? 'rgba(255, 246, 228, 0.03)' : 'rgba(255, 252, 240, 0.14)');
      shaft.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = shaft;
      ctx.fillRect(-span * 0.6, offset, span * 1.2, beamStep * 0.72);
    }
    ctx.restore();
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
  } else if (kind === 'dappled') {
    const spots: [number, number, number, string][] = [
      [w * 0.82, h * 0.16, Math.max(w, h) * 0.28, dark ? 'rgba(255,244,214,0.07)' : 'rgba(255,250,234,0.28)'],
      [w * 0.68, h * 0.28, Math.max(w, h) * 0.18, dark ? 'rgba(255,244,214,0.05)' : 'rgba(255,250,234,0.20)'],
      [w * 0.16, h * 0.78, Math.max(w, h) * 0.32, dark ? 'rgba(0,0,0,0.22)' : 'rgba(30,24,18,0.065)'],
      [w * 0.3, h * 0.88, Math.max(w, h) * 0.2, dark ? 'rgba(0,0,0,0.18)' : 'rgba(30,24,18,0.05)'],
    ];
    for (const [cx, cy, r, col] of spots) {
      const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      grad.addColorStop(0, col);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
  } else if (kind === 'leak') {
    const warm = ctx.createRadialGradient(w * 0.06, h * 0.14, 0, w * 0.06, h * 0.14, Math.max(w, h) * 0.65);
    warm.addColorStop(0, dark ? 'rgba(251, 146, 60, 0.18)' : 'rgba(251, 146, 60, 0.15)');
    warm.addColorStop(0.45, dark ? 'rgba(244, 63, 94, 0.08)' : 'rgba(251, 191, 36, 0.07)');
    warm.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, w, h);

    const amber = ctx.createRadialGradient(w * 0.94, h * 0.88, 0, w * 0.94, h * 0.88, Math.max(w, h) * 0.48);
    amber.addColorStop(0, dark ? 'rgba(245, 158, 11, 0.12)' : 'rgba(244, 114, 182, 0.09)');
    amber.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = amber;
    ctx.fillRect(0, 0, w, h);
  } else if (kind === 'paper-fold') {
    const cy = Math.round(h * 0.5);
    const foldH = ctx.createLinearGradient(0, cy - 10, 0, cy + 10);
    foldH.addColorStop(0, 'rgba(0,0,0,0)');
    foldH.addColorStop(0.46, dark ? 'rgba(0,0,0,0.22)' : 'rgba(30,24,18,0.06)');
    foldH.addColorStop(0.5, dark ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.45)');
    foldH.addColorStop(0.56, dark ? 'rgba(0,0,0,0.12)' : 'rgba(30,24,18,0.03)');
    foldH.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = foldH;
    ctx.fillRect(0, cy - 10, w, 20);
  } else if (kind === 'prism') {
    const px = w * 0.78;
    const py = h * 0.14;
    const r = Math.max(w, h) * 0.42;
    const bands: [number, number, string][] = [
      [0.02, 0.01, dark ? 'rgba(125, 211, 252, 0.14)' : 'rgba(56, 189, 248, 0.16)'],
      [0.08, -0.02, dark ? 'rgba(244, 114, 182, 0.12)' : 'rgba(244, 114, 182, 0.14)'],
      [-0.04, 0.05, dark ? 'rgba(253, 224, 71, 0.10)' : 'rgba(251, 191, 36, 0.13)'],
    ];
    for (const [ox, oy, col] of bands) {
      const grad = ctx.createRadialGradient(px + w * ox, py + h * oy, 0, px + w * ox, py + h * oy, r);
      grad.addColorStop(0, col);
      grad.addColorStop(0.6, col.replace(/[\d.]+\)$/, '0.03)'));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
  } else if (kind === 'film-date') {
    // Subtle 35mm dark edge sprocket holes + quartz orange date stamp
    const edgeW = Math.max(20, Math.round(w * 0.024));
    ctx.fillStyle = dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(20, 18, 16, 0.08)';
    for (let y = 36; y < h - 36; y += 54) {
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(10, y, edgeW * 0.6, 22, 3);
        ctx.roundRect(w - 10 - edgeW * 0.6, y, edgeW * 0.6, 22, 3);
        ctx.fill();
      }
    }
    const now = resolvePosterDate(customDate);
    const stamp = `'${String(now.getFullYear()).slice(-2)} ${String(now.getMonth() + 1).padStart(2, '0')} ${String(now.getDate()).padStart(2, '0')}`;
    ctx.font = '700 20px "Courier New", Courier, monospace';
    ctx.textAlign = 'right';
    ctx.shadowColor = 'rgba(249, 115, 22, 0.65)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = 'rgba(251, 146, 60, 0.88)';
    ctx.fillText(stamp, w - 46, h - 32);
  }

  ctx.restore();
}

/** Draws an image cover-cropped inside a rounded rectangle with normalized focal point (0..1). */
export function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 0,
  focalX = 0.5,
  focalY = 0.5,
): void {
  const iw = ('naturalWidth' in img ? img.naturalWidth : img.width) || img.width || 1;
  const ih = ('naturalHeight' in img ? img.naturalHeight : img.height) || img.height || 1;
  const scale = Math.max(w / iw, h / ih);
  const drawW = iw * scale;
  const drawH = ih * scale;
  const fx = Math.max(0, Math.min(1, Number.isFinite(focalX) ? focalX : 0.5));
  const fy = Math.max(0, Math.min(1, Number.isFinite(focalY) ? focalY : 0.5));
  const dx = x + (w - drawW) * fx;
  const dy = y + (h - drawH) * fy;

  ctx.save();
  ctx.beginPath();
  if (radius > 0 && ctx.roundRect) ctx.roundRect(x, y, w, h, radius);
  else ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}
