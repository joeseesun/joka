/**
 * [INPUT]: depends on BackgroundMode, CardElevation, CardRadiusPreset, CardSurfaceStyle, PosterBackground, PosterTheme from ../core/types, AMBIENT_GRADIENTS/GRADIENT_BACKGROUNDS/SOLID_BACKGROUNDS from ../core/themes, SILK_BACKGROUNDS from ../core/silkBackdrop, ColorPickerPopover and DisclosureCard from ./ui/
 * [OUTPUT]: exports BackgroundPicker component with scene, solid, gradient, aurora mesh, silk flow field, custom color/angle controls, card surface, radius, and elevation controls
 * [POS]: universal stage background customizer inside components/, supporting all 26 poster themes; collapsed by default inside ControlPanel's 高级设置 group, the status pill shows the active background
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useState } from 'react';
import { ArrowLeftRight, Check, Pipette, RotateCcw } from 'lucide-react';
import type {
  BackgroundMode,
  CardElevation,
  CardRadiusPreset,
  CardSurfaceStyle,
  PosterBackground,
  PosterTheme,
} from '../core/types';
import {
  AMBIENT_GRADIENTS,
  GRADIENT_BACKGROUNDS,
  SCENE_BACKGROUNDS,
  SOLID_BACKGROUNDS,
} from '../core/themes';
import { SILK_BACKGROUNDS } from '../core/silkBackdrop';
import { ColorPickerPopover } from './ui/ColorPickerPopover';
import { DisclosureCard } from './ui/DisclosureCard';

type BrowseMode = Exclude<BackgroundMode, 'theme'>;

const BROWSE_TABS: { id: BrowseMode; label: string }[] = [
  { id: 'scene', label: '设计' },
  { id: 'solid', label: '纯色' },
  { id: 'gradient', label: '渐变' },
  { id: 'mesh', label: '流光' },
  { id: 'silk', label: '丝绸' },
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
  cardElevation: CardElevation;
  onChangeBackground: (next: PosterBackground) => void;
  onChangeCardSurface: (next: CardSurfaceStyle) => void;
  onChangeCardRadius: (next: CardRadiusPreset) => void;
  onChangeCardElevation: (next: CardElevation) => void;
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

const CARD_ELEVATIONS: { id: CardElevation; label: string }[] = [
  { id: 'flat', label: '纯平面' },
  { id: 'soft', label: '柔和浮影' },
  { id: 'deep', label: '立体深影' },
];

function getActiveStatusLabel(bg: PosterBackground): string {
  if (bg.mode === 'theme') return '主题默认';
  if (bg.mode === 'scene') {
    const scene = bg.presetId
      ? SCENE_BACKGROUNDS.find((s) => s.id === bg.presetId)
      : undefined;
    return scene ? `设计 · ${scene.name}` : '设计背景';
  }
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
  if (bg.mode === 'silk') {
    const silk = bg.presetId
      ? SILK_BACKGROUNDS.find((s) => s.id === bg.presetId)
      : undefined;
    return silk ? `丝绸 · ${silk.name}` : '丝绸 · 配图互补';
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
  cardElevation,
  onChangeBackground,
  onChangeCardSurface,
  onChangeCardRadius,
  onChangeCardElevation,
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
        <p className="text-[11px] text-[#8C85A3]">
          {activeTheme.surface ? '外框自由换底' : '画布换色 · 文字自动适配'}
        </p>

        {background.mode !== 'theme' && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] font-medium text-[#57506E] transition hover:bg-[#F7F6FC] hover:text-[#181426]"
          >
            <RotateCcw size={11} />
            <span>恢复默认</span>
          </button>
        )}
      </div>

      {/* Mode Browsing Tabs (does not mutate active background until selection) */}
      <div className="grid grid-cols-5 gap-1 rounded-lg bg-[#F2F0F9] p-1">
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
                  ? 'bg-white text-[#181426] shadow-2xs'
                  : 'text-[#57506E] hover:text-[#181426]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {browseMode === 'scene' && (
        <div className="grid grid-cols-2 gap-1.5">
          {SCENE_BACKGROUNDS.map((scene) => {
            const active =
              background.mode === 'scene' && background.presetId === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                onMouseEnter={() => setHoverName(`${scene.name} · ${scene.tag}`)}
                onMouseLeave={() => setHoverName(null)}
                onClick={() => {
                  setOpenPicker(null);
                  onChangeBackground({
                    ...background,
                    mode: 'scene',
                    presetId: scene.id,
                  });
                }}
                className={`relative flex items-center gap-2 rounded-xl border p-1.5 text-left transition ${
                  active
                    ? 'border-[#7C3AED] bg-[#F5F0FF] ring-1 ring-[#7C3AED]/20'
                    : 'border-[#E6E3F0] bg-white hover:border-[#D4CEE6]'
                }`}
              >
                <span
                  className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-black/10"
                  style={{ backgroundColor: scene.bg }}
                >
                  <span
                    className="absolute -top-1 -right-1 h-4 w-4 rounded-full opacity-75 blur-[2px]"
                    style={{ backgroundColor: scene.accent }}
                  />
                  {scene.accent2 && (
                    <span
                      className="absolute -bottom-1 -left-1 h-3.5 w-3.5 rounded-full opacity-65 blur-[2px]"
                      style={{ backgroundColor: scene.accent2 }}
                    />
                  )}
                  {active && (
                    <span className="relative z-10 flex h-4 w-4 items-center justify-center rounded-full bg-white/95 text-[#7C3AED] shadow-2xs">
                      <Check size={10} strokeWidth={2.8} />
                    </span>
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[11.5px] font-semibold text-[#181426]">
                    {scene.name}
                  </p>
                  <p className="truncate text-[10px] text-[#8C85A3]">{scene.tag}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}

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
                      ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/30'
                      : 'border-black/15 hover:border-[#7C3AED]/60 hover:ring-2 hover:ring-[#7C3AED]/20'
                  }`}
                >
                  {active && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/95 text-[#7C3AED] shadow-2xs">
                      <Check size={10} strokeWidth={2.8} />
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
                ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#181426]'
                : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <span
                className="h-4 w-4 rounded-full border border-black/15"
                style={{ backgroundColor: background.solidColor }}
              />
              <span>自定义纯色</span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#57506E]">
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
                      ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/30'
                      : 'border-black/15 hover:border-[#7C3AED]/60 hover:ring-2 hover:ring-[#7C3AED]/20'
                  }`}
                >
                  {active && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/95 text-[#7C3AED] shadow-2xs">
                      <Check size={10} strokeWidth={2.8} />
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
                  ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#181426]'
                  : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
              }`}
            >
              <span
                className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                style={{ backgroundColor: background.gradientFrom }}
              />
              <span className="text-[#8C85A3]">起点</span>
              <span className="ml-auto font-mono text-[10px] text-[#181426]">
                {background.gradientFrom}
              </span>
            </button>

            <button
              type="button"
              aria-label="交换起止颜色"
              onClick={handleSwapGradient}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E6E3F0] bg-white text-[#57506E] transition hover:bg-[#F7F6FC] hover:text-[#181426]"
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
                  ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#181426]'
                  : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
              }`}
            >
              <span
                className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                style={{ backgroundColor: background.gradientTo }}
              />
              <span className="text-[#8C85A3]">终点</span>
              <span className="ml-auto font-mono text-[10px] text-[#181426]">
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
                      ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                      : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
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
                    ? 'border-[#7C3AED] bg-[#F5F0FF] ring-1 ring-[#7C3AED]/25'
                    : 'border-[#E6E3F0] bg-white hover:border-[#D4CEE6]'
                }`}
              >
                <span
                  style={{ background: bgStyle }}
                  className="h-7 w-full rounded-md border border-black/10"
                />
                <span className="w-full truncate text-center text-[10px] font-medium text-[#181426]">
                  {amb.name}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {browseMode === 'silk' && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            {SILK_BACKGROUNDS.map((silk) => {
              const active =
                background.mode === 'silk' && background.presetId === silk.id;
              const previewGrad = `radial-gradient(circle at 22% 25%, ${silk.colorA}, transparent 68%), radial-gradient(circle at 78% 76%, ${silk.colorB}, transparent 70%), linear-gradient(135deg, ${silk.colorA}, ${silk.colorC})`;
              return (
                <button
                  key={silk.id}
                  type="button"
                  onMouseEnter={() => setHoverName(`丝绸 · ${silk.name}`)}
                  onMouseLeave={() => setHoverName(null)}
                  onClick={() => {
                    setOpenPicker(null);
                    onChangeBackground({
                      ...background,
                      mode: 'silk',
                      presetId: silk.id,
                    });
                  }}
                  className={`flex items-center gap-2 rounded-xl border p-1.5 text-left transition ${
                    active
                      ? 'border-[#7C3AED] bg-[#F5F0FF] ring-1 ring-[#7C3AED]/20'
                      : 'border-[#E6E3F0] bg-white hover:border-[#D4CEE6]'
                  }`}
                >
                  <span
                    className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-black/10"
                    style={{ background: previewGrad }}
                  >
                    {active && (
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/95 text-[#7C3AED] shadow-2xs">
                        <Check size={10} strokeWidth={2.8} />
                      </span>
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[11.5px] font-semibold text-[#181426]">
                      {silk.name}
                    </p>
                    <p className="truncate text-[10px] text-[#8C85A3]">{silk.tag}</p>
                  </div>
                </button>
              );
            })}
          </div>
          {background.mode === 'silk' && !background.presetId && (
            <div className="flex items-center justify-between rounded-lg border border-[#DDD6FE] bg-[#F5F0FF] px-2.5 py-1.5 text-[11px] text-[#6D28D9]">
              <span>当前已应用「配图互补丝绸底板」</span>
              <span
                className="h-4 w-10 rounded border border-black/10"
                style={{
                  background: `linear-gradient(135deg, ${background.gradientFrom}, ${background.gradientVia ?? background.gradientTo}, ${background.gradientTo})`,
                }}
              />
            </div>
          )}
        </div>
      )}

      {activeTheme.surface && (
        <div className="space-y-2 border-t border-[#ECE9F5] pt-2.5">
          <div className="space-y-1">
            <span className="text-[11px] font-medium text-[#57506E]">内卡材质</span>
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
                        ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                        : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
                    }`}
                  >
                    {sf.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-medium text-[#57506E]">卡片圆角</span>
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
                        ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                        : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
                    }`}
                  >
                    {rd.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-medium text-[#57506E]">卡片阴影</span>
            <div className="grid grid-cols-3 gap-1">
              {CARD_ELEVATIONS.map((el) => {
                const active = cardElevation === el.id;
                return (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => onChangeCardElevation(el.id)}
                    className={`rounded-lg border py-1 text-[11px] font-medium transition ${
                      active
                        ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                        : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
                    }`}
                  >
                    {el.label}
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
