/**
 * [INPUT]: depends on lucide-react, logo.png/follow-qr.jpg/reward-qr.png from ../../assets/, AppInfo/UpdateCheckResult/UpdateProgressEvent/openExternalNative from ../../native/bridge, ToggleSwitch from ../ui/ToggleSwitch
 * [OUTPUT]: exports AboutSupportPanel (version badge, signed auto-updater UI, dual WeChat QR cards for follow & reward, creator links)
 * [POS]: Settings › 关于与支持 tab modeled on SubCast's About section
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import {
  CheckCircle2,
  ExternalLink,
  Github,
  Globe,
  Loader2,
  MessageCircle,
  RefreshCw,
} from 'lucide-react';
import logoMark from '../../assets/logo.png';
import followQr from '../../assets/follow-qr.jpg';
import rewardQr from '../../assets/reward-qr.png';
import {
  openExternalNative,
  type AppInfo,
  type UpdateCheckResult,
  type UpdateProgressEvent,
} from '../../native/bridge';
import { ToggleSwitch } from '../ui/ToggleSwitch';

interface AboutSupportPanelProps {
  appInfo: AppInfo;
  autoCheckUpdate: boolean;
  onToggleAutoCheck: (v: boolean) => void;
  updateState: {
    phase: 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'error';
    info: UpdateCheckResult | null;
    progress: UpdateProgressEvent | null;
    error: string | null;
  };
  onCheckUpdate: (manual?: boolean) => Promise<void>;
  onInstallUpdate: () => Promise<void>;
  onRelaunch: () => void;
}

const LINKS: { label: string; url: string }[] = [
  { label: 'joka.qiaomu.ai', url: 'https://joka.qiaomu.ai' },
  { label: '博客', url: 'https://blog.qiaomu.ai' },
  { label: '乔木推荐', url: 'https://tuijian.qiaomu.ai' },
  { label: 'X (@vista8)', url: 'https://x.com/vista8' },
  { label: 'GitHub', url: 'https://github.com/joeseesun/joka' },
];

export function AboutSupportPanel({
  appInfo,
  autoCheckUpdate,
  onToggleAutoCheck,
  updateState,
  onCheckUpdate,
  onInstallUpdate,
  onRelaunch,
}: AboutSupportPanelProps) {
  const { phase, info, progress, error } = updateState;
  const pct = progress?.percent ?? 0;

  return (
    <div className="space-y-4">
      {/* 品牌与版本头 */}
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#ECE9F5] bg-[#F7F6FC] p-4">
        <img
          src={logoMark}
          alt="Joka"
          className="h-14 w-14 shrink-0 rounded-2xl border border-[#DFD5FA] bg-white p-1.5 object-contain shadow-xs"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-[17px] font-bold tracking-tight text-[#181426]">Joka</h4>
            <span className="rounded-full border border-[#DFD5FA] bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#6D28D9]">
              v{appInfo.version}
            </span>
          </div>
          <p className="text-[12px] text-[#57506E]">
            选中任意文字，快捷键一键生成高颜值文字海报与小红书图文卡片组图。
          </p>
        </div>
      </div>

      {/* 在线签名自动更新区块 */}
      <section className="space-y-3 rounded-xl border border-[#ECE9F5] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-[13px] font-bold text-[#181426]">在线自动更新</h4>
            <p className="text-[11px] text-[#8C85A3]">
              通过 GitHub Releases 拉取经过 Ed25519 签名验证的增量/全量更新包。
            </p>
          </div>

          <div className="flex items-center gap-2">
            {phase === 'available' && (
              <button
                type="button"
                onClick={() => void onInstallUpdate()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 text-[12px] font-semibold text-white hover:bg-[#6D28D9]"
              >
                <RefreshCw size={12} />
                <span>下载并更新到 v{info?.latestVersion}</span>
              </button>
            )}
            {phase === 'ready' && (
              <button
                type="button"
                onClick={onRelaunch}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#10B981] px-3 text-[12px] font-semibold text-white hover:bg-[#059669]"
              >
                <CheckCircle2 size={13} />
                <span>立即重启完成更新</span>
              </button>
            )}
            {(phase === 'idle' || phase === 'latest' || phase === 'error' || phase === 'checking' || phase === 'downloading') && (
              <button
                type="button"
                disabled={phase === 'checking' || phase === 'downloading'}
                onClick={() => void onCheckUpdate(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E6E3F0] bg-white px-3 text-[12px] font-semibold text-[#181426] hover:bg-[#F7F6FC] disabled:opacity-50"
              >
                {phase === 'checking' || phase === 'downloading' ? (
                  <Loader2 size={12} className="animate-spin text-[#7C3AED]" />
                ) : (
                  <RefreshCw size={12} />
                )}
                <span>
                  {phase === 'checking'
                    ? '正在检查…'
                    : phase === 'downloading'
                      ? `下载中 ${pct}%`
                      : '检查更新'}
                </span>
              </button>
            )}
          </div>
        </div>

        {phase === 'downloading' && (
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#ECE9F5]">
            <div
              className="h-full rounded-full bg-[#7C3AED] transition-all duration-150"
              style={{ width: `${Math.max(4, pct)}%` }}
            />
          </div>
        )}

        {phase === 'latest' && (
          <p className="text-[12px] text-[#047857]">✓ 当前已是最新版本 v{appInfo.version}</p>
        )}
        {phase === 'available' && info?.notes && (
          <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[#F7F6FC] p-2.5 text-[11px] leading-relaxed text-[#57506E]">
            {info.notes}
          </pre>
        )}
        {phase === 'error' && error && (
          <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-rose-600">
            <span>检查更新失败：{error}</span>
            <button
              type="button"
              onClick={() => void openExternalNative('https://joka.qiaomu.ai/#download')}
              className="font-semibold text-[#6D28D9] underline"
            >
              前往官网手动下载
            </button>
          </div>
        )}

        <label className="flex cursor-pointer items-center justify-between border-t border-[#F2EFF8] pt-2.5">
          <span className="text-[11.5px] text-[#57506E]">启动时自动检查新版本</span>
          <ToggleSwitch
            checked={autoCheckUpdate}
            onChange={onToggleAutoCheck}
            ariaLabel="启动时自动检查新版本"
          />
        </label>
      </section>

      {/* 常用跳转 */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void openExternalNative('https://joka.qiaomu.ai')}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E6E3F0] bg-white px-3 text-[12px] font-medium text-[#181426] hover:bg-[#F7F6FC]"
        >
          <Globe size={13} className="text-[#7C3AED]" />
          <span>官方网站</span>
        </button>
        <button
          type="button"
          onClick={() =>
            void openExternalNative('https://github.com/joeseesun/joka/issues/new')
          }
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E6E3F0] bg-white px-3 text-[12px] font-medium text-[#181426] hover:bg-[#F7F6FC]"
        >
          <MessageCircle size={13} className="text-[#7C3AED]" />
          <span>反馈问题</span>
        </button>
        <button
          type="button"
          onClick={() => void openExternalNative('https://github.com/joeseesun/joka')}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E6E3F0] bg-white px-3 text-[12px] font-medium text-[#181426] hover:bg-[#F7F6FC]"
        >
          <Github size={13} className="text-[#181426]" />
          <span>开源仓库</span>
        </button>
      </div>

      {/* 关注与赞赏双二维码卡片 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-xl border border-[#ECE9F5] bg-[#F7F6FC] p-3">
          <img
            src={followQr}
            alt="向阳乔木推荐看公众号二维码"
            className="h-24 w-24 shrink-0 rounded-lg border border-[#E6E3F0] bg-white object-cover"
          />
          <div className="space-y-1">
            <p className="text-[13px] font-bold text-[#181426]">关注公众号</p>
            <p className="text-[11.5px] leading-relaxed text-[#57506E]">
              微信扫码关注「向阳乔木推荐看」，第一时间获取版本更新与 AI 工具分享。
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-[#ECE9F5] bg-[#F7F6FC] p-3">
          <img
            src={rewardQr}
            alt="赞赏二维码"
            className="h-24 w-24 shrink-0 rounded-lg border border-[#E6E3F0] bg-white object-cover"
          />
          <div className="space-y-1">
            <p className="text-[13px] font-bold text-[#181426]">请我喝杯咖啡</p>
            <p className="text-[11.5px] leading-relaxed text-[#57506E]">
              如果 Joka 帮到了你的创作和排版，欢迎微信扫码赞赏支持持续更新。
            </p>
          </div>
        </div>
      </div>

      {/* 底部版权与友链 */}
      <div className="flex flex-wrap items-center gap-3 border-t border-[#ECE9F5] pt-3 text-[11px] text-[#8C85A3]">
        {LINKS.map((item) => (
          <button
            key={item.url}
            type="button"
            onClick={() => void openExternalNative(item.url)}
            className="inline-flex items-center gap-0.5 text-[#57506E] hover:text-[#7C3AED]"
          >
            <span>{item.label}</span>
            <ExternalLink size={10} />
          </button>
        ))}
        <span className="ml-auto">© {new Date().getFullYear()} 向阳乔木 · MIT</span>
      </div>
    </div>
  );
}
