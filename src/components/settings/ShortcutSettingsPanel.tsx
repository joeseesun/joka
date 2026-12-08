/**
 * [INPUT]: depends on react, lucide-react, STUDIO_ACTIONS/acceleratorFromEvent/checkShortcutConflict/comboOf/prettyCombo/resolveShortcutMap from ../../lib/shortcuts, prettyShortcut/Status from ../../native/bridge
 * [OUTPUT]: exports ShortcutSettingsPanel (global capture shortcut recorder + studio shortcut customizer with conflict swap)
 * [POS]: Settings › 快捷键 tab modeled on SubCast's ShortcutSettings
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Feather,
  KeyRound,
  Keyboard,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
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
import {
  grantScreenRecordingNative,
  prettyShortcut,
  type AppInfo,
  type Status,
} from '../../native/bridge';

interface ShortcutSettingsPanelProps {
  appInfo: AppInfo;
  nativeStatus: Status | null;
  onGrantAccess: () => Promise<void>;
  shortcutValue: string;
  aiShortcut?: string;
  silentShortcut?: string;
  ocrShortcut?: string;
  basketShortcut?: string;
  onSetGlobalShortcut: (accelerator: string) => Promise<void>;
  onSetAiShortcut?: (accelerator: string) => Promise<void>;
  customShortcuts: ShortcutMap;
  onSaveCustomShortcuts: (next: ShortcutMap) => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

const DEFAULT_CAPTURE = 'Alt+CmdOrCtrl+P';
const DEFAULT_AI_CAPTURE = 'Alt+CmdOrCtrl+G';

export function ShortcutSettingsPanel({
  appInfo,
  nativeStatus,
  onGrantAccess,
  shortcutValue,
  aiShortcut = DEFAULT_AI_CAPTURE,
  silentShortcut = 'Alt+Shift+CmdOrCtrl+P',
  ocrShortcut = 'Alt+Shift+CmdOrCtrl+S',
  basketShortcut = 'Alt+CmdOrCtrl+A',
  onSetGlobalShortcut,
  onSetAiShortcut,
  customShortcuts,
  onSaveCustomShortcuts,
  onNotify,
}: ShortcutSettingsPanelProps) {
  const [granting, setGranting] = useState(false);
  const [grantingScreen, setGrantingScreen] = useState(false);
  const [studioKeysExpanded, setStudioKeysExpanded] = useState(
    () => Object.keys(customShortcuts).length > 0,
  );
  const [recordingGlobalTarget, setRecordingGlobalTarget] = useState<'capture' | 'ai' | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [recordingAction, setRecordingAction] = useState<StudioActionId | null>(null);
  const [conflictNote, setConflictNote] = useState<{
    id: StudioActionId;
    text: string;
    swap?: { combo: string; from: StudioActionId };
  } | null>(null);

  const activeMap = resolveShortcutMap(customShortcuts);

  useEffect(() => {
    if (!recordingGlobalTarget) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingGlobalTarget(null);
        return;
      }
      const accel = acceleratorFromEvent(e);
      if (!accel) {
        setGlobalError('全局快捷键需要至少包含一个修饰键（如 ⌘ / ⌥ / ⌃）');
        return;
      }
      const target = recordingGlobalTarget;
      setRecordingGlobalTarget(null);
      setGlobalError(null);
      const action =
        target === 'ai' && onSetAiShortcut
          ? onSetAiShortcut(accel)
          : onSetGlobalShortcut(accel);
      void action.catch((err) => {
        setGlobalError(err instanceof Error ? err.message : '注册全局快捷键失败');
      });
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [recordingGlobalTarget, onSetGlobalShortcut, onSetAiShortcut]);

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
  const customCount = Object.keys(customShortcuts).length;
  const hasCustomStudioKeys = customCount > 0;
  const activeShortcut = nativeStatus?.shortcut || shortcutValue || DEFAULT_CAPTURE;

  return (
    <div className="space-y-5">
      {/* 1. 系统授权状态（与全局热键直接相关，收口在此处一目了然） */}
      {nativeStatus && (
        <section className="overflow-hidden rounded-2xl border border-[#ECE9F5] bg-white">
          <div className="flex items-center gap-2 border-b border-[#ECE9F5] bg-[#FAF9FE] px-4 py-2.5">
            <ShieldCheck size={14} className="text-[#7C3AED]" />
            <span className="text-[12px] font-bold text-[#181426]">
              系统抓取与 OCR 权限
            </span>
          </div>
          <div className="divide-y divide-[#F2EFF8]">
            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-[#181426]">
                  辅助功能划词权限
                </p>
                <p className="text-[11.5px] text-[#57506E]">
                  {nativeStatus.trusted
                    ? '已授权，可在微信、Safari、Notion 等任意 App 划词做海报。'
                    : '未授权时无法跨应用抓取划词内容，请授权 Joka。'}
                </p>
              </div>
              {nativeStatus.trusted ? (
                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#047857]">
                  <CheckCircle2 size={12} />
                  <span>已开启</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={granting}
                  onClick={() => {
                    setGranting(true);
                    void onGrantAccess().finally(() => setGranting(false));
                  }}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#7C3AED] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#6D28D9] disabled:opacity-50"
                >
                  <KeyRound size={12} />
                  <span>{granting ? '等待授权…' : '去开启权限'}</span>
                </button>
              )}
            </div>

            {appInfo.platform === 'darwin' && (
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <div>
                  <p className="text-[13px] font-semibold text-[#181426]">
                    屏幕录制权限（截屏 OCR）
                  </p>
                  <p className="text-[11.5px] text-[#57506E]">
                    {nativeStatus.screenRecordingTrusted
                      ? '已授权，可框选任意屏幕窗口离线识别文字与表格。'
                      : '未授权时区域截屏只能看到桌面壁纸，开启后重启 Joka 生效。'}
                  </p>
                </div>
                {nativeStatus.screenRecordingTrusted ? (
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#047857]">
                    <CheckCircle2 size={12} />
                    <span>已开启</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={grantingScreen}
                    onClick={() => {
                      setGrantingScreen(true);
                      void grantScreenRecordingNative()
                        .then((ok) => {
                          if (ok) {
                            onNotify('屏幕录制权限已开启，重启 Joka 后立即生效', 'success');
                          }
                        })
                        .finally(() => setGrantingScreen(false));
                    }}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#7C3AED] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#6D28D9] disabled:opacity-50"
                  >
                    <KeyRound size={12} />
                    <span>{grantingScreen ? '等待授权…' : '去开启权限'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 2. 全局划词快捷键卡片 */}
      <section className="space-y-3 rounded-2xl border border-[#DFD5FA] bg-[#FAF9FE] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5">
              <Keyboard size={14} className="text-[#7C3AED]" />
              <h4 className="text-[13px] font-bold text-[#181426]">
                全局划词 / 剪贴板生成海报
              </h4>
            </div>
            <p className="text-[11.5px] text-[#57506E]">
              在任意 App 选中文字/图片，或先复制内容到剪贴板，按下此热键立即唤醒 Joka 排版。
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRecordingAction(null);
                setGlobalError(null);
                setRecordingGlobalTarget((v) => (v === 'capture' ? null : 'capture'));
              }}
              className={`min-w-[116px] rounded-xl border px-3 py-1.5 font-mono text-[12.5px] font-semibold transition-colors ${
                recordingGlobalTarget === 'capture'
                  ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                  : 'border-[#DFD5FA] bg-white text-[#181426] hover:border-[#7C3AED]'
              }`}
            >
              {recordingGlobalTarget === 'capture'
                ? '请按下新组合…'
                : prettyShortcut(activeShortcut)}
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E3F0] pt-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5">
              <Feather size={14} className="text-[#7C3AED]" />
              <h4 className="text-[13px] font-bold text-[#181426]">
                全局 AI 一键生成卡片
              </h4>
            </div>
            <p className="text-[11.5px] text-[#57506E]">
              自动读取选区或剪贴板文字，填入 AI 创作输入框并立即执行卡片生成（长文自动拆多图）。
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRecordingAction(null);
                setGlobalError(null);
                setRecordingGlobalTarget((v) => (v === 'ai' ? null : 'ai'));
              }}
              className={`min-w-[116px] rounded-xl border px-3 py-1.5 font-mono text-[12.5px] font-semibold transition-colors ${
                recordingGlobalTarget === 'ai'
                  ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                  : 'border-[#DFD5FA] bg-white text-[#181426] hover:border-[#7C3AED]'
              }`}
            >
              {recordingGlobalTarget === 'ai'
                ? '请按下新组合…'
                : prettyShortcut(aiShortcut || DEFAULT_AI_CAPTURE)}
            </button>
            {(aiShortcut || DEFAULT_AI_CAPTURE) !== DEFAULT_AI_CAPTURE && onSetAiShortcut && (
              <button
                type="button"
                onClick={() => {
                  setGlobalError(null);
                  void onSetAiShortcut(DEFAULT_AI_CAPTURE)
                    .then(() => onNotify('已恢复默认 AI 生成快捷键 ⌥⌘G', 'info'))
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

      {/* 3. 工作室内快捷键（渐进披露：默认折叠，普通用户不感到复杂） */}
      <section className="overflow-hidden rounded-2xl border border-[#ECE9F5] bg-white">
        <button
          type="button"
          aria-expanded={studioKeysExpanded}
          onClick={() => setStudioKeysExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-3 bg-[#FAF9FE] px-4 py-3 text-left transition-colors hover:bg-[#F4F0FF]/60"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h4 className="text-[13px] font-bold text-[#181426]">
                自定义工作室内快捷键
              </h4>
              <span className="rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[10.5px] font-semibold text-[#6D28D9]">
                {hasCustomStudioKeys
                  ? `已自定义 ${customCount} 项`
                  : `默认 ${STUDIO_ACTIONS.length} 项`}
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[#57506E]">
              {studioKeysExpanded
                ? '点击任意按键重新录制；按 Esc 取消，按 ⌫ 清除该动作绑定。'
                : '默认键位已按 macOS 习惯预设，仅在需要个人定制时展开修改。'}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11.5px] font-semibold text-[#6D28D9]">
            <span>{studioKeysExpanded ? '收起' : '展开配置'}</span>
            <ChevronDown
              size={14}
              className={`transition-transform ${studioKeysExpanded ? 'rotate-180' : ''}`}
            />
          </span>
        </button>

        {studioKeysExpanded && (
          <div className="space-y-3 border-t border-[#ECE9F5] p-4">
            {hasCustomStudioKeys && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    void onSaveCustomShortcuts({});
                    setConflictNote(null);
                    onNotify('已恢复工作室内全部默认快捷键', 'info');
                  }}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] transition-colors hover:bg-[#FAF9FE] hover:text-[#181426]"
                >
                  <RotateCcw size={11} />
                  <span>全部恢复默认</span>
                </button>
              </div>
            )}

            <div className="space-y-3">
              {groups.map((group) => (
                <div
                  key={group}
                  className="overflow-hidden rounded-xl border border-[#ECE9F5] bg-white"
                >
                  <div className="border-b border-[#ECE9F5] bg-[#FAF9FE] px-3.5 py-1.5 text-[11px] font-semibold text-[#57506E]">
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
                                  setRecordingGlobalTarget(null);
                                  setRecordingAction(isRec ? null : def.id);
                                }}
                                className={`min-w-[82px] rounded-lg border px-2.5 py-1 font-mono text-[11.5px] font-semibold transition-colors ${
                                  isRec
                                    ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                                    : 'border-[#E6E3F0] bg-[#FAF9FE] text-[#181426] hover:border-[#C4B5FD]'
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
          </div>
        )}
      </section>
    </div>
  );
}
