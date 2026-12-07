/**
 * [INPUT]: depends on react, lucide-react icons, CanvasElement from ../core/types, LayerReorderOp from ../core/canvasElements
 * [OUTPUT]: exports CanvasLayersPopover providing Figma-style top-to-bottom canvas layer inspection, selection, Z-order reordering, front/behind toggling, and deletion
 * [POS]: floating layer inspector anchored to PosterPreview bottom HUD Dock inside components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useRef } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Brush,
  Compass,
  Hexagon,
  Image as ImageIcon,
  Layers,
  Lock,
  Smile,
  Trash2,
  Type,
  Unlock,
  X,
} from 'lucide-react';
import type { LayerReorderOp } from '../core/canvasElements';
import type { CanvasElement, CanvasElementKind } from '../core/types';

interface CanvasLayersPopoverProps {
  open: boolean;
  elements: CanvasElement[];
  selectedElementId: string | null;
  hasText: boolean;
  textSnippet: string;
  hasPhoto: boolean;
  onSelectElement: (id: string | null) => void;
  onReorderElement: (id: string, op: LayerReorderOp) => void;
  onToggleElementLayer: (id: string, nextLayer: 'front' | 'behind') => void;
  onToggleElementLock?: (id: string, locked: boolean) => void;
  onDeleteElement: (id: string) => void;
  onClearBodyText?: () => void;
  onDeleteHeroPhoto?: () => void;
  onClose: () => void;
}

const KIND_META: Record<CanvasElementKind, { label: string; icon: typeof Type }> = {
  image: { label: '浮动图', icon: ImageIcon },
  drawing: { label: '涂鸦', icon: Brush },
  text: { label: '艺术字', icon: Type },
  sticker: { label: '贴纸', icon: Smile },
  icon: { label: '图标', icon: Compass },
  shape: { label: '图形', icon: Hexagon },
  decor: { label: '装饰', icon: Hexagon },
};

export function CanvasLayersPopover({
  open,
  elements,
  selectedElementId,
  hasText,
  textSnippet,
  hasPhoto,
  onSelectElement,
  onReorderElement,
  onToggleElementLayer,
  onToggleElementLock,
  onDeleteElement,
  onClearBodyText,
  onDeleteHeroPhoto,
  onClose,
}: CanvasLayersPopoverProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (ref.current?.contains(target) || target?.closest('[data-joka-layers-trigger]')) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose, open]);

  if (!open) return null;

  // Render in visual top-to-bottom order (highest Z-index first)
  const frontElements = [...elements].filter((el) => (el.layer ?? 'front') === 'front').reverse();
  const behindElements = [...elements].filter((el) => el.layer === 'behind').reverse();

  const renderElementRow = (el: CanvasElement, idx: number, total: number, isBehind: boolean) => {
    const meta = KIND_META[el.kind] ?? KIND_META.shape;
    const Icon = meta.icon;
    const active = selectedElementId === el.id;

    return (
      <div
        key={el.id}
        data-joka-interactive="layers"
        onClick={() => {
          if (!el.locked) onSelectElement(el.id);
        }}
        className={`group/row flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 text-[11.5px] transition-colors ${
          active
            ? 'bg-[#F5F0FF] text-[#6D28D9] ring-1 ring-[#DDD6FE]'
            : el.locked
              ? 'text-[#8C85A3] hover:bg-[#F7F6FC]'
              : 'text-[#181426] hover:bg-[#F7F6FC]'
        }`}
      >
        <Icon size={12.5} className={active ? 'shrink-0 text-[#7C3AED]' : 'shrink-0 text-[#8C85A3]'} />
        <div className="min-w-0 flex-1">
          <span className="block truncate font-medium">
            {el.kind === 'text' ? el.textContent || el.label : el.label}
          </span>
          <span className="block text-[9.5px] text-[#8C85A3]">
            {meta.label}
            {el.locked ? ' · 已锁定' : ''}
          </span>
        </div>
        <div
          onClick={(e) => e.stopPropagation()}
          className={`flex shrink-0 items-center gap-0.5 transition-opacity ${
            active || el.locked ? 'opacity-100' : 'opacity-45 group-hover/row:opacity-100'
          }`}
        >
          {onToggleElementLock && (
            <button
              type="button"
              aria-label={el.locked ? '解锁图层' : '锁定图层'}
              onClick={() => {
                onToggleElementLock(el.id, !el.locked);
                if (!el.locked && active) onSelectElement(null);
              }}
              className={`rounded p-1 transition-colors hover:bg-white ${
                el.locked ? 'text-amber-500' : 'text-[#57506E] hover:text-[#181426]'
              }`}
            >
              {el.locked ? <Lock size={11} /> : <Unlock size={11} />}
            </button>
          )}
          <button
            type="button"
            aria-label="上移一层"
            disabled={idx === 0}
            onClick={() => onReorderElement(el.id, 'up')}
            className="rounded p-1 text-[#57506E] hover:bg-white hover:text-[#181426] disabled:opacity-25"
          >
            <ArrowUp size={11} />
          </button>
          <button
            type="button"
            aria-label="下移一层"
            disabled={idx === total - 1}
            onClick={() => onReorderElement(el.id, 'down')}
            className="rounded p-1 text-[#57506E] hover:bg-white hover:text-[#181426] disabled:opacity-25"
          >
            <ArrowDown size={11} />
          </button>
          <button
            type="button"
            aria-label={isBehind ? '移到文字上方' : '移到文字下方'}
            onClick={() => onToggleElementLayer(el.id, isBehind ? 'front' : 'behind')}
            className={`rounded p-1 transition-colors hover:bg-white ${
              isBehind ? 'text-[#7C3AED]' : 'text-[#57506E] hover:text-[#181426]'
            }`}
          >
            <Layers size={11} />
          </button>
          <button
            type="button"
            aria-label={`删除${el.label}`}
            onClick={() => {
              onDeleteElement(el.id);
              if (active) onSelectElement(null);
            }}
            className="rounded p-1 text-rose-500 hover:bg-rose-50"
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      ref={ref}
      data-joka-interactive="layers"
      className="w-72 overflow-hidden rounded-2xl border border-[#E6E3F0] bg-white/96 shadow-[0_18px_46px_-12px_rgba(32,20,68,0.28)] backdrop-blur-xl"
    >
      <div className="flex items-center justify-between border-b border-[#F2EFF8] bg-[#FAF9FE] px-3 py-2">
        <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#181426]">
          <Layers size={13} className="text-[#7C3AED]" />
          <span>画布图层</span>
          <span className="rounded-full bg-[#EFEBF9] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6D28D9]">
            {elements.length + (hasText ? 1 : 0) + (hasPhoto ? 1 : 0)}
          </span>
        </div>
        <button
          type="button"
          aria-label="关闭图层面板"
          onClick={onClose}
          className="flex h-6 w-6 items-center justify-center rounded-lg text-[#8C85A3] hover:bg-[#EFEBF9] hover:text-[#181426]"
        >
          <X size={13} />
        </button>
      </div>

      <div className="max-h-72 space-y-2 overflow-y-auto p-2">
        {frontElements.length > 0 && (
          <div className="space-y-0.5">
            <p className="px-2 text-[10px] font-semibold text-[#8C85A3]">浮于文字上方</p>
            {frontElements.map((el, i) => renderElementRow(el, i, frontElements.length, false))}
          </div>
        )}

        {(hasText || hasPhoto) && (
          <div className="space-y-0.5">
            <p className="px-2 text-[10px] font-semibold text-[#8C85A3]">主体内容层</p>
            {hasText && (
              <div className="flex items-center gap-2 rounded-xl bg-[#FAF9FE] px-2 py-1.5 text-[11.5px] text-[#181426]">
                <Type size={12.5} className="shrink-0 text-[#7C3AED]" />
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {textSnippet || '正文文字区'}
                  </span>
                  <span className="block text-[9.5px] text-[#8C85A3]">正文文字层（可自由拖框）</span>
                </div>
                {onClearBodyText && (
                  <button
                    type="button"
                    aria-label="清空正文文字"
                    onClick={onClearBodyText}
                    className="rounded p-1 text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
            )}
            {hasPhoto && (
              <div className="flex items-center gap-2 rounded-xl bg-[#FAF9FE] px-2 py-1.5 text-[11.5px] text-[#181426]">
                <ImageIcon size={12.5} className="shrink-0 text-[#57506E]" />
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-medium">海报主配图</span>
                  <span className="block text-[9.5px] text-[#8C85A3]">顶图 / 底图 / 拍立得</span>
                </div>
                {onDeleteHeroPhoto && (
                  <button
                    type="button"
                    aria-label="删除主配图"
                    onClick={onDeleteHeroPhoto}
                    className="rounded p-1 text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {behindElements.length > 0 && (
          <div className="space-y-0.5">
            <p className="px-2 text-[10px] font-semibold text-[#8C85A3]">衬于文字下方</p>
            {behindElements.map((el, i) => renderElementRow(el, i, behindElements.length, true))}
          </div>
        )}

        {elements.length === 0 && !hasText && !hasPhoto && (
          <p className="py-6 text-center text-[11.5px] text-[#8C85A3]">
            画布为空，点击下方「浮动图 / 素材 / 涂鸦」添加元素
          </p>
        )}
      </div>

      <div className="border-t border-[#F2EFF8] bg-[#FAF9FE] px-3 py-1.5 text-[10px] text-[#8C85A3]">
        点击任意层即选中 · 支持 <span className="font-mono">[ ]</span> 调层 ·{' '}
        <span className="font-mono">⌘D</span> 复制 · <span className="font-mono">Del</span> 删除
      </div>
    </div>
  );
}
