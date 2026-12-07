/**
 * [INPUT]: depends on SavedLook and style types from ./types, normalizeHex from ./color, POSTER_THEMES/POSTER_RATIOS/DEFAULT_BACKGROUND from ./themes
 * [OUTPUT]: exports encodeRecipeCode and decodeRecipeCode for shareable INKCARD:v1:... recipe strings (including color overrides, decor mark style, elevation, vertical align, slide number style)
 * [POS]: zero-dependency UTF-8 recipe code encoder/decoder inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  BackgroundMode,
  CardElevation,
  CardRadiusPreset,
  CardSurfaceStyle,
  DecorMarkStyle,
  FramePresentation,
  HighlightStyle,
  LatinFontId,
  LightOverlayKind,
  OrderedListStyle,
  PaddingPreset,
  PaperTextureKind,
  PhotoFilterKind,
  PosterBackground,
  PosterRatioId,
  PosterThemeId,
  PosterTypography,
  SavedLook,
  SlideNumberStyle,
  VerticalAlign,
} from './types';
import { normalizeHex } from './color';
import { DEFAULT_BACKGROUND, POSTER_RATIOS, POSTER_THEMES } from './themes';

const RECIPE_PREFIX = 'INKCARD:v1:';

const VALID_THEMES = new Set<string>(POSTER_THEMES.map((t) => t.id));
const VALID_RATIOS = new Set<string>([...POSTER_RATIOS.map((r) => r.id), 'custom']);
const VALID_BG_MODES = new Set<BackgroundMode>(['theme', 'solid', 'gradient', 'mesh', 'scene', 'silk']);
const VALID_HIGHLIGHTS = new Set<HighlightStyle>([
  'pill',
  'marker',
  'half-band',
  'underline',
  'circle',
]);
const VALID_OVERLAYS = new Set<LightOverlayKind>([
  'none',
  'blinds',
  'dappled',
  'leak',
  'paper-fold',
  'prism',
  'film-date',
]);
const VALID_PADDINGS = new Set<PaddingPreset>(['compact', 'normal', 'airy']);
const VALID_ALIGNS = new Set<PosterTypography['align']>(['theme', 'left', 'center']);
const VALID_SURFACES = new Set<CardSurfaceStyle>([
  'theme',
  'pure-white',
  'warm-paper',
  'frosted',
  'obsidian',
]);
const VALID_TEXTURES = new Set<PaperTextureKind>([
  'auto',
  'none',
  'cotton',
  'linen',
  'grid',
  'halftone',
]);
const VALID_RADII = new Set<CardRadiusPreset>(['theme', 'sharp', 'rounded']);
const VALID_FRAMES = new Set<FramePresentation>(['flat', 'tilt', 'mat']);
const VALID_DECOR_STYLES = new Set<DecorMarkStyle>([
  'theme',
  'none',
  'quote',
  'bar',
  'dot',
  'mac-dots',
  'sparkle',
  'bracket',
]);
const VALID_ELEVATIONS = new Set<CardElevation>(['soft', 'flat', 'deep']);
const VALID_VALIGNS = new Set<VerticalAlign>(['top', 'center', 'bottom']);
const VALID_SLIDE_NUMBERS = new Set<SlideNumberStyle>([
  'padded',
  'compact',
  'dots',
  'none',
]);
const VALID_ORDERED_LIST_STYLES = new Set<OrderedListStyle>([
  'underline',
  'editorial',
  'pill',
  'outline',
]);
const VALID_LATIN_FONTS = new Set<LatinFontId>([
  'auto',
  'newsreader',
  'playfair',
  'inter',
  'jetbrains-mono',
  'barlow',
]);
const VALID_PHOTO_FILTERS = new Set<PhotoFilterKind>([
  'none',
  'atkinson',
  'floyd',
  'risograph',
]);

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]!);
  }
  return btoa(bin);
}

function base64ToUtf8(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export type RecipePayload = Omit<SavedLook, 'id' | 'createdAt'>;

export function encodeRecipeCode(look: RecipePayload): string {
  return `${RECIPE_PREFIX}${utf8ToBase64(JSON.stringify(look))}`;
}

export function decodeRecipeCode(raw: string): RecipePayload | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(RECIPE_PREFIX)) return null;
  const encoded = trimmed.slice(RECIPE_PREFIX.length).trim();
  if (!encoded) return null;

  try {
    const parsed = JSON.parse(base64ToUtf8(encoded)) as Partial<RecipePayload>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.themeId !== 'string' || !VALID_THEMES.has(parsed.themeId)) {
      return null;
    }
    if (typeof parsed.fontId !== 'string' || !parsed.fontId.trim()) return null;
    if (typeof parsed.ratioId !== 'string' || !VALID_RATIOS.has(parsed.ratioId)) {
      return null;
    }

    const rawBg = (parsed.background ?? {}) as Partial<PosterBackground>;
    const bgMode: BackgroundMode =
      rawBg.mode && VALID_BG_MODES.has(rawBg.mode) ? rawBg.mode : 'theme';

    const background: PosterBackground = {
      mode: bgMode,
      presetId: typeof rawBg.presetId === 'string' ? rawBg.presetId : undefined,
      solidColor:
        (typeof rawBg.solidColor === 'string' ? normalizeHex(rawBg.solidColor) : null) ??
        DEFAULT_BACKGROUND.solidColor,
      gradientFrom:
        (typeof rawBg.gradientFrom === 'string'
          ? normalizeHex(rawBg.gradientFrom)
          : null) ?? DEFAULT_BACKGROUND.gradientFrom,
      gradientVia:
        typeof rawBg.gradientVia === 'string'
          ? normalizeHex(rawBg.gradientVia) ?? undefined
          : undefined,
      gradientTo:
        (typeof rawBg.gradientTo === 'string' ? normalizeHex(rawBg.gradientTo) : null) ??
        DEFAULT_BACKGROUND.gradientTo,
      gradientAngle:
        typeof rawBg.gradientAngle === 'number' && Number.isFinite(rawBg.gradientAngle)
          ? ((rawBg.gradientAngle % 360) + 360) % 360
          : DEFAULT_BACKGROUND.gradientAngle,
    };

    const rawAccent =
      typeof parsed.accentOverride === 'string' && parsed.accentOverride
        ? normalizeHex(parsed.accentOverride) ?? ''
        : '';
    const rawInk =
      typeof parsed.inkOverride === 'string' && parsed.inkOverride
        ? normalizeHex(parsed.inkOverride) ?? ''
        : '';

    return {
      name:
        typeof parsed.name === 'string' && parsed.name.trim()
          ? parsed.name.trim().slice(0, 18)
          : '导入配方',
      themeId: parsed.themeId as PosterThemeId,
      fontId: parsed.fontId.trim(),
      ratioId: parsed.ratioId as PosterRatioId,
      background,
      highlightStyle:
        parsed.highlightStyle && VALID_HIGHLIGHTS.has(parsed.highlightStyle)
          ? parsed.highlightStyle
          : 'pill',
      lightOverlay:
        parsed.lightOverlay && VALID_OVERLAYS.has(parsed.lightOverlay)
          ? parsed.lightOverlay
          : 'none',
      paddingPreset:
        parsed.paddingPreset && VALID_PADDINGS.has(parsed.paddingPreset)
          ? parsed.paddingPreset
          : 'normal',
      align:
        parsed.align && VALID_ALIGNS.has(parsed.align) ? parsed.align : 'theme',
      dropCap: Boolean(parsed.dropCap),
      accentOverride: rawAccent,
      inkOverride: rawInk,
      decorMarkStyle:
        parsed.decorMarkStyle && VALID_DECOR_STYLES.has(parsed.decorMarkStyle)
          ? parsed.decorMarkStyle
          : 'theme',
      cardSurface:
        parsed.cardSurface && VALID_SURFACES.has(parsed.cardSurface)
          ? parsed.cardSurface
          : 'theme',
      cardElevation:
        parsed.cardElevation && VALID_ELEVATIONS.has(parsed.cardElevation)
          ? parsed.cardElevation
          : 'soft',
      verticalAlign:
        parsed.verticalAlign && VALID_VALIGNS.has(parsed.verticalAlign)
          ? parsed.verticalAlign
          : 'center',
      slideNumberStyle:
        parsed.slideNumberStyle && VALID_SLIDE_NUMBERS.has(parsed.slideNumberStyle)
          ? parsed.slideNumberStyle
          : 'padded',
      orderedListStyle:
        parsed.orderedListStyle && VALID_ORDERED_LIST_STYLES.has(parsed.orderedListStyle)
          ? parsed.orderedListStyle
          : 'underline',
      latinFontId:
        parsed.latinFontId && VALID_LATIN_FONTS.has(parsed.latinFontId)
          ? parsed.latinFontId
          : 'auto',
      seriesDnaLock:
        typeof parsed.seriesDnaLock === 'boolean' ? parsed.seriesDnaLock : true,
      stampBadge:
        typeof parsed.stampBadge === 'string' ? parsed.stampBadge.trim().slice(0, 24) : '',
      sketchStyle: Boolean(parsed.sketchStyle),
      photoFilter:
        parsed.photoFilter && VALID_PHOTO_FILTERS.has(parsed.photoFilter)
          ? parsed.photoFilter
          : 'none',
      paperStack: Boolean(parsed.paperStack),
      bookmarkRibbon: Boolean(parsed.bookmarkRibbon),
      watermarkGlyph: Boolean(parsed.watermarkGlyph),
      paperTexture:
        parsed.paperTexture && VALID_TEXTURES.has(parsed.paperTexture)
          ? parsed.paperTexture
          : 'auto',
      cardRadius:
        parsed.cardRadius && VALID_RADII.has(parsed.cardRadius)
          ? parsed.cardRadius
          : 'theme',
      framePresentation:
        parsed.framePresentation && VALID_FRAMES.has(parsed.framePresentation)
          ? parsed.framePresentation
          : 'flat',
    };
  } catch {
    return null;
  }
}
