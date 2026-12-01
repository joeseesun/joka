/**
 * [INPUT]: depends on react and Tooltip from ./Tooltip
 * [OUTPUT]: exports Popover trigger + floating panel primitive with outside-click and Esc dismissal
 * [POS]: generic anchored floating panel inside components/ui/; StudioHeader "更多" menu uses it. The host must sit in a raised stacking context (header is z-30), otherwise later siblings cover the panel.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Tooltip } from './Tooltip';

interface PopoverProps {
  label: string;
  trigger: ReactNode;
  width?: string;
  children: (close: () => void) => ReactNode;
}

export function Popover({ label, trigger, width = 'w-64', children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    // 捕获阶段拦截 Esc：只关浮层，不连带关闭整个工作室
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-flex">
      <Tooltip content={label} side="bottom" disabled={open}>
        <button
          type="button"
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition ${
            open
              ? 'border-[#181426] bg-[#181426] text-white shadow-xs'
              : 'border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#D4CEE6] hover:bg-[#F7F6FC] hover:text-[#181426]'
          }`}
        >
          {trigger}
        </button>
      </Tooltip>

      {open && (
        <div
          role="dialog"
          aria-label={label}
          className={`absolute right-0 top-full z-50 mt-2 ${width} max-w-[calc(100vw-24px)] rounded-2xl border border-[#E6E3F0] bg-white p-1.5 text-[#181426] shadow-[0_18px_42px_-12px_rgba(45,29,88,0.22)] ring-1 ring-black/5`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
