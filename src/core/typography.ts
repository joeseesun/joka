/**
 * [INPUT]: depends on PosterLayoutKind, PosterRatioId from ./types and InlineRun from ./markdown
 * [OUTPUT]: exports StyledToken, LayoutLine, LayoutOutput, cleanExtractedText, applyPanguSpacing, getCjkPunctuationKerning, parseRichRuns, tokenizeRuns, tokenizeInlineRuns, measureTokenList, layoutStyledRuns, layoutParagraphs, stripHighlightMarkers, computeAutoFontSize
 * [POS]: pure Chinese/English typesetting engine with bold/code-aware measurement, CJK kinsoku, optical punctuation kerning, and orphan-line balancing inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { PosterLayoutKind, PosterRatioId } from './types';
import type { InlineRun } from './markdown';

export interface TextRun {
  text: string;
  highlight: boolean;
}

export interface StyledToken {
  text: string;
  bold: boolean;
  highlight: boolean;
  isSpace: boolean;
  code?: boolean;
}

export interface LayoutLine {
  tokens: StyledToken[];
  width: number;
  paragraphEnd: boolean;
}

export interface LayoutOutput {
  lines: LayoutLine[];
  truncated: boolean;
}

export type TokenMeasureFn = (text: string, bold: boolean, code?: boolean) => number;

const NO_START =
  /^[，。、：；！？）」』》〉】〕〗”’,.!?;:\])…—~·%‰°℃℉]/;
const NO_END = /^[（「『《〈【〔〖“‘(\[]$/;
const CLOSE_CJK_PUNCT = /^[，。、：；！？）」』》〉】〕〗”’]$/;
const OPEN_CJK_PUNCT = /^[（「『《〈【〔〖“‘]$/;

/**
 * Computes negative optical kerning (in px) for consecutive full-width CJK punctuation
 * pairs (e.g. `》，「` or `。“`) to prevent excessive half-em whitespace gaps.
 */
export function getCjkPunctuationKerning(
  prevText: string,
  nextText: string,
  prevWidth: number,
  nextWidth: number,
): number {
  const prevClose = CLOSE_CJK_PUNCT.test(prevText);
  const nextClose = CLOSE_CJK_PUNCT.test(nextText);
  const prevOpen = OPEN_CJK_PUNCT.test(prevText);
  const nextOpen = OPEN_CJK_PUNCT.test(nextText);

  if (prevClose && nextClose) return -Math.round(prevWidth * 0.38);
  if (prevClose && nextOpen) return -Math.round(Math.min(prevWidth, nextWidth) * 0.36);
  if (prevOpen && nextOpen) return -Math.round(prevWidth * 0.32);
  return 0;
}

export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Inserts subtle spacing between CJK characters and ASCII alphanumeric runs while preserving
 * `` `code` ``, `==highlight==`, and `**bold**` markers and line breaks.
 */
export function applyPanguSpacing(text: string): string {
  const parts = text.split(/(`[^`\n]+?`|==.+?==|\*\*.+?\*\*)/g);
  const spaceBetween = (segment: string) =>
    segment
      .replace(/([\u4e00-\u9fff\u3400-\u4dbf])([A-Za-z0-9@#&])/g, '$1 $2')
      .replace(/([A-Za-z0-9%@#&])([\u4e00-\u9fff\u3400-\u4dbf])/g, '$1 $2');

  return parts
    .map((part) => {
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return part;
      }
      if (
        (part.startsWith('==') && part.endsWith('==') && part.length > 4) ||
        (part.startsWith('**') && part.endsWith('**') && part.length > 4)
      ) {
        const inner = part.slice(2, -2);
        return `${part.slice(0, 2)}${spaceBetween(inner)}${part.slice(-2)}`;
      }
      return spaceBetween(part);
    })
    .join('');
}

/** Parses `==highlight==` syntax inside a single plain paragraph. */
export function parseRichRuns(paragraph: string): TextRun[] {
  const runs: TextRun[] = [];
  const regex = /==([^=\n]+?)==/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(paragraph)) !== null) {
    if (match.index > lastIndex) {
      runs.push({ text: paragraph.slice(lastIndex, match.index), highlight: false });
    }
    if (match[1]) {
      runs.push({ text: match[1], highlight: true });
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < paragraph.length) {
    runs.push({ text: paragraph.slice(lastIndex), highlight: false });
  }

  return runs.length > 0 ? runs : [{ text: paragraph, highlight: false }];
}

const TOKEN_PATTERN = /[A-Za-z0-9'’_\-./]+|[ \t]+|./gu;

export function tokenizeInlineRuns(runs: InlineRun[]): StyledToken[] {
  const tokens: StyledToken[] = [];
  for (const run of runs) {
    if (run.code) {
      const codePieces = run.text.split(/(\s+)/).filter(Boolean);
      for (const piece of codePieces) {
        const isSpace = /^[ \t]+$/.test(piece);
        tokens.push({
          text: piece,
          bold: false,
          highlight: run.highlight,
          isSpace,
          code: !isSpace,
        });
      }
      continue;
    }
    const pieces = run.text.match(TOKEN_PATTERN) ?? [];
    for (const piece of pieces) {
      tokens.push({
        text: piece,
        bold: run.bold,
        highlight: run.highlight,
        isSpace: /^[ \t]+$/.test(piece),
      });
    }
  }
  return tokens;
}

export function tokenizeRuns(runs: TextRun[]): StyledToken[] {
  return tokenizeInlineRuns(
    runs.map((r) => ({ text: r.text, bold: false, highlight: r.highlight })),
  );
}

export function measureTokenList(
  tokens: StyledToken[],
  measureText: TokenMeasureFn,
  letterSpacing: number,
): number {
  if (tokens.length === 0) return 0;
  const widths = tokens.map((t) => measureText(t.text, t.bold, t.code));
  let total = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    total += widths[i]!;
    if (i < tokens.length - 1) {
      const next = tokens[i + 1]!;
      if (letterSpacing !== 0) {
        const extraCount = Math.max(1, [...t.text].length);
        total += letterSpacing * (t.isSpace ? 0 : extraCount * 0.45);
      }
      if (!t.isSpace && !next.isSpace && !t.code && !next.code) {
        total += getCjkPunctuationKerning(t.text, next.text, widths[i]!, widths[i + 1]!);
      }
    }
  }
  return total;
}

function trimTrailingSpaces(tokens: StyledToken[]): StyledToken[] {
  let end = tokens.length;
  while (end > 0 && tokens[end - 1]?.isSpace) end--;
  return tokens.slice(0, end);
}

function wrapSingleTokenSequence(
  tokens: StyledToken[],
  measureText: TokenMeasureFn,
  maxWidth: number,
  letterSpacing: number,
  remainingLimit?: number,
  firstLinesIndent?: { count: number; width: number },
): { lines: LayoutLine[]; truncated: boolean } {
  const lines: LayoutLine[] = [];
  let truncated = false;
  let current: StyledToken[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    if (current.length === 0 && tok.isSpace) continue;

    const candidate = [...current, tok];
    const trimmedCandidate = trimTrailingSpaces(candidate);
    const width = measureTokenList(trimmedCandidate, measureText, letterSpacing);
    const lineLimitW =
      firstLinesIndent && lines.length < firstLinesIndent.count
        ? Math.max(100, maxWidth - firstLinesIndent.width)
        : maxWidth;

    if (width > lineLimitW && current.length > 0) {
      let pushedLine: StyledToken[];
      let nextStartTokens: StyledToken[] = [];

      const lastTok = current[current.length - 1];
      if (NO_START.test(tok.text) && current.length > 1) {
        const carried = current.pop()!;
        pushedLine = trimTrailingSpaces(current);
        nextStartTokens = [carried, tok];
      } else if (lastTok && NO_END.test(lastTok.text) && current.length > 1) {
        const opening = current.pop()!;
        pushedLine = trimTrailingSpaces(current);
        nextStartTokens = tok.isSpace ? [opening] : [opening, tok];
      } else {
        pushedLine = trimTrailingSpaces(current);
        nextStartTokens = tok.isSpace ? [] : [tok];
      }

      lines.push({
        tokens: pushedLine,
        width: measureTokenList(pushedLine, measureText, letterSpacing),
        paragraphEnd: false,
      });

      current = nextStartTokens;

      if (remainingLimit && lines.length >= remainingLimit) {
        truncated = i < tokens.length - 1 || current.length > 0;
        break;
      }
    } else {
      current = candidate;
    }
  }

  if (!truncated) {
    const finalLine = trimTrailingSpaces(current);
    if (finalLine.length > 0) {
      lines.push({
        tokens: finalLine,
        width: measureTokenList(finalLine, measureText, letterSpacing),
        paragraphEnd: true,
      });
    }
  }

  return { lines, truncated };
}

function visibleTokenCharCount(line: LayoutLine): number {
  return line.tokens
    .filter((t) => !t.isSpace)
    .reduce((acc, t) => acc + [...t.text].length, 0);
}

/**
 * Lays out inline styled runs (bold + highlight) with CJK kinsoku rules and
 * orphan-line balancing for a single block.
 */
export function layoutStyledRuns(
  measureText: TokenMeasureFn,
  runs: InlineRun[],
  maxWidth: number,
  letterSpacing = 0,
  maxLines?: number,
  firstLinesIndent?: { count: number; width: number },
): LayoutOutput {
  const tokens = tokenizeInlineRuns(runs);
  if (tokens.length === 0) return { lines: [], truncated: false };

  let result = wrapSingleTokenSequence(
    tokens,
    measureText,
    maxWidth,
    letterSpacing,
    maxLines,
    firstLinesIndent,
  );

  if (
    !firstLinesIndent &&
    !result.truncated &&
    result.lines.length >= 2 &&
    result.lines.length <= 8
  ) {
    const lastLine = result.lines[result.lines.length - 1]!;
    const lastChars = visibleTokenCharCount(lastLine);
    if (lastChars <= 2) {
      const balanced = wrapSingleTokenSequence(
        tokens,
        measureText,
        maxWidth * 0.91,
        letterSpacing,
        maxLines,
      );
      if (
        !balanced.truncated &&
        balanced.lines.length === result.lines.length &&
        visibleTokenCharCount(balanced.lines[balanced.lines.length - 1]!) > lastChars
      ) {
        result = balanced;
      }
    }
  }

  if (result.truncated && result.lines.length > 0) {
    const last = result.lines[result.lines.length - 1]!;
    const ellipsis: StyledToken = {
      text: '……',
      bold: false,
      highlight: false,
      isSpace: false,
    };
    while (
      last.tokens.length > 1 &&
      measureTokenList([...last.tokens, ellipsis], measureText, letterSpacing) > maxWidth
    ) {
      last.tokens.pop();
    }
    last.tokens = [...trimTrailingSpaces(last.tokens), ellipsis];
    last.width = measureTokenList(last.tokens, measureText, letterSpacing);
  }

  return result;
}

/**
 * Wraps plain multi-paragraph strings with `==highlight==` markers.
 */
export function layoutParagraphs(
  measureText: (str: string) => number,
  paragraphs: string[],
  maxWidth: number,
  letterSpacing = 0,
  maxLines?: number,
): LayoutOutput {
  const allLines: LayoutLine[] = [];
  let truncated = false;
  const cleanParas = paragraphs.map((p) => p.trim()).filter(Boolean);
  if (cleanParas.length === 0) return { lines: [], truncated: false };

  const tokenMeasure: TokenMeasureFn = (text) => measureText(text);

  for (let pIdx = 0; pIdx < cleanParas.length; pIdx++) {
    const remaining = maxLines ? maxLines - allLines.length : undefined;
    if (remaining !== undefined && remaining <= 0) {
      truncated = true;
      break;
    }

    const runs: InlineRun[] = parseRichRuns(cleanParas[pIdx]!).map((r) => ({
      text: r.text,
      bold: false,
      highlight: r.highlight,
    }));
    const blockOut = layoutStyledRuns(
      tokenMeasure,
      runs,
      maxWidth,
      letterSpacing,
      remaining,
    );
    allLines.push(...blockOut.lines);
    if (blockOut.truncated) {
      truncated = true;
      break;
    }
    if (maxLines && allLines.length >= maxLines && pIdx < cleanParas.length - 1) {
      truncated = true;
      break;
    }
  }

  return { lines: allLines, truncated };
}

export function stripHighlightMarkers(text: string): string {
  return text
    .replace(/`([^`\n]+?)`/g, '$1')
    .replace(/==([^=\n]+?)==/g, '$1')
    .replace(/\*\*([^*\n]+?)\*\*/g, '$1');
}

export function computeAutoFontSize(
  rawText: string,
  ratioId: PosterRatioId,
  layout: PosterLayoutKind,
): number {
  const plain = stripHighlightMarkers(rawText).trim();
  const len = [...plain.replace(/\s+/g, '')].length;
  const paraCount = plain.split(/\n+/).filter(Boolean).length;

  let base: number;
  if (len <= 18 && paraCount <= 2) base = 68;
  else if (len <= 36) base = 58;
  else if (len <= 64) base = 50;
  else if (len <= 110) base = 42;
  else if (len <= 180) base = 37;
  else if (len <= 280) base = 32;
  else base = 28;

  if (ratioId === '16:9') {
    base = Math.round(base * 0.88);
  } else if (ratioId === '1:1') {
    base = Math.round(base * 0.92);
  }

  if (layout === 'monolith' && len <= 50) base += 4;
  if (layout === 'cinema' && len <= 60) base += 2;

  return Math.max(25, Math.min(74, base));
}
