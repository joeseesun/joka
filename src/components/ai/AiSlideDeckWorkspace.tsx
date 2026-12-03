/**
 * [INPUT]: depends on react, lucide-react, countSlideChars/SingleSlideAction from ../../lib/aiPrompts, ToggleSwitch from ../ui/ToggleSwitch, Tooltip from ../ui/Tooltip, AiSlideCard/EditableSlide from ./AiSlideCard
 * [OUTPUT]: exports AiSlideDeckWorkspace for multi-card grid editing, drag-and-drop ordering, source view sync, undo, and ratio toggle
 * [POS]: result workspace subcomponent inside src/components/ai/, owned by AiStudioModal
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  LayoutGrid,
  Plus,
  Undo2,
} from 'lucide-react';
import {
  countSlideChars,
  type SingleSlideAction,
} from '../../lib/aiPrompts';
import { ToggleSwitch } from '../ui/ToggleSwitch';
import { Tooltip } from '../ui/Tooltip';
import { AiSlideCard, type EditableSlide } from './AiSlideCard';

interface AiSlideDeckWorkspaceProps {
  slides: EditableSlide[];
  latencyMs: number | null;
  canUndo: boolean;
  viewMode: 'cards' | 'source';
  rawDraft: string;
  editingSlideId: string | null;
  rewritingSlideId: string | null;
  engineReady: boolean;
  switchXhsRatio: boolean;
  copiedAll: boolean;
  onChangeSwitchXhsRatio: (next: boolean) => void;
  onUndo: () => void;
  onSwitchViewMode: (next: 'cards' | 'source') => void;
  onChangeRawDraft: (next: string) => void;
  onCopyAll: () => void;
  onStartEditSlide: (slideId: string) => void;
  onEndEditSlide: () => void;
  onChangeSlideText: (slideId: string, nextText: string) => void;
  onDeleteSlide: (index: number) => void;
  onMoveSlide: (index: number, delta: -1 | 1) => void;
  onSplitSlide: (index: number, cursorPos?: number) => void;
  onMergeWithPrev: (index: number) => void;
  onCopySlide: (slide: EditableSlide, index: number) => void;
  onAiRewriteSlide: (
    slideId: string,
    index: number,
    action: SingleSlideAction,
    customInstruction?: string,
  ) => Promise<void>;
  onReorderSlides: (dragId: string, targetId: string) => void;
  onAddSlide: () => void;
}

export function AiSlideDeckWorkspace({
  slides,
  latencyMs,
  canUndo,
  viewMode,
  rawDraft,
  editingSlideId,
  rewritingSlideId,
  engineReady,
  switchXhsRatio,
  copiedAll,
  onChangeSwitchXhsRatio,
  onUndo,
  onSwitchViewMode,
  onChangeRawDraft,
  onCopyAll,
  onStartEditSlide,
  onEndEditSlide,
  onChangeSlideText,
  onDeleteSlide,
  onMoveSlide,
  onSplitSlide,
  onMergeWithPrev,
  onCopySlide,
  onAiRewriteSlide,
  onReorderSlides,
  onAddSlide,
}: AiSlideDeckWorkspaceProps) {
  const [dragSlideId, setDragSlideId] = useState<string | null>(null);
  const [dragOverSlideId, setDragOverSlideId] = useState<string | null>(null);

  const tooLongCount = useMemo(
    () => slides.filter((s) => countSlideChars(s.text) > 170).length,
    [slides],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-xl border border-[#DFD5FA] bg-[#FAF9FE] p-3.5">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#7C3AED] px-2.5 py-0.5 text-[11px] font-semibold text-white">
            共 {slides.length} 张卡片
          </span>
          {latencyMs != null && (
            <span className="text-[11px] text-[#8C85A3]">
              耗时 {(latencyMs / 1000).toFixed(1)}s
            </span>
          )}
          {tooLongCount > 0 && (
            <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10.5px] font-medium text-[#B45309]">
              {tooLongCount} 张偏长
            </span>
          )}
          {canUndo && viewMode === 'cards' && (
            <Tooltip content="撤销上一步结构或改写变更" shortcut="⌘Z" side="bottom">
              <button
                type="button"
                onClick={onUndo}
                className="inline-flex h-6 items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2 text-[11px] font-medium text-[#57506E] transition hover:border-[#C4B5FD] hover:text-[#181426]"
              >
                <Undo2 size={11} />
                <span>撤销</span>
              </button>
            </Tooltip>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-[#E6E3F0] bg-white p-0.5">
            <button
              type="button"
              onClick={() => onSwitchViewMode('cards')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                viewMode === 'cards'
                  ? 'bg-[#181426] text-white'
                  : 'text-[#57506E] hover:text-[#181426]'
              }`}
            >
              <LayoutGrid size={11} />
              <span>卡片编辑</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchViewMode('source')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                viewMode === 'source'
                  ? 'bg-[#181426] text-white'
                  : 'text-[#57506E] hover:text-[#181426]'
              }`}
            >
              <Code2 size={11} />
              <span>源码</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onCopyAll}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2.5 text-[11px] font-medium text-[#57506E] transition hover:border-[#C4B5FD] hover:text-[#181426]"
          >
            {copiedAll ? <Check size={11} /> : <Copy size={11} />}
            <span>{copiedAll ? '已复制' : '复制全部'}</span>
          </button>

          <label className="flex items-center gap-2 text-[11.5px] font-medium text-[#181426]">
            <ToggleSwitch
              checked={switchXhsRatio}
              onChange={onChangeSwitchXhsRatio}
              ariaLabel="同时切换小红书 3:4 组图比例"
            />
            <span>同时切至小红书 3:4 组图模式</span>
          </label>
        </div>
      </div>

      {viewMode === 'cards' ? (
        <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {slides.map((slide, idx) => (
              <AiSlideCard
                key={slide.id}
                slide={slide}
                index={idx}
                total={slides.length}
                editing={editingSlideId === slide.id}
                rewriting={rewritingSlideId === slide.id}
                engineReady={engineReady}
                isDragOver={dragOverSlideId === slide.id && dragSlideId !== slide.id}
                onStartEdit={() => onStartEditSlide(slide.id)}
                onEndEdit={onEndEditSlide}
                onChange={(nextText) => onChangeSlideText(slide.id, nextText)}
                onDelete={() => onDeleteSlide(idx)}
                onMove={(delta) => onMoveSlide(idx, delta)}
                onSplit={(cursorPos) => onSplitSlide(idx, cursorPos)}
                onMergePrev={() => onMergeWithPrev(idx)}
                onCopy={() => onCopySlide(slide, idx)}
                onAiRewrite={(action, custom) =>
                  onAiRewriteSlide(slide.id, idx, action, custom)
                }
                onDragStart={() => setDragSlideId(slide.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragSlideId && dragSlideId !== slide.id) {
                    setDragOverSlideId(slide.id);
                  }
                }}
                onDrop={() => {
                  if (dragSlideId && dragSlideId !== slide.id) {
                    onReorderSlides(dragSlideId, slide.id);
                  }
                  setDragSlideId(null);
                  setDragOverSlideId(null);
                }}
                onDragEnd={() => {
                  setDragSlideId(null);
                  setDragOverSlideId(null);
                }}
              />
            ))}

            <button
              type="button"
              onClick={onAddSlide}
              className="flex min-h-[128px] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#C4B5FD] bg-white/70 p-4 text-[12px] font-semibold text-[#6D28D9] transition hover:border-[#7C3AED] hover:bg-[#F4F0FF]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EDE9FE]">
                <Plus size={14} />
              </span>
              <span>新增一张卡片</span>
              <span className="text-[11px] font-normal text-[#8C85A3]">
                添加后可直接输入内容
              </span>
            </button>
          </div>
        </div>
      ) : (
        <textarea
          rows={12}
          value={rawDraft}
          onChange={(e) => onChangeRawDraft(e.target.value)}
          placeholder="每张卡片之间用单独一行 === 分隔…"
          className="min-h-[260px] flex-1 resize-y rounded-xl border border-[#E6E3F0] bg-white p-3 font-mono text-[12px] leading-relaxed text-[#181426] outline-none focus:border-[#7C3AED]"
        />
      )}
    </div>
  );
}
