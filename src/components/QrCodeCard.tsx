/**
 * [INPUT]: depends on react, lucide-react icons, QrCodeConfig/QrCodeMode/QrCodePlacement from ../core/types, getQrReadabilityStatus from ../core/qrcode, and DisclosureCard from ./ui/DisclosureCard
 * [OUTPUT]: exports QrCodeCard collapsed-by-default progressive disclosure panel for text/URL QR generation and custom QR image upload
 * [POS]: zero-distraction footer QR configurator inside components/, consumed by AuthorPanel
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useRef } from 'react';
import { ImagePlus, Link2, QrCode, Trash2 } from 'lucide-react';
import type { QrCodeConfig, QrCodeMode, QrCodePlacement } from '../core/types';
import { getQrReadabilityStatus } from '../core/qrcode';
import { DisclosureCard } from './ui/DisclosureCard';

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
      <label className="flex cursor-pointer items-center justify-between text-[12px] text-stone-700">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <QrCode size={12} />
          在海报底部显示二维码
        </span>
        <input
          type="checkbox"
          checked={qrCode.enabled}
          onChange={(e) =>
            onChangeQrCode({ ...qrCode, enabled: e.target.checked })
          }
          className="h-4 w-4 rounded accent-orange-600"
        />
      </label>

      {qrCode.enabled && (
        <div className="space-y-2.5 pt-1">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-stone-200/60 p-1">
            {MODE_OPTIONS.map((opt) => {
              const active = qrCode.mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeQrCode({ ...qrCode, mode: opt.id })}
                  className={`rounded-md py-1 text-[11px] font-medium transition ${
                    active
                      ? 'bg-white text-stone-900 shadow-2xs'
                      : 'text-stone-600 hover:text-stone-900'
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
                className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[12px] text-stone-900 outline-none focus:border-orange-500"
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
                      className="inline-flex items-center gap-1 rounded-md border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-medium text-orange-800 transition hover:bg-orange-100"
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
                            : 'text-stone-500'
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
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-stone-300 bg-white py-2.5 text-[11px] font-medium text-stone-600 transition hover:border-orange-500 hover:text-orange-700"
                >
                  <ImagePlus size={13} />
                  <span>上传微信 / 公众号二维码图</span>
                </button>
              ) : (
                <div className="flex items-center gap-2.5 rounded-lg border border-stone-200 bg-white p-2">
                  <img
                    src={qrDataUrl}
                    alt="自定义二维码预览"
                    className="h-11 w-11 rounded border border-stone-200 object-cover"
                  />
                  <div className="flex flex-1 flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => qrInputRef.current?.click()}
                      className="rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100"
                    >
                      更换码图
                    </button>
                    <button
                      type="button"
                      aria-label="移除二维码图片"
                      onClick={() => void onClearQrImage()}
                      className="inline-flex items-center rounded-md border border-stone-200 bg-white px-2 py-1 text-stone-500 hover:text-rose-600"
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
            className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[12px] text-stone-900 outline-none focus:border-orange-500"
          />

          <div className="flex items-center justify-between text-[11px] text-stone-600">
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
                        ? 'border-orange-600 bg-orange-50 text-orange-700'
                        : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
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
