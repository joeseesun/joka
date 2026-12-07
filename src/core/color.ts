/**
 * [INPUT]: depends on CardSurfaceStyle, PosterTheme and ResolvedBackground from ./types
 * [OUTPUT]: exports normalizeHex, hexToRgb, rgbToHex, hexToHsv, hsvToHex, getRelativeLuminance, getContrastRatio, computeLinearGradientCoords, getRepresentativeBgHex, isBackgroundDark, resolveEffectiveTheme, resolveCardSurfaceTheme
 * [POS]: pure color math, gradient geometry, and contrast-adaptive theme resolution inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { CardSurfaceStyle, PosterTheme, ResolvedBackground } from './types';

const DARK_LUMINANCE_THRESHOLD = 0.34;

export function normalizeHex(raw: string): string | null {
  const trimmed = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
    const expanded = trimmed
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toUpperCase()}`;
  }
  return null;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex) ?? '#000000';
  const n = parseInt(norm.slice(1), 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const { r, g, b } = hexToRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d > 0) {
    if (max === rn) {
      h = ((gn - bn) / d) % 6;
    } else if (max === gn) {
      h = (bn - rn) / d + 2;
    } else {
      h = (rn - gn) / d + 4;
    }
    h *= 60;
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h: h >= 360 ? 0 : h, s, v };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const val = Math.max(0, Math.min(1, v));

  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hue < 60) {
    r1 = c;
    g1 = x;
  } else if (hue < 120) {
    r1 = x;
    g1 = c;
  } else if (hue < 180) {
    g1 = c;
    b1 = x;
  } else if (hue < 240) {
    g1 = x;
    b1 = c;
  } else if (hue < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return rgbToHex((r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255);
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function computeLinearGradientCoords(
  w: number,
  h: number,
  angleDeg: number,
): { x0: number; y0: number; x1: number; y1: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const halfLen = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
  const cx = w / 2;
  const cy = h / 2;
  return {
    x0: cx - dx * halfLen,
    y0: cy - dy * halfLen,
    x1: cx + dx * halfLen,
    y1: cy + dy * halfLen,
  };
}

function blendRgbHex(hexA: string, hexB: string): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex((a.r + b.r) / 2, (a.g + b.g) / 2, (a.b + b.b) / 2);
}

export function getRepresentativeBgHex(bg: ResolvedBackground): string {
  if (bg.kind === 'solid') {
    return normalizeHex(bg.color) ?? '#FFFFFF';
  }
  if (bg.kind === 'gradient') {
    if (bg.via) return normalizeHex(bg.via) ?? '#FFFFFF';
    return blendRgbHex(bg.from, bg.to);
  }
  if (bg.kind === 'silk') {
    return normalizeHex(bg.colorB) ?? '#1E1B4B';
  }
  return normalizeHex(bg.bg) ?? '#FFFFFF';
}

export function isBackgroundDark(bg: ResolvedBackground): boolean {
  if (bg.kind === 'solid') {
    return getRelativeLuminance(bg.color) < DARK_LUMINANCE_THRESHOLD;
  }
  if (bg.kind === 'gradient') {
    const lFrom = getRelativeLuminance(bg.from);
    const lTo = getRelativeLuminance(bg.to);
    const avg = bg.via
      ? lFrom * 0.3 + getRelativeLuminance(bg.via) * 0.4 + lTo * 0.3
      : (lFrom + lTo) * 0.5;
    return avg < DARK_LUMINANCE_THRESHOLD;
  }
  if (bg.kind === 'silk') {
    return bg.dark;
  }
  if (bg.kind === 'scene') {
    return Boolean(bg.dark) || getRelativeLuminance(bg.bg) < DARK_LUMINANCE_THRESHOLD;
  }
  if (typeof bg.dark === 'boolean') return bg.dark;
  const samples = [bg.bg, ...bg.meshColors];
  const avg =
    samples.reduce((sum, hex) => sum + getRelativeLuminance(hex), 0) /
    samples.length;
  return avg < DARK_LUMINANCE_THRESHOLD;
}

export function resolveEffectiveTheme(
  theme: PosterTheme,
  bg: ResolvedBackground | null,
): PosterTheme {
  if (!bg || theme.surface) return theme;

  const bgIsDark = isBackgroundDark(bg);
  const sampleHex = getRepresentativeBgHex(bg);

  if (bgIsDark === Boolean(theme.dark)) {
    const accentNorm = normalizeHex(theme.accent);
    if (accentNorm && getContrastRatio(accentNorm, sampleHex) < 2.6) {
      return {
        ...theme,
        accent: bgIsDark ? '#E5B869' : '#B8432A',
      };
    }
    return theme;
  }

  const accentNorm = normalizeHex(theme.accent);
  const accentOk = accentNorm ? getContrastRatio(accentNorm, sampleHex) >= 3.2 : false;

  if (bgIsDark) {
    return {
      ...theme,
      dark: true,
      ink: '#F5F4F0',
      soft: '#CBC9C2',
      muted: '#94928B',
      rule: 'rgba(255, 255, 255, 0.18)',
      highlightBg: 'rgba(242, 198, 109, 0.28)',
      highlightTextColor: undefined,
      accent: accentOk ? theme.accent : '#E5B869',
    };
  }

  return {
    ...theme,
    dark: false,
    ink: '#171716',
    soft: '#4D4C48',
    muted: '#87857F',
    rule: 'rgba(23, 23, 22, 0.14)',
    highlightBg: 'rgba(245, 158, 11, 0.24)',
    highlightTextColor: undefined,
    accent: accentOk ? theme.accent : '#B8432A',
  };
}

export function resolveCardSurfaceTheme(
  theme: PosterTheme,
  cardSurface: CardSurfaceStyle = 'theme',
  accentOverride?: string,
  inkOverride?: string,
): PosterTheme {
  let next = theme;

  if (theme.surface && cardSurface !== 'theme') {
    if (cardSurface === 'pure-white') {
      next = {
        ...next,
        surface: '#FFFFFF',
        ink: '#141413',
        soft: '#52524E',
        muted: '#9A9993',
        rule: '#E7E4DC',
        highlightBg: 'rgba(250, 204, 21, 0.34)',
        highlightTextColor: undefined,
      };
    } else if (cardSurface === 'warm-paper') {
      next = {
        ...next,
        surface: '#FAF6EC',
        ink: '#211E1A',
        soft: '#5E564C',
        muted: '#968B7E',
        rule: '#E6DEC9',
        highlightBg: 'rgba(245, 158, 11, 0.28)',
        highlightTextColor: undefined,
      };
    } else if (cardSurface === 'frosted') {
      next = {
        ...next,
        surface: 'rgba(255, 255, 255, 0.78)',
        ink: '#17171A',
        soft: '#4E4C57',
        muted: '#888494',
        rule: 'rgba(23, 23, 26, 0.11)',
        highlightBg: 'rgba(251, 146, 60, 0.28)',
        highlightTextColor: undefined,
      };
    } else if (cardSurface === 'obsidian') {
      const accentNorm = normalizeHex(next.accent);
      const safeAccent =
        accentNorm && getContrastRatio(accentNorm, '#12141B') >= 3.0
          ? next.accent
          : '#E2A856';
      next = {
        ...next,
        surface: 'rgba(18, 20, 27, 0.90)',
        ink: '#F4F4F0',
        soft: '#C5C7D0',
        muted: '#7B8090',
        rule: 'rgba(255, 255, 255, 0.14)',
        highlightBg: 'rgba(226, 168, 86, 0.30)',
        highlightTextColor: undefined,
        accent: safeAccent,
      };
    }
  }

  const normAccent = accentOverride ? normalizeHex(accentOverride) : null;
  if (normAccent) {
    const { r, g, b } = hexToRgb(normAccent);
    next = {
      ...next,
      accent: normAccent,
      highlightBg: `rgba(${r}, ${g}, ${b}, 0.24)`,
      highlightTextColor: undefined,
    };
  }

  const normInk = inkOverride ? normalizeHex(inkOverride) : null;
  if (normInk) {
    const { r, g, b } = hexToRgb(normInk);
    next = {
      ...next,
      ink: normInk,
      soft: `rgba(${r}, ${g}, ${b}, 0.74)`,
      muted: `rgba(${r}, ${g}, ${b}, 0.50)`,
    };
  }

  return next;
}
