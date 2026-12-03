/**
 * [INPUT]: depends on react, lucide-react, and Tooltip from ../ui/Tooltip
 * [OUTPUT]: exports AiCaptionPanel (editable Xiaohongshu caption/tags view) and AiStudioFooter (slide apply action bar)
 * [POS]: extracted bottom workflow views of AiStudioModal inside src/components/ai/ to keep AiStudioModal under 800 lines
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { Check, Copy, Tag } from 'lucide-react';
import { Tooltip } from '../ui/Tooltip';

export function AiCaptionPanel({
  captionText,
  copiedCaption,
  onChangeCaption,
  onCopyCaption,
}: {
  captionText: string;
  copiedCaption: boolean;
  onChangeCaption: (next: string) => void;
  onCopyCaption: () => void;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-[#DFD5FA] bg-[#FAF9FE] p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-bold text-[#181426]">
          小红书配文与推荐标签
        </span>
        <button
          type="button"
          onClick={onCopyCaption}
          className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#181426] px-2.5 text-[11px] font-semibold text-white hover:bg-[#2E2744]"
        >
          {copiedCaption ? <Check size={12} /> : <Copy size={12} />}
          <span>{copiedCaption ? '已复制' : '一键复制全部'}</span>
        </button>
      </div>
      <textarea
        rows={8}
        value={captionText}
        onChange={(e) => onChangeCaption(e.target.value)}
        className="w-full rounded-lg border border-[#E6E3F0] bg-white p-3 text-[12.5px] leading-relaxed text-[#181426] outline-none focus:border-[#7C3AED]"
      />
    </div>
  );
}

export function AiStudioFooter({
  activeSlideCount,
  canApply,
  onGoCaptionWithCards,
  onClose,
  onApplyToCanvas,
}: {
  activeSlideCount: number;
  canApply: boolean;
  onGoCaptionWithCards: () => void;
  onClose: () => void;
  onApplyToCanvas: () => void;
}) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#ECE9F5] bg-white px-5 py-3">
      <p className="text-[11px] text-[#8C85A3]">
        应用前会自动保存当前草稿到「最近草稿」，随时可撤销恢复。
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Tooltip content="把当前卡片内容直接带去生成小红书标题与标签" side="top">
          <button
            type="button"
            onClick={onGoCaptionWithCards}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#DFD5FA] bg-[#FAF9FE] px-3 text-[12px] font-medium text-[#6D28D9] transition hover:border-[#7C3AED] hover:bg-[#F4F0FF]"
          >
            <Tag size={12} />
            <span>顺便写配文标签</span>
          </button>
        </Tooltip>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 items-center rounded-lg border border-[#E6E3F0] bg-white px-3 text-[12px] font-medium text-[#57506E] hover:text-[#181426]"
        >
          取消
        </button>
        <button
          type="button"
          disabled={!canApply}
          onClick={onApplyToCanvas}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#7C3AED] px-4 text-[12px] font-semibold text-white transition hover:bg-[#6D28D9] disabled:opacity-45"
        >
          <Check size={13} />
          <span>应用 {activeSlideCount} 张卡片到画布</span>
        </button>
      </div>
    </div>
  );
}
