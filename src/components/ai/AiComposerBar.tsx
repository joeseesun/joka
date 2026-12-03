/**
 * [INPUT]: depends on react, lucide-react, AI_TONE_OPTIONS/AiTaskMode/AiTone/countSlideChars from ../../lib/aiPrompts, Tooltip from ../ui/Tooltip, AiSlideCountControl from ./AiSlideCountControl
 * [OUTPUT]: exports AiComposerBar for collapsible AI prompt input, topic inspirations, custom slide count, tone selection, extra instruction, and live timed generation/cancel controls
 * [POS]: prompt input & parameter composer subcomponent inside src/components/ai/, owned by AiStudioModal
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Feather,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import {
  AI_TONE_OPTIONS,
  countSlideChars,
  type AiTaskMode,
  type AiTone,
} from '../../lib/aiPrompts';
import { Tooltip } from '../ui/Tooltip';
import { AiSlideCountControl } from './AiSlideCountControl';

const TOPIC_INSPIRATIONS: { label: string; prompt: string }[] = [
  {
    label: '独立开发 3 个月复盘',
    prompt: '独立开发者做了 3 个月小工具的 5 条真实复盘，包含踩坑与关键决策',
  },
  {
    label: '高效 AI 工作流清单',
    prompt: '我如何把日常写作与调研改造成高效 AI 工作流的 4 个核心步骤',
  },
  {
    label: '好书核心 5 个观点',
    prompt: '读完一本好书后，最值得带走的 5 个反常识核心观点与生活应用',
  },
];

interface AiComposerBarProps {
  mode: AiTaskMode;
  topicInput: string;
  sourceInput: string;
  currentText: string;
  extraInstruction: string;
  slideCount: number;
  suggestedCount: number | null;
  tone: AiTone;
  collapsed: boolean;
  hasSlideResult: boolean;
  hasCaptionResult: boolean;
  busy: boolean;
  elapsedMs: number;
  engineReady: boolean;
  canGenerate: boolean;
  onChangeTopic: (val: string) => void;
  onChangeSource: (val: string) => void;
  onChangeExtra: (val: string) => void;
  onChangeSlideCount: (val: number) => void;
  onChangeTone: (val: AiTone) => void;
  onToggleCollapsed: (collapsed: boolean) => void;
  onGenerate: () => void;
  onCancel: () => void;
}

export function AiComposerBar({
  mode,
  topicInput,
  sourceInput,
  currentText,
  extraInstruction,
  slideCount,
  suggestedCount,
  tone,
  collapsed,
  hasSlideResult,
  hasCaptionResult,
  busy,
  elapsedMs,
  engineReady,
  canGenerate,
  onChangeTopic,
  onChangeSource,
  onChangeExtra,
  onChangeSlideCount,
  onChangeTone,
  onToggleCollapsed,
  onGenerate,
  onCancel,
}: AiComposerBarProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [inputExpanded, setInputExpanded] = useState(false);
  const activeInput = mode === 'writeXhs' ? topicInput : sourceInput;
  const activeInputChars = countSlideChars(activeInput);
  const activeToneLabel =
    AI_TONE_OPTIONS.find((t) => t.id === tone)?.label ?? '小红书干货';
  const summaryLabel =
    mode === 'xhsCaption'
      ? extraInstruction.trim()
        ? '已填补充要求'
        : '补充要求（可选）'
      : mode === 'polish'
        ? activeToneLabel
        : `${slideCount} 张 · ${activeToneLabel}`;

  const genStageHint =
    elapsedMs < 4000
      ? '正在构思封面与卡片结构…'
      : elapsedMs < 12000
        ? '正在撰写正文与金句高亮…'
        : '正在精修节奏与分页…';

  if (collapsed && hasSlideResult && !busy) {
    return (
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ECE9F5] bg-[#F7F6FC] px-3.5 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2 text-[12px]">
          <span className="shrink-0 rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-[#6D28D9] ring-1 ring-[#E6E3F0]">
            {mode === 'polish'
              ? activeToneLabel
              : `${slideCount} 张 · ${activeToneLabel}`}
          </span>
          <span className="truncate text-[#57506E]">
            {activeInput.trim().replace(/\s+/g, ' ')}
          </span>
          {extraInstruction.trim() && (
            <span className="hidden shrink-0 rounded-md bg-[#F4F0FF] px-1.5 py-0.5 text-[10.5px] text-[#6D28D9] sm:inline-block">
              +{extraInstruction.trim().slice(0, 12)}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleCollapsed(false)}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2.5 text-[11.5px] font-medium text-[#57506E] transition hover:border-[#C4B5FD] hover:text-[#181426]"
          >
            <ChevronDown size={12} />
            <span>展开修改</span>
          </button>
          <button
            type="button"
            disabled={!canGenerate && engineReady}
            onClick={onGenerate}
            className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#7C3AED] px-3 text-[11.5px] font-semibold text-white transition hover:bg-[#6D28D9] disabled:opacity-45"
          >
            <RefreshCw size={12} />
            <span>重新生成</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="shrink-0 space-y-3">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-[12px] font-semibold text-[#181426]">
            {mode === 'writeXhs'
              ? '输入主题、想法或提纲'
              : mode === 'splitXhs'
                ? '待拆分为小红书多图的长文内容'
                : mode === 'polish'
                  ? '待润色高亮的文本'
                  : '卡片正文（将基于它生成发帖标题与 #标签）'}
          </label>
          <div className="flex items-center gap-2.5">
            {mode !== 'writeXhs' &&
              sourceInput !== currentText &&
              currentText.trim() && (
                <button
                  type="button"
                  onClick={() => onChangeSource(currentText)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6D28D9] hover:underline"
                >
                  <FileText size={11} />
                  <span>重新读取画布当前内容</span>
                </button>
              )}
            {hasSlideResult && (
              <button
                type="button"
                onClick={() => onToggleCollapsed(true)}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#8C85A3] hover:text-[#181426]"
              >
                <ChevronUp size={12} />
                <span>收起输入区</span>
              </button>
            )}
          </div>
        </div>

        {mode === 'writeXhs' && !topicInput.trim() && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#8C85A3]">试试灵感：</span>
            {TOPIC_INSPIRATIONS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onChangeTopic(item.prompt)}
                className="rounded-full border border-[#DFD5FA] bg-[#FAF9FE] px-2.5 py-0.5 text-[11px] font-medium text-[#6D28D9] transition hover:border-[#7C3AED] hover:bg-[#F4F0FF]"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        <textarea
          rows={inputExpanded ? 8 : 3}
          value={activeInput}
          onChange={(e) =>
            mode === 'writeXhs'
              ? onChangeTopic(e.target.value)
              : onChangeSource(e.target.value)
          }
          onKeyDown={(e) => {
            if (
              !e.nativeEvent.isComposing &&
              (e.metaKey || e.ctrlKey) &&
              e.key === 'Enter' &&
              canGenerate
            ) {
              e.preventDefault();
              onGenerate();
            }
          }}
          placeholder={
            mode === 'writeXhs'
              ? '例如：独立开发者做了 3 个月小工具的 5 条真实复盘；或：为什么我把提示词全改成了 Markdown 工作流…'
              : '输入或粘贴长文，AI 会保留原文事实并智能切分为适合滑屏阅读的多张卡片…'
          }
          className={`w-full resize-y rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-3 text-[13px] leading-relaxed text-[#181426] outline-none focus:border-[#7C3AED] focus:bg-white ${
            inputExpanded ? 'min-h-[180px]' : 'min-h-[82px]'
          }`}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8C85A3]">
          <span>已输入 {activeInputChars} 字 · 可拖拽底部调整高度</span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setInputExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-[#57506E] transition hover:bg-[#F3F1FA] hover:text-[#6D28D9]"
            >
              {inputExpanded ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
              <span>{inputExpanded ? '收起高度' : '展开输入'}</span>
            </button>
            <span>⌘ / Ctrl + Enter 快速生成</span>
          </div>
        </div>
      </div>

      <div className="space-y-2.5 rounded-xl border border-[#ECE9F5] bg-[#F7F6FC] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setAdvancedOpen((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium transition ${
              advancedOpen
                ? 'border-[#C4B5FD] bg-[#F4F0FF] text-[#6D28D9]'
                : 'border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#C4B5FD] hover:text-[#181426]'
            }`}
          >
            <SlidersHorizontal size={12} />
            <span>高级参数：{summaryLabel}</span>
            {advancedOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>

          {busy ? (
            <div className="ml-auto flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#6D28D9]">
                <Loader2 size={13} className="animate-spin" />
                <span>
                  {genStageHint} {(elapsedMs / 1000).toFixed(1)}s
                </span>
              </span>
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-3 text-[12px] font-medium text-[#57506E] transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
              >
                <Square size={11} />
                <span>取消</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!canGenerate && engineReady}
              onClick={onGenerate}
              className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#7C3AED] px-4 text-[12px] font-semibold text-white transition hover:bg-[#6D28D9] disabled:opacity-45"
            >
              <Feather size={13} />
              <span>
                {hasSlideResult || (mode === 'xhsCaption' && hasCaptionResult)
                  ? '重新生成'
                  : '开始生成'}
              </span>
            </button>
          )}
        </div>

        {advancedOpen && (
          <div className="space-y-2.5 border-t border-[#E6E3F0]/80 pt-2.5">
            {mode !== 'xhsCaption' && (
              <div className="flex flex-wrap items-center gap-3">
                {(mode === 'writeXhs' || mode === 'splitXhs') && (
                  <AiSlideCountControl
                    value={slideCount}
                    onChange={onChangeSlideCount}
                    suggestedCount={suggestedCount}
                    disabled={busy}
                  />
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11.5px] font-semibold text-[#57506E]">
                    文风
                  </span>
                  {AI_TONE_OPTIONS.map((t) => (
                    <Tooltip key={t.id} content={t.desc} side="bottom">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onChangeTone(t.id)}
                        className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium transition disabled:opacity-45 ${
                          tone === t.id
                            ? 'border-[#7C3AED] bg-[#F4F0FF] font-semibold text-[#6D28D9]'
                            : 'border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#C4B5FD]'
                        }`}
                      >
                        {t.label}
                      </button>
                    </Tooltip>
                  ))}
                </div>
              </div>
            )}

            <input
              type="text"
              value={extraInstruction}
              disabled={busy}
              onChange={(e) => onChangeExtra(e.target.value)}
              onKeyDown={(e) => {
                if (
                  !e.nativeEvent.isComposing &&
                  (e.metaKey || e.ctrlKey) &&
                  e.key === 'Enter' &&
                  canGenerate
                ) {
                  e.preventDefault();
                  onGenerate();
                }
              }}
              placeholder="补充要求（可选），例如：面向开发者、语气克制、每页附一条可执行动作…"
              className="h-8 w-full rounded-lg border border-[#E6E3F0] bg-white px-2.5 text-[12px] text-[#181426] outline-none focus:border-[#7C3AED] disabled:opacity-50"
            />
          </div>
        )}
      </div>
    </div>
  );
}
