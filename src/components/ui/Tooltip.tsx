/**
 * [INPUT]: depends on react
 * [OUTPUT]: exports Tooltip custom lightweight floating hint component with optional keyboard shortcut badge; disabled hides it while an attached Popover is open
 * [POS]: custom overlay tooltip primitive inside components/ui/, replacing native browser title attributes
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { ReactNode } from 'react';

interface TooltipProps {
  content: string;
  shortcut?: string;
  side?: 'top' | 'bottom';
  align?: 'center' | 'left' | 'right';
  disabled?: boolean;
  children: ReactNode;
}

export function Tooltip({
  content,
  shortcut,
  side = 'bottom',
  align = 'center',
  disabled = false,
  children,
}: TooltipProps) {
  if (disabled) return <span className="relative inline-flex">{children}</span>;

  const sideClass = side === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5';
  const alignClass =
    align === 'right'
      ? 'right-0'
      : align === 'left'
        ? 'left-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none absolute z-40 flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1B1530]/95 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-[0_8px_24px_-6px_rgba(24,20,38,0.45)] ring-1 ring-white/12 backdrop-blur-md transition duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 ${sideClass} ${alignClass}`}
      >
        <span>{content}</span>
        {shortcut && (
          <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] leading-none text-[#E9D5FF]">
            {shortcut}
          </kbd>
        )}
      </span>
    </span>
  );
}
