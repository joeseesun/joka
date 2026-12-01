/**
 * [INPUT]: depends on react and lucide-react ChevronDown
 * [OUTPUT]: exports DisclosureCard progressive-disclosure collapsible section primitive
 * [POS]: shared UI accordion primitive inside components/ui/ keeping Studio calm on first load
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

interface DisclosureCardProps {
  title: string;
  status?: string;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  children: ReactNode;
}

export function DisclosureCard({
  title,
  status,
  defaultOpen = false,
  open: controlledOpen,
  onToggle,
  children,
}: DisclosureCardProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const handleToggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) setInternalOpen(next);
    onToggle?.(next);
  };

  return (
    <section className="overflow-hidden rounded-xl border border-stone-200/80 bg-stone-50/55">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={handleToggle}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition hover:bg-stone-100/70"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-[12px] font-semibold text-stone-700">
            {title}
          </span>
          {status && (
            <span className="truncate rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-stone-500 ring-1 ring-stone-200/80">
              {status}
            </span>
          )}
        </div>
        <ChevronDown
          size={14}
          className={`shrink-0 text-stone-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
      {isOpen && (
        <div className="space-y-3 border-t border-stone-200/70 bg-white/70 p-3">
          {children}
        </div>
      )}
    </section>
  );
}
