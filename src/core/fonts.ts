/**
 * [INPUT]: depends on LatinFontId, PosterFont, PosterFontSource 和 FontCategory 来自 ./types
 * [OUTPUT]: exports FONT_CATEGORIES, POSTER_FONTS, LATIN_FONT_PRESETS, FALLBACK_SERIF_STACK, FALLBACK_SANS_STACK, FALLBACK_LATIN_STACK, FALLBACK_MONO_STACK, getFontStack, loadLatinFont, loadPosterFont, registerCustomFontFace
 * [POS]: 中文字体与西文配对字体（Visual DNA）目录和按字形加载器。网络源切换后返回实际字体族。
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { FontCategory, LatinFontId, PosterFont, PosterFontSource } from './types';
import {
  canUseDesktopFontCache,
  loadCachedCssFontSlices,
  loadCachedFontFile,
} from './fontCache';

export interface LatinFontPreset {
  id: LatinFontId;
  name: string;
  tag: string;
  family: string;
  cssUrl?: string;
}

export const LATIN_FONT_PRESETS: LatinFontPreset[] = [
  { id: 'auto', name: '跟随中文字体', tag: '默认', family: '' },
  {
    id: 'newsreader',
    name: 'Newsreader',
    tag: '大刊衬线',
    family: 'Newsreader',
    cssUrl: 'https://cdn.jsdelivr.net/npm/@fontsource/newsreader@5.2.5/400.css',
  },
  {
    id: 'playfair',
    name: 'Playfair Display',
    tag: '时尚杂志',
    family: 'Playfair Display',
    cssUrl: 'https://cdn.jsdelivr.net/npm/@fontsource/playfair-display@5.2.5/600.css',
  },
  {
    id: 'inter',
    name: 'Inter',
    tag: '现代几何',
    family: 'Inter',
    cssUrl: 'https://cdn.jsdelivr.net/npm/@fontsource/inter@5.2.5/500.css',
  },
  {
    id: 'jetbrains-mono',
    name: 'JetBrains Mono',
    tag: '技术数字',
    family: 'JetBrains Mono',
    cssUrl: 'https://cdn.jsdelivr.net/npm/@fontsource/jetbrains-mono@5.2.5/500.css',
  },
  {
    id: 'barlow',
    name: 'Barlow',
    tag: '工业海报',
    family: 'Barlow',
    cssUrl: 'https://cdn.jsdelivr.net/npm/@fontsource/barlow@5.2.5/600.css',
  },
];

export const FALLBACK_SERIF_STACK =
  '"Noto Serif SC", "Source Han Serif SC", "PingFang SC", Georgia, serif';
export const FALLBACK_SANS_STACK =
  '-apple-system, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
export const FALLBACK_LATIN_STACK =
  'Georgia, "Times New Roman", "Noto Serif", serif';
export const FALLBACK_MONO_STACK =
  '"JetBrains Mono", "SF Mono", Menlo, Consolas, monospace';

export const FONT_CATEGORIES: { id: FontCategory; label: string }[] = [
  { id: 'lxgw', label: '霞鹜系列' },
  { id: 'sourcehan', label: '思源系列' },
  { id: 'editorial', label: '刊物古籍' },
  { id: 'modern', label: '现代潮流' },
  { id: 'custom', label: '本地导入' },
];

const NPM_FONT_CDNS = ['https://cdn.jsdelivr.net/npm/', 'https://unpkg.com/'];
const PREFERRED_SUBSET_TIMEOUT_MS = 5500;

function npmCssSources(...paths: string[]): PosterFontSource[] {
  return NPM_FONT_CDNS.map((base) => ({ cssUrls: paths.map((path) => base + path) }));
}

function npmFileSources(path: string): PosterFontSource[] {
  return NPM_FONT_CDNS.map((base) => ({ fontUrl: base + path }));
}

function zeoSource(id: number, options?: { family?: string; timeoutMs?: number }): PosterFontSource {
  return { cssUrls: [`https://fontsapi.zeoseven.com/${id}/main/result.css`], ...options };
}

export const POSTER_FONTS: PosterFont[] = [
  {
    id: 'lxgw-wenkai',
    name: '霞鹜文楷',
    enName: 'LXGW WenKai',
    family: 'LXGW WenKai',
    category: 'lxgw',
    weight: 400,
    bundledOffline: true,
    sources: [
      { fontUrl: './fonts/lxgw-wenkai-subset.woff2' },
      ...npmCssSources('@chinese-fonts/lxgwwenkai@3.0.0/dist/LXGWWenKai-Regular/result.css'),
      zeoSource(292),
    ],
    tag: '默认首选',
    description: '温润雅致的开源楷体，极具人文阅读与书摘呼吸感',
  },
  {
    id: 'lxgw-bright',
    name: '霞鹜文楷 Bright',
    enName: 'LXGW Bright',
    family: 'LXGW Bright',
    category: 'lxgw',
    weight: 400,
    sources: [
      ...npmCssSources('@chinese-fonts/lxgwwenkaibright@2.0.0/dist/LXGWBright-Regular/result.css'),
      zeoSource(993),
    ],
    tag: '中英混排',
    description: '文楷与 Ysabeau 西文混排合体，双语金句首选',
  },
  {
    id: 'lxgw-zhenkai',
    name: '霞鹜臻楷',
    enName: 'LXGW ZhenKai',
    family: 'LXGW ZhenKai',
    category: 'lxgw',
    weight: 400,
    sources: [
      zeoSource(2, { family: 'LXGW ZhenKai GB', timeoutMs: PREFERRED_SUBSET_TIMEOUT_MS }),
      ...npmFileSources('@fontpkg/lxgw-zhen-kai@0.60.0/LXGWZhenKai.ttf'),
    ],
    tag: '端正楷书',
    description: '笔画较文楷更挺拔端庄，适合格言、文化与深度笔记',
  },
  {
    id: 'lxgw-zhisong',
    name: '霞鹜新致宋',
    enName: 'LXGW Neo ZhiSong',
    family: 'LXGW Neo ZhiSong',
    category: 'lxgw',
    weight: 400,
    sources: npmCssSources('@chinese-fonts/lxgw-neo-zhi-song@2.0.0/dist/LXGWNeoZhiSong/result.css'),
    tag: '清雅宋体',
    description: '融合新宋骨力与手写温度，长段落阅读极为舒适',
  },
  {
    id: 'noto-serif-sc',
    name: '思源宋体',
    enName: 'Noto Serif SC',
    family: 'Noto Serif SC',
    category: 'sourcehan',
    weight: 500,
    boldWeight: 700,
    bundledOffline: true,
    sources: [
      { fontUrl: './fonts/noto-serif-sc-subset.woff2' },
      ...npmCssSources('@fontsource/noto-serif-sc@5.3.1/500.css', '@fontsource/noto-serif-sc@5.3.1/700.css'),
      { cssUrls: ['https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@500;700&display=swap'] },
    ],
    tag: '出版衬线',
    description: 'Adobe 与 Google 联合打造的旗舰衬线体，庄重耐读',
  },
  {
    id: 'noto-sans-sc',
    name: '思源黑体',
    enName: 'Noto Sans SC',
    family: 'Noto Sans SC',
    category: 'sourcehan',
    weight: 500,
    boldWeight: 700,
    sans: true,
    bundledOffline: true,
    sources: [
      { fontUrl: './fonts/noto-sans-sc-subset.woff2' },
      ...npmCssSources('@fontsource/noto-sans-sc@5.3.1/500.css', '@fontsource/noto-sans-sc@5.3.1/700.css'),
      { cssUrls: ['https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@500;700&display=swap'] },
    ],
    tag: '现代无衬线',
    description: '清晰利落的现代黑体，观点输出与干货卡片稳健之选',
  },
  {
    id: 'moon-stars-kai',
    name: '月星楷',
    enName: 'Moon Stars Kai',
    family: 'Moon Stars Kai',
    category: 'editorial',
    weight: 400,
    sources: npmCssSources('@chinese-fonts/moon-stars-kai@2.0.0/dist/MoonStarsKai-Regular/result.css'),
    tag: '清秀楷体',
    description: '兼顾手书韵味与几何清朗，适合金楷风散文与诗句',
  },
  {
    id: 'kinghwa-oldsong',
    name: '京华老宋体',
    enName: 'KingHwa OldSong',
    family: 'KingHwa_OldSong',
    category: 'editorial',
    weight: 400,
    sources: [
      ...npmCssSources('@chinese-fonts/jhlst@3.0.0/dist/%E4%BA%AC%E8%8F%AF%E8%80%81%E5%AE%8B%E4%BD%93v2_002/result.css'),
      zeoSource(309, { family: 'KingHwaOldSong' }),
    ],
    tag: '民国铅字',
    description: '复刻旧书刊铅印质感，极富人文杂志与随笔情调',
  },
  {
    id: 'zhuque-fangsong',
    name: '朱雀仿宋',
    enName: 'Zhuque Fangsong',
    family: 'Zhuque Fangsong (technical preview)',
    category: 'editorial',
    weight: 400,
    sources: [
      ...npmCssSources('@chinese-fonts/zqfs@3.0.0/dist/ZhuqueFangsong-Regular/result.css'),
      zeoSource(7),
    ],
    tag: '典雅仿宋',
    description: '克制隽永的新造开源仿宋，杂志专栏与书评气质绝佳',
  },
  {
    id: 'huiwen-mincho',
    name: '汇文明朝体',
    enName: 'Huiwen Mincho',
    family: 'Huiwen-mincho',
    category: 'editorial',
    weight: 400,
    sources: [
      ...npmCssSources('@chinese-fonts/hwmct@3.0.0/dist/%E6%B1%87%E6%96%87%E6%98%8E%E6%9C%9D%E4%BD%93/result.css'),
      zeoSource(256),
    ],
    tag: '古籍刻本',
    description: '雕版印书般的书卷质感，长短摘句皆有沉静气场',
  },
  {
    id: 'tsanger-yuyang',
    name: '仓耳渔阳体',
    enName: 'Tsanger YuYang',
    family: 'TsangerYuYangT',
    category: 'modern',
    weight: 400,
    sans: true,
    sources: [
      zeoSource(476, { family: 'TsangerYuYangT W03', timeoutMs: PREFERRED_SUBSET_TIMEOUT_MS }),
      ...npmFileSources('@fontpkg/tsanger-yu-yang-t@1.0.0/%E4%BB%93%E8%80%B3%E6%B8%94%E9%98%B3%E4%BD%93-W03.ttf'),
    ],
    tag: '人文黑体',
    description: '仓耳免费商用系列，笔画柔和带书卷气，屏显温柔',
  },
  {
    id: 'smiley-sans',
    name: '得意黑',
    enName: 'Smiley Sans',
    family: 'Smiley Sans Oblique',
    category: 'modern',
    weight: 400,
    sans: true,
    bundledOffline: true,
    sources: [
      { fontUrl: './fonts/smiley-sans.woff2' },
      ...npmCssSources('@chinese-fonts/dyh@3.0.0/dist/SmileySans-Oblique/result.css'),
      zeoSource(92),
    ],
    tag: '潮流斜黑',
    description: '微斜锐利的展示黑体，科技评论与社交媒体金句利器',
  },
];

export function getFontStack(font: PosterFont, latinFontId: LatinFontId = 'auto'): string {
  const fallback = font.sans ? FALLBACK_SANS_STACK : FALLBACK_SERIF_STACK;
  const latin =
    latinFontId !== 'auto'
      ? LATIN_FONT_PRESETS.find((p) => p.id === latinFontId)
      : undefined;
  if (latin?.family) {
    return `"${latin.family}", "${font.family}", ${fallback}`;
  }
  return `"${font.family}", ${fallback}`;
}

const loadedLatinCss = new Set<string>();

export async function loadLatinFont(latinFontId: LatinFontId): Promise<void> {
  if (latinFontId === 'auto' || typeof document === 'undefined') return;
  const preset = LATIN_FONT_PRESETS.find((p) => p.id === latinFontId);
  if (!preset?.cssUrl || !preset.family) return;
  if (!loadedLatinCss.has(preset.cssUrl)) {
    loadedLatinCss.add(preset.cssUrl);
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = preset.cssUrl;
    document.head.appendChild(link);
  }
  try {
    await Promise.race([
      document.fonts.load(`500 32px "${preset.family}"`, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'),
      new Promise<void>((r) => window.setTimeout(r, 2500)),
    ]);
  } catch {
    // Graceful fallback to CJK font's built-in Latin glyphs
  }
}

const customFontLoads = new Map<string, Promise<boolean>>();

export async function registerCustomFontFace(
  family: string,
  buffer: ArrayBuffer,
  weight = 400,
): Promise<boolean> {
  if (typeof FontFace === 'undefined') return false;
  const cacheKey = `custom:${family}:${weight}`;
  const cached = customFontLoads.get(cacheKey);
  if (cached) return cached;

  const task = (async () => {
    try {
      const face = new FontFace(family, buffer.slice(0), {
        weight: String(weight),
        style: 'normal',
      });
      await face.load();
      document.fonts.add(face);
      return true;
    } catch {
      customFontLoads.delete(cacheKey);
      return false;
    }
  })();

  customFontLoads.set(cacheKey, task);
  return task;
}

const FONT_SOURCE_TIMEOUT_MS = 2500;
const FONT_FILE_TIMEOUT_MS = 4000;
const FONT_RETRY_DELAY_MS = 10000;
const FONT_PROBE_TEXT = '墨卡海报ABC';

interface ActiveFontSource {
  source: PosterFontSource;
  family: string;
  cachedCss?: boolean;
  dispose: () => void;
}

interface FontLoadState {
  active?: ActiveFontSource;
  pending?: { sample: string; result: Promise<string | null> };
  retryAt?: number;
}

const remoteFontLoads = new Map<string, FontLoadState>();

async function withinDeadline<T>(promise: Promise<T>, delay: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), delay);
  });
  try {
    return await Promise.race([promise, deadline]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function loadCssFaces(font: PosterFont, family: string, sample: string): Promise<boolean> {
  const weights = new Set([font.weight, font.boldWeight ?? font.weight]);
  const results = await Promise.all([...weights].map(async (weight) => {
    const query = `${weight} 48px "${family}"`;
    const faces = await document.fonts.load(query, sample);
    // 只有表情或生僻字时，确认字体族已注册，并允许浏览器按字回退。
    return faces.length > 0 || (await document.fonts.load(query, FONT_PROBE_TEXT)).length > 0;
  }));
  return results.every(Boolean);
}

async function trySource(
  font: PosterFont,
  source: PosterFontSource,
  sample: string,
): Promise<ActiveFontSource | null> {
  const family = source.family ?? font.family;
  const weights = new Set([font.weight, font.boldWeight ?? font.weight]);

  if ('fontUrl' in source) {
    const isRemote = /^https?:\/\//i.test(source.fontUrl);
    if (isRemote && canUseDesktopFontCache()) {
      const cachedFace = await withinDeadline(
        loadCachedFontFile(family, source.fontUrl, '100 900'),
        FONT_FILE_TIMEOUT_MS * 3,
      );
      if (cachedFace) {
        return {
          source,
          family,
          dispose: () => {
            document.fonts.delete(cachedFace);
          },
        };
      }
    }
    // Local bundled offline WOFF2 or direct URL: register covering full weight range so bold works offline too
    const face = new FontFace(family, `url("${source.fontUrl}")`, {
      weight: '100 900',
    });
    if (!(await withinDeadline(face.load(), FONT_FILE_TIMEOUT_MS))) return null;
    document.fonts.add(face);
    return {
      source,
      family,
      dispose: () => {
        document.fonts.delete(face);
      },
    };
  }

  // Desktop durable disk cache for remote CSS webfont slices (~/Library/Caches/Joka/fonts)
  if (canUseDesktopFontCache()) {
    const cachedRes = await withinDeadline(
      loadCachedCssFontSlices(source.cssUrls, family, sample + FONT_PROBE_TEXT, weights),
      (source.timeoutMs ?? FONT_SOURCE_TIMEOUT_MS) * 2.5,
    );
    if (cachedRes) {
      return {
        source,
        family: cachedRes.family,
        cachedCss: true,
        dispose: () => {
          for (const f of cachedRes.addedFaces) document.fonts.delete(f);
        },
      };
    }
  }

  const links = source.cssUrls.map((href) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.crossOrigin = 'anonymous';
    link.href = href;
    return link;
  });
  const dispose = () => {
    for (const link of links) link.remove();
  };
  const stylesReady = Promise.all(links.map((link) => new Promise<void>((resolve, reject) => {
    link.onload = () => resolve();
    link.onerror = () => reject(new Error('无法加载字体样式'));
    document.head.append(link);
  })));
  const ready = await withinDeadline(
    stylesReady.then(() => loadCssFaces(font, family, sample)),
    source.timeoutMs ?? FONT_SOURCE_TIMEOUT_MS,
  );
  if (ready) return { source, family, dispose };
  dispose();
  return null;
}

async function loadFromSources(
  font: PosterFont,
  state: FontLoadState,
  sample: string,
  signal?: AbortSignal,
): Promise<string | null> {
  if (signal?.aborted) return null;
  const active = state.active;
  if (active) {
    if ('fontUrl' in active.source) {
      return active.family;
    }
    if (active.cachedCss && 'cssUrls' in active.source) {
      const weights = new Set([font.weight, font.boldWeight ?? font.weight]);
      const extra = await withinDeadline(
        loadCachedCssFontSlices(active.source.cssUrls, active.family, sample, weights),
        (active.source.timeoutMs ?? FONT_SOURCE_TIMEOUT_MS) * 2,
      );
      if (extra) return active.family;
    }
    const loaded = await withinDeadline(
      loadCssFaces(font, active.family, sample),
      active.source.timeoutMs ?? FONT_SOURCE_TIMEOUT_MS,
    );
    if (loaded) return active.family;
    active.dispose();
    state.active = undefined;
  }

  for (const source of font.sources ?? []) {
    if (signal?.aborted) return null;
    if (source === active?.source) continue;
    const loaded = await trySource(font, source, sample);
    if (signal?.aborted) {
      loaded?.dispose();
      return null;
    }
    if (!loaded) continue;
    state.active = loaded;
    state.retryAt = undefined;
    return loaded.family;
  }
  state.retryAt = Date.now() + FONT_RETRY_DELAY_MS;
  return null;
}

/** 按单页字体覆盖表解析指定页应使用的字体，缺失或已删除时回退至全局字体。 */
export function resolveSlideFont(
  allFonts: PosterFont[],
  defaultFontId: string,
  slideFontOverrides: Record<number, string> | undefined,
  slideIndex: number,
): PosterFont {
  const overrideId = slideFontOverrides?.[slideIndex];
  if (overrideId) {
    const matched = allFonts.find((f) => f.id === overrideId);
    if (matched) return matched;
  }
  return allFonts.find((f) => f.id === defaultFontId) ?? POSTER_FONTS[0]!;
}

/** 返回实际加载的字体族名。每款字体同时只启用一组样式。 */
export async function loadPosterFont(
  font: PosterFont,
  actualRenderText: string,
  signal?: AbortSignal,
): Promise<string | null> {
  if (!font.sources?.length) return font.family;
  const sample = [...new Set(actualRenderText.replace(/\s/g, ''))].sort().join('') || FONT_PROBE_TEXT;
  let state = remoteFontLoads.get(font.id);
  if (!state) {
    state = {};
    remoteFontLoads.set(font.id, state);
  }

  while (state.pending && !signal?.aborted) {
    if (state.pending.sample === sample) return state.pending.result;
    await state.pending.result;
  }
  if (signal?.aborted || (state.retryAt ?? 0) > Date.now()) return null;
  const result = loadFromSources(font, state, sample, signal);
  state.pending = { sample, result };
  try {
    return await result;
  } finally {
    state.pending = undefined;
  }
}
