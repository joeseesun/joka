/**
 * [INPUT]: depends on react and react-dom (createPortal)
 * [OUTPUT]: exports Tooltip custom lightweight floating hint component rendered via document.body fixed portal on hover/focus (never inflates scrollWidth or gets clipped by overflow containers)
 * [POS]: custom overlay tooltip primitive inside components/ui/, replacing native browser title attributes
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface TooltipProps {
  content: string;
  shortcut?: string;
  side?: 'top' | 'bottom';
  align?: 'center' | 'left' | 'right';
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

const VIEWPORT_PAD = 8;
const GAP = 6;

export function Tooltip({
  content,
  shortcut,
  side = 'bottom',
  align = 'center',
  disabled = false,
  className = '',
  children,
}: TooltipProps) {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tipRef = useRef<HTMLSpanElement | null>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; ready: boolean }>({
    top: -9999,
    left: -9999,
    ready: false,
  });

  const updatePosition = useCallback(() => {
    const anchor = triggerRef.current;
    const tip = tipRef.current;
    if (!anchor || !tip) return;
    const ar = anchor.getBoundingClientRect();
    const tr = tip.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left =
      align === 'left'
        ? ar.left
        : align === 'right'
          ? ar.right - tr.width
          : ar.left + ar.width / 2 - tr.width / 2;
    left = Math.max(VIEWPORT_PAD, Math.min(vw - tr.width - VIEWPORT_PAD, left));

    let top = side === 'top' ? ar.top - tr.height - GAP : ar.bottom + GAP;
    if (side === 'bottom' && top + tr.height > vh - VIEWPORT_PAD) {
      top = ar.top - tr.height - GAP;
    } else if (side === 'top' && top < VIEWPORT_PAD) {
      top = ar.bottom + GAP;
    }
    top = Math.max(VIEWPORT_PAD, Math.min(vh - tr.height - VIEWPORT_PAD, top));

    setPos({ top, left, ready: true });
  }, [align, side]);

  useLayoutEffect(() => {
    if (!open) {
      setPos((p) => (p.ready ? { top: -9999, left: -9999, ready: false } : p));
      return;
    }
    updatePosition();
    const onReposition = () => updatePosition();
    window.addEventListener('scroll', onReposition, true);
    window.addEventListener('resize', onReposition);
    return () => {
      window.removeEventListener('scroll', onReposition, true);
      window.removeEventListener('resize', onReposition);
    };
  }, [open, content, updatePosition]);

  const wrapperClass = `relative inline-flex ${className}`.trim();
  if (disabled || !content) {
    return <span className={wrapperClass}>{children}</span>;
  }

  return (
    <span
      ref={triggerRef}
      className={wrapperClass}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocusCapture={() => setOpen(true)}
      onBlurCapture={() => setOpen(false)}
    >
      {children}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            ref={tipRef}
            role="tooltip"
            style={{ top: pos.top, left: pos.left }}
            className={`pointer-events-none fixed z-[100] flex max-w-[300px] items-center gap-1.5 rounded-lg bg-[#1B1530]/95 px-2.5 py-1 text-[11px] font-medium leading-snug text-white shadow-[0_8px_24px_-6px_rgba(24,20,38,0.45)] ring-1 ring-white/12 backdrop-blur-md transition-opacity duration-100 ${
              pos.ready ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <span>{content}</span>
            {shortcut && (
              <kbd className="shrink-0 rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] leading-none text-[#E9D5FF]">
                {shortcut}
              </kbd>
            )}
          </span>,
          document.body,
        )}
    </span>
  );
}
