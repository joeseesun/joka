/**
 * [INPUT]: depends on vitest, core/slideState, core/paginator, core/themes, lib/storage, studio/useStudioHistory
 * [OUTPUT]: unit tests verifying per-slide isolation of canvas elements, hero photos, text/typography overrides, empty visual slides, slide delete/move remapping, and draft/prefs sanitization
 * [POS]: regression test suite for multi-card isolation inside tests/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { describe, expect, it } from 'vitest';
import type { CanvasElement, PosterInput, SlidePhotoConfig, SlideTypographyOverride } from '../src/core/types';
import { DEFAULT_TYPOGRAPHY } from '../src/core/themes';
import { splitTextIntoSlides, updateSlideText } from '../src/core/paginator';
import {
  clearSlideOverrideKeys,
  cloneElementsForSlide,
  cloneElementsToAllSlides,
  filterElementsForSlide,
  hasSlideOverride,
  LEGACY_PHOTO_REF,
  patchSlideOverride,
  remapElementsOnDeleteSlide,
  remapElementsOnMoveSlide,
  remapRecordOnDeleteSlide,
  remapRecordOnMoveSlide,
  reorderSlideCanvasElement,
  resolveSlidePhotoConfig,
  resolveSlideTypography,
  stampElementSlide,
} from '../src/core/slideState';
import { mergePrefs } from '../src/lib/storage';
import { classifyInputChange } from '../src/studio/useStudioHistory';

function makeEl(id: string, slideIndex?: number, layer: 'front' | 'behind' = 'front'): CanvasElement {
  return {
    id,
    kind: 'image',
    assetId: `joka-img://${id}`,
    imageSrc: `joka-img://${id}`,
    label: id,
    svgBody: '',
    viewBox: '0 0 100 100',
    x: 0.5,
    y: 0.5,
    size: 0.4,
    aspect: 1.5,
    rotation: 0,
    opacity: 1,
    colorMode: 'theme-accent',
    layer,
    ...(slideIndex !== undefined ? { slideIndex } : {}),
  };
}

describe('multi-card isolation: elements, photos, text overrides & remapping', () => {
  it('filters elements strictly by slideIndex in multi-card mode and treats undefined as slide 0', () => {
    const els = [
      makeEl('legacy-s0'),
      makeEl('explicit-s0', 0),
      makeEl('card-2-img', 1),
      makeEl('card-3-txt', 2),
    ];

    expect(filterElementsForSlide(els, 0, 3).map((e) => e.id)).toEqual([
      'legacy-s0',
      'explicit-s0',
    ]);
    expect(filterElementsForSlide(els, 1, 3).map((e) => e.id)).toEqual(['card-2-img']);
    expect(filterElementsForSlide(els, 2, 3).map((e) => e.id)).toEqual(['card-3-txt']);
    // Single-slide mode always shows all elements
    expect(filterElementsForSlide(els, 0, 1)).toHaveLength(4);

    const stamped = stampElementSlide(makeEl('new-el'), 2);
    expect(stamped.slideIndex).toBe(2);
  });

  it('reorders Z-index only within the active slide and layer without wasting steps on other slides', () => {
    const els = [
      makeEl('s0-a', 0, 'front'),
      makeEl('s1-x', 1, 'front'),
      makeEl('s0-b', 0, 'front'),
    ];
    const movedUp = reorderSlideCanvasElement(els, 's0-a', 'up', 0, 2);
    expect(filterElementsForSlide(movedUp, 0, 2).map((e) => e.id)).toEqual(['s0-b', 's0-a']);
    // Slide 1 element stays intact
    expect(filterElementsForSlide(movedUp, 1, 2).map((e) => e.id)).toEqual(['s1-x']);
  });

  it('isolates hero/backdrop photos per slide and keeps legacy photo scoped only to slide 0', () => {
    const input: PosterInput = {
      text: '卡片一\n\n===\n\n卡片二\n\n===\n\n卡片三',
      attribution: '',
      kicker: '',
      slidePhotos: {
        1: { src: 'joka-img://p2', mode: 'top', aspectRatio: 1.5, focalX: 0.3, focalY: 0.7 },
      },
    };

    const s0 = resolveSlidePhotoConfig(input, 0, 'data:image/webp;base64,legacy', 'polaroid');
    const s1 = resolveSlidePhotoConfig(input, 1, 'data:image/webp;base64,legacy', 'polaroid');
    const s2 = resolveSlidePhotoConfig(input, 2, 'data:image/webp;base64,legacy', 'polaroid');

    expect(s0).toEqual({ src: LEGACY_PHOTO_REF, mode: 'polaroid' });
    expect(s1?.src).toBe('joka-img://p2');
    expect(s1?.mode).toBe('top');
    expect(s2).toBeNull();
  });

  it('isolates per-slide text adjustments (fontScale, align, textBox, inlineImageAspectRatio) without leaking across slides', () => {
    const base = {
      ...DEFAULT_TYPOGRAPHY,
      fontScale: 1,
      align: 'left' as const,
      textBox: { x: 0.5, y: 0.3, w: 0.7, h: 0.3, scale: 1.2, bgStyle: 'glass' as const },
      inlineImageAspectRatio: 1.778,
    };

    const overrides: Record<number, SlideTypographyOverride> = {
      0: { fontScale: 1.25, align: 'center' },
      1: {
        fontScale: 0.85,
        lineHeight: 1.5,
        textBox: { x: 0.5, y: 0.7, w: 0.8, h: 0.25, scale: 1, bgStyle: 'card' },
      },
    };
    const slidePhoto1: SlidePhotoConfig = {
      src: 'joka-img://p2',
      mode: 'top',
      aspectRatio: 1.0,
      focalX: 0.2,
      focalY: 0.8,
      filter: 'risograph',
    };

    const t0 = resolveSlideTypography(base, overrides, 0, 3, null);
    const t1 = resolveSlideTypography(base, overrides, 1, 3, slidePhoto1);
    const t2 = resolveSlideTypography(base, overrides, 2, 3, null);

    expect(t0.fontScale).toBe(1.25);
    expect(t0.align).toBe('center');
    // Slide 0 inherits legacy global textBox & inlineImageAspectRatio when not explicitly overridden
    expect(t0.textBox?.y).toBe(0.3);
    expect(t0.inlineImageAspectRatio).toBe(1.778);

    // Slide 1 gets its own overrides & photo crop/filter
    expect(t1.fontScale).toBe(0.85);
    expect(t1.lineHeight).toBe(1.5);
    expect(t1.align).toBe('left');
    expect(t1.textBox?.y).toBe(0.7);
    expect(t1.textBox?.bgStyle).toBe('card');
    expect(t1.photoAspectRatio).toBe(1.0);
    expect(t1.photoFocalX).toBe(0.2);
    expect(t1.photoFocalY).toBe(0.8);
    expect(t1.photoFilter).toBe('risograph');

    // Slide 2 stays clean: inherits deck defaults, NEVER leaks slide 0's textBox or slide 1's overrides
    expect(t2.fontScale).toBe(1);
    expect(t2.align).toBe('left');
    expect(t2.textBox).toBeUndefined();
    expect(t2.inlineImageAspectRatio).toBeUndefined();
    expect(t2.photoAspectRatio).toBeUndefined();
    expect(t2.photoFocalX).toBe(0.5);
  });

  it('patches, clears, and remaps slide overrides, elements, and photos accurately on delete & move', () => {
    let overrides = patchSlideOverride(undefined, 1, { fontScale: 1.2, align: 'center' });
    overrides = patchSlideOverride(overrides, 2, { fontScale: 0.9 });
    expect(hasSlideOverride(overrides[1])).toBe(true);

    const clearedScale = clearSlideOverrideKeys(overrides, ['fontScale']);
    expect(clearedScale[1]).toEqual({ align: 'center' });
    expect(clearedScale[2]).toBeUndefined();

    // Delete slide 1 in a 3-slide deck: slide 2 shifts to index 1
    const els = [makeEl('a', 0), makeEl('b', 1), makeEl('c', 2)];
    const afterDeleteEls = remapElementsOnDeleteSlide(els, 1);
    expect(afterDeleteEls.map((e) => [e.id, e.slideIndex])).toEqual([
      ['a', 0],
      ['c', 1],
    ]);

    const photos: Record<number, SlidePhotoConfig> = {
      0: { src: 'joka-img://0', mode: 'top' },
      1: { src: 'joka-img://1', mode: 'polaroid' },
      2: { src: 'joka-img://2', mode: 'backdrop' },
    };
    expect(remapRecordOnDeleteSlide(photos, 1)).toEqual({
      0: { src: 'joka-img://0', mode: 'top' },
      1: { src: 'joka-img://2', mode: 'backdrop' },
    });

    // Move slide 0 -> index 2: 0->2, 1->0, 2->1
    const afterMoveEls = remapElementsOnMoveSlide(els, 0, 2);
    expect(afterMoveEls.map((e) => [e.id, e.slideIndex])).toEqual([
      ['a', 2],
      ['b', 0],
      ['c', 1],
    ]);
    expect(remapRecordOnMoveSlide(photos, 0, 2, 3)).toEqual({
      0: { src: 'joka-img://1', mode: 'polaroid' },
      1: { src: 'joka-img://2', mode: 'backdrop' },
      2: { src: 'joka-img://0', mode: 'top' },
    });
  });

  it('preserves intentionally blank visual slides when clearing body text on one card in a deck', () => {
    const slides = splitTextIntoSlides('# 封面\n\n===\n\n第二页正文\n\n===\n\n第三页正文', '3:4', true);
    expect(slides).toHaveLength(3);

    const clearedMiddle = updateSlideText(slides, 1, '');
    const reparsed = splitTextIntoSlides(clearedMiddle, '3:4', true);
    expect(reparsed).toHaveLength(3);
    expect(reparsed[0]!.text).toBe('# 封面');
    expect(reparsed[1]!.text).toBe('');
    expect(reparsed[2]!.text).toBe('第三页正文');
  });

  it('sanitizes slideOverrides in mergePrefs and classifies slidePhoto additions as discrete undo steps', () => {
    const merged = mergePrefs({
      slideOverrides: {
        0: { fontScale: 2.5, align: 'center', textBox: null },
        [-1]: { fontScale: 1.1 },
      },
    });
    expect(merged.slideOverrides?.[0]).toEqual({ fontScale: 1.45, align: 'center', textBox: null });
    expect(merged.slideOverrides?.[-1]).toBeUndefined();

    const baseInput: PosterInput = { text: 'A\n\n===\n\nB', attribution: '', kicker: '' };
    const withPhoto: PosterInput = {
      ...baseInput,
      slidePhotos: { 1: { src: 'joka-img://x', mode: 'top' } },
    };
    expect(classifyInputChange(baseInput, withPhoto)).toEqual({
      channel: 'input-element',
      forceDiscrete: true,
    });
  });

  it('clones copied elements pixel-aligned across slides, offsets on same-slide paste, and replicates to all other slides', () => {
    const src = [
      { ...makeEl('badge', 0), x: 0.82, y: 0.14, locked: true },
      { ...makeEl('logo', 0), x: 0.18, y: 0.86 },
    ];

    // Cross-slide paste (slide 0 -> slide 2): preserves exact (x, y), unlocks, stamps slideIndex: 2
    const crossPasted = cloneElementsForSlide(src, 2, 0, 0);
    expect(crossPasted).toHaveLength(2);
    expect(crossPasted[0]!.slideIndex).toBe(2);
    expect(crossPasted[0]!.x).toBe(0.82);
    expect(crossPasted[0]!.y).toBe(0.14);
    expect(crossPasted[0]!.locked).toBe(false);
    expect(crossPasted[0]!.id).not.toBe('badge');

    // Same-slide paste (slide 0 -> slide 0): offsets gently
    const samePasted = cloneElementsForSlide(src, 0, 0, 1);
    expect(samePasted[0]!.slideIndex).toBe(0);
    expect(samePasted[0]!.x).toBeCloseTo(0.85, 3);
    expect(samePasted[0]!.y).toBeCloseTo(0.17, 3);

    // Replicate to all other slides in a 4-card deck (skips source slide 0, creates for slides 1, 2, 3)
    const synced = cloneElementsToAllSlides(src, 0, 4);
    expect(synced).toHaveLength(6);
    expect(synced.map((e) => e.slideIndex)).toEqual([1, 1, 2, 2, 3, 3]);
    expect(synced[0]!.x).toBe(0.82);
    expect(synced[0]!.y).toBe(0.14);
  });
});
