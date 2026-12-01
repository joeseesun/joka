/**
 * [INPUT]: depends on PhotoMode from ../core/types
 * [OUTPUT]: exports saveMediaDataUrl, loadMediaDataUrl, savePhotoMode, loadPhotoMode, compressImageFile, loadHtmlImage
 * [POS]: kv.ts media persistence (avatar, photo, and custom QR image) and image compression helper inside lib/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { PhotoMode } from '../core/types';
import { kvGet, kvRemove, kvSet } from './kv';

const MEDIA_KEYS = {
  avatar: 'inkcard_media_avatar_v1',
  photo: 'inkcard_media_photo_v1',
  qr: 'inkcard_media_qr_v1',
  photoMode: 'inkcard_media_photo_mode_v1',
} as const;

const VALID_PHOTO_MODES = new Set<PhotoMode>([
  'none',
  'top',
  'polaroid',
  'backdrop',
  'cinema-sub',
]);

export async function saveMediaDataUrl(
  kind: 'avatar' | 'photo' | 'qr',
  dataUrl: string | null,
): Promise<void> {
  if (dataUrl) kvSet(MEDIA_KEYS[kind], dataUrl);
  else kvRemove(MEDIA_KEYS[kind]);
}

export async function loadMediaDataUrl(
  kind: 'avatar' | 'photo' | 'qr',
): Promise<string | null> {
  const val = kvGet<unknown>(MEDIA_KEYS[kind]);
  return typeof val === 'string' && val ? val : null;
}

export async function savePhotoMode(mode: PhotoMode): Promise<void> {
  kvSet(MEDIA_KEYS.photoMode, mode);
}

export async function loadPhotoMode(): Promise<PhotoMode> {
  const raw = kvGet<unknown>(MEDIA_KEYS.photoMode);
  return typeof raw === 'string' && VALID_PHOTO_MODES.has(raw as PhotoMode)
    ? (raw as PhotoMode)
    : 'none';
}

export function loadHtmlImage(src: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function compressImageFile(
  file: File,
  maxDim: number,
  quality = 0.86,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择图片文件（PNG / JPG / WebP）');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('无法读取该图片文件'));
      el.src = objectUrl;
    });

    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, maxDim / Math.max(iw, ih));
    const w = Math.max(1, Math.round(iw * scale));
    const h = Math.max(1, Math.round(ih * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('浏览器画布不可用');
    ctx.drawImage(img, 0, 0, w, h);

    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) return webp;
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
