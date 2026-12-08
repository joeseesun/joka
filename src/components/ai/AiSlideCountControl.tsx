/**
 * [INPUT]: depends on react, lucide-react (Minus/Plus), Tooltip from ../ui/Tooltip, slide-count constants/clampSlideCount from ../../lib/aiPrompts
 * [OUTPUT]: exports AiSlideCountControl preset + custom stepper/numeric input selector (2-18 slides) with optional suggested count pill
 * [POS]: slide count selector inside src/components/ai/, embedded in AiStudioModal parameter bar
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import {
  MAX_SLIDE_COUNT,
  MIN_SLIDE_COUNT,
  PRESET_SLIDE_COUNTS,
  clampSlideCount,
} from '../../lib/aiPrompts';
import { Tooltip } from '../ui/Tooltip';

interface AiSlideCountControlProps {
  value: number;
  onChange: (next: number) => void;
  suggestedCount?: number | null;
  disabled?: boolean;
}

export function AiSlideCountControl({
  value,
  onChange,
  suggestedCount = null,
  disabled = false,
}: AiSlideCountControlProps) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const isPreset = PRESET_SLIDE_COUNTS.includes(
    value as (typeof PRESET_SLIDE_COUNTS)[number],
  );

  const commitDraft = (raw: string) => {
    const parsed = Number.parseInt(raw.trim(), 10);
    const next = Number.isNaN(parsed) ? value : clampSlideCount(parsed);
    setDraft(String(next));
    if (next !== value) {
      onChange(next);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-1.5">
        <span className="shrink-0 whitespace-nowrap text-[11.5px] font-semibold text-[#57506E]">
          页数
        </span>

        <div className="flex min-w-0 items-center gap-1.5">
          <div className="inline-flex shrink-0 rounded-lg border border-[#E6E3F0] bg-white p-0.5">
            {PRESET_SLIDE_COUNTS.map((n) => (
              <button
                key={n}
                type="button"
                disabled={disabled}
                onClick={() => onChange(n)}
                className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors disabled:opacity-45 ${
                  value === n
                    ? 'bg-[#181426] text-white'
                    : 'text-[#57506E] hover:text-[#181426]'
                }`}
              >
                {n}
              </button>
            ))}
          </div>

          <div
            className={`inline-flex shrink-0 items-center rounded-lg border p-0.5 transition-colors ${
              !isPreset
                ? 'border-[#7C3AED] bg-[#F4F0FF]'
                : 'border-[#E6E3F0] bg-white'
            }`}
          >
            <Tooltip content={`减少卡片（最少 ${MIN_SLIDE_COUNT} 张）`} side="bottom">
              <button
                type="button"
                aria-label="减少生成卡片数量"
                disabled={disabled || value <= MIN_SLIDE_COUNT}
                onClick={() => onChange(clampSlideCount(value - 1))}
                className="inline-flex h-5 w-5 items-center justify-center rounded text-[#57506E] transition-colors hover:bg-[#F5F4FA] hover:text-[#181426] disabled:opacity-35"
              >
                <Minus size={11} />
              </button>
            </Tooltip>

            <div className="flex items-center px-0.5">
              <input
                type="text"
                inputMode="numeric"
                aria-label="自定义生成卡片数量"
                disabled={disabled}
                value={draft}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/[^\d]/g, '').slice(0, 2);
                  setDraft(cleaned);
                }}
                onBlur={() => commitDraft(draft)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitDraft(draft);
                    (e.currentTarget as HTMLInputElement).blur();
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    onChange(clampSlideCount(value + 1));
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    onChange(clampSlideCount(value - 1));
                  }
                }}
                className={`w-5 bg-transparent text-center font-mono text-[11px] font-semibold outline-none ${
                  !isPreset ? 'text-[#6D28D9]' : 'text-[#181426]'
                }`}
              />
              <span className="pr-0.5 text-[10px] text-[#8C85A3]">张</span>
            </div>

            <Tooltip content={`增加卡片（最多 ${MAX_SLIDE_COUNT} 张）`} side="bottom" align="right">
              <button
                type="button"
                aria-label="增加生成卡片数量"
                disabled={disabled || value >= MAX_SLIDE_COUNT}
                onClick={() => onChange(clampSlideCount(value + 1))}
                className="inline-flex h-5 w-5 items-center justify-center rounded text-[#57506E] transition-colors hover:bg-[#F5F4FA] hover:text-[#181426] disabled:opacity-35"
              >
                <Plus size={11} />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      {suggestedCount !== null && suggestedCount !== value && (
        <div className="flex items-center justify-end">
          <Tooltip content="根据当前原文长度估算，点击直接应用" side="bottom" align="right">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(suggestedCount)}
              className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#DFD5FA] bg-[#F4F0FF] px-2 py-0.5 text-[10.5px] font-medium text-[#6D28D9] transition-colors hover:border-[#7C3AED] hover:bg-[#EDE9FE] disabled:opacity-45"
            >
              按字数建议 {suggestedCount} 张
            </button>
          </Tooltip>
        </div>
      )}
    </div>
  );
}
