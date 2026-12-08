/**
 * [INPUT]: depends on AuthorProfile, BackgroundMode, CardElevation, CardRadiusPreset, CardSurfaceStyle, DecorMarkStyle, DraftPayload, ExportFormat, FramePresentation, HighlightStyle, LightOverlayKind, PaperTextureKind, PosterBackground, PosterInput, PosterThemeId, QrCodeConfig, QrCodeMode, QrCodePlacement, SavedLook, SealStyle, SlideNumberStyle, UserPrefs, VerticalAlign from ../core/types, normalizeHex from ../core/color, and AMBIENT_GRADIENTS/DEFAULT_AUTHOR/DEFAULT_BACKGROUND/DEFAULT_PREFS/DEFAULT_QR_CODE/DEFAULT_TYPOGRAPHY/POSTER_THEMES from ../core/themes
 * [OUTPUT]: exports getPrefs, savePrefs, saveDraft, loadDraft, createDraftId, subscribePrefsChange, mergePrefs, getSavedLooks, saveLook, deleteSavedLook
 * [POS]: prefs, drafts and saved looks persisted through kv.ts inside lib/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  AuthorProfile,
  BackgroundMode,
  CanvasElement,
  CardElevation,
  CardRadiusPreset,
  CardSurfaceStyle,
  DecorMarkStyle,
  DraftPayload,
  ExportFormat,
  FloatingTextBox,
  FloatingTextBoxBg,
  FramePresentation,
  HighlightStyle,
  LatinFontId,
  LightOverlayKind,
  OrderedListStyle,
  PaddingPreset,
  PaperTextureKind,
  PhotoFilterKind,
  PhotoMode,
  PosterBackground,
  PosterInput,
  PosterThemeId,
  QrCodeConfig,
  QrCodeMode,
  QrCodePlacement,
  SavedLook,
  SealStyle,
  SlideNumberStyle,
  SlidePhotoConfig,
  SlideTypographyOverride,
  UserPrefs,
  VerticalAlign,
} from '../core/types';
import { normalizeHex } from '../core/color';
import { kvGet, kvKeys, kvRemove, kvSet } from './kv';
import {
  AMBIENT_GRADIENTS,
  clampCustomCanvasSize,
  DEFAULT_AUTHOR,
  DEFAULT_BACKGROUND,
  DEFAULT_PREFS,
  DEFAULT_QR_CODE,
  DEFAULT_TYPOGRAPHY,
  POSTER_THEMES,
} from '../core/themes';

const PREFS_KEY = 'inkcard_prefs_v2';
const LEGACY_PREFS_KEY = 'inkcard_prefs_v1';
const SAVED_LOOKS_KEY = 'inkcard_saved_looks_v1';
const DRAFT_PREFIX = 'inkcard_draft_';
const LATEST_DRAFT_KEY = `${DRAFT_PREFIX}latest`;
const MAX_STORED_DRAFTS = 20;
const MAX_SAVED_LOOKS = 24;

const LEGACY_THEME_MAP: Record<string, PosterThemeId> = {
  paper: 'bookpage',
  magazine: 'broadsheet',
  glass: 'aurora-dawn',
  ink: 'washi',
  bookmark: 'forest',
  letterpress: 'letterpress',
  cinema: 'cinema',
  minimal: 'gallery',
};

const VALID_THEME_IDS = new Set<string>(POSTER_THEMES.map((t) => t.id));
const VALID_BG_MODES = new Set<BackgroundMode>(['theme', 'solid', 'gradient', 'mesh', 'scene', 'silk']);
const VALID_AMBIENT_IDS = new Set<string>(AMBIENT_GRADIENTS.map((a) => a.id));
const VALID_LIGHT_OVERLAYS = new Set<LightOverlayKind>([
  'none',
  'blinds',
  'dappled',
  'leak',
  'paper-fold',
  'prism',
  'film-date',
]);
const VALID_HIGHLIGHT_STYLES = new Set<HighlightStyle>([
  'pill',
  'marker',
  'half-band',
  'underline',
  'circle',
]);
const VALID_CARD_SURFACES = new Set<CardSurfaceStyle>([
  'theme',
  'pure-white',
  'warm-paper',
  'frosted',
  'obsidian',
]);
const VALID_PAPER_TEXTURES = new Set<PaperTextureKind>([
  'auto',
  'none',
  'cotton',
  'linen',
  'grid',
  'halftone',
]);
const VALID_CARD_RADII = new Set<CardRadiusPreset>(['theme', 'sharp', 'rounded']);
const VALID_CARD_ELEVATIONS = new Set<CardElevation>(['soft', 'flat', 'deep']);
const VALID_DECOR_MARK_STYLES = new Set<DecorMarkStyle>([
  'theme',
  'none',
  'quote',
  'bar',
  'dot',
  'mac-dots',
  'sparkle',
  'bracket',
]);
const VALID_VERTICAL_ALIGNS = new Set<VerticalAlign>(['top', 'center', 'bottom']);
const VALID_TEXT_BOX_BGS = new Set<FloatingTextBoxBg>(['none', 'glass', 'card', 'dark']);

function sanitizeTextBox(raw: unknown): FloatingTextBox | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Partial<FloatingTextBox>;
  if (
    typeof obj.x !== 'number' ||
    !Number.isFinite(obj.x) ||
    typeof obj.y !== 'number' ||
    !Number.isFinite(obj.y) ||
    typeof obj.w !== 'number' ||
    !Number.isFinite(obj.w) ||
    typeof obj.h !== 'number' ||
    !Number.isFinite(obj.h)
  ) {
    return undefined;
  }
  const scale =
    typeof obj.scale === 'number' && Number.isFinite(obj.scale)
      ? Math.max(0.45, Math.min(2.4, obj.scale))
      : undefined;
  const bgStyle =
    obj.bgStyle && VALID_TEXT_BOX_BGS.has(obj.bgStyle) ? obj.bgStyle : undefined;
  return {
    x: Math.max(0.08, Math.min(0.92, obj.x)),
    y: Math.max(0.06, Math.min(0.94, obj.y)),
    w: Math.max(0.22, Math.min(0.94, obj.w)),
    h: Math.max(0.1, Math.min(0.92, obj.h)),
    ...(scale !== undefined ? { scale } : {}),
    ...(bgStyle ? { bgStyle } : {}),
  };
}
const VALID_SLIDE_NUMBER_STYLES = new Set<SlideNumberStyle>([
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
const VALID_PHOTO_FILTERS = new Set<PhotoFilterKind>([
  'none',
  'atkinson',
  'floyd',
  'risograph',
]);
const VALID_LATIN_FONTS = new Set<LatinFontId>([
  'auto',
  'newsreader',
  'playfair',
  'inter',
  'jetbrains-mono',
  'barlow',
]);
const VALID_FRAME_PRESENTATIONS = new Set<FramePresentation>(['flat', 'tilt', 'mat']);
const VALID_EXPORT_FORMATS = new Set<ExportFormat>(['png', 'jpeg', 'webp']);
const VALID_SEAL_STYLES = new Set<SealStyle>(['zhuwen', 'baiwen']);
const VALID_QR_MODES = new Set<QrCodeMode>(['text', 'image']);
const VALID_QR_PLACEMENTS = new Set<QrCodePlacement>(['last-slide', 'all-slides']);

function sanitizeQrCode(rawQr: Partial<QrCodeConfig> | undefined): QrCodeConfig {
  if (!rawQr) return { ...DEFAULT_QR_CODE };
  return {
    enabled: Boolean(rawQr.enabled),
    mode:
      rawQr.mode && VALID_QR_MODES.has(rawQr.mode)
        ? rawQr.mode
        : DEFAULT_QR_CODE.mode,
    content: typeof rawQr.content === 'string' ? rawQr.content.slice(0, 512) : '',
    caption: typeof rawQr.caption === 'string' ? rawQr.caption.slice(0, 20) : '',
    placement:
      rawQr.placement && VALID_QR_PLACEMENTS.has(rawQr.placement)
        ? rawQr.placement
        : DEFAULT_QR_CODE.placement,
  };
}

function sanitizeAuthor(rawAuthor: Partial<AuthorProfile> | undefined): AuthorProfile {
  if (!rawAuthor) return { ...DEFAULT_AUTHOR };
  const customDate =
    typeof rawAuthor.customDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawAuthor.customDate.trim())
      ? rawAuthor.customDate.trim()
      : undefined;
  return {
    enabled: Boolean(rawAuthor.enabled),
    name: typeof rawAuthor.name === 'string' ? rawAuthor.name.slice(0, 32) : '',
    handle: typeof rawAuthor.handle === 'string' ? rawAuthor.handle.slice(0, 40) : '',
    showDate: typeof rawAuthor.showDate === 'boolean' ? rawAuthor.showDate : DEFAULT_AUTHOR.showDate,
    ...(customDate ? { customDate } : {}),
    showReadingMeta: Boolean(rawAuthor.showReadingMeta),
    sealText: typeof rawAuthor.sealText === 'string' ? [...rawAuthor.sealText.trim()].slice(0, 4).join('') : '',
    sealStyle:
      rawAuthor.sealStyle && VALID_SEAL_STYLES.has(rawAuthor.sealStyle)
        ? rawAuthor.sealStyle
        : DEFAULT_AUTHOR.sealStyle,
  };
}

function sanitizeRecentThemes(raw: unknown): PosterThemeId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<PosterThemeId>();
  const result: PosterThemeId[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const mapped = VALID_THEME_IDS.has(item) ? (item as PosterThemeId) : LEGACY_THEME_MAP[item];
    if (mapped && !seen.has(mapped)) {
      seen.add(mapped);
      result.push(mapped);
      if (result.length >= 8) break;
    }
  }
  return result;
}

const VALID_PADDING_PRESETS = new Set<PaddingPreset>(['compact', 'normal', 'airy']);
const VALID_PHOTO_MODES = new Set<PhotoMode>(['none', 'top', 'polaroid', 'backdrop', 'cinema-sub']);

function sanitizeSlideFontOverrides(raw: unknown): Record<number, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<number, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number(k);
    if (Number.isInteger(idx) && idx >= 0 && typeof v === 'string' && v.trim()) {
      out[idx] = v.trim();
    }
  }
  return out;
}

function sanitizeSlideOverrides(raw: unknown): Record<number, SlideTypographyOverride> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<number, SlideTypographyOverride> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || !v || typeof v !== 'object' || Array.isArray(v)) {
      continue;
    }
    const obj = v as Partial<SlideTypographyOverride>;
    const clean: SlideTypographyOverride = {};
    if (typeof obj.fontScale === 'number' && Number.isFinite(obj.fontScale)) {
      clean.fontScale = Math.max(0.75, Math.min(1.45, Number(obj.fontScale.toFixed(2))));
    }
    if (typeof obj.lineHeight === 'number' && Number.isFinite(obj.lineHeight)) {
      clean.lineHeight = Math.max(1.2, Math.min(2.3, Number(obj.lineHeight.toFixed(2))));
    }
    if (typeof obj.letterSpacing === 'number' && Number.isFinite(obj.letterSpacing)) {
      clean.letterSpacing = Math.max(-1, Math.min(6, Number(obj.letterSpacing.toFixed(1))));
    }
    if (obj.align === 'theme' || obj.align === 'left' || obj.align === 'center') {
      clean.align = obj.align;
    }
    if (obj.verticalAlign && VALID_VERTICAL_ALIGNS.has(obj.verticalAlign)) {
      clean.verticalAlign = obj.verticalAlign;
    }
    if (obj.paddingPreset && VALID_PADDING_PRESETS.has(obj.paddingPreset)) {
      clean.paddingPreset = obj.paddingPreset;
    }
    if (typeof obj.dropCap === 'boolean') {
      clean.dropCap = obj.dropCap;
    }
    if (obj.textBox === null) {
      clean.textBox = null;
    } else if (obj.textBox !== undefined) {
      const tb = sanitizeTextBox(obj.textBox);
      if (tb) clean.textBox = tb;
    }
    if (obj.inlineImageAspectRatio === null) {
      clean.inlineImageAspectRatio = null;
    } else if (
      typeof obj.inlineImageAspectRatio === 'number' &&
      Number.isFinite(obj.inlineImageAspectRatio) &&
      obj.inlineImageAspectRatio >= 0.55 &&
      obj.inlineImageAspectRatio <= 3.0
    ) {
      clean.inlineImageAspectRatio = Number(obj.inlineImageAspectRatio.toFixed(3));
    }
    if (obj.imageRowMode === 'adaptive' || obj.imageRowMode === 'equal') {
      clean.imageRowMode = obj.imageRowMode;
    }
    if (Object.keys(clean).length > 0) {
      out[idx] = clean;
    }
  }
  return out;
}

function sanitizeSlidePhotos(raw: unknown): Record<number, SlidePhotoConfig> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<number, SlidePhotoConfig> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || !v || typeof v !== 'object' || Array.isArray(v)) {
      continue;
    }
    const obj = v as Partial<SlidePhotoConfig>;
    if (typeof obj.src !== 'string' || !obj.src.trim()) continue;
    const mode: PhotoMode =
      obj.mode && VALID_PHOTO_MODES.has(obj.mode) ? obj.mode : 'top';
    const clean: SlidePhotoConfig = { src: obj.src.trim(), mode };
    if (
      typeof obj.aspectRatio === 'number' &&
      Number.isFinite(obj.aspectRatio) &&
      obj.aspectRatio >= 0.55 &&
      obj.aspectRatio <= 3.0
    ) {
      clean.aspectRatio = Number(obj.aspectRatio.toFixed(3));
    }
    if (typeof obj.focalX === 'number' && Number.isFinite(obj.focalX)) {
      clean.focalX = Math.max(0, Math.min(1, Number(obj.focalX.toFixed(3))));
    }
    if (typeof obj.focalY === 'number' && Number.isFinite(obj.focalY)) {
      clean.focalY = Math.max(0, Math.min(1, Number(obj.focalY.toFixed(3))));
    }
    if (obj.filter && VALID_PHOTO_FILTERS.has(obj.filter)) {
      clean.filter = obj.filter;
    }
    out[idx] = clean;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeCanvasElements(raw: unknown): CanvasElement[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const valid = raw.filter(
    (item): item is CanvasElement =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as Partial<CanvasElement>).id === 'string' &&
      typeof (item as Partial<CanvasElement>).kind === 'string' &&
      typeof (item as Partial<CanvasElement>).x === 'number' &&
      typeof (item as Partial<CanvasElement>).y === 'number',
  );
  return valid.length > 0 ? valid : undefined;
}

function sanitizeBackground(
  rawBg: Partial<PosterBackground> | undefined,
  legacyAmbientId: string | undefined,
): PosterBackground {
  if (!rawBg) {
    if (legacyAmbientId && legacyAmbientId !== 'theme' && VALID_AMBIENT_IDS.has(legacyAmbientId)) {
      return {
        ...DEFAULT_BACKGROUND,
        mode: 'mesh',
        presetId: legacyAmbientId,
      };
    }
    return { ...DEFAULT_BACKGROUND };
  }

  const mode: BackgroundMode =
    rawBg.mode && VALID_BG_MODES.has(rawBg.mode) ? rawBg.mode : DEFAULT_BACKGROUND.mode;

  return {
    mode,
    presetId: typeof rawBg.presetId === 'string' && rawBg.presetId ? rawBg.presetId : undefined,
    solidColor:
      (typeof rawBg.solidColor === 'string' ? normalizeHex(rawBg.solidColor) : null) ??
      DEFAULT_BACKGROUND.solidColor,
    gradientFrom:
      (typeof rawBg.gradientFrom === 'string' ? normalizeHex(rawBg.gradientFrom) : null) ??
      DEFAULT_BACKGROUND.gradientFrom,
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
}

export function createDraftId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeThemeId(rawId?: string): PosterThemeId {
  if (!rawId) return DEFAULT_PREFS.themeId;
  if (VALID_THEME_IDS.has(rawId)) return rawId as PosterThemeId;
  return LEGACY_THEME_MAP[rawId] ?? DEFAULT_PREFS.themeId;
}

export function mergePrefs(raw?: Partial<UserPrefs> | null): UserPrefs {
  if (!raw) return DEFAULT_PREFS;
  const enabled =
    typeof raw.enabled === 'boolean'
      ? raw.enabled
      : raw.showSelectionPill ?? DEFAULT_PREFS.enabled;

  const background = sanitizeBackground(
    raw.typography?.background,
    raw.typography?.ambientGradientId,
  );
  const ambientGradientId =
    background.mode === 'mesh' && background.presetId
      ? background.presetId
      : 'theme';

  const rawDecorStyle = raw.typography?.decorMarkStyle;
  const decorMarkStyle: DecorMarkStyle =
    rawDecorStyle && VALID_DECOR_MARK_STYLES.has(rawDecorStyle)
      ? rawDecorStyle
      : raw.typography?.showDecorMark === false
        ? 'none'
        : DEFAULT_TYPOGRAPHY.decorMarkStyle;

  return {
    enabled,
    themeId: normalizeThemeId(raw.themeId),
    fontId: raw.fontId ?? DEFAULT_PREFS.fontId,
    ratioId: raw.ratioId ?? DEFAULT_PREFS.ratioId,
    showSelectionPill: enabled,
    recentThemes: sanitizeRecentThemes(raw.recentThemes),
    slideFontOverrides: sanitizeSlideFontOverrides(raw.slideFontOverrides),
    slideOverrides: sanitizeSlideOverrides(raw.slideOverrides),
    author: sanitizeAuthor(raw.author),
    qrCode: sanitizeQrCode(raw.qrCode),
    typography: {
      ...DEFAULT_TYPOGRAPHY,
      ...(raw.typography ?? {}),
      paddingPreset: raw.typography?.paddingPreset ?? DEFAULT_TYPOGRAPHY.paddingPreset,
      ambientGradientId,
      background,
      textBox: sanitizeTextBox(raw.typography?.textBox),
      customSize: raw.typography?.customSize
        ? clampCustomCanvasSize(raw.typography.customSize)
        : undefined,
      lightOverlay:
        raw.typography?.lightOverlay && VALID_LIGHT_OVERLAYS.has(raw.typography.lightOverlay)
          ? raw.typography.lightOverlay
          : DEFAULT_TYPOGRAPHY.lightOverlay,
      highlightStyle:
        raw.typography?.highlightStyle &&
        VALID_HIGHLIGHT_STYLES.has(raw.typography.highlightStyle)
          ? raw.typography.highlightStyle
          : DEFAULT_TYPOGRAPHY.highlightStyle,
      accentOverride:
        typeof raw.typography?.accentOverride === 'string' &&
        raw.typography.accentOverride
          ? normalizeHex(raw.typography.accentOverride) ?? ''
          : '',
      inkOverride:
        typeof raw.typography?.inkOverride === 'string' &&
        raw.typography.inkOverride
          ? normalizeHex(raw.typography.inkOverride) ?? ''
          : '',
      decorMarkStyle,
      cardSurface:
        raw.typography?.cardSurface &&
        VALID_CARD_SURFACES.has(raw.typography.cardSurface)
          ? raw.typography.cardSurface
          : DEFAULT_TYPOGRAPHY.cardSurface,
      cardElevation:
        raw.typography?.cardElevation &&
        VALID_CARD_ELEVATIONS.has(raw.typography.cardElevation)
          ? raw.typography.cardElevation
          : DEFAULT_TYPOGRAPHY.cardElevation,
      verticalAlign:
        raw.typography?.verticalAlign &&
        VALID_VERTICAL_ALIGNS.has(raw.typography.verticalAlign)
          ? raw.typography.verticalAlign
          : DEFAULT_TYPOGRAPHY.verticalAlign,
      slideNumberStyle:
        raw.typography?.slideNumberStyle &&
        VALID_SLIDE_NUMBER_STYLES.has(raw.typography.slideNumberStyle)
          ? raw.typography.slideNumberStyle
          : DEFAULT_TYPOGRAPHY.slideNumberStyle,
      orderedListStyle:
        raw.typography?.orderedListStyle &&
        VALID_ORDERED_LIST_STYLES.has(raw.typography.orderedListStyle)
          ? raw.typography.orderedListStyle
          : DEFAULT_TYPOGRAPHY.orderedListStyle,
      latinFontId:
        raw.typography?.latinFontId &&
        VALID_LATIN_FONTS.has(raw.typography.latinFontId)
          ? raw.typography.latinFontId
          : DEFAULT_TYPOGRAPHY.latinFontId,
      seriesDnaLock:
        typeof raw.typography?.seriesDnaLock === 'boolean'
          ? raw.typography.seriesDnaLock
          : DEFAULT_TYPOGRAPHY.seriesDnaLock,
      stampBadge:
        typeof raw.typography?.stampBadge === 'string'
          ? raw.typography.stampBadge.trim().slice(0, 24)
          : DEFAULT_TYPOGRAPHY.stampBadge,
      sketchStyle: Boolean(raw.typography?.sketchStyle),
      photoFilter:
        raw.typography?.photoFilter && VALID_PHOTO_FILTERS.has(raw.typography.photoFilter)
          ? raw.typography.photoFilter
          : DEFAULT_TYPOGRAPHY.photoFilter,
      photoAspectRatio:
        typeof raw.typography?.photoAspectRatio === 'number' &&
        Number.isFinite(raw.typography.photoAspectRatio) &&
        raw.typography.photoAspectRatio >= 0.55 &&
        raw.typography.photoAspectRatio <= 3.0
          ? Number(raw.typography.photoAspectRatio.toFixed(3))
          : undefined,
      inlineImageAspectRatio:
        typeof raw.typography?.inlineImageAspectRatio === 'number' &&
        Number.isFinite(raw.typography.inlineImageAspectRatio) &&
        raw.typography.inlineImageAspectRatio >= 0.55 &&
        raw.typography.inlineImageAspectRatio <= 3.0
          ? Number(raw.typography.inlineImageAspectRatio.toFixed(3))
          : undefined,
      photoFocalX:
        typeof raw.typography?.photoFocalX === 'number' &&
        Number.isFinite(raw.typography.photoFocalX)
          ? Math.max(0, Math.min(1, Number(raw.typography.photoFocalX.toFixed(3))))
          : 0.5,
      photoFocalY:
        typeof raw.typography?.photoFocalY === 'number' &&
        Number.isFinite(raw.typography.photoFocalY)
          ? Math.max(0, Math.min(1, Number(raw.typography.photoFocalY.toFixed(3))))
          : 0.5,
      imageRowMode:
        raw.typography?.imageRowMode === 'equal' ? 'equal' : 'adaptive',
      paperTexture:
        raw.typography?.paperTexture &&
        VALID_PAPER_TEXTURES.has(raw.typography.paperTexture)
          ? raw.typography.paperTexture
          : DEFAULT_TYPOGRAPHY.paperTexture,
      cardRadius:
        raw.typography?.cardRadius &&
        VALID_CARD_RADII.has(raw.typography.cardRadius)
          ? raw.typography.cardRadius
          : DEFAULT_TYPOGRAPHY.cardRadius,
      framePresentation:
        raw.typography?.framePresentation &&
        VALID_FRAME_PRESENTATIONS.has(raw.typography.framePresentation)
          ? raw.typography.framePresentation
          : DEFAULT_TYPOGRAPHY.framePresentation,
      paperStack: Boolean(raw.typography?.paperStack),
      bookmarkRibbon: Boolean(raw.typography?.bookmarkRibbon),
      watermarkGlyph: Boolean(raw.typography?.watermarkGlyph),
      dropCap: Boolean(raw.typography?.dropCap),
      carouselMode: Boolean(raw.typography?.carouselMode),
      exportFormat:
        raw.typography?.exportFormat &&
        VALID_EXPORT_FORMATS.has(raw.typography.exportFormat)
          ? raw.typography.exportFormat
          : DEFAULT_TYPOGRAPHY.exportFormat,
      transparentCard: Boolean(raw.typography?.transparentCard),
      showAttribution: raw.typography?.showAttribution ?? false,
      showKicker: raw.typography?.showKicker ?? false,
      showDecorMark: decorMarkStyle !== 'none',
    },
  };
}

function normalizeDraftInput(raw: Record<string, unknown> | undefined): PosterInput {
  const elements = sanitizeCanvasElements(raw?.elements);
  const slidePhotos = sanitizeSlidePhotos(raw?.slidePhotos);
  return {
    text: typeof raw?.text === 'string' ? raw.text : '',
    attribution: typeof raw?.attribution === 'string' ? raw.attribution : '',
    kicker: typeof raw?.kicker === 'string' ? raw.kicker : '',
    sourceUrl:
      typeof raw?.sourceUrl === 'string' && raw.sourceUrl
        ? raw.sourceUrl
        : undefined,
    ...(elements ? { elements } : {}),
    ...(slidePhotos ? { slidePhotos } : {}),
  };
}

function pruneOldDrafts(): void {
  const drafts = kvKeys(DRAFT_PREFIX)
    .filter((k) => k !== LATEST_DRAFT_KEY)
    .map((key) => ({ key, createdAt: Number(kvGet<DraftPayload>(key)?.createdAt ?? 0) }));
  if (drafts.length <= MAX_STORED_DRAFTS) return;
  drafts.sort((a, b) => a.createdAt - b.createdAt);
  for (const d of drafts.slice(0, drafts.length - MAX_STORED_DRAFTS)) kvRemove(d.key);
}

export async function getPrefs(): Promise<UserPrefs> {
  const data =
    kvGet<Partial<UserPrefs>>(PREFS_KEY) ?? kvGet<Partial<UserPrefs>>(LEGACY_PREFS_KEY);
  return mergePrefs(data);
}

export async function savePrefs(next: UserPrefs): Promise<void> {
  kvSet(PREFS_KEY, { ...next, showSelectionPill: next.enabled });
}

export async function saveDraft(
  input: PosterInput,
  fixedId?: string,
): Promise<DraftPayload> {
  const payload: DraftPayload = {
    id: fixedId ?? createDraftId(),
    input,
    createdAt: Date.now(),
  };
  kvSet(`${DRAFT_PREFIX}${payload.id}`, payload);
  kvSet(LATEST_DRAFT_KEY, payload);
  pruneOldDrafts();
  return payload;
}

export async function loadDraft(draftId?: string | null): Promise<DraftPayload | null> {
  const raw = kvGet<{ id?: string; createdAt?: number; input?: Record<string, unknown> }>(
    draftId ? `${DRAFT_PREFIX}${draftId}` : LATEST_DRAFT_KEY,
  );
  if (!raw || typeof raw !== 'object') return null;
  return {
    id: raw.id ?? createDraftId(),
    createdAt: raw.createdAt ?? Date.now(),
    input: normalizeDraftInput(raw.input),
  };
}

/** 桌面端只有一个工作室窗口，偏好不会被别的上下文改写。保留签名以兼容调用方。 */
export function subscribePrefsChange(_onChange: (prefs: UserPrefs) => void): () => void {
  return () => {};
}

export async function getSavedLooks(): Promise<SavedLook[]> {
  const looks = kvGet<unknown>(SAVED_LOOKS_KEY);
  return Array.isArray(looks) ? (looks as SavedLook[]) : [];
}

async function persistSavedLooks(looks: SavedLook[]): Promise<void> {
  kvSet(SAVED_LOOKS_KEY, looks);
}

export async function saveLook(look: SavedLook): Promise<SavedLook[]> {
  const existing = await getSavedLooks();
  const next = [look, ...existing.filter((l) => l.id !== look.id)].slice(
    0,
    MAX_SAVED_LOOKS,
  );
  await persistSavedLooks(next);
  return next;
}

export async function deleteSavedLook(id: string): Promise<SavedLook[]> {
  const existing = await getSavedLooks();
  const next = existing.filter((l) => l.id !== id);
  await persistSavedLooks(next);
  return next;
}
