/**
 * [INPUT]: depends on autoHighlightGoldenSentence and hasHighlightMarkers from ./goldenSentence
 * [OUTPUT]: exports smartPolishPosterText for 1-click PDF unwrap, CJK punctuation & curly-quote polish, title promotion, and golden-sentence highlight
 * [POS]: pure editorial text-polishing utility inside core/, protecting URLs and inline code spans
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import {
  autoHighlightGoldenSentence,
  hasHighlightMarkers,
} from './goldenSentence';

const BLOCK_PREFIX_RE =
  /^(?:#{1,6}\s+|>\s?|::\s+|(?:[-*+]|•|▪|◦)\s+\[[ xX]\]\s+|(?:[-*+·]\s+|[•▪◦]\s*)|\d{1,3}(?:[.)）]\s+|、\s*)|!\[[^\]]*\]\([^)\s]+\)$|(`{3,}|~{3,})|([-*_=])\1{2,}$)/;
const TERMINAL_PUNCT_RE = /[。！？!?：:；;”）』》」.]$/;

function polishCjkPunctuation(segment: string): string {
  return segment
    .replace(/"([^"\n]*[\u4e00-\u9fff][^"\n]*)"/g, '“$1”')
    .replace(/\(\s*([^()\n]*[\u4e00-\u9fff][^()\n]*)\s*\)/g, '（$1）')
    .replace(/([\u4e00-\u9fff」』》）”])\s*,\s*/g, '$1，')
    .replace(/([\u4e00-\u9fff」』》）”])\s*!\s*/g, '$1！')
    .replace(/([\u4e00-\u9fff」』》）”])\s*\?\s*/g, '$1？')
    .replace(/([\u4e00-\u9fff」』》）”])\s*;\s*/g, '$1；')
    .replace(/([\u4e00-\u9fff」』》）”])\s*:\s*(?=[\u4e00-\u9fff「『《（“])/g, '$1：')
    .replace(/([\u4e00-\u9fff」』》）”])\s*\.{3,}/g, '$1……')
    .replace(/([\u4e00-\u9fff])\s*--\s*([\u4e00-\u9fff])/g, '$1——$2');
}

function polishOutsideProtectedSpans(text: string): string {
  const protectedRe = /(https?:\/\/[^\s]+|`[^`\n]+?`)/g;
  const parts = text.split(protectedRe);
  return parts
    .map((part, idx) => (idx % 2 === 1 ? part : polishCjkPunctuation(part)))
    .join('');
}

function unwrapPdfLines(lines: string[]): string[] {
  const out: string[] = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i]!;
    const trimmedCur = cur.trim();
    if (/^(`{3,}|~{3,})/.test(trimmedCur)) {
      inFence = !inFence;
      out.push(cur);
      continue;
    }
    if (inFence || !trimmedCur) {
      out.push(trimmedCur ? cur : '');
      continue;
    }

    let merged = cur;
    while (
      i + 1 < lines.length &&
      lines[i + 1]!.trim() !== '' &&
      !BLOCK_PREFIX_RE.test(merged.trim()) &&
      !BLOCK_PREFIX_RE.test(lines[i + 1]!.trim()) &&
      [...merged.replace(/\s+/g, '')].length >= 26 &&
      !TERMINAL_PUNCT_RE.test(merged.trim())
    ) {
      const next = lines[i + 1]!.trim();
      const joiner =
        /[A-Za-z0-9]$/.test(merged) && /^[A-Za-z0-9]/.test(next) ? ' ' : '';
      merged = `${merged}${joiner}${next}`;
      i += 1;
    }
    out.push(merged);
  }
  return out;
}

export function smartPolishPosterText(raw: string): string {
  const normalized = raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => {
      const trimmed = l.trim();
      if (!trimmed) return '';
      // Preserve leading indentation for nested lists and indented lines
      const leading = l.match(/^[ \t]+/)?.[0] ?? '';
      return leading && BLOCK_PREFIX_RE.test(trimmed)
        ? `${leading.replace(/\t/g, '  ')}${trimmed}`
        : trimmed;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!normalized) return raw;

  const unwrapped = unwrapPdfLines(normalized.split('\n'))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');

  const punctuated = polishOutsideProtectedSpans(unwrapped);

  const blocks = punctuated.split(/\n\n+/);
  const hasHeading = blocks.some((b) => /^#{1,3}\s+/.test(b));
  let promoted = punctuated;

  if (!hasHeading && blocks.length >= 2) {
    const first = blocks[0]!;
    const isSingleLine = !first.includes('\n');
    const plainFirst = first.replace(/[*=]/g, '').trim();
    if (
      isSingleLine &&
      !BLOCK_PREFIX_RE.test(first) &&
      [...plainFirst].length >= 2 &&
      [...plainFirst].length <= 22 &&
      !TERMINAL_PUNCT_RE.test(plainFirst)
    ) {
      promoted = [`# ${first}`, ...blocks.slice(1)].join('\n\n');
    }
  }

  return hasHighlightMarkers(promoted)
    ? promoted
    : autoHighlightGoldenSentence(promoted);
}
