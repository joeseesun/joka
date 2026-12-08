/**
 * [INPUT]: depends on react, lucide-react, parseXhsCaptionSections from ../../lib/aiPrompts, Tooltip from ../ui/Tooltip
 * [OUTPUT]: exports AiCaptionPanel (structured Xiaohongshu title/body/tag cards with per-part 1-click copy + raw editor toggle) and AiStudioFooter (auto-trigger caption workflow, 3:4 ratio toggle, and apply-to-canvas CTA)
 * [POS]: caption preview/editor and modal footer action bar inside src/components/ai/, mounted by AiStudioModal
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Hash,
  LayoutGrid,
  Tag,
} from 'lucide-react';
import { parseXhsCaptionSections } from '../../lib/aiPrompts';
import { Tooltip } from '../ui/Tooltip';

export function AiCaptionPanel({
  captionText,
  latencyMs,
  copiedCaption,
  onChangeCaption,
  onCopyCaption,
  onCopyPiece,
}: {
  captionText: string;
  latencyMs: number | null;
  copiedCaption: boolean;
  onChangeCaption: (next: string) => void;
  onCopyCaption: () => void;
  onCopyPiece: (text: string, label: string) => void;
}) {
  const [rawView, setRawView] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const parsed = useMemo(
    () => parseXhsCaptionSections(captionText),
    [captionText],
  );
  const hasStructured =
    parsed.titles.length > 0 || parsed.tags.length > 0;

  const triggerPieceCopy = (key: string, text: string, label: string) => {
    onCopyPiece(text, label);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 顶部工具栏 */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#ECE9F5] bg-white px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-[12.5px] font-bold text-[#181426]">
            小红书配套发帖文案
          </span>
          {latencyMs !== null && (
            <span className="font-mono text-[10.5px] text-[#8C85A3]">
              {(latencyMs / 1000).toFixed(1)}s
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {hasStructured && (
            <div className="inline-flex rounded-lg border border-[#E6E3F0] bg-[#FAF9FE] p-0.5">
              <button
                type="button"
                onClick={() => setRawView(false)}
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  !rawView
                    ? 'bg-[#181426] text-white'
                    : 'text-[#57506E] hover:text-[#181426]'
                }`}
              >
                <LayoutGrid size={11} />
                <span>分块复制</span>
              </button>
              <button
                type="button"
                onClick={() => setRawView(true)}
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  rawView
                    ? 'bg-[#181426] text-white'
                    : 'text-[#57506E] hover:text-[#181426]'
                }`}
              >
                <Code2 size={11} />
                <span>全文编辑</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onCopyCaption}
            className="inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#7C3AED] px-3 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#6D28D9]"
          >
            {copiedCaption ? <Check size={12} /> : <Copy size={12} />}
            <span>{copiedCaption ? '已复制整套' : '复制整套配文'}</span>
          </button>
        </div>
      </div>

      {/* 主体：结构化分块视图 vs 原始全文编辑 */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {!rawView && hasStructured ? (
          <div className="space-y-3">
            {parsed.titles.length > 0 && (
              <section className="rounded-xl border border-[#E6E3F0] bg-white p-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-[11.5px] font-bold text-[#181426]">
                    备选标题（点击单条直接复制）
                  </span>
                  <span className="text-[10.5px] text-[#8C85A3]">
                    {parsed.titles.length} 个候选
                  </span>
                </div>
                <div className="space-y-1.5">
                  {parsed.titles.map((title, idx) => {
                    const key = `title-${idx}`;
                    const copied = copiedKey === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          triggerPieceCopy(key, title, `已复制备选标题 ${idx + 1}`)
                        }
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#ECE9F5] bg-[#FAF9FE] px-3 py-2 text-left transition-colors hover:border-[#C4B5FD] hover:bg-[#F4F0FF]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#EDE9FE] font-mono text-[10.5px] font-bold text-[#6D28D9]">
                            {idx + 1}
                          </span>
                          <span className="truncate text-[12.5px] font-semibold text-[#181426]">
                            {title}
                          </span>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium text-[#6D28D9]">
                          {copied ? (
                            <>
                              <Check size={12} className="text-emerald-600" />
                              <span className="text-emerald-600">已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy size={11} />
                              <span>复制</span>
                            </>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {parsed.body && (
              <section className="rounded-xl border border-[#E6E3F0] bg-white p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11.5px] font-bold text-[#181426]">
                    笔记正文
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      triggerPieceCopy('body', parsed.body, '已复制笔记正文')
                    }
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#E6E3F0] bg-[#FAF9FE] px-2 py-0.5 text-[11px] font-medium text-[#57506E] transition-colors hover:border-[#C4B5FD] hover:text-[#6D28D9]"
                  >
                    {copiedKey === 'body' ? (
                      <Check size={11} className="text-emerald-600" />
                    ) : (
                      <Copy size={11} />
                    )}
                    <span>{copiedKey === 'body' ? '已复制' : '复制正文'}</span>
                  </button>
                </div>
                <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-[#181426]">
                  {parsed.body}
                </p>
              </section>
            )}

            {parsed.tags.length > 0 && (
              <section className="rounded-xl border border-[#E6E3F0] bg-white p-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#181426]">
                    <Hash size={12} className="text-[#7C3AED]" />
                    <span>推荐话题标签</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      triggerPieceCopy(
                        'tags',
                        parsed.tags.join(' '),
                        '已复制全部话题标签',
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#E6E3F0] bg-[#FAF9FE] px-2 py-0.5 text-[11px] font-medium text-[#57506E] transition-colors hover:border-[#C4B5FD] hover:text-[#6D28D9]"
                  >
                    {copiedKey === 'tags' ? (
                      <Check size={11} className="text-emerald-600" />
                    ) : (
                      <Copy size={11} />
                    )}
                    <span>
                      {copiedKey === 'tags' ? '已复制' : '复制全部标签'}
                    </span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {parsed.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        triggerPieceCopy(tag, tag, `已复制标签 ${tag}`)
                      }
                      className="shrink-0 whitespace-nowrap rounded-full border border-[#DFD5FA] bg-[#F4F0FF] px-2.5 py-1 text-[11.5px] font-medium text-[#6D28D9] transition-colors hover:border-[#7C3AED] hover:bg-[#EDE9FE]"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          <textarea
            value={captionText}
            onChange={(e) => onChangeCaption(e.target.value)}
            className="min-h-[360px] h-full w-full resize-none rounded-xl border border-[#E6E3F0] bg-white p-4 text-[12.5px] leading-relaxed text-[#181426] outline-none focus:border-[#7C3AED]"
          />
        )}
      </div>
    </div>
  );
}

export function AiStudioFooter({
  activeSlideCount,
  canApply,
  engineReady,
  switchXhsRatio,
  onChangeSwitchXhsRatio,
  onGoCaptionWithCards,
  onClose,
  onApplyToCanvas,
}: {
  activeSlideCount: number;
  canApply: boolean;
  engineReady: boolean;
  switchXhsRatio: boolean;
  onChangeSwitchXhsRatio: (next: boolean) => void;
  onGoCaptionWithCards: () => void;
  onClose: () => void;
  onApplyToCanvas: () => void;
}) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#ECE9F5] bg-white px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <Tooltip
          content="带入这套卡片内容并立即生成小红书标题、正文与话题标签"
          side="top"
        >
          <button
            type="button"
            disabled={!engineReady}
            onClick={onGoCaptionWithCards}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#DFD5FA] bg-[#F4F0FF] px-3 text-[11.5px] font-semibold text-[#6D28D9] transition-colors hover:border-[#7C3AED] hover:bg-[#EDE9FE] disabled:opacity-45"
          >
            <Tag size={12} />
            <span>一键写配套配文与标签</span>
          </button>
        </Tooltip>

        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] text-[#57506E] select-none">
          <input
            type="checkbox"
            checked={switchXhsRatio}
            onChange={(e) => onChangeSwitchXhsRatio(e.target.checked)}
            className="accent-[#7C3AED]"
          />
          <span className="whitespace-nowrap">同步切至 3:4 竖版</span>
        </label>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-3 text-[12px] font-medium text-[#57506E] transition-colors hover:bg-[#F5F4FA]"
        >
          取消
        </button>
        <button
          type="button"
          disabled={!canApply}
          onClick={onApplyToCanvas}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#7C3AED] px-4 text-[12px] font-semibold text-white shadow-xs transition-colors hover:bg-[#6D28D9] disabled:opacity-45"
        >
          <Check size={13} />
          <span>
            导入画布{activeSlideCount > 1 ? `（${activeSlideCount} 张）` : ''}
          </span>
        </button>
      </div>
    </div>
  );
}
