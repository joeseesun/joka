/**
 * [INPUT]: depends on react, lucide-react icons, CanvasElement/CanvasElementColorMode/FloatingImageFrameStyle/PosterFont/PosterTheme from ../core/types, isFreeTextElement/LayerReorderOp from ../core/canvasElements
 * [OUTPUT]: exports CanvasElementToolbar (contextual Figma/Canva typography & layer bar for freeform text, art text, floating images, drawings, stickers, icons, shapes) and CanvasElementContextMenu (right-click Z-order menu)
 * [POS]: contextual selection toolbar and right-click menu companion to CanvasElementLayer inside components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useState } from 'react';
import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Bold,
  ChevronDown,
  ClipboardPaste,
  Copy,
  CopyCheck,
  FlipHorizontal2,
  Italic,
  Layers,
  Lock,
  Minus,
  Paintbrush,
  PenLine,
  Plus,
  RotateCcw,
  Scissors,
  Trash2,
} from 'lucide-react';
import { isFreeTextElement, type LayerReorderOp } from '../core/canvasElements';
import type {
  CanvasElement,
  CanvasElementColorMode,
  FloatingImageFrameStyle,
  PosterFont,
  PosterTheme,
} from '../core/types';

const CUSTOM_SWATCHES = ['#181426', '#FFFFFF', '#7C3AED', '#E11D48', '#F59E0B', '#10B981', '#0EA5E9'];

const FRAME_CYCLE: Array<{ id: FloatingImageFrameStyle; label: string }> = [
  { id: 'rounded', label: '圆角' },
  { id: 'shadow', label: '浮影' },
  { id: 'polaroid', label: '拍立得' },
  { id: 'circle', label: '圆形' },
  { id: 'arch', label: '拱窗' },
  { id: 'clean', label: '无框' },
];

const TEXT_BG_CYCLE: Array<{ id: NonNullable<CanvasElement['textBgStyle']>; label: string }> = [
  { id: 'none', label: '无底' },
  { id: 'glass', label: '磨砂' },
  { id: 'light', label: '白卡' },
  { id: 'dark', label: '深卡' },
  { id: 'accent', label: '点睛底' },
];

interface CanvasElementToolbarProps {
  el: CanvasElement;
  activeTheme: PosterTheme;
  fonts: PosterFont[];
  rotation: number;
  placeBelow?: boolean;
  onStartEditText: () => void;
  onUpdate: (patch: Partial<CanvasElement>) => void;
  onReorder?: (op: LayerReorderOp) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onCutout?: () => void;
}

export function CanvasElementToolbar({
  el,
  activeTheme,
  fonts,
  rotation,
  placeBelow = false,
  onStartEditText,
  onUpdate,
  onReorder,
  onDuplicate,
  onDelete,
  onCutout,
}: CanvasElementToolbarProps) {
  const [fontOpen, setFontOpen] = useState(false);

  const isFreeText = isFreeTextElement(el);
  const isImage = el.kind === 'image';
  const isArtText = el.kind === 'text' && !isFreeText;
  const canRecolor = el.kind !== 'sticker' && !isImage;
  const curLayer = el.layer ?? 'front';
  const curFrame = el.frameStyle ?? 'rounded';
  const frameLabel = FRAME_CYCLE.find((f) => f.id === curFrame)?.label ?? '圆角';
  const curTextBg = el.textBgStyle ?? 'none';
  const textBgLabel = TEXT_BG_CYCLE.find((b) => b.id === curTextBg)?.label ?? '无底';
  const currentFont = el.fontId ? fonts.find((f) => f.id === el.fontId) : undefined;
  const curFontSize = Math.round(el.fontSize ?? 44);
  const curAlign = el.textAlign ?? 'left';

  const posClass = placeBelow
    ? isFreeText
      ? '-bottom-20'
      : '-bottom-12'
    : isFreeText
      ? '-top-[74px]'
      : '-top-10';

  return (
    <div
      data-joka-interactive="toolbar"
      style={rotation ? { transform: `translateX(-50%) rotate(${-rotation}deg)` } : undefined}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={`absolute ${posClass} left-1/2 z-35 flex flex-col items-center gap-1 ${
        rotation ? '' : '-translate-x-1/2'
      }`}
    >
      {/* Freeform Text Row 1: Font Picker + Size + Bold/Italic + Alignment + Bg */}
      {isFreeText && (
        <div className="relative flex items-center gap-1 rounded-lg bg-[#181426]/94 px-1.5 py-1 text-[10px] text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md">
          <button
            type="button"
            onClick={onStartEditText}
            className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded bg-[#7C3AED] px-1.5 py-0.5 font-semibold text-white hover:bg-[#6D28D9]"
          >
            <PenLine size={10} />
            <span>改字</span>
          </button>

          {/* Custom Font Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setFontOpen((v) => !v)}
              className="inline-flex max-w-[96px] shrink-0 items-center gap-0.5 whitespace-nowrap rounded bg-white/10 px-1.5 py-0.5 font-medium text-white hover:bg-white/18"
            >
              <span className="truncate">{currentFont?.name ?? '跟随海报字体'}</span>
              <ChevronDown size={10} className="shrink-0 opacity-75" />
            </button>
            {fontOpen && (
              <div
                data-joka-interactive="toolbar"
                className="absolute left-0 top-full z-50 mt-1.5 max-h-56 w-44 overflow-y-auto rounded-xl border border-white/15 bg-[#181426]/96 p-1 text-[11px] text-white shadow-2xl backdrop-blur-xl"
              >
                <button
                  type="button"
                  onClick={() => {
                    onUpdate({ fontId: undefined });
                    setFontOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2 py-1 text-left ${
                    !el.fontId ? 'bg-[#7C3AED] text-white' : 'text-white/85 hover:bg-white/10'
                  }`}
                >
                  <span>跟随海报字体</span>
                </button>
                {fonts.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      onUpdate({ fontId: f.id });
                      setFontOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2 py-1 text-left ${
                      el.fontId === f.id
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-white/85 hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate">{f.name}</span>
                    <span className="ml-1 shrink-0 text-[9px] text-white/50">{f.tag}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <span className="h-3 w-px bg-white/15" />

          {/* Font Size Step Controls */}
          <div className="inline-flex items-center gap-0.5">
            <button
              type="button"
              aria-label="减小字号"
              onClick={() => onUpdate({ fontSize: Math.max(16, curFontSize - 4) })}
              className="rounded p-0.5 text-white/85 hover:bg-white/15 hover:text-white"
            >
              <Minus size={10} />
            </button>
            <span className="min-w-[26px] text-center font-mono text-[10px] font-semibold">
              {curFontSize}
            </span>
            <button
              type="button"
              aria-label="增大字号"
              onClick={() => onUpdate({ fontSize: Math.min(180, curFontSize + 4) })}
              className="rounded p-0.5 text-white/85 hover:bg-white/15 hover:text-white"
            >
              <Plus size={10} />
            </button>
          </div>

          <span className="h-3 w-px bg-white/15" />

          <button
            type="button"
            aria-label="加粗"
            onClick={() =>
              onUpdate({ fontWeight: el.fontWeight === 'bold' ? 'normal' : 'bold' })
            }
            className={`rounded p-1 transition-colors ${
              el.fontWeight === 'bold'
                ? 'bg-[#7C3AED] text-white'
                : 'text-white/80 hover:bg-white/15 hover:text-white'
            }`}
          >
            <Bold size={10.5} />
          </button>
          <button
            type="button"
            aria-label="斜体"
            onClick={() => onUpdate({ fontItalic: !el.fontItalic })}
            className={`rounded p-1 transition-colors ${
              el.fontItalic
                ? 'bg-[#7C3AED] text-white'
                : 'text-white/80 hover:bg-white/15 hover:text-white'
            }`}
          >
            <Italic size={10.5} />
          </button>

          <span className="h-3 w-px bg-white/15" />

          {(
            [
              { id: 'left' as const, icon: AlignLeft, label: '左对齐' },
              { id: 'center' as const, icon: AlignCenter, label: '居中对齐' },
              { id: 'right' as const, icon: AlignRight, label: '右对齐' },
            ] as const
          ).map((a) => {
            const Icon = a.icon;
            return (
              <button
                key={a.id}
                type="button"
                aria-label={a.label}
                onClick={() => onUpdate({ textAlign: a.id })}
                className={`rounded p-1 transition-colors ${
                  curAlign === a.id
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-white/80 hover:bg-white/15 hover:text-white'
                }`}
              >
                <Icon size={10.5} />
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              const idx = TEXT_BG_CYCLE.findIndex((b) => b.id === curTextBg);
              const next = TEXT_BG_CYCLE[(idx + 1) % TEXT_BG_CYCLE.length]!;
              onUpdate({ textBgStyle: next.id });
            }}
            className="shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-white/85 hover:bg-white/15 hover:text-white"
          >
            {textBgLabel}
          </button>
        </div>
      )}

      {/* Main Row: Layer + Image/ArtText + Color + Opacity + Duplicate + Delete */}
      <div className="flex items-center gap-1 rounded-lg bg-[#181426]/92 px-1.5 py-1 text-[10px] text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md">
        <button
          type="button"
          onClick={() =>
            onUpdate({
              layer: curLayer === 'behind' ? 'front' : 'behind',
            })
          }
          className={`inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1.5 py-0.5 font-medium transition-colors ${
            curLayer === 'behind'
              ? 'bg-[#7C3AED] text-white'
              : 'text-white/85 hover:bg-white/15 hover:text-white'
          }`}
        >
          <Layers size={10} />
          <span>{curLayer === 'behind' ? '衬于字下' : '浮于字上'}</span>
        </button>

        {onReorder && (
          <>
            <button
              type="button"
              aria-label="上移一层"
              onClick={() => onReorder('up')}
              className="rounded p-1 text-white/80 hover:bg-white/15 hover:text-white"
            >
              <ArrowUp size={10.5} />
            </button>
            <button
              type="button"
              aria-label="下移一层"
              onClick={() => onReorder('down')}
              className="rounded p-1 text-white/80 hover:bg-white/15 hover:text-white"
            >
              <ArrowDown size={10.5} />
            </button>
          </>
        )}

        {isImage && (
          <>
            <button
              type="button"
              onClick={() => {
                const idx = FRAME_CYCLE.findIndex((f) => f.id === curFrame);
                const next = FRAME_CYCLE[(idx + 1) % FRAME_CYCLE.length]!;
                onUpdate({ frameStyle: next.id });
              }}
              className="shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 font-medium text-white/85 hover:bg-white/15 hover:text-white"
            >
              {frameLabel}
            </button>
            {onCutout && (
              <button
                type="button"
                onClick={onCutout}
                className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1.5 py-0.5 font-medium text-white/85 hover:bg-white/15 hover:text-white"
              >
                <Scissors size={10} />
                <span>抠底</span>
              </button>
            )}
          </>
        )}

        {isArtText && (
          <button
            type="button"
            onClick={onStartEditText}
            className="shrink-0 whitespace-nowrap rounded bg-white/15 px-1.5 py-0.5 font-medium text-white hover:bg-[#7C3AED]"
          >
            改字
          </button>
        )}

        {canRecolor && (
          <>
            {(
              [
                { id: 'theme-ink' as CanvasElementColorMode, label: '墨色' },
                { id: 'theme-accent' as CanvasElementColorMode, label: isArtText ? '预设' : '点睛' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onUpdate({ colorMode: m.id })}
                className={`shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 font-medium transition-colors ${
                  el.colorMode === m.id
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-white/80 hover:bg-white/15 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
            <div className="mx-0.5 flex items-center gap-0.5">
              {CUSTOM_SWATCHES.slice(0, isFreeText ? 6 : 5).map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`颜色 ${hex}`}
                  onClick={() => onUpdate({ colorMode: 'custom', customColor: hex })}
                  className={`h-3 w-3 shrink-0 rounded-full ring-1 ${
                    el.colorMode === 'custom' && el.customColor === hex
                      ? 'ring-2 ring-white'
                      : 'ring-white/30'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              {isFreeText && (
                <label
                  aria-label="自定义字色"
                  className="relative flex h-3.5 w-3.5 cursor-pointer items-center justify-center overflow-hidden rounded-full ring-1 ring-white/45"
                  style={{
                    background:
                      'conic-gradient(#ef4444, #f59e0b, #10b981, #3b82f6, #8b5cf6, #ef4444)',
                  }}
                >
                  <input
                    type="color"
                    value={el.customColor || activeTheme.ink || '#181426'}
                    onChange={(e) =>
                      onUpdate({ colorMode: 'custom', customColor: e.target.value })
                    }
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </label>
              )}
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => {
            const nextOp = el.opacity > 0.85 ? 0.65 : el.opacity > 0.5 ? 0.35 : 1;
            onUpdate({ opacity: nextOp });
          }}
          className="shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[9.5px] text-white/85 hover:bg-white/15"
        >
          {Math.round((el.opacity ?? 1) * 100)}%
        </button>
          <button
            type="button"
            aria-label="复制元素"
            onClick={onDuplicate}
            className="rounded p-1 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <Copy size={11} />
          </button>
          {el.kind !== 'text' && (
            <button
              type="button"
              aria-label="水平翻转"
              onClick={() => onUpdate({ flipX: !el.flipX })}
              className={`rounded p-1 transition-colors ${
                el.flipX
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-white/80 hover:bg-white/15 hover:text-white'
              }`}
            >
              <FlipHorizontal2 size={11} />
            </button>
          )}
          {isImage &&
            el.naturalAspect &&
            Math.abs(el.aspect - el.naturalAspect) > 0.03 && (
              <button
                type="button"
                aria-label="恢复原图比例"
                onClick={() => onUpdate({ aspect: el.naturalAspect })}
                className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1 py-0.5 text-white/85 hover:bg-white/15 hover:text-white"
              >
                <RotateCcw size={9.5} />
                <span>原图</span>
              </button>
            )}
        <button
          type="button"
          aria-label="删除元素"
          onClick={onDelete}
          className="rounded p-1 text-rose-300 hover:bg-rose-500/25 hover:text-rose-200"
        >
          <Trash2 size={11} />
        </button>
      </div>
    </div>
  );
}

interface CanvasElementContextMenuProps {
  target: CanvasElement;
  xPct: number;
  yPct: number;
  slideTotal?: number;
  hasCopiedStyle?: boolean;
  hasCopiedElements?: boolean;
  onReorder?: (op: LayerReorderOp) => void;
  onAlignCenterX?: () => void;
  onAlignCenterY?: () => void;
  onCopyStyle?: () => void;
  onPasteStyle?: () => void;
  onCopyElement?: () => void;
  onPasteElements?: () => void;
  onApplyToAllSlides?: () => void;
  onToggleFlipX?: () => void;
  onToggleLock?: () => void;
  onToggleLayer: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function CanvasElementContextMenu({
  target,
  xPct,
  yPct,
  slideTotal = 1,
  hasCopiedStyle = false,
  hasCopiedElements = false,
  onReorder,
  onAlignCenterX,
  onAlignCenterY,
  onCopyStyle,
  onPasteStyle,
  onCopyElement,
  onPasteElements,
  onApplyToAllSlides,
  onToggleFlipX,
  onToggleLock,
  onToggleLayer,
  onDuplicate,
  onDelete,
  onClose,
}: CanvasElementContextMenuProps) {
  const isBehind = (target.layer ?? 'front') === 'behind';

  return (
    <div
      data-joka-interactive="menu"
      data-joka-el-menu="true"
      style={{ left: `${xPct}%`, top: `${yPct}%` }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="pointer-events-auto absolute z-50 w-44 rounded-xl border border-white/15 bg-[#181426]/95 p-1 text-[11.5px] text-white shadow-2xl backdrop-blur-xl"
    >
      {onReorder && (
        <>
          <button
            type="button"
            onClick={() => {
              onReorder('top');
              onClose();
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
          >
            <span className="inline-flex items-center gap-2">
              <ArrowUpToLine size={12} />
              <span>置于顶层</span>
            </span>
            <span className="font-mono text-[10px] text-white/45">⌘]</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onReorder('up');
              onClose();
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
          >
            <span className="inline-flex items-center gap-2">
              <ArrowUp size={12} />
              <span>上移一层</span>
            </span>
            <span className="font-mono text-[10px] text-white/45">]</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onReorder('down');
              onClose();
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
          >
            <span className="inline-flex items-center gap-2">
              <ArrowDown size={12} />
              <span>下移一层</span>
            </span>
            <span className="font-mono text-[10px] text-white/45">[</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onReorder('bottom');
              onClose();
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
          >
            <span className="inline-flex items-center gap-2">
              <ArrowDownToLine size={12} />
              <span>置于底层</span>
            </span>
            <span className="font-mono text-[10px] text-white/45">⌘[</span>
          </button>
          <div className="my-0.5 h-px bg-white/10" />
        </>
      )}
      <button
        type="button"
        onClick={() => {
          onToggleLayer();
          onClose();
        }}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
      >
        <Layers size={12} />
        <span>{isBehind ? '改为浮于文字上方' : '改为衬于文字下方'}</span>
      </button>
      {(onAlignCenterX || onAlignCenterY) && (
        <div className="grid grid-cols-2 gap-0.5 px-0.5 py-0.5">
          {onAlignCenterX && (
            <button
              type="button"
              onClick={() => {
                onAlignCenterX();
                onClose();
              }}
              className="inline-flex items-center justify-center gap-1 rounded-lg py-1 text-[10.5px] text-white/85 hover:bg-white/10 hover:text-white"
            >
              <AlignHorizontalJustifyCenter size={11} />
              <span>水平居中</span>
            </button>
          )}
          {onAlignCenterY && (
            <button
              type="button"
              onClick={() => {
                onAlignCenterY();
                onClose();
              }}
              className="inline-flex items-center justify-center gap-1 rounded-lg py-1 text-[10.5px] text-white/85 hover:bg-white/10 hover:text-white"
            >
              <AlignVerticalJustifyCenter size={11} />
              <span>垂直居中</span>
            </button>
          )}
        </div>
      )}
      {onCopyStyle && (
        <button
          type="button"
          onClick={() => {
            onCopyStyle();
            onClose();
          }}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
        >
          <span className="inline-flex items-center gap-2">
            <Paintbrush size={12} />
            <span>拷贝样式</span>
          </span>
          <span className="font-mono text-[10px] text-white/45">⌥⌘C</span>
        </button>
      )}
      {hasCopiedStyle && onPasteStyle && (
        <button
          type="button"
          onClick={() => {
            onPasteStyle();
            onClose();
          }}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[#DDD6FE] hover:bg-white/10"
        >
          <span className="inline-flex items-center gap-2">
            <Paintbrush size={12} />
            <span>粘贴样式</span>
          </span>
          <span className="font-mono text-[10px] text-white/45">⌥⌘V</span>
        </button>
      )}
      {onToggleFlipX && target.kind !== 'text' && (
        <button
          type="button"
          onClick={() => {
            onToggleFlipX();
            onClose();
          }}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
        >
          <span className="inline-flex items-center gap-2">
            <FlipHorizontal2 size={12} />
            <span>{target.flipX ? '取消水平翻转' : '水平镜像翻转'}</span>
          </span>
          <span className="font-mono text-[10px] text-white/45">⇧H</span>
        </button>
      )}
      {onToggleLock && (
        <button
          type="button"
          onClick={() => {
            onToggleLock();
            onClose();
          }}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
        >
          <span className="inline-flex items-center gap-2">
            <Lock size={12} />
            <span>锁定图层</span>
          </span>
          <span className="font-mono text-[10px] text-white/45">⌘L</span>
        </button>
      )}
      {onCopyElement && (
        <button
          type="button"
          onClick={() => {
            onCopyElement();
            onClose();
          }}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
        >
          <span className="inline-flex items-center gap-2">
            <Copy size={12} />
            <span>复制元素</span>
          </span>
          <span className="font-mono text-[10px] text-white/45">⌘C</span>
        </button>
      )}
      {hasCopiedElements && onPasteElements && (
        <button
          type="button"
          onClick={() => {
            onPasteElements();
            onClose();
          }}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[#DDD6FE] hover:bg-white/10"
        >
          <span className="inline-flex items-center gap-2">
            <ClipboardPaste size={12} />
            <span>粘贴到当前页</span>
          </span>
          <span className="font-mono text-[10px] text-white/45">⌘V</span>
        </button>
      )}
      {slideTotal > 1 && onApplyToAllSlides && (
        <button
          type="button"
          onClick={() => {
            onApplyToAllSlides();
            onClose();
          }}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[#DDD6FE] hover:bg-white/10"
        >
          <span className="inline-flex items-center gap-2">
            <CopyCheck size={12} />
            <span>复制到所有页</span>
          </span>
          <span className="font-mono text-[10px] text-white/45">{slideTotal} 张</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          onDuplicate();
          onClose();
        }}
        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
      >
        <span className="inline-flex items-center gap-2">
          <Copy size={12} />
          <span>复制一份</span>
        </span>
        <span className="font-mono text-[10px] text-white/45">⌘D</span>
      </button>
      <div className="my-0.5 h-px bg-white/10" />
      <button
        type="button"
        onClick={() => {
          onDelete();
          onClose();
        }}
        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-rose-300 hover:bg-rose-500/20"
      >
        <span className="inline-flex items-center gap-2">
          <Trash2 size={12} />
          <span>删除</span>
        </span>
        <span className="font-mono text-[10px] text-rose-300/70">Del</span>
      </button>
    </div>
  );
}
