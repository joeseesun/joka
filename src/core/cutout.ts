/**
 * [INPUT]: depends on nothing for core pixel math; browser Canvas API only inside applyLocalCutoutToDataUrl
 * [OUTPUT]: exports cutoutFlatBackground, opaqueBounds, applyLocalCutoutToDataUrl
 * [POS]: zero-model instant local flat-background cutout & transparent-margin trimmer ported from qiaomu-cover-design cutout.ts inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

function borderColor(
  d: Uint8ClampedArray,
  w: number,
  h: number,
): [number, number, number] | undefined {
  const bins = new Map<number, number>();
  let total = 0;
  const add = (x: number, y: number): void => {
    const i = (y * w + x) * 4;
    const k = ((d[i]! >> 4) << 8) | ((d[i + 1]! >> 4) << 4) | (d[i + 2]! >> 4);
    bins.set(k, (bins.get(k) ?? 0) + 1);
    total++;
  };
  for (let x = 0; x < w; x++) {
    add(x, 0);
    add(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    add(0, y);
    add(w - 1, y);
  }
  let best = 0;
  let bestN = 0;
  for (const [k, n] of bins) {
    if (n > bestN) {
      best = k;
      bestN = n;
    }
  }
  if (total === 0 || bestN / total < 0.58) return undefined;
  return [((best >> 8) & 15) * 17, ((best >> 4) & 15) * 17, (best & 15) * 17];
}

export interface CutoutResult {
  data: Uint8ClampedArray;
  removedRatio: number;
}

/**
 * Flood-fills flat border background inward (preserving subject interior),
 * removes tiny specks, and feather-blends silhouette edges locally in <20ms.
 */
export function cutoutFlatBackground(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  tolerance = 54,
): CutoutResult | undefined {
  const key = borderColor(src, w, h);
  if (!key) return undefined;

  const d = new Uint8ClampedArray(src);
  const n = w * h;
  const gone = new Uint8Array(n);
  const near = (p: number): boolean => {
    const i = p * 4;
    return Math.hypot(d[i]! - key[0], d[i + 1]! - key[1], d[i + 2]! - key[2]) <= tolerance;
  };

  const stack: number[] = [];
  const seed = (p: number): void => {
    if (!gone[p] && near(p)) {
      gone[p] = 1;
      stack.push(p);
    }
  };
  for (let x = 0; x < w; x++) {
    seed(x);
    seed((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    seed(y * w);
    seed(y * w + w - 1);
  }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w;
    const y = (p / w) | 0;
    if (x > 0) seed(p - 1);
    if (x < w - 1) seed(p + 1);
    if (y > 0) seed(p - w);
    if (y < h - 1) seed(p + w);
  }

  let removed = 0;
  for (let p = 0; p < n; p++) if (gone[p]) removed++;

  // Remove isolated tiny noise islands
  const seen = new Uint8Array(n);
  const minArea = Math.max(20, Math.round(n * 0.0012));
  const comp: number[] = [];
  for (let start = 0; start < n; start++) {
    if (gone[start] || seen[start]) continue;
    comp.length = 0;
    stack.length = 0;
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const p = stack.pop()!;
      comp.push(p);
      const x = p % w;
      const y = (p / w) | 0;
      if (x > 0 && !gone[p - 1] && !seen[p - 1]) {
        seen[p - 1] = 1;
        stack.push(p - 1);
      }
      if (x < w - 1 && !gone[p + 1] && !seen[p + 1]) {
        seen[p + 1] = 1;
        stack.push(p + 1);
      }
      if (y > 0 && !gone[p - w] && !seen[p - w]) {
        seen[p - w] = 1;
        stack.push(p - w);
      }
      if (y < h - 1 && !gone[p + w] && !seen[p + w]) {
        seen[p + w] = 1;
        stack.push(p + w);
      }
    }
    if (comp.length < minArea) {
      for (const p of comp) {
        gone[p] = 1;
        removed++;
      }
    }
  }

  const removedRatio = removed / n;
  if (removedRatio < 0.05 || removedRatio > 0.96) return undefined;

  for (let p = 0; p < n; p++) {
    const i = p * 4;
    if (gone[p]) {
      d[i + 3] = 0;
      continue;
    }
    const x = p % w;
    const y = (p / w) | 0;
    const edge =
      (x > 0 && gone[p - 1]) ||
      (x < w - 1 && gone[p + 1]) ||
      (y > 0 && gone[p - w]) ||
      (y < h - 1 && gone[p + w]);
    if (!edge) continue;
    const dist = Math.hypot(d[i]! - key[0], d[i + 1]! - key[1], d[i + 2]! - key[2]);
    d[i + 3] = Math.round(255 * Math.min(1, Math.max(0.2, (dist - tolerance) / (tolerance * 1.4))));
  }

  return { data: d, removedRatio };
}

export function opaqueBounds(
  d: Uint8ClampedArray,
  w: number,
  h: number,
): { x: number; y: number; w: number; h: number } | undefined {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3]! > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? undefined : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export async function applyLocalCutoutToDataUrl(rawDataUrl: string): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = rawDataUrl;
  });
  if (!img || img.naturalWidth === 0 || img.naturalHeight === 0) return null;

  const maxSide = 960;
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  if (!wctx) return null;
  wctx.drawImage(img, 0, 0, w, h);
  const imgData = wctx.getImageData(0, 0, w, h);
  const res = cutoutFlatBackground(imgData.data, w, h);
  if (!res) return null;

  const outData = new ImageData(new Uint8ClampedArray(res.data), w, h);
  wctx.putImageData(outData, 0, 0);

  const bounds = opaqueBounds(res.data, w, h);
  if (!bounds) return work.toDataURL('image/png');
  const pad = 8;
  const out = document.createElement('canvas');
  out.width = bounds.w + pad * 2;
  out.height = bounds.h + pad * 2;
  const octx = out.getContext('2d');
  if (!octx) return work.toDataURL('image/png');
  octx.drawImage(work, bounds.x, bounds.y, bounds.w, bounds.h, pad, pad, bounds.w, bounds.h);
  return out.toDataURL('image/png');
}
