/**
 * [INPUT]: depends on vitest, core/syntaxHighlight, core/markdown, core/typography, core/silkBackdrop, core/clipClassifier, core/smartSlicer, core/fonts, core/themes, core/recipeCode
 * [OUTPUT]: unit tests covering Wave 1 + Wave 2 fusion features (#17/#24 syntax+table, #06/#52 Visual DNA, R11/R12 silk backdrop, R21 privacy redaction, R33 ClipClassifier, R41 stamp badges, R51 smart zero-break slicer)
 * [POS]: Vitest suite inside tests/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { describe, expect, it } from 'vitest';
import {
  detectCodeLanguage,
  getCodePalette,
  tokenizeCodeLine,
} from '../src/core/syntaxHighlight';
import {
  parseInlineRuns,
  parseMarkdownBlocks,
  parseStampBadgeSpec,
} from '../src/core/markdown';
import { applyPanguSpacing } from '../src/core/typography';
import {
  SILK_BACKGROUNDS,
  deriveSilkPaletteFromHex,
} from '../src/core/silkBackdrop';
import {
  autoRedactSensitiveText,
  classifyCapturedContent,
  formatClassifiedContent,
} from '../src/core/clipClassifier';
import { computeSmartSliceCuts } from '../src/core/smartSlicer';
import { POSTER_FONTS, getFontStack } from '../src/core/fonts';
import { DEFAULT_TYPOGRAPHY, resolvePosterBackground } from '../src/core/themes';
import { decodeRecipeCode, encodeRecipeCode } from '../src/core/recipeCode';
import type { SavedLook } from '../src/core/types';

describe('#17 Syntax Highlighting & Diff', () => {
  it('detects TypeScript, Python, Go, and Diff accurately', () => {
    expect(detectCodeLanguage(['interface User {', '  const x = 1;', '}'])).toBe('ts');
    expect(detectCodeLanguage(['def hello():', '    print("hi")'])).toBe('python');
    expect(detectCodeLanguage(['package main', 'func main() {}'])).toBe('go');
    expect(detectCodeLanguage(['+const added = true;', '-const old = false;'])).toBe('diff');
  });

  it('tokenizes keywords, strings, numbers, and comments', () => {
    const line = tokenizeCodeLine('const count = 42; // answer', 'ts');
    expect(line.spans.some((t) => t.kind === 'keyword' && t.text === 'const')).toBe(true);
    expect(line.spans.some((t) => t.kind === 'number' && t.text === '42')).toBe(true);
    expect(line.spans.some((t) => t.kind === 'comment' && t.text.includes('answer'))).toBe(true);
  });

  it('provides distinct light and dark code palettes', () => {
    const light = getCodePalette(false);
    const dark = getCodePalette(true);
    expect(light.keyword).not.toBe(dark.keyword);
    expect(light.diffAddBg).toBeTruthy();
    expect(dark.diffDelBg).toBeTruthy();
  });
});

describe('#24 Markdown Tables, R21 Privacy Redaction & R41 Stamp Badges', () => {
  it('parses GFM tables with alignment markers and data rows', () => {
    const md = [
      '| 维度 | Joka | 传统工具 |',
      '| :--- | :---: | ---: |',
      '| 速度 | 1 秒 | 3 分钟 |',
      '| 排版 | 出版级 | 手动 |',
    ].join('\n');
    const blocks = parseMarkdownBlocks(md, true);
    expect(blocks).toHaveLength(1);
    const tbl = blocks[0];
    expect(tbl?.type).toBe('table');
    if (tbl?.type === 'table') {
      expect(tbl.headers.map((runs) => runs.map((r) => r.text).join(''))).toEqual([
        '维度',
        'Joka',
        '传统工具',
      ]);
      expect(tbl.alignments).toEqual(['left', 'center', 'right']);
      expect(tbl.rows).toHaveLength(2);
      expect(tbl.rows[0]?.map((runs) => runs.map((r) => r.text).join(''))).toEqual([
        '速度',
        '1 秒',
        '3 分钟',
      ]);
    }
  });

  it('parses all 4 privacy redaction styles and protects them from pangu spacing', () => {
    const raw = '密钥 ||@sk-123456|| 手机 ||#13800138000|| 金额 ||~¥998|| 名字 ||*张三|| 默认 ||隐身||';
    const spaced = applyPanguSpacing(raw);
    expect(spaced).toContain('||@sk-123456||');
    expect(spaced).toContain('||#13800138000||');

    const runs = parseInlineRuns(raw);
    const redacts = runs.filter((t) => t.redact);
    expect(redacts.map((t) => t.redact)).toEqual(['secure', 'skeleton', 'washi', 'mosaic', 'skeleton']);
    expect(redacts[0]?.text).toBe('sk-123456');
  });

  it('parses inline ::badge[...] and standalone ::badge-corner[...]', () => {
    const spec = parseStampBadgeSpec('干货|purple');
    expect(spec).toEqual({ label: '干货', color: 'purple' });

    const blocks = parseMarkdownBlocks(
      '::badge-corner[DONE|green]\n正文包含 ::badge[必读|red] 徽章',
      true,
    );
    expect(blocks[0]?.type).toBe('corner-badge');
    if (blocks[0]?.type === 'corner-badge') {
      expect(blocks[0].badge).toEqual({ label: 'DONE', color: 'green' });
    }

    expect(blocks[1]?.type).toBe('paragraph');
    if (blocks[1]?.type === 'paragraph') {
      const badgeRun = blocks[1].runs.find((t) => t.badge);
      expect(badgeRun?.badge).toEqual({ label: '必读', color: 'red' });
    }

    // Pangu spacing must not break badge syntax
    expect(applyPanguSpacing('好文::badge[NEW|blue]必读')).toContain('::badge[NEW|blue]');
  });
});

describe('R11 × R12 Silk Flow Field Backdrop', () => {
  it('derives dark silk for light photos and light silk for dark photos', () => {
    const darkSilk = deriveSilkPaletteFromHex('#3B82F6', true);
    expect(darkSilk.dark).toBe(true);
    expect(darkSilk.colorA).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(darkSilk.colorC).not.toBe(darkSilk.colorB);

    const lightSilk = deriveSilkPaletteFromHex('#F59E0B', false);
    expect(lightSilk.dark).toBe(false);
    expect(lightSilk.colorA).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it('resolves both preset silk and custom photo-extracted silk backgrounds', () => {
    const presetRes = resolvePosterBackground({
      ...DEFAULT_TYPOGRAPHY,
      background: {
        ...DEFAULT_TYPOGRAPHY.background,
        mode: 'silk',
        presetId: SILK_BACKGROUNDS[0]!.id,
      },
    });
    expect(presetRes?.kind).toBe('silk');
    if (presetRes?.kind === 'silk') {
      expect(presetRes.colorA).toBe(SILK_BACKGROUNDS[0]!.colorA);
    }

    const customRes = resolvePosterBackground({
      ...DEFAULT_TYPOGRAPHY,
      background: {
        ...DEFAULT_TYPOGRAPHY.background,
        mode: 'silk',
        presetId: undefined,
        gradientFrom: '#101828',
        gradientVia: '#3B2870',
        gradientTo: '#9333EA',
        gradientAngle: 42,
      },
    });
    expect(customRes?.kind).toBe('silk');
    if (customRes?.kind === 'silk') {
      expect(customRes.colorA).toBe('#101828');
      expect(customRes.colorB).toBe('#3B2870');
      expect(customRes.colorC).toBe('#9333EA');
    }
  });
});

describe('R33 ClipClassifier & Local Privacy Auto-Redaction', () => {
  it('routes IDE code snippets, filters 1-line terminal commands, and recognizes URLs & hex colors', () => {
    const codeCls = classifyCapturedContent(
      'export async function load() {\n  const res = await fetch("/api");\n  return res.json();\n}',
      'com.microsoft.VSCode',
    );
    expect(codeCls.kind).toBe('code');
    expect(formatClassifiedContent('const x = 1;', codeCls)).toContain('```');

    // 1-line unindented terminal command must stay plain text
    const termCls = classifyCapturedContent('git status', 'com.apple.Terminal');
    expect(termCls.kind).toBe('text');

    const urlCls = classifyCapturedContent('https://qiaomu.ai/joka');
    expect(urlCls.kind).toBe('url');
    expect(urlCls.url).toBe('https://qiaomu.ai/joka');

    const colorCls = classifyCapturedContent('#7C3AED #02CBDA #EC5FA8');
    expect(colorCls.kind).toBe('color');
    expect(colorCls.colors).toHaveLength(3);
    expect(formatClassifiedContent('#7C3AED #02CBDA', colorCls)).toContain('| 序号 | 色值 | 备注 |');
  });

  it('auto-redacts API keys, emails, CN phone numbers, and prices without double-wrapping', () => {
    const input = '联系 joe@example.com 或 13812345678，密钥 sk-proj_abc1234567890，报价 ¥1,299.00，保留 ||#已有打码||';
    const res = autoRedactSensitiveText(input);
    expect(res.count).toBe(4);
    expect(res.text).toContain('||#joe@example.com||');
    expect(res.text).toContain('||#13812345678||');
    expect(res.text).toContain('||@sk-proj_abc1234567890||');
    expect(res.text).toContain('||~¥1,299.00||');
    expect(res.text).toContain('||#已有打码||');
    expect(res.text).not.toContain('||||');
  });
});

describe('R51 Smart Zero-Break Long-Poster Slicer', () => {
  it('returns single slice when canvas fits within 1 page', () => {
    const cuts = computeSmartSliceCuts(1200, 1300, [
      { y: 100, height: 400, type: 'paragraph' },
      { y: 540, height: 400, type: 'paragraph' },
    ]);
    expect(cuts).toEqual([0, 1200]);
  });

  it('cuts strictly inside inter-block gaps and never splits through a block', () => {
    const blocks = [
      { y: 80, height: 420, type: 'paragraph' },   // 80..500
      { y: 540, height: 440, type: 'paragraph' },  // 540..980
      { y: 1020, height: 420, type: 'paragraph' }, // 1020..1440  (gap 1440..1500)
      { y: 1500, height: 440, type: 'paragraph' }, // 1500..1940
      { y: 1980, height: 460, type: 'paragraph' }, // 1980..2440
      { y: 2480, height: 420, type: 'paragraph' }, // 2480..2900
    ];
    const cuts = computeSmartSliceCuts(3000, 1450, blocks);
    expect(cuts.length).toBeGreaterThanOrEqual(3);
    expect(cuts[0]).toBe(0);
    expect(cuts[cuts.length - 1]).toBe(3000);

    // Every internal cut must avoid slicing inside any block rect
    for (const c of cuts.slice(1, -1)) {
      const hitsInsideBlock = blocks.some((b) => c > b.y && c < b.y + b.height);
      expect(hitsInsideBlock).toBe(false);
    }
  });
});

describe('#06 × #52 Visual DNA Font Pairing & Recipe Round-Trip', () => {
  it('prepends Latin font family ahead of CJK font stack', () => {
    const cjkFont = POSTER_FONTS[0]!;
    const autoStack = getFontStack(cjkFont, 'auto');
    const pairedStack = getFontStack(cjkFont, 'newsreader');
    expect(pairedStack.startsWith('"Newsreader", ')).toBe(true);
    expect(pairedStack).toContain(autoStack);
  });

  it('preserves latinFontId, seriesDnaLock, stampBadge, and silk background in recipe codes', () => {
    const look: SavedLook = {
      id: 'dna-1',
      name: '丝绸专栏 DNA',
      createdAt: 1700000000000,
      themeId: 'gallery',
      fontId: 'lxgw-wenkai',
      ratioId: '3:4',
      background: {
        mode: 'silk',
        presetId: 'silk-aurora',
        solidColor: '#ffffff',
        gradientFrom: '#1E1B4B',
        gradientTo: '#EC4899',
        gradientAngle: 135,
      },
      highlightStyle: 'marker',
      lightOverlay: 'none',
      paddingPreset: 'normal',
      align: 'theme',
      dropCap: false,
      latinFontId: 'newsreader',
      seriesDnaLock: true,
      stampBadge: '干货|purple',
    };
    const code = encodeRecipeCode(look);
    const decoded = decodeRecipeCode(code);
    expect(decoded).not.toBeNull();
    expect(decoded?.background.mode).toBe('silk');
    expect(decoded?.latinFontId).toBe('newsreader');
    expect(decoded?.seriesDnaLock).toBe(true);
    expect(decoded?.stampBadge).toBe('干货|purple');
  });
});
