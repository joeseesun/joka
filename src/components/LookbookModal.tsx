/**
 * [INPUT]: depends on core types/themes, logoMark from ../assets/logo.png, LookbookCard and its LookbookRecipe/LookbookRenderContext types
 * [OUTPUT]: exports LookbookModal frameless 8-card curation gallery (paging, apply, copy) and re-exports LookbookRecipe
 * [POS]: on-demand recipe comparison overlay inside components/. It owns the recipe table, paging and one shared render context; LookbookCard owns per-card font loading, idle-queued thumbnail rendering and 2x copy.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import logoMark from '../assets/logo.png';
import type {
  AuthorProfile,
  PhotoMode,
  PosterFont,
  PosterInput,
  PosterRatio,
  PosterTypography,
  QrCodeConfig,
} from '../core/types';
import { DEFAULT_BACKGROUND } from '../core/themes';
import {
  LookbookCard,
  type LookbookRecipe,
  type LookbookRenderContext,
} from './LookbookCard';

export type { LookbookRecipe } from './LookbookCard';

const LOOKBOOK_RECIPES: LookbookRecipe[] = [
  {
    id: 'afternoon-blinds',
    title: '午后百叶窗书摘',
    tag: '美术馆 × 百叶窗',
    themeId: 'gallery',
    fontId: 'lxgw-wenkai',
    background: { ...DEFAULT_BACKGROUND, mode: 'mesh', presetId: 'warm-parchment' },
    lightOverlay: 'blinds',
    highlightStyle: 'half-band',
    dropCap: true,
  },
  {
    id: 'dappled-washi',
    title: '林间树影宣纸',
    tag: '和纸 × 树影',
    themeId: 'washi',
    fontId: 'zhuque-fangsong',
    background: { ...DEFAULT_BACKGROUND, mode: 'solid', presetId: 'sage-leaf', solidColor: '#E1EAE2' },
    lightOverlay: 'dappled',
    highlightStyle: 'underline',
  },
  {
    id: 'linear-glass',
    title: '极夜琉璃卡片',
    tag: '夜幕流光 × 胶囊',
    themeId: 'aurora-night',
    fontId: 'noto-sans-sc',
    background: { ...DEFAULT_BACKGROUND, mode: 'mesh', presetId: 'midnight-violet' },
    lightOverlay: 'none',
    highlightStyle: 'pill',
  },
  {
    id: 'cream-editorial',
    title: '奶油晨曦专栏',
    tag: '人文报刊 × 渐变',
    themeId: 'broadsheet',
    fontId: 'kinghwa-oldsong',
    background: { ...DEFAULT_BACKGROUND, mode: 'gradient', presetId: 'cream-dawn', gradientFrom: '#FFF6E8', gradientVia: '#FCE6D8', gradientTo: '#F5D5E0', gradientAngle: 135 },
    lightOverlay: 'none',
    highlightStyle: 'half-band',
    dropCap: true,
  },
  {
    id: 'tategaki-classic',
    title: '朱丝栏古籍直书',
    tag: '古籍竖排 × 折痕',
    themeId: 'tategaki',
    fontId: 'huiwen-mincho',
    background: { ...DEFAULT_BACKGROUND, mode: 'solid', presetId: 'xuan-ivory', solidColor: '#F7F4EC' },
    lightOverlay: 'paper-fold',
    highlightStyle: 'underline',
  },
  {
    id: 'black-gold-manifesto',
    title: '黑金潮流宣言',
    tag: '黑金大字 × 马克笔',
    themeId: 'monolith',
    fontId: 'smiley-sans',
    background: { ...DEFAULT_BACKGROUND, mode: 'gradient', presetId: 'black-gold', gradientFrom: '#121215', gradientVia: '#221E18', gradientTo: '#3C3020', gradientAngle: 135 },
    lightOverlay: 'leak',
    highlightStyle: 'marker',
  },
  {
    id: 'aurora-peach',
    title: '晨曦玻璃手账',
    tag: '晨曦玻璃 × 桃霞',
    themeId: 'aurora-dawn',
    fontId: 'lxgw-bright',
    background: { ...DEFAULT_BACKGROUND, mode: 'mesh', presetId: 'peach-aura' },
    lightOverlay: 'none',
    highlightStyle: 'marker',
  },
  {
    id: 'deep-cinema',
    title: '深海胶片独白',
    tag: '胶片银幕 × 漏光',
    themeId: 'cinema',
    fontId: 'lxgw-zhisong',
    background: { ...DEFAULT_BACKGROUND, mode: 'gradient', presetId: 'deep-ocean', gradientFrom: '#0F2027', gradientVia: '#203A43', gradientTo: '#2C5364', gradientAngle: 135 },
    lightOverlay: 'leak',
    highlightStyle: 'half-band',
  },
  {
    id: 'klein-gallery',
    title: '克莱因蓝策展',
    tag: '克莱因蓝 × 无衬线',
    themeId: 'klein',
    fontId: 'tsanger-yuyang',
    background: { ...DEFAULT_BACKGROUND, mode: 'theme' },
    lightOverlay: 'blinds',
    highlightStyle: 'pill',
  },
  {
    id: 'emerald-study',
    title: '松烟翡翠书房',
    tag: '墨绿书房 × 下沉',
    themeId: 'forest',
    fontId: 'moon-stars-kai',
    background: { ...DEFAULT_BACKGROUND, mode: 'gradient', presetId: 'emerald-shadow', gradientFrom: '#0E241E', gradientVia: '#193D33', gradientTo: '#27594A', gradientAngle: 150 },
    lightOverlay: 'dappled',
    highlightStyle: 'underline',
    dropCap: true,
  },
  {
    id: 'swiss-silver',
    title: '瑞士银丝秩序',
    tag: '瑞士网格 × 银丝',
    themeId: 'swiss',
    fontId: 'noto-serif-sc',
    background: { ...DEFAULT_BACKGROUND, mode: 'gradient', presetId: 'minimal-silver', gradientFrom: '#F4F4F5', gradientVia: '#EAEAE6', gradientTo: '#DCDAD3', gradientAngle: 135 },
    lightOverlay: 'none',
    highlightStyle: 'half-band',
  },
  {
    id: 'polaroid-sage',
    title: '莫兰迪拍立得',
    tag: '拍立得风 × 鼠尾草',
    themeId: 'polaroid',
    fontId: 'lxgw-zhenkai',
    background: { ...DEFAULT_BACKGROUND, mode: 'mesh', presetId: 'sage-stone' },
    lightOverlay: 'dappled',
    highlightStyle: 'marker',
  },
  {
    id: 'calendar-prism',
    title: '单向历 · 棱镜虹光',
    tag: '单向历 × 棱镜',
    themeId: 'calendar',
    fontId: 'lxgw-wenkai',
    background: { ...DEFAULT_BACKGROUND, mode: 'solid', presetId: 'warm-oat', solidColor: '#EFE7D8' },
    lightOverlay: 'prism',
    highlightStyle: 'underline',
    paperStack: true,
  },
  {
    id: 'ticket-circle',
    title: '文艺票根 · 朱砂墨圈',
    tag: '文艺票根 × 墨圈',
    themeId: 'ticket',
    fontId: 'kinghwa-oldsong',
    background: { ...DEFAULT_BACKGROUND, mode: 'mesh', presetId: 'warm-parchment' },
    lightOverlay: 'film-date',
    highlightStyle: 'circle',
  },
  {
    id: 'placard-ribbon',
    title: '展签 · 丝带叠页',
    tag: '美术馆展签 × 丝带',
    themeId: 'placard',
    fontId: 'noto-serif-sc',
    background: { ...DEFAULT_BACKGROUND, mode: 'gradient', presetId: 'minimal-silver', gradientFrom: '#F4F4F5', gradientVia: '#EAEAE6', gradientTo: '#DCDAD3', gradientAngle: 135 },
    lightOverlay: 'blinds',
    highlightStyle: 'half-band',
    paperStack: true,
    bookmarkRibbon: true,
    watermarkGlyph: true,
  },
  {
    id: 'vinyl-midnight',
    title: '黑胶歌词 · 深夜独白',
    tag: '黑胶歌词 × 漏光',
    themeId: 'vinyl',
    fontId: 'lxgw-zhisong',
    background: { ...DEFAULT_BACKGROUND, mode: 'gradient', presetId: 'black-gold', gradientFrom: '#121215', gradientVia: '#221E18', gradientTo: '#3C3020', gradientAngle: 135 },
    lightOverlay: 'leak',
    highlightStyle: 'underline',
  },
  {
    id: 'chat-grid',
    title: '思想气泡 · 建筑网格',
    tag: '思想气泡 × 网格',
    themeId: 'chat',
    fontId: 'tsanger-yuyang',
    background: { ...DEFAULT_BACKGROUND, mode: 'mesh', presetId: 'glacier-mist' },
    lightOverlay: 'none',
    highlightStyle: 'pill',
    paperTexture: 'grid',
    cardRadius: 'rounded',
  },
  {
    id: 'terminal-tilt',
    title: '极客终端 · 微倾展示',
    tag: '极客终端 × 微倾',
    themeId: 'terminal',
    fontId: 'noto-sans-sc',
    background: { ...DEFAULT_BACKGROUND, mode: 'mesh', presetId: 'midnight-violet' },
    lightOverlay: 'none',
    highlightStyle: 'half-band',
    framePresentation: 'tilt',
  },
  {
    id: 'bookpage-cotton',
    title: '书页纸本 · 温暖棉纸',
    tag: '书页纸本 × 树影',
    themeId: 'bookpage',
    fontId: 'lxgw-zhenkai',
    background: { ...DEFAULT_BACKGROUND, mode: 'solid', presetId: 'warm-oat', solidColor: '#EFE7D8' },
    lightOverlay: 'dappled',
    highlightStyle: 'underline',
    paperTexture: 'cotton',
    dropCap: true,
  },
  {
    id: 'obsidian-clean',
    title: '黑曜极简 · 极夜紫电',
    tag: '暗夜极简 × 胶囊',
    themeId: 'obsidian',
    fontId: 'noto-sans-sc',
    background: { ...DEFAULT_BACKGROUND, mode: 'mesh', presetId: 'midnight-violet' },
    lightOverlay: 'none',
    highlightStyle: 'pill',
  },
  {
    id: 'sunset-silk-dawn',
    title: '落日绸缎 · 焦糖余晖',
    tag: '落日流光 × 漏光',
    themeId: 'sunset-silk',
    fontId: 'lxgw-bright',
    background: { ...DEFAULT_BACKGROUND, mode: 'mesh', presetId: 'sunset-caramel' },
    lightOverlay: 'leak',
    highlightStyle: 'half-band',
  },
  {
    id: 'vermilion-seal',
    title: '故宫朱砂 · 雕版明朝',
    tag: '故宫朱砂 × 折痕',
    themeId: 'vermilion',
    fontId: 'huiwen-mincho',
    background: { ...DEFAULT_BACKGROUND, mode: 'theme' },
    lightOverlay: 'paper-fold',
    highlightStyle: 'circle',
  },
  {
    id: 'letterpress-linen',
    title: '活版铅印 · 亚麻书签',
    tag: '活版铅印 × 丝带',
    themeId: 'letterpress',
    fontId: 'kinghwa-oldsong',
    background: { ...DEFAULT_BACKGROUND, mode: 'solid', presetId: 'xuan-ivory', solidColor: '#F7F4EC' },
    lightOverlay: 'none',
    highlightStyle: 'half-band',
    paperTexture: 'linen',
    bookmarkRibbon: true,
  },
  {
    id: 'apple-note-grid',
    title: '备忘录 · 网格手账',
    tag: '备忘录 × 网格',
    themeId: 'apple-note',
    fontId: 'lxgw-wenkai',
    background: { ...DEFAULT_BACKGROUND, mode: 'mesh', presetId: 'mint-celadon' },
    lightOverlay: 'prism',
    highlightStyle: 'marker',
    paperTexture: 'grid',
  },
];

const PAGE_SIZE = 8;
const TOTAL_PAGES = Math.ceil(LOOKBOOK_RECIPES.length / PAGE_SIZE);

interface LookbookModalProps {
  open: boolean;
  input: PosterInput;
  ratio: PosterRatio;
  baseTypography: PosterTypography;
  author: AuthorProfile;
  qrCode?: QrCodeConfig;
  qrImage?: HTMLImageElement | null;
  avatarImage?: HTMLImageElement | null;
  photoImage?: HTMLImageElement | null;
  photoMode?: PhotoMode;
  fonts: PosterFont[];
  fallbackFont: PosterFont;
  onClose: () => void;
  onApplyRecipe: (recipe: LookbookRecipe) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const GALLERY_RATIO_3x4: PosterRatio = {
  id: '3:4',
  name: '3:4 竖版',
  platformHint: '',
  width: 1080,
  height: 1440,
  minHeight: 1440,
};

export function LookbookModal({
  open,
  input,
  ratio,
  baseTypography,
  author,
  qrCode,
  qrImage,
  avatarImage,
  photoImage,
  photoMode,
  fonts,
  fallbackFont,
  onClose,
  onApplyRecipe,
  onNotify,
}: LookbookModalProps) {
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPage((p) => (p - 1 + TOTAL_PAGES) % TOTAL_PAGES);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPage((p) => (p + 1) % TOTAL_PAGES);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // 渲染上下文：任一输入变化即换新对象，缩略图缓存随之失效
  const ctx: LookbookRenderContext = useMemo(
    () => ({
      input,
      sampleText: [input.text, input.attribution, input.kicker].join(' '),
      previewRatio: ratio.id === 'auto' ? GALLERY_RATIO_3x4 : ratio,
      exportRatio: ratio,
      baseTypography,
      author,
      qrCode,
      qrImage,
      avatarImage,
      photoImage,
      photoMode,
      thumbCache: new Map(),
    }),
    [input, ratio, baseTypography, author, qrCode, qrImage, avatarImage, photoImage, photoMode],
  );

  const activeRecipes = useMemo(
    () => LOOKBOOK_RECIPES.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE),
    [page],
  );

  if (!open) return null;

  const handleApply = (recipe: LookbookRecipe) => {
    onApplyRecipe(recipe);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="灵感画廊"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140F24]/55 p-3 backdrop-blur-md md:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-[1080px] flex-col overflow-hidden rounded-2xl border border-white/80 bg-[#F6F5FB] shadow-[0_28px_72px_-16px_rgba(20,15,36,0.45)]">
        <div className="flex items-center justify-between gap-3 border-b border-[#E6E3F0] bg-white/85 px-5 py-3.5 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={logoMark}
              alt=""
              aria-hidden="true"
              className="h-6 w-6 shrink-0 object-contain"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-bold text-[#181426]">灵感画廊</h2>
                <span className="rounded-full bg-[#F5F0FF] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#6D28D9] ring-1 ring-[#DDD6FE]">
                  {page + 1} / {TOTAL_PAGES}
                </span>
              </div>
              <p className="truncate text-[11px] text-[#57506E]">
                用你的文字预览 · 点海报套用 · ← → 翻页
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => (p + 1) % TOTAL_PAGES)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F5F0FF] px-3 py-1.5 text-[12px] font-semibold text-[#6D28D9] transition hover:bg-[#EDE9FE]"
            >
              <RefreshCw size={13} />
              <span>换一批</span>
            </button>
            <button
              type="button"
              aria-label="关闭灵感画廊"
              onClick={onClose}
              className="rounded-xl p-1.5 text-[#8C85A3] transition hover:bg-[#ECE9F5] hover:text-[#181426]"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-5 overflow-y-auto px-6 py-5 sm:grid-cols-3 lg:grid-cols-4">
          {activeRecipes.map((recipe) => (
            <LookbookCard
              key={recipe.id}
              recipe={recipe}
              font={fonts.find((f) => f.id === recipe.fontId) ?? fallbackFont}
              ctx={ctx}
              onApply={handleApply}
              onNotify={onNotify}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
