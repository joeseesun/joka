/**
 * [INPUT]: depends on InlineImageLayout from ./types and applyPanguSpacing from ./typography
 * [OUTPUT]: exports InlineRun, CalloutKind, InlineImageItem, MarkdownBlock, parseInlineImageSource, formatInlineImageSource, extractInlineImageEntries, parseInlineRuns, parseMarkdownBlocks, stripMarkdownBlockMarkers, extractInlineImageRefs
 * [POS]: editorial Markdown block and inline parser (supporting hard line breaks, nested/ordered/task lists, fenced code blocks, inline images with aspect/grid layouts, callouts, italic, strikethrough, and clean links) inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  InlineImageLayout,
  RedactStyle,
  StampBadgeColor,
  StampBadgeSpec,
} from './types';
import { parseMermaidDiagram, type ParsedDiagram } from './diagram';
import { applyPanguSpacing } from './typography';

export interface InlineRun {
  text: string;
  bold: boolean;
  highlight: boolean;
  code?: boolean;
  italic?: boolean;
  strike?: boolean;
  link?: boolean;
  redact?: RedactStyle;
  badge?: StampBadgeSpec;
}

export const STAMP_BADGE_PRESETS: StampBadgeSpec[] = [
  { label: '干货', color: 'purple' },
  { label: '必读', color: 'red' },
  { label: '避坑', color: 'orange' },
  { label: '原创', color: 'ink' },
  { label: 'DONE', color: 'green' },
  { label: 'NEW', color: 'blue' },
  { label: 'HOT', color: 'red' },
  { label: 'TIP', color: 'purple' },
  { label: 'FIXED', color: 'green' },
  { label: 'WIP', color: 'orange' },
  { label: 'BUG', color: 'red' },
  { label: 'NOTE', color: 'blue' },
];

const VALID_BADGE_COLORS = new Set<StampBadgeColor>([
  'red',
  'green',
  'blue',
  'orange',
  'purple',
  'ink',
]);

export function parseStampBadgeSpec(raw: string): StampBadgeSpec | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const [rawLabel, rawColor] = cleaned.split('|');
  const label = (rawLabel ?? '').trim().slice(0, 12);
  if (!label) return null;
  const normalizedColor = (rawColor ?? '').trim().toLowerCase() as StampBadgeColor;
  if (VALID_BADGE_COLORS.has(normalizedColor)) {
    return { label, color: normalizedColor };
  }
  const preset = STAMP_BADGE_PRESETS.find(
    (p) => p.label.toLowerCase() === label.toLowerCase(),
  );
  return { label, color: preset?.color ?? 'purple' };
}

export type CalloutKind = 'tip' | 'note' | 'warn';

export interface InlineImageItem {
  alt: string;
  src: string;
  layout: InlineImageLayout;
}

export type TableAlign = 'left' | 'center' | 'right';

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; runs: InlineRun[] }
  | { type: 'quote'; runs: InlineRun[] }
  | { type: 'callout'; kind: CalloutKind; title: string; runs: InlineRun[] }
  | { type: 'bilingual'; runs: InlineRun[] }
  | {
      type: 'list';
      ordered: boolean;
      marker: string;
      depth: number;
      checked?: boolean;
      runs: InlineRun[];
    }
  | { type: 'codeblock'; lang: string; lines: string[] }
  | { type: 'diagram'; diagram: ParsedDiagram }
  | {
      type: 'table';
      headers: InlineRun[][];
      alignments: TableAlign[];
      rows: InlineRun[][][];
    }
  | { type: 'image'; alt: string; src: string; layout: InlineImageLayout }
  | { type: 'image-row'; items: InlineImageItem[] }
  | { type: 'corner-badge'; badge: StampBadgeSpec }
  | { type: 'divider' }
  | { type: 'paragraph'; runs: InlineRun[] };

const INLINE_IMAGE_LAYOUT_RE = /#(contain|wide|card|grid)$/i;

export function parseInlineImageSource(rawSrc: string): {
  src: string;
  layout: InlineImageLayout;
} {
  const trimmed = rawSrc.trim();
  const m = trimmed.match(INLINE_IMAGE_LAYOUT_RE);
  if (!m?.[1]) return { src: trimmed, layout: 'contain' };
  return {
    src: trimmed.slice(0, trimmed.length - m[0].length),
    layout: m[1].toLowerCase() as InlineImageLayout,
  };
}

export function formatInlineImageSource(src: string, layout: InlineImageLayout): string {
  const base = parseInlineImageSource(src).src;
  return layout === 'contain' ? base : `${base}#${layout}`;
}

const CALLOUT_DEFAULTS: Record<string, { kind: CalloutKind; title: string }> = {
  TIP: { kind: 'tip', title: '灵感提示' },
  NOTE: { kind: 'note', title: '补充笔记' },
  WARN: { kind: 'warn', title: '关键提醒' },
  WARNING: { kind: 'warn', title: '关键提醒' },
  IMPORTANT: { kind: 'warn', title: '关键提醒' },
};

const INLINE_IMAGE_LINE_RE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;
const FENCE_OPEN_RE = /^(`{3,}|~{3,})\s*([A-Za-z0-9_+#.-]*)\s*$/;
const TASK_LIST_RE = /^(?:[-*+]|•|▪|◦)\s+\[([ xX])\]\s+(.+)$/;
const UNORDERED_LIST_RE = /^(?:(?:[-*+·])\s+|(?:[•▪◦])\s*)(.+)$/;
const ORDERED_LIST_RE = /^(\d{1,3})(?:[.)）]\s+|、\s*)(.+)$/;

function countLeadingSpaces(line: string): number {
  let spaces = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === ' ') spaces += 1;
    else if (ch === '\t') spaces += 2;
    else break;
  }
  return spaces;
}

function makeRun(
  text: string,
  style: {
    bold: boolean;
    highlight: boolean;
    code?: boolean;
    italic?: boolean;
    strike?: boolean;
    link?: boolean;
    redact?: RedactStyle;
    badge?: StampBadgeSpec;
  },
): InlineRun {
  const run: InlineRun = {
    text,
    bold: style.bold,
    highlight: style.highlight,
  };
  if (style.code) run.code = true;
  if (style.italic) run.italic = true;
  if (style.strike) run.strike = true;
  if (style.link) run.link = true;
  if (style.redact) run.redact = style.redact;
  if (style.badge) run.badge = style.badge;
  return run;
}

function parseRedactedContent(inner: string): { style: RedactStyle; text: string } {
  if (inner.startsWith('#') && inner.length > 1) {
    return { style: 'skeleton', text: inner.slice(1) };
  }
  if (inner.startsWith('@') && inner.length > 1) {
    return { style: 'secure', text: inner.slice(1) };
  }
  if (inner.startsWith('~') && inner.length > 1) {
    return { style: 'washi', text: inner.slice(1) };
  }
  if (inner.startsWith('*') && inner.length > 1) {
    return { style: 'mosaic', text: inner.slice(1) };
  }
  return { style: 'skeleton', text: inner };
}

/**
 * Parses inline `||redact||`, `::badge[...]`, `` `code` ``, `[label](url)`, `**bold**`,
 * `==highlight==`, `~~strike~~`, and `*italic*` markers into flat styled runs.
 */
export function parseInlineRuns(text: string): InlineRun[] {
  const runs: InlineRun[] = [];

  const parseSegment = (
    seg: string,
    bold: boolean,
    highlight: boolean,
    italic: boolean,
    strike: boolean,
  ) => {
    const parts: string[] = [
      '\\|\\|[^|\\n]+?\\|\\|',
      '::badge\\[[^\\]\\n]+?\\]',
      '`[^`\\n]+?`',
      '\\[[^\\]\\n]+?\\]\\((?:https?:\\/\\/|mailto:)[^)\\s]+\\)',
    ];
    if (!bold) parts.push('\\*\\*[^*\\n]+?\\*\\*');
    if (!highlight) parts.push('==[^=\\n]+?==');
    if (!strike) parts.push('~~[^~\\n]+?~~');
    if (!italic) parts.push('\\*[^\\s*\\n](?:[^*\\n]*[^\\s*\\n])?\\*');

    const innerRe = new RegExp(`(${parts.join('|')})`, 'g');
    let last = 0;
    let m: RegExpExecArray | null;

    while ((m = innerRe.exec(seg)) !== null) {
      if (m.index > last) {
        runs.push(makeRun(seg.slice(last, m.index), { bold, highlight, italic, strike }));
      }
      const token = m[0];
      if (token.startsWith('||') && token.endsWith('||') && token.length > 4) {
        const red = parseRedactedContent(token.slice(2, -2));
        runs.push(makeRun(red.text, { bold: false, highlight: false, redact: red.style }));
      } else if (token.startsWith('::badge[') && token.endsWith(']')) {
        const spec = parseStampBadgeSpec(token.slice(8, -1));
        if (spec) {
          runs.push(makeRun(spec.label, { bold: true, highlight: false, badge: spec }));
        } else {
          runs.push(makeRun(token, { bold, highlight, italic, strike }));
        }
      } else if (token.startsWith('`') && token.endsWith('`')) {
        runs.push(makeRun(token.slice(1, -1), { bold: false, highlight, code: true }));
      } else if (token.startsWith('[') && token.endsWith(')')) {
        const linkMatch = token.match(/^\[([^\]\n]+?)\]\((?:https?:\/\/|mailto:)[^)\s]+\)$/);
        if (linkMatch?.[1]) {
          runs.push(
            makeRun(linkMatch[1], { bold, highlight, italic, strike, link: true }),
          );
        } else {
          runs.push(makeRun(token, { bold, highlight, italic, strike }));
        }
      } else if (token.startsWith('**') && token.endsWith('**')) {
        parseSegment(token.slice(2, -2), true, highlight, italic, strike);
      } else if (token.startsWith('==') && token.endsWith('==')) {
        parseSegment(token.slice(2, -2), bold, true, italic, strike);
      } else if (token.startsWith('~~') && token.endsWith('~~')) {
        parseSegment(token.slice(2, -2), bold, highlight, italic, true);
      } else if (token.startsWith('*') && token.endsWith('*')) {
        parseSegment(token.slice(1, -1), bold, highlight, true, strike);
      }
      last = m.index + token.length;
    }
    if (last < seg.length) {
      runs.push(makeRun(seg.slice(last), { bold, highlight, italic, strike }));
    }
  };

  parseSegment(text, false, false, false, false);
  return runs.length > 0 ? runs : [{ text, bold: false, highlight: false }];
}

function splitTableRowCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((c) => c.trim());
}

function isTableSeparatorLine(line: string): TableAlign[] | null {
  if (!line.includes('|') || !line.includes('-')) return null;
  const cells = splitTableRowCells(line);
  if (cells.length < 2) return null;
  const aligns: TableAlign[] = [];
  for (const c of cells) {
    if (!/^:?-{2,}:?$/.test(c)) return null;
    if (c.startsWith(':') && c.endsWith(':')) aligns.push('center');
    else if (c.endsWith(':')) aligns.push('right');
    else aligns.push('left');
  }
  return aligns;
}

/**
 * Parses editorial text with optional Markdown syntax into structured blocks ready for Canvas 2D layout.
 * Preserves single line breaks (`\n`) inside paragraphs, quotes, callouts, and list items.
 */
export function parseMarkdownBlocks(
  rawText: string,
  panguSpacing: boolean,
): MarkdownBlock[] {
  const normalized = rawText.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];
  let paraBuffer: string[] = [];

  const maybeSpace = (s: string) => (panguSpacing ? applyPanguSpacing(s) : s);

  const flushParagraph = () => {
    if (paraBuffer.length === 0) return;
    const joined = paraBuffer.join('\n').trim();
    if (joined) {
      blocks.push({ type: 'paragraph', runs: parseInlineRuns(maybeSpace(joined)) });
    }
    paraBuffer = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i]!;
    const leadingSpaces = countLeadingSpaces(rawLine);
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushParagraph();
      continue;
    }

    // Corner stamp badge: ::badge-corner[干货|red]
    const cornerBadgeMatch = trimmed.match(/^::badge-corner\[([^\]\n]+?)\]$/);
    if (cornerBadgeMatch?.[1]) {
      flushParagraph();
      const spec = parseStampBadgeSpec(cornerBadgeMatch[1]);
      if (spec) {
        blocks.push({ type: 'corner-badge', badge: spec });
      }
      continue;
    }

    // GFM Markdown table: header row + | --- | --- | separator + body rows
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length
    ) {
      const alignments = isTableSeparatorLine(lines[i + 1]!);
      if (alignments) {
        flushParagraph();
        const headerCells = splitTableRowCells(trimmed);
        const colCount = Math.max(headerCells.length, alignments.length);
        const normAligns: TableAlign[] = Array.from(
          { length: colCount },
          (_, c) => alignments[c] ?? 'left',
        );
        const headers = Array.from({ length: colCount }, (_, c) =>
          parseInlineRuns(maybeSpace(headerCells[c] ?? '')),
        );
        const rows: InlineRun[][][] = [];
        i += 1; // skip separator
        while (i + 1 < lines.length) {
          const rowLine = lines[i + 1]!.trim();
          if (!rowLine || !rowLine.includes('|')) break;
          if (/^[-*_]{3,}$/.test(rowLine)) break;
          const cells = splitTableRowCells(rowLine);
          rows.push(
            Array.from({ length: colCount }, (_, c) =>
              parseInlineRuns(maybeSpace(cells[c] ?? '')),
            ),
          );
          i += 1;
        }
        blocks.push({ type: 'table', headers, alignments: normAligns, rows });
        continue;
      }
    }

    // Fenced code blocks (```lang ... ```)
    const fenceOpen = trimmed.match(FENCE_OPEN_RE);
    if (fenceOpen?.[1]) {
      flushParagraph();
      const fenceMarker = fenceOpen[1][0]!;
      const fenceLen = fenceOpen[1].length;
      const lang = (fenceOpen[2] ?? '').trim();
      const codeLines: string[] = [];
      const closeRe = new RegExp(`^${fenceMarker}{${fenceLen},}\\s*$`);
      while (i + 1 < lines.length) {
        i += 1;
        const candidate = lines[i]!;
        if (closeRe.test(candidate.trim())) break;
        codeLines.push(candidate.replace(/\t/g, '  '));
      }
      if (codeLines.length > 0) {
        if (/^(?:mermaid|flow|flowchart|diagram)$/i.test(lang)) {
          const parsedDiagram = parseMermaidDiagram(codeLines);
          if (parsedDiagram) {
            blocks.push({ type: 'diagram', diagram: parsedDiagram });
            continue;
          }
        }
        blocks.push({ type: 'codeblock', lang, lines: codeLines });
      }
      continue;
    }

    // Standalone inline image block: ![alt](src) or ![alt](src#wide|card|grid)
    const imgMatch = trimmed.match(INLINE_IMAGE_LINE_RE);
    if (imgMatch && imgMatch[2]) {
      flushParagraph();
      const parsed = parseInlineImageSource(imgMatch[2]);
      const item: InlineImageItem = {
        alt: maybeSpace((imgMatch[1] ?? '').trim()),
        src: parsed.src,
        layout: parsed.layout,
      };
      const prev = blocks[blocks.length - 1];
      const prevLineWasBlank = i > 0 && !lines[i - 1]!.trim();
      const canPairExplicit = item.layout === 'grid';
      const canPairAdjacent = !prevLineWasBlank && item.layout === 'contain';
      if (
        prev?.type === 'image-row' &&
        prev.items.length < 4 &&
        (canPairExplicit || (canPairAdjacent && prev.items[0]?.layout !== 'wide' && prev.items[0]?.layout !== 'card'))
      ) {
        prev.items.push(item);
      } else if (
        prev?.type === 'image' &&
        ((canPairExplicit && prev.layout === 'grid') ||
          (canPairAdjacent && (prev.layout === 'contain' || prev.layout === 'grid')))
      ) {
        blocks[blocks.length - 1] = {
          type: 'image-row',
          items: [
            { alt: prev.alt, src: prev.src, layout: prev.layout },
            item,
          ],
        };
      } else {
        blocks.push({ type: 'image', ...item });
      }
      continue;
    }

    // Editorial horizontal divider
    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      flushParagraph();
      blocks.push({ type: 'divider' });
      continue;
    }

    // Headings (#, ##, ###..######)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch?.[1] && headingMatch[2]) {
      flushParagraph();
      const rawLevel = headingMatch[1].length;
      const level: 1 | 2 | 3 = rawLevel === 1 ? 1 : rawLevel === 2 ? 2 : 3;
      blocks.push({
        type: 'heading',
        level,
        runs: parseInlineRuns(maybeSpace(headingMatch[2].trim())),
      });
      continue;
    }

    // Blockquotes & GitHub-style Callouts (> [!TIP] ...)
    const quote = trimmed.match(/^>\s?(.*)$/);
    if (quote && quote[1] !== undefined) {
      flushParagraph();
      const quoteText = quote[1].trim();
      const calloutMatch = quoteText.match(
        /^\[!(TIP|NOTE|WARN|WARNING|IMPORTANT)\]\s*(.*)$/i,
      );
      if (calloutMatch) {
        const meta = CALLOUT_DEFAULTS[calloutMatch[1]!.toUpperCase()]!;
        const headerRemainder = (calloutMatch[2] ?? '').trim();
        const bodyLines: string[] = [];
        while (i + 1 < lines.length) {
          const nextTrimmed = lines[i + 1]!.trim();
          const nextQuote = nextTrimmed.match(/^>\s?(.*)$/);
          if (!nextQuote || !nextQuote[1]?.trim()) break;
          if (/^\[!(TIP|NOTE|WARN|WARNING|IMPORTANT)\]/i.test(nextQuote[1].trim())) {
            break;
          }
          bodyLines.push(nextQuote[1].trim());
          i += 1;
        }
        const title = bodyLines.length > 0 ? headerRemainder || meta.title : meta.title;
        const body = bodyLines.length > 0 ? bodyLines.join('\n') : headerRemainder;
        if (body) {
          blocks.push({
            type: 'callout',
            kind: meta.kind,
            title: maybeSpace(title),
            runs: parseInlineRuns(maybeSpace(body)),
          });
        }
        continue;
      }

      const quoteLines: string[] = [];
      if (quoteText) quoteLines.push(quoteText);
      while (i + 1 < lines.length) {
        const nextTrimmed = lines[i + 1]!.trim();
        const nextQuote = nextTrimmed.match(/^>\s?(.*)$/);
        if (!nextQuote) break;
        const nextContent = (nextQuote[1] ?? '').trim();
        if (!nextContent) break;
        if (/^\[!(TIP|NOTE|WARN|WARNING|IMPORTANT)\]/i.test(nextContent)) break;
        quoteLines.push(nextContent);
        i += 1;
      }
      if (quoteLines.length > 0) {
        blocks.push({
          type: 'quote',
          runs: parseInlineRuns(maybeSpace(quoteLines.join('\n'))),
        });
      }
      continue;
    }

    // Bilingual subtitle block (:: Original quote)
    const bi = trimmed.match(/^::\s+(.+)$/);
    if (bi?.[1]) {
      flushParagraph();
      blocks.push({
        type: 'bilingual',
        runs: parseInlineRuns(maybeSpace(bi[1].trim())),
      });
      continue;
    }

    // Task checklist (- [ ] / - [x])
    const task = trimmed.match(TASK_LIST_RE);
    if (task?.[1] && task[2]) {
      flushParagraph();
      const depth = Math.min(2, Math.floor(leadingSpaces / 2));
      const itemLines = [task[2].trim()];
      while (i + 1 < lines.length) {
        const contRaw = lines[i + 1]!;
        const contIndent = countLeadingSpaces(contRaw);
        const contTrim = contRaw.trim();
        if (
          !contTrim ||
          contIndent < leadingSpaces + 2 ||
          TASK_LIST_RE.test(contTrim) ||
          UNORDERED_LIST_RE.test(contTrim) ||
          ORDERED_LIST_RE.test(contTrim) ||
          FENCE_OPEN_RE.test(contTrim) ||
          INLINE_IMAGE_LINE_RE.test(contTrim)
        ) {
          break;
        }
        itemLines.push(contTrim);
        i += 1;
      }
      blocks.push({
        type: 'list',
        ordered: false,
        marker: '',
        depth,
        checked: task[1].toLowerCase() === 'x',
        runs: parseInlineRuns(maybeSpace(itemLines.join('\n'))),
      });
      continue;
    }

    // Unordered list (-, *, +, •, ▪, ◦, ·)
    const ul = trimmed.match(UNORDERED_LIST_RE);
    if (ul?.[1]) {
      flushParagraph();
      const depth = Math.min(2, Math.floor(leadingSpaces / 2));
      const itemLines = [ul[1].trim()];
      while (i + 1 < lines.length) {
        const contRaw = lines[i + 1]!;
        const contIndent = countLeadingSpaces(contRaw);
        const contTrim = contRaw.trim();
        if (
          !contTrim ||
          contIndent < leadingSpaces + 2 ||
          TASK_LIST_RE.test(contTrim) ||
          UNORDERED_LIST_RE.test(contTrim) ||
          ORDERED_LIST_RE.test(contTrim) ||
          FENCE_OPEN_RE.test(contTrim) ||
          INLINE_IMAGE_LINE_RE.test(contTrim)
        ) {
          break;
        }
        itemLines.push(contTrim);
        i += 1;
      }
      blocks.push({
        type: 'list',
        ordered: false,
        marker: '•',
        depth,
        runs: parseInlineRuns(maybeSpace(itemLines.join('\n'))),
      });
      continue;
    }

    // Ordered list (1., 100., 1), 1）, 1、)
    const ol = trimmed.match(ORDERED_LIST_RE);
    if (ol?.[1] && ol[2]) {
      flushParagraph();
      const depth = Math.min(2, Math.floor(leadingSpaces / 2));
      const itemLines = [ol[2].trim()];
      while (i + 1 < lines.length) {
        const contRaw = lines[i + 1]!;
        const contIndent = countLeadingSpaces(contRaw);
        const contTrim = contRaw.trim();
        if (
          !contTrim ||
          contIndent < leadingSpaces + 2 ||
          TASK_LIST_RE.test(contTrim) ||
          UNORDERED_LIST_RE.test(contTrim) ||
          ORDERED_LIST_RE.test(contTrim) ||
          FENCE_OPEN_RE.test(contTrim) ||
          INLINE_IMAGE_LINE_RE.test(contTrim)
        ) {
          break;
        }
        itemLines.push(contTrim);
        i += 1;
      }
      blocks.push({
        type: 'list',
        ordered: true,
        marker: `${ol[1]}.`,
        depth,
        runs: parseInlineRuns(maybeSpace(itemLines.join('\n'))),
      });
      continue;
    }

    paraBuffer.push(trimmed);
  }

  flushParagraph();
  return blocks;
}

export interface InlineImageEntry {
  src: string;
  alt: string;
  layout: InlineImageLayout;
  rawTarget: string;
}

/** Extracts inline image entries (with resolved base ref & layout modifier) in document order. */
export function extractInlineImageEntries(rawText: string): InlineImageEntry[] {
  const entries: InlineImageEntry[] = [];
  const seen = new Set<string>();
  const lines = rawText.replace(/\r\n?/g, '\n').split('\n');
  for (const line of lines) {
    const m = line.trim().match(INLINE_IMAGE_LINE_RE);
    if (m?.[2]) {
      const parsed = parseInlineImageSource(m[2]);
      if (!seen.has(parsed.src)) {
        seen.add(parsed.src);
        entries.push({
          src: parsed.src,
          alt: (m[1] ?? '').trim(),
          layout: parsed.layout,
          rawTarget: m[2].trim(),
        });
      }
    }
  }
  return entries;
}

/** Extracts all `joka-img://...` or image base src references referenced in Markdown text. */
export function extractInlineImageRefs(rawText: string): string[] {
  return extractInlineImageEntries(rawText).map((e) => e.src);
}

/** Strips block-level Markdown markers while preserving `==highlight==` for vertical layout. */
export function stripMarkdownBlockMarkers(rawText: string): string {
  const out: string[] = [];
  let inFence = false;
  for (const line of rawText.replace(/\r\n?/g, '\n').split('\n')) {
    const trimmed = line.trim();
    if (FENCE_OPEN_RE.test(trimmed)) {
      inFence = !inFence;
      continue;
    }
    if (INLINE_IMAGE_LINE_RE.test(trimmed)) continue;
    if (/^([-*_])\1{2,}$/.test(trimmed)) continue;

    if (inFence) {
      out.push(trimmed);
      continue;
    }
    out.push(
      trimmed
        .replace(/^#{1,6}\s+/, '')
        .replace(/^>\s?\[!(?:TIP|NOTE|WARN|WARNING|IMPORTANT)\]\s*/i, '')
        .replace(/^>\s?/, '')
        .replace(/^::\s+/, '')
        .replace(/^(?:[-*+]|•|▪|◦)\s+\[[ xX]\]\s+/, '')
        .replace(/^(?:[-*+·]\s+|[•▪◦]\s*)/, '')
        .replace(/^\d{1,3}(?:[.)）]\s+|、\s*)/, '')
        .replace(/\[([^\]\n]+?)\]\((?:https?:\/\/|mailto:)[^)\s]+\)/g, '$1')
        .replace(/`([^`\n]+?)`/g, '$1')
        .replace(/\*\*([^*\n]+?)\*\*/g, '$1')
        .replace(/~~([^~\n]+?)~~/g, '$1')
        .replace(/\*([^\s*\n](?:[^*\n]*[^\s*\n])?)\*/g, '$1'),
    );
  }
  return out.join('\n');
}
