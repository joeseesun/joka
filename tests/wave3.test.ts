/**
 * [INPUT]: depends on vitest, parseMermaidDiagram from ../src/core/diagram, parseMarkdownBlocks from ../src/core/markdown, applyDitherToImageData from ../src/core/ditherFilter, embedRecipeInPngBytes/extractRecipeFromPngBytes from ../src/lib/pngRecipe, encodeRecipeCode/decodeRecipeCode from ../src/core/recipeCode, DEFAULT_TYPOGRAPHY from ../src/core/themes
 * [OUTPUT]: unit tests covering Wave 3 Top 5 pure logic (O01 Mermaid diagrams, O02 Rough sketch recipe/prefs, O42 Ditherpunk/Risograph pixel filters, O89 PNG iTXt self-restoration)
 * [POS]: automated verification suite for Wave 3 open-source fusion features inside tests/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { describe, expect, it } from 'vitest';
import {
  clampAspectRatio,
  computeAdaptiveImageRowLayout,
  formatAspectRatioLabel,
  snapAspectRatio,
} from '../src/core/aspectSnap';
import { lucideZh } from '../src/core/assetPack';
import {
  computeElementDrawSize,
  drawCanvasElements,
  reorderCanvasElement,
  wrapFreeTextLines,
} from '../src/core/canvasElements';
import { cutoutFlatBackground, opaqueBounds } from '../src/core/cutout';
import { parseMermaidDiagram } from '../src/core/diagram';
import { applyDitherToImageData } from '../src/core/ditherFilter';
import {
  insertSideBySideImageInText,
  removeInlineImageFromText,
  replaceInlineImageInText,
  splitImageRowToStackInText,
  swapInlineImagesInText,
} from '../src/core/inlineImageOps';
import { parseMarkdownBlocks } from '../src/core/markdown';
import { TEXT_PRESETS, textPresetById } from '../src/core/textPresets';
import { POSTER_FONTS } from '../src/core/fonts';
import {
  parseCssFontFaces,
  parseUnicodeRanges,
  unicodeRangeMatchesText,
} from '../src/core/fontCache';
import {
  estimateMarkdownFreeTextHeight,
  hasMarkdownSyntax,
} from '../src/core/freeTextMarkdown';
import {
  VECTOR_DECORS,
  VECTOR_SHAPES,
  renderTokenizedSvg,
} from '../src/core/vectorShapes';
import { decodeRecipeCode, encodeRecipeCode } from '../src/core/recipeCode';
import { resolveFloatingTextBoxRect } from '../src/core/renderer';
import {
  alignNormalizedBoxes,
  boxesIntersect,
  computeSmartSnap,
  distributeNormalizedBoxes,
} from '../src/core/smartGuides';
import {
  classifyInputChange,
  createStudioHistoryStack,
  pushStudioSnapshot,
  redoStudioSnapshot,
  undoStudioSnapshot,
} from '../src/studio/useStudioHistory';
import {
  CUSTOM_RATIO_PRESETS,
  DEFAULT_TYPOGRAPHY,
  POSTER_THEMES,
  resolvePosterRatio,
} from '../src/core/themes';
import type { CanvasElement, SavedLook } from '../src/core/types';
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

describe('Direct Canvas Aspect-Ratio Magnetic Snapping', () => {
  it('magnetically snaps near standard ratios and natural photo ratio, and clamps extremes', () => {
    expect(snapAspectRatio(1.76).label).toBe('16:9');
    expect(snapAspectRatio(1.76).snapped).toBe(true);
    expect(snapAspectRatio(1.01).label).toBe('1:1');
    expect(snapAspectRatio(1.42, 1.44)).toMatchObject({ label: '原图', snapped: true });
    expect(snapAspectRatio(1.22)).toMatchObject({ label: '1.22:1', snapped: false });
    expect(clampAspectRatio(0.1)).toBe(0.65);
    expect(clampAspectRatio(9.9)).toBe(2.6);
    expect(formatAspectRatioLabel(undefined)).toBe('自动');
    expect(formatAspectRatioLabel(16 / 9)).toBe('16:9');
    expect(formatAspectRatioLabel(1.44, 1.44)).toBe('原图');
  });

  it('computes Google-Photos-style adaptive multi-image row widths and exact row sums', () => {
    const adaptive = computeAdaptiveImageRowLayout([16 / 9, 3 / 4], 900, 14, {
      maxRowH: 520,
    });
    expect(adaptive.cellWidths).toHaveLength(2);
    expect(adaptive.cellWidths[0]! + adaptive.cellWidths[1]! + 14).toBe(900);
    // Landscape image should get significantly wider share than portrait image
    expect(adaptive.cellWidths[0]!).toBeGreaterThan(adaptive.cellWidths[1]! * 1.8);

    const equal3 = computeAdaptiveImageRowLayout([16 / 9, 3 / 4, 1], 900, 10, {
      equalSplit: true,
      maxRowH: 400,
    });
    expect(equal3.cellWidths).toHaveLength(3);
    expect(equal3.cellWidths.reduce((a, b) => a + b, 0) + 20).toBe(900);
    expect(Math.abs(equal3.cellWidths[0]! - equal3.cellWidths[1]!)).toBeLessThanOrEqual(1);
  });

  it('auto-groups 2-4 adjacent inline images into image-row while keeping blank-separated stacked', () => {
    const blocks = parseMarkdownBlocks(
      [
        '![](joka-img://a)',
        '![](joka-img://b)',
        '![](joka-img://c)',
        '',
        '![](joka-img://d)',
      ].join('\n'),
      true,
    );
    expect(blocks.map((b) => b.type)).toEqual(['image-row', 'image']);
    if (blocks[0]?.type === 'image-row') {
      expect(blocks[0].items.map((it) => it.src)).toEqual([
        'joka-img://a',
        'joka-img://b',
        'joka-img://c',
      ]);
    }
  });

  it('supports pure inline image ops: side-by-side insert, swap, replace, split, and remove', () => {
    const base = '标题\n\n![](joka-img://a)';
    const paired = insertSideBySideImageInText(base, 'joka-img://a', 'joka-img://b', 'right');
    expect(paired).toContain('![](joka-img://a#grid)\n![](joka-img://b#grid)');

    const swapped = swapInlineImagesInText(paired, 'joka-img://a', 'joka-img://b');
    expect(swapped).toContain('![](joka-img://b#grid)\n![](joka-img://a#grid)');

    const replaced = replaceInlineImageInText(swapped, 'joka-img://b', 'joka-img://c');
    expect(replaced).toContain('![](joka-img://c#grid)');

    const stacked = splitImageRowToStackInText(replaced, ['joka-img://c', 'joka-img://a']);
    expect(stacked).toContain('![](joka-img://c)\n\n![](joka-img://a)');

    const removed = removeInlineImageFromText(stacked, 'joka-img://c');
    expect(removed).not.toContain('joka-img://c');
    expect(removed).toContain('joka-img://a');
  });

  it('provides vector shapes, theme-adaptive decorations, and Chinese Lucide search tags without AI sparkle icons', () => {
    expect(VECTOR_SHAPES.length).toBeGreaterThanOrEqual(20);
    expect(VECTOR_DECORS.length).toBeGreaterThanOrEqual(18);
    expect(VECTOR_DECORS.some((d) => d.id === 'sparkle')).toBe(false);
    expect(lucideZh('arrow-right')).toContain('箭头');
    const svg = renderTokenizedSvg('0 0 24 24', '<circle fill="{{color}}" stroke="{{alt}}"/>', '#7C3AED', '#181426');
    expect(svg).toContain('#7C3AED');
    expect(svg).toContain('#181426');
  });

  it('ships 40+ art text presets and cuts out flat solid backgrounds locally', () => {
    expect(TEXT_PRESETS.length).toBeGreaterThanOrEqual(40);
    expect(textPresetById('art-3d-yellow')?.shadow).toBeDefined();
    expect(textPresetById('tag-purple')?.pill?.bg).toBe('#7c3aed');

    // Construct a 20x20 image: solid magenta background with a 8x8 navy square in center
    const w = 20;
    const h = 20;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const inSubject = x >= 6 && x <= 13 && y >= 6 && y <= 13;
        rgba[i] = inSubject ? 24 : 255;
        rgba[i + 1] = inSubject ? 20 : 255;
        rgba[i + 2] = inSubject ? 48 : 255;
        rgba[i + 3] = 255;
      }
    }
    const res = cutoutFlatBackground(rgba, w, h, 40);
    expect(res).toBeDefined();
    expect(res!.data[3]).toBe(0); // top-left corner made transparent
    expect(res!.data[(10 * w + 10) * 4 + 3]).toBe(255); // center subject preserved
    const bounds = opaqueBounds(res!.data, w, h);
    expect(bounds).toEqual({ x: 6, y: 6, w: 8, h: 8 });
  });

  it('draws Word-style floating image elements in separate behind/front layer passes and respects skipElementId', () => {
    const drawImageCalls: number[] = [];
    const mockCtx = {
      save() {},
      restore() {},
      translate() {},
      rotate() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      rect() {},
      roundRect() {},
      clip() {},
      fill() {},
      stroke() {},
      fillRect() {},
      drawImage() {
        drawImageCalls.push(1);
      },
      globalAlpha: 1,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      shadowColor: '',
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
    } as unknown as CanvasRenderingContext2D;

    const fakeImg = {
      complete: true,
      naturalWidth: 800,
      naturalHeight: 600,
    } as unknown as HTMLImageElement;

    const behindImg: CanvasElement = {
      id: 'float-behind',
      kind: 'image',
      assetId: 'joka-img://1',
      imageSrc: 'joka-img://1',
      label: '底层图',
      svgBody: '',
      viewBox: '0 0 100 100',
      x: 0.5,
      y: 0.5,
      size: 0.5,
      aspect: 4 / 3,
      rotation: 0,
      opacity: 1,
      colorMode: 'theme-accent',
      frameStyle: 'polaroid',
      layer: 'behind',
    };
    const frontImg: CanvasElement = {
      ...behindImg,
      id: 'float-front',
      label: '顶层图',
      frameStyle: 'shadow',
      layer: 'front',
    };

    const theme = POSTER_THEMES[0]!;
    const inlineImages = { 'joka-img://1': fakeImg };

    drawCanvasElements(mockCtx, [behindImg, frontImg], 1080, 1440, theme, {
      layer: 'behind',
      inlineImages,
    });
    expect(drawImageCalls).toHaveLength(1);

    drawCanvasElements(mockCtx, [behindImg, frontImg], 1080, 1440, theme, {
      layer: 'front',
      inlineImages,
    });
    expect(drawImageCalls).toHaveLength(2);

    // Skipping the active dragging floating image suppresses its base canvas draw
    drawCanvasElements(mockCtx, [behindImg, frontImg], 1080, 1440, theme, {
      layer: 'front',
      skipElementId: 'float-front',
      inlineImages,
    });
    expect(drawImageCalls).toHaveLength(2);
  });

  it('resolves floating text box geometry, pure frameless canvas theme, and custom canvas ratios safely', () => {
    const plainBox = resolveFloatingTextBoxRect(
      { x: 0.5, y: 0.5, w: 0.6, h: 0.4, bgStyle: 'none' },
      1000,
      1000,
    );
    expect(plainBox).toMatchObject({ x: 200, y: 300, w: 600, h: 400, padX: 10, padY: 8 });
    expect(plainBox.innerWidth).toBe(580);

    const cardBox = resolveFloatingTextBoxRect(
      { x: 0.5, y: 0.5, w: 0.6, h: 0.4, bgStyle: 'card' },
      1000,
      1000,
    );
    expect(cardBox.padX).toBe(28);
    expect(cardBox.innerWidth).toBe(544);

    const pure = POSTER_THEMES.find((t) => t.id === 'pure-canvas');
    expect(pure).toBeDefined();
    expect(pure?.surface).toBeUndefined();
    expect(pure?.supportsAmbientOverride).toBe(true);

    expect(CUSTOM_RATIO_PRESETS.length).toBeGreaterThanOrEqual(6);
    const custom = resolvePosterRatio('custom', { width: 1800, height: 766 });
    expect(custom).toMatchObject({ id: 'custom', width: 1800, height: 766 });
    // Clamps extreme custom pixel bounds safely
    const clamped = resolvePosterRatio('custom', { width: 120, height: 9999 });
    expect(clamped).toMatchObject({ width: 480, height: 2400 });
  });

  it('reorders canvas elements cleanly within their front/behind layer group', () => {
    const mk = (id: string, layer: 'front' | 'behind' = 'front'): CanvasElement => ({
      id,
      kind: 'drawing',
      assetId: 'medium',
      label: id,
      svgBody: '<path d="M0 0 L10 10"/>',
      viewBox: '0 0 10 10',
      x: 0.5,
      y: 0.5,
      size: 0.2,
      aspect: 0.05,
      rotation: 0,
      opacity: 1,
      colorMode: 'theme-accent',
      layer,
    });
    const list = [mk('a', 'front'), mk('b', 'behind'), mk('c', 'front'), mk('d', 'front')];
    expect(reorderCanvasElement(list, 'a', 'up').map((e) => e.id)).toEqual(['c', 'b', 'a', 'd']);
    expect(reorderCanvasElement(list, 'a', 'top').map((e) => e.id)).toEqual(['b', 'c', 'd', 'a']);
    expect(reorderCanvasElement(list, 'd', 'bottom').map((e) => e.id)).toEqual(['d', 'a', 'b', 'c']);
    expect(reorderCanvasElement(list, 'd', 'down').map((e) => e.id)).toEqual(['a', 'b', 'd', 'c']);
  });

  it('preserves exact WYSIWYG dimensions for thin vertical drawings and wraps freeform text lines cleanly', () => {
    // 24x400 vertical stroke on 1080px canvas must NOT inflate width to 43px or height to 717px
    const verticalStroke: CanvasElement = {
      id: 'v-line',
      kind: 'drawing',
      assetId: 'medium',
      label: '手绘笔迹',
      svgBody: '<path d="M12 10 L12 390"/>',
      viewBox: '0 0 24 400',
      x: 0.5,
      y: 0.5,
      size: 24 / 1080,
      aspect: 24 / 400,
      rotation: 0,
      opacity: 1,
      colorMode: 'theme-accent',
    };
    const dims = computeElementDrawSize(verticalStroke, 1080);
    expect(dims).toEqual({ width: 24, height: 400 });

    const lines = wrapFreeTextLines('第一行测试\n第二行很长需要自动换行', 100, (s) => s.length * 20);
    expect(lines).toEqual(['第一行测试', '第二行很长', '需要自动换', '行']);

    // Freeform text duplicated from a tall FloatingTextBox preserves exact boxHeight & card padding
    const duplicatedTextCard: CanvasElement = {
      id: 'dup-card',
      kind: 'text',
      assetId: 'free',
      textPresetId: 'free',
      textContent: '很好玩吧',
      label: '很好玩吧',
      svgBody: '',
      viewBox: '0 0 100 40',
      x: 0.5,
      y: 0.5,
      size: 0.65,
      boxHeight: 0.36,
      aspect: 2.5,
      rotation: 0,
      opacity: 1,
      colorMode: 'theme-ink',
      fontSize: 64,
      textBgStyle: 'glass',
    };
    const cardDims = computeElementDrawSize(duplicatedTextCard, 1080, 1, 1440);
    expect(cardDims).toEqual({ width: 702, height: 518 });
  });

  it('snaps moving elements to Keynote-style sibling edges and canvas center with alignment guides', () => {
    const sibling = { id: 'sib', cx: 0.3, cy: 0.4, w: 0.2, h: 0.2 }; // left=0.2, right=0.4, top=0.3, bottom=0.5
    // Moving box left edge (0.205) near sibling left edge (0.2) -> snaps left to 0.2 (cx = 0.3)
    const snapObj = computeSmartSnap({ cx: 0.305, cy: 0.7, w: 0.2, h: 0.1 }, [sibling]);
    expect(snapObj.x).toBe(0.3);
    expect(snapObj.guides.some((g) => g.orientation === 'v' && g.source === 'object')).toBe(true);

    // Moving box near canvas center (0.506, 0.495) -> snaps to exact (0.5, 0.5)
    const snapCenter = computeSmartSnap({ cx: 0.506, cy: 0.495, w: 0.2, h: 0.2 }, []);
    expect(snapCenter.x).toBe(0.5);
    expect(snapCenter.y).toBe(0.5);
    expect(snapCenter.guides).toHaveLength(2);
  });

  it('detects Keynote equal-spacing gaps and computes multi-select alignment, distribution, and marquee intersection', () => {
    // Two siblings on the same horizontal band: left [0.1..0.2], right [0.6..0.7] -> midpoint is 0.4
    const sibA = { id: 'a', cx: 0.15, cy: 0.5, w: 0.1, h: 0.1 };
    const sibB = { id: 'b', cx: 0.65, cy: 0.5, w: 0.1, h: 0.1 };
    const eqSnap = computeSmartSnap({ cx: 0.405, cy: 0.5, w: 0.1, h: 0.1 }, [sibA, sibB]);
    expect(eqSnap.x).toBe(0.4);
    expect(eqSnap.spacingGuides).toHaveLength(2);
    expect(eqSnap.spacingGuides[0]!.orientation).toBe('h');

    // Multi-select align & distribute
    const boxes = [
      { id: '1', cx: 0.2, cy: 0.3, w: 0.1, h: 0.1 },
      { id: '2', cx: 0.42, cy: 0.6, w: 0.1, h: 0.1 },
      { id: '3', cx: 0.8, cy: 0.5, w: 0.1, h: 0.1 },
    ];
    const alignedLeft = alignNormalizedBoxes(boxes, 'left');
    expect(alignedLeft['1']?.x).toBe(0.2);
    expect(alignedLeft['2']?.x).toBe(0.2);
    expect(alignedLeft['3']?.x).toBe(0.2);

    const alignedTop = alignNormalizedBoxes(boxes, 'top');
    expect(alignedTop['1']?.y).toBe(0.3);
    expect(alignedTop['2']?.y).toBe(0.3);

    const distH = distributeNormalizedBoxes(boxes, 'horizontal');
    // Outer items stay at 0.2 and 0.8, middle item centers exactly at 0.5
    expect(distH['1']?.x).toBe(0.2);
    expect(distH['2']?.x).toBe(0.5);
    expect(distH['3']?.x).toBe(0.8);

    // Marquee intersection
    expect(
      boxesIntersect(
        { left: 0.1, top: 0.1, right: 0.3, bottom: 0.3 },
        { left: 0.25, top: 0.25, right: 0.5, bottom: 0.5 },
      ),
    ).toBe(true);
    expect(
      boxesIntersect(
        { left: 0.1, top: 0.1, right: 0.2, bottom: 0.2 },
        { left: 0.3, top: 0.3, right: 0.5, bottom: 0.5 },
      ),
    ).toBe(false);
  });

  it('unifies prefs and canvas elements in a single undo/redo stack with discrete structural steps and coalesced rapid edits', () => {
    let stack = createStudioHistoryStack();
    const basePrefs = stack.present.prefs;
    const baseInput = stack.present.input;

    const el1: CanvasElement = {
      id: 'el-1',
      kind: 'shape',
      assetId: 'circle',
      label: '圆',
      svgBody: '<circle/>',
      viewBox: '0 0 24 24',
      x: 0.5,
      y: 0.5,
      size: 0.2,
      aspect: 1,
      rotation: 0,
      opacity: 1,
      colorMode: 'theme-accent',
    };
    const inputWith1 = { ...baseInput, elements: [el1] };
    const c1 = classifyInputChange(baseInput, inputWith1);
    expect(c1.forceDiscrete).toBe(true);
    stack = pushStudioSnapshot(stack, { prefs: basePrefs, input: inputWith1 }, c1.channel, 1000, c1.forceDiscrete);

    // Adding a second element even 50ms later MUST NOT coalesce!
    const inputWith2 = { ...baseInput, elements: [el1, { ...el1, id: 'el-2', x: 0.6 }] };
    const c2 = classifyInputChange(inputWith1, inputWith2);
    expect(c2.forceDiscrete).toBe(true);
    stack = pushStudioSnapshot(stack, { prefs: basePrefs, input: inputWith2 }, c2.channel, 1050, c2.forceDiscrete);
    expect(stack.past).toHaveLength(2);

    // Rapid text keystrokes within 450ms DO coalesce into 1 step
    const txt1 = { ...inputWith2, text: '你好' };
    const txt2 = { ...inputWith2, text: '你好世界' };
    stack = pushStudioSnapshot(stack, { prefs: basePrefs, input: txt1 }, 'input-text', 2000, false);
    stack = pushStudioSnapshot(stack, { prefs: basePrefs, input: txt2 }, 'input-text', 2150, false);
    expect(stack.past).toHaveLength(3);
    expect(stack.present.input.text).toBe('你好世界');

    // Undo restores before typing -> then 1 element -> then 0 elements; Redo steps back forward!
    stack = undoStudioSnapshot(stack);
    expect(stack.present.input.elements).toHaveLength(2);
    expect(stack.present.input.text).toBe(baseInput.text);

    stack = undoStudioSnapshot(stack);
    expect(stack.present.input.elements).toHaveLength(1);

    stack = redoStudioSnapshot(stack);
    expect(stack.present.input.elements).toHaveLength(2);
  });

  it('detects Markdown syntax in freeform text, estimates multi-block height, and parses CSS font slices for offline disk caching', () => {
    expect(hasMarkdownSyntax('纯文本内容')).toBe(false);
    expect(hasMarkdownSyntax('- 第一条\n- 第二条')).toBe(true);
    expect(hasMarkdownSyntax('1. 第一步\n2. 第二步')).toBe(true);
    expect(hasMarkdownSyntax('# 标题\n正文 ==高亮== 与 **加粗**')).toBe(true);
    expect(hasMarkdownSyntax('> 引用一段话')).toBe(true);

    const hPlain = estimateMarkdownFreeTextHeight('一行文字', 40, 1.4, 400, 16);
    const hList = estimateMarkdownFreeTextHeight('- 第一项\n- 第二项\n- 第三项', 40, 1.4, 400, 16);
    expect(hList).toBeGreaterThan(hPlain * 2);

    // 4 core open-source fonts must be flagged bundledOffline with local WOFF2 as primary source
    const bundled = POSTER_FONTS.filter((f) => f.bundledOffline);
    expect(bundled.map((f) => f.id)).toEqual([
      'lxgw-wenkai',
      'noto-serif-sc',
      'noto-sans-sc',
      'smiley-sans',
    ]);
    for (const f of bundled) {
      const first = f.sources?.[0];
      expect(first && 'fontUrl' in first && first.fontUrl.startsWith('./fonts/')).toBe(true);
    }

    // CSS @font-face parser & unicode-range matcher
    const sampleCss = `
      @font-face {
        font-family: "KingHwaOldSong";
        font-weight: 400;
        src: url("./slice-1.woff2") format("woff2");
        unicode-range: U+4E00-4FFF, U+3002;
      }
      @font-face {
        font-family: "KingHwaOldSong";
        font-weight: 400;
        src: url("./slice-2.woff2") format("woff2");
        unicode-range: U+0041-005A;
      }
    `;
    const rules = parseCssFontFaces(sampleCss, 'https://fonts.example.com/309/main/result.css');
    expect(rules).toHaveLength(2);
    expect(rules[0]!.url).toBe('https://fonts.example.com/309/main/slice-1.woff2');
    expect(parseUnicodeRanges('U+0041-005A')).toEqual([[0x41, 0x5a]]);
    expect(unicodeRangeMatchesText(rules[0]!.ranges, '一。')).toBe(true);
    expect(unicodeRangeMatchesText(rules[0]!.ranges, 'ABC')).toBe(false);
    expect(unicodeRangeMatchesText(rules[1]!.ranges, 'ABC')).toBe(true);
  });
});
