/**
 * [INPUT]: depends on react, lucide-react, getUnsplashStatusNative/openExternalNative/saveUnsplashConfigNative/Settings/UnsplashStatus from ../../native/bridge, ToggleSwitch from ../ui/ToggleSwitch
 * [OUTPUT]: exports AdvancedSettingsPanel housing Unsplash integration, network proxy (with localhost bypass note), and background update policy — cleanly separated from everyday general settings
 * [POS]: Settings › 图库与高级网络 tab inside src/components/settings/, implementing progressive disclosure for power-user preferences
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react';
import {
  getUnsplashStatusNative,
  openExternalNative,
  saveUnsplashConfigNative,
  type Settings,
  type UnsplashStatus,
} from '../../native/bridge';
import { ToggleSwitch } from '../ui/ToggleSwitch';

interface AdvancedSettingsPanelProps {
  nativeSettings: Settings;
  onSaveNativeSettings: (next: Settings) => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

export function AdvancedSettingsPanel({
  nativeSettings,
  onSaveNativeSettings,
  onNotify,
}: AdvancedSettingsPanelProps) {
  const [proxyDraft, setProxyDraft] = useState(nativeSettings.proxy ?? '');
  const [unsplashStatus, setUnsplashStatus] = useState<UnsplashStatus | null>(null);
  const [unsplashKeyDraft, setUnsplashKeyDraft] = useState('');
  const [unsplashProxyDraft, setUnsplashProxyDraft] = useState(
    nativeSettings.unsplashProxy ?? '',
  );
  const [savingUnsplash, setSavingUnsplash] = useState(false);

  useEffect(() => {
    setProxyDraft(nativeSettings.proxy ?? '');
  }, [nativeSettings.proxy]);

  useEffect(() => {
    void getUnsplashStatusNative().then((st) => {
      setUnsplashStatus(st);
      setUnsplashProxyDraft(st.proxy ?? '');
    });
  }, []);

  const handleSaveProxy = async () => {
    await onSaveNativeSettings({
      ...nativeSettings,
      proxy: proxyDraft.trim(),
    });
    onNotify(
      proxyDraft.trim() ? '网络代理已保存' : '已切换为跟随系统代理',
      'success',
    );
  };

  const handleSaveUnsplash = async (clearKey = false) => {
    setSavingUnsplash(true);
    try {
      const next = await saveUnsplashConfigNative(
        unsplashKeyDraft,
        clearKey,
        unsplashProxyDraft,
      );
      setUnsplashStatus(next);
      setUnsplashKeyDraft('');
      onNotify(
        clearKey ? '已清除 Unsplash Access Key' : '已保存 Unsplash 图库配置',
        'success',
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : '保存 Unsplash 配置失败',
        'error',
      );
    } finally {
      setSavingUnsplash(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Unsplash 图库 */}
      <section className="overflow-hidden rounded-2xl border border-[#ECE9F5] bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-[#ECE9F5] bg-[#FAF9FE] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <ImageIcon size={14} className="text-[#7C3AED]" />
            <span className="text-[12px] font-bold text-[#181426]">
              Unsplash 免费高清图库（可选）
            </span>
            {unsplashStatus?.configured && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                <CheckCircle2 size={10.5} />
                <span>已就绪</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => openExternalNative('https://unsplash.com/developers')}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11.5px] font-medium text-[#6D28D9] hover:underline"
          >
            <span>申请免费 Key</span>
            <ExternalLink size={11} />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <p className="text-[12px] leading-relaxed text-[#57506E]">
            配置免费的 Access Key（加密存系统钥匙串）或自建代理地址后，可在画布「素材与图库」直接搜索无版权摄影配图。
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="block text-[11px] font-semibold text-[#57506E]">
                Access Key
              </span>
              <input
                type="password"
                value={unsplashKeyDraft}
                onChange={(e) => setUnsplashKeyDraft(e.target.value)}
                placeholder={
                  unsplashStatus?.hasKey
                    ? '已存在钥匙串（输入新 Key 可覆盖）'
                    : '粘贴 Unsplash Access Key'
                }
                spellCheck={false}
                className="h-9 w-full rounded-lg border border-[#E6E3F0] bg-[#FAF9FE] px-3 text-[12.5px] text-[#181426] outline-none transition-colors focus:border-[#7C3AED] focus:bg-white"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] font-semibold text-[#57506E]">
                自建代理地址（可选，免填 Key）
              </span>
              <input
                type="text"
                value={unsplashProxyDraft}
                onChange={(e) => setUnsplashProxyDraft(e.target.value)}
                placeholder="https://your-unsplash-proxy.example.com"
                spellCheck={false}
                className="h-9 w-full rounded-lg border border-[#E6E3F0] bg-[#FAF9FE] px-3 text-[12.5px] text-[#181426] outline-none transition-colors focus:border-[#7C3AED] focus:bg-white"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-[#8C85A3]">
              {unsplashStatus?.configured
                ? unsplashStatus.hasKey
                  ? '当前状态：已使用系统钥匙串 Key 接入'
                  : '当前状态：已使用自定义代理接入'
                : '当前状态：未配置（不影响本地上传图片与截图）'}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              {unsplashStatus?.hasKey && (
                <button
                  type="button"
                  disabled={savingUnsplash}
                  onClick={() => void handleSaveUnsplash(true)}
                  className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-3 text-[11.5px] font-medium text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50"
                >
                  清除 Key
                </button>
              )}
              <button
                type="button"
                disabled={savingUnsplash}
                onClick={() => void handleSaveUnsplash(false)}
                className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg bg-[#181426] px-3.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#2E2744] disabled:opacity-50"
              >
                {savingUnsplash ? '保存中…' : '保存图库配置'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. 网络代理 */}
      <section className="overflow-hidden rounded-2xl border border-[#ECE9F5] bg-white">
        <div className="flex items-center gap-2 border-b border-[#ECE9F5] bg-[#FAF9FE] px-4 py-2.5">
          <Globe size={14} className="text-[#7C3AED]" />
          <span className="text-[12px] font-bold text-[#181426]">
            网络代理（可选）
          </span>
        </div>
        <div className="space-y-2.5 p-4">
          <p className="text-[12px] leading-relaxed text-[#57506E]">
            仅用于云端大模型 API 与检查在线更新；留空则自动跟随系统代理。本机推理服务（<code className="rounded bg-[#F5F4FA] px-1 py-0.5 font-mono text-[11px]">127.0.0.1 / localhost</code>）始终自动直连绕过代理。
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={proxyDraft}
              onChange={(e) => setProxyDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSaveProxy();
                }
              }}
              placeholder="例如 http://127.0.0.1:7890（留空使用系统代理）"
              spellCheck={false}
              className="h-9 flex-1 rounded-lg border border-[#E6E3F0] bg-[#FAF9FE] px-3 text-[12.5px] text-[#181426] outline-none transition-colors focus:border-[#7C3AED] focus:bg-white"
            />
            <button
              type="button"
              onClick={() => void handleSaveProxy()}
              className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-lg bg-[#181426] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#2E2744]"
            >
              保存
            </button>
          </div>
        </div>
      </section>

      {/* 3. 自动更新策略 */}
      <section className="overflow-hidden rounded-2xl border border-[#ECE9F5] bg-white">
        <div className="flex items-center gap-2 border-b border-[#ECE9F5] bg-[#FAF9FE] px-4 py-2.5">
          <RefreshCw size={14} className="text-[#7C3AED]" />
          <span className="text-[12px] font-bold text-[#181426]">
            后台更新策略
          </span>
        </div>
        <div className="divide-y divide-[#F2EFF8]">
          <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13px] font-semibold text-[#181426]">
                自动后台检查更新
              </p>
              <p className="text-[11.5px] text-[#57506E]">
                启动后与每 4 小时静默巡检经过 Ed25519 数字签名的官方版本清单。
              </p>
            </div>
            <ToggleSwitch
              checked={nativeSettings.autoCheckUpdate !== false}
              onChange={(v) =>
                void onSaveNativeSettings({ ...nativeSettings, autoCheckUpdate: v })
              }
              ariaLabel="自动后台检查更新"
            />
          </label>

          <label
            className={`flex items-center justify-between gap-4 px-4 py-3.5 ${
              nativeSettings.autoCheckUpdate !== false
                ? 'cursor-pointer'
                : 'cursor-not-allowed opacity-55'
            }`}
          >
            <div>
              <p className="text-[13px] font-semibold text-[#181426]">
                静默自动下载更新
              </p>
              <p className="text-[11.5px] text-[#57506E]">
                发现新版本后在后台静默下载增量包，不打扰创作；下次退出或点击重启时生效。
              </p>
            </div>
            <ToggleSwitch
              checked={nativeSettings.autoDownloadUpdate !== false}
              disabled={nativeSettings.autoCheckUpdate === false}
              onChange={(v) =>
                void onSaveNativeSettings({
                  ...nativeSettings,
                  autoDownloadUpdate: v,
                })
              }
              ariaLabel="静默自动下载更新"
            />
          </label>
        </div>
      </section>
    </div>
  );
}
