/**
 * [INPUT]: depends on rgbToHex from ./color
 * [OUTPUT]: exports ExtractedPalette, extractPaletteFromPixels, extractPaletteFromImage
 * [POS]: pure image color quantization helper inside core/ for photo-to-gradient mood extraction
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { getRelativeLuminance, rgbToHex } from './color';
import { deriveSilkPaletteFromHex } from './silkBackdrop';

export interface ExtractedPalette {
  dominantHex: string;
  secondaryHex: string;
  accentHex: string;
  meshColors: [string, string, string];
  silk?: {
    colorA: string;
    colorB: string;
    colorC: string;
    dark: boolean;
  };
}

interface ColorBucket {
  count: number;
  sumR: number;
  sumG: number;
  sumB: number;
}

function colorDistance(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number },
): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function getSaturation(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  if (max === 0) return 0;
  return (max - min) / max;
}

export function extractPaletteFromPixels(rgba: Uint8ClampedArray): ExtractedPalette {
  const buckets = new Map<number, ColorBucket>();

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const a = rgba[i + 3]!;
    if (a < 128) continue;
    const r = rgba[i]!;
    const g = rgba[i + 1]!;
    const b = rgba[i + 2]!;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
      existing.sumR += r;
      existing.sumG += g;
      existing.sumB += b;
    } else {
      buckets.set(key, { count: 1, sumR: r, sumG: g, sumB: b });
    }
  }

  if (buckets.size === 0) {
    return {
      dominantHex: '#EFE7D8',
      secondaryHex: '#D8C7B2',
      accentHex: '#C94A29',
      meshColors: ['#EFE7D8', '#D8C7B2', '#C94A29'],
    };
  }

  const swatches = [...buckets.values()]
    .map((b) => {
      const r = b.sumR / b.count;
      const g = b.sumG / b.count;
      const bl = b.sumB / b.count;
      return {
        count: b.count,
        r,
        g,
        b: bl,
        sat: getSaturation(r, g, bl),
        hex: rgbToHex(r, g, bl),
      };
    })
    .sort((a, b) => b.count - a.count);

  const dominant = swatches[0]!;
  const secondary =
    swatches.find((s) => colorDistance(s, dominant) >= 55) ??
    swatches[1] ?? {
      ...dominant,
      r: Math.max(0, Math.min(255, dominant.r + (dominant.r > 128 ? -28 : 28))),
      g: Math.max(0, Math.min(255, dominant.g + (dominant.g > 128 ? -24 : 24))),
      b: Math.max(0, Math.min(255, dominant.b + (dominant.b > 128 ? -20 : 20))),
      hex: rgbToHex(
        dominant.r + (dominant.r > 128 ? -28 : 28),
        dominant.g + (dominant.g > 128 ? -24 : 24),
        dominant.b + (dominant.b > 128 ? -20 : 20),
      ),
    };

  const accentCandidates = swatches
    .filter((s) => colorDistance(s, dominant) >= 45)
    .sort((a, b) => b.sat * Math.sqrt(b.count) - a.sat * Math.sqrt(a.count));
  const accent = accentCandidates[0] ?? secondary;

  const imageIsLight = getRelativeLuminance(dominant.hex) >= 0.42;
  const silk = deriveSilkPaletteFromHex(accent.hex, imageIsLight);

  return {
    dominantHex: dominant.hex,
    secondaryHex: secondary.hex,
    accentHex: accent.hex,
    meshColors: [dominant.hex, secondary.hex, accent.hex],
    silk,
  };
}

export function extractPaletteFromImage(img: HTMLImageElement): ExtractedPalette {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return extractPaletteFromPixels(new Uint8ClampedArray());
  }
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;
  return extractPaletteFromPixels(data);
}
