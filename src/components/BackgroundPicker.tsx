/**
 * [INPUT]: depends on BackgroundMode, PosterBackground, PosterTheme from ../core/types, AMBIENT_GRADIENTS/GRADIENT_BACKGROUNDS/SOLID_BACKGROUNDS from ../core/themes, ColorPickerPopover and DisclosureCard from ./ui/
 * [OUTPUT]: exports BackgroundPicker component with solid, gradient, aurora mesh, and custom color/angle controls
 * [POS]: universal stage background customizer inside components/, supporting all 26 poster themes; collapsed by default inside ControlPanel's 高级设置 group, the status pill shows the active background
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useState } from 'react';
import { ArrowLeftRight, Check, Pipette, RotateCcw } from 'lucide-react';
import type {
  BackgroundMode,
  CardRadiusPreset,
  CardSurfaceStyle,
  PosterBackground,
  PosterTheme,
} from '../core/types';
import {
  AMBIENT_GRADIENTS,
  GRADIENT_BACKGROUNDS,
  SOLID_BACKGROUNDS,
} from '../core/themes';
import { ColorPickerPopover } from './ui/ColorPickerPopover';
import { DisclosureCard } from './ui/DisclosureCard';

type BrowseMode = Exclude<BackgroundMode, 'theme'>;

const BROWSE_TABS: { id: BrowseMode; label: string }[] = [
  { id: 'solid', label: '纯色' },
  { id: 'gradient', label: '渐变' },
  { id: 'mesh', label: '流光' },
];

const GRADIENT_ANGLES: { angle: number; label: string }[] = [
  { angle: 0, label: '0° ↑' },
  { angle: 45, label: '45° ↗' },
  { angle: 90, label: '90° →' },
  { angle: 135, label: '135° ↘' },
  { angle: 180, label: '180° ↓' },
  { angle: 225, label: '225° ↙' },
];

interface BackgroundPickerProps {
  activeTheme: PosterTheme;
  background: PosterBackground;
  cardSurface: CardSurfaceStyle;
  cardRadius: CardRadiusPreset;
  onChangeBackground: (next: PosterBackground) => void;
  onChangeCardSurface: (next: CardSurfaceStyle) => void;
  onChangeCardRadius: (next: CardRadiusPreset) => void;
}

const CARD_SURFACES: { id: CardSurfaceStyle; label: string }[] = [
  { id: 'theme', label: '默认' },
  { id: 'pure-white', label: '纯白' },
  { id: 'warm-paper', label: '宣纸' },
  { id: 'frosted', label: '毛玻璃' },
  { id: 'obsidian', label: '暗黑' },
];

const CARD_RADII: { id: CardRadiusPreset; label: string }[] = [
  { id: 'theme', label: '默认' },
  { id: 'sharp', label: '锐利直角' },
  { id: 'rounded', label: '柔润大圆' },
];

function getActiveStatusLabel(bg: PosterBackground): string {
  if (bg.mode === 'theme') return '主题默认';
  if (bg.mode === 'solid') {
    const preset = bg.presetId
      ? SOLID_BACKGROUNDS.find((s) => s.id === bg.presetId)
      : undefined;
    return preset ? `纯色 · ${preset.name}` : `纯色 · ${bg.solidColor}`;
  }
  if (bg.mode === 'gradient') {
    const preset = bg.presetId
      ? GRADIENT_BACKGROUNDS.find((g) => g.id === bg.presetId)
      : undefined;
    return preset ? `渐变 · ${preset.name}` : `自定义渐变 · ${bg.gradientAngle}°`;
  }
  const mesh = bg.presetId
    ? AMBIENT_GRADIENTS.find((a) => a.id === bg.presetId)
    : undefined;
  return mesh ? `流光 · ${mesh.name}` : '流光背景';
}

export function BackgroundPicker({
  activeTheme,
  background,
  cardSurface,
  cardRadius,
  onChangeBackground,
  onChangeCardSurface,
  onChangeCardRadius,
}: BackgroundPickerProps) {
  const [browseMode, setBrowseMode] = useState<BrowseMode>(() =>
    background.mode === 'theme'
      ? activeTheme.meshColors
        ? 'mesh'
        : 'solid'
      : background.mode,
  );
  const [openPicker, setOpenPicker] = useState<'solid' | 'from' | 'to' | null>(
    null,
  );
  const [hoverName, setHoverName] = useState<string | null>(null);

  useEffect(() => {
    if (background.mode !== 'theme') {
      setBrowseMode(background.mode);
    } else {
      setOpenPicker(null);
    }
  }, [background.mode]);

  const isCustomSolid = background.mode === 'solid' && !background.presetId;
  const activeStatus = hoverName ?? getActiveStatusLabel(background);

  const handleReset = () => {
    setOpenPicker(null);
    onChangeBackground({
      ...background,
      mode: 'theme',
      presetId: undefined,
    });
  };

  const handleSwapGradient = () => {
    onChangeBackground({
      ...background,
      mode: 'gradient',
      presetId: undefined,
      gradientFrom: background.gradientTo,
      gradientTo: background.gradientFrom,
    });
  };

  return (
    <DisclosureCard title="背景配色" status={activeStatus}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-stone-400">
          {activeTheme.surface ? '外框自由换底' : '画布换色 · 文字自动适配'}
        </p>

        {background.mode !== 'theme' && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
          >
            <RotateCcw size={11} />
            <span>恢复默认</span>
          </button>
        )}
      </div>

      {/* Mode Browsing Tabs (does not mutate active background until selection) */}
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-stone-200/60 p-1">
        {BROWSE_TABS.map((t) => {
          const active = browseMode === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setBrowseMode(t.id);
                setOpenPicker(null);
              }}
              className={`rounded-md py-1 text-[11px] font-medium transition ${
                active
                  ? 'bg-white text-stone-900 shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {browseMode === 'solid' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-6 gap-2">
            {SOLID_BACKGROUNDS.map((item) => {
              const active =
                background.mode === 'solid' && background.presetId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.name}
                  onMouseEnter={() => setHoverName(item.name)}
                  onMouseLeave={() => setHoverName(null)}
                  onClick={() => {
                    setOpenPicker(null);
                    onChangeBackground({
                      ...background,
                      mode: 'solid',
                      presetId: item.id,
                      solidColor: item.color,
                    });
                  }}
                  style={{ backgroundColor: item.color }}
                  className={`relative flex h-8 w-full items-center justify-center rounded-lg border transition ${
                    active
                      ? 'scale-105 border-orange-600 ring-2 ring-orange-500/35'
                      : 'border-black/15 hover:scale-105'
                  }`}
                >
                  {active && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/90 text-stone-900 shadow-2xs">
                      <Check size={10} strokeWidth={2.5} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              const opening = openPicker !== 'solid';
              setOpenPicker(opening ? 'solid' : null);
              if (opening && !isCustomSolid) {
                onChangeBackground({
                  ...background,
                  mode: 'solid',
                  presetId: undefined,
                });
              }
            }}
            className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
              isCustomSolid || openPicker === 'solid'
                ? 'border-orange-600 bg-orange-50/50 text-stone-900'
                : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100/70'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <span
                className="h-4 w-4 rounded-full border border-black/15"
                style={{ backgroundColor: background.solidColor }}
              />
              <span>自定义纯色</span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-stone-500">
              {background.solidColor}
              <Pipette size={11} />
            </span>
          </button>

          {openPicker === 'solid' && (
            <ColorPickerPopover
              color={background.solidColor}
              label="自定义纯色背景"
              onChange={(hex) =>
                onChangeBackground({
                  ...background,
                  mode: 'solid',
                  presetId: undefined,
                  solidColor: hex,
                })
              }
              onClose={() => setOpenPicker(null)}
            />
          )}
        </div>
      )}

      {browseMode === 'gradient' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-6 gap-2">
            {GRADIENT_BACKGROUNDS.map((g) => {
              const active =
                background.mode === 'gradient' && background.presetId === g.id;
              const cssGrad = g.via
                ? `linear-gradient(${g.angle}deg, ${g.from}, ${g.via}, ${g.to})`
                : `linear-gradient(${g.angle}deg, ${g.from}, ${g.to})`;
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-label={g.name}
                  onMouseEnter={() => setHoverName(g.name)}
                  onMouseLeave={() => setHoverName(null)}
                  onClick={() => {
                    setOpenPicker(null);
                    onChangeBackground({
                      ...background,
                      mode: 'gradient',
                      presetId: g.id,
                      gradientFrom: g.from,
                      gradientVia: g.via,
                      gradientTo: g.to,
                      gradientAngle: g.angle,
                    });
                  }}
                  style={{ backgroundImage: cssGrad }}
                  className={`relative flex h-8 w-full items-center justify-center rounded-lg border transition ${
                    active
                      ? 'scale-105 border-orange-600 ring-2 ring-orange-500/35'
                      : 'border-black/15 hover:scale-105'
                  }`}
                >
                  {active && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/90 text-stone-900 shadow-2xs">
                      <Check size={10} strokeWidth={2.5} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Custom 2-Stop Gradient Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setOpenPicker((prev) => (prev === 'from' ? null : 'from'))
              }
              className={`flex flex-1 items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                openPicker === 'from'
                  ? 'border-orange-600 bg-orange-50/50 text-stone-900'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100/70'
              }`}
            >
              <span
                className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                style={{ backgroundColor: background.gradientFrom }}
              />
              <span className="text-stone-500">起点</span>
              <span className="ml-auto font-mono text-[10px] text-stone-700">
                {background.gradientFrom}
              </span>
            </button>

            <button
              type="button"
              aria-label="交换起止颜色"
              onClick={handleSwapGradient}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
            >
              <ArrowLeftRight size={12} />
            </button>

            <button
              type="button"
              onClick={() =>
                setOpenPicker((prev) => (prev === 'to' ? null : 'to'))
              }
              className={`flex flex-1 items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                openPicker === 'to'
                  ? 'border-orange-600 bg-orange-50/50 text-stone-900'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100/70'
              }`}
            >
              <span
                className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                style={{ backgroundColor: background.gradientTo }}
              />
              <span className="text-stone-500">终点</span>
              <span className="ml-auto font-mono text-[10px] text-stone-700">
                {background.gradientTo}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-6 gap-1">
            {GRADIENT_ANGLES.map((opt) => {
              const active =
                background.mode === 'gradient' &&
                background.gradientAngle === opt.angle;
              return (
                <button
                  key={opt.angle}
                  type="button"
                  onClick={() =>
                    onChangeBackground({
                      ...background,
                      mode: 'gradient',
                      gradientAngle: opt.angle,
                    })
                  }
                  className={`rounded-md border py-1 text-[10px] font-medium transition ${
                    active
                      ? 'border-orange-600 bg-orange-50 text-orange-700'
                      : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {openPicker === 'from' && (
            <ColorPickerPopover
              color={background.gradientFrom}
              label="渐变起点颜色"
              onChange={(hex) =>
                onChangeBackground({
                  ...background,
                  mode: 'gradient',
                  presetId: undefined,
                  gradientVia: undefined,
                  gradientFrom: hex,
                })
              }
              onClose={() => setOpenPicker(null)}
            />
          )}

          {openPicker === 'to' && (
            <ColorPickerPopover
              color={background.gradientTo}
              label="渐变终点颜色"
              onChange={(hex) =>
                onChangeBackground({
                  ...background,
                  mode: 'gradient',
                  presetId: undefined,
                  gradientVia: undefined,
                  gradientTo: hex,
                })
              }
              onClose={() => setOpenPicker(null)}
            />
          )}
        </div>
      )}

      {browseMode === 'mesh' && (
        <div className="grid grid-cols-4 gap-2">
          {AMBIENT_GRADIENTS.map((amb) => {
            const active =
              background.mode === 'mesh' && background.presetId === amb.id;
            const bgStyle = `radial-gradient(circle at 25% 25%, ${amb.meshColors[0]}, transparent 70%), radial-gradient(circle at 80% 80%, ${amb.meshColors[1]}, ${amb.bg})`;
            return (
              <button
                key={amb.id}
                type="button"
                aria-label={amb.name}
                onMouseEnter={() => setHoverName(amb.name)}
                onMouseLeave={() => setHoverName(null)}
                onClick={() =>
                  onChangeBackground({
                    ...background,
                    mode: 'mesh',
                    presetId: amb.id,
                  })
                }
                className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 transition ${
                  active
                    ? 'border-orange-600 bg-orange-50/50 ring-1 ring-orange-500/30'
                    : 'border-stone-200/80 bg-white hover:border-stone-300'
                }`}
              >
                <span
                  style={{ background: bgStyle }}
                  className="h-7 w-full rounded-md border border-black/10"
                />
                <span className="w-full truncate text-center text-[10px] font-medium text-stone-700">
                  {amb.name}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {activeTheme.surface && (
        <div className="space-y-2 border-t border-stone-200/70 pt-2.5">
          <div className="space-y-1">
            <span className="text-[11px] font-medium text-stone-600">内卡材质</span>
            <div className="grid grid-cols-5 gap-1">
              {CARD_SURFACES.map((sf) => {
                const active = cardSurface === sf.id;
                return (
                  <button
                    key={sf.id}
                    type="button"
                    onClick={() => onChangeCardSurface(sf.id)}
                    className={`rounded-lg border py-1 text-[11px] font-medium transition ${
                      active
                        ? 'border-orange-600 bg-orange-50 text-orange-700'
                        : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    {sf.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-medium text-stone-600">卡片圆角</span>
            <div className="grid grid-cols-3 gap-1">
              {CARD_RADII.map((rd) => {
                const active = cardRadius === rd.id;
                return (
                  <button
                    key={rd.id}
                    type="button"
                    onClick={() => onChangeCardRadius(rd.id)}
                    className={`rounded-lg border py-1 text-[11px] font-medium transition ${
                      active
                        ? 'border-orange-600 bg-orange-50 text-orange-700'
                        : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    {rd.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </DisclosureCard>
  );
}
