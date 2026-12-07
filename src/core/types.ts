/**
 * [INPUT]: none (standalone domain type definitions)
 * [OUTPUT]: exports PosterRatioId, ThemeCategory, PosterLayoutKind, PosterThemeId, PaddingPreset, BackgroundMode, LightOverlayKind, HighlightStyle, CardSurfaceStyle, PaperTextureKind, CardRadiusPreset, FramePresentation, DecorMarkStyle, CardElevation, VerticalAlign, SlideNumberStyle, ExportFormat, PhotoMode, SealStyle, QrCodeMode, QrCodePlacement, QrCodeConfig, AuthorProfile, SavedLook, PosterSlide, PosterRenderOptions, SolidBackgroundPreset, GradientBackgroundPreset, PosterBackground, ResolvedBackground, AmbientGradientPreset, FontCategory, PosterFontSource, PosterFont, PosterTheme, PosterRatio, PosterInput, PosterTypography, DraftPayload, UserPrefs, RenderResult
 * [POS]: foundational domain schema shared by core renderer, storage layer, and UI components
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

export type PosterRatioId = '3:4' | '4:5' | '1:1' | '16:9' | 'auto';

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

export interface PosterInput {
  text: string;
  attribution: string;
  kicker: string;
  sourceUrl?: string;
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
}

export interface LayoutBlockRect {
  y: number;
  height: number;
  type: string;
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
}
