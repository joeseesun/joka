/**
 * [INPUT]: depends on vitest, core color/themes helpers, and lib/storage mergePrefs
 * [OUTPUT]: unit tests verifying color math, gradient geometry, preset catalog invariants, preference migration, and contrast-adaptive theme resolution
 * [POS]: background color & gradient test suite inside tests/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { describe, expect, it } from 'vitest';
import {
  computeLinearGradientCoords,
  getContrastRatio,
  getRelativeLuminance,
  hexToHsv,
  hsvToHex,
  isBackgroundDark,
  normalizeHex,
  resolveEffectiveTheme,
} from '../src/core/color';
import {
  AMBIENT_GRADIENTS,
  DEFAULT_BACKGROUND,
  DEFAULT_TYPOGRAPHY,
  GRADIENT_BACKGROUNDS,
  POSTER_THEMES,
  SCENE_BACKGROUNDS,
  SOLID_BACKGROUNDS,
  resolvePosterBackground,
} from '../src/core/themes';
import {
  CURATED_LOOKBOOK_SHOWCASE,
  generateLookbookBatch,
} from '../src/core/lookbookGenerator';
import { decodeRecipeCode, encodeRecipeCode } from '../src/core/recipeCode';
import { mergePrefs } from '../src/lib/storage';

describe('color math & gradient geometry', () => {
  it('normalizes 3-digit and 6-digit hex strings and rejects invalid inputs', () => {
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex('f7f4ec')).toBe('#F7F4EC');
    expect(normalizeHex('  #123456 ')).toBe('#123456');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('zzzzzz')).toBeNull();
  });

  it('round-trips representative RGB hex values through HSV', () => {
    const samples = ['#FFFFFF', '#000000', '#002FA7', '#8C2318', '#EFE7D8', '#3D5245'];
    for (const hex of samples) {
      const hsv = hexToHsv(hex);
      expect(hsvToHex(hsv.h, hsv.s, hsv.v)).toBe(hex);
    }
  });

  it('computes WCAG relative luminance and contrast ratio accurately', () => {
    expect(getRelativeLuminance('#000000')).toBeCloseTo(0, 5);
    expect(getRelativeLuminance('#FFFFFF')).toBeCloseTo(1, 5);
    expect(getContrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 2);
  });

  it('computes CSS-compatible linear gradient endpoints for cardinal and diagonal angles', () => {
    const down = computeLinearGradientCoords(1080, 1440, 180);
    expect(down.x0).toBeCloseTo(540, 4);
    expect(down.y0).toBeCloseTo(0, 4);
    expect(down.x1).toBeCloseTo(540, 4);
    expect(down.y1).toBeCloseTo(1440, 4);

    const right = computeLinearGradientCoords(1080, 1440, 90);
    expect(right.x0).toBeCloseTo(0, 4);
    expect(right.y0).toBeCloseTo(720, 4);
    expect(right.x1).toBeCloseTo(1080, 4);
    expect(right.y1).toBeCloseTo(720, 4);

    const diag = computeLinearGradientCoords(1000, 1000, 135);
    expect(diag.x0).toBeCloseTo(0, 4);
    expect(diag.y0).toBeCloseTo(0, 4);
    expect(diag.x1).toBeCloseTo(1000, 4);
    expect(diag.y1).toBeCloseTo(1000, 4);
  });
});

describe('background presets & preference migration', () => {
  it('provides 12 unique solid presets and 12 unique gradient presets with valid hexes and angles', () => {
    expect(SOLID_BACKGROUNDS).toHaveLength(12);
    expect(new Set(SOLID_BACKGROUNDS.map((s) => s.id)).size).toBe(12);
    for (const s of SOLID_BACKGROUNDS) {
      expect(normalizeHex(s.color)).toBe(s.color.toUpperCase());
    }

    expect(GRADIENT_BACKGROUNDS).toHaveLength(12);
    expect(new Set(GRADIENT_BACKGROUNDS.map((g) => g.id)).size).toBe(12);
    for (const g of GRADIENT_BACKGROUNDS) {
      expect(normalizeHex(g.from)).toBe(g.from.toUpperCase());
      if (g.via) expect(normalizeHex(g.via)).toBe(g.via.toUpperCase());
      expect(normalizeHex(g.to)).toBe(g.to.toUpperCase());
      expect(g.angle).toBeGreaterThanOrEqual(0);
      expect(g.angle).toBeLessThan(360);
    }
  });

  it('resolves solid, gradient, mesh, and legacy ambientGradientId backgrounds', () => {
    expect(resolvePosterBackground(DEFAULT_TYPOGRAPHY)).toBeNull();

    const legacyResolved = resolvePosterBackground({
      background: DEFAULT_BACKGROUND,
      ambientGradientId: 'glacier-mist',
    });
    expect(legacyResolved?.kind).toBe('mesh');

    const solidResolved = resolvePosterBackground({
      background: {
        ...DEFAULT_BACKGROUND,
        mode: 'solid',
        presetId: 'klein-art',
      },
      ambientGradientId: 'theme',
    });
    expect(solidResolved).toEqual({ kind: 'solid', color: '#002FA7' });
    expect(isBackgroundDark(solidResolved!)).toBe(true);

    const customGrad = resolvePosterBackground({
      background: {
        ...DEFAULT_BACKGROUND,
        mode: 'gradient',
        gradientFrom: '#FFF6E8',
        gradientTo: '#F5D5E0',
        gradientAngle: 45,
      },
      ambientGradientId: 'theme',
    });
    expect(customGrad).toEqual({
      kind: 'gradient',
      from: '#FFF6E8',
      via: undefined,
      to: '#F5D5E0',
      angle: 45,
    });
    expect(isBackgroundDark(customGrad!)).toBe(false);
  });

  it('migrates legacy ambientGradientId in storage mergePrefs and sanitizes invalid hexes', () => {
    const migrated = mergePrefs({
      typography: {
        ...DEFAULT_TYPOGRAPHY,
        ambientGradientId: AMBIENT_GRADIENTS[0]!.id,
        background: undefined as unknown as typeof DEFAULT_BACKGROUND,
      },
    });
    expect(migrated.typography.background.mode).toBe('mesh');
    expect(migrated.typography.background.presetId).toBe(AMBIENT_GRADIENTS[0]!.id);
    expect(migrated.typography.ambientGradientId).toBe(AMBIENT_GRADIENTS[0]!.id);

    const sanitized = mergePrefs({
      typography: {
        ...DEFAULT_TYPOGRAPHY,
        background: {
          mode: 'solid',
          solidColor: 'invalid-hex',
          gradientFrom: '#abc',
          gradientTo: '#123',
          gradientAngle: 495,
        },
      },
    });
    expect(sanitized.typography.background.solidColor).toBe(DEFAULT_BACKGROUND.solidColor);
    expect(sanitized.typography.background.gradientFrom).toBe('#AABBCC');
    expect(sanitized.typography.background.gradientTo).toBe('#112233');
    expect(sanitized.typography.background.gradientAngle).toBe(135);
  });
});

describe('contrast-adaptive theme resolution', () => {
  it('keeps floating-card themes untouched regardless of stage backdrop polarity', () => {
    const gallery = POSTER_THEMES.find((t) => t.id === 'gallery')!;
    const darkBg = { kind: 'solid' as const, color: '#121316' };
    const resolved = resolveEffectiveTheme(gallery, darkBg);
    expect(resolved).toBe(gallery);
  });

  it('adapts light full-canvas themes onto dark backgrounds with >= 7:1 ink contrast', () => {
    const bookpage = POSTER_THEMES.find((t) => t.id === 'bookpage')!;
    const darkBg = { kind: 'solid' as const, color: '#121316' };
    const resolved = resolveEffectiveTheme(bookpage, darkBg);
    expect(resolved.dark).toBe(true);
    expect(getContrastRatio(resolved.ink, '#121316')).toBeGreaterThanOrEqual(7);
    expect(getContrastRatio(resolved.accent, '#121316')).toBeGreaterThanOrEqual(3.2);
  });

  it('adapts dark full-canvas themes onto light backgrounds with >= 7:1 ink contrast and readable accent', () => {
    const monolith = POSTER_THEMES.find((t) => t.id === 'monolith')!;
    const lightBg = { kind: 'solid' as const, color: '#F7F4EC' };
    const resolved = resolveEffectiveTheme(monolith, lightBg);
    expect(resolved.dark).toBe(false);
    expect(getContrastRatio(resolved.ink, '#F7F4EC')).toBeGreaterThanOrEqual(7);
    expect(getContrastRatio(resolved.accent, '#F7F4EC')).toBeGreaterThanOrEqual(3.2);
  });
});

describe('curated scene backgrounds & lookbook overlay discipline', () => {
  it('provides 10 unique curated scene backgrounds with valid hex colors', () => {
    expect(SCENE_BACKGROUNDS).toHaveLength(10);
    const ids = new Set(SCENE_BACKGROUNDS.map((s) => s.id));
    expect(ids.size).toBe(10);
    for (const s of SCENE_BACKGROUNDS) {
      expect(normalizeHex(s.bg)).not.toBeNull();
      expect(normalizeHex(s.accent)).not.toBeNull();
    }
  });

  it('resolves scene background polarity, migrates prefs, and round-trips recipe codes', () => {
    const fallbackTheme = POSTER_THEMES[0]!;
    const lightScene = resolvePosterBackground({
      background: {
        ...DEFAULT_BACKGROUND,
        mode: 'scene',
        presetId: 'swiss-grid',
      },
      ambientGradientId: 'theme',
    });
    expect(lightScene?.kind).toBe('scene');
    expect(isBackgroundDark(lightScene!)).toBe(false);

    const darkScene = resolvePosterBackground({
      background: {
        ...DEFAULT_BACKGROUND,
        mode: 'scene',
        presetId: 'cyber-horizon',
      },
      ambientGradientId: 'theme',
    });
    expect(darkScene?.kind).toBe('scene');
    expect(isBackgroundDark(darkScene!)).toBe(true);

    const merged = mergePrefs({
      typography: {
        ...DEFAULT_TYPOGRAPHY,
        background: {
          ...DEFAULT_BACKGROUND,
          mode: 'scene',
          presetId: 'ink-mountain',
        },
      },
    });
    expect(merged.typography.background.mode).toBe('scene');
    expect(merged.typography.background.presetId).toBe('ink-mountain');

    const encoded = encodeRecipeCode({
      name: '远山',
      themeId: fallbackTheme.id,
      fontId: 'lxgw-wenkai',
      ratioId: '3:4',
      background: {
        ...DEFAULT_BACKGROUND,
        mode: 'scene',
        presetId: 'ink-mountain',
      },
      highlightStyle: DEFAULT_TYPOGRAPHY.highlightStyle,
      lightOverlay: 'none',
      paddingPreset: 'normal',
      align: 'left',
      dropCap: false,
    });
    const decoded = decodeRecipeCode(encoded);
    expect(decoded?.background.mode).toBe('scene');
    expect(decoded?.background.presetId).toBe('ink-mountain');
  });

  it('excludes blinds from curated showcase and keeps it rare in lookbook generation', () => {
    expect(CURATED_LOOKBOOK_SHOWCASE.every((r) => r.lightOverlay !== 'blinds')).toBe(true);
    expect(CURATED_LOOKBOOK_SHOWCASE.some((r) => r.background.mode === 'scene')).toBe(true);

    const batch = generateLookbookBatch({
      filter: 'all',
      batchSize: 60,
      seed: 42,
    });
    const blindsCount = batch.filter((r) => r.lightOverlay === 'blinds').length;
    expect(blindsCount).toBeLessThanOrEqual(8);
  });
});
