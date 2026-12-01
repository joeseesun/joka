/**
 * [INPUT]: depends on AuthorProfile, PhotoMode, PosterInput, PosterTypography, QrCodeConfig, SealStyle from ../core/types, DisclosureCard from ./ui/DisclosureCard, and QrCodeCard from ./QrCodeCard
 * [OUTPUT]: exports AuthorPanel progressive-disclosure controls for photo mood cards, palette extraction, attribution/kicker, editorial author footer, seal stamps, and optional footer QR code
 * [POS]: collapsed-by-default photo, personal brand, and optional QR controls inside ControlPanel content tab
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Palette, Stamp, Trash2, User } from 'lucide-react';
import type {
  AuthorProfile,
  PhotoMode,
  PosterInput,
  PosterTypography,
  QrCodeConfig,
  SealStyle,
} from '../core/types';
import { DisclosureCard } from './ui/DisclosureCard';
import { QrCodeCard } from './QrCodeCard';

const PHOTO_MODES: { id: PhotoMode; label: string }[] = [
  { id: 'none', label: '不显示' },
  { id: 'top', label: '杂志顶图' },
  { id: 'polaroid', label: '拍立得' },
  { id: 'backdrop', label: '氛围底' },
  { id: 'cinema-sub', label: '电影字幕' },
];

interface AuthorPanelProps {
  input: PosterInput;
  typography: PosterTypography;
  author: AuthorProfile;
  qrCode: QrCodeConfig;
  avatarDataUrl: string | null;
  photoDataUrl: string | null;
  qrDataUrl: string | null;
  photoMode: PhotoMode;
  photoOpenSignal: number;
  onChangeInput: (updater: (prev: PosterInput) => PosterInput) => void;
  onChangeTypography: <K extends keyof PosterTypography>(
    key: K,
    val: PosterTypography[K],
  ) => void;
  onChangeAuthor: (next: AuthorProfile) => void;
  onChangeQrCode: (next: QrCodeConfig) => void;
  onUploadPhoto: (file: File) => Promise<void>;
  onClearPhoto: () => Promise<void>;
  onChangePhotoMode: (mode: PhotoMode) => void;
  onExtractPaletteFromPhoto: () => void;
  onUploadAvatar: (file: File) => Promise<void>;
  onClearAvatar: () => Promise<void>;
  onUploadQrImage: (file: File) => Promise<void>;
  onClearQrImage: () => Promise<void>;
}

export function AuthorPanel({
  input,
  typography,
  author,
  qrCode,
  avatarDataUrl,
  photoDataUrl,
  qrDataUrl,
  photoMode,
  photoOpenSignal,
  onChangeInput,
  onChangeTypography,
  onChangeAuthor,
  onChangeQrCode,
  onUploadPhoto,
  onClearPhoto,
  onChangePhotoMode,
  onExtractPaletteFromPhoto,
  onUploadAvatar,
  onClearAvatar,
  onUploadQrImage,
  onClearQrImage,
}: AuthorPanelProps) {
  const [photoCardOpen, setPhotoCardOpen] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (photoOpenSignal > 0) {
      setPhotoCardOpen(true);
    }
  }, [photoOpenSignal]);

  const photoStatus =
    photoDataUrl && photoMode !== 'none'
      ? PHOTO_MODES.find((m) => m.id === photoMode)?.label ?? '已配图'
      : photoDataUrl
        ? '已上传'
        : '可选';

  const brandStatusParts: string[] = [];
  if (typography.showAttribution) brandStatusParts.push('出处');
  if (author.enabled) brandStatusParts.push('署名栏');
  if (author.sealText.trim()) brandStatusParts.push(`印·${author.sealText.trim()}`);
  const brandStatus = brandStatusParts.length > 0 ? brandStatusParts.join(' · ') : '默认隐藏';

  return (
    <div className="space-y-3">
      {/* 1. Photo & Mood Extraction (collapsed by default, auto-expands on drop/paste) */}
      <DisclosureCard
        title="配图与氛围取色"
        status={photoStatus}
        open={photoCardOpen}
        onToggle={setPhotoCardOpen}
      >
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void onUploadPhoto(file);
          }}
        />

        {!photoDataUrl ? (
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-stone-300 bg-white py-3 text-[12px] font-medium text-stone-600 transition hover:border-orange-500 hover:text-orange-700"
          >
            <ImagePlus size={14} />
            <span>上传配图（或直接拖入 / Cmd+V 粘贴）</span>
          </button>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <img
                src={photoDataUrl}
                alt="海报配图缩略图"
                className="h-12 w-16 rounded-lg border border-stone-200 object-cover"
              />
              <div className="flex flex-1 flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100"
                >
                  更换配图
                </button>
                <button
                  type="button"
                  onClick={onExtractPaletteFromPhoto}
                  className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-medium text-orange-800 hover:bg-orange-100"
                >
                  <Palette size={11} />
                  <span>提取渐变配色</span>
                </button>
                <button
                  type="button"
                  aria-label="移除配图"
                  onClick={() => void onClearPhoto()}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] text-stone-500 hover:text-rose-600"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1">
              {PHOTO_MODES.map((m) => {
                const active = photoMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangePhotoMode(m.id)}
                    className={`rounded-lg border py-1 text-[10px] font-medium transition ${
                      active
                        ? 'border-orange-600 bg-orange-50 text-orange-700'
                        : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </DisclosureCard>

      {/* 2. Attribution, Editorial Author Bar & Traditional Seal Stamp */}
      <DisclosureCard title="出处、署名与个人印章" status={brandStatus}>
        <label className="flex cursor-pointer items-center justify-between text-[12px] text-stone-700">
          <span>显示底部自定义出处</span>
          <input
            type="checkbox"
            checked={typography.showAttribution}
            onChange={(e) => onChangeTypography('showAttribution', e.target.checked)}
            className="h-4 w-4 rounded accent-orange-600"
          />
        </label>

        {typography.showAttribution && (
          <input
            type="text"
            value={input.attribution}
            onChange={(e) =>
              onChangeInput((prev) => ({ ...prev, attribution: e.target.value }))
            }
            placeholder="例如：尼采 / 《思考，快与慢》"
            className="w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-[12px] text-stone-900 outline-none focus:border-orange-500"
          />
        )}

        <label className="flex cursor-pointer items-center justify-between text-[12px] text-stone-700">
          <span>显示顶部自定义眉标</span>
          <input
            type="checkbox"
            checked={typography.showKicker}
            onChange={(e) => onChangeTypography('showKicker', e.target.checked)}
            className="h-4 w-4 rounded accent-orange-600"
          />
        </label>

        {typography.showKicker && (
          <input
            type="text"
            value={input.kicker}
            onChange={(e) =>
              onChangeInput((prev) => ({ ...prev, kicker: e.target.value }))
            }
            placeholder="例如：读书笔记 / 随笔"
            className="w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-[12px] text-stone-900 outline-none focus:border-orange-500"
          />
        )}

        <div className="h-px bg-stone-200/80" />

        <label className="flex cursor-pointer items-center justify-between text-[12px] text-stone-700">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <User size={12} />
            个人专栏署名底栏
          </span>
          <input
            type="checkbox"
            checked={author.enabled}
            onChange={(e) =>
              onChangeAuthor({ ...author, enabled: e.target.checked })
            }
            className="h-4 w-4 rounded accent-orange-600"
          />
        </label>

        {author.enabled && (
          <div className="space-y-2 rounded-lg border border-stone-200/80 bg-white p-2.5">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void onUploadAvatar(file);
              }}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-stone-200 bg-stone-100 text-stone-500 hover:border-orange-500"
                aria-label="上传头像"
              >
                {avatarDataUrl ? (
                  <img
                    src={avatarDataUrl}
                    alt="个人头像"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User size={14} />
                )}
              </button>
              <input
                type="text"
                value={author.name}
                maxLength={24}
                placeholder="署名（如：向阳乔木）"
                onChange={(e) =>
                  onChangeAuthor({ ...author, name: e.target.value })
                }
                className="min-w-0 flex-1 rounded-lg border border-stone-200 px-2.5 py-1 text-[12px] text-stone-900 outline-none focus:border-orange-500"
              />
              {avatarDataUrl && (
                <button
                  type="button"
                  aria-label="移除头像"
                  onClick={() => void onClearAvatar()}
                  className="rounded-md p-1 text-stone-400 hover:text-rose-600"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>

            <input
              type="text"
              value={author.handle}
              maxLength={32}
              placeholder="副标 / 账号（如：@vista8）"
              onChange={(e) =>
                onChangeAuthor({ ...author, handle: e.target.value })
              }
              className="w-full rounded-lg border border-stone-200 px-2.5 py-1 text-[12px] text-stone-900 outline-none focus:border-orange-500"
            />

            <div className="flex items-center gap-4 text-[11px] text-stone-600">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={author.showDate}
                  onChange={(e) =>
                    onChangeAuthor({ ...author, showDate: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded accent-orange-600"
                />
                <span>日期</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={author.showReadingMeta}
                  onChange={(e) =>
                    onChangeAuthor({
                      ...author,
                      showReadingMeta: e.target.checked,
                    })
                  }
                  className="h-3.5 w-3.5 rounded accent-orange-600"
                />
                <span>字数统计</span>
              </label>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px] text-stone-700">
            <span className="inline-flex items-center gap-1.5">
              <Stamp size={12} />
              个人方印（和纸 / 竖排 / 书页）
            </span>
            <div className="flex gap-1">
              {([
                { id: 'zhuwen', label: '朱文' },
                { id: 'baiwen', label: '白文' },
              ] as { id: SealStyle; label: string }[]).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() =>
                    onChangeAuthor({ ...author, sealStyle: s.id })
                  }
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                    author.sealStyle === s.id
                      ? 'border-orange-600 bg-orange-50 text-orange-700'
                      : 'border-stone-200 bg-white text-stone-600'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <input
            type="text"
            value={author.sealText}
            maxLength={4}
            placeholder="1–4 字印文（如：乔木 / 读书记）"
            onChange={(e) =>
              onChangeAuthor({ ...author, sealText: e.target.value })
            }
            className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[12px] text-stone-900 outline-none focus:border-orange-500"
          />
        </div>
      </DisclosureCard>

      {/* 3. Optional Zero-Distraction Footer QR Code */}
      <QrCodeCard
        qrCode={qrCode}
        sourceUrl={input.sourceUrl}
        qrDataUrl={qrDataUrl}
        onChangeQrCode={onChangeQrCode}
        onUploadQrImage={onUploadQrImage}
        onClearQrImage={onClearQrImage}
      />
    </div>
  );
}
