/**
 * [INPUT]: depends on lucide-react icons and AlignOp/DistributeOp from ../core/smartGuides
 * [OUTPUT]: exports CanvasMultiSelectBar floating Figma/Keynote align, distribute, batch-duplicate, and batch-delete toolbar for multi-selected canvas elements
 * [POS]: multi-select contextual toolbar companion to CanvasElementLayer inside src/components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  Copy,
  CopyCheck,
  Trash2,
} from 'lucide-react';
import type { AlignOp, DistributeOp } from '../core/smartGuides';

interface CanvasMultiSelectBarProps {
  count: number;
  slideTotal?: number;
  leftPct: number;
  topPct: number;
  placeBelow?: boolean;
  onAlign: (op: AlignOp) => void;
  onDistribute: (op: DistributeOp) => void;
  onDuplicate: () => void;
  onApplyToAllSlides?: () => void;
  onDelete: () => void;
}

export function CanvasMultiSelectBar({
  count,
  slideTotal = 1,
  leftPct,
  topPct,
  placeBelow = false,
  onAlign,
  onDistribute,
  onDuplicate,
  onApplyToAllSlides,
  onDelete,
}: CanvasMultiSelectBarProps) {
  return (
    <div
      data-joka-interactive="toolbar"
      style={{
        left: `${Math.max(12, Math.min(88, leftPct))}%`,
        top: `${topPct}%`,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={`pointer-events-auto absolute z-40 flex -translate-x-1/2 items-center gap-0.5 rounded-lg bg-[#181426]/95 px-1.5 py-1 text-[10px] text-white shadow-xl ring-1 ring-white/15 backdrop-blur-md ${
        placeBelow ? 'mt-2' : '-translate-y-full -mt-2'
      }`}
    >
      <span className="shrink-0 whitespace-nowrap rounded bg-[#7C3AED]/85 px-1.5 py-0.5 font-semibold text-white">
        已选 {count} 项
      </span>

      <span className="mx-0.5 h-3 w-px bg-white/15" />

      <button
        type="button"
        aria-label="左对齐"
        onClick={() => onAlign('left')}
        className="rounded p-1 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
      >
        <AlignStartVertical size={11} />
      </button>
      <button
        type="button"
        aria-label="水平居中对齐"
        onClick={() => onAlign('center-x')}
        className="rounded p-1 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
      >
        <AlignCenterVertical size={11} />
      </button>
      <button
        type="button"
        aria-label="右对齐"
        onClick={() => onAlign('right')}
        className="rounded p-1 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
      >
        <AlignEndVertical size={11} />
      </button>

      <span className="mx-0.5 h-3 w-px bg-white/15" />

      <button
        type="button"
        aria-label="顶对齐"
        onClick={() => onAlign('top')}
        className="rounded p-1 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
      >
        <AlignStartHorizontal size={11} />
      </button>
      <button
        type="button"
        aria-label="垂直居中对齐"
        onClick={() => onAlign('center-y')}
        className="rounded p-1 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
      >
        <AlignCenterHorizontal size={11} />
      </button>
      <button
        type="button"
        aria-label="底对齐"
        onClick={() => onAlign('bottom')}
        className="rounded p-1 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
      >
        <AlignEndHorizontal size={11} />
      </button>

      {count >= 3 && (
        <>
          <span className="mx-0.5 h-3 w-px bg-white/15" />
          <button
            type="button"
            aria-label="水平等距分布"
            onClick={() => onDistribute('horizontal')}
            className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1 py-0.5 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
          >
            <AlignHorizontalDistributeCenter size={11} />
            <span>横均分</span>
          </button>
          <button
            type="button"
            aria-label="垂直等距分布"
            onClick={() => onDistribute('vertical')}
            className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1 py-0.5 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
          >
            <AlignVerticalDistributeCenter size={11} />
            <span>竖均分</span>
          </button>
        </>
      )}

      <span className="mx-0.5 h-3 w-px bg-white/15" />

      <button
        type="button"
        aria-label="批量复制"
        onClick={onDuplicate}
        className="rounded p-1 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
      >
        <Copy size={11} />
      </button>
      {slideTotal > 1 && onApplyToAllSlides && (
        <button
          type="button"
          aria-label="复制到所有页"
          onClick={onApplyToAllSlides}
          className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1.5 py-0.5 text-[#DDD6FE] transition-colors hover:bg-white/15 hover:text-white"
        >
          <CopyCheck size={11} />
          <span>全页</span>
        </button>
      )}
      <button
        type="button"
        aria-label="批量删除"
        onClick={onDelete}
        className="rounded p-1 text-rose-300 transition-colors hover:bg-rose-500/25 hover:text-rose-200"
      >
        <Trash2 size={11} />
      </button>
    </div>
  );
}
