/**
 * [INPUT]: depends on ExportFormat/PosterInput/PosterSlide from ../core/types, copyPngNative/savePngNative/saveFolderNative from ../native/bridge
 * [OUTPUT]: exports formatLocalDate, cleanTitleSegment, extractTopicTitle, extractSlideSubtitle, buildSingleExportName, buildFolderExportPlan, copyCanvasToClipboard, downloadCanvasAsPng, downloadCanvasAsFile, downloadCanvasesAsFolder, sanitizeFileName
 * [POS]: derives human-readable content-first filenames & Plan A + Style 2 folder/slide naming using local date, encodes canvases (PNG/JPEG/WebP), and hands bytes to Go through native/bridge
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { ExportFormat, PosterInput } from '../core/types';
import { copyPngNative, saveFolderNative, savePngNative } from '../native/bridge';
import { embedRecipeInPngBlob, type EmbeddedPngRecipe } from './pngRecipe';

export interface CopyResult {
  ok: boolean;
  reason?: string;
}

export interface ExportNamingInput {
  text?: string;
  kicker?: string;
  attribution?: string;
}

export interface ExportSlideSummary {
  text: string;
  isCover?: boolean;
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

const DEFAULT_EXPORT_TITLE = 'Joka海报';

export function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '-')
    .trim()
    .slice(0, 36);
  return cleaned || DEFAULT_EXPORT_TITLE;
}

/** Formats a Date as local YYYY-MM-DD instead of UTC to avoid off-by-one day names. */
export function formatLocalDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Strips Markdown syntax, ordinal prefixes, and filename-unsafe punctuation into a concise segment. */
export function cleanTitleSegment(raw: string, maxChars: number): string {
  let s = raw
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|==|~~|`)/g, '')
    .replace(/^\s*#{1,6}\s*/, '')
    .replace(/^[\s>*-]+/, '')
    .replace(/^[①②③④⑤⑥⑦⑧⑨⑩]\s*/, '')
    .replace(/^\d+[.、)）]\s+/, '')
    .replace(/[：:｜|]+/g, '-')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[.\-\s]+|[.\-\s，,。！？!?；;…—]+$/g, '');

  if (s.length > maxChars) {
    s = s.slice(0, maxChars).replace(/[.\-\s，,。！？!?；;…—]+$/g, '');
  }
  return s;
}

function meaningfulLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 &&
        line !== '===' &&
        !/^[-*_]{3,}$/.test(line) &&
        !/^!\[[^\]]*\]\([^)]*\)$/.test(line) &&
        !/^https?:\/\/\S+$/i.test(line),
    );
}

function firstClause(line: string): string {
  const stripped = line.replace(/^[\s>*-]+/, '').trim();
  const match = stripped.match(/^(.+?)[。！？!?]/);
  return match?.[1] ? match[1] : stripped;
}

/** Extracts a topic title prioritizing actual content headings/lines over capture attribution. */
export function extractTopicTitle(input: ExportNamingInput | string): string {
  if (typeof input === 'string') {
    return cleanTitleSegment(input, 18) || DEFAULT_EXPORT_TITLE;
  }

  const lines = meaningfulLines(input.text ?? '');
  const headingLine = lines.find((line) => /^#{1,6}\s+/.test(line));
  if (headingLine) {
    const cleaned = cleanTitleSegment(headingLine, 18);
    if (cleaned) return cleaned;
  }

  for (const line of lines) {
    const cleaned = cleanTitleSegment(firstClause(line), 18);
    if (cleaned) return cleaned;
  }

  const fromKicker = cleanTitleSegment(input.kicker ?? '', 18);
  if (fromKicker) return fromKicker;

  const fromAttribution = cleanTitleSegment(input.attribution ?? '', 18);
  if (fromAttribution) return fromAttribution;

  return DEFAULT_EXPORT_TITLE;
}

/** Extracts a concise per-slide subtitle for Style 2 inner image filenames. */
export function extractSlideSubtitle(slideText: string): string {
  const lines = meaningfulLines(slideText);
  const headingLine = lines.find((line) => /^#{1,6}\s+/.test(line));
  if (headingLine) {
    const cleaned = cleanTitleSegment(headingLine, 14);
    if (cleaned) return cleaned;
  }
  for (const line of lines) {
    const cleaned = cleanTitleSegment(firstClause(line), 14);
    if (cleaned) return cleaned;
  }
  return '';
}

export interface SingleSlideNamingInfo {
  index: number;
  total: number;
  text: string;
  isCover?: boolean;
}

export function buildSingleExportName(
  input: ExportNamingInput | string,
  format: ExportFormat = 'png',
  date: Date = new Date(),
  slideInfo?: SingleSlideNamingInfo,
): string {
  const title = extractTopicTitle(input);
  const ext = EXT_BY_FORMAT[format];
  const dateStr = formatLocalDate(date);
  if (slideInfo && slideInfo.total > 1) {
    const num = String(slideInfo.index + 1).padStart(2, '0');
    const sub = extractSlideSubtitle(slideInfo.text);
    if (slideInfo.isCover) {
      return `${title}-${num}-封面-${dateStr}.${ext}`;
    }
    if (sub && sub !== title) {
      return `${title}-${num}-${sub}-${dateStr}.${ext}`;
    }
    return `${title}-${num}-${dateStr}.${ext}`;
  }
  return `${title}-${dateStr}.${ext}`;
}

export function buildFolderExportPlan(
  input: ExportNamingInput | string,
  slides: ExportSlideSummary[],
  format: ExportFormat = 'png',
  date: Date = new Date(),
): { folderName: string; fileNames: string[] } {
  const title = extractTopicTitle(input);
  const ext = EXT_BY_FORMAT[format];
  const folderName = `${title}-${slides.length}张-${formatLocalDate(date)}`;
  const fileNames = slides.map((slide, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const sub = extractSlideSubtitle(slide.text);
    if (slide.isCover) {
      return sub ? `${num}-封面-${sub}.${ext}` : `${num}-封面.${ext}`;
    }
    return sub ? `${num}-${sub}.${ext}` : `${num}.${ext}`;
  });
  return { folderName, fileNames };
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
  embeddedRecipe?: EmbeddedPngRecipe,
): Promise<CopyResult> {
  try {
    let blob = await canvasToBlob(canvas, 'png');
    if (embeddedRecipe) {
      blob = await embedRecipeInPngBlob(blob, embeddedRecipe);
    }
    await copyPngNative(blob);
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, reason: message };
  }
}

/** 保存单张海报。返回保存路径；用户在保存面板取消时返回 null。 */
export async function downloadCanvasAsFile(
  canvas: HTMLCanvasElement,
  inputOrHint: ExportNamingInput | PosterInput | string,
  format: ExportFormat = 'png',
  slideInfo?: SingleSlideNamingInfo,
  embeddedRecipe?: EmbeddedPngRecipe,
): Promise<string | null> {
  let blob = await canvasToBlob(canvas, format);
  if (format === 'png' && embeddedRecipe) {
    blob = await embedRecipeInPngBlob(blob, embeddedRecipe);
  }
  const filename = buildSingleExportName(inputOrHint, format, new Date(), slideInfo);
  return savePngNative(filename, blob);
}

export async function downloadCanvasAsPng(
  canvas: HTMLCanvasElement,
  inputOrHint: ExportNamingInput | PosterInput | string,
  embeddedRecipe?: EmbeddedPngRecipe,
): Promise<string | null> {
  return downloadCanvasAsFile(canvas, inputOrHint, 'png', undefined, embeddedRecipe);
}

export async function downloadCanvasesAsFolder(
  canvases: HTMLCanvasElement[],
  inputOrHint: ExportNamingInput | PosterInput | string,
  format: ExportFormat = 'png',
  slides?: ExportSlideSummary[],
  embeddedRecipe?: EmbeddedPngRecipe,
): Promise<string | null> {
  const slideList =
    slides && slides.length === canvases.length
      ? slides
      : canvases.map(() => ({ text: '' }));
  const { folderName, fileNames } = buildFolderExportPlan(
    inputOrHint,
    slideList,
    format,
  );
  const files = await Promise.all(
    canvases.map(async (canvas, idx) => {
      let blob = await canvasToBlob(canvas, format);
      if (format === 'png' && embeddedRecipe) {
        blob = await embedRecipeInPngBlob(blob, embeddedRecipe);
      }
      return {
        name: fileNames[idx]!,
        blob,
      };
    }),
  );
  return saveFolderNative(folderName, files);
}
