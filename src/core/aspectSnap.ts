/**
 * [INPUT]: depends on nothing (pure geometry & aspect-ratio snapping math)
 * [OUTPUT]: exports PHOTO_ASPECT_PRESETS, MIN_PHOTO_ASPECT, MAX_PHOTO_ASPECT, snapAspectRatio, formatAspectRatioLabel
 * [POS]: shared aspect-ratio presets, magnetic snap thresholds, and ratio label formatting for canvas drag handles and AuthorPanel inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

export const MIN_PHOTO_ASPECT = 0.65;
export const MAX_PHOTO_ASPECT = 2.6;

export interface AspectPreset {
  id: string;
  label: string;
  ratio: number;
}

export const PHOTO_ASPECT_PRESETS: AspectPreset[] = [
  { id: '21:9', label: '21:9', ratio: 21 / 9 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '3:2', label: '3:2', ratio: 3 / 2 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
];

const SNAP_THRESHOLD = 0.04;

export function clampAspectRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return 16 / 9;
  return Math.max(MIN_PHOTO_ASPECT, Math.min(MAX_PHOTO_ASPECT, ratio));
}

export function snapAspectRatio(
  rawRatio: number,
  naturalRatio?: number,
): { ratio: number; label: string; snapped: boolean } {
  const clamped = clampAspectRatio(rawRatio);

  if (
    typeof naturalRatio === 'number' &&
    Number.isFinite(naturalRatio) &&
    naturalRatio >= MIN_PHOTO_ASPECT &&
    naturalRatio <= MAX_PHOTO_ASPECT &&
    Math.abs(clamped - naturalRatio) <= SNAP_THRESHOLD
  ) {
    return {
      ratio: Number(naturalRatio.toFixed(3)),
      label: '原图',
      snapped: true,
    };
  }

  let best: AspectPreset | null = null;
  let bestDist = SNAP_THRESHOLD;
  for (const preset of PHOTO_ASPECT_PRESETS) {
    const dist = Math.abs(clamped - preset.ratio);
    if (dist <= bestDist) {
      bestDist = dist;
      best = preset;
    }
  }

  if (best) {
    return {
      ratio: Number(best.ratio.toFixed(3)),
      label: best.label,
      snapped: true,
    };
  }

  const rounded = Number(clamped.toFixed(2));
  return {
    ratio: rounded,
    label: `${rounded.toFixed(2)}:1`,
    snapped: false,
  };
}

export function formatAspectRatioLabel(
  ratio: number | undefined,
  naturalRatio?: number,
): string {
  if (ratio === undefined || !Number.isFinite(ratio)) return '自动';
  if (
    typeof naturalRatio === 'number' &&
    Number.isFinite(naturalRatio) &&
    Math.abs(ratio - naturalRatio) <= 0.025
  ) {
    return '原图';
  }
  for (const preset of PHOTO_ASPECT_PRESETS) {
    if (Math.abs(ratio - preset.ratio) <= 0.025) {
      return preset.label;
    }
  }
  return `${ratio.toFixed(2)}:1`;
}

/**
 * Google Photos / Medium Justified adaptive multi-image row layout.
 * Given 2..4 images' natural aspect ratios (w/h), assigns every image the exact same row height
 * and proportional width so landscape & portrait photos sit side-by-side without awkward cropping.
 */
export function computeAdaptiveImageRowLayout(
  naturalRatios: number[],
  totalWidth: number,
  gap: number,
  options: {
    equalSplit?: boolean;
    maxRowH: number;
    minRowH?: number;
    customRowAspect?: number;
  },
): { cellWidths: number[]; rowHeight: number } {
  const count = Math.max(1, naturalRatios.length);
  const usableW = Math.max(count * 40, Math.round(totalWidth - gap * (count - 1)));
  const minH = options.minRowH ?? 120;
  const maxH = Math.max(minH, Math.round(options.maxRowH));

  if (options.equalSplit || count === 1) {
    const baseW = Math.floor(usableW / count);
    const cellWidths = Array.from({ length: count }, (_, idx) =>
      idx === count - 1 ? usableW - baseW * (count - 1) : baseW,
    );
    const idealH =
      options.customRowAspect && Number.isFinite(options.customRowAspect)
        ? Math.round(totalWidth / options.customRowAspect)
        : Math.round(baseW * (count === 2 ? 0.82 : count === 3 ? 0.95 : 1.0));
    return {
      cellWidths,
      rowHeight: Math.max(minH, Math.min(maxH, idealH)),
    };
  }

  // Clamp each image's aspect ratio so extreme slivers or panoramas stay visually balanced
  const clamped = naturalRatios.map((r) =>
    Number.isFinite(r) && r > 0 ? Math.max(0.48, Math.min(2.35, r)) : 1.2,
  );
  const sumR = clamped.reduce((a, b) => a + b, 0);
  const minShare = Math.min(0.22, 0.7 / count);
  const weights = clamped.map((r) => Math.max(minShare, r / sumR));
  const weightSum = weights.reduce((a, b) => a + b, 0);

  const cellWidths: number[] = [];
  let allocated = 0;
  for (let i = 0; i < count; i++) {
    if (i === count - 1) {
      cellWidths.push(Math.max(40, usableW - allocated));
    } else {
      const w = Math.max(40, Math.round((usableW * weights[i]!) / weightSum));
      cellWidths.push(w);
      allocated += w;
    }
  }

  const idealH =
    options.customRowAspect && Number.isFinite(options.customRowAspect)
      ? Math.round(totalWidth / options.customRowAspect)
      : Math.round(usableW / sumR);
  return {
    cellWidths,
    rowHeight: Math.max(minH, Math.min(maxH, idealH)),
  };
}
