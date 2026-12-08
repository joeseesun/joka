/**
 * [INPUT]: none (standalone domain type definitions)
 * [OUTPUT]: exports PosterRatioId, ThemeCategory, PosterLayoutKind, PosterThemeId, PaddingPreset, BackgroundMode, LightOverlayKind, HighlightStyle, CardSurfaceStyle, PaperTextureKind, CardRadiusPreset, FramePresentation, DecorMarkStyle, CardElevation, VerticalAlign, SlideNumberStyle, ExportFormat, PhotoMode, SealStyle, QrCodeMode, QrCodePlacement, QrCodeConfig, AuthorProfile, SavedLook, PosterSlide, SlidePhotoConfig, SlideTypographyOverride, PosterRenderOptions, SolidBackgroundPreset, GradientBackgroundPreset, PosterBackground, ResolvedBackground, AmbientGradientPreset, FontCategory, PosterFontSource, PosterFont, PosterTheme, PosterRatio, PosterInput, PosterTypography, DraftPayload, UserPrefs, RenderResult
 * [POS]: foundational domain schema shared by core renderer, storage layer, and UI components
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

export type PosterRatioId = '3:4' | '4:5' | '1:1' | '16:9' | 'auto' | 'custom';

export interface CustomCanvasSize {
  width: number;
  height: number;
}

export type ThemeCategory = 'minimal' | 'literary' | 'aurora' | 'social' | 'mood';

export type PaddingPreset = 'compact' | 'normal' | 'airy';

export type BackgroundMode = 'theme' | 'solid' | 'gradient' | 'mesh' | 'scene' | 'silk';

export type LatinFontId =
  | 'auto'
  | 'newsreader'
  | 'playfair'
  | 'inter'
  | 'jetbrains-mono'
  | 'barlow';

export type RedactStyle = 'skeleton' | 'secure' | 'washi' | 'mosaic';

export type StampBadgeColor = 'red' | 'green' | 'blue' | 'orange' | 'purple' | 'ink';

export interface StampBadgeSpec {
  label: string;
  color: StampBadgeColor;
}

export interface SilkBackgroundPreset {
  id: string;
  name: string;
  tag: string;
  colorA: string;
  colorB: string;
  colorC: string;
  dark: boolean;
  seed: number;
}

export type SceneBackgroundId =
  | 'silk-wave'
  | 'swiss-grid'
  | 'topography'
  | 'sun-halo'
  | 'risograph-duo'
  | 'botanical-shadow'
  | 'cyber-horizon'
  | 'ceramic-terrazzo'
  | 'ink-mountain'
  | 'prism-glass';

export interface SceneBackgroundPreset {
  id: SceneBackgroundId;
  name: string;
  tag: string;
  bg: string;
  accent: string;
  accent2?: string;
  dark?: boolean;
}

export type LightOverlayKind =
  | 'none'
  | 'blinds'
  | 'dappled'
  | 'leak'
  | 'paper-fold'
  | 'prism'
  | 'film-date';

export type HighlightStyle =
  | 'pill'
  | 'marker'
  | 'half-band'
  | 'underline'
  | 'circle';

export type CardSurfaceStyle =
  | 'theme'
  | 'pure-white'
  | 'warm-paper'
  | 'frosted'
  | 'obsidian';

export type PaperTextureKind =
  | 'auto'
  | 'none'
  | 'cotton'
  | 'linen'
  | 'grid'
  | 'halftone';

export type CardRadiusPreset = 'theme' | 'sharp' | 'rounded';

export type FramePresentation = 'flat' | 'tilt' | 'mat';

export type DecorMarkStyle =
  | 'theme'
  | 'none'
  | 'quote'
  | 'bar'
  | 'dot'
  | 'mac-dots'
  | 'sparkle'
  | 'bracket';

export type CardElevation = 'soft' | 'flat' | 'deep';

export type VerticalAlign = 'top' | 'center' | 'bottom';

export type SlideNumberStyle = 'padded' | 'compact' | 'dots' | 'none';

export type OrderedListStyle = 'underline' | 'editorial' | 'pill' | 'outline';

export type InlineImageLayout = 'contain' | 'wide' | 'card' | 'grid';

export type ExportFormat = 'png' | 'jpeg' | 'webp';

export type PhotoMode = 'none' | 'top' | 'polaroid' | 'backdrop' | 'cinema-sub';

export type PhotoFilterKind = 'none' | 'atkinson' | 'floyd' | 'risograph';

export type SealStyle = 'zhuwen' | 'baiwen';

export type QrCodeMode = 'text' | 'image';

export type QrCodePlacement = 'last-slide' | 'all-slides';

export interface QrCodeConfig {
  enabled: boolean;
  mode: QrCodeMode;
  content: string;
  caption: string;
  placement: QrCodePlacement;
}

export interface AuthorProfile {
  enabled: boolean;
  name: string;
  handle: string;
  showDate: boolean;
  customDate?: string;
  showReadingMeta: boolean;
  sealText: string;
  sealStyle: SealStyle;
}

export interface SavedLook {
  id: string;
  name: string;
  createdAt: number;
  themeId: PosterThemeId;
  fontId: string;
  ratioId: PosterRatioId;
  background: PosterBackground;
  highlightStyle: HighlightStyle;
  lightOverlay: LightOverlayKind;
  paddingPreset: PaddingPreset;
  align: PosterTypography['align'];
  dropCap: boolean;
  accentOverride?: string;
  inkOverride?: string;
  decorMarkStyle?: DecorMarkStyle;
  cardSurface?: CardSurfaceStyle;
  cardElevation?: CardElevation;
  verticalAlign?: VerticalAlign;
  slideNumberStyle?: SlideNumberStyle;
  orderedListStyle?: OrderedListStyle;
  latinFontId?: LatinFontId;
  seriesDnaLock?: boolean;
  stampBadge?: string;
  sketchStyle?: boolean;
  photoFilter?: PhotoFilterKind;
  photoAspectRatio?: number;
  inlineImageAspectRatio?: number;
  paperStack?: boolean;
  bookmarkRibbon?: boolean;
  watermarkGlyph?: boolean;
  paperTexture?: PaperTextureKind;
  cardRadius?: CardRadiusPreset;
  framePresentation?: FramePresentation;
}

export interface PosterSlide {
  index: number;
  total: number;
  text: string;
  isCover: boolean;
}

export interface PosterRenderOptions {
  backgroundOverride?: ResolvedBackground | null;
  author?: AuthorProfile;
  avatarImage?: HTMLImageElement | null;
  photoImage?: HTMLImageElement | null;
  photoMode?: PhotoMode;
  inlineImages?: Record<string, HTMLImageElement | null>;
  qrCode?: QrCodeConfig;
  qrImage?: HTMLImageElement | null;
  slideMeta?: { index: number; total: number; isCover?: boolean };
  transparentCard?: boolean;
  skipElementId?: string | null;
  /** Available fonts list for resolving per-element fontId overrides */
  fonts?: PosterFont[];
}

export interface SolidBackgroundPreset {
  id: string;
  name: string;
  color: string;
}

export interface GradientBackgroundPreset {
  id: string;
  name: string;
  from: string;
  via?: string;
  to: string;
  angle: number;
}

export interface PosterBackground {
  mode: BackgroundMode;
  presetId?: string;
  solidColor: string;
  gradientFrom: string;
  gradientVia?: string;
  gradientTo: string;
  gradientAngle: number;
}

export type ResolvedBackground =
  | { kind: 'solid'; color: string }
  | { kind: 'gradient'; from: string; via?: string; to: string; angle: number }
  | { kind: 'mesh'; bg: string; meshColors: [string, string, string]; dark?: boolean }
  | { kind: 'scene'; presetId: SceneBackgroundId; bg: string; dark?: boolean }
  | {
      kind: 'silk';
      colorA: string;
      colorB: string;
      colorC: string;
      dark: boolean;
      seed: number;
    };

export type PosterLayoutKind =
  | 'pure-canvas'
  | 'gallery'
  | 'swiss'
  | 'obsidian'
  | 'monolith'
  | 'bookpage'
  | 'washi'
  | 'tategaki'
  | 'letterpress'
  | 'notebook'
  | 'broadsheet'
  | 'aurora-dawn'
  | 'aurora-mist'
  | 'aurora-night'
  | 'sunset-silk'
  | 'apple-note'
  | 'polaroid'
  | 'klein'
  | 'vermilion'
  | 'cinema'
  | 'forest'
  | 'calendar'
  | 'ticket'
  | 'placard'
  | 'vinyl'
  | 'chat'
  | 'terminal'
  | 'magazine-cover'
  | 'swiss-poster'
  | 'acid-zine'
  | 'receipt-memo'
  | 'museum-gold'
  | 'spotlight-card';

export type PosterThemeId = PosterLayoutKind;

export type FontCategory = 'lxgw' | 'sourcehan' | 'editorial' | 'modern' | 'custom';

export interface AmbientGradientPreset {
  id: string;
  name: string;
  bg: string;
  meshColors: [string, string, string];
  dark?: boolean;
}

export type PosterFontSource =
  | { cssUrls: string[]; family?: string; timeoutMs?: number }
  | { fontUrl: string; family?: string };

export interface PosterFont {
  id: string;
  name: string;
  enName: string;
  family: string;
  category: FontCategory;
  weight: number;
  boldWeight?: number;
  sources?: PosterFontSource[];
  sans?: boolean;
  tag: string;
  description: string;
  isCustom?: boolean;
  /** True when a local offline subset/full WOFF2 is bundled inside Joka.app */
  bundledOffline?: boolean;
}

export interface PosterRatio {
  id: PosterRatioId;
  name: string;
  platformHint: string;
  width: number;
  height: number | null;
  minHeight: number;
}

export interface PosterTheme {
  id: PosterThemeId;
  name: string;
  styleTag: string;
  category: ThemeCategory;
  layout: PosterLayoutKind;
  description: string;
  bg: string;
  bg2?: string;
  surface?: string;
  ink: string;
  soft: string;
  muted: string;
  accent: string;
  rule: string;
  highlightBg: string;
  highlightTextColor?: string;
  dark?: boolean;
  isVertical?: boolean;
  supportsAmbientOverride?: boolean;
  meshColors?: [string, string, string];
}

export type CanvasElementKind = 'sticker' | 'icon' | 'shape' | 'decor' | 'text' | 'drawing' | 'image';
export type CanvasElementColorMode = 'theme-accent' | 'theme-ink' | 'custom';
export type CanvasElementLayer = 'front' | 'behind';
export type FloatingImageFrameStyle = 'rounded' | 'shadow' | 'polaroid' | 'circle' | 'arch' | 'clean';
export type FloatingTextBoxBg = 'none' | 'glass' | 'card' | 'dark';

export interface FloatingTextBox {
  /** Normalized center X (0.1..0.9) on logical canvas */
  x: number;
  /** Normalized center Y (0.08..0.92) on logical canvas */
  y: number;
  /** Normalized width (0.22..0.94) of logical canvas width */
  w: number;
  /** Normalized height (0.1..0.92) of logical canvas height */
  h: number;
  /** Per-box font scale multiplier (0.45..2.4, default 1) */
  scale?: number;
  /** Optional floating card backdrop behind text */
  bgStyle?: FloatingTextBoxBg;
}

export interface CanvasElement {
  id: string;
  kind: CanvasElementKind;
  assetId: string;
  label: string;
  svgBody: string;
  viewBox: string;
  /** Optional editable text content for kind === 'text' (freeform or artistic floating text) */
  textContent?: string;
  textPresetId?: string;
  /** Per-element font ID override (from POSTER_FONTS / customFonts) for freeform text */
  fontId?: string;
  /** Font size in logical canvas px (16..180) for freeform text */
  fontSize?: number;
  /** Font weight for freeform text */
  fontWeight?: 'normal' | 'bold';
  /** Italic toggle for freeform text */
  fontItalic?: boolean;
  /** Horizontal alignment inside freeform text box */
  textAlign?: 'left' | 'center' | 'right';
  /** Line height multiplier (1.1..2.0) for freeform text */
  lineHeight?: number;
  /** Optional em letter-spacing for freeform text (matches PosterTypography.letterSpacing) */
  letterSpacing?: number;
  /** Optional explicit normalized card height (0.08..0.92 of canvas height) for freeform text cards */
  boxHeight?: number;
  /** Optional subtle card/pill background behind freeform text */
  textBgStyle?: 'none' | 'glass' | 'light' | 'dark' | 'accent';
  /** Optional image source (inline image ref or data URL) for kind === 'image' (Word-style floating photo) */
  imageSrc?: string;
  /** Natural aspect ratio (w/h) of floating image for '原图' snapping */
  naturalAspect?: number;
  /** Visual framing style for floating images */
  frameStyle?: FloatingImageFrameStyle;
  /** Z-order relative to body text: 'front' (浮于文字上方) or 'behind' (衬于文字下方) */
  layer?: CanvasElementLayer;
  /** Keynote-style object lock: prevents accidental drags/deletes on canvas until unlocked in Layers */
  locked?: boolean;
  /** Horizontal mirror flip for images, stickers, icons, shapes, decor, and drawings */
  flipX?: boolean;
  /** 0-based slide index this element belongs to (undefined = slide 0 for backwards compatibility) */
  slideIndex?: number;
  /** Normalized center X (0..1) on logical canvas */
  x: number;
  /** Normalized center Y (0..1) on logical canvas */
  y: number;
  /** Normalized width relative to logical canvas width (0.04..0.85) */
  size: number;
  /** Width / height aspect ratio */
  aspect: number;
  /** Rotation in degrees (-180..180) */
  rotation: number;
  /** Opacity (0.1..1) */
  opacity: number;
  colorMode: CanvasElementColorMode;
  customColor?: string;
}

export interface SlidePhotoConfig {
  /** Image ref ('joka-img://...') or legacy sentinel '__legacy_photo__' */
  src: string;
  mode: PhotoMode;
  aspectRatio?: number;
  focalX?: number;
  focalY?: number;
  filter?: PhotoFilterKind;
}

export interface SlideTypographyOverride {
  fontScale?: number;
  lineHeight?: number;
  letterSpacing?: number;
  align?: PosterTypography['align'];
  verticalAlign?: VerticalAlign;
  paddingPreset?: PaddingPreset;
  dropCap?: boolean;
  /** null explicitly clears an inherited global textBox on this slide; undefined inherits */
  textBox?: FloatingTextBox | null;
  /** null explicitly clears an inherited global inlineImageAspectRatio on this slide */
  inlineImageAspectRatio?: number | null;
  imageRowMode?: 'adaptive' | 'equal';
}

export interface PosterInput {
  text: string;
  attribution: string;
  kicker: string;
  sourceUrl?: string;
  elements?: CanvasElement[];
  /** Per-slide hero/backdrop photo configs keyed by 0-based slide index */
  slidePhotos?: Record<number, SlidePhotoConfig>;
}

export interface PosterTypography {
  fontScale: number;
  lineHeight: number;
  letterSpacing: number;
  align: 'theme' | 'left' | 'center';
  paddingPreset: PaddingPreset;
  ambientGradientId: string;
  background: PosterBackground;
  lightOverlay: LightOverlayKind;
  highlightStyle: HighlightStyle;
  accentOverride: string;
  inkOverride: string;
  decorMarkStyle: DecorMarkStyle;
  cardSurface: CardSurfaceStyle;
  cardElevation: CardElevation;
  verticalAlign: VerticalAlign;
  slideNumberStyle: SlideNumberStyle;
  orderedListStyle: OrderedListStyle;
  latinFontId: LatinFontId;
  seriesDnaLock: boolean;
  stampBadge: string;
  sketchStyle: boolean;
  photoFilter: PhotoFilterKind;
  photoAspectRatio?: number;
  inlineImageAspectRatio?: number;
  photoFocalX?: number;
  photoFocalY?: number;
  imageRowMode?: 'adaptive' | 'equal';
  /** Optional Word/Canva-style floating text box override (undefined = classic template layout) */
  textBox?: FloatingTextBox;
  /** Optional custom logical canvas dimensions when ratioId === 'custom' */
  customSize?: CustomCanvasSize;
  paperTexture: PaperTextureKind;
  cardRadius: CardRadiusPreset;
  framePresentation: FramePresentation;
  paperStack: boolean;
  bookmarkRibbon: boolean;
  watermarkGlyph: boolean;
  dropCap: boolean;
  carouselMode: boolean;
  exportFormat: ExportFormat;
  transparentCard: boolean;
  panguSpacing: boolean;
  showAttribution: boolean;
  showKicker: boolean;
  showDecorMark: boolean;
  exportScale: 1 | 2;
}

export interface DraftPayload {
  id: string;
  input: PosterInput;
  createdAt: number;
}

export interface AtmospherePreset {
  id: string;
  name: string;
  hint: string;
  lightOverlay: LightOverlayKind;
  paperTexture: PaperTextureKind;
  cardSurface: CardSurfaceStyle;
  highlightStyle: HighlightStyle;
  cardElevation: CardElevation;
}

export interface UserPrefs {
  enabled: boolean;
  themeId: PosterThemeId;
  fontId: string;
  ratioId: PosterRatioId;
  typography: PosterTypography;
  author: AuthorProfile;
  qrCode: QrCodeConfig;
  showSelectionPill: boolean;
  recentThemes?: PosterThemeId[];
  slideFontOverrides?: Record<number, string>;
  slideOverrides?: Record<number, SlideTypographyOverride>;
}

export interface LayoutBlockRect {
  y: number;
  height: number;
  type: string;
}

export interface CanvasRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface InteractiveInlineImageRect extends CanvasRect {
  src: string;
  index: number;
  rowGroup?: number;
  rowLength?: number;
  rowIndex?: number;
  rowRect?: CanvasRect;
}

export interface InteractiveOverlayRects {
  logicalWidth: number;
  logicalHeight: number;
  photoRect?: CanvasRect;
  inlineImages: InteractiveInlineImageRect[];
  textRect: CanvasRect;
  effectiveFontSize: number;
  centerAlign: boolean;
  isDarkSurface: boolean;
  surfaceBg: string;
  inkColor: string;
}

export interface RenderResult {
  canvas: HTMLCanvasElement;
  logicalWidth: number;
  logicalHeight: number;
  pixelWidth: number;
  pixelHeight: number;
  truncated: boolean;
  effectiveFontSize: number;
  layoutBlocks?: LayoutBlockRect[];
  interactiveRects?: InteractiveOverlayRects;
}
