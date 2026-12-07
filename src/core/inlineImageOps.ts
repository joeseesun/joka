/**
 * [INPUT]: depends on parseInlineImageSource and formatInlineImageSource from ./markdown
 * [OUTPUT]: exports removeInlineImageFromText, replaceInlineImageInText, insertSideBySideImageInText, swapInlineImagesInText, splitImageRowToStackInText
 * [POS]: pure Markdown inline-image manipulation helpers backing on-canvas delete, replace, side-by-side insertion, reordering, and row-to-stack splitting inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { formatInlineImageSource, parseInlineImageSource } from './markdown';

const IMG_LINE_RE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;

function findImageLineIndexBySrc(lines: string[], src: string): number {
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i]!.trim().match(IMG_LINE_RE);
    if (!m?.[2]) continue;
    if (parseInlineImageSource(m[2]).src === src) return i;
  }
  return -1;
}

function collapseExcessBlanks(lines: string[]): string {
  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function removeInlineImageFromText(text: string, targetSrc: string): string {
  const lines = text.split('\n');
  const idx = findImageLineIndexBySrc(lines, targetSrc);
  if (idx === -1) return text;
  lines.splice(idx, 1);
  return collapseExcessBlanks(lines);
}

export function replaceInlineImageInText(
  text: string,
  oldSrc: string,
  newSrc: string,
): string {
  const lines = text.split('\n');
  const idx = findImageLineIndexBySrc(lines, oldSrc);
  if (idx === -1) return text;
  const m = lines[idx]!.trim().match(IMG_LINE_RE);
  if (!m?.[2]) return text;
  const { layout } = parseInlineImageSource(m[2]);
  lines[idx] = `![${m[1] ?? ''}](${formatInlineImageSource(newSrc, layout)})`;
  return lines.join('\n');
}

export function insertSideBySideImageInText(
  text: string,
  anchorSrc: string,
  newSrc: string,
  side: 'left' | 'right' = 'right',
  alt = '',
): string {
  const lines = text.split('\n');
  const idx = findImageLineIndexBySrc(lines, anchorSrc);
  const newLine = `![${alt}](${formatInlineImageSource(newSrc, 'grid')})`;
  if (idx === -1) {
    return text.trim() ? `${text.trim()}\n\n${newLine}` : newLine;
  }
  // Ensure anchor line uses #grid so consecutive pairing is explicit and survives wide/card
  const m = lines[idx]!.trim().match(IMG_LINE_RE);
  if (m?.[2]) {
    const parsed = parseInlineImageSource(m[2]);
    lines[idx] = `![${m[1] ?? ''}](${formatInlineImageSource(parsed.src, 'grid')})`;
  }
  const insertAt = side === 'left' ? idx : idx + 1;
  lines.splice(insertAt, 0, newLine);
  return lines.join('\n');
}

export function swapInlineImagesInText(
  text: string,
  srcA: string,
  srcB: string,
): string {
  const lines = text.split('\n');
  const idxA = findImageLineIndexBySrc(lines, srcA);
  const idxB = findImageLineIndexBySrc(lines, srcB);
  if (idxA === -1 || idxB === -1 || idxA === idxB) return text;
  const tmp = lines[idxA]!;
  lines[idxA] = lines[idxB]!;
  lines[idxB] = tmp;
  return lines.join('\n');
}

export function splitImageRowToStackInText(text: string, rowSrcs: string[]): string {
  if (rowSrcs.length < 2) return text;
  const lines = text.split('\n');
  const indices = rowSrcs
    .map((s) => findImageLineIndexBySrc(lines, s))
    .filter((i) => i !== -1)
    .sort((a, b) => a - b);
  if (indices.length < 2) return text;

  const first = indices[0]!;
  const last = indices[indices.length - 1]!;
  const rebuilt: string[] = [];
  for (let i = first; i <= last; i++) {
    const trimmed = lines[i]!.trim();
    const m = trimmed.match(IMG_LINE_RE);
    if (m?.[2]) {
      const parsed = parseInlineImageSource(m[2]);
      if (rebuilt.length > 0) rebuilt.push('');
      rebuilt.push(`![${m[1] ?? ''}](${formatInlineImageSource(parsed.src, 'contain')})`);
    } else if (trimmed) {
      rebuilt.push(lines[i]!);
    }
  }
  lines.splice(first, last - first + 1, ...rebuilt);
  return collapseExcessBlanks(lines);
}
