/**
 * [INPUT]: depends on PhotoFilterKind from ./types and hexToRgb from ./color
 * [OUTPUT]: exports applyDitherToImageData, getFilteredPhotoSource
 * [POS]: zero-dependency Ditherpunk (Atkinson 1984 Mac / Floyd-Steinberg archival / Risograph 2-color spot ink) pixel filter with LRU offscreen canvas cache inside core/ (O42)
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { PhotoFilterKind } from './types';
import { hexToRgb } from './color';

const ditherCache = new Map<string, HTMLCanvasElement>();
const MAX_DITHER_CACHE = 10;

/**
 * Pure pixel error-diffusion processor (works in both Browser ImageData and Node Vitest unit tests):
 * - 'atkinson': classic 1984 Apple Macintosh 1-bit dithering (spreads 6/8 of error for crisp high contrast)
 * - 'floyd': classic Floyd-Steinberg error diffusion (rich archival bookplate monochrome)
 * - 'risograph': 2-color Risograph spot-ink duotone dithering (paper + accent + deep ink)
 */
export function applyDitherToImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  filter: Exclude<PhotoFilterKind, 'none'>,
  inkHex: string,
  paperHex: string,
  accentHex: string,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  const lum = new Float32Array(width * height);

  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    // Slight contrast lift before dithering for punchy editorial legibility
    const gray = 0.299 * data[o]! + 0.587 * data[o + 1]! + 0.114 * data[o + 2]!;
    lum[i] = Math.max(0, Math.min(255, (gray - 128) * 1.14 + 128));
  }

  const ink = hexToRgb(inkHex);
  const paper = hexToRgb(paperHex);
  const accent = hexToRgb(accentHex);

  const distribute = (nx: number, ny: number, delta: number) => {
    if (nx < 0 || nx >= width || ny < 0 || ny >= height) return;
    const idx = ny * width + nx;
    lum[idx] = Math.max(0, Math.min(255, lum[idx]! + delta));
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const oldVal = lum[idx]!;
      const o = idx * 4;

      let quant = 255;
      let r = paper.r;
      let g = paper.g;
      let b = paper.b;

      if (filter === 'risograph') {
        // 3-level Risograph spot ink: dark ink (0), accent spot ink (128), paper (255)
        if (oldVal < 92) {
          quant = 0;
          r = ink.r;
          g = ink.g;
          b = ink.b;
        } else if (oldVal < 178) {
          quant = 135;
          r = accent.r;
          g = accent.g;
          b = accent.b;
        } else {
          quant = 255;
          r = paper.r;
          g = paper.g;
          b = paper.b;
        }
      } else {
        if (oldVal < 128) {
          quant = 0;
          r = ink.r;
          g = ink.g;
          b = ink.b;
        } else {
          quant = 255;
          r = paper.r;
          g = paper.g;
          b = paper.b;
        }
      }

      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
      out[o + 3] = data[o + 3]!;

      const err = oldVal - quant;
      if (filter === 'atkinson') {
        const e = err / 8;
        distribute(x + 1, y, e);
        distribute(x + 2, y, e);
        distribute(x - 1, y + 1, e);
        distribute(x, y + 1, e);
        distribute(x + 1, y + 1, e);
        distribute(x, y + 2, e);
      } else {
        distribute(x + 1, y, (err * 7) / 16);
        distribute(x - 1, y + 1, (err * 3) / 16);
        distribute(x, y + 1, (err * 5) / 16);
        distribute(x + 1, y + 1, (err * 1) / 16);
      }
    }
  }

  return out;
}

/**
 * Produces a cached dithered offscreen canvas from an HTMLImageElement for crisp editorial pixel look.
 * Uses a 420px max edge so pixel grain stays authentic and renders in <4ms.
 */
export function getFilteredPhotoSource(
  img: HTMLImageElement,
  filter: PhotoFilterKind | undefined,
  inkHex: string,
  paperHex: string,
  accentHex: string,
): CanvasImageSource {
  if (!filter || filter === 'none' || typeof document === 'undefined') {
    return img;
  }
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (natW <= 0 || natH <= 0) return img;

  const key = `${img.src.slice(0, 80)}:${natW}x${natH}:${filter}:${inkHex}:${paperHex}:${accentHex}`;
  const cached = ditherCache.get(key);
  if (cached) return cached;

  const maxDim = filter === 'atkinson' ? 380 : 440;
  const scale = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(16, Math.round(natW * scale));
  const h = Math.max(16, Math.round(natH * scale));

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  if (!octx) return img;

  try {
    octx.drawImage(img, 0, 0, w, h);
    const src = octx.getImageData(0, 0, w, h);
    const dithered = applyDitherToImageData(
      src.data,
      w,
      h,
      filter,
      inkHex,
      paperHex,
      accentHex,
    );
    src.data.set(dithered);
    octx.putImageData(src, 0, 0);
  } catch {
    return img;
  }

  if (ditherCache.size >= MAX_DITHER_CACHE) {
    const oldest = ditherCache.keys().next().value;
    if (oldest) ditherCache.delete(oldest);
  }
  ditherCache.set(key, off);
  return off;
}
