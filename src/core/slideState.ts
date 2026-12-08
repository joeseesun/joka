/**
 * [INPUT]: depends on CanvasElement, PhotoMode, PosterInput, PosterTypography, SlidePhotoConfig, SlideTypographyOverride from ./types, LayerReorderOp from ./canvasElements
 * [OUTPUT]: exports LEGACY_PHOTO_REF, filterElementsForSlide, stampElementSlide, cloneElementsForSlide, cloneElementsToAllSlides, reorderSlideCanvasElement, resolveSlideTypography, resolveSlidePhotoConfig, resolveSlidePhotoAssets, hasSlideOverride, patchSlideOverride, clearSlideOverrideKeys, remapRecordOnDeleteSlide, remapRecordOnMoveSlide, remapElementsOnDeleteSlide, remapElementsOnMoveSlide
 * [POS]: single source of truth for per-slide element filtering, cross-slide element cloning, per-slide hero photo resolution, per-slide typography overrides, and slide index remapping across preview, album, export, and undo
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { LayerReorderOp } from './canvasElements';
import type {
  CanvasElement,
  PhotoMode,
  PosterInput,
  PosterTypography,
  SlidePhotoConfig,
  SlideTypographyOverride,
} from './types';

export const LEGACY_PHOTO_REF = '__legacy_photo__';

/* ============================================================
 * Per-slide CanvasElement filtering, stamping & Z-order
 * ============================================================ */

export function filterElementsForSlide(
  elements: CanvasElement[] | undefined,
  slideIndex: number,
  slideTotal: number,
): CanvasElement[] {
  if (!elements || elements.length === 0) return [];
  if (slideTotal <= 1) return elements;
  return elements.filter((el) => (el.slideIndex ?? 0) === slideIndex);
}

export function stampElementSlide(el: CanvasElement, slideIndex: number): CanvasElement {
  return { ...el, slideIndex };
}

/**
 * Clones copied elements onto targetSlideIndex:
 * - Cross-slide paste preserves exact (x, y) coordinates so badges/logos/headers align across cards.
 * - Same-slide paste offsets slightly by pasteRepeatCount so duplicates remain visible.
 */
export function cloneElementsForSlide(
  sourceElements: CanvasElement[],
  targetSlideIndex: number,
  sourceSlideIndex: number,
  pasteRepeatCount = 1,
): CanvasElement[] {
  if (sourceElements.length === 0) return [];
  const sameSlide = targetSlideIndex === sourceSlideIndex;
  const shift = sameSlide ? Math.min(0.18, Math.max(1, pasteRepeatCount) * 0.03) : 0;
  const baseTs = Date.now().toString(36);
  return sourceElements.map((orig, idx) => ({
    ...orig,
    id: `el-paste-${baseTs}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    slideIndex: targetSlideIndex,
    locked: false,
    x: sameSlide ? Math.min(0.94, Number((orig.x + shift).toFixed(4))) : orig.x,
    y: sameSlide ? Math.min(0.94, Number((orig.y + shift).toFixed(4))) : orig.y,
  }));
}

/**
 * Replicates sourceElements onto every OTHER slide in a multi-card deck at exact coordinates.
 */
export function cloneElementsToAllSlides(
  sourceElements: CanvasElement[],
  sourceSlideIndex: number,
  slideTotal: number,
): CanvasElement[] {
  if (sourceElements.length === 0 || slideTotal <= 1) return [];
  const baseTs = Date.now().toString(36);
  const created: CanvasElement[] = [];
  for (let slideIdx = 0; slideIdx < slideTotal; slideIdx++) {
    if (slideIdx === sourceSlideIndex) continue;
    sourceElements.forEach((orig, idx) => {
      created.push({
        ...orig,
        id: `el-sync-${baseTs}-${slideIdx}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        slideIndex: slideIdx,
        locked: false,
      });
    });
  }
  return created;
}

/**
 * Reorders an element relative ONLY to sibling elements on the same slide and visual layer
 * ('front' | 'behind'), so Z-order actions never waste a step swapping past elements on other slides.
 */
export function reorderSlideCanvasElement(
  elements: CanvasElement[],
  id: string,
  op: LayerReorderOp,
  slideIndex: number,
  slideTotal: number,
): CanvasElement[] {
  const idx = elements.findIndex((el) => el.id === id);
  if (idx === -1) return elements;
  const target = elements[idx]!;
  const targetLayer = target.layer ?? 'front';

  const sameGroupIndices: number[] = [];
  elements.forEach((el, i) => {
    const matchesSlide = slideTotal <= 1 || (el.slideIndex ?? 0) === slideIndex;
    if (matchesSlide && (el.layer ?? 'front') === targetLayer) {
      sameGroupIndices.push(i);
    }
  });

  const pos = sameGroupIndices.indexOf(idx);
  if (pos === -1 || sameGroupIndices.length <= 1) return elements;

  const next = [...elements];
  if (op === 'up') {
    if (pos >= sameGroupIndices.length - 1) return elements;
    const swapIdx = sameGroupIndices[pos + 1]!;
    [next[idx], next[swapIdx]] = [next[swapIdx]!, next[idx]!];
    return next;
  }
  if (op === 'down') {
    if (pos <= 0) return elements;
    const swapIdx = sameGroupIndices[pos - 1]!;
    [next[idx], next[swapIdx]] = [next[swapIdx]!, next[idx]!];
    return next;
  }
  const [item] = next.splice(idx, 1);
  if (!item) return elements;
  if (op === 'top') {
    next.push(item);
    return next;
  }
  // 'bottom'
  next.unshift(item);
  return next;
}

/* ============================================================
 * Per-slide Hero / Backdrop Photo resolution
 * ============================================================ */

export function resolveSlidePhotoConfig(
  input: Pick<PosterInput, 'slidePhotos'>,
  slideIndex: number,
  legacyPhotoUrl: string | null,
  legacyPhotoMode: PhotoMode,
): SlidePhotoConfig | null {
  const map = input.slidePhotos;
  if (map && Object.prototype.hasOwnProperty.call(map, slideIndex)) {
    const cfg = map[slideIndex];
    return cfg && cfg.src ? cfg : null;
  }
  if (slideIndex === 0 && legacyPhotoUrl) {
    return {
      src: LEGACY_PHOTO_REF,
      mode: legacyPhotoMode === 'none' ? 'top' : legacyPhotoMode,
    };
  }
  return null;
}

export function resolveSlidePhotoAssets(
  config: SlidePhotoConfig | null,
  inlineImages: Record<string, HTMLImageElement | null> | undefined,
  inlineImageUrls: Record<string, string> | undefined,
  legacyPhotoImage: HTMLImageElement | null,
  legacyPhotoDataUrl: string | null,
): {
  photoImage: HTMLImageElement | null;
  photoDataUrl: string | null;
  photoMode: PhotoMode;
} {
  if (!config || !config.src) {
    return { photoImage: null, photoDataUrl: null, photoMode: 'none' };
  }
  if (config.src === LEGACY_PHOTO_REF) {
    return {
      photoImage: legacyPhotoImage,
      photoDataUrl: legacyPhotoDataUrl,
      photoMode: legacyPhotoImage ? config.mode : 'none',
    };
  }
  const img = inlineImages?.[config.src] ?? null;
  const url = inlineImageUrls?.[config.src] ?? null;
  return {
    photoImage: img,
    photoDataUrl: url,
    photoMode: img || url ? config.mode : 'none',
  };
}

/* ============================================================
 * Per-slide Typography Override resolution & mutation
 * ============================================================ */

export function hasSlideOverride(override: SlideTypographyOverride | undefined): boolean {
  if (!override) return false;
  return Object.values(override).some((v) => v !== undefined);
}

export function resolveSlideTypography(
  base: PosterTypography,
  slideOverrides: Record<number, SlideTypographyOverride> | undefined,
  slideIndex: number,
  slideTotal: number,
  slidePhoto?: SlidePhotoConfig | null,
): PosterTypography {
  const ov = slideTotal > 1 ? slideOverrides?.[slideIndex] : undefined;
  const hasPhotoOverrides = Boolean(
    slidePhoto &&
      (slidePhoto.aspectRatio !== undefined ||
        slidePhoto.focalX !== undefined ||
        slidePhoto.focalY !== undefined ||
        slidePhoto.filter !== undefined),
  );

  // Fast path for single-slide with no per-slide photo override
  if (slideTotal <= 1 && !hasPhotoOverrides) {
    return base;
  }

  const next: PosterTypography = { ...base };

  if (slideTotal > 1) {
    if (ov?.fontScale !== undefined) next.fontScale = ov.fontScale;
    if (ov?.lineHeight !== undefined) next.lineHeight = ov.lineHeight;
    if (ov?.letterSpacing !== undefined) next.letterSpacing = ov.letterSpacing;
    if (ov?.align !== undefined) next.align = ov.align;
    if (ov?.verticalAlign !== undefined) next.verticalAlign = ov.verticalAlign;
    if (ov?.paddingPreset !== undefined) next.paddingPreset = ov.paddingPreset;
    if (ov?.dropCap !== undefined) next.dropCap = ov.dropCap;
    if (ov?.imageRowMode !== undefined) next.imageRowMode = ov.imageRowMode;

    // textBox & inlineImageAspectRatio are spatial per-card adjustments:
    // never leak slide 0's global fallback onto slides 1..N.
    if (ov?.textBox !== undefined) {
      next.textBox = ov.textBox ?? undefined;
    } else if (slideIndex > 0) {
      next.textBox = undefined;
    }

    if (ov?.inlineImageAspectRatio !== undefined) {
      next.inlineImageAspectRatio = ov.inlineImageAspectRatio ?? undefined;
    } else if (slideIndex > 0) {
      next.inlineImageAspectRatio = undefined;
    }

    // Hero photo geometry belongs to each slide's own photo; never leak slide 0's crop onto other slides.
    if (slideIndex > 0) {
      next.photoAspectRatio = undefined;
      next.photoFocalX = 0.5;
      next.photoFocalY = 0.5;
    }
  }

  if (slidePhoto) {
    if (slidePhoto.aspectRatio !== undefined) {
      next.photoAspectRatio = slidePhoto.aspectRatio;
    } else if (slidePhoto.src !== LEGACY_PHOTO_REF) {
      next.photoAspectRatio = undefined;
    }
    if (slidePhoto.focalX !== undefined) {
      next.photoFocalX = slidePhoto.focalX;
    } else if (slidePhoto.src !== LEGACY_PHOTO_REF) {
      next.photoFocalX = 0.5;
    }
    if (slidePhoto.focalY !== undefined) {
      next.photoFocalY = slidePhoto.focalY;
    } else if (slidePhoto.src !== LEGACY_PHOTO_REF) {
      next.photoFocalY = 0.5;
    }
    if (slidePhoto.filter !== undefined) {
      next.photoFilter = slidePhoto.filter;
    }
  }

  return next;
}

export function patchSlideOverride(
  overrides: Record<number, SlideTypographyOverride> | undefined,
  slideIndex: number,
  patch: Partial<SlideTypographyOverride>,
): Record<number, SlideTypographyOverride> {
  const next: Record<number, SlideTypographyOverride> = { ...(overrides ?? {}) };
  const merged: SlideTypographyOverride = {
    ...(next[slideIndex] ?? {}),
    ...patch,
  };
  const cleaned: SlideTypographyOverride = {};
  for (const [k, v] of Object.entries(merged)) {
    if (v !== undefined) {
      (cleaned as Record<string, unknown>)[k] = v;
    }
  }
  if (Object.keys(cleaned).length === 0) {
    delete next[slideIndex];
  } else {
    next[slideIndex] = cleaned;
  }
  return next;
}

export function clearSlideOverrideKeys(
  overrides: Record<number, SlideTypographyOverride> | undefined,
  keys: Array<keyof SlideTypographyOverride>,
): Record<number, SlideTypographyOverride> {
  if (!overrides) return {};
  const next: Record<number, SlideTypographyOverride> = {};
  for (const [rawIdx, entry] of Object.entries(overrides)) {
    const idx = Number(rawIdx);
    if (!Number.isInteger(idx) || idx < 0 || !entry) continue;
    const copy: SlideTypographyOverride = { ...entry };
    for (const k of keys) {
      delete copy[k];
    }
    if (hasSlideOverride(copy)) {
      next[idx] = copy;
    }
  }
  return next;
}

/* ============================================================
 * Slide Delete / Move Index Remappers
 * ============================================================ */

export function remapRecordOnDeleteSlide<T>(
  record: Record<number, T> | undefined,
  deleteIndex: number,
): Record<number, T> {
  const out: Record<number, T> = {};
  if (!record) return out;
  for (const [rawKey, val] of Object.entries(record)) {
    const idx = Number(rawKey);
    if (!Number.isInteger(idx) || idx < 0 || idx === deleteIndex || val === undefined) continue;
    out[idx > deleteIndex ? idx - 1 : idx] = val;
  }
  return out;
}

export function remapRecordOnMoveSlide<T>(
  record: Record<number, T> | undefined,
  fromIndex: number,
  toIndex: number,
  total: number,
): Record<number, T> {
  if (!record || fromIndex === toIndex || total <= 1) return { ...(record ?? {}) };
  const list: Array<T | undefined> = Array.from({ length: total }, (_, i) => record[i]);
  const [moved] = list.splice(fromIndex, 1);
  list.splice(toIndex, 0, moved);
  const out: Record<number, T> = {};
  list.forEach((val, idx) => {
    if (val !== undefined) out[idx] = val;
  });
  return out;
}

export function remapElementsOnDeleteSlide(
  elements: CanvasElement[] | undefined,
  deleteIndex: number,
): CanvasElement[] {
  if (!elements || elements.length === 0) return [];
  const out: CanvasElement[] = [];
  for (const el of elements) {
    const idx = el.slideIndex ?? 0;
    if (idx === deleteIndex) continue;
    out.push(idx > deleteIndex ? { ...el, slideIndex: idx - 1 } : el);
  }
  return out;
}

export function remapElementsOnMoveSlide(
  elements: CanvasElement[] | undefined,
  fromIndex: number,
  toIndex: number,
): CanvasElement[] {
  if (!elements || elements.length === 0 || fromIndex === toIndex) return elements ?? [];
  return elements.map((el) => {
    const idx = el.slideIndex ?? 0;
    if (idx === fromIndex) return { ...el, slideIndex: toIndex };
    if (fromIndex < toIndex && idx > fromIndex && idx <= toIndex) {
      return { ...el, slideIndex: idx - 1 };
    }
    if (fromIndex > toIndex && idx >= toIndex && idx < fromIndex) {
      return { ...el, slideIndex: idx + 1 };
    }
    return el;
  });
}
