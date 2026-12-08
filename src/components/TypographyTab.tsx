/**
 * [INPUT]: depends on types from ../core/types and DisclosureCard, ToggleSwitch from ./ui/
 * [OUTPUT]: exports TypographyTab component with core rhythm, vertical alignment, slide number indicator style, and collapsed-by-default editorial & export DisclosureCards
 * [POS]: typography & export settings tab extracted from ControlPanel.tsx inside components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useState } from 'react';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignLeft,
  AlignStartHorizontal,
  CopyCheck,
  RotateCcw,
} from 'lucide-react';
import type {
  ExportFormat,
  OrderedListStyle,
  PaddingPreset,
  PosterTheme,
  PosterTypography,
  SlideNumberStyle,
  SlideTypographyOverride,
  VerticalAlign,
} from '../core/types';
import { STAMP_BADGE_PRESETS } from '../core/markdown';
import { DisclosureCard } from './ui/DisclosureCard';
import { ToggleSwitch } from './ui/ToggleSwitch';

const BADGE_DOT_HEX: Record<string, string> = {
  purple: '#7C3AED',
  red: '#DC2626',
  orange: '#D97706',
  green: '#059669',
  blue: '#2563EB',
  ink: '#181426',
};

const EXPORT_FORMATS: { id: ExportFormat; label: string }[] = [
  { id: 'png', label: 'PNG 无损' },
  { id: 'webp', label: 'WebP 轻量' },
  { id: 'jpeg', label: 'JPEG 兼容' },
];

const VERTICAL_ALIGNS: {
  id: VerticalAlign;
  label: string;
  icon: typeof AlignStartHorizontal;
}[] = [
  { id: 'top', label: '顶对齐', icon: AlignStartHorizontal },
  { id: 'center', label: '居中', icon: AlignCenterHorizontal },
  { id: 'bottom', label: '底对齐', icon: AlignEndHorizontal },
];

const SLIDE_NUMBER_STYLES: { id: SlideNumberStyle; label: string }[] = [
  { id: 'padded', label: '01 / 06' },
  { id: 'compact', label: '1/6' },
  { id: 'dots', label: '进度圆点' },
  { id: 'none', label: '隐藏' },
];

const ORDERED_LIST_STYLES: { id: OrderedListStyle; label: string }[] = [
  { id: 'underline', label: '01 下划线' },
  { id: 'editorial', label: '1. 极简' },
  { id: 'pill', label: '01 胶囊' },
  { id: 'outline', label: '① 圆环' },
];

interface TypographyTabProps {
  activeTheme: PosterTheme;
  typography: PosterTypography;
  globalTypography?: PosterTypography;
  slideIndex?: number;
  slideTotal?: number;
  hasSlideOverride?: boolean;
  exportDirLabel: string;
  autoSaveToDefault: boolean;
  onToggleAutoSaveToDefault: (enabled: boolean) => void;
  onOpenExportSettings: () => void;
  onUpdateTypography: <K extends keyof PosterTypography>(
    key: K,
    val: PosterTypography[K],
  ) => void;
  onPatchSlideOverride?: (slideIndex: number, patch: Partial<SlideTypographyOverride>) => void;
  onResetSlideOverrides?: (slideIndex: number) => void;
  onApplySlideTypographyToAll?: () => void;
  onResetTypography: () => void;
}

const SLIDE_SCOPED_TYPO_KEYS = new Set<keyof PosterTypography>([
  'paddingPreset',
  'fontScale',
  'lineHeight',
  'letterSpacing',
  'align',
  'verticalAlign',
  'dropCap',
]);

export function TypographyTab({
  activeTheme,
  typography,
  globalTypography,
  slideIndex = 0,
  slideTotal = 1,
  hasSlideOverride = false,
  exportDirLabel,
  autoSaveToDefault,
  onToggleAutoSaveToDefault,
  onOpenExportSettings,
  onUpdateTypography,
  onPatchSlideOverride,
  onResetSlideOverrides,
  onApplySlideTypographyToAll,
  onResetTypography,
}: TypographyTabProps) {
  const [scope, setScope] = useState<'single' | 'all'>('single');
  const isMultiSlide = slideTotal > 1;
  const effectiveScope: 'single' | 'all' = isMultiSlide ? scope : 'all';
  const displayTypography =
    effectiveScope === 'single' ? typography : (globalTypography ?? typography);

  const handleScopedTypoChange = <K extends keyof PosterTypography>(
    key: K,
    val: PosterTypography[K],
  ) => {
    if (effectiveScope === 'single' && onPatchSlideOverride && SLIDE_SCOPED_TYPO_KEYS.has(key)) {
      onPatchSlideOverride(slideIndex, { [key]: val } as Partial<SlideTypographyOverride>);
      return;
    }
    onUpdateTypography(key, val);
  };
  const editorialFlags = [
    typography.dropCap ? '首字下沉' : null,
    typography.carouselMode ? '多图分页' : null,
    typography.slideNumberStyle !== 'padded'
      ? SLIDE_NUMBER_STYLES.find((s) => s.id === typography.slideNumberStyle)?.label
      : null,
    typography.stampBadge ? `徽章·${typography.stampBadge.split('|')[0]}` : null,
    !typography.showDecorMark ? '隐藏装饰' : null,
  ].filter(Boolean);
  const editorialStatus =
    editorialFlags.length > 0 ? editorialFlags.join(' · ') : '标准';

  const exportStatus = `${typography.exportFormat.toUpperCase()} · ${typography.exportScale}×${
    typography.transparentCard && activeTheme.surface ? ' · 透明' : ''
  }`;

  const pillClass = (active: boolean) =>
    active
      ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
      : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-[#57506E]">精细排版参数</span>
        <div className="flex items-center gap-1">
          {isMultiSlide && hasSlideOverride && onApplySlideTypographyToAll && (
            <button
              type="button"
              onClick={onApplySlideTypographyToAll}
              className="inline-flex items-center gap-1 rounded-md border border-[#DDD6FE] bg-[#F5F0FF] px-2 py-1 text-[10.5px] font-medium text-[#6D28D9] transition-colors hover:bg-[#EDE9FE]"
            >
              <CopyCheck size={11} />
              <span>同步全部</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (effectiveScope === 'single' && onResetSlideOverrides) {
                onResetSlideOverrides(slideIndex);
              } else {
                onResetTypography();
              }
            }}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#8C85A3] transition hover:bg-[#F5F4FA] hover:text-[#181426]"
          >
            <RotateCcw size={11} />
            <span>{effectiveScope === 'single' ? '恢复统一' : '恢复默认'}</span>
          </button>
        </div>
      </div>

      {isMultiSlide && (
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F2F0F9] p-1">
          <button
            type="button"
            onClick={() => setScope('single')}
            className={`rounded-lg py-1 text-[11px] font-semibold transition-colors ${
              scope === 'single'
                ? 'bg-white text-[#6D28D9] shadow-2xs ring-1 ring-[#DDD6FE]'
                : 'text-[#57506E] hover:text-[#181426]'
            }`}
          >
            仅调整第 {slideIndex + 1} 张
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`rounded-lg py-1 text-[11px] font-semibold transition-colors ${
              scope === 'all'
                ? 'bg-white text-[#181426] shadow-2xs ring-1 ring-[#E6E3F0]'
                : 'text-[#57506E] hover:text-[#181426]'
            }`}
          >
            统一全部 {slideTotal} 张
          </button>
        </div>
      )}

      <div className="space-y-2">
        <span className="text-[12px] font-medium text-[#181426]">留白呼吸感</span>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'compact' as PaddingPreset, label: '紧凑' },
            { id: 'normal' as PaddingPreset, label: '标准' },
            { id: 'airy' as PaddingPreset, label: '舒展' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleScopedTypoChange('paddingPreset', opt.id)}
              className={`rounded-xl border py-1.5 text-[12px] font-medium transition ${pillClass(
                displayTypography.paddingPreset === opt.id,
              )}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3.5 rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-3">
        <label className="block space-y-1.5">
          <div className="flex justify-between text-[12px]">
            <span className="font-medium text-[#181426]">字号缩放</span>
            <span className="font-mono text-[11px] text-[#57506E]">
              {Math.round(displayTypography.fontScale * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.75}
            max={1.35}
            step={0.05}
            value={displayTypography.fontScale}
            onChange={(e) => handleScopedTypoChange('fontScale', Number(e.target.value))}
            className="joka-range w-full"
          />
        </label>

        <label className="block space-y-1.5">
          <div className="flex justify-between text-[12px]">
            <span className="font-medium text-[#181426]">行高倍率</span>
            <span className="font-mono text-[11px] text-[#57506E]">
              {displayTypography.lineHeight.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={1.35}
            max={2.15}
            step={0.05}
            value={displayTypography.lineHeight}
            onChange={(e) => handleScopedTypoChange('lineHeight', Number(e.target.value))}
            className="joka-range w-full"
          />
        </label>

        <label className="block space-y-1.5">
          <div className="flex justify-between text-[12px]">
            <span className="font-medium text-[#181426]">字距微调</span>
            <span className="font-mono text-[11px] text-[#57506E]">
              {displayTypography.letterSpacing.toFixed(1)} px
            </span>
          </div>
          <input
            type="range"
            min={-1}
            max={6}
            step={0.5}
            value={displayTypography.letterSpacing}
            onChange={(e) => handleScopedTypoChange('letterSpacing', Number(e.target.value))}
            className="joka-range w-full"
          />
        </label>
      </div>

      <div className="space-y-2">
        <span className="text-[12px] font-medium text-[#181426]">对齐方式</span>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'theme', label: '跟随主题', icon: null },
            { id: 'left', label: '左对齐', icon: AlignLeft },
            { id: 'center', label: '居中', icon: AlignCenter },
          ].map((opt) => {
            const Icon = opt.icon;
            const active = displayTypography.align === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  handleScopedTypoChange('align', opt.id as PosterTypography['align'])
                }
                className={`flex items-center justify-center gap-1 rounded-xl border py-1.5 text-[12px] font-medium transition ${pillClass(active)}`}
              >
                {Icon && <Icon size={13} />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {!activeTheme.isVertical && (
        <div className="space-y-2">
          <span className="text-[12px] font-medium text-[#181426]">垂直重心</span>
          <div className="grid grid-cols-3 gap-1.5">
            {VERTICAL_ALIGNS.map((opt) => {
              const Icon = opt.icon;
              const active = displayTypography.verticalAlign === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleScopedTypoChange('verticalAlign', opt.id)}
                  className={`flex items-center justify-center gap-1 rounded-xl border py-1.5 text-[12px] font-medium transition ${pillClass(active)}`}
                >
                  <Icon size={13} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <DisclosureCard title="出版级细节" status={editorialStatus}>
        {[
          { key: 'dropCap' as const, label: '首字下沉（杂志首段大字）' },
          { key: 'carouselMode' as const, label: '长文自动分页（小红书 / X 组图）' },
          { key: 'panguSpacing' as const, label: '中英文之间自动留白（盘古之白）' },
          { key: 'showDecorMark' as const, label: '显示装饰引号 / 线框细节' },
        ].map((toggle) => (
          <label
            key={toggle.key}
            className="flex cursor-pointer items-center justify-between gap-2 text-[12px] text-[#181426]"
          >
            <span>{toggle.label}</span>
            <ToggleSwitch
              checked={
                toggle.key === 'dropCap' ? displayTypography.dropCap : typography[toggle.key]
              }
              onChange={(checked) => handleScopedTypoChange(toggle.key, checked)}
              ariaLabel={toggle.label}
            />
          </label>
        ))}

        <div className="space-y-1.5 pt-1">
          <span className="text-[11px] font-medium text-[#57506E]">有序编号样式</span>
          <div className="grid grid-cols-4 gap-1">
            {ORDERED_LIST_STYLES.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateTypography('orderedListStyle', opt.id)}
                className={`whitespace-nowrap rounded-lg border px-1 py-1 text-[10.5px] font-medium transition ${pillClass(
                  typography.orderedListStyle === opt.id,
                )}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <span className="text-[11px] font-medium text-[#57506E]">多图页码样式</span>
          <div className="grid grid-cols-4 gap-1">
            {SLIDE_NUMBER_STYLES.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateTypography('slideNumberStyle', opt.id)}
                className={`whitespace-nowrap rounded-lg border px-1 py-1 text-[10.5px] font-medium transition ${pillClass(
                  typography.slideNumberStyle === opt.id,
                )}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#57506E]">
              右上角贴纸徽章（正文也可用 ::badge[...]）
            </span>
            {typography.stampBadge && (
              <button
                type="button"
                onClick={() => onUpdateTypography('stampBadge', '')}
                className="text-[10.5px] font-medium text-[#6D28D9] hover:underline"
              >
                清除
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => onUpdateTypography('stampBadge', '')}
              className={`rounded-lg border px-2 py-0.5 text-[10.5px] font-medium transition ${pillClass(
                !typography.stampBadge,
              )}`}
            >
              无
            </button>
            {STAMP_BADGE_PRESETS.map((preset) => {
              const value = `${preset.label}|${preset.color}`;
              const active = typography.stampBadge === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => onUpdateTypography('stampBadge', active ? '' : value)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10.5px] font-medium transition ${pillClass(
                    active,
                  )}`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: BADGE_DOT_HEX[preset.color] ?? '#7C3AED' }}
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </DisclosureCard>

      <DisclosureCard title="导出设置" status={exportStatus}>
        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-[#57506E]">导出清晰度</span>
          <div className="grid grid-cols-2 gap-2">
            {[
              { scale: 1 as const, label: '1× 标准 (1080px)' },
              { scale: 2 as const, label: '2× 超清 (2160px)' },
            ].map((opt) => (
              <button
                key={opt.scale}
                type="button"
                onClick={() => onUpdateTypography('exportScale', opt.scale)}
                className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${pillClass(
                  typography.exportScale === opt.scale,
                )}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-[#57506E]">导出格式</span>
          <div className="grid grid-cols-3 gap-1.5">
            {EXPORT_FORMATS.map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => onUpdateTypography('exportFormat', fmt.id)}
                className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${pillClass(
                  typography.exportFormat === fmt.id,
                )}`}
              >
                {fmt.label}
              </button>
            ))}
          </div>
        </div>

        {activeTheme.surface && (
          <label className="flex cursor-pointer items-center justify-between gap-2 pt-1 text-[12px] text-[#181426]">
            <span>透明背景导出悬浮卡片（适配 PPT）</span>
            <ToggleSwitch
              checked={typography.transparentCard}
              onChange={(checked) => onUpdateTypography('transparentCard', checked)}
              ariaLabel="透明背景导出悬浮卡片"
            />
          </label>
        )}

        <div className="space-y-2 border-t border-[#ECE9F5] pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#57506E]">默认保存位置</span>
            <button
              type="button"
              onClick={onOpenExportSettings}
              className="text-[11px] font-semibold text-[#6D28D9] transition hover:text-[#5B21B6]"
            >
              修改位置
            </button>
          </div>
          <div className="truncate rounded-lg border border-[#ECE9F5] bg-[#F7F6FC] px-2.5 py-1 font-mono text-[10.5px] text-[#57506E]">
            {exportDirLabel}
          </div>
          <label className="flex cursor-pointer items-center justify-between gap-2 pt-0.5 text-[11.5px] text-[#181426]">
            <span>直接保存到默认位置（免弹窗）</span>
            <ToggleSwitch
              checked={autoSaveToDefault}
              onChange={onToggleAutoSaveToDefault}
              ariaLabel="直接保存到默认位置"
            />
          </label>
        </div>
      </DisclosureCard>
    </div>
  );
}
