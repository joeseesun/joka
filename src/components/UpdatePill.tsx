/**
 * [INPUT]: depends on react, lucide-react, formatBytes from ../lib/releaseNotes, ReleaseNotesView from ./ui/ReleaseNotesView, Tooltip from ./ui/Tooltip, UpdateState from ../studio/useStudioIntegrations
 * [OUTPUT]: exports UpdatePill non-intrusive StudioHeader status capsule and anchored release-notes popover
 * [POS]: calm header update entry inside src/components/ modeled on Arc/Linear/Raycast passive update pills; never uses modals, gradients, or Sparkles icons
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowUpCircle, CheckCircle2, Download, Loader2, X } from 'lucide-react';
import { formatBytes } from '../lib/releaseNotes';
import type { UpdateState } from '../studio/useStudioIntegrations';
import { ReleaseNotesView } from './ui/ReleaseNotesView';
import { Tooltip } from './ui/Tooltip';

interface UpdatePillProps {
  updateState: UpdateState;
  dismissedUpdateKey: string | null;
  onDismissForSession: (key: string) => void;
  onInstallUpdate: () => Promise<void>;
  onRelaunch: () => void;
  onSkipVersion: (version: string) => Promise<void>;
}

export function UpdatePill({
  updateState,
  dismissedUpdateKey,
  onDismissForSession,
  onInstallUpdate,
  onRelaunch,
  onSkipVersion,
}: UpdatePillProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const { phase, info, progress } = updateState;
  const latest = info?.latestVersion?.trim() ?? '';
  const showPhase = phase === 'ready' || phase === 'available' || phase === 'downloading';
  const pillKey = latest ? `${phase}:${latest}` : '';
  const visible = Boolean(showPhase && latest && dismissedUpdateKey !== pillKey);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  useEffect(() => {
    if (!visible && open) {
      setOpen(false);
    }
  }, [open, visible]);

  if (!visible) return null;

  const pct = progress?.percent ?? 0;
  const downloaded = progress?.downloaded ?? 0;
  const total = progress?.total ?? 0;

  const pillClasses =
    phase === 'ready'
      ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:border-[#6EE7B7] hover:bg-[#D1FAE5]'
      : phase === 'available'
        ? 'border-[#DFD5FA] bg-[#F5F2FF] text-[#6D28D9] hover:border-[#C4B5FD] hover:bg-[#EDE9FE]'
        : 'border-[#E6E3F0] bg-[#F7F6FC] text-[#57506E] hover:border-[#D4CEE6]';

  const tipText =
    phase === 'ready'
      ? `Joka v${latest} 已准备就绪，点击查看详情或重启更新`
      : phase === 'downloading'
        ? `正在后台静默下载 Joka v${latest}`
        : `发现新版本 Joka v${latest}`;

  return (
    <div ref={rootRef} className="relative inline-flex">
      <Tooltip content={tipText} side="bottom" disabled={open}>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-[11.5px] font-semibold transition ${pillClasses}`}
        >
          {phase === 'ready' && (
            <>
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
              <CheckCircle2 size={13} className="text-[#059669]" />
              <span>重启更新 v{latest}</span>
            </>
          )}
          {phase === 'available' && (
            <>
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#7C3AED]" />
              <ArrowUpCircle size={13} className="text-[#7C3AED]" />
              <span>发现 v{latest}</span>
            </>
          )}
          {phase === 'downloading' && (
            <>
              <Loader2 size={13} className="animate-spin text-[#7C3AED]" />
              <span>更新中 {pct}%</span>
            </>
          )}
        </button>
      </Tooltip>

      {open && (
        <div
          role="dialog"
          aria-label={`Joka v${latest} 更新详情`}
          className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-24px)] rounded-2xl border border-[#E6E3F0] bg-white p-3.5 text-[#181426] shadow-[0_18px_42px_-12px_rgba(45,29,88,0.22)] ring-1 ring-black/5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[13.5px] font-bold text-[#181426]">Joka v{latest}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    phase === 'ready'
                      ? 'bg-[#ECFDF5] text-[#047857]'
                      : phase === 'downloading'
                        ? 'bg-[#F5F4FA] text-[#57506E]'
                        : 'bg-[#F5F2FF] text-[#6D28D9]'
                  }`}
                >
                  {phase === 'ready'
                    ? '已就绪'
                    : phase === 'downloading'
                      ? '后台下载中'
                      : '新版本'}
                </span>
              </div>
              {info?.date && (
                <p className="mt-0.5 text-[10.5px] text-[#8C85A3]">发布于 {info.date}</p>
              )}
            </div>
            <button
              type="button"
              aria-label="收起更新详情"
              onClick={() => setOpen(false)}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[#8C85A3] transition hover:bg-[#F5F4FA] hover:text-[#181426]"
            >
              <X size={13} />
            </button>
          </div>

          <div className="mt-2.5 max-h-48 overflow-y-auto rounded-xl border border-[#ECE9F5] bg-[#F7F6FC] p-2.5">
            <ReleaseNotesView notes={info?.notes} />
          </div>

          {phase === 'downloading' && (
            <div className="mt-2.5 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-[#57506E]">
                <span>正在下载增量更新包…</span>
                <span className="font-mono">
                  {total > 0 ? `${formatBytes(downloaded)} / ${formatBytes(total)}` : `${pct}%`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECE9F5]">
                <div
                  className="h-full rounded-full bg-[#7C3AED] transition-all duration-150"
                  style={{ width: `${Math.max(5, pct)}%` }}
                />
              </div>
            </div>
          )}

          {phase === 'ready' && (
            <p className="mt-2.5 text-[11px] leading-relaxed text-[#047857]">
              更新包已通过 Ed25519 签名校验；若暂不重启，下次退出 Joka 时也会自动完成升级。
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5">
            {phase === 'ready' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onDismissForSession(pillKey);
                    setOpen(false);
                  }}
                  className="inline-flex h-8 items-center rounded-xl border border-[#E6E3F0] bg-white px-2.5 text-[11.5px] font-medium text-[#57506E] transition hover:bg-[#F7F6FC] hover:text-[#181426]"
                >
                  稍后
                </button>
                <button
                  type="button"
                  onClick={onRelaunch}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#10B981] px-3 text-[11.5px] font-semibold text-white transition hover:bg-[#059669]"
                >
                  <CheckCircle2 size={13} />
                  <span>立即重启更新</span>
                </button>
              </>
            )}

            {phase === 'available' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    void onSkipVersion(latest);
                  }}
                  className="mr-auto inline-flex h-8 items-center rounded-xl px-2 text-[11px] font-medium text-[#8C85A3] transition hover:bg-[#F5F4FA] hover:text-[#57506E]"
                >
                  跳过此版本
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDismissForSession(pillKey);
                    setOpen(false);
                  }}
                  className="inline-flex h-8 items-center rounded-xl border border-[#E6E3F0] bg-white px-2.5 text-[11.5px] font-medium text-[#57506E] transition hover:bg-[#F7F6FC] hover:text-[#181426]"
                >
                  稍后
                </button>
                <button
                  type="button"
                  onClick={() => void onInstallUpdate()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 text-[11.5px] font-semibold text-white transition hover:bg-[#6D28D9]"
                >
                  <Download size={12} />
                  <span>下载并更新</span>
                </button>
              </>
            )}

            {phase === 'downloading' && (
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-8 items-center rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] px-3 text-[11.5px] font-medium text-[#57506E] transition hover:bg-[#ECE9F5] hover:text-[#181426]"
              >
                后台继续下载
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
