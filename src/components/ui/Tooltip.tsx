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
        className={`pointer-events-none absolute z-40 flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-stone-900/95 px-2 py-1 text-[11px] font-medium text-stone-50 opacity-0 shadow-lg ring-1 ring-white/10 backdrop-blur-xs transition duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 ${sideClass} ${alignClass}`}
      >
        <span>{content}</span>
        {shortcut && (
          <kbd className="rounded bg-white/15 px-1 py-0.5 font-mono text-[10px] leading-none text-stone-200">
            {shortcut}
          </kbd>
        )}
      </span>
    </span>
  );
}
