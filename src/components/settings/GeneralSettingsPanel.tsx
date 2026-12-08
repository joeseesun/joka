/**
 * [INPUT]: depends on lucide-react, AppInfo/Settings/chooseExportDirNative/openFolderNative from ../../native/bridge, ExportFormat from ../../core/types, ToggleSwitch from ../ui/ToggleSwitch
 * [OUTPUT]: exports GeneralSettingsPanel focused cleanly on everyday workflow settings (launch at login, macOS Dock visibility, captured image insertion mode, default export format/directory, auto-save, and auto-reveal)
 * [POS]: Settings › 常规与工作流 tab inside src/components/settings/, keeping low-frequency proxy/Unsplash/permission controls cleanly separated
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { FolderOpen, RotateCcw, SlidersHorizontal, Download } from 'lucide-react';
import type { ExportFormat } from '../../core/types';
import {
  chooseExportDirNative,
  openFolderNative,
  type AppInfo,
  type Settings,
} from '../../native/bridge';
import { ToggleSwitch } from '../ui/ToggleSwitch';

interface GeneralSettingsPanelProps {
  appInfo: AppInfo;
  nativeSettings: Settings;
  onToggleOpenAtLogin: (enabled: boolean) => Promise<void>;
  onSaveNativeSettings: (next: Settings) => Promise<void>;
  exportFormat: ExportFormat;
  onChangeExportFormat: (fmt: ExportFormat) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

const DOCK_MODE_OPTIONS = [
  { value: 'auto', label: '打开窗口时' },
  { value: 'always', label: '始终显示' },
  { value: 'never', label: '仅菜单栏' },
] as const;

type DockModeValue = (typeof DOCK_MODE_OPTIONS)[number]['value'];

const DOCK_MODE_DESC: Record<DockModeValue, string> = {
  auto: '工作室打开时显示在程序坞并支持 ⌘+Tab 切换，关闭窗口后隐藏到菜单栏。',
  always: '常驻程序坞与顶部菜单栏，关闭工作室窗口后图标仍保留在程序坞。',
  never: '纯菜单栏模式，全程不在程序坞与 ⌘+Tab 切换器中显示。',
};

const DOCK_MODE_TOAST: Record<DockModeValue, string> = {
  auto: '程序坞图标已设为仅打开窗口时显示',
  always: '程序坞图标已设为始终显示',
  never: '已切换为纯菜单栏模式',
};

const CAPTURED_IMAGE_MODE_OPTIONS = [
  { value: 'floating', label: '自由浮动图' },
  { value: 'hero', label: '顶部配图' },
  { value: 'backdrop', label: '画布背景' },
] as const;

type CapturedImageModeValue = (typeof CAPTURED_IMAGE_MODE_OPTIONS)[number]['value'];

const CAPTURED_IMAGE_MODE_DESC: Record<CapturedImageModeValue, string> = {
  floating: '默认不覆盖现有文字与配图，直接作为可自由拖放/缩放/旋转/抠底的浮动图入画布。',
  hero: '经典图文卡片模式，将抓取的图片设为顶部主配图（替换原有主配图）。',
  backdrop: '直接铺作全幅画布背景，垫在已有文字编辑框背后。',
};

const CAPTURED_IMAGE_MODE_TOAST: Record<CapturedImageModeValue, string> = {
  floating: '快捷抓图已设为默认以自由浮动图入画布',
  hero: '快捷抓图已设为默认插入为顶部配图',
  backdrop: '快捷抓图已设为默认铺为全幅画布背景',
};

export function GeneralSettingsPanel({
  appInfo,
  nativeSettings,
  onToggleOpenAtLogin,
  onSaveNativeSettings,
  exportFormat,
  onChangeExportFormat,
  onNotify,
}: GeneralSettingsPanelProps) {
  const dockMode: DockModeValue =
    nativeSettings.dockMode === 'always' || nativeSettings.dockMode === 'never'
      ? nativeSettings.dockMode
      : 'auto';

  const handleChangeDockMode = async (mode: DockModeValue) => {
    if (mode === dockMode) return;
    await onSaveNativeSettings({ ...nativeSettings, dockMode: mode });
    onNotify(DOCK_MODE_TOAST[mode], 'success');
  };

  const capturedImageMode: CapturedImageModeValue =
    nativeSettings.capturedImageMode === 'hero' ||
    nativeSettings.capturedImageMode === 'backdrop'
      ? nativeSettings.capturedImageMode
      : 'floating';

  const handleChangeCapturedImageMode = async (mode: CapturedImageModeValue) => {
    if (mode === capturedImageMode) return;
    await onSaveNativeSettings({ ...nativeSettings, capturedImageMode: mode });
    onNotify(CAPTURED_IMAGE_MODE_TOAST[mode], 'success');
  };

  const customExportDir = (nativeSettings.exportDir ?? '').trim();
  const effectiveExportDir = customExportDir || appInfo.defaultExportDir || '';

  const handleChooseExportDir = async () => {
    try {
      const picked = await chooseExportDirNative();
      if (!picked) return;
      await onSaveNativeSettings({ ...nativeSettings, exportDir: picked });
      onNotify('默认保存位置已更新', 'success');
    } catch {
      onNotify('设置默认保存位置失败，请重试', 'error');
    }
  };

  const handleResetExportDir = async () => {
    await onSaveNativeSettings({ ...nativeSettings, exportDir: '' });
    onNotify('已恢复为系统下载目录', 'info');
  };

  const handleOpenExportDir = async () => {
    try {
      await openFolderNative(effectiveExportDir);
    } catch {
      onNotify('无法打开导出目录', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. 基础体验与画布捕获 */}
      <section className="overflow-hidden rounded-2xl border border-[#ECE9F5] bg-white">
        <div className="flex items-center gap-2 border-b border-[#ECE9F5] bg-[#FAF9FE] px-4 py-2.5">
          <SlidersHorizontal size={14} className="text-[#7C3AED]" />
          <span className="text-[12px] font-bold text-[#181426]">
            启动与画布习惯
          </span>
        </div>
        <div className="divide-y divide-[#F2EFF8]">
          <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13px] font-semibold text-[#181426]">
                开机自动启动 Joka
              </p>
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

          {appInfo.platform === 'darwin' && (
            <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[#181426]">
                  程序坞（Dock）图标
                </p>
                <p className="text-[11.5px] text-[#57506E]">
                  {DOCK_MODE_DESC[dockMode]}
                </p>
              </div>
              <div
                role="group"
                aria-label="程序坞（Dock）图标"
                className="inline-flex shrink-0 rounded-xl border border-[#E6E3F0] bg-[#FAF9FE] p-0.5"
              >
                {DOCK_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={dockMode === opt.value}
                    onClick={() => void handleChangeDockMode(opt.value)}
                    className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                      dockMode === opt.value
                        ? 'bg-[#7C3AED] text-white shadow-2xs'
                        : 'text-[#57506E] hover:text-[#181426]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-[#181426]">
                快捷抓图入画布方式
              </p>
              <p className="text-[11.5px] text-[#57506E]">
                {CAPTURED_IMAGE_MODE_DESC[capturedImageMode]}
              </p>
            </div>
            <div
              role="group"
              aria-label="快捷抓图入画布方式"
              className="inline-flex shrink-0 rounded-xl border border-[#E6E3F0] bg-[#FAF9FE] p-0.5"
            >
              {CAPTURED_IMAGE_MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={capturedImageMode === opt.value}
                  onClick={() => void handleChangeCapturedImageMode(opt.value)}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                    capturedImageMode === opt.value
                      ? 'bg-[#7C3AED] text-white shadow-2xs'
                      : 'text-[#57506E] hover:text-[#181426]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. 导出与文件保存 */}
      <section className="overflow-hidden rounded-2xl border border-[#ECE9F5] bg-white">
        <div className="flex items-center gap-2 border-b border-[#ECE9F5] bg-[#FAF9FE] px-4 py-2.5">
          <Download size={14} className="text-[#7C3AED]" />
          <span className="text-[12px] font-bold text-[#181426]">
            导出与文件保存
          </span>
        </div>
        <div className="divide-y divide-[#F2EFF8]">
          <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13px] font-semibold text-[#181426]">
                默认下载图片格式
              </p>
              <p className="text-[11.5px] text-[#57506E]">
                PNG 清晰无损（推荐文字海报，附带可拖回还原的配方元数据）；JPG / WebP 体积更小。
              </p>
            </div>
            <div className="inline-flex shrink-0 rounded-xl border border-[#E6E3F0] bg-[#FAF9FE] p-0.5">
              {(['png', 'jpeg', 'webp'] as ExportFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onChangeExportFormat(fmt)}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1 text-[11.5px] font-semibold uppercase transition-colors ${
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

          <div className="space-y-2.5 px-4 py-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[13px] font-semibold text-[#181426]">
                  默认保存位置
                </p>
                <p className="text-[11.5px] text-[#57506E]">
                  单图下载与批量导出文件夹的默认保存目录。
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleChooseExportDir()}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-2.5 text-[12px] font-semibold text-[#181426] transition-colors hover:border-[#D4CEE6] hover:bg-[#FAF9FE]"
                >
                  <FolderOpen size={13} className="text-[#7C3AED]" />
                  <span>选择文件夹</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenExportDir()}
                  className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-[#FAF9FE] px-2.5 text-[12px] font-medium text-[#57506E] transition-colors hover:border-[#D4CEE6] hover:text-[#181426]"
                >
                  打开
                </button>
                {customExportDir && (
                  <button
                    type="button"
                    onClick={() => void handleResetExportDir()}
                    className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-2.5 text-[12px] font-medium text-[#57506E] transition-colors hover:border-[#D4CEE6] hover:text-[#181426]"
                  >
                    <RotateCcw size={12} />
                    <span>恢复默认</span>
                  </button>
                )}
              </div>
            </div>
            <div className="truncate rounded-lg border border-[#ECE9F5] bg-[#FAF9FE] px-3 py-1.5 font-mono text-[11.5px] text-[#57506E]">
              {effectiveExportDir || '系统下载目录'}
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13px] font-semibold text-[#181426]">
                直接保存到默认位置（跳过确认弹窗）
              </p>
              <p className="text-[11.5px] text-[#57506E]">
                开启后点击「下载」或「全部导出」直接写入上方目录，重名自动编号避免覆盖。
              </p>
            </div>
            <ToggleSwitch
              checked={Boolean(nativeSettings.autoSaveToDefault)}
              onChange={(v) =>
                void onSaveNativeSettings({
                  ...nativeSettings,
                  autoSaveToDefault: v,
                })
              }
              ariaLabel="直接保存到默认位置"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13px] font-semibold text-[#181426]">
                导出完成后自动在访达中显示
              </p>
              <p className="text-[11.5px] text-[#57506E]">
                单图或组图文件夹保存完成后自动定位高亮，方便直接拖进小红书或公众号。
              </p>
            </div>
            <ToggleSwitch
              checked={Boolean(nativeSettings.autoRevealExport)}
              onChange={(v) =>
                void onSaveNativeSettings({
                  ...nativeSettings,
                  autoRevealExport: v,
                })
              }
              ariaLabel="导出完成后自动在访达中显示"
            />
          </label>
        </div>
      </section>
    </div>
  );
}
