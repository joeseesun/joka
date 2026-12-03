/**
 * [INPUT]: depends on AmbientGradientPreset, AtmospherePreset, GradientBackgroundPreset, SolidBackgroundPreset from ./types
 * [OUTPUT]: exports AMBIENT_GRADIENTS, SOLID_BACKGROUNDS, GRADIENT_BACKGROUNDS, ACCENT_PRESETS, INK_PRESETS, and ATMOSPHERE_PRESETS
 * [POS]: background color palettes, ink presets, and orthogonal 1-click atmosphere presets inside core/, re-exported by themes.ts
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type {
  AmbientGradientPreset,
  AtmospherePreset,
  GradientBackgroundPreset,
  SceneBackgroundPreset,
  SolidBackgroundPreset,
} from './types';

export const SCENE_BACKGROUNDS: SceneBackgroundPreset[] = [
  { id: 'silk-wave', name: '丝绸流体', tag: '柔光丝缎', bg: '#F5F2F8', accent: '#A78BFA', accent2: '#F472B6' },
  { id: 'swiss-grid', name: '建筑蓝图', tag: '精密格线', bg: '#F6F5F0', accent: '#1D4ED8' },
  { id: 'topography', name: '等高地形', tag: '矿物石膏', bg: '#ECECE7', accent: '#3B4D42' },
  { id: 'sun-halo', name: '日蚀光环', tag: '黑金日珥', bg: '#0D0E12', accent: '#F59E0B', dark: true },
  { id: 'risograph-duo', name: '孔版双色', tag: '红蓝印刷', bg: '#F7F4EC', accent: '#2563EB', accent2: '#EA580C' },
  { id: 'botanical-shadow', name: '窗畔柔光', tag: '通透叶影', bg: '#F4F1EA', accent: '#FBBF24', accent2: '#41483C' },
  { id: 'cyber-horizon', name: '星际地平', tag: '暗夜穹顶', bg: '#090D18', accent: '#38BDF8', accent2: '#8B5CF6', dark: true },
  { id: 'ceramic-terrazzo', name: '美术馆水磨', tag: '陶砾碎石', bg: '#F3F1EC', accent: '#B48E72', accent2: '#748880' },
  { id: 'ink-mountain', name: '远山墨韵', tag: '宋式青绿', bg: '#F5F3EB', accent: '#485F58', accent2: '#647A72' },
  { id: 'prism-glass', name: '玻璃折光', tag: '长虹压纹', bg: '#EEF2FA', accent: '#94A3B8', accent2: '#E8F4F4' },
];

export const AMBIENT_GRADIENTS: AmbientGradientPreset[] = [
  {
    id: 'peach-aura',
    name: '晨曦桃霞',
    bg: '#F4EAE6',
    meshColors: ['#F9D5C5', '#E9D8FD', '#FCE7C8'],
  },
  {
    id: 'glacier-mist',
    name: '苍蓝冰川',
    bg: '#E8EFF7',
    meshColors: ['#C7E0FF', '#CCFBF1', '#E0E7FF'],
  },
  {
    id: 'lavender-fog',
    name: '薰衣草雾',
    bg: '#EFEBF8',
    meshColors: ['#DDD6FE', '#FBCFE8', '#E0F2FE'],
  },
  {
    id: 'mint-celadon',
    name: '薄荷青瓷',
    bg: '#EAF3EE',
    meshColors: ['#BBF7D0', '#E0F2FE', '#FEF3C7'],
  },
  {
    id: 'sunset-caramel',
    name: '落日焦糖',
    bg: '#F7E3D4',
    meshColors: ['#FDBA74', '#FDA4AF', '#FDE68A'],
  },
  {
    id: 'sage-stone',
    name: '莫兰迪绿',
    bg: '#E8ECE6',
    meshColors: ['#D1DFD2', '#E5DEC9', '#D6E2E8'],
  },
  {
    id: 'midnight-violet',
    name: '极夜紫电',
    bg: '#0B0D14',
    meshColors: ['#312E81', '#1E3A5F', '#4C1D95'],
    dark: true,
  },
  {
    id: 'warm-parchment',
    name: '温润宣白',
    bg: '#F3EFE6',
    meshColors: ['#EFE6D5', '#F7F4EC', '#E8DFCF'],
  },
];

export const SOLID_BACKGROUNDS: SolidBackgroundPreset[] = [
  { id: 'xuan-ivory', name: '宣纸米白', color: '#F7F4EC' },
  { id: 'warm-oat', name: '暖意燕麦', color: '#EFE7D8' },
  { id: 'mist-plaster', name: '雾灰石膏', color: '#E7E5E0' },
  { id: 'blush-sakura', name: '浅樱桃粉', color: '#F5E4E0' },
  { id: 'sage-leaf', name: '鼠尾草绿', color: '#E1EAE2' },
  { id: 'sky-mist', name: '晴空雾蓝', color: '#E1ECF6' },
  { id: 'terracotta-clay', name: '焦糖陶土', color: '#A6523B' },
  { id: 'moss-pine', name: '沉静苔绿', color: '#3D5245' },
  { id: 'klein-art', name: '克莱因蓝', color: '#002FA7' },
  { id: 'palace-vermilion', name: '故宫朱砂', color: '#8C2318' },
  { id: 'midnight-indigo', name: '午夜靛蓝', color: '#141D35' },
  { id: 'obsidian-charcoal', name: '黑曜炭黑', color: '#121316' },
];

export const GRADIENT_BACKGROUNDS: GradientBackgroundPreset[] = [
  { id: 'cream-dawn', name: '奶油晨曦', from: '#FFF6E8', via: '#FCE6D8', to: '#F5D5E0', angle: 135 },
  { id: 'peach-oolong', name: '蜜桃乌龙', from: '#FDE2D4', via: '#F8C6C8', to: '#E8C5E5', angle: 135 },
  { id: 'celadon-breeze', name: '青瓷微风', from: '#E2F3EC', via: '#DCEEF8', to: '#E4E2FA', angle: 135 },
  { id: 'nordic-sky', name: '北欧晴空', from: '#D9ECFF', to: '#EEF6FF', angle: 180 },
  { id: 'amber-honey', name: '琥珀蜜糖', from: '#FDE8C8', via: '#F8CF9C', to: '#F4B68C', angle: 150 },
  { id: 'minimal-silver', name: '极简银丝', from: '#F4F4F5', via: '#EAEAE6', to: '#DCDAD3', angle: 135 },
  { id: 'dusk-rose', name: '暮色玫瑰', from: '#5A2A48', via: '#8A3B54', to: '#C96D68', angle: 135 },
  { id: 'deep-ocean', name: '深海幽蓝', from: '#0F2027', via: '#203A43', to: '#2C5364', angle: 135 },
  { id: 'emerald-shadow', name: '翡翠暗影', from: '#0E241E', via: '#193D33', to: '#27594A', angle: 150 },
  { id: 'midnight-neon', name: '极夜霓虹', from: '#1A1438', via: '#2C2364', to: '#55297A', angle: 135 },
  { id: 'black-gold', name: '黑金流光', from: '#121215', via: '#221E18', to: '#3C3020', angle: 135 },
  { id: 'sunset-lava', name: '落日熔岩', from: '#2D142C', via: '#801336', to: '#C72C41', angle: 135 },
];

export const ACCENT_PRESETS: { id: string; name: string; color: string }[] = [
  { id: 'vermilion', name: '朱砂', color: '#C94A29' },
  { id: 'amber', name: '琥珀', color: '#C88A2E' },
  { id: 'klein', name: '克莱因', color: '#1D4ED8' },
  { id: 'pine', name: '松烟', color: '#2D6A4F' },
  { id: 'violet', name: '绛紫', color: '#7C3AED' },
  { id: 'ink', name: '墨黑', color: '#18181B' },
  { id: 'ivory', name: '象牙', color: '#F5F2EB' },
];

export const INK_PRESETS: { id: string; name: string; color: string }[] = [
  { id: 'ink-black', name: '墨黑', color: '#181426' },
  { id: 'warm-sepia', name: '暖褐', color: '#3B2E26' },
  { id: 'deep-indigo', name: '深靛', color: '#1E2942' },
  { id: 'deep-moss', name: '深苔', color: '#1F352B' },
  { id: 'ivory-white', name: '象牙白', color: '#F6F4EE' },
];

export const ATMOSPHERE_PRESETS: AtmospherePreset[] = [
  {
    id: 'default',
    name: '原版默认',
    hint: '还原版式出厂质感',
    lightOverlay: 'none',
    paperTexture: 'auto',
    cardSurface: 'theme',
    highlightStyle: 'pill',
    cardElevation: 'soft',
  },
  {
    id: 'sunlit',
    name: '午后光影',
    hint: '暖白棉纸 · 林间树影',
    lightOverlay: 'dappled',
    paperTexture: 'cotton',
    cardSurface: 'warm-paper',
    highlightStyle: 'half-band',
    cardElevation: 'soft',
  },
  {
    id: 'vintage',
    name: '复古纸感',
    hint: '亚麻折痕 · 下划线标注',
    lightOverlay: 'paper-fold',
    paperTexture: 'linen',
    cardSurface: 'warm-paper',
    highlightStyle: 'underline',
    cardElevation: 'soft',
  },
  {
    id: 'cinema',
    name: '胶片时刻',
    hint: '35mm 齿孔 · 日期印记',
    lightOverlay: 'film-date',
    paperTexture: 'auto',
    cardSurface: 'theme',
    highlightStyle: 'marker',
    cardElevation: 'deep',
  },
  {
    id: 'prism',
    name: '极光棱镜',
    hint: '网格纸 · 磨砂半透卡面',
    lightOverlay: 'prism',
    paperTexture: 'grid',
    cardSurface: 'frosted',
    highlightStyle: 'pill',
    cardElevation: 'deep',
  },
];
