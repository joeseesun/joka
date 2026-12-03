/**
 * [INPUT]: depends on vitest, core markdown/typography/paginator/imagePalette/selectionExtract/color, and lib zip/storage
 * [OUTPUT]: unit tests verifying bilingual blocks, Drop Cap line narrowing, carousel pagination, image palette extraction, attribution cleaning, ZIP encoding, and preference sanitization
 * [POS]: master-craft feature test suite inside tests/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { describe, expect, it } from 'vitest';
import {
  parseInlineRuns,
  parseMarkdownBlocks,
  stripMarkdownBlockMarkers,
} from '../src/core/markdown';
import {
  applyPanguSpacing,
  getCjkPunctuationKerning,
  layoutStyledRuns,
  measureTokenList,
  tokenizeInlineRuns,
} from '../src/core/typography';
import {
  appendNewSlide,
  deleteSlideAt,
  moveSlide,
  splitTextIntoSlides,
  updateSlideText,
} from '../src/core/paginator';
import { POSTER_FONTS, resolveSlideFont } from '../src/core/fonts';
import { extractPaletteFromPixels } from '../src/core/imagePalette';
import { cleanPageAttribution } from '../src/core/selectionExtract';
import { normalizeHex, resolveCardSurfaceTheme } from '../src/core/color';
import {
  autoHighlightGoldenSentence,
  hasHighlightMarkers,
  splitHighlightSentences,
  toggleSentenceHighlight,
} from '../src/core/goldenSentence';
import { decodeRecipeCode, encodeRecipeCode } from '../src/core/recipeCode';
import { smartPolishPosterText } from '../src/core/smartPolish';
import {
  cleanSourceUrl,
  generateQrMatrix,
  getQrReadabilityStatus,
  resolveQrRenderState,
} from '../src/core/qrcode';
import {
  DEFAULT_AUTHOR,
  DEFAULT_BACKGROUND,
  DEFAULT_QR_CODE,
  DEFAULT_TYPOGRAPHY,
  POSTER_THEMES,
} from '../src/core/themes';
import { buildZipBytes } from '../src/lib/zip';
import { mergePrefs } from '../src/lib/storage';

const charMeasure = (str: string) => {
  let width = 0;
  for (const ch of str) {
    width += /[\u4e00-\u9fff，。！？；：「」『』（）]/.test(ch) ? 20 : 11;
  }
  return width;
};

describe('bilingual markdown & drop cap indentation', () => {
  it('parses :: bilingual blocks and strips :: marker in plain mode', () => {
    const raw = ':: Simplicity is about subtracting the obvious.\n\n极简就是减去显而易见的东西。';
    const blocks = parseMarkdownBlocks(raw, true);
    expect(blocks.map((b) => b.type)).toEqual(['bilingual', 'paragraph']);
    expect(stripMarkdownBlockMarkers(raw)).toBe(
      'Simplicity is about subtracting the obvious.\n\n极简就是减去显而易见的东西。',
    );
  });

  it('narrows only the first N lines when firstLinesIndent is specified', () => {
    const runs = [
      {
        text: '一二三四五六七八九十甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未',
        bold: false,
        highlight: false,
      },
    ];
    const out = layoutStyledRuns(charMeasure, runs, 200, 0, undefined, {
      count: 2,
      width: 60,
    });
    expect(out.lines.length).toBeGreaterThanOrEqual(3);
    expect(out.lines[0]!.width).toBeLessThanOrEqual(140);
    expect(out.lines[1]!.width).toBeLessThanOrEqual(140);
    expect(out.lines[2]!.width).toBeGreaterThan(140);
  });
});

describe('carousel paginator', () => {
  it('splits manually on === even when carouselMode is off', () => {
    const text = '# 第一页\n\n内容一\n\n===\n\n内容二';
    const slides = splitTextIntoSlides(text, 'auto', false);
    expect(slides).toHaveLength(2);
    expect(slides[0]!.isCover).toBe(true);
    expect(slides[1]!.isCover).toBe(false);
  });

  it('keeps auto ratio as a single slide without ===', () => {
    const longText = '# 标题\n\n' + '这是一段很长的正文内容。'.repeat(30);
    const slides = splitTextIntoSlides(longText, 'auto', true);
    expect(slides).toHaveLength(1);
  });

  it('auto-paginates long content on 3:4 with cover slide and avoids orphaned headings', () => {
    const sections = [
      '# 深度阅读的方法',
      '阅读不是比谁翻得快，而是看谁留得住。',
      '## 一、慢下来做标注',
      '每一段真正值得记住的文字，都需要我们在页边留下一句自己的思考与回响，这比划一百条线更重要。'.repeat(2),
      '## 二、把想法变成卡片',
      '输出是最好的内化方式。把打动你的段落排成一张安静干净的海报，本身就是在重新梳理自己的认知框架。'.repeat(2),
    ].join('\n\n');

    const slides = splitTextIntoSlides(sections, '3:4', true);
    expect(slides.length).toBeGreaterThanOrEqual(2);
    expect(slides[0]!.isCover).toBe(true);
    for (const slide of slides) {
      const lines = slide.text.trim().split('\n');
      const lastLine = lines[lines.length - 1] ?? '';
      if (slides.indexOf(slide) > 0) {
        expect(/^#{1,3}\s+/.test(lastLine)).toBe(false);
      }
    }
  });
});

describe('image palette, attribution cleaning & ZIP builder', () => {
  it('extracts valid dominant, secondary, and accent hex colors from RGBA buffer', () => {
    const rgba = new Uint8ClampedArray(4 * 30);
    for (let i = 0; i < 15; i++) {
      rgba[i * 4] = 28;
      rgba[i * 4 + 1] = 42;
      rgba[i * 4 + 2] = 94;
      rgba[i * 4 + 3] = 255;
    }
    for (let i = 15; i < 25; i++) {
      rgba[i * 4] = 232;
      rgba[i * 4 + 1] = 216;
      rgba[i * 4 + 2] = 192;
      rgba[i * 4 + 3] = 255;
    }
    for (let i = 25; i < 30; i++) {
      rgba[i * 4] = 217;
      rgba[i * 4 + 1] = 72;
      rgba[i * 4 + 2] = 26;
      rgba[i * 4 + 3] = 255;
    }
    const palette = extractPaletteFromPixels(rgba);
    expect(normalizeHex(palette.dominantHex)).toBe(palette.dominantHex);
    expect(normalizeHex(palette.secondaryHex)).toBe(palette.secondaryHex);
    expect(normalizeHex(palette.accentHex)).toBe(palette.accentHex);
    expect(palette.meshColors).toHaveLength(3);
  });

  it('strips noisy platform suffixes and formats page attribution cleanly', () => {
    expect(
      cleanPageAttribution({
        title: '如何构建冷静克制的设计系统 - 少数派',
        author: '乔木',
      }),
    ).toBe('乔木 · 《如何构建冷静克制的设计系统》');

    const longAttr = cleanPageAttribution({
      title:
        '这是一篇标题非常非常长长到绝对超过四十二个字而且内容极其丰富还带有各种网站后缀的文章标题示例 - 知乎',
    });
    expect([...longAttr].length).toBeLessThanOrEqual(42);
    expect(longAttr.endsWith('…')).toBe(true);
  });

  it('builds a valid store-mode ZIP archive with PK headers', () => {
    const dataA = new TextEncoder().encode('hello-slide-1');
    const dataB = new TextEncoder().encode('hello-slide-2');
    const zip = buildZipBytes([
      { name: 'slide-01.png', data: dataA },
      { name: 'slide-02.png', data: dataB },
    ]);
    // Local file header signature PK\x03\x04
    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);
    expect(zip[2]).toBe(0x03);
    expect(zip[3]).toBe(0x04);
    // End of central directory signature PK\x05\x06 at zip.length - 22
    const eocdOffset = zip.length - 22;
    expect(zip[eocdOffset]).toBe(0x50);
    expect(zip[eocdOffset + 1]).toBe(0x4b);
    expect(zip[eocdOffset + 2]).toBe(0x05);
    expect(zip[eocdOffset + 3]).toBe(0x06);
  });

  it('preserves and sanitizes new typography and author fields in mergePrefs', () => {
    const merged = mergePrefs({
      author: {
        ...DEFAULT_AUTHOR,
        enabled: true,
        name: '向阳乔木',
        handle: '@vista8',
        sealText: '向阳乔木印章太长会截断',
        sealStyle: 'baiwen',
      },
      typography: {
        ...DEFAULT_TYPOGRAPHY,
        lightOverlay: 'blinds',
        highlightStyle: 'underline',
        dropCap: true,
        carouselMode: true,
        exportFormat: 'webp',
        transparentCard: true,
      },
    });
    expect(merged.author.enabled).toBe(true);
    expect(merged.author.sealText).toBe('向阳乔木');
    expect(merged.author.sealStyle).toBe('baiwen');
    expect(merged.typography.lightOverlay).toBe('blinds');
    expect(merged.typography.highlightStyle).toBe('underline');
    expect(merged.typography.dropCap).toBe(true);
    expect(merged.typography.carouselMode).toBe(true);
    expect(merged.typography.exportFormat).toBe('webp');
    expect(merged.typography.transparentCard).toBe(true);
  });
});

describe('golden sentence highlighter, recipe codes & card surface themes', () => {
  it('auto-highlights a punchy sentence and toggles sentences cleanly', () => {
    const plain = '# 留白\n\n排版不是填满页面。真正高级的表达，往往懂得在恰当的地方留白。';
    expect(hasHighlightMarkers(plain)).toBe(false);
    const auto = autoHighlightGoldenSentence(plain);
    expect(hasHighlightMarkers(auto)).toBe(true);
    expect(auto).toContain('==');

    const sentences = splitHighlightSentences(plain);
    expect(sentences.length).toBeGreaterThanOrEqual(2);
    const toggled = toggleSentenceHighlight(plain, 0);
    expect(toggled).toContain('==排版不是填满页面==');
    const untoggled = toggleSentenceHighlight(toggled, 0);
    expect(untoggled).toBe(plain);
  });

  it('round-trips shareable recipe codes and rejects malformed strings', () => {
    const code = encodeRecipeCode({
      name: '晨间展签',
      themeId: 'placard',
      fontId: 'lxgw-wenkai',
      ratioId: '3:4',
      background: { ...DEFAULT_BACKGROUND, mode: 'solid', presetId: 'warm-oat', solidColor: '#EFE7D8' },
      highlightStyle: 'circle',
      lightOverlay: 'prism',
      paddingPreset: 'airy',
      align: 'left',
      dropCap: true,
      accentOverride: '#C94A29',
      cardSurface: 'warm-paper',
      paperStack: true,
      bookmarkRibbon: true,
      watermarkGlyph: true,
    });
    expect(code.startsWith('INKCARD:v1:')).toBe(true);
    const decoded = decodeRecipeCode(code);
    expect(decoded).not.toBeNull();
    expect(decoded?.themeId).toBe('placard');
    expect(decoded?.highlightStyle).toBe('circle');
    expect(decoded?.lightOverlay).toBe('prism');
    expect(decoded?.bookmarkRibbon).toBe(true);
    expect(decoded?.accentOverride).toBe('#C94A29');
    expect(decodeRecipeCode('invalid-code')).toBeNull();
  });

  it('adapts card surface & accent overrides and sanitizes new prefs fields', () => {
    const gallery = POSTER_THEMES.find((t) => t.id === 'gallery')!;
    const darkCard = resolveCardSurfaceTheme(gallery, 'obsidian', '#C94A29');
    expect(darkCard.ink).toBe('#F4F4F0');
    expect(darkCard.accent).toBe('#C94A29');
    expect(darkCard.highlightBg).toContain('rgba(201, 74, 41');

    const merged = mergePrefs({
      typography: {
        ...DEFAULT_TYPOGRAPHY,
        highlightStyle: 'circle',
        lightOverlay: 'film-date',
        cardSurface: 'frosted',
        accentOverride: '#1d4ed8',
        paperStack: true,
        bookmarkRibbon: true,
        watermarkGlyph: true,
      },
    });
    expect(merged.typography.highlightStyle).toBe('circle');
    expect(merged.typography.lightOverlay).toBe('film-date');
    expect(merged.typography.cardSurface).toBe('frosted');
    expect(merged.typography.accentOverride).toBe('#1D4ED8');
    expect(merged.typography.paperStack).toBe(true);
    expect(merged.typography.bookmarkRibbon).toBe(true);
    expect(merged.typography.watermarkGlyph).toBe(true);
  });

  it('polishes PDF line wraps, CJK punctuation outside URLs, title promotion, and golden highlight', () => {
    const raw = [
      'AI 时代的设计直觉',
      '',
      '在复杂工具泛滥的年代,真正稀缺的不是按钮数量而是对细节与',
      '节奏的敬畏!请访问 https://example.com/path?a=1,2 查看示例.',
    ].join('\n');
    const polished = smartPolishPosterText(raw);
    expect(polished.startsWith('# AI 时代的设计直觉\n\n')).toBe(true);
    expect(polished.replace(/==/g, '')).toContain('年代，真正稀缺的不是按钮数量而是对细节与节奏的敬畏！');
    expect(polished).toContain('https://example.com/path?a=1,2');
    expect(hasHighlightMarkers(polished)).toBe(true);
  });

  it('includes vinyl, chat, terminal signature themes and preserves texture/radius/frame in recipes & prefs', () => {
    const vinyl = POSTER_THEMES.find((t) => t.id === 'vinyl');
    const chat = POSTER_THEMES.find((t) => t.id === 'chat');
    const terminal = POSTER_THEMES.find((t) => t.id === 'terminal');
    expect(vinyl?.layout).toBe('vinyl');
    expect(chat?.layout).toBe('chat');
    expect(terminal?.layout).toBe('terminal');

    const code = encodeRecipeCode({
      name: '黑胶典藏',
      themeId: 'vinyl',
      fontId: 'noto-serif-sc',
      ratioId: '3:4',
      background: DEFAULT_BACKGROUND,
      highlightStyle: 'pill',
      lightOverlay: 'none',
      paddingPreset: 'normal',
      align: 'center',
      dropCap: false,
      paperTexture: 'linen',
      cardRadius: 'rounded',
      framePresentation: 'mat',
    });
    const decoded = decodeRecipeCode(code);
    expect(decoded?.paperTexture).toBe('linen');
    expect(decoded?.cardRadius).toBe('rounded');
    expect(decoded?.framePresentation).toBe('mat');

    const sanitized = mergePrefs({
      typography: {
        ...DEFAULT_TYPOGRAPHY,
        paperTexture: 'grid',
        cardRadius: 'sharp',
        framePresentation: 'tilt',
      },
    });
    expect(sanitized.typography.paperTexture).toBe('grid');
    expect(sanitized.typography.cardRadius).toBe('sharp');
    expect(sanitized.typography.framePresentation).toBe('tilt');
  });

  it('applies optical kerning for consecutive full-width CJK punctuation marks', () => {
    expect(getCjkPunctuationKerning('》', '，', 20, 20)).toBeLessThan(0);
    expect(getCjkPunctuationKerning('，', '「', 20, 20)).toBeLessThan(0);
    expect(getCjkPunctuationKerning('“', '《', 20, 20)).toBeLessThan(0);
    expect(getCjkPunctuationKerning('墨', '卡', 20, 20)).toBe(0);

    const tokens = tokenizeInlineRuns([
      { text: '《墨卡》，「好用」', bold: false, highlight: false },
    ]);
    const measuredWidth = measureTokenList(tokens, charMeasure, 0);
    const naiveWidth = tokens.reduce((sum, t) => sum + charMeasure(t.text), 0);
    expect(measuredWidth).toBeLessThan(naiveWidth);
  });

  it('parses inline code spans, preserves code in pangu spacing, and parses callout blocks', () => {
    const runs = parseInlineRuns('运行 `npm test` 验证');
    expect(runs).toEqual([
      { text: '运行 ', bold: false, highlight: false },
      { text: 'npm test', bold: false, highlight: false, code: true },
      { text: ' 验证', bold: false, highlight: false },
    ]);
    expect(applyPanguSpacing('执行`v1.0测试`检查')).toBe('执行`v1.0测试`检查');

    const md = '> [!TIP] 排版技巧\n> 连续标点会自动挤压，例如 `pnpm build`。';
    const blocks = parseMarkdownBlocks(md, true);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({
      type: 'callout',
      kind: 'tip',
      title: '排版技巧',
    });
    expect(stripMarkdownBlockMarkers(md)).toBe(
      '排版技巧\n连续标点会自动挤压，例如 pnpm build。',
    );
  });

  it('polishes Chinese curly quotes, full-width parens/colons while protecting URLs and inline code', () => {
    const raw =
      '关于"极简设计"(第一原则):保持 `const x = "a(1):b"` 与 https://example.com/a:b 不变.';
    const polished = smartPolishPosterText(raw);
    const plain = polished.replace(/==/g, '');
    expect(plain).toContain('“极简设计”（第一原则）：保持');
    expect(plain).toContain('`const x = "a(1):b"`');
    expect(plain).toContain('https://example.com/a:b');
  });

  it('cleans tracking query params from source URLs and rejects unsafe schemes', () => {
    expect(
      cleanSourceUrl(
        'https://example.com/post?id=42&utm_source=x&fbclid=abc&spm=1.2#section',
      ),
    ).toBe('https://example.com/post?id=42#section');
    expect(cleanSourceUrl('chrome://extensions/?id=123')).toBe('');
    expect(cleanSourceUrl('file:///Users/test.html')).toBe('');
  });

  it('generates UTF-8 QR matrices, scores byte readability, and respects slide placement', () => {
    expect(generateQrMatrix('   ')).toBeNull();
    const matrix = generateQrMatrix('https://example.com/墨卡');
    expect(matrix).not.toBeNull();
    expect(matrix!.length).toBeGreaterThanOrEqual(21);
    expect(matrix!.length).toBe(matrix![0]!.length);

    expect(getQrReadabilityStatus('https://example.com').level).toBe('ideal');
    expect(getQrReadabilityStatus('a'.repeat(210)).level).toBe('dense');

    const offState = resolveQrRenderState(DEFAULT_QR_CODE, null);
    expect(offState.active).toBe(false);

    const lastSlideOnly = {
      ...DEFAULT_QR_CODE,
      enabled: true,
      mode: 'text' as const,
      content: 'https://example.com',
      caption: '扫码读原文',
      placement: 'last-slide' as const,
    };
    expect(
      resolveQrRenderState(lastSlideOnly, null, { index: 0, total: 3 }).active,
    ).toBe(false);
    expect(
      resolveQrRenderState(lastSlideOnly, null, { index: 2, total: 3 }).active,
    ).toBe(true);

    const allSlides = { ...lastSlideOnly, placement: 'all-slides' as const };
    expect(
      resolveQrRenderState(allSlides, null, { index: 0, total: 3 }).active,
    ).toBe(true);

    const imgMode = { ...lastSlideOnly, mode: 'image' as const };
    expect(resolveQrRenderState(imgMode, null).active).toBe(false);

    const sanitized = mergePrefs({
      qrCode: {
        enabled: true,
        mode: 'invalid' as unknown as 'text',
        content: 'https://example.com',
        caption: '超长提示语测试超过二十个字就会被自动截断掉的哦',
        placement: 'all-slides',
      },
    });
    expect(sanitized.qrCode.enabled).toBe(true);
    expect(sanitized.qrCode.mode).toBe('text');
    expect(sanitized.qrCode.placement).toBe('all-slides');
    expect(sanitized.qrCode.caption.length).toBe(20);
  });

  it('supports album slide text editing, deletion, reordering, appending, and per-slide font overrides', () => {
    const slides = splitTextIntoSlides('# 第一页\n\n内容 A\n\n===\n\n内容 B\n\n===\n\n内容 C', '3:4', true);
    expect(slides).toHaveLength(3);

    const edited = updateSlideText(slides, 1, '更新后的内容 B');
    expect(edited).toContain('更新后的内容 B');
    expect(splitTextIntoSlides(edited, '3:4', true)).toHaveLength(3);

    const overrides = { 0: 'noto-serif-sc', 2: 'smiley-sans' };
    const moved = moveSlide(slides, 0, 2, overrides);
    expect(moved.fontOverrides).toEqual({ 1: 'smiley-sans', 2: 'noto-serif-sc' });

    const deleted = deleteSlideAt(slides, 0, overrides);
    expect(deleted.nextIndex).toBe(0);
    expect(deleted.fontOverrides).toEqual({ 1: 'smiley-sans' });

    const appended = appendNewSlide(slides, '新增尾页');
    expect(appended.nextIndex).toBe(3);
    expect(appended.text).toContain('新增尾页');

    const f0 = resolveSlideFont(POSTER_FONTS, 'lxgw-wenkai', overrides, 0);
    const f1 = resolveSlideFont(POSTER_FONTS, 'lxgw-wenkai', overrides, 1);
    expect(f0.id).toBe('noto-serif-sc');
    expect(f1.id).toBe('lxgw-wenkai');
  });
});
