/**
 * [INPUT]: depends on react, lucide-react, AppInfo/Settings/Status/chooseExportDirNative/openFolderNative from ../../native/bridge, ExportFormat from ../../core/types, ToggleSwitch from ../ui/ToggleSwitch
 * [OUTPUT]: exports GeneralSettingsPanel (launch at login, Accessibility permission, default export format/directory, auto-save toggle, auto-update toggle, proxy URL)
 * [POS]: Settings › 通用设置 tab modeled on SubCast
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useState } from 'react';
import { CheckCircle2, FolderOpen, KeyRound, RotateCcw } from 'lucide-react';
import type { ExportFormat } from '../../core/types';
import {
  chooseExportDirNative,
  openFolderNative,
  type AppInfo,
  type Settings,
  type Status,
} from '../../native/bridge';
import { ToggleSwitch } from '../ui/ToggleSwitch';

interface GeneralSettingsPanelProps {
  appInfo: AppInfo;
  nativeStatus: Status | null;
  nativeSettings: Settings;
  onToggleOpenAtLogin: (enabled: boolean) => Promise<void>;
  onGrantAccess: () => Promise<void>;
  onSaveNativeSettings: (next: Settings) => Promise<void>;
  exportFormat: ExportFormat;
  onChangeExportFormat: (fmt: ExportFormat) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

export function GeneralSettingsPanel({
  appInfo,
  nativeStatus,
  nativeSettings,
  onToggleOpenAtLogin,
  onGrantAccess,
  onSaveNativeSettings,
  exportFormat,
  onChangeExportFormat,
  onNotify,
}: GeneralSettingsPanelProps) {
  const [proxyDraft, setProxyDraft] = useState(nativeSettings.proxy ?? '');
  const [granting, setGranting] = useState(false);

  useEffect(() => {
    setProxyDraft(nativeSettings.proxy ?? '');
  }, [nativeSettings.proxy]);

  const customExportDir = (nativeSettings.exportDir ?? '').trim();
  const effectiveExportDir = customExportDir || appInfo.defaultExportDir || '';

  const handleChooseExportDir = async () => {
    try {
      const picked = await chooseExportDirNative();
      if (!picked) return;
      await onSaveNativeSettings({
        ...nativeSettings,
        exportDir: picked,
      });
      onNotify('默认保存位置已更新', 'success');
    } catch {
      onNotify('设置默认保存位置失败，请重试', 'error');
    }
  };

  const handleResetExportDir = async () => {
    await onSaveNativeSettings({
      ...nativeSettings,
      exportDir: '',
    });
    onNotify('已恢复为系统下载目录', 'info');
  };

  const handleOpenExportDir = async () => {
    try {
      await openFolderNative(effectiveExportDir);
    } catch {
      onNotify('无法打开导出目录', 'error');
    }
  };

  const handleSaveProxy = async () => {
    await onSaveNativeSettings({
      ...nativeSettings,
      proxy: proxyDraft.trim(),
    });
    onNotify(proxyDraft.trim() ? '网络代理已保存' : '已切换为跟随系统代理', 'success');
  };

  return (
    <div className="space-y-4">
      {/* 系统行为 */}
      <section className="overflow-hidden rounded-xl border border-[#ECE9F5] bg-white">
        <div className="border-b border-[#ECE9F5] bg-[#F7F6FC] px-4 py-2 text-[11.5px] font-bold text-[#57506E]">
          系统与启动
        </div>
        <div className="divide-y divide-[#F2EFF8]">
          <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-[#181426]">开机自动启动 Joka</p>
              <p className="text-[11.5px] text-[#57506E]">
                驻留顶部菜单栏，随时随地按下快捷键划词做海报。
              </p>
            </div>
            <ToggleSwitch
              checked={appInfo.openAtLogin}
              onChange={(v) => void onToggleOpenAtLogin(v)}
              ariaLabel="开机自动启动 Joka"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-[#181426]">启动时自动检查更新</p>
              <p className="text-[11.5px] text-[#57506E]">
                仅比对经过 Ed25519 数字签名的官方版本清单。
              </p>
            </div>
            <ToggleSwitch
              checked={nativeSettings.autoCheckUpdate !== false}
              onChange={(v) =>
                void onSaveNativeSettings({ ...nativeSettings, autoCheckUpdate: v })
              }
              ariaLabel="启动时自动检查更新"
            />
          </label>

          {nativeStatus && (
            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-[#181426]">辅助功能划词权限</p>
                <p className="text-[11.5px] text-[#57506E]">
                  {nativeStatus.trusted
                    ? '已授权，可读取其他 App 当前选中的文本内容。'
                    : '未授权时无法跨应用抓取划词内容，请授权 Joka。'}
                </p>
              </div>
              {nativeStatus.trusted ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#047857]">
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
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 text-[12px] font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-50"
                >
                  <KeyRound size={12} />
                  <span>{granting ? '等待授权…' : '去开启权限'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 默认导出偏好 */}
      <section className="overflow-hidden rounded-xl border border-[#ECE9F5] bg-white">
        <div className="border-b border-[#ECE9F5] bg-[#F7F6FC] px-4 py-2 text-[11.5px] font-bold text-[#57506E]">
          导出与网络
        </div>
        <div className="divide-y divide-[#F2EFF8]">
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-[#181426]">默认下载图片格式</p>
              <p className="text-[11.5px] text-[#57506E]">
                PNG 清晰无损（推荐文字海报）；JPG / WebP 体积更小。
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-0.5">
              {(['png', 'jpeg', 'webp'] as ExportFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onChangeExportFormat(fmt)}
                  className={`rounded-lg px-3 py-1 text-[11.5px] font-semibold uppercase transition ${
                    exportFormat === fmt
                      ? 'bg-[#7C3AED] text-white shadow-2xs'
                      : 'text-[#57506E] hover:text-[#181426]'
                  }`}
                >
                  {fmt === 'jpeg' ? 'JPG' : fmt.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[13px] font-semibold text-[#181426]">默认保存位置</p>
                <p className="text-[11.5px] text-[#57506E]">
                  单图下载与批量导出文件夹的默认保存目录。
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleChooseExportDir()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E6E3F0] bg-white px-2.5 text-[12px] font-semibold text-[#181426] transition hover:border-[#D4CEE6] hover:bg-[#F7F6FC]"
                >
                  <FolderOpen size={13} className="text-[#7C3AED]" />
                  <span>选择文件夹</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenExportDir()}
                  className="inline-flex h-8 items-center rounded-lg border border-[#E6E3F0] bg-[#F7F6FC] px-2.5 text-[12px] font-medium text-[#57506E] transition hover:border-[#D4CEE6] hover:text-[#181426]"
                >
                  打开
                </button>
                {customExportDir && (
                  <button
                    type="button"
                    onClick={() => void handleResetExportDir()}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2.5 text-[12px] font-medium text-[#57506E] transition hover:border-[#D4CEE6] hover:text-[#181426]"
                  >
                    <RotateCcw size={12} />
                    <span>恢复默认</span>
                  </button>
                )}
              </div>
            </div>
            <div className="truncate rounded-lg border border-[#ECE9F5] bg-[#F7F6FC] px-3 py-1.5 font-mono text-[11.5px] text-[#57506E]">
              {effectiveExportDir || '系统下载目录'}
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-[#181426]">
                直接保存到默认位置（跳过确认弹窗）
              </p>
              <p className="text-[11.5px] text-[#57506E]">
                开启后，点击「下载」或「全部导出」将直接写入上方目录，不再每次弹出确认框；若重名会自动编号避免覆盖。
              </p>
            </div>
            <ToggleSwitch
              checked={Boolean(nativeSettings.autoSaveToDefault)}
              onChange={(v) =>
                void onSaveNativeSettings({ ...nativeSettings, autoSaveToDefault: v })
              }
              ariaLabel="直接保存到默认位置"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-[#181426]">
                导出完成后自动在访达中显示
              </p>
              <p className="text-[11.5px] text-[#57506E]">
                单图保存或批量导出文件夹后，自动打开访达并高亮选中结果，方便直接拖拽发帖。
              </p>
            </div>
            <ToggleSwitch
              checked={Boolean(nativeSettings.autoRevealExport)}
              onChange={(v) =>
                void onSaveNativeSettings({ ...nativeSettings, autoRevealExport: v })
              }
              ariaLabel="导出完成后自动在访达中显示"
            />
          </label>

          <div className="space-y-2 px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-[#181426]">网络代理（可选）</p>
              <p className="text-[11.5px] text-[#57506E]">
                用于在线模型 API 与检查更新；留空则自动跟随系统代理。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={proxyDraft}
                onChange={(e) => setProxyDraft(e.target.value)}
                placeholder="例如 http://127.0.0.1:7890（留空使用系统代理）"
                spellCheck={false}
                className="h-9 flex-1 rounded-lg border border-[#E6E3F0] bg-[#F7F6FC] px-3 text-[12.5px] text-[#181426] outline-none focus:border-[#7C3AED] focus:bg-white"
              />
              <button
                type="button"
                onClick={() => void handleSaveProxy()}
                className="inline-flex h-9 items-center rounded-lg bg-[#181426] px-3.5 text-[12px] font-semibold text-white transition hover:bg-[#2E2744]"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
