/**
 * [INPUT]: depends on types from ../core/types and DisclosureCard from ./ui/DisclosureCard
 * [OUTPUT]: exports TypographyTab component with core rhythm controls and collapsed-by-default editorial & export DisclosureCards
 * [POS]: typography & export settings tab extracted from ControlPanel.tsx inside components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { AlignCenter, AlignLeft, RotateCcw } from 'lucide-react';
import type {
  ExportFormat,
  PaddingPreset,
  PosterTheme,
  PosterTypography,
} from '../core/types';
import { DisclosureCard } from './ui/DisclosureCard';

const EXPORT_FORMATS: { id: ExportFormat; label: string }[] = [
  { id: 'png', label: 'PNG 无损' },
  { id: 'webp', label: 'WebP 轻量' },
  { id: 'jpeg', label: 'JPEG 兼容' },
];

interface TypographyTabProps {
  activeTheme: PosterTheme;
  typography: PosterTypography;
  onUpdateTypography: <K extends keyof PosterTypography>(
    key: K,
    val: PosterTypography[K],
  ) => void;
  onResetTypography: () => void;
}

export function TypographyTab({
  activeTheme,
  typography,
  onUpdateTypography,
  onResetTypography,
}: TypographyTabProps) {
  const editorialFlags = [
    typography.dropCap ? '首字下沉' : null,
    typography.carouselMode ? '多图分页' : null,
  ].filter(Boolean);
  const editorialStatus =
    editorialFlags.length > 0 ? editorialFlags.join(' · ') : '标准';

  const exportStatus = `${typography.exportFormat.toUpperCase()} · ${typography.exportScale}×${
    typography.transparentCard && activeTheme.surface ? ' · 透明' : ''
  }`;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold text-stone-500">精细排版参数</span>
        <button
          type="button"
          onClick={onResetTypography}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-stone-500 hover:bg-stone-100 hover:text-stone-800"
        >
          <RotateCcw size={11} />
          <span>恢复默认</span>
        </button>
      </div>

      <div className="space-y-2">
        <span className="text-[12px] font-medium text-stone-700">留白呼吸感</span>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'compact' as PaddingPreset, label: '紧凑' },
            { id: 'normal' as PaddingPreset, label: '标准' },
            { id: 'airy' as PaddingPreset, label: '舒展' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onUpdateTypography('paddingPreset', opt.id)}
              className={`rounded-lg border py-1.5 text-[12px] font-medium transition ${
                typography.paddingPreset === opt.id
                  ? 'border-orange-600 bg-orange-50 text-orange-700'
                  : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-stone-200/80 bg-stone-50/50 p-3">
        <label className="block space-y-1">
          <div className="flex justify-between text-[12px]">
            <span className="font-medium text-stone-700">字号缩放</span>
            <span className="text-stone-500">
              {Math.round(typography.fontScale * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.75}
            max={1.35}
            step={0.05}
            value={typography.fontScale}
            onChange={(e) => onUpdateTypography('fontScale', Number(e.target.value))}
            className="w-full accent-orange-600"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex justify-between text-[12px]">
            <span className="font-medium text-stone-700">行高倍率</span>
            <span className="text-stone-500">
              {typography.lineHeight.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={1.35}
            max={2.15}
            step={0.05}
            value={typography.lineHeight}
            onChange={(e) => onUpdateTypography('lineHeight', Number(e.target.value))}
            className="w-full accent-orange-600"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex justify-between text-[12px]">
            <span className="font-medium text-stone-700">字距微调</span>
            <span className="text-stone-500">
              {typography.letterSpacing.toFixed(1)} px
            </span>
          </div>
          <input
            type="range"
            min={-1}
            max={6}
            step={0.5}
            value={typography.letterSpacing}
            onChange={(e) => onUpdateTypography('letterSpacing', Number(e.target.value))}
            className="w-full accent-orange-600"
          />
        </label>
      </div>

      <div className="space-y-2">
        <span className="text-[12px] font-medium text-stone-700">对齐方式</span>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'theme', label: '跟随主题', icon: null },
            { id: 'left', label: '左对齐', icon: AlignLeft },
            { id: 'center', label: '居中', icon: AlignCenter },
          ].map((opt) => {
            const Icon = opt.icon;
            const active = typography.align === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onUpdateTypography('align', opt.id as PosterTypography['align'])
                }
                className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[12px] font-medium transition ${
                  active
                    ? 'border-orange-600 bg-orange-50 text-orange-700'
                    : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                }`}
              >
                {Icon && <Icon size={13} />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <DisclosureCard title="出版级细节" status={editorialStatus}>
        {[
          { key: 'dropCap' as const, label: '首字下沉（杂志首段大字）' },
          { key: 'carouselMode' as const, label: '长文自动分页（小红书 / X 组图）' },
          { key: 'panguSpacing' as const, label: '中英文之间自动留白（盘古之白）' },
          { key: 'showDecorMark' as const, label: '显示装饰引号 / 线框细节' },
        ].map((toggle) => (
          <label
            key={toggle.key}
            className="flex cursor-pointer items-center justify-between text-[12px] text-stone-700"
          >
            <span>{toggle.label}</span>
            <input
              type="checkbox"
              checked={typography[toggle.key]}
              onChange={(e) => onUpdateTypography(toggle.key, e.target.checked)}
              className="h-4 w-4 rounded accent-orange-600"
            />
          </label>
        ))}
      </DisclosureCard>

      <DisclosureCard title="导出设置" status={exportStatus}>
        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-stone-600">导出清晰度</span>
          <div className="grid grid-cols-2 gap-2">
            {[
              { scale: 1 as const, label: '1× 标准 (1080px)' },
              { scale: 2 as const, label: '2× 超清 (2160px)' },
            ].map((opt) => (
              <button
                key={opt.scale}
                type="button"
                onClick={() => onUpdateTypography('exportScale', opt.scale)}
                className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                  typography.exportScale === opt.scale
                    ? 'border-orange-600 bg-orange-50 text-orange-700'
                    : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-stone-600">导出格式</span>
          <div className="grid grid-cols-3 gap-1.5">
            {EXPORT_FORMATS.map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => onUpdateTypography('exportFormat', fmt.id)}
                className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                  typography.exportFormat === fmt.id
                    ? 'border-orange-600 bg-orange-50 text-orange-700'
                    : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                }`}
              >
                {fmt.label}
              </button>
            ))}
          </div>
        </div>

        {activeTheme.surface && (
          <label className="flex cursor-pointer items-center justify-between pt-1 text-[12px] text-stone-700">
            <span>透明背景导出悬浮卡片（适配 PPT）</span>
            <input
              type="checkbox"
              checked={typography.transparentCard}
              onChange={(e) => onUpdateTypography('transparentCard', e.target.checked)}
              className="h-4 w-4 rounded accent-orange-600"
            />
          </label>
        )}
      </DisclosureCard>
    </div>
  );
}
