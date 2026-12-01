/**
 * [INPUT]: depends on BackgroundMode and PosterThemeId from ../../src/core/types
 * [OUTPUT]: exports CURATED_INSPIRATIONS for Studio quick-dice theme & font shuffling
 * [POS]: curated cross-style inspiration pairs inside src/studio/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { BackgroundMode, PosterThemeId } from '../core/types';

export interface InspirationPair {
  themeId: PosterThemeId;
  fontId: string;
  bgMode?: BackgroundMode;
  presetId?: string;
}

export const CURATED_INSPIRATIONS: InspirationPair[] = [
  { themeId: 'gallery', fontId: 'lxgw-wenkai', bgMode: 'mesh', presetId: 'warm-parchment' },
  { themeId: 'calendar', fontId: 'lxgw-wenkai', bgMode: 'solid', presetId: 'warm-oat' },
  { themeId: 'ticket', fontId: 'kinghwa-oldsong', bgMode: 'mesh', presetId: 'warm-parchment' },
  { themeId: 'placard', fontId: 'noto-serif-sc', bgMode: 'gradient', presetId: 'minimal-silver' },
  { themeId: 'aurora-dawn', fontId: 'lxgw-bright', bgMode: 'mesh', presetId: 'peach-aura' },
  { themeId: 'bookpage', fontId: 'kinghwa-oldsong', bgMode: 'gradient', presetId: 'cream-dawn' },
  { themeId: 'aurora-night', fontId: 'noto-sans-sc', bgMode: 'mesh', presetId: 'midnight-violet' },
  { themeId: 'washi', fontId: 'zhuque-fangsong', bgMode: 'solid', presetId: 'sage-leaf' },
  { themeId: 'monolith', fontId: 'smiley-sans', bgMode: 'gradient', presetId: 'black-gold' },
  { themeId: 'tategaki', fontId: 'huiwen-mincho', bgMode: 'solid', presetId: 'xuan-ivory' },
  { themeId: 'swiss', fontId: 'noto-serif-sc', bgMode: 'gradient', presetId: 'minimal-silver' },
  { themeId: 'cinema', fontId: 'lxgw-zhisong', bgMode: 'gradient', presetId: 'deep-ocean' },
  { themeId: 'klein', fontId: 'tsanger-yuyang' },
  { themeId: 'forest', fontId: 'moon-stars-kai', bgMode: 'gradient', presetId: 'emerald-shadow' },
  { themeId: 'polaroid', fontId: 'lxgw-zhenkai', bgMode: 'mesh', presetId: 'sage-stone' },
];
