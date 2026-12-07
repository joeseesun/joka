/**
 * [INPUT]: depends on PosterBackground and PosterTheme from ../core/types and SCENE_BACKGROUNDS/GRADIENT_BACKGROUNDS/AMBIENT_GRADIENTS from ../core/themes
 * [OUTPUT]: exports ThemeThumbnail component rendering architectural miniature poster silhouettes for all 32 styles and optional SavedLook background/accent overrides
 * [POS]: zero-canvas visual style preview thumbnail inside components/, consumed by ControlPanel, MobileInspector, and SavedLooksBar
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { PosterBackground, PosterTheme } from '../core/types';
import {
  AMBIENT_GRADIENTS,
  GRADIENT_BACKGROUNDS,
  SCENE_BACKGROUNDS,
  SOLID_BACKGROUNDS,
} from '../core/themes';

interface ThemeThumbnailProps {
  theme: PosterTheme;
  compact?: boolean;
  backgroundOverride?: PosterBackground;
  accentOverride?: string;
}

function resolvePreviewStageBg(
  theme: PosterTheme,
  override?: PosterBackground,
): { background: string; accentDot?: string; dark?: boolean; mesh?: [string, string] } {
  if (override && override.mode !== 'theme') {
    if (override.mode === 'solid') {
      const solid = override.presetId
        ? SOLID_BACKGROUNDS.find((s) => s.id === override.presetId)?.color
        : undefined;
      return { background: solid ?? override.solidColor };
    }
    if (override.mode === 'gradient') {
      const preset = override.presetId
        ? GRADIENT_BACKGROUNDS.find((g) => g.id === override.presetId)
        : undefined;
      const from = preset?.from ?? override.gradientFrom;
      const via = preset?.via ?? override.gradientVia;
      const to = preset?.to ?? override.gradientTo;
      const angle = preset?.angle ?? override.gradientAngle ?? 135;
      return {
        background: via
          ? `linear-gradient(${angle}deg, ${from}, ${via}, ${to})`
          : `linear-gradient(${angle}deg, ${from}, ${to})`,
      };
    }
    if (override.mode === 'mesh') {
      const mesh = AMBIENT_GRADIENTS.find((a) => a.id === override.presetId);
      if (mesh) {
        return {
          background: mesh.bg,
          mesh: [mesh.meshColors[0], mesh.meshColors[1]],
          dark: mesh.dark,
        };
      }
    }
    if (override.mode === 'scene') {
      const scene = SCENE_BACKGROUNDS.find((s) => s.id === override.presetId);
      if (scene) {
        return {
          background: scene.bg,
          accentDot: scene.accent,
          dark: scene.dark,
        };
      }
    }
  }
  const background = theme.bg2
    ? `linear-gradient(155deg, ${theme.bg}, ${theme.bg2})`
    : theme.bg;
  return {
    background,
    mesh: theme.meshColors ? [theme.meshColors[0], theme.meshColors[1]] : undefined,
    dark: theme.dark,
  };
}

export function ThemeThumbnail({
  theme,
  compact = false,
  backgroundOverride,
  accentOverride,
}: ThemeThumbnailProps) {
  const wClass = compact ? 'h-12 w-9' : 'h-14 w-11';
  const stage = resolvePreviewStageBg(theme, backgroundOverride);
  const cardBg = theme.surface ?? stage.background;
  const isFramed = Boolean(theme.surface);
  const line = theme.ink;
  const muted = theme.muted;
  const accent = accentOverride || theme.accent;
  const rule = theme.rule;

  return (
    <span
      aria-hidden="true"
      className={`relative flex ${wClass} shrink-0 items-center justify-center overflow-hidden rounded-[6px] border border-black/10 select-none`}
      style={{ background: stage.background }}
    >
      {stage.mesh && (
        <>
          <span
            className="absolute -top-2 -left-2 h-6 w-6 rounded-full opacity-75 blur-[4px]"
            style={{ backgroundColor: stage.mesh[0] }}
          />
          <span
            className="absolute -bottom-2 -right-2 h-6 w-6 rounded-full opacity-75 blur-[4px]"
            style={{ backgroundColor: stage.mesh[1] }}
          />
        </>
      )}

      {stage.accentDot && (
        <span
          className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full opacity-60 blur-[2px]"
          style={{ backgroundColor: stage.accentDot }}
        />
      )}

      {theme.layout === 'cinema' && (
        <>
          <span className="absolute top-0 right-0 left-0 h-[5px] bg-[#070708]" />
          <span className="absolute right-0 bottom-0 left-0 h-[5px] bg-[#070708]" />
        </>
      )}

      <span
        className={`relative flex flex-col justify-between overflow-hidden ${
          isFramed
            ? 'h-[82%] w-[82%] rounded-[4px] border p-1.5 shadow-[0_2px_6px_-2px_rgba(16,12,28,0.22)]'
            : 'h-full w-full p-1.5'
        }`}
        style={{
          background: isFramed ? cardBg : 'transparent',
          borderColor:
            theme.layout === 'acid-zine'
              ? '#0E0E11'
              : isFramed
                ? rule
                : 'transparent',
          boxShadow:
            theme.layout === 'acid-zine' ? '2px 2px 0px #0E0E11' : undefined,
        }}
      >
        {theme.layout === 'pure-canvas' && (
          <div className="flex h-full w-full flex-col items-center justify-center">
            <span
              className="flex h-[74%] w-[78%] flex-col items-center justify-center gap-1 rounded-[3px] border border-dashed"
              style={{ borderColor: `${accent}70` }}
            >
              <span className="h-[2px] w-4 rounded-full" style={{ background: line, opacity: 0.55 }} />
              <span className="h-[2px] w-3 rounded-full" style={{ background: accent, opacity: 0.7 }} />
            </span>
          </div>
        )}
        {theme.layout === 'calendar' && (
          <div className="space-y-0.5">
            <div className="flex items-baseline justify-between">
              <span
                className="font-serif text-[9px] leading-none font-bold"
                style={{ color: accent }}
              >
                03
              </span>
              <span className="h-[1.5px] w-3 rounded-full opacity-45" style={{ backgroundColor: muted }} />
            </div>
            <span className="block h-px w-full opacity-70" style={{ backgroundColor: rule }} />
          </div>
        )}

        {theme.layout === 'magazine-cover' && (
          <div className="space-y-0.5">
            <span className="-mx-1.5 -mt-1.5 mb-0.5 block h-[3px]" style={{ backgroundColor: accent }} />
            <div className="flex items-center justify-between">
              <span className="h-[2px] w-4 rounded-full" style={{ backgroundColor: accent }} />
              <span className="h-[1.5px] w-2.5 rounded-full opacity-50" style={{ backgroundColor: muted }} />
            </div>
            <span className="block h-[1px] w-full" style={{ backgroundColor: line }} />
          </div>
        )}

        {theme.layout === 'swiss-poster' && (
          <div className="-mx-1.5 -mt-1.5 mb-1 flex items-center border-b" style={{ borderColor: rule }}>
            <span className="h-[7px] w-[34%]" style={{ backgroundColor: accent }} />
            <span className="ml-auto mr-1 h-[1.5px] w-3 opacity-45" style={{ backgroundColor: muted }} />
          </div>
        )}

        {theme.layout === 'acid-zine' && (
          <div className="-mx-1.5 -mt-1.5 mb-1 flex h-[7px] items-center px-1" style={{ backgroundColor: accent }}>
            <span className="h-[1.5px] w-3 bg-[#0E0E11]" />
          </div>
        )}

        {theme.layout === 'receipt-memo' && (
          <div className="space-y-0.5">
            <div className="flex items-center justify-between">
              <span className="h-[2px] w-4 rounded-full" style={{ backgroundColor: line }} />
              <span className="h-[1.5px] w-2 rounded-full opacity-50" style={{ backgroundColor: muted }} />
            </div>
            <span className="block border-b border-dashed" style={{ borderColor: muted }} />
          </div>
        )}

        {(theme.layout === 'terminal' || theme.layout === 'aurora-dawn' || theme.layout === 'aurora-night' || theme.layout === 'aurora-mist') && (
          <div className="flex items-center gap-[2px]">
            <span className="h-[3px] w-[3px] rounded-full bg-[#F87171]" />
            <span className="h-[3px] w-[3px] rounded-full bg-[#FBBF24]" />
            <span className="h-[3px] w-[3px] rounded-full bg-[#34D399]" />
          </div>
        )}

        {theme.layout === 'apple-note' && (
          <span className="-mx-1.5 -mt-1.5 block h-[3px]" style={{ backgroundColor: accent }} />
        )}

        {theme.layout === 'spotlight-card' && (
          <div className="flex justify-center">
            <span className="h-[2px] w-4 rounded-full" style={{ backgroundColor: accent }} />
          </div>
        )}

        {(theme.layout === 'museum-gold' || theme.layout === 'forest' || theme.layout === 'vermilion') && (
          <span
            className="pointer-events-none absolute inset-[3px] rounded-[2px] border"
            style={{ borderColor: rule }}
          />
        )}

        {theme.layout === 'vinyl' && (
          <span
            className="absolute -right-2.5 top-2 h-6 w-6 rounded-full border-2"
            style={{ backgroundColor: '#0A0A0C', borderColor: accent }}
          />
        )}

        {theme.layout === 'ticket' && (
          <>
            <span
              className="absolute -left-[3px] bottom-2.5 h-1.5 w-1.5 rounded-full"
              style={{ background: stage.background }}
            />
            <span
              className="absolute -right-[3px] bottom-2.5 h-1.5 w-1.5 rounded-full"
              style={{ background: stage.background }}
            />
          </>
        )}

        {theme.layout === 'pure-canvas' ? null : theme.isVertical ? (
          <div className="my-auto flex h-[62%] justify-center gap-1 py-0.5">
            <span className="h-full w-[1.5px] rounded-full opacity-75" style={{ backgroundColor: accent }} />
            <span className="h-[88%] w-[1.5px] rounded-full opacity-65" style={{ backgroundColor: line }} />
            <span className="h-[74%] w-[1.5px] rounded-full opacity-55" style={{ backgroundColor: line }} />
            <span className="self-end h-[5px] w-[5px] rounded-[1px]" style={{ backgroundColor: accent }} />
          </div>
        ) : (
          <div className={`my-auto space-y-[2.5px] ${theme.layout === 'cinema' || theme.layout === 'museum-gold' || theme.layout === 'spotlight-card' ? 'flex flex-col items-center' : ''}`}>
            <span className="block h-[2.5px] w-[78%] rounded-full opacity-90" style={{ backgroundColor: line }} />
            <span className="block h-[2px] w-[92%] rounded-full opacity-45" style={{ backgroundColor: muted }} />
            <span className="block h-[2px] w-[66%] rounded-full opacity-45" style={{ backgroundColor: muted }} />
          </div>
        )}

        {theme.layout === 'polaroid' ? (
          <span className="-mx-1.5 -mb-1.5 block h-2.5 bg-white/95" />
        ) : theme.layout === 'receipt-memo' ? (
          <span className="mx-auto block h-[3px] w-5 opacity-45" style={{ backgroundColor: line }} />
        ) : (
          <span className="block h-[2px] w-3.5 rounded-full" style={{ backgroundColor: accent }} />
        )}
      </span>
    </span>
  );
}
