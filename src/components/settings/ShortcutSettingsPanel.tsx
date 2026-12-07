/**
 * [INPUT]: depends on react, lucide-react, STUDIO_ACTIONS/acceleratorFromEvent/checkShortcutConflict/comboOf/prettyCombo/resolveShortcutMap from ../../lib/shortcuts, prettyShortcut/Status from ../../native/bridge
 * [OUTPUT]: exports ShortcutSettingsPanel (global capture shortcut recorder + studio shortcut customizer with conflict swap)
 * [POS]: Settings › 快捷键 tab modeled on SubCast's ShortcutSettings
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useState } from 'react';
import { Keyboard, RotateCcw, X } from 'lucide-react';
import {
  STUDIO_ACTIONS,
  acceleratorFromEvent,
  checkShortcutConflict,
  comboOf,
  prettyCombo,
  resolveShortcutMap,
  type ShortcutMap,
  type StudioActionId,
} from '../../lib/shortcuts';
import { prettyShortcut, type Status } from '../../native/bridge';

interface ShortcutSettingsPanelProps {
  nativeStatus: Status | null;
  shortcutValue: string;
  silentShortcut?: string;
  ocrShortcut?: string;
  basketShortcut?: string;
  onSetGlobalShortcut: (accelerator: string) => Promise<void>;
  customShortcuts: ShortcutMap;
  onSaveCustomShortcuts: (next: ShortcutMap) => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

const DEFAULT_CAPTURE = 'Alt+CmdOrCtrl+P';

export function ShortcutSettingsPanel({
  nativeStatus,
  shortcutValue,
  silentShortcut = 'Alt+Shift+CmdOrCtrl+P',
  ocrShortcut = 'Alt+Shift+CmdOrCtrl+S',
  basketShortcut = 'Alt+CmdOrCtrl+A',
  onSetGlobalShortcut,
  customShortcuts,
  onSaveCustomShortcuts,
  onNotify,
}: ShortcutSettingsPanelProps) {
  const [recordingGlobal, setRecordingGlobal] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [recordingAction, setRecordingAction] = useState<StudioActionId | null>(null);
  const [conflictNote, setConflictNote] = useState<{
    id: StudioActionId;
    text: string;
    swap?: { combo: string; from: StudioActionId };
  } | null>(null);

  const activeMap = resolveShortcutMap(customShortcuts);

  useEffect(() => {
    if (!recordingGlobal) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingGlobal(false);
        return;
      }
      const accel = acceleratorFromEvent(e);
      if (!accel) {
        setGlobalError('全局划词快捷键需要至少包含一个修饰键（如 ⌘ / ⌥ / ⌃）');
        return;
      }
      setRecordingGlobal(false);
      setGlobalError(null);
      void onSetGlobalShortcut(accel).catch((err) => {
        setGlobalError(err instanceof Error ? err.message : '注册全局快捷键失败');
      });
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [recordingGlobal, onSetGlobalShortcut]);

  useEffect(() => {
    if (!recordingAction) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingAction(null);
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        void onSaveCustomShortcuts({
          ...customShortcuts,
          [recordingAction]: [],
        });
        setRecordingAction(null);
        setConflictNote(null);
        return;
      }
      const combo = comboOf(e);
      if (!combo) return;

      const { reserved, takenBy } = checkShortcutConflict(
        combo,
        recordingAction,
        customShortcuts,
      );
      if (reserved) {
        setConflictNote({
          id: recordingAction,
          text: `${prettyCombo(combo)} 为系统保留快捷键，不能占用`,
        });
        setRecordingAction(null);
        return;
      }
      if (takenBy) {
        const takenDef = STUDIO_ACTIONS.find((a) => a.id === takenBy)!;
        setConflictNote({
          id: recordingAction,
          text: `${prettyCombo(combo)} 已被「${takenDef.label}」占用`,
          swap: { combo, from: takenBy },
        });
        setRecordingAction(null);
        return;
      }
      void onSaveCustomShortcuts({
        ...customShortcuts,
        [recordingAction]: [combo],
      });
      setConflictNote(null);
      setRecordingAction(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [recordingAction, customShortcuts, onSaveCustomShortcuts]);

  const swapCombo = (targetId: StudioActionId, combo: string, fromId: StudioActionId) => {
    void onSaveCustomShortcuts({
      ...customShortcuts,
      [fromId]: activeMap[fromId].filter((k) => k !== combo),
      [targetId]: [combo],
    });
    setConflictNote(null);
  };

  const resetAction = (id: StudioActionId) => {
    const next = { ...customShortcuts };
    delete next[id];
    void onSaveCustomShortcuts(next);
    setConflictNote(null);
  };

  const groups = Array.from(new Set(STUDIO_ACTIONS.map((a) => a.group)));
  const hasCustomStudioKeys = Object.keys(customShortcuts).length > 0;
  const activeShortcut = nativeStatus?.shortcut || shortcutValue || DEFAULT_CAPTURE;

  return (
    <div className="space-y-5">
      {/* 全局划词快捷键卡片 */}
      <section className="space-y-3 rounded-xl border border-[#DFD5FA] bg-[#F7F6FC] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5">
              <Keyboard size={14} className="text-[#7C3AED]" />
              <h4 className="text-[13px] font-bold text-[#181426]">
                全局划词生成海报快捷键
              </h4>
            </div>
            <p className="text-[11.5px] text-[#57506E]">
              在微信、Safari、Notion 或任意 App 选中文字，按下此热键立即唤醒 Joka 排版。
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRecordingAction(null);
                setGlobalError(null);
                setRecordingGlobal((v) => !v);
              }}
              className={`min-w-[116px] rounded-xl border px-3 py-1.5 font-mono text-[12.5px] font-semibold transition ${
                recordingGlobal
                  ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                  : 'border-[#DFD5FA] bg-white text-[#181426] hover:border-[#7C3AED]'
              }`}
            >
              {recordingGlobal ? '请按下新组合…' : prettyShortcut(activeShortcut)}
            </button>
            {activeShortcut !== DEFAULT_CAPTURE && (
              <button
                type="button"
                onClick={() => {
                  setGlobalError(null);
                  void onSetGlobalShortcut(DEFAULT_CAPTURE)
                    .then(() => onNotify('已恢复默认划词快捷键 ⌥⌘P', 'info'))
                    .catch((e) =>
                      setGlobalError(e instanceof Error ? e.message : '恢复失败'),
                    );
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2.5 text-[11px] font-medium text-[#57506E] hover:text-[#181426]"
              >
                <RotateCcw size={11} />
                <span>恢复默认</span>
              </button>
            )}
          </div>
        </div>

        {(globalError || nativeStatus?.shortcutError) && (
          <p className="rounded-lg bg-rose-50 px-3 py-1.5 text-[11.5px] text-rose-700">
            {globalError || `当前快捷键未生效：${nativeStatus?.shortcutError}`}
          </p>
        )}

        <div className="grid grid-cols-1 gap-1.5 border-t border-[#E6E3F0] pt-2.5 sm:grid-cols-3">
          {[
            { label: '静默成图进剪贴板', acc: silentShortcut },
            { label: '区域截屏离线 OCR', acc: ocrShortcut },
            { label: '加入多段摘录篮', acc: basketShortcut },
          ].map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#ECE9F5] bg-white px-2.5 py-1.5 text-[11px]"
            >
              <span className="truncate font-medium text-[#57506E]">{item.label}</span>
              <kbd className="shrink-0 whitespace-nowrap font-mono font-semibold text-[#181426]">
                {prettyShortcut(item.acc)}
              </kbd>
            </div>
          ))}
        </div>
      </section>

      {/* 工作室内快捷键 */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-[13px] font-bold text-[#181426]">工作室内快捷键</h4>
            <p className="text-[11px] text-[#8C85A3]">
              点击按键即可重新录制；按 Esc 取消，按 ⌫ 清除该动作快捷键。
            </p>
          </div>
          {hasCustomStudioKeys && (
            <button
              type="button"
              onClick={() => {
                void onSaveCustomShortcuts({});
                setConflictNote(null);
                onNotify('已恢复工作室内全部默认快捷键', 'info');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] hover:bg-[#F7F6FC] hover:text-[#181426]"
            >
              <RotateCcw size={11} />
              <span>全部恢复默认</span>
            </button>
          )}
        </div>

        <div className="space-y-3">
          {groups.map((group) => (
            <div
              key={group}
              className="overflow-hidden rounded-xl border border-[#ECE9F5] bg-white"
            >
              <div className="border-b border-[#ECE9F5] bg-[#F7F6FC] px-3.5 py-1.5 text-[11px] font-semibold text-[#57506E]">
                {group}
              </div>
              <div className="divide-y divide-[#F2EFF8]">
                {STUDIO_ACTIONS.filter((a) => a.group === group).map((def) => {
                  const keys = activeMap[def.id];
                  const isRec = recordingAction === def.id;
                  const isChanged =
                    customShortcuts[def.id] != null &&
                    JSON.stringify(customShortcuts[def.id]) !== JSON.stringify(def.keys);

                  return (
                    <div key={def.id} className="px-3.5 py-2">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[12.5px] font-medium text-[#181426]">
                          {def.label}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setRecordingGlobal(false);
                              setRecordingAction(isRec ? null : def.id);
                            }}
                            className={`min-w-[82px] rounded-lg border px-2.5 py-1 font-mono text-[11.5px] font-semibold transition ${
                              isRec
                                ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                                : 'border-[#E6E3F0] bg-[#F7F6FC] text-[#181426] hover:border-[#C4B5FD]'
                            }`}
                          >
                            {isRec
                              ? '请按键…'
                              : keys.length > 0
                                ? keys.map((k) => prettyCombo(k)).join(' / ')
                                : '未绑定'}
                          </button>
                          {isChanged && (
                            <button
                              type="button"
                              aria-label={`恢复${def.label}默认快捷键`}
                              onClick={() => resetAction(def.id)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E3F0] bg-white text-[#8C85A3] hover:text-[#181426]"
                            >
                              <RotateCcw size={11} />
                            </button>
                          )}
                        </div>
                      </div>

                      {conflictNote?.id === def.id && (
                        <div className="mt-1.5 flex items-center gap-2 rounded-lg bg-[#FFFBEB] px-2.5 py-1 text-[11px] text-[#B45309]">
                          <span>{conflictNote.text}</span>
                          {conflictNote.swap && (
                            <button
                              type="button"
                              onClick={() =>
                                swapCombo(
                                  def.id,
                                  conflictNote.swap!.combo,
                                  conflictNote.swap!.from,
                                )
                              }
                              className="font-semibold text-[#6D28D9] underline"
                            >
                              改给这里用
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label="忽略提示"
                            onClick={() => setConflictNote(null)}
                            className="ml-auto text-[#92400E]"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
