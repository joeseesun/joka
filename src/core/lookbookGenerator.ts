/**
 * [INPUT]: depends on core types and themes presets (POSTER_THEMES, AMBIENT_GRADIENTS, SOLID_BACKGROUNDS, GRADIENT_BACKGROUNDS, DEFAULT_BACKGROUND)
 * [OUTPUT]: exports LookbookCategory, LookbookRecipe, CURATED_LOOKBOOK_SHOWCASE, recipeSignature, and generateLookbookBatch
 * [POS]: intelligent combinatorial lookbook engine inside core/, curating and composing harmonious theme × backdrop × font × craft batches for LookbookModal
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  CardRadiusPreset,
  CardSurfaceStyle,
  FramePresentation,
  HighlightStyle,
  LightOverlayKind,
  PaperTextureKind,
  PosterBackground,
  PosterTheme,
  PosterThemeId,
} from './types';
import {
  AMBIENT_GRADIENTS,
  DEFAULT_BACKGROUND,
  GRADIENT_BACKGROUNDS,
  POSTER_THEMES,
  SCENE_BACKGROUNDS,
  SOLID_BACKGROUNDS,
} from './themes';

export type LookbookCategory = 'light' | 'dark' | 'editorial' | 'minimal';

export interface LookbookRecipe {
  id: string;
  title: string;
  tag: string;
  category: LookbookCategory;
  themeId: PosterThemeId;
  fontId: string;
  background: PosterBackground;
  lightOverlay: LightOverlayKind;
  highlightStyle: HighlightStyle;
  dropCap?: boolean;
  cardSurface?: CardSurfaceStyle;
  paperTexture?: PaperTextureKind;
  cardRadius?: CardRadiusPreset;
  framePresentation?: FramePresentation;
  paperStack?: boolean;
  bookmarkRibbon?: boolean;
  watermarkGlyph?: boolean;
}

interface BackdropOption {
  key: string;
  label: string;
  bg: PosterBackground;
}

const FONT_SHORT_NAMES: Record<string, string> = {
  'lxgw-wenkai': '文楷',
  'lxgw-bright': 'Bright',
  'lxgw-zhenkai': '臻楷',
  'lxgw-zhisong': '新致宋',
  'noto-serif-sc': '思源宋',
  'noto-sans-sc': '思源黑',
  'moon-stars-kai': '月星楷',
  'kinghwa-oldsong': '京华宋',
  'zhuque-fangsong': '朱雀仿宋',
  'huiwen-mincho': '汇文明朝',
  'tsanger-yuyang': '渔阳体',
  'smiley-sans': '得意黑',
};

const OVERLAY_LABELS: Record<LightOverlayKind, string> = {
  none: '',
  blinds: '百叶窗',
  dappled: '树影',
  leak: '胶片漏光',
  'paper-fold': '纸张折痕',
  prism: '棱镜虹光',
  'film-date': '35mm 日期',
};

const LIGHT_BACKDROPS: BackdropOption[] = [
  { key: 'theme', label: '原版底色', bg: { ...DEFAULT_BACKGROUND, mode: 'theme' } },
  ...SCENE_BACKGROUNDS.filter((s) => !s.dark).map((s) => ({
    key: `scene:${s.id}`,
    label: s.name,
    bg: { ...DEFAULT_BACKGROUND, mode: 'scene' as const, presetId: s.id },
  })),
  ...AMBIENT_GRADIENTS.filter((a) => !a.dark).map((a) => ({
    key: `mesh:${a.id}`,
    label: a.name,
    bg: { ...DEFAULT_BACKGROUND, mode: 'mesh' as const, presetId: a.id },
  })),
  ...SOLID_BACKGROUNDS.slice(0, 6).map((s) => ({
    key: `solid:${s.id}`,
    label: s.name,
    bg: { ...DEFAULT_BACKGROUND, mode: 'solid' as const, presetId: s.id, solidColor: s.color },
  })),
  ...GRADIENT_BACKGROUNDS.slice(0, 6).map((g) => ({
    key: `grad:${g.id}`,
    label: g.name,
    bg: {
      ...DEFAULT_BACKGROUND,
      mode: 'gradient' as const,
      presetId: g.id,
      gradientFrom: g.from,
      gradientVia: g.via,
      gradientTo: g.to,
      gradientAngle: g.angle,
    },
  })),
];

const DARK_BACKDROPS: BackdropOption[] = [
  { key: 'theme', label: '原版暗调', bg: { ...DEFAULT_BACKGROUND, mode: 'theme' } },
  ...SCENE_BACKGROUNDS.filter((s) => Boolean(s.dark)).map((s) => ({
    key: `scene:${s.id}`,
    label: s.name,
    bg: { ...DEFAULT_BACKGROUND, mode: 'scene' as const, presetId: s.id },
  })),
  ...AMBIENT_GRADIENTS.filter((a) => Boolean(a.dark)).map((a) => ({
    key: `mesh:${a.id}`,
    label: a.name,
    bg: { ...DEFAULT_BACKGROUND, mode: 'mesh' as const, presetId: a.id },
  })),
  ...SOLID_BACKGROUNDS.slice(8).map((s) => ({
    key: `solid:${s.id}`,
    label: s.name,
    bg: { ...DEFAULT_BACKGROUND, mode: 'solid' as const, presetId: s.id, solidColor: s.color },
  })),
  ...GRADIENT_BACKGROUNDS.slice(6).map((g) => ({
    key: `grad:${g.id}`,
    label: g.name,
    bg: {
      ...DEFAULT_BACKGROUND,
      mode: 'gradient' as const,
      presetId: g.id,
      gradientFrom: g.from,
      gradientVia: g.via,
      gradientTo: g.to,
      gradientAngle: g.angle,
    },
  })),
];

const FONT_POOLS: Record<'editorial' | 'minimal' | 'bold' | 'light', string[]> = {
  editorial: [
    'lxgw-wenkai',
    'noto-serif-sc',
    'kinghwa-oldsong',
    'zhuque-fangsong',
    'huiwen-mincho',
    'lxgw-zhisong',
    'lxgw-zhenkai',
    'moon-stars-kai',
  ],
  minimal: ['noto-sans-sc', 'tsanger-yuyang', 'lxgw-bright', 'lxgw-wenkai', 'noto-serif-sc'],
  bold: ['smiley-sans', 'noto-sans-sc', 'lxgw-zhenkai', 'tsanger-yuyang'],
  light: ['lxgw-wenkai', 'lxgw-bright', 'lxgw-zhenkai', 'zhuque-fangsong', 'noto-sans-sc', 'moon-stars-kai'],
};

/** Flagship hand-curated lookbook showcase (first impression on open). */
export const CURATED_LOOKBOOK_SHOWCASE: LookbookRecipe[] = [
  {
    id: 'curated-magazine-editorial',
    title: '红黑大刊 · 窗畔柔光',
    tag: '大刊封面 · 思源宋',
    category: 'editorial',
    themeId: 'magazine-cover',
    fontId: 'noto-serif-sc',
    background: { ...DEFAULT_BACKGROUND, mode: 'scene', presetId: 'botanical-shadow' },
    lightOverlay: 'none',
    highlightStyle: 'half-band',
    dropCap: true,
  },
  {
    id: 'curated-keynote-spotlight',
    title: 'Keynote · 星际地平',
    tag: '苹果发布会 · 棱镜',
    category: 'dark',
    themeId: 'spotlight-card',
    fontId: 'noto-sans-sc',
    background: { ...DEFAULT_BACKGROUND, mode: 'scene', presetId: 'cyber-horizon' },
    lightOverlay: 'prism',
    highlightStyle: 'half-band',
  },
  {
    id: 'curated-silk-gallery',
    title: '丝绸流体书摘',
    tag: '美术馆 · 丝绸流体',
    category: 'light',
    themeId: 'gallery',
    fontId: 'lxgw-wenkai',
    background: { ...DEFAULT_BACKGROUND, mode: 'scene', presetId: 'silk-wave' },
    lightOverlay: 'none',
    highlightStyle: 'half-band',
    dropCap: true,
  },
  {
    id: 'curated-bauhaus-cobalt',
    title: '包豪斯 · 建筑蓝图',
    tag: '包豪斯海报 · 蓝图',
    category: 'minimal',
    themeId: 'swiss-poster',
    fontId: 'noto-sans-sc',
    background: { ...DEFAULT_BACKGROUND, mode: 'scene', presetId: 'swiss-grid' },
    lightOverlay: 'none',
    highlightStyle: 'pill',
  },
  {
    id: 'curated-acid-neon-zine',
    title: '酸性潮刊 · 孔版双色',
    tag: '酸性刊物 · 得意黑',
    category: 'dark',
    themeId: 'acid-zine',
    fontId: 'smiley-sans',
    background: { ...DEFAULT_BACKGROUND, mode: 'scene', presetId: 'risograph-duo' },
    lightOverlay: 'none',
    highlightStyle: 'pill',
    paperStack: true,
  },
  {
    id: 'curated-receipt-memo',
    title: '深夜灵感热敏小票',
    tag: '灵感小票 · 日蚀光环',
    category: 'editorial',
    themeId: 'receipt-memo',
    fontId: 'lxgw-wenkai',
    background: { ...DEFAULT_BACKGROUND, mode: 'scene', presetId: 'sun-halo' },
    lightOverlay: 'film-date',
    highlightStyle: 'underline',
  },
  {
    id: 'curated-museum-gold',
    title: '黑金典藏 · 丝绒金线',
    tag: '黑金典藏 · 汇文明朝',
    category: 'dark',
    themeId: 'museum-gold',
    fontId: 'huiwen-mincho',
    background: { ...DEFAULT_BACKGROUND, mode: 'theme' },
    lightOverlay: 'none',
    highlightStyle: 'underline',
  },
  {
    id: 'curated-calendar-prism',
    title: '单向历 · 美术馆水磨',
    tag: '单向历 · 叠纸',
    category: 'editorial',
    themeId: 'calendar',
    fontId: 'lxgw-wenkai',
    background: { ...DEFAULT_BACKGROUND, mode: 'scene', presetId: 'ceramic-terrazzo' },
    lightOverlay: 'none',
    highlightStyle: 'underline',
    paperStack: true,
  },
  {
    id: 'curated-dappled-washi',
    title: '和纸墨韵 · 远山墨韵',
    tag: '和纸墨韵 · 宋式青绿',
    category: 'light',
    themeId: 'washi',
    fontId: 'zhuque-fangsong',
    background: { ...DEFAULT_BACKGROUND, mode: 'scene', presetId: 'ink-mountain' },
    lightOverlay: 'dappled',
    highlightStyle: 'underline',
  },
  {
    id: 'curated-placard-ribbon',
    title: '展签 · 等高地形',
    tag: '美术馆展签 · 思源宋',
    category: 'minimal',
    themeId: 'placard',
    fontId: 'noto-serif-sc',
    background: { ...DEFAULT_BACKGROUND, mode: 'scene', presetId: 'topography' },
    lightOverlay: 'none',
    highlightStyle: 'half-band',
    paperStack: true,
    bookmarkRibbon: true,
  },
  {
    id: 'curated-chat-grid',
    title: '思想气泡 · 玻璃折光',
    tag: '思想气泡 · 渔阳体',
    category: 'minimal',
    themeId: 'chat',
    fontId: 'tsanger-yuyang',
    background: { ...DEFAULT_BACKGROUND, mode: 'scene', presetId: 'prism-glass' },
    lightOverlay: 'none',
    highlightStyle: 'pill',
    cardRadius: 'rounded',
  },
  {
    id: 'curated-sunset-silk',
    title: '落日绸缎 · 焦糖余晖',
    tag: '落日丝绒 · Bright',
    category: 'light',
    themeId: 'sunset-silk',
    fontId: 'lxgw-bright',
    background: { ...DEFAULT_BACKGROUND, mode: 'mesh', presetId: 'sunset-caramel' },
    lightOverlay: 'leak',
    highlightStyle: 'half-band',
  },
];

function mulberry32(seed: number): () => number {
  let a = (seed | 0) + 0x6d2b79f5;
  return () => {
    a = Math.imul(a ^ (a >>> 15), a | 1);
    a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
    return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(arr: readonly T[], rand: () => number): T {
  return arr[Math.floor(rand() * arr.length)]!;
}

function shuffle<T>(arr: readonly T[], rand: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function classifyThemeLookbookCategory(theme: PosterTheme): LookbookCategory {
  if (theme.dark) return 'dark';
  if (
    theme.category === 'literary' ||
    theme.id === 'calendar' ||
    theme.id === 'ticket' ||
    theme.id === 'magazine-cover' ||
    theme.id === 'receipt-memo' ||
    theme.id === 'vermilion'
  ) {
    return 'editorial';
  }
  if (theme.category === 'minimal' || theme.id === 'swiss-poster') {
    return 'minimal';
  }
  return 'light';
}

export function recipeSignature(r: Pick<LookbookRecipe, 'themeId' | 'fontId' | 'background' | 'lightOverlay'>): string {
  const bgKey = r.background.mode === 'theme' ? 'theme' : `${r.background.mode}:${r.background.presetId ?? r.background.solidColor}`;
  return `${r.themeId}|${bgKey}|${r.fontId}|${r.lightOverlay}`;
}

function pickBackdropForTheme(theme: PosterTheme, rand: () => number): BackdropOption {
  if (theme.id === 'acid-zine') {
    const acidPool = [
      LIGHT_BACKDROPS[0]!,
      ...LIGHT_BACKDROPS.filter((b) => b.key === 'mesh:glacier-mist' || b.key === 'grad:minimal-silver' || b.key === 'mesh:sage-stone'),
      ...DARK_BACKDROPS.slice(0, 4),
    ];
    return pick(acidPool, rand);
  }
  if (theme.id === 'receipt-memo') {
    const receiptPool = [
      DARK_BACKDROPS[0]!,
      ...DARK_BACKDROPS.filter((b) => b.key.startsWith('solid:')),
      ...LIGHT_BACKDROPS.filter((b) => b.key === 'solid:warm-oat' || b.key === 'mesh:warm-parchment'),
    ];
    return pick(receiptPool, rand);
  }
  if (!theme.supportsAmbientOverride && theme.surface == null) {
    // Full-bleed solid/specialty themes keep theme background more often to preserve signature colors
    if (rand() < 0.45) {
      return { key: 'theme', label: '原版质感', bg: { ...DEFAULT_BACKGROUND, mode: 'theme' } };
    }
    return theme.dark ? pick(DARK_BACKDROPS, rand) : pick(LIGHT_BACKDROPS, rand);
  }
  return theme.dark ? pick(DARK_BACKDROPS, rand) : pick(LIGHT_BACKDROPS, rand);
}

function composeRecipe(
  theme: PosterTheme,
  category: LookbookCategory,
  rand: () => number,
  seed: number,
  slot: number,
): LookbookRecipe {
  const backdrop = pickBackdropForTheme(theme, rand);

  const fontPool =
    theme.id === 'monolith' || theme.id === 'acid-zine'
      ? FONT_POOLS.bold
      : category === 'editorial'
        ? FONT_POOLS.editorial
        : category === 'minimal'
          ? FONT_POOLS.minimal
          : category === 'dark'
            ? [...FONT_POOLS.minimal, ...FONT_POOLS.bold]
            : FONT_POOLS.light;
  const fontId = pick(fontPool, rand);

  const overlayPool: LightOverlayKind[] = theme.dark
    ? ['none', 'none', 'none', 'leak', 'prism', 'film-date']
    : category === 'editorial'
      ? ['none', 'none', 'none', 'dappled', 'paper-fold', 'film-date', 'blinds']
      : ['none', 'none', 'none', 'dappled', 'prism'];
  const lightOverlay = theme.isVertical
    ? pick(['none', 'paper-fold'] as LightOverlayKind[], rand)
    : pick(overlayPool, rand);

  const hlPool: HighlightStyle[] = theme.dark
    ? ['pill', 'half-band', 'underline', 'marker']
    : ['half-band', 'underline', 'pill', 'marker', 'circle'];
  const highlightStyle = pick(hlPool, rand);

  const paperTexture: PaperTextureKind =
    category === 'editorial'
      ? pick(['auto', 'cotton', 'linen'] as PaperTextureKind[], rand)
      : category === 'minimal'
        ? pick(['auto', 'grid', 'none'] as PaperTextureKind[], rand)
        : 'auto';

  const canTilt = Boolean(
    theme.surface &&
      !theme.isVertical &&
      theme.layout !== 'polaroid' &&
      theme.layout !== 'receipt-memo' &&
      theme.layout !== 'acid-zine',
  );
  const framePresentation: FramePresentation = canTilt && rand() < 0.18 ? 'tilt' : 'flat';
  const paperStack = Boolean(theme.surface && !theme.isVertical && rand() < 0.25);
  const dropCap = Boolean(!theme.isVertical && category === 'editorial' && rand() < 0.45);
  const bookmarkRibbon = Boolean(theme.surface && category === 'editorial' && rand() < 0.22);

  const overlayName = OVERLAY_LABELS[lightOverlay];
  const fontShort = FONT_SHORT_NAMES[fontId] ?? '文楷';
  const titleSuffix = overlayName || backdrop.label;
  const tagDetails = [fontShort, overlayName || theme.styleTag].filter(Boolean);

  return {
    id: `lb-${seed}-${slot}-${theme.id}`,
    title: `${theme.name} · ${titleSuffix}`,
    tag: tagDetails.join(' × '),
    category,
    themeId: theme.id,
    fontId,
    background: backdrop.bg,
    lightOverlay,
    highlightStyle,
    dropCap: dropCap || undefined,
    paperTexture,
    framePresentation,
    paperStack: paperStack || undefined,
    bookmarkRibbon: bookmarkRibbon || undefined,
  };
}

/**
 * Generates a curated or dynamically composed 8-card lookbook batch.
 * - `seed === 0`: returns curated showcase picks for the selected category (filled to `batchSize`).
 * - `seed > 0`: composes a fresh batch with diverse themes, harmonious backdrops/fonts, avoiding `previousSignatures`.
 */
export function generateLookbookBatch({
  filter,
  batchSize = 8,
  seed,
  previousSignatures,
}: {
  filter: 'all' | LookbookCategory;
  batchSize?: number;
  seed: number;
  previousSignatures?: Set<string>;
}): LookbookRecipe[] {
  const results: LookbookRecipe[] = [];
  const usedSigs = new Set<string>(previousSignatures ?? []);
  const usedThemes = new Set<PosterThemeId>();

  if (seed === 0) {
    const curated =
      filter === 'all'
        ? CURATED_LOOKBOOK_SHOWCASE
        : CURATED_LOOKBOOK_SHOWCASE.filter((r) => r.category === filter);
    for (const item of curated) {
      if (results.length >= batchSize) break;
      results.push(item);
      usedSigs.add(recipeSignature(item));
      usedThemes.add(item.themeId);
    }
    if (results.length >= batchSize) return results;
  }

  const rand = mulberry32(seed + 101 + filter.length * 97);
  const candidates = POSTER_THEMES.filter((t) => {
    const cat = classifyThemeLookbookCategory(t);
    return filter === 'all' || cat === filter;
  });

  const shuffled = shuffle(candidates, rand);
  // First pass: pick distinct unused themes
  for (const theme of shuffled) {
    if (results.length >= batchSize) break;
    if (usedThemes.has(theme.id)) continue;
    const cat = classifyThemeLookbookCategory(theme);
    let candidate = composeRecipe(theme, cat, rand, seed, results.length);
    let tries = 0;
    while (usedSigs.has(recipeSignature(candidate)) && tries < 6) {
      candidate = composeRecipe(theme, cat, rand, seed, results.length + tries * 17);
      tries += 1;
    }
    usedThemes.add(theme.id);
    usedSigs.add(recipeSignature(candidate));
    results.push(candidate);
  }

  // Second pass (e.g. a narrow filter with < 8 themes): compose extra distinct variations
  let guard = 0;
  while (results.length < batchSize && candidates.length > 0 && guard < 40) {
    guard += 1;
    const theme = candidates[(guard - 1) % candidates.length]!;
    const cat = classifyThemeLookbookCategory(theme);
    const candidate = composeRecipe(theme, cat, rand, seed, results.length + guard * 31);
    const sig = recipeSignature(candidate);
    if (!usedSigs.has(sig) || guard > 25) {
      usedSigs.add(sig);
      results.push(candidate);
    }
  }

  return results.slice(0, batchSize);
}
