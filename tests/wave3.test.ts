/**
 * [INPUT]: depends on vitest, parseMermaidDiagram from ../src/core/diagram, parseMarkdownBlocks from ../src/core/markdown, applyDitherToImageData from ../src/core/ditherFilter, embedRecipeInPngBytes/extractRecipeFromPngBytes from ../src/lib/pngRecipe, encodeRecipeCode/decodeRecipeCode from ../src/core/recipeCode, DEFAULT_TYPOGRAPHY from ../src/core/themes
 * [OUTPUT]: unit tests covering Wave 3 Top 5 pure logic (O01 Mermaid diagrams, O02 Rough sketch recipe/prefs, O42 Ditherpunk/Risograph pixel filters, O89 PNG iTXt self-restoration)
 * [POS]: automated verification suite for Wave 3 open-source fusion features inside tests/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { describe, expect, it } from 'vitest';
import { parseMermaidDiagram } from '../src/core/diagram';
import { applyDitherToImageData } from '../src/core/ditherFilter';
import { parseMarkdownBlocks } from '../src/core/markdown';
import { decodeRecipeCode, encodeRecipeCode } from '../src/core/recipeCode';
import { DEFAULT_TYPOGRAPHY } from '../src/core/themes';
import type { SavedLook } from '../src/core/types';
import {
  embedRecipeInPngBytes,
  extractRecipeFromPngBytes,
  type EmbeddedPngRecipe,
} from '../src/lib/pngRecipe';

// Minimal valid 1x1 transparent PNG (67 bytes) for binary chunk codec tests
const MINIMAL_1X1_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, // PNG signature
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, // IHDR length + type
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, // 1x1
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, // RGBA + CRC
  0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, // IDAT length + type
  0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, // compressed data
  0x0d, 0x0a, 0x2d, 0xb4, // IDAT CRC
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, // IEND length + type
  0xae, 0x42, 0x60, 0x82, // IEND CRC
]);

describe('O01 Pure-Canvas Mermaid Flowchart Parser', () => {
  it('parses LR flowcharts with node shapes, chained edges, and edge labels', () => {
    const diagram = parseMermaidDiagram([
      'flowchart LR',
      '  A([灵感捕获]) --> B[AI 提炼] --> C{视觉排版}',
      '  C -->|单图| D((高清导出))',
      '  C -.->|长文| E(零断行切片)',
    ]);
    expect(diagram).not.toBeNull();
    expect(diagram!.direction).toBe('LR');
    expect(diagram!.nodes.map((n) => [n.id, n.shape, n.label])).toEqual([
      ['A', 'stadium', '灵感捕获'],
      ['B', 'rect', 'AI 提炼'],
      ['C', 'diamond', '视觉排版'],
      ['D', 'circle', '高清导出'],
      ['E', 'rounded', '零断行切片'],
    ]);
    expect(diagram!.edges).toHaveLength(4);
    expect(diagram!.edges[2]).toMatchObject({
      from: 'C',
      to: 'D',
      label: '单图',
      style: 'solid',
    });
    expect(diagram!.edges[3]).toMatchObject({
      from: 'C',
      to: 'E',
      label: '长文',
      style: 'dashed',
    });
  });

  it('emits diagram blocks from fenced mermaid/flow markdown blocks', () => {
    const md = [
      '# 工作流',
      '```mermaid',
      'graph TD',
      '  S[输入] ==> E[海报]',
      '```',
      '结语',
    ].join('\n');
    const blocks = parseMarkdownBlocks(md, true);
    const diag = blocks.find((b) => b.type === 'diagram');
    expect(diag?.type).toBe('diagram');
    if (diag?.type === 'diagram') {
      expect(diag.diagram.direction).toBe('TD');
      expect(diag.diagram.edges[0]?.style).toBe('bold');
    }
  });
});

describe('O89 Excalidraw-Style PNG iTXt Recipe Self-Restoration', () => {
  const sampleRecipe: EmbeddedPngRecipe = {
    v: 1,
    input: {
      text: '# 手绘知识卡\n\n让每一张导出图都能重新编辑。',
      attribution: 'Joka v0.7.0',
      kicker: 'WAVE 3',
      sourceUrl: 'https://joka.qiaomu.ai',
    },
    prefs: {
      themeId: 'gallery',
      fontId: 'lxgw-wenkai',
      ratioId: '3:4',
      typography: {
        ...DEFAULT_TYPOGRAPHY,
        sketchStyle: true,
        photoFilter: 'risograph',
      },
      author: {
        enabled: true,
        name: '向阳乔木',
        handle: '@vista8',
        showDate: true,
        showReadingMeta: false,
        sealText: '',
        sealStyle: 'zhuwen',
      },
      qrCode: { enabled: false, mode: 'text', content: '', caption: '', placement: 'last-slide' },
    },
  };

  it('embeds and extracts UTF-8 Chinese recipe cleanly before IEND', () => {
    const encoded = embedRecipeInPngBytes(MINIMAL_1X1_PNG, sampleRecipe);
    expect(encoded.length).toBeGreaterThan(MINIMAL_1X1_PNG.length);
    // Final 12 bytes must still be the exact IEND chunk
    expect(Array.from(encoded.slice(-12))).toEqual(Array.from(MINIMAL_1X1_PNG.slice(-12)));

    const extracted = extractRecipeFromPngBytes(encoded);
    expect(extracted).not.toBeNull();
    expect(extracted!.input.text).toBe(sampleRecipe.input.text);
    expect(extracted!.prefs.author?.name).toBe('向阳乔木');
    expect(extracted!.prefs.typography.sketchStyle).toBe(true);
    expect(extracted!.prefs.typography.photoFilter).toBe('risograph');
  });

  it('replaces an existing joka-recipe chunk without duplicating chunks', () => {
    const first = embedRecipeInPngBytes(MINIMAL_1X1_PNG, sampleRecipe);
    const updatedRecipe: EmbeddedPngRecipe = {
      ...sampleRecipe,
      input: { ...sampleRecipe.input, text: '第二版文案' },
    };
    const second = embedRecipeInPngBytes(first, updatedRecipe);
    expect(second.length).toBeLessThan(first.length);
    const extracted = extractRecipeFromPngBytes(second);
    expect(extracted?.input.text).toBe('第二版文案');
  });

  it('returns null for ordinary PNGs or non-PNG byte buffers', () => {
    expect(extractRecipeFromPngBytes(MINIMAL_1X1_PNG)).toBeNull();
    expect(extractRecipeFromPngBytes(new Uint8Array([1, 2, 3, 4, 5]))).toBeNull();
  });
});

describe('O42 Ditherpunk & Risograph Pixel Error Diffusion', () => {
  it('quantizes grayscale pixels to strict ink/paper binary pairs for Atkinson & Floyd-Steinberg', () => {
    const w = 8;
    const h = 8;
    const makeGradient = () => {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        const v = Math.round((i / (w * h - 1)) * 255);
        data[i * 4] = v;
        data[i * 4 + 1] = v;
        data[i * 4 + 2] = v;
        data[i * 4 + 3] = 200;
      }
      return data;
    };

    for (const kind of ['atkinson', 'floyd'] as const) {
      const out = applyDitherToImageData(makeGradient(), w, h, kind, '#181426', '#FFFDF8', '#7C3AED');
      const seen = new Set<string>();
      for (let i = 0; i < w * h; i++) {
        seen.add(`${out[i * 4]},${out[i * 4 + 1]},${out[i * 4 + 2]}`);
        // Alpha channel must be preserved
        expect(out[i * 4 + 3]).toBe(200);
      }
      expect(seen.size).toBe(2);
    }
  });

  it('produces at most 3 Risograph ink/accent/paper tones', () => {
    const w = 10;
    const h = 10;
    const buf = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const v = Math.round((i / (w * h - 1)) * 255);
      buf[i * 4] = v;
      buf[i * 4 + 1] = v;
      buf[i * 4 + 2] = v;
      buf[i * 4 + 3] = 255;
    }
    const out = applyDitherToImageData(buf, w, h, 'risograph', '#181426', '#FFFDF8', '#7C3AED');
    const seen = new Set<string>();
    for (let i = 0; i < w * h; i++) {
      seen.add(`${out[i * 4]},${out[i * 4 + 1]},${out[i * 4 + 2]}`);
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);
    expect(seen.size).toBeLessThanOrEqual(3);
  });
});

describe('O02 & O42 Recipe Code Round-Trip', () => {
  it('preserves sketchStyle and photoFilter inside JOKA1 recipe codes', () => {
    const look: SavedLook = {
      id: 'w3-sketch',
      name: '手绘孔版',
      createdAt: 1733500000000,
      themeId: 'gallery',
      fontId: 'lxgw-wenkai',
      ratioId: '3:4',
      background: DEFAULT_TYPOGRAPHY.background,
      highlightStyle: 'marker',
      lightOverlay: 'none',
      paddingPreset: 'normal',
      align: 'left',
      dropCap: false,
      sketchStyle: true,
      photoFilter: 'atkinson',
    };
    const code = encodeRecipeCode(look);
    const decoded = decodeRecipeCode(code);
    expect(decoded).not.toBeNull();
    expect(decoded!.sketchStyle).toBe(true);
    expect(decoded!.photoFilter).toBe('atkinson');
  });
});
