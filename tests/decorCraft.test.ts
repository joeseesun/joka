/**
 * [INPUT]: depends on vitest, resolveCardSurfaceTheme from core/color, resolveEffectiveDecorMark/drawCardElevationFill/drawOpeningDecorMark/drawSlideIndicator from core/decorMarks, encodeRecipeCode/decodeRecipeCode from core/recipeCode, POSTER_THEMES/DEFAULT_BACKGROUND/INK_PRESETS from core/themes, and mergePrefs from lib/storage
 * [OUTPUT]: unit tests covering custom inkOverride & accentOverride resolution, 8 decorMarkStyle modes, cardElevation shadow fills, slideNumberStyle rendering, recipeCode round-trip/migration, and storage preference compatibility
 * [POS]: craft & decor extension test suite inside tests/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { describe, expect, it, vi } from 'vitest';
import { resolveCardSurfaceTheme } from '../src/core/color';
import {
  drawCardElevationFill,
  drawOpeningDecorMark,
  drawSlideIndicator,
  resolveEffectiveDecorMark,
} from '../src/core/decorMarks';
import { decodeRecipeCode, encodeRecipeCode } from '../src/core/recipeCode';
import { resolvePosterDate } from '../src/core/dateFormat';
import { drawCalendarStage } from '../src/core/stageExtras';
import { DEFAULT_BACKGROUND, INK_PRESETS, POSTER_THEMES } from '../src/core/themes';
import { POSTER_FONTS } from '../src/core/fonts';
import {
  generateLookbookBatch,
  recipeSignature,
} from '../src/core/lookbookGenerator';
import { mergePrefs } from '../src/lib/storage';

function createMockCtx() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn(() => ({ width: 42 })),
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
  } as unknown as CanvasRenderingContext2D;
}

describe('custom color overrides & card ink harmony', () => {
  const gallery = POSTER_THEMES.find((t) => t.id === 'gallery')!;

  it('provides unique valid INK_PRESETS', () => {
    expect(INK_PRESETS.length).toBeGreaterThanOrEqual(5);
    expect(new Set(INK_PRESETS.map((i) => i.id)).size).toBe(INK_PRESETS.length);
  });

  it('overrides accent and derives harmonious body ink hierarchy from inkOverride', () => {
    const resolved = resolveCardSurfaceTheme(
      gallery,
      'theme',
      '#e11d48',
      '#1e2942',
    );
    expect(resolved.accent).toBe('#E11D48');
    expect(resolved.highlightBg).toBe('rgba(225, 29, 72, 0.24)');
    expect(resolved.ink).toBe('#1E2942');
    expect(resolved.soft).toBe('rgba(30, 41, 66, 0.74)');
    expect(resolved.muted).toBe('rgba(30, 41, 66, 0.50)');
  });

  it('supports 3-digit hex and ignores malformed inkOverride', () => {
    const shortHex = resolveCardSurfaceTheme(gallery, 'theme', '', '#abc');
    expect(shortHex.ink).toBe('#AABBCC');

    const badHex = resolveCardSurfaceTheme(gallery, 'pure-white', '', 'not-a-color');
    expect(badHex.ink).toBe('#141413');
  });
});

describe('decor mark resolution & canvas helpers', () => {
  const gallery = POSTER_THEMES.find((t) => t.id === 'gallery')!;

  it('respects theme defaults and hides opening mark on leading heading', () => {
    const withHeading = resolveEffectiveDecorMark('theme', true, 'serif', true);
    expect(withHeading).toEqual({
      stageTopMark: 'none',
      openingMark: 'none',
      reserveHeight: 0,
      needsTopChrome: false,
    });

    const withoutHeading = resolveEffectiveDecorMark('theme', true, 'serif', false);
    expect(withoutHeading.openingMark).toBe('quote');
    expect(withoutHeading.reserveHeight).toBe(64);
  });

  it('hides all decor marks when decorMarkStyle is none or showDecorMark is false', () => {
    expect(resolveEffectiveDecorMark('none', true, 'serif', false)).toEqual({
      stageTopMark: 'none',
      openingMark: 'none',
      reserveHeight: 0,
      needsTopChrome: false,
    });
    expect(resolveEffectiveDecorMark('theme', false, 'bar', false)).toEqual({
      stageTopMark: 'none',
      openingMark: 'none',
      reserveHeight: 0,
      needsTopChrome: false,
    });
  });

  it('forces explicit opening marks even when body begins with a heading', () => {
    const sparkle = resolveEffectiveDecorMark('sparkle', true, 'bar', true);
    expect(sparkle).toEqual({
      stageTopMark: 'none',
      openingMark: 'sparkle',
      reserveHeight: 40,
      needsTopChrome: false,
    });

    const macDots = resolveEffectiveDecorMark('mac-dots', true, 'serif', true);
    expect(macDots).toEqual({
      stageTopMark: 'mac-dots',
      openingMark: 'none',
      reserveHeight: 0,
      needsTopChrome: true,
    });
  });

  it('draws flat, soft, and deep card elevation shadow passes', () => {
    const flatCtx = createMockCtx();
    drawCardElevationFill(flatCtx, () => flatCtx.rect(0, 0, 100, 100), '#FFF', false, 'flat');
    expect(flatCtx.fill).toHaveBeenCalledTimes(1);

    const deepCtx = createMockCtx();
    drawCardElevationFill(deepCtx, () => deepCtx.rect(0, 0, 100, 100), '#FFF', false, 'deep');
    expect(deepCtx.fill).toHaveBeenCalledTimes(2);
    expect(deepCtx.shadowBlur).toBe(18);
  });

  it('draws sparkle, bracket, and multi-slide indicator styles safely', () => {
    const ctx = createMockCtx();
    drawOpeningDecorMark(ctx, 'sparkle', gallery, 80, 540, false, 200, false);
    expect(ctx.quadraticCurveTo).toHaveBeenCalledTimes(4);

    drawOpeningDecorMark(ctx, 'bracket', gallery, 80, 540, false, 200, false);
    expect(ctx.stroke).toHaveBeenCalledTimes(1);

    drawSlideIndicator(ctx, 'compact', { index: 1, total: 5 }, gallery, 980, 70);
    expect(ctx.fillText).toHaveBeenCalledWith('2/5', 980, 70);

    drawSlideIndicator(ctx, 'dots', { index: 0, total: 4 }, gallery, 980, 70);
    expect(ctx.roundRect).toHaveBeenCalled();

    const noneCtx = createMockCtx();
    drawSlideIndicator(noneCtx, 'none', { index: 0, total: 4 }, gallery, 980, 70);
    expect(noneCtx.fillText).not.toHaveBeenCalled();
    expect(noneCtx.fill).not.toHaveBeenCalled();
  });
});

describe('recipe code & storage migration for v0.3 craft fields', () => {
  it('round-trips inkOverride, decorMarkStyle, cardElevation, verticalAlign, slideNumberStyle', () => {
    const code = encodeRecipeCode({
      name: '红粉极简',
      themeId: 'aurora-dawn',
      fontId: 'lxgw-wenkai',
      ratioId: '3:4',
      background: { ...DEFAULT_BACKGROUND, mode: 'solid', solidColor: '#FAF6F0' },
      highlightStyle: 'underline',
      lightOverlay: 'leak',
      paddingPreset: 'airy',
      align: 'left',
      dropCap: false,
      accentOverride: '#E11D48',
      inkOverride: '#1E2942',
      decorMarkStyle: 'sparkle',
      cardSurface: 'pure-white',
      cardElevation: 'flat',
      verticalAlign: 'top',
      slideNumberStyle: 'dots',
      paperStack: false,
      bookmarkRibbon: true,
      watermarkGlyph: false,
      paperTexture: 'cotton',
      cardRadius: 'rounded',
      framePresentation: 'flat',
    });

    const decoded = decodeRecipeCode(code);
    expect(decoded).not.toBeNull();
    expect(decoded?.accentOverride).toBe('#E11D48');
    expect(decoded?.inkOverride).toBe('#1E2942');
    expect(decoded?.decorMarkStyle).toBe('sparkle');
    expect(decoded?.cardElevation).toBe('flat');
    expect(decoded?.verticalAlign).toBe('top');
    expect(decoded?.slideNumberStyle).toBe('dots');
  });

  it('migrates legacy showDecorMark=false to decorMarkStyle=none and sanitizes invalid values', () => {
    const migrated = mergePrefs({
      typography: {
        showDecorMark: false,
        inkOverride: 'invalid',
        // @ts-expect-error testing runtime sanitization
        decorMarkStyle: undefined,
        // @ts-expect-error testing runtime sanitization
        cardElevation: 'unknown',
        // @ts-expect-error testing runtime sanitization
        verticalAlign: 'bad',
        // @ts-expect-error testing runtime sanitization
        slideNumberStyle: 'bad',
      },
    });
    expect(migrated.typography.decorMarkStyle).toBe('none');
    expect(migrated.typography.showDecorMark).toBe(false);
    expect(migrated.typography.inkOverride).toBe('');
    expect(migrated.typography.cardElevation).toBe('soft');
    expect(migrated.typography.verticalAlign).toBe('center');
    expect(migrated.typography.slideNumberStyle).toBe('padded');
  });

  it('resolves local calendar dates without UTC drift and places calendar kickerY safely below masthead rule', () => {
    const parsed = resolvePosterDate('2025-08-08');
    expect(parsed.getFullYear()).toBe(2025);
    expect(parsed.getMonth()).toBe(7);
    expect(parsed.getDate()).toBe(8);
    const fallback = new Date(2026, 11, 3, 10, 0, 0);
    expect(resolvePosterDate('not-a-date', fallback).getDate()).toBe(3);

    const ctx = {
      ...createMockCtx(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    } as unknown as CanvasRenderingContext2D;
    const calendarTheme = POSTER_THEMES.find((t) => t.id === 'calendar')!;
    const frame = drawCalendarStage(
      ctx,
      1080,
      1440,
      calendarTheme,
      false,
      true,
      false,
      false,
      'theme',
      'soft',
      '2025-08-08',
    );
    expect(frame.kickerY).toBeGreaterThan(220);
    expect(frame.top).toBeGreaterThan(frame.kickerY);
    const calls = (ctx.fillText as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0]);
    expect(calls).toContain('08');
    expect(calls).toContain('2025 · AUG · FRI');
  });

  it('sanitizes customDate, recentThemes, and slideFontOverrides during preference merge', () => {
    const merged = mergePrefs({
      author: {
        enabled: true,
        name: 'Joe',
        handle: '@vista8',
        showDate: true,
        customDate: '2026-12-03',
        showReadingMeta: false,
        sealText: '',
        sealStyle: 'zhuwen',
      },
      // @ts-expect-error testing invalid theme id filtering
      recentThemes: ['calendar', 'nonexistent', 'calendar', 'museum-gold'],
      slideFontOverrides: {
        0: 'noto-sans-sc',
        [-1]: 'bad',
      },
    });
    expect(merged.author.customDate).toBe('2026-12-03');
    expect(merged.recentThemes).toEqual(['calendar', 'museum-gold']);
    expect(merged.slideFontOverrides).toEqual({ 0: 'noto-sans-sc' });
  });

  it('composes fresh, harmonious 8-card lookbook batches across seeds and filters', () => {
    const validThemeIds = new Set(POSTER_THEMES.map((t) => t.id));
    const validFontIds = new Set(POSTER_FONTS.map((f) => f.id));

    const batch0 = generateLookbookBatch({ filter: 'all', batchSize: 8, seed: 0 });
    expect(batch0).toHaveLength(8);
    expect(new Set(batch0.map((r) => r.id)).size).toBe(8);
    for (const r of batch0) {
      expect(validThemeIds.has(r.themeId)).toBe(true);
      expect(validFontIds.has(r.fontId)).toBe(true);
    }

    const sigs0 = new Set(batch0.map(recipeSignature));
    const batch1 = generateLookbookBatch({
      filter: 'all',
      batchSize: 8,
      seed: 17,
      previousSignatures: sigs0,
    });
    expect(batch1).toHaveLength(8);
    expect(new Set(batch1.map((r) => r.themeId)).size).toBe(8);
    expect(batch1.some((r) => !sigs0.has(recipeSignature(r)))).toBe(true);

    const darkBatch = generateLookbookBatch({ filter: 'dark', batchSize: 8, seed: 42 });
    expect(darkBatch).toHaveLength(8);
    for (const r of darkBatch) {
      expect(r.category).toBe('dark');
    }

    const minimalBatch = generateLookbookBatch({ filter: 'minimal', batchSize: 8, seed: 42 });
    expect(minimalBatch).toHaveLength(8);
    for (const r of minimalBatch) {
      expect(r.category).toBe('minimal');
    }
  });
});
