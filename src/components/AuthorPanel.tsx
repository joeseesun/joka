/**
 * [INPUT]: depends on AuthorProfile, PhotoMode, PosterInput, PosterTypography, QrCodeConfig, SealStyle from ../core/types, DisclosureCard and ToggleSwitch from ./ui/, and QrCodeCard from ./QrCodeCard
 * [OUTPUT]: exports AuthorPanel progressive-disclosure controls for photo mood cards, palette extraction, attribution/kicker, editorial author footer, seal stamps, and optional footer QR code
 * [POS]: collapsed-by-default photo, personal brand, and optional QR controls inside ControlPanel content tab
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useRef, useState } from 'react';
import { Camera, CopyCheck, ImagePlus, Layers, Palette, Stamp, Trash2, User } from 'lucide-react';
import type {
  AuthorProfile,
  PhotoFilterKind,
  PhotoMode,
  PosterInput,
  PosterTypography,
  QrCodeConfig,
  SealStyle,
} from '../core/types';
import { formatTodayIso } from '../core/dateFormat';
import { DisclosureCard } from './ui/DisclosureCard';
import { ToggleSwitch } from './ui/ToggleSwitch';
import { QrCodeCard } from './QrCodeCard';

const PHOTO_MODES: { id: PhotoMode; label: string }[] = [
  { id: 'none', label: '不显示' },
  { id: 'top', label: '杂志顶图' },
  { id: 'polaroid', label: '拍立得' },
  { id: 'backdrop', label: '氛围底' },
  { id: 'cinema-sub', label: '电影字幕' },
];

const PHOTO_FILTERS: { id: PhotoFilterKind; label: string }[] = [
  { id: 'none', label: '原图' },
  { id: 'atkinson', label: '初代Mac' },
  { id: 'floyd', label: '复古版画' },
  { id: 'risograph', label: '孔版双色' },
];

interface AuthorPanelProps {
  input: PosterInput;
  typography: PosterTypography;
  author: AuthorProfile;
  qrCode: QrCodeConfig;
  slideIndex?: number;
  slideTotal?: number;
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
  onChangePhotoAspectRatio?: (ratio: number | undefined) => void;
  onChangePhotoFilter?: (filter: PhotoFilterKind) => void;
  onSyncPhotoToAllSlides?: () => void;
  onExtractPaletteFromPhoto: () => void;
  onExtractSilkFromPhoto?: () => void;
  onTriggerAreaScreenshot?: () => void;
  onUploadAvatar: (file: File) => Promise<void>;
  onClearAvatar: () => Promise<void>;
  onUploadQrImage: (file: File) => Promise<void>;
  onClearQrImage: () => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1.5 text-[12px] text-[#181426] outline-none transition focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/12';

export function AuthorPanel({
  input,
  typography,
  author,
  qrCode,
  slideIndex = 0,
  slideTotal = 1,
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
  onChangePhotoAspectRatio,
  onChangePhotoFilter,
  onSyncPhotoToAllSlides,
  onExtractPaletteFromPhoto,
  onExtractSilkFromPhoto,
  onTriggerAreaScreenshot,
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

  const basePhotoStatus =
    photoDataUrl && photoMode !== 'none'
      ? PHOTO_MODES.find((m) => m.id === photoMode)?.label ?? '已配图'
      : photoDataUrl
        ? '已上传'
        : '可选';
  const photoStatus =
    slideTotal > 1 ? `仅第 ${slideIndex + 1} 张 · ${basePhotoStatus}` : basePhotoStatus;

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
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-dashed border-[#D6CFE8] bg-[#F7F6FC] px-2 py-2.5 text-[11.5px] font-medium text-[#57506E] transition hover:border-[#7C3AED] hover:text-[#6D28D9]"
            >
              <ImagePlus size={14} className="shrink-0" />
              <span>上传配图 / 拖入或粘贴</span>
            </button>
            {onTriggerAreaScreenshot && (
              <button
                type="button"
                onClick={onTriggerAreaScreenshot}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#DDD6FE] bg-[#F5F0FF] px-2.5 py-2.5 text-[11.5px] font-semibold text-[#6D28D9] transition hover:bg-[#EDE9FE]"
              >
                <Camera size={13} className="shrink-0" />
                <span>截屏套卡</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <img
                src={photoDataUrl}
                alt="海报配图缩略图"
                className="h-12 w-16 rounded-lg border border-[#E6E3F0] object-cover"
              />
              <div className="flex flex-1 flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="shrink-0 whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#181426] hover:bg-[#F7F6FC]"
                >
                  更换配图
                </button>
                {slideTotal > 1 && onSyncPhotoToAllSlides && (
                  <button
                    type="button"
                    onClick={onSyncPhotoToAllSlides}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#57506E] hover:border-[#C4B5FD] hover:text-[#6D28D9]"
                  >
                    <CopyCheck size={11} />
                    <span>同步到全部</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onExtractPaletteFromPhoto}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#DDD6FE] bg-[#F5F0FF] px-2.5 py-1 text-[11px] font-medium text-[#6D28D9] hover:bg-[#EDE9FE]"
                >
                  <Palette size={11} />
                  <span>提取渐变配色</span>
                </button>
                {onExtractSilkFromPhoto && (
                  <button
                    type="button"
                    onClick={onExtractSilkFromPhoto}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#CFFAFE] bg-[#ECFEFF] px-2.5 py-1 text-[11px] font-medium text-[#0E7490] hover:bg-[#CFFAFE]"
                  >
                    <Layers size={11} />
                    <span>互补丝绸底板</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-label="移除配图"
                  onClick={() => void onClearPhoto()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3F0] bg-white px-2 py-1 text-[11px] text-[#8C85A3] hover:text-rose-600"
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
                    className={`whitespace-nowrap rounded-lg border py-1 text-[10px] font-medium transition ${
                      active
                        ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                        : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            {(photoMode === 'top' || photoMode === 'polaroid') && (
              <div className="space-y-1">
                <span className="text-[10.5px] font-medium text-[#8C85A3]">
                  配图宽高比（也可在左侧画布拖拽图片底边实时调整）
                </span>
                <div className="grid grid-cols-6 gap-1">
                  {(
                    [
                      { id: 'auto', label: '自动', ratio: undefined },
                      { id: '16:9', label: '16:9', ratio: Number((16 / 9).toFixed(3)) },
                      { id: '3:2', label: '3:2', ratio: 1.5 },
                      { id: '4:3', label: '4:3', ratio: Number((4 / 3).toFixed(3)) },
                      { id: '1:1', label: '1:1', ratio: 1 },
                      { id: '3:4', label: '3:4', ratio: 0.75 },
                    ] as const
                  ).map((opt) => {
                    const cur = typography.photoAspectRatio;
                    const active =
                      opt.ratio === undefined
                        ? cur === undefined
                        : cur !== undefined && Math.abs(cur - opt.ratio) <= 0.025;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (onChangePhotoAspectRatio) {
                            onChangePhotoAspectRatio(opt.ratio);
                          } else {
                            onChangeTypography('photoAspectRatio', opt.ratio);
                          }
                        }}
                        className={`whitespace-nowrap rounded-lg border py-1 text-[10px] font-medium transition ${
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
            )}

            <div className="space-y-1">
              <span className="text-[10.5px] font-medium text-[#8C85A3]">
                复古像素抖动滤镜（Ditherpunk / 孔版印刷）
              </span>
              <div className="grid grid-cols-4 gap-1">
                {PHOTO_FILTERS.map((flt) => {
                  const active = (typography.photoFilter ?? 'none') === flt.id;
                  return (
                    <button
                      key={flt.id}
                      type="button"
                      onClick={() => {
                        if (onChangePhotoFilter) {
                          onChangePhotoFilter(flt.id);
                        } else {
                          onChangeTypography('photoFilter', flt.id);
                        }
                      }}
                      className={`whitespace-nowrap rounded-lg border py-1 text-[10px] font-medium transition ${
                        active
                          ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                          : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
                      }`}
                    >
                      {flt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </DisclosureCard>

      {/* 2. Attribution, Editorial Author Bar & Traditional Seal Stamp */}
      <DisclosureCard title="出处、署名与个人印章" status={brandStatus}>
        <label className="flex cursor-pointer items-center justify-between text-[12px] text-[#181426]">
          <span>显示底部自定义出处</span>
          <ToggleSwitch
            checked={typography.showAttribution}
            onChange={(checked) => onChangeTypography('showAttribution', checked)}
            ariaLabel="显示底部自定义出处"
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
            className={INPUT_CLASS}
          />
        )}

        <label className="flex cursor-pointer items-center justify-between text-[12px] text-[#181426]">
          <span>显示顶部自定义眉标</span>
          <ToggleSwitch
            checked={typography.showKicker}
            onChange={(checked) => onChangeTypography('showKicker', checked)}
            ariaLabel="显示顶部自定义眉标"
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
            className={INPUT_CLASS}
          />
        )}

        <div className="h-px bg-[#ECE9F5]" />

        <label className="flex cursor-pointer items-center justify-between text-[12px] text-[#181426]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <User size={12} className="text-[#7C3AED]" />
            个人专栏署名底栏
          </span>
          <ToggleSwitch
            checked={author.enabled}
            onChange={(checked) => onChangeAuthor({ ...author, enabled: checked })}
            ariaLabel="个人专栏署名底栏"
          />
        </label>

        {author.enabled && (
          <div className="space-y-2 rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] p-2.5">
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
                className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#E6E3F0] bg-white text-[#57506E] transition hover:border-[#7C3AED]"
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
                className="min-w-0 flex-1 rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1 text-[12px] text-[#181426] outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/12"
              />
              {avatarDataUrl && (
                <button
                  type="button"
                  aria-label="移除头像"
                  onClick={() => void onClearAvatar()}
                  className="rounded-md p-1 text-[#8C85A3] hover:text-rose-600"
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
              className={INPUT_CLASS}
            />

            <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-[#57506E]">
              <label className="flex cursor-pointer items-center gap-2">
                <ToggleSwitch
                  checked={author.showDate}
                  onChange={(checked) => onChangeAuthor({ ...author, showDate: checked })}
                  ariaLabel="显示日期"
                />
                <span>日期</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <ToggleSwitch
                  checked={author.showReadingMeta}
                  onChange={(checked) =>
                    onChangeAuthor({ ...author, showReadingMeta: checked })
                  }
                  ariaLabel="显示字数统计"
                />
                <span>字数统计</span>
              </label>
            </div>

            {author.showDate && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#ECE9F5] bg-[#FAF9FE] px-2.5 py-1.5 text-[11px]">
                <span className="text-[#57506E]">卡片日期</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={author.customDate ?? formatTodayIso()}
                    onChange={(e) =>
                      onChangeAuthor({
                        ...author,
                        customDate: e.target.value || undefined,
                      })
                    }
                    className="rounded-md border border-[#E6E3F0] bg-white px-1.5 py-0.5 text-[11px] text-[#181426] outline-none focus:border-[#7C3AED]"
                  />
                  {author.customDate && (
                    <button
                      type="button"
                      onClick={() => onChangeAuthor({ ...author, customDate: undefined })}
                      className="rounded-md border border-[#E6E3F0] bg-white px-1.5 py-0.5 text-[10.5px] font-medium text-[#6D28D9] hover:border-[#C4B5FD]"
                    >
                      今天
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px] text-[#181426]">
            <span className="inline-flex items-center gap-1.5">
              <Stamp size={12} className="text-[#EC5FA8]" />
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
                      ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                      : 'border-[#E6E3F0] bg-white text-[#57506E]'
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
            className={INPUT_CLASS}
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
