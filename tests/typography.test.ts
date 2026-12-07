/**
 * [INPUT]: depends on vitest and core markdown/typography/verticalLayout/fonts/themes modules
 * [OUTPUT]: unit tests verifying Markdown blocks, bold+highlight runs, CJK kinsoku, orphan balancing, vertical columns, and catalog invariants
 * [POS]: automated test suite inside tests/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { describe, expect, it } from 'vitest';
import {
  applyPanguSpacing,
  computeAutoFontSize,
  layoutParagraphs,
  layoutStyledRuns,
  parseRichRuns,
} from '../src/core/typography';
import {
  extractInlineImageEntries,
  extractInlineImageRefs,
  formatInlineImageSource,
  parseInlineRuns,
  parseMarkdownBlocks,
} from '../src/core/markdown';
import { computeListMarkerColumn, layoutMarkdownBlocks } from '../src/core/rendererBlocks';
import { formatOrderedBadgeLabel } from '../src/core/rendererMedia';
import { selectPreferredCapturedText } from '../src/core/selectionExtract';
import { decodeRecipeCode, encodeRecipeCode } from '../src/core/recipeCode';
import { mergePrefs } from '../src/lib/storage';
import { layoutVerticalColumns } from '../src/core/verticalLayout';
import {
  FALLBACK_SANS_STACK,
  FALLBACK_SERIF_STACK,
  POSTER_FONTS,
} from '../src/core/fonts';
import {
  AMBIENT_GRADIENTS,
  ATMOSPHERE_PRESETS,
  DEFAULT_PREFS,
  FEATURED_THEME_IDS,
  POSTER_RATIOS,
  POSTER_THEMES,
  SAMPLE_POSTER_INPUT,
  THEME_CATEGORIES,
} from '../src/core/themes';

const fixedCharMeasure = (str: string) => {
  let width = 0;
  for (const ch of str) {
    width += /[\u4e00-\u9fff，。！？；：「」『』（）]/.test(ch) ? 20 : 11;
  }
  return width;
};

describe('markdown & typography engine', () => {
  it('parses inline bold, highlight, and nested combinations', () => {
    const runs = parseInlineRuns('普通**加粗==高亮加粗==**与==纯高亮==');
    expect(runs).toEqual([
      { text: '普通', bold: false, highlight: false },
      { text: '加粗', bold: true, highlight: false },
      { text: '高亮加粗', bold: true, highlight: true },
      { text: '与', bold: false, highlight: false },
      { text: '纯高亮', bold: false, highlight: true },
    ]);
  });

  it('parses block-level Markdown headings, quotes, lists, and dividers', () => {
    const md = '# 主标题\n\n> 一句引文\n\n- 要点一\n1. 步骤二\n---\n正文内容';
    const blocks = parseMarkdownBlocks(md, true);
    expect(blocks.map((b) => b.type)).toEqual([
      'heading',
      'quote',
      'list',
      'list',
      'divider',
      'paragraph',
    ]);
  });

  it('applies pangu spacing while preserving ==highlight== and **bold** markers', () => {
    const input = '使用Chrome插件与==React19引擎==及**TypeScript5**排版';
    expect(applyPanguSpacing(input)).toBe(
      '使用 Chrome 插件与==React19 引擎==及**TypeScript5**排版',
    );
  });

  it('parses rich highlight runs across a paragraph', () => {
    const runs = parseRichRuns('真正高级的排版，==懂得在恰当的地方留白==，让文字呼吸。');
    expect(runs).toEqual([
      { text: '真正高级的排版，', highlight: false },
      { text: '懂得在恰当的地方留白', highlight: true },
      { text: '，让文字呼吸。', highlight: false },
    ]);
  });

  it('enforces CJK no-start punctuation rules and never breaks Latin words mid-word', () => {
    const out = layoutParagraphs(
      fixedCharMeasure,
      ['一二三四五，六七八九十。HelloWorld 测试'],
      100,
      0,
    );
    expect(out.lines.length).toBeGreaterThan(1);
    for (const line of out.lines) {
      const firstText = line.tokens[0]?.text ?? '';
      expect(/^[，。、：；！？）」』》]/.test(firstText)).toBe(false);
    }
    const allTexts = out.lines.map((l) => l.tokens.map((t) => t.text).join(''));
    expect(allTexts.some((t) => t.includes('HelloWorld'))).toBe(true);
  });

  it('balances trailing orphan characters when line count stays identical', () => {
    const out = layoutParagraphs(fixedCharMeasure, ['一二三四五六七八九十甲'], 200, 0);
    expect(out.lines).toHaveLength(2);
    expect(out.lines[1]?.tokens.length).toBeGreaterThan(1);
  });

  it('scales auto font size smoothly across short quotes and long excerpts', () => {
    const shortSize = computeAutoFontSize('少即是多。', '3:4', 'gallery');
    const longSize = computeAutoFontSize('字'.repeat(280), '3:4', 'gallery');
    expect(shortSize).toBeGreaterThan(longSize);
  });

  it('splits vertical columns with punctuation classification for tategaki', () => {
    const cols = layoutVerticalColumns('天地玄黄，==宇宙洪荒==。', 6, true);
    expect(cols.length).toBeGreaterThanOrEqual(2);
    const flat = cols.flatMap((c) => c.glyphs);
    expect(flat.some((g) => g.highlight && g.char === '宇')).toBe(true);
    expect(flat.find((g) => g.char === '，')?.kind).toBe('punct-top-right');
  });

  it('preserves explicit single line breaks inside paragraphs and multi-line quotes', () => {
    const raw = '第一行文字\n第二行文字\n第三行文字';
    const blocks = parseMarkdownBlocks(raw, true);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.type).toBe('paragraph');
    const laid = layoutStyledRuns(
      (txt) => fixedCharMeasure(txt),
      blocks[0]!.type === 'paragraph' ? blocks[0]!.runs : [],
      600,
      0,
    );
    expect(laid.lines).toHaveLength(3);
    expect(laid.lines.map((l) => l.tokens.map((t) => t.text).join(''))).toEqual([
      '第一行文字',
      '第二行文字',
      '第三行文字',
    ]);

    const quoted = '> 引文第一行\n> 引文第二行';
    const qBlocks = parseMarkdownBlocks(quoted, true);
    expect(qBlocks).toHaveLength(1);
    expect(qBlocks[0]?.type).toBe('quote');
  });

  it('parses nested lists, Chinese numbered lists, task checklists, fenced code, inline images, and rich inline marks', () => {
    const md = [
      '1、完成 libtv 商单',
      '  - 子任务一',
      '    * 三级说明',
      '2) 整理发票',
      '- [x] 已完成事项',
      '- [ ] 待办事项',
      '',
      '![架构图](joka-img://shot-1)',
      '',
      '```ts',
      'const x = 1;',
      '```',
    ].join('\n');
    const blocks = parseMarkdownBlocks(md, true);
    expect(blocks.map((b) => b.type)).toEqual([
      'list',
      'list',
      'list',
      'list',
      'list',
      'list',
      'image',
      'codeblock',
    ]);
    const listBlocks = blocks.filter(
      (b): b is Extract<(typeof blocks)[number], { type: 'list' }> => b.type === 'list',
    );
    expect(listBlocks.map((b) => b.depth)).toEqual([0, 1, 2, 0, 0, 0]);
    expect(listBlocks[0]).toMatchObject({ ordered: true, marker: '1.' });
    expect(listBlocks[3]).toMatchObject({ ordered: true, marker: '2.' });
    expect(listBlocks[4]).toMatchObject({ checked: true });
    expect(listBlocks[5]).toMatchObject({ checked: false });
    expect(extractInlineImageRefs(md)).toEqual(['joka-img://shot-1']);

    const inlineRuns = parseInlineRuns('含 *斜体*、~~删除线~~ 与 [官网](https://joka.qiaomu.ai)');
    expect(inlineRuns.some((r) => r.italic && r.text === '斜体')).toBe(true);
    expect(inlineRuns.some((r) => r.strike && r.text === '删除线')).toBe(true);
    expect(inlineRuns.some((r) => r.link && r.text === '官网')).toBe(true);
  });

  it('prevents ordered badge overlap at large font sizes and aligns list rails cleanly', () => {
    const fakeCtxObj = {
      font: '',
      measureText(txt: string) {
        const sizeMatch = fakeCtxObj.font.match(/(\d+)px/);
        const px = sizeMatch ? parseInt(sizeMatch[1]!, 10) : 24;
        let width = 0;
        for (const ch of txt) {
          width += /[\u4e00-\u9fff，。！？；：「」『』（）]/.test(ch) ? px : px * 0.62;
        }
        return { width };
      },
    };
    const fakeCtx = fakeCtxObj as unknown as CanvasRenderingContext2D;

    const md = [
      '1. 完成 libtv 商单，用 agy 辅助测 case',
      '2. 整理给字节的发票等',
      '10. 第十项对齐验证',
    ].join('\n');
    const blocks = parseMarkdownBlocks(md, true);
    const col0 = computeListMarkerColumn(fakeCtx, blocks, 0, 58);
    const col2 = computeListMarkerColumn(fakeCtx, blocks, 2, 58);
    expect(col0.indentX).toBe(col2.indentX);
    expect(col0.indentX).toBeGreaterThan(col0.markerSlotW + 16);

    const laid = layoutMarkdownBlocks(
      fakeCtx,
      blocks,
      58,
      1.8,
      0,
      780,
      'sans-serif',
      400,
      700,
      {},
    );
    expect(laid.positioned).toHaveLength(3);
    // Intra-item lineH is tighter than global 1.8x so wrapped lines group with their item
    expect(laid.positioned[0]!.lineH).toBeLessThan(Math.round(58 * 1.8));
    expect(laid.positioned[0]!.indentX).toBeGreaterThan(56);
  });

  it('prefers plain text line breaks when HTML lacks rich formatting and collapses lines', () => {
    const plain = '第一行\n第二行\n第三行';
    const flatRich = {
      markdown: '第一行 第二行 第三行',
      hasRichFormatting: false,
      images: [],
    };
    expect(selectPreferredCapturedText(plain, flatRich)).toBe(plain);

    const semanticRich = {
      markdown: '1. 第一项\n2. 第二项',
      hasRichFormatting: true,
      images: [],
    };
    expect(selectPreferredCapturedText('第一项\n第二项', semanticRich)).toBe(
      '1. 第一项\n2. 第二项',
    );
  });

  it('supports 4 ordered list badge styles and 2-up inline image grid pairing', () => {
    const fakeCtxObj = {
      font: '',
      measureText(txt: string) {
        const sizeMatch = fakeCtxObj.font.match(/(\d+)px/);
        const px = sizeMatch ? parseInt(sizeMatch[1]!, 10) : 24;
        return { width: txt.length * px * 0.62 };
      },
    };
    const fakeCtx = fakeCtxObj as unknown as CanvasRenderingContext2D;

    expect(formatOrderedBadgeLabel('1.', 0, 'underline')).toBe('01');
    expect(formatOrderedBadgeLabel('1.', 0, 'editorial')).toBe('1.');
    expect(formatOrderedBadgeLabel('1.', 0, 'pill')).toBe('01');
    expect(formatOrderedBadgeLabel('1.', 0, 'outline')).toBe('1');

    const olBlocks = parseMarkdownBlocks('1. 第一步\n2. 第二步', true);
    for (const style of ['underline', 'editorial', 'pill', 'outline'] as const) {
      const col = computeListMarkerColumn(fakeCtx, olBlocks, 0, 52, style);
      expect(col.indentX).toBeGreaterThan(col.markerSlotW + 10);
    }

    const mdImages = [
      '![左图](joka-img://a#grid)',
      '![右图](joka-img://b#grid)',
      '![横图](joka-img://c#wide)',
    ].join('\n');
    const blocks = parseMarkdownBlocks(mdImages, true);
    expect(blocks.map((b) => b.type)).toEqual(['image-row', 'image']);
    if (blocks[0]?.type === 'image-row') {
      expect(blocks[0].items.map((i) => i.src)).toEqual(['joka-img://a', 'joka-img://b']);
    }
    if (blocks[1]?.type === 'image') {
      expect(blocks[1].layout).toBe('wide');
    }
    expect(extractInlineImageEntries(mdImages).map((e) => [e.src, e.layout])).toEqual([
      ['joka-img://a', 'grid'],
      ['joka-img://b', 'grid'],
      ['joka-img://c', 'wide'],
    ]);
    expect(formatInlineImageSource('joka-img://a#grid', 'contain')).toBe('joka-img://a');
    expect(formatInlineImageSource('joka-img://a', 'card')).toBe('joka-img://a#card');

    const merged = mergePrefs({
      typography: { ...DEFAULT_PREFS.typography, orderedListStyle: 'pill' },
    });
    expect(merged.typography.orderedListStyle).toBe('pill');

    const code = encodeRecipeCode({
      name: '胶囊序号',
      themeId: 'gallery',
      fontId: 'lxgw-wenkai',
      ratioId: '3:4',
      background: DEFAULT_PREFS.typography.background,
      highlightStyle: 'pill',
      lightOverlay: 'none',
      paddingPreset: 'normal',
      align: 'left',
      dropCap: false,
      orderedListStyle: 'outline',
    });
    expect(decodeRecipeCode(code)?.orderedListStyle).toBe('outline');
  });
});

describe('pure defaults, themes, and fonts invariants', () => {
  it('defaults to enabled PopClip mode, normal padding, and pure zero-brand poster', () => {
    expect(DEFAULT_PREFS.enabled).toBe(true);
    expect(DEFAULT_PREFS.typography.paddingPreset).toBe('normal');
    expect(DEFAULT_PREFS.typography.ambientGradientId).toBe('theme');
    expect(DEFAULT_PREFS.typography.showAttribution).toBe(false);
    expect(DEFAULT_PREFS.typography.showKicker).toBe(false);
    expect(SAMPLE_POSTER_INPUT.attribution).toBe('');
    expect(SAMPLE_POSTER_INPUT.kicker).toBe('');
    expect(SAMPLE_POSTER_INPUT.text).not.toMatch(/inkcard|http|\.com/i);
  });

  it('provides 33 unique themes (including pure-canvas), 8 featured themes, 5 atmospheres, 8 ambient gradients, 5 categories, and 5 ratios', () => {
    expect(POSTER_THEMES).toHaveLength(33);
    expect(new Set(POSTER_THEMES.map((t) => t.id)).size).toBe(33);
    expect(FEATURED_THEME_IDS).toHaveLength(8);
    for (const fid of FEATURED_THEME_IDS) {
      expect(POSTER_THEMES.some((t) => t.id === fid)).toBe(true);
    }
    for (const id of [
      'pure-canvas',
      'magazine-cover',
      'swiss-poster',
      'acid-zine',
      'receipt-memo',
      'museum-gold',
      'spotlight-card',
    ]) {
      expect(POSTER_THEMES.some((t) => t.id === id)).toBe(true);
    }
    expect(ATMOSPHERE_PRESETS).toHaveLength(5);
    expect(AMBIENT_GRADIENTS).toHaveLength(8);
    expect(THEME_CATEGORIES).toHaveLength(5);
    for (const cat of THEME_CATEGORIES) {
      expect(POSTER_THEMES.some((t) => t.category === cat.id)).toBe(true);
    }
    expect(POSTER_RATIOS).toHaveLength(5);
    expect(new Set(POSTER_RATIOS.map((r) => r.id)).size).toBe(5);
  });

  it('defaults to LXGW WenKai and forbids STSongti-SC anywhere in font stacks', () => {
    expect(POSTER_FONTS[0]?.id).toBe('lxgw-wenkai');
    expect(POSTER_FONTS[0]?.family).toBe('LXGW WenKai');
    expect(POSTER_FONTS.length).toBe(12);
    expect(FALLBACK_SERIF_STACK).not.toMatch(/STSongti/i);
    expect(FALLBACK_SANS_STACK).not.toMatch(/STSongti/i);
    for (const f of POSTER_FONTS) {
      expect(f.family).not.toMatch(/STSongti/i);
    }
  });
});
