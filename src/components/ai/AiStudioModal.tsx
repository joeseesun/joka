/**
 * [INPUT]: depends on react, lucide-react, AI_TONE_OPTIONS/buildAiPrompt/previewSlideBlocks/sanitizeAiMarkdown/AiTaskMode/AiTone from ../../lib/aiPrompts, aiCompleteNative/AIProviderConfig from ../../native/bridge, ToggleSwitch from ../ui/ToggleSwitch
 * [OUTPUT]: exports AiStudioModal for AI Xiaohongshu carousel writing, long-text splitting, polishing, and caption+tag generation
 * [POS]: dedicated AI workflow modal inside src/components/ai/, cleanly decoupled from App.tsx and ControlPanel.tsx
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Layers,
  Loader2,
  Settings2,
  Sparkles,
  Tag,
  Wand2,
  X,
} from 'lucide-react';
import {
  AI_TONE_OPTIONS,
  buildAiPrompt,
  previewSlideBlocks,
  sanitizeAiMarkdown,
  type AiTaskMode,
  type AiTone,
} from '../../lib/aiPrompts';
import { aiCompleteNative, type AIProviderConfig } from '../../native/bridge';
import { ToggleSwitch } from '../ui/ToggleSwitch';

interface AiStudioModalProps {
  open: boolean;
  initialMode?: AiTaskMode;
  currentText: string;
  activeProvider: AIProviderConfig | null;
  engineReady: boolean;
  engineLabel: string;
  onClose: () => void;
  onOpenAiSettings: () => void;
  onApplyMarkdown: (nextMarkdown: string, switchXhsRatio: boolean) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

const MODE_TABS: { id: AiTaskMode; label: string; icon: typeof Sparkles }[] = [
  { id: 'writeXhs', label: '写小红书多图', icon: Sparkles },
  { id: 'splitXhs', label: '长文拆多图', icon: Layers },
  { id: 'polish', label: '润色高亮', icon: Wand2 },
  { id: 'xhsCaption', label: '配文与标签', icon: Tag },
];

const SLIDE_COUNTS = [4, 5, 6, 8];

export function AiStudioModal({
  open,
  initialMode = 'writeXhs',
  currentText,
  activeProvider,
  engineReady,
  engineLabel,
  onClose,
  onOpenAiSettings,
  onApplyMarkdown,
  onNotify,
}: AiStudioModalProps) {
  const [mode, setMode] = useState<AiTaskMode>(initialMode);
  const [topicInput, setTopicInput] = useState('');
  const [sourceInput, setSourceInput] = useState(currentText);
  const [slideCount, setSlideCount] = useState(6);
  const [tone, setTone] = useState<AiTone>('xiaohongshu');
  const [switchXhsRatio, setSwitchXhsRatio] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outputText, setOutputText] = useState('');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setSourceInput(currentText);
    setError(null);
  }, [open, initialMode, currentText]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  const slideBlocks = useMemo(() => {
    if (mode === 'xhsCaption' || !outputText.trim()) return [];
    return previewSlideBlocks(outputText);
  }, [mode, outputText]);

  if (!open) return null;

  const activeInput = mode === 'writeXhs' ? topicInput : sourceInput;
  const canGenerate = Boolean(activeProvider && engineReady && activeInput.trim() && !busy);

  const handleGenerate = async () => {
    if (!activeProvider || !engineReady) {
      onOpenAiSettings();
      return;
    }
    if (!activeInput.trim()) {
      setError(mode === 'writeXhs' ? '请先输入你想写的主题或大纲' : '请先输入或粘贴原文');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const prompt = buildAiPrompt({
        mode,
        topicOrText: activeInput,
        slideCount,
        tone,
      });
      const res = await aiCompleteNative({
        provider: activeProvider,
        system: prompt.system,
        user: prompt.user,
        maxTokens: prompt.maxTokens,
      });
      const finalOut =
        mode === 'xhsCaption' ? res.text.trim() : sanitizeAiMarkdown(res.text);
      setOutputText(finalOut);
      setLatencyMs(res.latencyMs);
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败，请检查模型配置或网络');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCaption = async () => {
    if (!outputText.trim()) return;
    try {
      await navigator.clipboard.writeText(outputText);
      setCopiedCaption(true);
      onNotify('已复制小红书标题与配文标签', 'success');
      window.setTimeout(() => setCopiedCaption(false), 1600);
    } catch {
      onNotify('复制失败，请手动选中复制', 'error');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Joka AI 创作工作台"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181426]/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-[780px] flex-col overflow-hidden rounded-2xl border border-[#E6E3F0] bg-white shadow-[0_28px_72px_-16px_rgba(24,20,38,0.40)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="flex items-center justify-between border-b border-[#ECE9F5] bg-[#F7F6FC] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#7C3AED] text-white">
              <Sparkles size={15} />
            </span>
            <div>
              <h2 className="text-[14px] font-bold text-[#181426]">
                AI 创作与小红书拆多图
              </h2>
              <p className="text-[11px] text-[#57506E]">
                自动按 Joka 海报语法生成封面、==金句高亮== 与 === 多图分页
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenAiSettings}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                engineReady
                  ? 'border-[#DFD5FA] bg-white text-[#181426] hover:border-[#7C3AED]'
                  : 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  engineReady ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                }`}
              />
              <span className="max-w-[170px] truncate">{engineLabel}</span>
              <Settings2 size={11} className="text-[#7C3AED]" />
            </button>
            <button
              type="button"
              aria-label="关闭 AI 工作台"
              onClick={onClose}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F5F4FA] hover:text-[#181426]"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* 主体区域 */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {/* 模式切换 Tabs */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#ECE9F5] bg-[#F7F6FC] p-1 sm:grid-cols-4">
            {MODE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setError(null);
                    setOutputText('');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[12px] font-semibold transition ${
                    active
                      ? 'bg-[#7C3AED] text-white shadow-2xs'
                      : 'text-[#57506E] hover:bg-white hover:text-[#181426]'
                  }`}
                >
                  <Icon size={13} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* 未配置模型引导卡片 */}
          {!engineReady && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DFD5FA] bg-[#F4F0FF] px-4 py-3 text-[12px] text-[#3B2A6E]">
              <div>
                <p className="font-semibold">尚未连接可用的大模型或本机 AI CLI</p>
                <p className="text-[11px] text-[#57506E]">
                  可免 Key 直连已登录的 Claude Code / Codex / Antigravity CLI，或填 DeepSeek / 豆包 API Key。
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenAiSettings}
                className="inline-flex h-8 shrink-0 items-center rounded-lg bg-[#7C3AED] px-3 text-[12px] font-semibold text-white hover:bg-[#6D28D9]"
              >
                去配置 AI 模型
              </button>
            </div>
          )}

          {/* 输入区域 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[12px] font-semibold text-[#181426]">
                {mode === 'writeXhs'
                  ? '输入主题、想法或提纲'
                  : mode === 'splitXhs'
                    ? '待拆分为小红书多图的长文内容'
                    : mode === 'polish'
                      ? '待润色高亮的文本'
                      : '卡片正文（将基于它生成发帖标题与 #标签）'}
              </label>
              {mode !== 'writeXhs' && sourceInput !== currentText && currentText.trim() && (
                <button
                  type="button"
                  onClick={() => setSourceInput(currentText)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6D28D9] hover:underline"
                >
                  <FileText size={11} />
                  <span>重新读取画布当前内容</span>
                </button>
              )}
            </div>

            {mode === 'writeXhs' ? (
              <textarea
                rows={4}
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder="例如：独立开发者做了 3 个月小工具的 5 条真实复盘；或：为什么我把提示词全改成了 Markdown 工作流…"
                className="w-full rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-3 text-[13px] leading-relaxed text-[#181426] outline-none focus:border-[#7C3AED] focus:bg-white"
              />
            ) : (
              <textarea
                rows={5}
                value={sourceInput}
                onChange={(e) => setSourceInput(e.target.value)}
                placeholder="输入或粘贴长文，AI 会保留原文事实并智能切分为适合滑屏阅读的多张卡片…"
                className="w-full rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-3 text-[13px] leading-relaxed text-[#181426] outline-none focus:border-[#7C3AED] focus:bg-white"
              />
            )}
          </div>

          {/* 参数选项与生成按钮 */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#ECE9F5] bg-[#F7F6FC] p-3">
            {(mode === 'writeXhs' || mode === 'splitXhs') && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11.5px] font-semibold text-[#57506E]">页数</span>
                <div className="inline-flex rounded-lg border border-[#E6E3F0] bg-white p-0.5">
                  {SLIDE_COUNTS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setSlideCount(n)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                        slideCount === n
                          ? 'bg-[#181426] text-white'
                          : 'text-[#57506E] hover:text-[#181426]'
                      }`}
                    >
                      {n} 张
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mode !== 'xhsCaption' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11.5px] font-semibold text-[#57506E]">文风</span>
                {AI_TONE_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTone(t.id)}
                    className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium transition ${
                      tone === t.id
                        ? 'border-[#7C3AED] bg-[#F4F0FF] font-semibold text-[#6D28D9]'
                        : 'border-[#E6E3F0] bg-white text-[#57506E] hover:border-[#C4B5FD]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={!canGenerate && engineReady}
              onClick={() => void handleGenerate()}
              className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#7C3AED] px-4 text-[12px] font-semibold text-white transition hover:bg-[#6D28D9] disabled:opacity-45"
            >
              {busy ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Sparkles size={13} />
              )}
              <span>
                {busy
                  ? '正在生成…'
                  : outputText
                    ? '重新生成'
                    : '开始生成'}
              </span>
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-700">
              {error}
            </div>
          )}

          {/* 生成结果预览 */}
          {outputText && mode !== 'xhsCaption' && (
            <div className="space-y-3 rounded-xl border border-[#DFD5FA] bg-[#FAF9FE] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#7C3AED] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    共 {slideBlocks.length} 张卡片
                  </span>
                  {latencyMs != null && (
                    <span className="text-[11px] text-[#8C85A3]">
                      耗时 {(latencyMs / 1000).toFixed(1)}s
                    </span>
                  )}
                </div>

                <label className="flex items-center gap-2 text-[11.5px] font-medium text-[#181426]">
                  <ToggleSwitch
                    checked={switchXhsRatio}
                    onChange={setSwitchXhsRatio}
                    ariaLabel="同时切换小红书 3:4 组图比例"
                  />
                  <span>同时切至小红书 3:4 组图模式</span>
                </label>
              </div>

              <div className="grid max-h-60 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                {slideBlocks.map((blk, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-[#E6E3F0] bg-white p-2.5"
                  >
                    <p className="mb-1 text-[10.5px] font-bold text-[#6D28D9]">
                      {i === 0 ? '封面 · 第 1 张' : `第 ${i + 1} 张`}
                    </p>
                    <pre className="whitespace-pre-wrap font-sans text-[11.5px] leading-relaxed text-[#181426]">
                      {blk}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          )}

          {outputText && mode === 'xhsCaption' && (
            <div className="space-y-2 rounded-xl border border-[#DFD5FA] bg-[#FAF9FE] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-bold text-[#181426]">
                  小红书配文与推荐标签
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCaption()}
                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#181426] px-2.5 text-[11px] font-semibold text-white hover:bg-[#2E2744]"
                >
                  {copiedCaption ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedCaption ? '已复制' : '一键复制全部'}</span>
                </button>
              </div>
              <textarea
                rows={7}
                value={outputText}
                onChange={(e) => setOutputText(e.target.value)}
                className="w-full rounded-lg border border-[#E6E3F0] bg-white p-3 text-[12.5px] leading-relaxed text-[#181426] outline-none focus:border-[#7C3AED]"
              />
            </div>
          )}
        </div>

        {/* 底部操作条 */}
        {outputText && mode !== 'xhsCaption' && (
          <div className="flex items-center justify-between border-t border-[#ECE9F5] bg-white px-5 py-3">
            <p className="text-[11px] text-[#8C85A3]">
              应用前会自动保存当前草稿到「最近草稿」，随时可撤销恢复。
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-8 items-center rounded-lg border border-[#E6E3F0] bg-white px-3 text-[12px] font-medium text-[#57506E] hover:text-[#181426]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyMarkdown(outputText, switchXhsRatio);
                  onClose();
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#7C3AED] px-4 text-[12px] font-semibold text-white hover:bg-[#6D28D9]"
              >
                <Check size={13} />
                <span>应用到画布</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
