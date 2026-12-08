/**
 * [INPUT]: depends on lucide-react, AiTaskMode from ../../lib/aiPrompts, AIProviderConfig/FoundAgent/Settings from ../../native/bridge, Tooltip from ../ui/Tooltip, useAiStudioState from ./useAiStudioState, AiComposerBar, AiEngineSwitcher, AiSlideDeckWorkspace/AiDeckSkeletonStage/AiDeckEmptyState, AiCaptionPanel/AiStudioFooter
 * [OUTPUT]: exports AiStudioModal split-pane AI creative studio shell (integrated top mode tabs, always-visible left composer rail, right deck/caption workspace)
 * [POS]: dedicated AI workflow modal inside src/components/ai/, cleanly decoupled from App.tsx and ControlPanel.tsx
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { Feather, Highlighter, Layers, Tag, X } from 'lucide-react';
import type { AiTaskMode } from '../../lib/aiPrompts';
import type {
  AIProviderConfig,
  FoundAgent,
  FoundLocalServer,
  Settings,
} from '../../native/bridge';
import { Tooltip } from '../ui/Tooltip';
import { AiComposerBar } from './AiComposerBar';
import { AiEngineSwitcher } from './AiEngineSwitcher';
import { AiOutlineStage } from './AiOutlineStage';
import {
  AiDeckEmptyState,
  AiDeckSkeletonStage,
  AiSlideDeckWorkspace,
} from './AiSlideDeckWorkspace';
import { AiCaptionPanel, AiStudioFooter } from './AiStudioFooter';
import { useAiStudioState, type AiQuickLaunchRequest } from './useAiStudioState';

export type { AiQuickLaunchRequest };

interface AiStudioModalProps {
  open: boolean;
  initialMode?: AiTaskMode;
  quickLaunch?: AiQuickLaunchRequest | null;
  currentText: string;
  activeProvider: AIProviderConfig | null;
  engineReady: boolean;
  engineLabel: string;
  nativeSettings: Settings;
  agents: FoundAgent[];
  localServers?: FoundLocalServer[];
  keyState: Record<string, boolean>;
  onSelectEngine: (providerId: string, model?: string) => void;
  onClose: () => void;
  onOpenAiSettings: () => void;
  onApplyMarkdown: (nextMarkdown: string, switchXhsRatio: boolean) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

const MODE_TABS: { id: AiTaskMode; label: string; icon: typeof Feather }[] = [
  { id: 'writeXhs', label: '写多图', icon: Feather },
  { id: 'splitXhs', label: '拆长文', icon: Layers },
  { id: 'polish', label: '润色', icon: Highlighter },
  { id: 'xhsCaption', label: '配文', icon: Tag },
];

export function AiStudioModal({
  open,
  initialMode = 'writeXhs',
  quickLaunch = null,
  currentText,
  activeProvider,
  engineReady,
  engineLabel,
  nativeSettings,
  agents,
  localServers = [],
  keyState,
  onSelectEngine,
  onClose,
  onOpenAiSettings,
  onApplyMarkdown,
  onNotify,
}: AiStudioModalProps) {
  const studio = useAiStudioState({
    open,
    initialMode,
    quickLaunch,
    currentText,
    activeProvider,
    engineReady,
    onClose,
    onOpenAiSettings,
    onApplyMarkdown,
    onNotify,
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181426]/45 p-3 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[92vh] w-full max-w-[1120px] flex-col overflow-hidden rounded-2xl border border-[#E6E3F0] bg-white shadow-[0_28px_72px_-16px_rgba(24,20,38,0.42)] sm:h-[min(88vh,760px)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏：品牌标题 + 集成 4 模式切换 + 引擎选择器 + 关闭 */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#ECE9F5] bg-[#F7F6FC] px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED] text-white">
              <Feather size={14} />
            </span>
            <h2 className="hidden shrink-0 whitespace-nowrap text-[13.5px] font-bold text-[#181426] sm:block">
              AI 创作
            </h2>

            <nav className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-[#E6E3F0] bg-white p-0.5">
              {MODE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = studio.mode === tab.id;
                const cachedCount =
                  tab.id === 'xhsCaption'
                    ? studio.resultsByMode.xhsCaption?.captionText
                      ? 1
                      : 0
                    : (studio.resultsByMode[tab.id]?.slides.length ?? 0);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => studio.handleSwitchTab(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-[#57506E] hover:bg-[#F5F4FA] hover:text-[#181426]'
                    }`}
                  >
                    <Icon size={12} />
                    <span>{tab.label}</span>
                    {cachedCount > 0 && !active && (
                      <span className="rounded-full bg-[#EDE9FE] px-1.5 py-0.5 text-[9.5px] font-bold leading-none text-[#6D28D9]">
                        {tab.id === 'xhsCaption' ? '✓' : cachedCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <AiEngineSwitcher
              nativeSettings={nativeSettings}
              agents={agents}
              localServers={localServers}
              keyState={keyState}
              engineReady={engineReady}
              engineLabel={engineLabel}
              activeProviderId={activeProvider?.id ?? null}
              onSelectEngine={onSelectEngine}
              onOpenAiSettings={onOpenAiSettings}
            />
            <Tooltip content="关闭窗口" shortcut="Esc" side="bottom" align="right">
              <button
                type="button"
                aria-label="关闭 AI 工作台"
                onClick={onClose}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E3F0] bg-white text-[#57506E] transition-colors hover:bg-[#F5F4FA] hover:text-[#181426]"
              >
                <X size={14} />
              </button>
            </Tooltip>
          </div>
        </header>

        {/* 双栏主工作区：768px 以上固定双栏，彻底杜绝横向溢出 */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          <AiComposerBar
            mode={studio.mode}
            topicInput={studio.topicInput}
            sourceInput={studio.sourceInput}
            currentText={currentText}
            extraInstruction={studio.extraInstruction}
            slideCount={studio.slideCount}
            suggestedCount={studio.suggestedCount}
            tone={studio.tone}
            structure={studio.structure}
            outlineFirst={studio.outlineFirst}
            hasOutline={studio.hasOutline}
            recentTopics={studio.recentTopics}
            hasSlideResult={studio.hasSlideResult}
            hasCaptionResult={Boolean(studio.captionText)}
            busy={studio.busy}
            elapsedMs={studio.elapsedMs}
            engineReady={engineReady}
            canGenerate={studio.canGenerate}
            onOpenAiSettings={onOpenAiSettings}
            onChangeTopic={studio.setTopicInput}
            onChangeSource={studio.setSourceInput}
            onChangeExtra={studio.setExtraInstruction}
            onChangeSlideCount={studio.setSlideCount}
            onChangeTone={studio.setTone}
            onChangeStructure={studio.setStructure}
            onChangeOutlineFirst={studio.setOutlineFirst}
            onGenerate={() => void studio.runGenerate(studio.mode)}
            onCancel={studio.handleCancelGenerate}
          />

          <section className="flex min-h-0 flex-1 flex-col bg-[#FAF9FE]">
            {studio.error && (
              <div className="mx-4 mt-3 shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-700">
                {studio.error}
              </div>
            )}

            {studio.busy ? (
              <AiDeckSkeletonStage
                mode={studio.mode}
                phase={studio.busyPhase}
                slideCount={studio.slideCount}
                elapsedMs={studio.elapsedMs}
                streamingText={studio.streamingText}
              />
            ) : studio.showOutlineStage ? (
              <AiOutlineStage
                items={studio.outlineItems}
                latencyMs={studio.outlineLatencyMs}
                engineReady={engineReady}
                onUpdateItem={studio.handleUpdateOutlineItem}
                onMoveItem={studio.handleMoveOutlineItem}
                onReorderItems={studio.handleReorderOutlineItems}
                onDeleteItem={studio.handleDeleteOutlineItem}
                onAddItem={studio.handleAddOutlineItem}
                onRegenerateOutline={() => void studio.runGenerate(studio.mode, undefined, true)}
                onExpandToDeck={() => void studio.runExpandFromOutline()}
              />
            ) : studio.hasSlideResult ? (
              <>
                <AiSlideDeckWorkspace
                  slides={studio.slides}
                  latencyMs={studio.latencyMs}
                  canUndo={studio.canUndo}
                  viewMode={studio.viewMode}
                  rawDraft={studio.rawDraft}
                  editingSlideId={studio.editingSlideId}
                  rewritingSlideId={studio.rewritingSlideId}
                  continuingSlide={studio.continuingSlide}
                  optimizingLongProgress={studio.optimizingLongProgress}
                  engineReady={engineReady}
                  copiedAll={studio.copiedAll}
                  hasOutline={studio.hasOutline}
                  onBackToOutline={studio.handleBackToOutline}
                  onUndo={studio.handleUndo}
                  onSwitchViewMode={studio.handleSwitchViewMode}
                  onChangeRawDraft={studio.setRawDraft}
                  onCopyAll={() =>
                    void studio.copyText(
                      studio.effectiveMarkdown,
                      '已复制全部卡片 Markdown',
                      studio.setCopiedAll,
                      '复制失败，请切到源码手动复制',
                    )
                  }
                  onStartEditSlide={studio.setEditingSlideId}
                  onEndEditSlide={() => studio.setEditingSlideId(null)}
                  onChangeSlideText={studio.handleSlideTextChange}
                  onDeleteSlide={studio.handleDeleteSlide}
                  onMoveSlide={studio.handleMoveSlide}
                  onSplitSlide={studio.handleSplitSlide}
                  onMergeWithPrev={studio.handleMergeWithPrev}
                  onCopySlide={(slide, idx) =>
                    void studio.copyText(
                      slide.text,
                      `已复制第 ${idx + 1} 张卡片内容`,
                      undefined,
                      '复制失败，请进入编辑手动复制',
                    )
                  }
                  onAiRewriteSlide={studio.handleAiRewriteSlide}
                  onOptimizeTooLongSlides={() =>
                    void studio.handleOptimizeTooLongSlides()
                  }
                  onReorderSlides={studio.handleReorderSlides}
                  onAddSlide={studio.handleAddSlide}
                  onAiContinueSlide={() => void studio.handleAiContinueSlide()}
                />

                <AiStudioFooter
                  activeSlideCount={studio.activeSlideCount}
                  canApply={Boolean(studio.effectiveMarkdown.trim())}
                  engineReady={engineReady}
                  switchXhsRatio={studio.switchXhsRatio}
                  onChangeSwitchXhsRatio={studio.setSwitchXhsRatio}
                  onGoCaptionWithCards={studio.handleGoCaptionWithCards}
                  onClose={onClose}
                  onApplyToCanvas={studio.handleApplyToCanvas}
                />
              </>
            ) : studio.mode === 'xhsCaption' && studio.captionText ? (
              <AiCaptionPanel
                captionText={studio.captionText}
                latencyMs={studio.latencyMs}
                copiedCaption={studio.copiedCaption}
                onChangeCaption={studio.handleChangeCaption}
                onCopyCaption={() =>
                  void studio.copyText(
                    studio.captionText,
                    '已复制整套小红书配文与标签',
                    studio.setCopiedCaption,
                  )
                }
                onCopyPiece={(text, label) => void studio.copyText(text, label)}
              />
            ) : (
              <AiDeckEmptyState
                mode={studio.mode}
                hasCanvasText={Boolean(currentText.trim())}
                onPickTemplate={studio.handlePickTemplate}
                onPullCanvasText={() => studio.setSourceInput(currentText)}
              />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
