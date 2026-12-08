/**
 * [INPUT]: depends on react, lucide-react, AI_STARTER_TEMPLATES/AiStarterTemplate/AiTaskMode/SingleSlideAction/countSlideChars/parseStreamingSlides from ../../lib/aiPrompts, Tooltip from ../ui/Tooltip, AiSlideCard/EditableSlide from ./AiSlideCard
 * [OUTPUT]: exports AiSlideDeckWorkspace (card grid + Markdown source workspace with actionable long-slide batch trim, back-to-outline trigger, and AI continue-next-slide), AiDeckSkeletonStage (real-time streaming slide cards + Gamma skeleton fallback), and AiDeckEmptyState (clickable scenario starter templates)
 * [POS]: right-hand output stage inside src/components/ai/, mounted by AiStudioModal
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Feather,
  FileDown,
  Highlighter,
  LayoutGrid,
  Layers,
  ListTree,
  Loader2,
  Plus,
  Scissors,
  Tag,
  Undo2,
} from 'lucide-react';
import {
  AI_STARTER_TEMPLATES,
  countSlideChars,
  parseStreamingSlides,
  type AiStarterTemplate,
  type AiTaskMode,
  type SingleSlideAction,
} from '../../lib/aiPrompts';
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
  continuingSlide: boolean;
  optimizingLongProgress: { done: number; total: number } | null;
  engineReady: boolean;
  copiedAll: boolean;
  hasOutline?: boolean;
  onBackToOutline?: () => void;
  onUndo: () => void;
  onSwitchViewMode: (mode: 'cards' | 'source') => void;
  onChangeRawDraft: (next: string) => void;
  onCopyAll: () => void;
  onStartEditSlide: (id: string) => void;
  onEndEditSlide: () => void;
  onChangeSlideText: (id: string, nextText: string) => void;
  onDeleteSlide: (id: string) => void;
  onMoveSlide: (index: number, delta: -1 | 1) => void;
  onSplitSlide: (index: number, cursorPos?: number) => void;
  onMergeWithPrev: (index: number) => void;
  onCopySlide: (slide: EditableSlide, index: number) => void;
  onAiRewriteSlide: (
    slideId: string,
    action: SingleSlideAction,
    customInstruction?: string,
  ) => Promise<void>;
  onOptimizeTooLongSlides: () => void;
  onReorderSlides: (fromIndex: number, toIndex: number) => void;
  onAddSlide: () => void;
  onAiContinueSlide: () => void;
}

export function AiSlideDeckWorkspace({
  slides,
  latencyMs,
  canUndo,
  viewMode,
  rawDraft,
  editingSlideId,
  rewritingSlideId,
  continuingSlide,
  optimizingLongProgress,
  engineReady,
  copiedAll,
  hasOutline = false,
  onBackToOutline,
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
  onOptimizeTooLongSlides,
  onReorderSlides,
  onAddSlide,
  onAiContinueSlide,
}: AiSlideDeckWorkspaceProps) {
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const tooLongCount = slides.filter((s) => countSlideChars(s.text) > 170).length;
  const totalChars = slides.reduce((sum, s) => sum + countSlideChars(s.text), 0);
  const avgChars = slides.length > 0 ? Math.round(totalChars / slides.length) : 0;
  const isOptimizing = optimizingLongProgress !== null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 顶部结果工具条 */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#ECE9F5] bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] font-bold text-[#181426]">
            共 {slides.length} 张卡片
          </span>
          <span className="rounded-full bg-[#F5F4FA] px-2 py-0.5 font-mono text-[10.5px] text-[#57506E]">
            均 {avgChars} 字/张
          </span>
          {latencyMs !== null && (
            <span className="font-mono text-[10.5px] text-[#8C85A3]">
              {(latencyMs / 1000).toFixed(1)}s
            </span>
          )}
          {tooLongCount > 0 && (
            <Tooltip
              content="单张超过 170 字在 3:4 竖版卡片中偏密，点击用 AI 自动精简这些页面"
              side="bottom"
            >
              <button
                type="button"
                disabled={!engineReady || isOptimizing || Boolean(rewritingSlideId)}
                onClick={onOptimizeTooLongSlides}
                className="inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 text-[10.5px] font-semibold text-[#B45309] transition-colors hover:border-[#F59E0B] hover:bg-[#FEF3C7] disabled:opacity-50"
              >
                {isOptimizing ? (
                  <>
                    <Loader2 size={10} className="animate-spin" />
                    <span>
                      精简中 {optimizingLongProgress.done}/{optimizingLongProgress.total}
                    </span>
                  </>
                ) : (
                  <>
                    <Scissors size={10} />
                    <span>一键精简 {tooLongCount} 张偏长页</span>
                  </>
                )}
              </button>
            </Tooltip>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {hasOutline && onBackToOutline && (
            <Tooltip content="返回修改刚才的大纲并重新展开" side="bottom">
              <button
                type="button"
                onClick={onBackToOutline}
                className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#DFD5FA] bg-[#F4F0FF] px-2 text-[11px] font-medium text-[#6D28D9] transition-colors hover:border-[#7C3AED] hover:bg-[#EDE9FE]"
              >
                <ListTree size={11} />
                <span>改大纲</span>
              </button>
            </Tooltip>
          )}
          {canUndo && viewMode === 'cards' && (
            <Tooltip content="撤销上一步卡片改动" shortcut="⌘Z" side="bottom">
              <button
                type="button"
                onClick={onUndo}
                className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-2 text-[11px] font-medium text-[#57506E] transition-colors hover:bg-[#F5F4FA] hover:text-[#181426]"
              >
                <Undo2 size={11} />
                <span>撤销</span>
              </button>
            </Tooltip>
          )}

          <div className="inline-flex rounded-lg border border-[#E6E3F0] bg-[#FAF9FE] p-0.5">
            <button
              type="button"
              onClick={() => onSwitchViewMode('cards')}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                viewMode === 'cards'
                  ? 'bg-[#181426] text-white'
                  : 'text-[#57506E] hover:text-[#181426]'
              }`}
            >
              <LayoutGrid size={11} />
              <span>卡片</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchViewMode('source')}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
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
            className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-2.5 text-[11px] font-medium text-[#181426] transition-colors hover:bg-[#F5F4FA]"
          >
            {copiedAll ? (
              <Check size={12} className="text-emerald-600" />
            ) : (
              <Copy size={12} />
            )}
            <span>{copiedAll ? '已复制' : '复制全部'}</span>
          </button>
        </div>
      </div>

      {/* 主画布内容区 */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {viewMode === 'source' ? (
          <div className="flex h-full flex-col gap-2">
            <p className="text-[11px] text-[#57506E]">
              直接编辑原始 Markdown，使用单独一行{' '}
              <code className="rounded bg-[#EDE9FE] px-1 py-0.5 font-mono text-[10.5px] text-[#5B21B6]">
                ===
              </code>{' '}
              分页，切回「卡片」会自动同步。
            </p>
            <textarea
              value={rawDraft}
              onChange={(e) => onChangeRawDraft(e.target.value)}
              className="min-h-[380px] flex-1 resize-none rounded-xl border border-[#E6E3F0] bg-white p-3.5 font-mono text-[12px] leading-relaxed text-[#181426] outline-none focus:border-[#7C3AED]"
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
              {slides.map((slide, idx) => (
                <AiSlideCard
                  key={slide.id}
                  slide={slide}
                  index={idx}
                  total={slides.length}
                  editing={editingSlideId === slide.id}
                  rewriting={rewritingSlideId === slide.id}
                  engineReady={engineReady}
                  isDragOver={dragOverIndex === idx && draggingIndex !== idx}
                  onStartEdit={() => onStartEditSlide(slide.id)}
                  onEndEdit={onEndEditSlide}
                  onChange={(nextText) => onChangeSlideText(slide.id, nextText)}
                  onDelete={() => onDeleteSlide(slide.id)}
                  onMove={(delta) => onMoveSlide(idx, delta)}
                  onSplit={(cursorPos) => onSplitSlide(idx, cursorPos)}
                  onMergePrev={() => onMergeWithPrev(idx)}
                  onCopy={() => onCopySlide(slide, idx)}
                  onAiRewrite={(action, custom) =>
                    onAiRewriteSlide(slide.id, action, custom)
                  }
                  onDragStart={() => {
                    setDraggingIndex(idx);
                    setDragOverIndex(idx);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverIndex !== idx) setDragOverIndex(idx);
                  }}
                  onDrop={() => {
                    if (draggingIndex !== null && draggingIndex !== idx) {
                      onReorderSlides(draggingIndex, idx);
                    }
                    setDraggingIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDraggingIndex(null);
                    setDragOverIndex(null);
                  }}
                />
              ))}
            </div>

            {/* 底部扩展操作栏：空白卡 + AI 续写下一张 */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={isOptimizing}
                onClick={onAddSlide}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#D8D3E8] bg-white/80 py-2.5 text-[12px] font-semibold text-[#57506E] transition-colors hover:border-[#7C3AED] hover:bg-[#FAF9FE] hover:text-[#6D28D9] disabled:opacity-45"
              >
                <Plus size={14} />
                <span>新增一张空白卡片</span>
              </button>

              <Tooltip
                content="基于现有组图脉络，让 AI 顺承续写第 N+1 张卡片，不覆盖已有修改"
                side="top"
              >
                <button
                  type="button"
                  disabled={!engineReady || continuingSlide || isOptimizing}
                  onClick={onAiContinueSlide}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#C4B5FD] bg-[#F4F0FF]/70 py-2.5 text-[12px] font-semibold text-[#6D28D9] transition-colors hover:border-[#7C3AED] hover:bg-[#EDE9FE] disabled:opacity-45"
                >
                  {continuingSlide ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>AI 正在续写第 {slides.length + 1} 张…</span>
                    </>
                  ) : (
                    <>
                      <Feather size={13} />
                      <span>AI 续写第 {slides.length + 1} 张</span>
                    </>
                  )}
                </button>
              </Tooltip>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * Gamma-style Skeleton Loading Stage
 * ========================================================================== */

const GENERATE_STEPS = [
  '构思封面钩子与主标题',
  '按叙事节奏拆分卡片页面',
  '提炼 ==金句高亮== 与关键排版',
];

export function AiDeckSkeletonStage({
  mode,
  phase = 'deck',
  slideCount,
  elapsedMs,
  streamingText = '',
}: {
  mode: AiTaskMode;
  phase?: 'deck' | 'outline' | 'caption';
  slideCount: number;
  elapsedMs: number;
  streamingText?: string;
}) {
  const stepIndex = elapsedMs < 2400 ? 0 : elapsedMs < 5500 ? 1 : 2;
  const targetCount =
    mode === 'writeXhs' || mode === 'splitXhs'
      ? Math.min(10, Math.max(2, slideCount))
      : 1;
  const hasStream = streamingText.trim().length > 0;
  const liveSlides =
    hasStream && phase === 'deck' ? parseStreamingSlides(streamingText) : [];
  const remainingSkeletons = Math.max(0, targetCount - liveSlides.length);
  const liveOutlineLines =
    hasStream && phase === 'outline'
      ? streamingText
          .replace(/\r\n?/g, '\n')
          .split('\n')
          .map((l) => l.trim())
          .filter((l) => l && !l.startsWith('```'))
      : [];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DFD5FA] bg-white px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F4F0FF] text-[#7C3AED]">
            <Loader2 size={14} className="animate-spin" />
          </span>
          <div>
            <p className="text-[12.5px] font-bold text-[#181426]">
              {phase === 'outline'
                ? hasStream
                  ? `正在流式规划分页大纲（已出 ${liveOutlineLines.length} 页）…`
                  : '正在规划每页标题与核心要点大纲…'
                : phase === 'caption' || mode === 'xhsCaption'
                  ? hasStream
                    ? '正在流式撰写小红书标题、正文与标签…'
                    : '正在构思 3 个备选标题、正文与话题标签…'
                  : hasStream
                    ? `正在流式撰写第 ${Math.max(1, liveSlides.length)} / ${targetCount} 张卡片…`
                    : GENERATE_STEPS[stepIndex]}
            </p>
            <div className="mt-1 flex items-center gap-2">
              {phase === 'outline' ? (
                <span className="text-[10.5px] text-[#6D28D9]">
                  大纲完成后可自由删改顺序，再一键流式展开完整内容
                </span>
              ) : (
                GENERATE_STEPS.map((label, idx) => (
                  <span
                    key={label}
                    className={`inline-flex items-center gap-1 text-[10.5px] ${
                      idx <= stepIndex || hasStream
                        ? 'font-semibold text-[#6D28D9]'
                        : 'text-[#8C85A3]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        idx < stepIndex || (hasStream && idx < 2)
                          ? 'bg-emerald-500'
                          : idx === stepIndex || hasStream
                            ? 'bg-[#7C3AED]'
                            : 'bg-[#DDD6FE]'
                      }`}
                    />
                    <span>
                      {idx + 1}. {label.slice(0, 6)}
                    </span>
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
        <span className="rounded-full bg-[#F4F0FF] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#6D28D9]">
          {(elapsedMs / 1000).toFixed(1)}s
        </span>
      </div>

      {/* 1. 大纲流式预览 */}
      {phase === 'outline' ? (
        hasStream ? (
          <div className="space-y-2">
            {liveOutlineLines.map((line, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2.5 rounded-xl border border-[#DFD5FA] bg-white px-3.5 py-2.5 text-[12px] text-[#181426]"
              >
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#EDE9FE] font-mono text-[10.5px] font-bold text-[#6D28D9]">
                  {idx + 1}
                </span>
                <span className="min-w-0 flex-1 break-words">{line}</span>
                {idx === liveOutlineLines.length - 1 && (
                  <span className="h-3.5 w-1.5 shrink-0 animate-pulse rounded-xs bg-[#7C3AED]" />
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {Array.from({ length: Math.min(6, targetCount) }).map((_, idx) => (
              <div
                key={idx}
                className="animate-pulse rounded-xl border border-[#ECE9F5] bg-white px-3.5 py-3"
              >
                <div className="flex items-center gap-2">
                  <div className="h-4 w-12 rounded bg-[#EDE9FE]" />
                  <div className="h-3.5 w-2/5 rounded bg-[#ECE9F5]" />
                </div>
                <div className="mt-2 h-3 w-4/5 rounded bg-[#F5F4FA]" />
              </div>
            ))}
          </div>
        )
      ) : phase === 'caption' || mode === 'xhsCaption' ? (
        /* 2. 配文流式预览 */
        hasStream ? (
          <div className="rounded-xl border border-[#DFD5FA] bg-white p-4 text-[12.5px] leading-relaxed whitespace-pre-wrap text-[#181426]">
            {streamingText}
            <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse align-middle rounded-xs bg-[#7C3AED]" />
          </div>
        ) : (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="animate-pulse rounded-xl border border-[#ECE9F5] bg-white p-4"
              >
                <div className="mb-3 h-3.5 w-24 rounded bg-[#EDE9FE]" />
                <div className="space-y-2">
                  <div className="h-3 w-4/5 rounded bg-[#F1EEF8]" />
                  <div className="h-3 w-3/5 rounded bg-[#F1EEF8]" />
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* 3. 多图卡片流式实时渲染 + 剩余等待骨架 */
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {liveSlides.map((chunk, idx) => {
            const isWriting = idx === liveSlides.length - 1;
            const chars = countSlideChars(chunk);
            return (
              <div
                key={`live-${idx}`}
                className={`flex flex-col rounded-xl border bg-white p-3.5 transition-colors ${
                  isWriting
                    ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/15'
                    : 'border-[#E6E3F0]'
                }`}
              >
                <div className="mb-2.5 flex items-center justify-between border-b border-[#F1EEF8] pb-2">
                  <span
                    className={`text-[11px] font-bold ${
                      idx === 0 ? 'text-[#6D28D9]' : 'text-[#181426]'
                    }`}
                  >
                    {idx === 0 && targetCount > 1
                      ? '封面 · 第 1 张'
                      : `第 ${idx + 1} 张`}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {isWriting && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F4F0FF] px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#7C3AED]" />
                        <span>撰写中</span>
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-[#8C85A3]">
                      {chars} 字
                    </span>
                  </div>
                </div>
                <div className="whitespace-pre-wrap break-words text-[12px] leading-relaxed text-[#181426]">
                  {chunk}
                  {isWriting && (
                    <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse align-middle rounded-xs bg-[#7C3AED]" />
                  )}
                </div>
              </div>
            );
          })}

          {Array.from({ length: Math.min(4, hasStream ? remainingSkeletons : Math.min(6, targetCount)) }).map(
            (_, idx) => (
              <div
                key={`sk-${idx}`}
                className="animate-pulse rounded-xl border border-[#ECE9F5] bg-white p-3.5"
              >
                <div className="mb-3 flex items-center justify-between border-b border-[#F1EEF8] pb-2">
                  <div className="h-3.5 w-20 rounded bg-[#EDE9FE]" />
                  <div className="h-3 w-10 rounded-full bg-[#F5F4FA]" />
                </div>
                <div className="space-y-2.5 py-1">
                  <div className="h-4 w-3/4 rounded bg-[#ECE9F5]" />
                  <div className="h-3 w-full rounded bg-[#F5F4FA]" />
                  <div className="h-3 w-5/6 rounded bg-[#F5F4FA]" />
                  <div className="h-3 w-2/3 rounded bg-[#EDE9FE]/70" />
                </div>
              </div>
            ),
          )}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * Interactive Empty State with Clickable Starter Templates
 * ========================================================================== */

export function AiDeckEmptyState({
  mode,
  hasCanvasText,
  onPickTemplate,
  onPullCanvasText,
}: {
  mode: AiTaskMode;
  hasCanvasText: boolean;
  onPickTemplate: (tpl: AiStarterTemplate) => void;
  onPullCanvasText: () => void;
}) {
  if (mode === 'writeXhs') {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5">
        <div className="mb-4">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9]">
            <Feather size={11} />
            <span>场景灵感模板</span>
          </div>
          <h3 className="mt-2 text-[14px] font-bold text-[#181426]">
            选一个热门结构开局，或在左侧输入你的主题
          </h3>
          <p className="mt-0.5 text-[11.5px] text-[#57506E]">
            点击模板会自动填好主题、叙事结构、页数和文风；生成后支持点击卡片原位修改、拖拽排序与单卡局部改写。
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {AI_STARTER_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onPickTemplate(tpl)}
              className="group flex flex-col items-start rounded-xl border border-[#E6E3F0] bg-white p-3.5 text-left transition-colors hover:border-[#7C3AED] hover:bg-[#FCFaff]"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="rounded-full bg-[#F4F0FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#6D28D9]">
                  {tpl.tag}
                </span>
                <span className="font-mono text-[10.5px] text-[#8C85A3]">
                  {tpl.slideCount} 张
                </span>
              </div>
              <p className="mt-2 text-[12.5px] font-bold text-[#181426] group-hover:text-[#6D28D9]">
                {tpl.title}
              </p>
              <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#57506E]">
                {tpl.topic}
              </p>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const meta =
    mode === 'splitXhs'
      ? {
          icon: Layers,
          title: '粘贴长文、笔记或逐字稿，自动拆成高节奏多图卡片',
          desc: '系统会根据文章字数智能推荐卡片张数，忠实保留原文观点，自动生成封面钩子、干货分点页与收束总结。',
        }
      : mode === 'polish'
        ? {
            icon: Highlighter,
            title: '保留原意与分页，一键打磨断行节奏与金句高亮',
            desc: '适合已有初稿的场景：自动去除口水话、梳理层次、为最抓人的一句话加上 ==金句高亮==。',
          }
        : {
            icon: Tag,
            title: '一键生成 3 个备选标题、高互动正文与 #话题标签',
            desc: '生成后会自动拆分为标题卡片、正文与可单点复制的标签胶囊，直接贴进小红书发布页即可。',
          };
  const Icon = meta.icon;

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-8 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EDE9FE] text-[#6D28D9]">
        <Icon size={20} />
      </div>
      <h3 className="mt-3 text-[14px] font-bold text-[#181426]">{meta.title}</h3>
      <p className="mt-1.5 max-w-[440px] text-[12px] leading-relaxed text-[#57506E]">
        {meta.desc}
      </p>
      {hasCanvasText && (
        <button
          type="button"
          onClick={onPullCanvasText}
          className="mt-4 inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#DFD5FA] bg-white px-3.5 text-[12px] font-semibold text-[#6D28D9] transition-colors hover:border-[#7C3AED] hover:bg-[#F4F0FF]"
        >
          <FileDown size={13} />
          <span>带入当前画布正文到左侧</span>
        </button>
      )}
    </div>
  );
}
