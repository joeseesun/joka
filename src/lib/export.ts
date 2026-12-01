/**
 * [INPUT]: depends on ExportFormat from ../core/types, buildZipBlob from ./zip, copyPngNative/savePngNative from ../native/bridge
 * [OUTPUT]: exports copyCanvasToClipboard, downloadCanvasAsPng, downloadCanvasAsFile, downloadCanvasesAsZip, sanitizeFileName
 * [POS]: encodes canvases (PNG/JPEG/WebP, ZIP of slides) inside lib/, then hands the bytes to Go through native/bridge for the clipboard and the save panel
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { ExportFormat } from '../core/types';
import { buildZipBlob } from './zip';
import { copyPngNative, savePngNative } from '../native/bridge';

export interface CopyResult {
  ok: boolean;
  reason?: string;
}

const MIME_BY_FORMAT: Record<ExportFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

const EXT_BY_FORMAT: Record<ExportFormat, string> = {
  png: 'png',
  jpeg: 'jpg',
  webp: 'webp',
};

export function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '-')
    .trim()
    .slice(0, 36);
  return cleaned || 'inkcard-poster';
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: ExportFormat = 'png',
): Promise<Blob> {
  const mime = MIME_BY_FORMAT[format];
  const quality = format === 'png' ? undefined : 0.94;
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`${format.toUpperCase()} encoding failed`));
      },
      mime,
      quality,
    );
  });
}

export async function copyCanvasToClipboard(
  canvas: HTMLCanvasElement,
): Promise<CopyResult> {
  try {
    await copyPngNative(await canvasToBlob(canvas, 'png'));
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, reason: message };
  }
}

/** 保存单张海报。返回保存路径；用户在保存面板取消时返回 null。 */
export async function downloadCanvasAsFile(
  canvas: HTMLCanvasElement,
  titleHint: string,
  format: ExportFormat = 'png',
): Promise<string | null> {
  const blob = await canvasToBlob(canvas, format);
  const stamp = new Date().toISOString().slice(0, 10);
  const ext = EXT_BY_FORMAT[format];
  const filename = `${sanitizeFileName(titleHint)}-${stamp}.${ext}`;
  return savePngNative(filename, blob);
}

export async function downloadCanvasAsPng(
  canvas: HTMLCanvasElement,
  titleHint: string,
): Promise<string | null> {
  return downloadCanvasAsFile(canvas, titleHint, 'png');
}

export async function downloadCanvasesAsZip(
  canvases: HTMLCanvasElement[],
  titleHint: string,
  format: ExportFormat = 'png',
): Promise<string | null> {
  const ext = EXT_BY_FORMAT[format];
  const base = sanitizeFileName(titleHint);
  const entries = await Promise.all(
    canvases.map(async (canvas, idx) => {
      const blob = await canvasToBlob(canvas, format);
      const buf = new Uint8Array(await blob.arrayBuffer());
      const num = String(idx + 1).padStart(2, '0');
      return {
        name: `${base}-${num}.${ext}`,
        data: buf,
      };
    }),
  );

  const zipBlob = buildZipBlob(entries);
  const stamp = new Date().toISOString().slice(0, 10);
  const zipName = `${base}-${canvases.length}slides-${stamp}.zip`;
  return savePngNative(zipName, zipBlob);
}
