/**
 * [INPUT]: depends on react, lucide-react icons, QrCodeConfig/QrCodeMode/QrCodePlacement from ../core/types, getQrReadabilityStatus from ../core/qrcode, and DisclosureCard, ToggleSwitch from ./ui/
 * [OUTPUT]: exports QrCodeCard collapsed-by-default progressive disclosure panel for text/URL QR generation and custom QR image upload
 * [POS]: zero-distraction footer QR configurator inside components/, consumed by AuthorPanel
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useRef } from 'react';
import { ImagePlus, Link2, QrCode, Trash2 } from 'lucide-react';
import type { QrCodeConfig, QrCodeMode, QrCodePlacement } from '../core/types';
import { getQrReadabilityStatus } from '../core/qrcode';
import { DisclosureCard } from './ui/DisclosureCard';
import { ToggleSwitch } from './ui/ToggleSwitch';

interface QrCodeCardProps {
  qrCode: QrCodeConfig;
  sourceUrl?: string;
  qrDataUrl: string | null;
  onChangeQrCode: (next: QrCodeConfig) => void;
  onUploadQrImage: (file: File) => Promise<void>;
  onClearQrImage: () => Promise<void>;
}

const MODE_OPTIONS: { id: QrCodeMode; label: string }[] = [
  { id: 'text', label: '文字 / 链接生成' },
  { id: 'image', label: '上传现成二维码图' },
];

const PLACEMENT_OPTIONS: { id: QrCodePlacement; label: string }[] = [
  { id: 'last-slide', label: '仅尾页' },
  { id: 'all-slides', label: '每页' },
];

export function QrCodeCard({
  qrCode,
  sourceUrl,
  qrDataUrl,
  onChangeQrCode,
  onUploadQrImage,
  onClearQrImage,
}: QrCodeCardProps) {
  const qrInputRef = useRef<HTMLInputElement | null>(null);
  const readability =
    qrCode.mode === 'text' && qrCode.content.trim()
      ? getQrReadabilityStatus(qrCode.content)
      : null;

  const statusText = !qrCode.enabled
    ? '关闭'
    : qrCode.mode === 'image'
      ? qrDataUrl
        ? '已传码图'
        : '待上传'
      : qrCode.content.trim()
        ? '已开启'
        : '待填写';

  return (
    <DisclosureCard title="底部二维码" status={statusText}>
      <label className="flex cursor-pointer items-center justify-between text-[12px] text-[#181426]">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <QrCode size={12} className="text-[#0891B2]" />
          在海报底部显示二维码
        </span>
        <ToggleSwitch
          checked={qrCode.enabled}
          onChange={(checked) => onChangeQrCode({ ...qrCode, enabled: checked })}
          ariaLabel="在海报底部显示二维码"
        />
      </label>

      {qrCode.enabled && (
        <div className="space-y-2.5 pt-1">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#F2F0F9] p-1">
            {MODE_OPTIONS.map((opt) => {
              const active = qrCode.mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeQrCode({ ...qrCode, mode: opt.id })}
                  className={`rounded-md py-1 text-[11px] font-medium transition ${
                    active
                      ? 'bg-white text-[#181426] shadow-2xs'
                      : 'text-[#57506E] hover:text-[#181426]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {qrCode.mode === 'text' ? (
            <div className="space-y-1.5">
              <textarea
                rows={2}
                maxLength={500}
                value={qrCode.content}
                onChange={(e) =>
                  onChangeQrCode({ ...qrCode, content: e.target.value })
                }
                placeholder="输入网址、个人主页或任意自定义内容…"
                className="w-full rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1.5 text-[12px] text-[#181426] outline-none transition focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/12"
              />
              {(sourceUrl || readability) && (
                <div className="flex items-center justify-between gap-2">
                  {sourceUrl ? (
                    <button
                      type="button"
                      onClick={() =>
                        onChangeQrCode({
                          ...qrCode,
                          content: sourceUrl,
                          caption: qrCode.caption || '扫码读原文',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#DDD6FE] bg-[#F5F0FF] px-2 py-0.5 text-[10px] font-medium text-[#6D28D9] transition hover:bg-[#EDE9FE]"
                    >
                      <Link2 size={10} />
                      <span>填入当前网页链接</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  {readability && (
                    <span
                      className={`text-[10px] font-medium ${
                        readability.level === 'dense'
                          ? 'text-amber-600'
                          : readability.level === 'ideal'
                            ? 'text-emerald-600'
                            : 'text-[#8C85A3]'
                      }`}
                    >
                      {readability.label}（{readability.bytes}B）
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div>
              <input
                ref={qrInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void onUploadQrImage(file);
                }}
              />
              {!qrDataUrl ? (
                <button
                  type="button"
                  onClick={() => qrInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[#D6CFE8] bg-[#F7F6FC] py-2.5 text-[11px] font-medium text-[#57506E] transition hover:border-[#7C3AED] hover:text-[#6D28D9]"
                >
                  <ImagePlus size={13} />
                  <span>上传微信 / 公众号二维码图</span>
                </button>
              ) : (
                <div className="flex items-center gap-2.5 rounded-lg border border-[#E6E3F0] bg-white p-2">
                  <img
                    src={qrDataUrl}
                    alt="自定义二维码预览"
                    className="h-11 w-11 rounded border border-[#E6E3F0] object-cover"
                  />
                  <div className="flex flex-1 flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => qrInputRef.current?.click()}
                      className="rounded-md border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] font-medium text-[#181426] hover:bg-[#F7F6FC]"
                    >
                      更换码图
                    </button>
                    <button
                      type="button"
                      aria-label="移除二维码图片"
                      onClick={() => void onClearQrImage()}
                      className="inline-flex items-center rounded-md border border-[#E6E3F0] bg-white px-2 py-1 text-[#8C85A3] hover:text-rose-600"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <input
            type="text"
            maxLength={16}
            value={qrCode.caption}
            onChange={(e) =>
              onChangeQrCode({ ...qrCode, caption: e.target.value })
            }
            placeholder="可选提示语（如：扫码读原文 / 长按关注）"
            className="w-full rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1.5 text-[12px] text-[#181426] outline-none transition focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/12"
          />

          <div className="flex items-center justify-between text-[11px] text-[#57506E]">
            <span>多图组图显示</span>
            <div className="flex gap-1">
              {PLACEMENT_OPTIONS.map((opt) => {
                const active = qrCode.placement === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChangeQrCode({ ...qrCode, placement: opt.id })
                    }
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                      active
                        ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                        : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </DisclosureCard>
  );
}
