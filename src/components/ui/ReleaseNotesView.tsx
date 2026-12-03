/**
 * [INPUT]: depends on react and parseReleaseNotes from ../../lib/releaseNotes
 * [OUTPUT]: exports ReleaseNotesView formatted changelog renderer with inline code chips and violet bullet dots
 * [POS]: shared UI primitive inside components/ui/ used by UpdatePill and AboutSupportPanel (replaces raw <pre> blocks)
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { ReactNode } from 'react';
import { parseReleaseNotes } from '../../lib/releaseNotes';

interface ReleaseNotesViewProps {
  notes?: string | null;
  emptyText?: string;
}

function renderInlineCode(text: string): ReactNode[] {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="mx-0.5 rounded bg-[#ECE9F5] px-1 py-0.5 font-mono text-[10.5px] font-medium text-[#5B21B6]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

export function ReleaseNotesView({
  notes,
  emptyText = '本次更新包含体验优化与稳定性提升。',
}: ReleaseNotesViewProps) {
  const trimmed = notes?.trim() ?? '';
  const blocks = trimmed ? parseReleaseNotes(trimmed) : [];

  if (blocks.length === 0) {
    return <p className="text-[11.5px] leading-relaxed text-[#57506E]">{emptyText}</p>;
  }

  return (
    <div className="space-y-2 text-[11.5px] leading-relaxed text-[#57506E]">
      {blocks.map((block, idx) => {
        if (block.kind === 'heading') {
          return (
            <h5
              key={idx}
              className="pt-0.5 text-[11.5px] font-bold tracking-tight text-[#181426]"
            >
              {block.text}
            </h5>
          );
        }
        if (block.kind === 'bullet') {
          return (
            <div key={idx} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C3AED]"
              />
              <p className="min-w-0 flex-1">
                {block.lead && (
                  <strong className="font-semibold text-[#181426]">
                    {block.lead}：
                  </strong>
                )}
                <span>{renderInlineCode(block.text)}</span>
              </p>
            </div>
          );
        }
        return (
          <p key={idx} className="text-[#57506E]">
            {renderInlineCode(block.text)}
          </p>
        );
      })}
    </div>
  );
}
