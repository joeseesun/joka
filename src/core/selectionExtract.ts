/**
 * [INPUT]: depends on cleanExtractedText from ./typography
 * [OUTPUT]: exports ExtractedImageRef, DomExtractResult, domFragmentToMarkdownWithMeta, domFragmentToMarkdown, selectPreferredCapturedText, cleanPageAttribution
 * [POS]: semantic DOM selection-to-Markdown extractor (preserving single line breaks, nested/ordered/task lists, code blocks, inline styles, and embedded images) and clean source attribution extractor inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { cleanExtractedText } from './typography';

export interface ExtractedImageRef {
  src: string;
  alt: string;
}

export interface DomExtractResult {
  markdown: string;
  hasRichFormatting: boolean;
  images: ExtractedImageRef[];
}

type ChunkKind = 'block' | 'line' | 'list' | 'blank' | 'image' | 'code';

interface WalkChunk {
  kind: ChunkKind;
  text: string;
}

interface WalkState {
  chunks: WalkChunk[];
  hasRichFormatting: boolean;
  images: ExtractedImageRef[];
  baseUrl?: string;
}

const BLOCK_TAGS = new Set([
  'P',
  'DIV',
  'SECTION',
  'ARTICLE',
  'MAIN',
  'ASIDE',
  'HEADER',
  'FOOTER',
  'PRE',
  'FIGURE',
  'FIGCAPTION',
  'TABLE',
  'TR',
  'DT',
  'DD',
  'HR',
]);

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG']);

function resolveImageUrl(raw: string, baseUrl?: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(?:data:image\/|https?:\/\/|joka-img:\/\/)/i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`;
  }
  if (baseUrl) {
    try {
      return new URL(trimmed, baseUrl).toString();
    } catch {
      return '';
    }
  }
  return '';
}

function extractImgElement(el: Element, state: WalkState): ExtractedImageRef | null {
  const rawSrc =
    el.getAttribute('src') ||
    el.getAttribute('data-src') ||
    el.getAttribute('data-original') ||
    el.getAttribute('data-actualsrc') ||
    '';
  const src = resolveImageUrl(rawSrc, state.baseUrl);
  if (!src) return null;

  const wAttr = parseInt(el.getAttribute('width') ?? '', 10);
  const hAttr = parseInt(el.getAttribute('height') ?? '', 10);
  if (
    (Number.isFinite(wAttr) && wAttr > 0 && wAttr < 28) ||
    (Number.isFinite(hAttr) && hAttr > 0 && hAttr < 28)
  ) {
    return null;
  }
  const cls = (el.getAttribute('class') ?? '').toLowerCase();
  if (/\b(?:emoji|emoticon|twemoji|smiley)\b/.test(cls)) {
    return null;
  }

  const alt = (el.getAttribute('alt') ?? el.getAttribute('title') ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[[\]]/g, '')
    .trim();
  return { src, alt };
}

function isPreformattedElement(el: Element): boolean {
  const tag = el.tagName.toUpperCase();
  if (tag === 'PRE') return true;
  const style = (el.getAttribute('style') ?? '').toLowerCase();
  return /white-space\s*:\s*pre(?:-wrap|-line)?/.test(style);
}

function walkInline(node: Node, state: WalkState, preserveNewlines = false): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = node.textContent ?? '';
    if (preserveNewlines) {
      return raw.replace(/\r\n?/g, '\n');
    }
    return raw.replace(/[\r\n\t]+/g, ' ');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as Element;
  const tag = el.tagName.toUpperCase();
  if (tag === 'BR') return '\n';
  if (SKIP_TAGS.has(tag) || tag === 'INPUT') return '';
  if (tag === 'IMG') {
    const img = extractImgElement(el, state);
    if (!img) return '';
    state.hasRichFormatting = true;
    state.images.push(img);
    return `\n![${img.alt}](${img.src})\n`;
  }

  const nextPreserve = preserveNewlines || isPreformattedElement(el);
  const inner = [...el.childNodes]
    .map((child) => walkInline(child, state, nextPreserve))
    .join('');
  if (!inner.trim()) return inner.includes('\n') ? inner : inner;

  if (tag === 'STRONG' || tag === 'B') {
    const clean = inner.trim().replace(/\*\*/g, '');
    if (clean) {
      state.hasRichFormatting = true;
      return ` **${clean}** `;
    }
    return '';
  }
  if (tag === 'EM' || tag === 'I') {
    const clean = inner.trim().replace(/\*/g, '');
    if (clean && !clean.includes('\n')) {
      state.hasRichFormatting = true;
      return ` *${clean}* `;
    }
    return inner;
  }
  if (tag === 'DEL' || tag === 'S' || tag === 'STRIKE') {
    const clean = inner.trim().replace(/~~/g, '');
    if (clean && !clean.includes('\n')) {
      state.hasRichFormatting = true;
      return ` ~~${clean}~~ `;
    }
    return inner;
  }
  if (tag === 'MARK') {
    const clean = inner.trim().replace(/==/g, '');
    if (clean) {
      state.hasRichFormatting = true;
      return ` ==${clean}== `;
    }
    return '';
  }
  if (tag === 'CODE' && !inner.includes('\n')) {
    const clean = inner.trim().replace(/`/g, '');
    if (clean) {
      state.hasRichFormatting = true;
      return ` \`${clean}\` `;
    }
    return '';
  }
  return inner;
}

function cleanInlineLines(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]{2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function emitInlineOrImages(raw: string, defaultKind: ChunkKind, state: WalkState): void {
  const lines = raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]{2,}/g, ' ').trim());

  let textBuf: string[] = [];
  const flushText = () => {
    const joined = textBuf.filter(Boolean).join('\n');
    if (joined) {
      state.chunks.push({ kind: defaultKind, text: joined });
    }
    textBuf = [];
  };

  for (const line of lines) {
    if (!line) {
      if (textBuf.length > 0) flushText();
      continue;
    }
    if (/^!\[[^\]]*\]\([^)\s]+\)$/.test(line)) {
      flushText();
      state.chunks.push({ kind: 'image', text: line });
    } else {
      textBuf.push(line);
    }
  }
  flushText();
}

function detectCheckboxInLi(li: Element): boolean | undefined {
  const input = li.querySelector(':scope > input[type="checkbox"], :scope > label > input[type="checkbox"], :scope > p > input[type="checkbox"]');
  if (input) {
    const checkedAttr = input.getAttribute('checked');
    return (input as HTMLInputElement).checked || checkedAttr !== null;
  }
  const ariaChecked = li.getAttribute('aria-checked');
  if (ariaChecked === 'true') return true;
  if (ariaChecked === 'false') return false;
  return undefined;
}

function walkList(el: Element, state: WalkState, depth: number): void {
  state.hasRichFormatting = true;
  const tag = el.tagName.toUpperCase();
  const isOrdered = tag === 'OL';
  const startAttr = parseInt(el.getAttribute('start') ?? '1', 10);
  let idx = Number.isFinite(startAttr) && startAttr > 0 ? startAttr : 1;
  const indent = '  '.repeat(Math.min(2, depth));

  for (const child of [...el.children]) {
    const childTag = child.tagName.toUpperCase();
    if (childTag === 'UL' || childTag === 'OL') {
      walkList(child, state, depth + 1);
      continue;
    }
    if (childTag !== 'LI') continue;

    const nestedLists: Element[] = [];
    const inlineParts: string[] = [];
    for (const liChild of [...child.childNodes]) {
      if (liChild.nodeType === Node.ELEMENT_NODE) {
        const subTag = (liChild as Element).tagName.toUpperCase();
        if (subTag === 'UL' || subTag === 'OL') {
          nestedLists.push(liChild as Element);
          continue;
        }
        if (subTag === 'P' || subTag === 'DIV') {
          const sub = cleanInlineLines(walkInline(liChild, state, isPreformattedElement(liChild as Element)));
          if (sub) inlineParts.push(sub);
          continue;
        }
      }
      const part = walkInline(liChild, state);
      if (part) inlineParts.push(part);
    }

    const itemText = cleanInlineLines(inlineParts.join(''));
    const checked = detectCheckboxInLi(child);
    if (itemText) {
      const itemLines = itemText.split('\n');
      const prefix =
        checked !== undefined
          ? `${indent}- [${checked ? 'x' : ' '}] `
          : isOrdered
            ? `${indent}${idx}. `
            : `${indent}- `;
      const contIndent = `${indent}  `;
      const formatted = [
        `${prefix}${itemLines[0]}`,
        ...itemLines.slice(1).map((l) => `${contIndent}${l}`),
      ].join('\n');
      state.chunks.push({ kind: 'list', text: formatted });
      if (isOrdered) idx += 1;
    }

    for (const nested of nestedLists) {
      walkList(nested, state, depth + 1);
    }
  }
}

function detectCodeLang(el: Element): string {
  const codeEl = el.querySelector('code') ?? el;
  const cls = `${el.getAttribute('class') ?? ''} ${codeEl.getAttribute('class') ?? ''}`;
  const m = cls.match(/\b(?:language-|lang-)([A-Za-z0-9_+#.-]+)/i);
  return m?.[1] ?? '';
}

function walkNode(node: Node, state: WalkState): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = (node.textContent ?? '').replace(/\r\n?/g, '\n');
    const lines = raw
      .split('\n')
      .map((l) => l.replace(/[ \t]{2,}/g, ' ').trim())
      .filter(Boolean);
    if (lines.length > 0) {
      state.chunks.push({ kind: 'line', text: lines.join('\n') });
    }
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;

  const el = node as Element;
  const tag = el.tagName.toUpperCase();
  if (SKIP_TAGS.has(tag)) return;

  if (tag === 'HR') {
    state.hasRichFormatting = true;
    state.chunks.push({ kind: 'block', text: '---' });
    return;
  }

  if (tag === 'IMG') {
    const img = extractImgElement(el, state);
    if (img) {
      state.hasRichFormatting = true;
      state.images.push(img);
      state.chunks.push({ kind: 'image', text: `![${img.alt}](${img.src})` });
    }
    return;
  }

  if (tag === 'PRE') {
    const codeText = (el.textContent ?? '').replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
    if (codeText.trim()) {
      state.hasRichFormatting = true;
      const lang = detectCodeLang(el);
      state.chunks.push({
        kind: 'code',
        text: `\`\`\`${lang}\n${codeText}\n\`\`\``,
      });
    }
    return;
  }

  if (tag === 'H1') {
    const t = cleanInlineLines(walkInline(el, state)).replace(/\n+/g, ' ');
    if (t) {
      state.hasRichFormatting = true;
      state.chunks.push({ kind: 'block', text: `# ${t}` });
    }
    return;
  }
  if (tag === 'H2') {
    const t = cleanInlineLines(walkInline(el, state)).replace(/\n+/g, ' ');
    if (t) {
      state.hasRichFormatting = true;
      state.chunks.push({ kind: 'block', text: `## ${t}` });
    }
    return;
  }
  if (tag === 'H3' || tag === 'H4' || tag === 'H5' || tag === 'H6') {
    const t = cleanInlineLines(walkInline(el, state)).replace(/\n+/g, ' ');
    if (t) {
      state.hasRichFormatting = true;
      state.chunks.push({ kind: 'block', text: `### ${t}` });
    }
    return;
  }

  if (tag === 'BLOCKQUOTE') {
    state.hasRichFormatting = true;
    const lines = walkInline(el, state, isPreformattedElement(el))
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((l) => l.replace(/[ \t]{2,}/g, ' ').trim())
      .filter(Boolean);
    if (lines.length > 0) {
      state.chunks.push({
        kind: 'block',
        text: lines.map((l) => `> ${l}`).join('\n'),
      });
    }
    return;
  }

  if (tag === 'UL' || tag === 'OL') {
    walkList(el, state, 0);
    return;
  }

  if (tag === 'LI') {
    state.hasRichFormatting = true;
    const checked = detectCheckboxInLi(el);
    const t = cleanInlineLines(walkInline(el, state));
    if (t) {
      const prefix = checked !== undefined ? `- [${checked ? 'x' : ' '}] ` : '- ';
      state.chunks.push({ kind: 'list', text: `${prefix}${t}` });
    }
    return;
  }

  const hasBlockChildren = [...el.children].some((c) => {
    const ct = c.tagName.toUpperCase();
    return (
      BLOCK_TAGS.has(ct) ||
      ct === 'H1' ||
      ct === 'H2' ||
      ct === 'H3' ||
      ct === 'H4' ||
      ct === 'H5' ||
      ct === 'H6' ||
      ct === 'BLOCKQUOTE' ||
      ct === 'UL' ||
      ct === 'OL' ||
      ct === 'IMG'
    );
  });

  if (hasBlockChildren) {
    for (const child of [...el.childNodes]) {
      walkNode(child, state);
    }
    return;
  }

  // Empty <div><br></div> or <p><br></p> represents an intentional blank line in Notes/Feishu/WeChat
  const rawInline = walkInline(el, state, isPreformattedElement(el));
  if (!rawInline.trim()) {
    if (tag === 'DIV' || tag === 'P') {
      state.chunks.push({ kind: 'blank', text: '' });
    }
    return;
  }

  // Consecutive <div> lines represent single-Enter line breaks; <p> represents paragraphs
  const kind: ChunkKind = tag === 'DIV' || tag === 'TR' ? 'line' : 'block';
  emitInlineOrImages(rawInline, kind, state);
}

function joinWalkChunks(chunks: WalkChunk[]): string {
  const parts: string[] = [];
  let prevKind: ChunkKind | null = null;

  for (const chunk of chunks) {
    if (chunk.kind === 'blank') {
      if (parts.length > 0 && prevKind !== 'blank') {
        prevKind = 'blank';
      }
      continue;
    }

    if (parts.length === 0) {
      parts.push(chunk.text);
      prevKind = chunk.kind;
      continue;
    }

    const sameTightGroup =
      (prevKind === 'list' && chunk.kind === 'list') ||
      (prevKind === 'line' && chunk.kind === 'line');

    parts.push(sameTightGroup ? `\n${chunk.text}` : `\n\n${chunk.text}`);
    prevKind = chunk.kind;
  }

  return cleanExtractedText(parts.join(''));
}

export function domFragmentToMarkdownWithMeta(
  root: ParentNode,
  baseUrl?: string,
): DomExtractResult {
  const state: WalkState = {
    chunks: [],
    hasRichFormatting: false,
    images: [],
    baseUrl,
  };
  for (const child of [...root.childNodes]) {
    walkNode(child, state);
  }
  return {
    markdown: joinWalkChunks(state.chunks),
    hasRichFormatting: state.hasRichFormatting,
    images: state.images,
  };
}

export function domFragmentToMarkdown(root: ParentNode, baseUrl?: string): string {
  return domFragmentToMarkdownWithMeta(root, baseUrl).markdown;
}

/**
 * Picks between plain clipboard text and HTML-derived Markdown so intentional line breaks
 * are never lost when an app exports flat/noisy HTML without semantic formatting.
 */
export function selectPreferredCapturedText(
  plainText: string,
  rich: DomExtractResult | null,
): string {
  const cleanPlain = cleanExtractedText(plainText);
  const cleanRich = rich?.markdown ? cleanExtractedText(rich.markdown) : '';

  if (!cleanRich) return cleanPlain;
  if (!cleanPlain) return cleanRich;

  if (rich?.hasRichFormatting || (rich?.images.length ?? 0) > 0) {
    return cleanRich;
  }

  const plainLines = cleanPlain.split('\n').filter((l) => l.trim()).length;
  const richLines = cleanRich.split('\n').filter((l) => l.trim()).length;
  if (plainLines > richLines) {
    return cleanPlain;
  }
  return cleanRich;
}

const SITE_SUFFIX_RE =
  /\s*(?:[-–—|_·]\s*(?:知乎|微信公众号|微信公众平台|少数派|即刻|豆瓣|小红书|掘金|简书|博客园|CSDN|Substack|Medium|X|Twitter|GitHub|Wikipedia|维基百科).*)$/i;

export function cleanPageAttribution(meta: {
  title?: string;
  author?: string;
  siteName?: string;
}): string {
  const rawTitle = (meta.title ?? '').replace(/\s+/g, ' ').trim();
  const strippedTitle = rawTitle.replace(SITE_SUFFIX_RE, '').trim();
  const author = (meta.author ?? '').replace(/\s+/g, ' ').trim();
  const site = (meta.siteName ?? '').replace(/\s+/g, ' ').trim();

  let combined = '';
  if (author && strippedTitle && !strippedTitle.includes(author)) {
    combined = `${author} · 《${strippedTitle}》`;
  } else if (strippedTitle) {
    combined = strippedTitle;
  } else if (author) {
    combined = author;
  } else {
    combined = site;
  }

  const chars = [...combined];
  if (chars.length <= 42) return combined;
  return `${chars.slice(0, 41).join('')}…`;
}
