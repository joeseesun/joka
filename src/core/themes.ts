/**
 * [INPUT]: depends on AuthorProfile, PosterBackground, PosterInput, PosterRatio, PosterTheme, PosterThemeId, PosterTypography, QrCodeConfig, ResolvedBackground, ThemeCategory, UserPrefs from ./types, normalizeHex from ./color, and presets from ./palettes
 * [OUTPUT]: exports THEME_CATEGORIES, FEATURED_THEME_IDS, POSTER_RATIOS, POSTER_THEMES, DEFAULT_BACKGROUND, DEFAULT_AUTHOR, DEFAULT_QR_CODE, DEFAULT_TYPOGRAPHY, DEFAULT_PREFS, SAMPLE_POSTER_INPUT, resolvePosterBackground, and re-exports AMBIENT_GRADIENTS, SOLID_BACKGROUNDS, GRADIENT_BACKGROUNDS, ACCENT_PRESETS, INK_PRESETS, ATMOSPHERE_PRESETS
 * [POS]: curated 32-theme aesthetic system and pure-text defaults inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  AuthorProfile,
  CustomCanvasSize,
  PosterBackground,
  PosterInput,
  PosterRatio,
  PosterRatioId,
  PosterTheme,
  PosterThemeId,
  PosterTypography,
  QrCodeConfig,
  ResolvedBackground,
  ThemeCategory,
  UserPrefs,
} from './types';
import { normalizeHex } from './color';
import { SILK_BACKGROUNDS } from './silkBackdrop';
import {
  AMBIENT_GRADIENTS,
  GRADIENT_BACKGROUNDS,
  SCENE_BACKGROUNDS,
  SOLID_BACKGROUNDS,
} from './palettes';

export {
  ACCENT_PRESETS,
  AMBIENT_GRADIENTS,
  ATMOSPHERE_PRESETS,
  GRADIENT_BACKGROUNDS,
  INK_PRESETS,
  SCENE_BACKGROUNDS,
  SOLID_BACKGROUNDS,
} from './palettes';

export const THEME_CATEGORIES: { id: ThemeCategory; label: string }[] = [
  { id: 'minimal', label: '极简画廊' },
  { id: 'literary', label: '书摘纸感' },
  { id: 'aurora', label: '弥散流光' },
  { id: 'social', label: '社交爆款' },
  { id: 'mood', label: '暗调电影' },
];

export const FEATURED_THEME_IDS: PosterThemeId[] = [
  'pure-canvas',
  'gallery',
  'magazine-cover',
  'calendar',
  'swiss-poster',
  'acid-zine',
  'receipt-memo',
  'museum-gold',
];

export const POSTER_RATIOS: PosterRatio[] = [
  {
    id: '3:4',
    name: '3:4 竖版',
    platformHint: '小红书 / 微信',
    width: 1080,
    height: 1440,
    minHeight: 1440,
  },
  {
    id: '4:5',
    name: '4:5 经典',
    platformHint: 'Ins / 豆瓣',
    width: 1080,
    height: 1350,
    minHeight: 1350,
  },
  {
    id: '1:1',
    name: '1:1 方图',
    platformHint: 'X / 朋友圈',
    width: 1080,
    height: 1080,
    minHeight: 1080,
  },
  {
    id: '16:9',
    name: '16:9 横图',
    platformHint: 'X / 公众号头图',
    width: 1600,
    height: 900,
    minHeight: 900,
  },
  {
    id: 'auto',
    name: '自适应长图',
    platformHint: '长文摘录不截断',
    width: 1080,
    height: null,
    minHeight: 1350,
  },
];

export const CUSTOM_RATIO_PRESETS: Array<{
  id: string;
  label: string;
  hint: string;
  width: number;
  height: number;
}> = [
  { id: '9:16', label: '9:16', hint: '竖屏/抖音', width: 1080, height: 1920 },
  { id: '2.35:1', label: '2.35:1', hint: '公众号头图', width: 1800, height: 766 },
  { id: '5:2', label: '5:2', hint: '概念宽幅', width: 1600, height: 640 },
  { id: '3:2', label: '3:2', hint: '相机横图', width: 1500, height: 1000 },
  { id: '4:3', label: '4:3', hint: '幻灯片', width: 1440, height: 1080 },
  { id: 'og', label: '1.91:1', hint: 'OG 分享卡', width: 1200, height: 630 },
];

export const DEFAULT_CUSTOM_CANVAS_SIZE: CustomCanvasSize = {
  width: 1200,
  height: 900,
};

export function clampCustomCanvasSize(size?: Partial<CustomCanvasSize>): CustomCanvasSize {
  const rawW = typeof size?.width === 'number' && Number.isFinite(size.width) ? size.width : DEFAULT_CUSTOM_CANVAS_SIZE.width;
  const rawH = typeof size?.height === 'number' && Number.isFinite(size.height) ? size.height : DEFAULT_CUSTOM_CANVAS_SIZE.height;
  return {
    width: Math.round(Math.max(480, Math.min(2400, rawW))),
    height: Math.round(Math.max(320, Math.min(2400, rawH))),
  };
}

export function resolvePosterRatio(
  ratioId: PosterRatioId,
  customSize?: CustomCanvasSize,
): PosterRatio {
  if (ratioId === 'custom') {
    const safe = clampCustomCanvasSize(customSize);
    return {
      id: 'custom',
      name: `自定义 ${safe.width}×${safe.height}`,
      platformHint: `${safe.width}×${safe.height}`,
      width: safe.width,
      height: safe.height,
      minHeight: safe.height,
    };
  }
  return POSTER_RATIOS.find((r) => r.id === ratioId) ?? POSTER_RATIOS[0]!;
}

export const POSTER_THEMES: PosterTheme[] = [
  // --- 极简画廊 (Minimal & Editorial Grid) ---
  {
    id: 'pure-canvas',
    name: '纯净画布',
    styleTag: '无框自由',
    category: 'minimal',
    layout: 'pure-canvas',
    description: '零边框、零装饰的纯净通栏画布，适合自由拖放浮动图片、文字框、艺术字与贴纸做海报',
    bg: '#FFFFFF',
    ink: '#181426',
    soft: '#57506E',
    muted: '#948EA8',
    accent: '#7C3AED',
    rule: '#ECE9F5',
    highlightBg: 'rgba(124, 58, 237, 0.16)',
    supportsAmbientOverride: true,
  },
  {
    id: 'gallery',
    name: '美术馆',
    styleTag: '极简留白',
    category: 'minimal',
    layout: 'gallery',
    description: '冷暖平衡的画廊白卡，靠极致的边距、微细框线与克制留白取胜',
    bg: '#F7F6F2',
    surface: '#FFFFFF',
    ink: '#141413',
    soft: '#52524E',
    muted: '#9A9993',
    accent: '#C94A29',
    rule: '#E7E4DC',
    highlightBg: 'rgba(250, 204, 21, 0.34)',
    supportsAmbientOverride: true,
  },
  {
    id: 'swiss',
    name: '瑞士网格',
    styleTag: '国际主义',
    category: 'minimal',
    layout: 'swiss',
    description: '精密网格线、四角准星与国际主义红标，理性建筑秩序感',
    bg: '#F2F0EB',
    ink: '#111111',
    soft: '#444444',
    muted: '#888681',
    accent: '#E12D1B',
    rule: '#D8D4CA',
    highlightBg: 'rgba(225, 45, 27, 0.14)',
  },
  {
    id: 'obsidian',
    name: '黑曜聚光',
    styleTag: '深邃极简',
    category: 'minimal',
    layout: 'obsidian',
    description: '深炭黑底辅以顶部柔光暗角，适合夜间思辨与冷静锐评',
    bg: '#0E0F12',
    bg2: '#17191F',
    ink: '#F3F2EE',
    soft: '#A7A9B0',
    muted: '#666973',
    accent: '#E2A856',
    rule: '#262933',
    highlightBg: 'rgba(226, 168, 86, 0.24)',
    dark: true,
  },
  {
    id: 'monolith',
    name: '黑金大字',
    styleTag: '强对比宣言',
    category: 'minimal',
    layout: 'monolith',
    description: '高张力纯黑底配酸性荧光黄反白高亮，在信息流中一眼抓人',
    bg: '#0A0A0B',
    ink: '#FAFAFA',
    soft: '#A1A1AA',
    muted: '#52525B',
    accent: '#D9F93B',
    rule: '#27272A',
    highlightBg: '#D9F93B',
    highlightTextColor: '#0A0A0B',
    dark: true,
  },

  // --- 书摘纸感 (Literary & Paper Tactility) ---
  {
    id: 'bookpage',
    name: '精装书页',
    styleTag: '书脊光影',
    category: 'literary',
    layout: 'bookpage',
    description: '象牙棉纸底叠加左侧真实书脊折痕光影，如翻开实体精装书',
    bg: '#FBF7EE',
    ink: '#211E1A',
    soft: '#5E564C',
    muted: '#9A8F82',
    accent: '#9E3B24',
    rule: '#E6DEC9',
    highlightBg: 'rgba(245, 158, 11, 0.24)',
  },
  {
    id: 'washi',
    name: '和纸墨韵',
    styleTag: '东方宣纸',
    category: 'literary',
    layout: 'washi',
    description: '素雅和纸纹理配角落淡墨晕染与无字朱砂印框，留白清雅',
    bg: '#F4F0E6',
    ink: '#1C1B18',
    soft: '#59544B',
    muted: '#8E887C',
    accent: '#B73522',
    rule: '#DDD5C4',
    highlightBg: 'rgba(183, 53, 34, 0.14)',
  },
  {
    id: 'tategaki',
    name: '古籍竖排',
    styleTag: '右起直书',
    category: 'literary',
    layout: 'tategaki',
    description: '传统右至左竖排配雅致朱丝栏行线，诗词书摘格调独绝',
    bg: '#F7F3E9',
    ink: '#1E1B18',
    soft: '#5A5247',
    muted: '#948B7E',
    accent: '#A93226',
    rule: '#DFD6C3',
    highlightBg: 'rgba(169, 50, 38, 0.14)',
    isVertical: true,
  },
  {
    id: 'letterpress',
    name: '活版棉纸',
    styleTag: '凹凸压痕',
    category: 'literary',
    layout: 'letterpress',
    description: '厚重暖灰棉纸搭配内嵌压痕边框与微透引号，复刻手工活版',
    bg: '#EDE6D8',
    ink: '#29241F',
    soft: '#5E554B',
    muted: '#8F8476',
    accent: '#8D4329',
    rule: '#D2C7B4',
    highlightBg: 'rgba(141, 67, 41, 0.18)',
  },
  {
    id: 'notebook',
    name: '建筑手账',
    styleTag: '微点格纹',
    category: 'literary',
    layout: 'notebook',
    description: '建筑师点阵笔记本底纹与浅蓝钢笔墨意，思考记录极佳质感',
    bg: '#F8F7F2',
    ink: '#1E242B',
    soft: '#525E6B',
    muted: '#8C96A1',
    accent: '#2F5D8A',
    rule: '#DCE2E8',
    highlightBg: 'rgba(56, 189, 248, 0.24)',
  },
  {
    id: 'broadsheet',
    name: '人文报刊',
    styleTag: '双线社论',
    category: 'literary',
    layout: 'broadsheet',
    description: '经典报刊双粗细分割线配报头留白，长短观点皆显分量',
    bg: '#F5F2EB',
    ink: '#171717',
    soft: '#4A4A48',
    muted: '#858580',
    accent: '#8C2D19',
    rule: '#CFC9BC',
    highlightBg: 'rgba(217, 119, 6, 0.2)',
  },

  // --- 弥散流光 (Aurora & Mesh Glass) ---
  {
    id: 'aurora-dawn',
    name: '晨曦玻璃',
    styleTag: '暖杏弥散',
    category: 'aurora',
    layout: 'aurora-dawn',
    description: '暖杏粉紫多维弥散光晕承托悬浮磨砂白卡，小红书高赞模板',
    bg: '#F4EAE6',
    surface: 'rgba(255, 255, 255, 0.92)',
    ink: '#19181A',
    soft: '#57535E',
    muted: '#96909D',
    accent: '#C24E3A',
    rule: 'rgba(25, 24, 26, 0.08)',
    highlightBg: 'rgba(251, 146, 60, 0.26)',
    supportsAmbientOverride: true,
    meshColors: ['#F9D5C5', '#E9D8FD', '#FCE7C8'],
  },
  {
    id: 'aurora-mist',
    name: '苍蓝极光',
    styleTag: '清透玻璃',
    category: 'aurora',
    layout: 'aurora-mist',
    description: '冰川蓝与薄荷青柔光渐变映衬通透白卡，科技与方法论首选',
    bg: '#E8EFF7',
    surface: 'rgba(255, 255, 255, 0.93)',
    ink: '#111827',
    soft: '#475569',
    muted: '#94A3B8',
    accent: '#2563EB',
    rule: 'rgba(15, 23, 42, 0.08)',
    highlightBg: 'rgba(96, 165, 250, 0.28)',
    supportsAmbientOverride: true,
    meshColors: ['#C7E0FF', '#CCFBF1', '#E0E7FF'],
  },
  {
    id: 'aurora-night',
    name: '夜幕流光',
    styleTag: '暗黑玻璃',
    category: 'aurora',
    layout: 'aurora-night',
    description: 'Linear 风格暗夜极光背板叠加深色毛玻璃卡，高级科技感爆棚',
    bg: '#0B0D14',
    surface: 'rgba(20, 23, 34, 0.86)',
    ink: '#F8FAFC',
    soft: '#CBD5E1',
    muted: '#64748B',
    accent: '#818CF8',
    rule: 'rgba(255, 255, 255, 0.11)',
    highlightBg: 'rgba(129, 140, 248, 0.34)',
    dark: true,
    supportsAmbientOverride: true,
    meshColors: ['#312E81', '#1E3A5F', '#4C1D95'],
  },
  {
    id: 'sunset-silk',
    name: '落日丝绒',
    styleTag: '全幅渐变',
    category: 'aurora',
    layout: 'sunset-silk',
    description: '无框全幅暖霞丝绒质感搭配沉稳深墨文字，温柔又有情绪张力',
    bg: '#F7DDD2',
    bg2: '#F2C7BA',
    ink: '#231615',
    soft: '#5D403D',
    muted: '#8E6D68',
    accent: '#A83228',
    rule: 'rgba(35, 22, 21, 0.13)',
    highlightBg: 'rgba(255, 255, 255, 0.56)',
    meshColors: ['#FDE2C8', '#F6BDCC', '#E8C5E5'],
  },

  // --- 社交爆款 (Social Icons & Bold Solids) ---
  {
    id: 'apple-note',
    name: '极简备忘',
    styleTag: '纸感便签',
    category: 'social',
    layout: 'apple-note',
    description: '仿精巧纸张备忘录卡片，顶部微黄饰条，真实分享感拉满',
    bg: '#EAE7E0',
    surface: '#FFFFFF',
    ink: '#1C1C1E',
    soft: '#48484A',
    muted: '#8E8E93',
    accent: '#E0A800',
    rule: '#E5E5EA',
    highlightBg: 'rgba(255, 214, 10, 0.36)',
    supportsAmbientOverride: true,
  },
  {
    id: 'polaroid',
    name: '画框留白',
    styleTag: '拍立得风',
    category: 'social',
    layout: 'polaroid',
    description: '宽厚画框外围包裹燕麦内嵌画布，底部大片呼吸留白如珍藏相片',
    bg: '#EFECE6',
    surface: '#FFFFFF',
    ink: '#1F1E1C',
    soft: '#5C5A55',
    muted: '#9E9B93',
    accent: '#B45309',
    rule: '#E4E0D8',
    highlightBg: 'rgba(245, 158, 11, 0.25)',
    supportsAmbientOverride: true,
  },
  {
    id: 'klein',
    name: '克莱因蓝',
    styleTag: '艺术饱和',
    category: 'social',
    layout: 'klein',
    description: '经典国际克莱因蓝配纯净象牙白字，视觉穿透力极强',
    bg: '#002FA7',
    bg2: '#002282',
    ink: '#F8FAFF',
    soft: '#C7D6FF',
    muted: '#85A3F2',
    accent: '#FDE047',
    rule: 'rgba(255, 255, 255, 0.2)',
    highlightBg: 'rgba(253, 224, 71, 0.28)',
    dark: true,
  },
  {
    id: 'vermilion',
    name: '朱砂漆红',
    styleTag: '东方赤金',
    category: 'social',
    layout: 'vermilion',
    description: '深润故宫朱砂红底搭配淡金细框与米白文字，节日/金句自带贵气',
    bg: '#8C2318',
    bg2: '#6E1810',
    ink: '#FAF3E8',
    soft: '#E5CBB8',
    muted: '#B89485',
    accent: '#E2B86B',
    rule: 'rgba(226, 184, 107, 0.28)',
    highlightBg: 'rgba(226, 184, 107, 0.24)',
    dark: true,
  },

  // --- 暗调电影 (Cinematic & Atmospheric Mood) ---
  {
    id: 'cinema',
    name: '胶片银幕',
    styleTag: '35mm 电影',
    category: 'mood',
    layout: 'cinema',
    description: '上下电影遮幅、胶片颗粒暗角与居中字幕排印，如截取一段银幕独白',
    bg: '#131315',
    bg2: '#1D1B1A',
    ink: '#F2EDE2',
    soft: '#B7B0A4',
    muted: '#777168',
    accent: '#E5A93B',
    rule: '#2D2A27',
    highlightBg: 'rgba(229, 169, 59, 0.28)',
    dark: true,
  },
  {
    id: 'forest',
    name: '墨绿书房',
    styleTag: '英伦复古',
    category: 'mood',
    layout: 'forest',
    description: '深邃松烟墨绿配香槟黄铜双线边框，沉静古典如深夜书房',
    bg: '#14241D',
    bg2: '#0E1A15',
    ink: '#F2EFE6',
    soft: '#B4C4BA',
    muted: '#768B7F',
    accent: '#D4B475',
    rule: 'rgba(212, 180, 117, 0.28)',
    highlightBg: 'rgba(212, 180, 117, 0.24)',
    dark: true,
  },

  // --- 新增 3 款标志性收藏级样式 ---
  {
    id: 'calendar',
    name: '单向历',
    styleTag: '日历金句',
    category: 'social',
    layout: 'calendar',
    description: '复古撕页日历版式配硕大日期数字，把每一句摘录定格成今日宜忌',
    bg: '#EBE6DC',
    surface: '#FDFBF7',
    ink: '#181715',
    soft: '#55524C',
    muted: '#8E8A80',
    accent: '#B93822',
    rule: '#E3DDD1',
    highlightBg: 'rgba(185, 56, 34, 0.16)',
    supportsAmbientOverride: true,
  },
  {
    id: 'ticket',
    name: '文艺票根',
    styleTag: '影展票券',
    category: 'social',
    layout: 'ticket',
    description: '两侧半圆打孔撕口、虚线票根与几何条码，如一张值得珍藏的展演入场券',
    bg: '#E8E3D9',
    surface: '#FBF8F1',
    ink: '#1D1B18',
    soft: '#59544D',
    muted: '#8C867B',
    accent: '#C94A29',
    rule: '#DFD8C8',
    highlightBg: 'rgba(245, 158, 11, 0.24)',
    supportsAmbientOverride: true,
  },
  {
    id: 'placard',
    name: '美术馆展签',
    styleTag: '策展铭牌',
    category: 'minimal',
    layout: 'placard',
    description: 'MoMA 式展墙说明牌结构，极细编目框线与几何序列号，冷静克制显高级',
    bg: '#EDECE8',
    surface: '#FFFFFF',
    ink: '#121211',
    soft: '#4B4B48',
    muted: '#8B8A84',
    accent: '#18181B',
    rule: '#E4E2DC',
    highlightBg: 'rgba(24, 24, 27, 0.12)',
    supportsAmbientOverride: true,
  },
  {
    id: 'vinyl',
    name: '黑胶歌词',
    styleTag: '唱片封套',
    category: 'mood',
    layout: 'vinyl',
    description: '细密纹理黑胶唱片从哑光封套侧边探出，适合歌词、台词与深夜随想',
    bg: '#141316',
    surface: '#1C1B20',
    ink: '#F4F1EA',
    soft: '#B8B2A6',
    muted: '#7B766C',
    accent: '#E07A38',
    rule: 'rgba(255, 255, 255, 0.12)',
    highlightBg: 'rgba(224, 122, 56, 0.28)',
    dark: true,
    supportsAmbientOverride: true,
  },
  {
    id: 'chat',
    name: '思想气泡',
    styleTag: '独白对谈',
    category: 'social',
    layout: 'chat',
    description: '利落留白的苹果风对话气泡卡片，轻量直给，适合播客摘录与金句',
    bg: '#EAECEF',
    surface: '#FFFFFF',
    ink: '#16181D',
    soft: '#4D5562',
    muted: '#8E96A4',
    accent: '#2563EB',
    rule: '#E5E7EB',
    highlightBg: 'rgba(59, 130, 246, 0.18)',
    supportsAmbientOverride: true,
  },
  {
    id: 'terminal',
    name: '极客终端',
    styleTag: '代码笔记',
    category: 'minimal',
    layout: 'terminal',
    description: 'Linear / Ray.so 风格暗色终端窗口配极细边线，科技锐评与开发笔记首选',
    bg: '#0C0F16',
    surface: '#131722',
    ink: '#F1F5F9',
    soft: '#B6C2D2',
    muted: '#64748B',
    accent: '#38BDF8',
    rule: 'rgba(255, 255, 255, 0.11)',
    highlightBg: 'rgba(56, 189, 248, 0.25)',
    dark: true,
    supportsAmbientOverride: true,
  },

  // --- 新增 6 款高冲击力大刊 / 海报 / 典藏样式 ---
  {
    id: 'magazine-cover',
    name: '大刊封面',
    styleTag: '刊头社论',
    category: 'social',
    layout: 'magazine-cover',
    description: '高反差刊头色带配极细双线编目栏，自带杂志特刊质感，适合深度观察与书评',
    bg: '#EAE6DF',
    surface: '#FFFFFF',
    ink: '#121213',
    soft: '#4B4B50',
    muted: '#84848B',
    accent: '#C81E2B',
    rule: '#E3E0D8',
    highlightBg: 'rgba(200, 30, 43, 0.14)',
    supportsAmbientOverride: true,
  },
  {
    id: 'swiss-poster',
    name: '包豪斯海报',
    styleTag: '几何秩序',
    category: 'minimal',
    layout: 'swiss-poster',
    description: '非对称饱和色块配建筑网格结构线，冷静现代且极具设计冲击力',
    bg: '#E7E4DC',
    surface: '#FAF8F3',
    ink: '#131316',
    soft: '#49484C',
    muted: '#82807A',
    accent: '#0047AB',
    rule: '#DDD8CC',
    highlightBg: 'rgba(0, 71, 171, 0.16)',
    supportsAmbientOverride: true,
  },
  {
    id: 'acid-zine',
    name: '酸性刊物',
    styleTag: '街头潮流',
    category: 'social',
    layout: 'acid-zine',
    description: '硬核粗边框、偏移硬阴影配电光荧光顶栏，在小红书信息流里一眼抓睛',
    bg: '#E3E6EC',
    surface: '#14151A',
    ink: '#F4F4F6',
    soft: '#C5C8D4',
    muted: '#7B8094',
    accent: '#C6FF3D',
    rule: 'rgba(255, 255, 255, 0.14)',
    highlightBg: 'rgba(198, 255, 61, 0.28)',
    dark: true,
    supportsAmbientOverride: true,
  },
  {
    id: 'receipt-memo',
    name: '灵感小票',
    styleTag: '热敏票据',
    category: 'social',
    layout: 'receipt-memo',
    description: '物理锯齿撕边热敏小票配底部矢量条码，随手记灵感与清单一秒成片',
    bg: '#23252A',
    surface: '#FBF9F2',
    ink: '#1A1A1D',
    soft: '#4C4C52',
    muted: '#82828A',
    accent: '#D94E28',
    rule: '#DCD7CA',
    highlightBg: 'rgba(217, 78, 40, 0.16)',
    supportsAmbientOverride: true,
  },
  {
    id: 'museum-gold',
    name: '黑金典藏',
    styleTag: '私藏金句',
    category: 'mood',
    layout: 'museum-gold',
    description: '深邃曜石底配香槟鎏金双线框与几何菱形角徽，极具仪式感的收藏海报',
    bg: '#101012',
    bg2: '#171513',
    ink: '#F5F0E6',
    soft: '#C9C0B0',
    muted: '#8C8170',
    accent: '#DFB96E',
    rule: 'rgba(223, 185, 110, 0.34)',
    highlightBg: 'rgba(223, 185, 110, 0.25)',
    dark: true,
  },
  {
    id: 'spotlight-card',
    name: '苹果发布会',
    styleTag: 'Keynote 聚光',
    category: 'mood',
    layout: 'spotlight-card',
    description: '顶部舞台锥形聚光灯与磨砂曜石玻璃高光细边，天生适配科技与产品宣言',
    bg: '#08090D',
    surface: '#131620',
    ink: '#F8FAFC',
    soft: '#CBD5E1',
    muted: '#7E8BA3',
    accent: '#8B5CF6',
    rule: 'rgba(255, 255, 255, 0.12)',
    highlightBg: 'rgba(139, 92, 246, 0.30)',
    dark: true,
    supportsAmbientOverride: true,
  },
];

export const DEFAULT_BACKGROUND: PosterBackground = {
  mode: 'theme',
  solidColor: '#EFE7D8',
  gradientFrom: '#FDE2D4',
  gradientTo: '#E4D4F8',
  gradientAngle: 135,
};

export const DEFAULT_AUTHOR: AuthorProfile = {
  enabled: false,
  name: '',
  handle: '',
  showDate: true,
  showReadingMeta: false,
  sealText: '',
  sealStyle: 'zhuwen',
};

export const DEFAULT_TYPOGRAPHY: PosterTypography = {
  fontScale: 1.25,
  lineHeight: 2,
  letterSpacing: 0.5,
  align: 'theme',
  paddingPreset: 'normal',
  ambientGradientId: 'theme',
  background: DEFAULT_BACKGROUND,
  lightOverlay: 'none',
  highlightStyle: 'pill',
  accentOverride: '',
  inkOverride: '',
  decorMarkStyle: 'theme',
  cardSurface: 'theme',
  cardElevation: 'soft',
  verticalAlign: 'center',
  slideNumberStyle: 'padded',
  orderedListStyle: 'underline',
  latinFontId: 'auto',
  seriesDnaLock: true,
  stampBadge: '',
  sketchStyle: false,
  photoFilter: 'none',
  photoAspectRatio: undefined,
  inlineImageAspectRatio: undefined,
  photoFocalX: 0.5,
  photoFocalY: 0.5,
  imageRowMode: 'adaptive',
  paperTexture: 'auto',
  cardRadius: 'theme',
  framePresentation: 'flat',
  paperStack: false,
  bookmarkRibbon: false,
  watermarkGlyph: false,
  dropCap: false,
  carouselMode: false,
  exportFormat: 'png',
  transparentCard: false,
  panguSpacing: true,
  showAttribution: false,
  showKicker: false,
  showDecorMark: true,
  exportScale: 2,
};

export function resolvePosterBackground(
  typography: Pick<PosterTypography, 'background' | 'ambientGradientId'>,
): ResolvedBackground | null {
  const bg = typography.background;
  if (bg.mode === 'solid') {
    const preset = bg.presetId
      ? SOLID_BACKGROUNDS.find((s) => s.id === bg.presetId)
      : undefined;
    const color = preset?.color ?? normalizeHex(bg.solidColor) ?? DEFAULT_BACKGROUND.solidColor;
    return { kind: 'solid', color };
  }
  if (bg.mode === 'gradient') {
    const preset = bg.presetId
      ? GRADIENT_BACKGROUNDS.find((g) => g.id === bg.presetId)
      : undefined;
    if (preset) {
      return {
        kind: 'gradient',
        from: preset.from,
        via: preset.via,
        to: preset.to,
        angle: bg.gradientAngle ?? preset.angle,
      };
    }
    return {
      kind: 'gradient',
      from: normalizeHex(bg.gradientFrom) ?? DEFAULT_BACKGROUND.gradientFrom,
      via: bg.gradientVia ? normalizeHex(bg.gradientVia) ?? undefined : undefined,
      to: normalizeHex(bg.gradientTo) ?? DEFAULT_BACKGROUND.gradientTo,
      angle: Number.isFinite(bg.gradientAngle) ? bg.gradientAngle : 135,
    };
  }
  if (bg.mode === 'scene') {
    const scene = SCENE_BACKGROUNDS.find((s) => s.id === bg.presetId) ?? SCENE_BACKGROUNDS[0]!;
    return { kind: 'scene', presetId: scene.id, bg: scene.bg, dark: scene.dark };
  }
  if (bg.mode === 'silk') {
    const preset = bg.presetId
      ? SILK_BACKGROUNDS.find((s) => s.id === bg.presetId)
      : undefined;
    if (preset) {
      return {
        kind: 'silk',
        colorA: preset.colorA,
        colorB: preset.colorB,
        colorC: preset.colorC,
        dark: preset.dark,
        seed: preset.seed,
      };
    }
    const colorA = normalizeHex(bg.gradientFrom) ?? SILK_BACKGROUNDS[0]!.colorA;
    const colorB = normalizeHex(bg.gradientVia ?? bg.gradientTo) ?? SILK_BACKGROUNDS[0]!.colorB;
    const colorC = normalizeHex(bg.gradientTo) ?? SILK_BACKGROUNDS[0]!.colorC;
    const dark = (bg.gradientAngle ?? 0) % 2 === 1;
    return { kind: 'silk', colorA, colorB, colorC, dark, seed: 29 };
  }
  if (bg.mode === 'mesh') {
    const id = bg.presetId ?? typography.ambientGradientId;
    const mesh = AMBIENT_GRADIENTS.find((a) => a.id === id);
    if (mesh) {
      return {
        kind: 'mesh',
        bg: mesh.bg,
        meshColors: mesh.meshColors,
        dark: mesh.dark,
      };
    }
    return null;
  }

  if (typography.ambientGradientId && typography.ambientGradientId !== 'theme') {
    const legacy = AMBIENT_GRADIENTS.find((a) => a.id === typography.ambientGradientId);
    if (legacy) {
      return {
        kind: 'mesh',
        bg: legacy.bg,
        meshColors: legacy.meshColors,
        dark: legacy.dark,
      };
    }
  }
  return null;
}

export const DEFAULT_QR_CODE: QrCodeConfig = {
  enabled: false,
  mode: 'text',
  content: '',
  caption: '',
  placement: 'last-slide',
};

export const DEFAULT_PREFS: UserPrefs = {
  enabled: true,
  themeId: 'gallery',
  fontId: 'lxgw-wenkai',
  ratioId: '3:4',
  typography: DEFAULT_TYPOGRAPHY,
  author: DEFAULT_AUTHOR,
  qrCode: DEFAULT_QR_CODE,
  showSelectionPill: true,
  recentThemes: [],
  slideFontOverrides: {},
  slideOverrides: {},
};

export const SAMPLE_POSTER_INPUT: PosterInput = {
  text: '# 留白的秩序\n\n真正高级的排版，不是把页面填满，而是**懂得在恰当的地方留白**。\n\n文字本身有呼吸的节奏，==好的字体和行距能让读者在一瞥之间停下来==，记住那句真正打动他的话。',
  attribution: '',
  kicker: '',
};
