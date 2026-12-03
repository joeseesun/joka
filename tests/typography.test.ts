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
  parseRichRuns,
} from '../src/core/typography';
import { parseInlineRuns, parseMarkdownBlocks } from '../src/core/markdown';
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

  it('provides 32 unique themes, 8 featured themes, 5 atmospheres, 8 ambient gradients, 5 categories, and 5 ratios', () => {
    expect(POSTER_THEMES).toHaveLength(32);
    expect(new Set(POSTER_THEMES.map((t) => t.id)).size).toBe(32);
    expect(FEATURED_THEME_IDS).toHaveLength(8);
    for (const fid of FEATURED_THEME_IDS) {
      expect(POSTER_THEMES.some((t) => t.id === fid)).toBe(true);
    }
    for (const id of [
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
