/**
 * [INPUT]: depends on cleanExtractedText from ./typography
 * [OUTPUT]: exports domFragmentToMarkdown and cleanPageAttribution
 * [POS]: semantic DOM selection-to-Markdown (preserving bold, highlight, and inline code) and clean source attribution extractor inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { cleanExtractedText } from './typography';

const BLOCK_TAGS = new Set([
  'P',
  'DIV',
  'SECTION',
  'ARTICLE',
  'HEADER',
  'FOOTER',
  'PRE',
  'FIGURE',
]);

function walkInline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent ?? '').replace(/[\r\n\t]+/g, ' ');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as Element;
  const tag = el.tagName.toUpperCase();
  if (tag === 'BR') return '\n';
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return '';

  const inner = [...el.childNodes].map(walkInline).join('');
  if (!inner.trim()) return inner;

  if (tag === 'STRONG' || tag === 'B') {
    const clean = inner.trim().replace(/\*\*/g, '');
    return clean ? ` **${clean}** ` : '';
  }
  if (tag === 'MARK') {
    const clean = inner.trim().replace(/==/g, '');
    return clean ? ` ==${clean}== ` : '';
  }
  if (tag === 'CODE' && !inner.includes('\n')) {
    const clean = inner.trim().replace(/`/g, '');
    return clean ? ` \`${clean}\` ` : '';
  }
  return inner;
}

function walkNode(node: Node, out: string[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const txt = (node.textContent ?? '').replace(/\s+/g, ' ');
    if (txt.trim()) out.push(txt.trim());
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;

  const el = node as Element;
  const tag = el.tagName.toUpperCase();
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return;

  if (tag === 'H1') {
    const t = walkInline(el).replace(/\s+/g, ' ').trim();
    if (t) out.push(`# ${t}`);
    return;
  }
  if (tag === 'H2' || tag === 'H3') {
    const t = walkInline(el).replace(/\s+/g, ' ').trim();
    if (t) out.push(`## ${t}`);
    return;
  }
  if (tag === 'BLOCKQUOTE') {
    const lines = walkInline(el)
      .split('\n')
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    for (const l of lines) out.push(`> ${l}`);
    return;
  }
  if (tag === 'UL' || tag === 'OL') {
    let idx = 1;
    for (const child of [...el.children]) {
      if (child.tagName.toUpperCase() === 'LI') {
        const t = walkInline(child).replace(/\s+/g, ' ').trim();
        if (t) {
          out.push(tag === 'OL' ? `${idx}. ${t}` : `- ${t}`);
          idx += 1;
        }
      }
    }
    return;
  }
  if (tag === 'LI') {
    const t = walkInline(el).replace(/\s+/g, ' ').trim();
    if (t) out.push(`- ${t}`);
    return;
  }

  const hasBlockChildren = [...el.children].some((c) => {
    const ct = c.tagName.toUpperCase();
    return (
      BLOCK_TAGS.has(ct) ||
      ct === 'H1' ||
      ct === 'H2' ||
      ct === 'H3' ||
      ct === 'BLOCKQUOTE' ||
      ct === 'UL' ||
      ct === 'OL'
    );
  });

  if (hasBlockChildren) {
    for (const child of [...el.childNodes]) {
      walkNode(child, out);
    }
    return;
  }

  const inline = walkInline(el)
    .split('\n')
    .map((l) => l.replace(/[ ]{2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  if (inline) out.push(inline);
}

export function domFragmentToMarkdown(root: ParentNode): string {
  const chunks: string[] = [];
  for (const child of [...root.childNodes]) {
    walkNode(child, chunks);
  }
  return cleanExtractedText(chunks.join('\n\n')).replace(/[ ]{2,}/g, ' ');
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
