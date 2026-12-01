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
    <section
      className={`overflow-hidden rounded-xl border transition-shadow ${
        isOpen
          ? 'border-[#DFDAEE] bg-white shadow-[0_6px_20px_-10px_rgba(45,29,88,0.10)]'
          : 'border-[#E6E3F0] bg-[#F7F6FC]'
      }`}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={handleToggle}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition hover:bg-[#F2EFFA]/80"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-[12px] font-semibold text-[#181426]">
            {title}
          </span>
          {status && (
            <span className="truncate rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#57506E] ring-1 ring-[#E6E3F0]">
              {status}
            </span>
          )}
        </div>
        <ChevronDown
          size={14}
          className={`shrink-0 text-[#8C85A3] transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-[#7C3AED]' : ''
          }`}
        />
      </button>
      {isOpen && (
        <div className="space-y-3 border-t border-[#ECE9F5] bg-white p-3">
          {children}
        </div>
      )}
    </section>
  );
}
