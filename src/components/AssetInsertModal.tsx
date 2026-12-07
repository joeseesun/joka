/**
 * [INPUT]: depends on react, lucide-react icons, assetPack helpers from ../core/assetPack, vectorShapes from ../core/vectorShapes, CanvasElement/PosterTheme from ../core/types, Unsplash bridge helpers from ../native/bridge
 * [OUTPUT]: exports AssetInsertModal providing unified 4-tab insertion for 1,200+ Fluent Emoji stickers, 1,900+ Lucide line icons, 22 vector shapes + 19 editorial decorations, and Unsplash high-res stock photo search
 * [POS]: floating visual asset studio modal opened from PosterPreview bottom HUD or ContentTab inside components/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  ExternalLink,
  Hexagon,
  Image as ImageIcon,
  ImagePlus,
  KeyRound,
  Loader2,
  Search,
  Smile,
  Type,
  X,
} from 'lucide-react';
import {
  LINE_QUICK_TAGS,
  STICKER_QUICK_TAGS,
  buildAssetThumbUrl,
  loadAssetPack,
  searchAssetPack,
  type AssetItem,
  type LoadedAssetPack,
} from '../core/assetPack';
import {
  TEXT_PRESETS,
  TEXT_PRESET_GROUPS,
  buildArtTextThumbUrl,
  type TextPresetDef,
} from '../core/textPresets';
import type { CanvasElement, PosterTheme } from '../core/types';
import {
  VECTOR_DECORS,
  VECTOR_SHAPES,
  buildDecorPreviewUrl,
  type VectorDecorDef,
  type VectorShapeDef,
} from '../core/vectorShapes';
import {
  downloadUnsplashPhotoNative,
  getUnsplashStatusNative,
  openExternalNative,
  saveUnsplashConfigNative,
  searchUnsplashNative,
  type UnsplashPhoto,
  type UnsplashStatus,
} from '../native/bridge';

export type AssetTabId = 'arttext' | 'sticker' | 'line' | 'shape' | 'unsplash';

interface AssetInsertModalProps {
  open: boolean;
  initialTab?: AssetTabId;
  activeTheme: PosterTheme;
  onClose: () => void;
  onInsertElement: (el: CanvasElement) => void;
  onAddFloatingImageFile?: (file: File) => void;
  onInsertUnsplashImage: (
    dataUrl: string,
    target: 'hero' | 'backdrop' | 'inline' | 'floating',
    alt: string,
  ) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

const UNSPLASH_QUICK_TAGS = [
  { zh: '极简留白', q: 'minimal aesthetic' },
  { zh: '咖啡桌', q: 'coffee desk' },
  { zh: '自然光影', q: 'sunlight shadow' },
  { zh: '建筑几何', q: 'architecture minimal' },
  { zh: '书页阅读', q: 'reading book' },
  { zh: '山海日落', q: 'sunset landscape' },
  { zh: '抽象纹理', q: 'abstract texture' },
  { zh: '科技工作台', q: 'workspace tech' },
];

const PAGE_SIZE = 72;

function createElementId(prefix: string): string {
  return `el-${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function AssetInsertModal({
  open,
  initialTab = 'sticker',
  activeTheme,
  onClose,
  onInsertElement,
  onAddFloatingImageFile,
  onInsertUnsplashImage,
  onNotify,
}: AssetInsertModalProps) {
  const localFloatInputRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<AssetTabId>(initialTab);
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE_SIZE);
  const [pack, setPack] = useState<LoadedAssetPack | null>(null);
  const [loadingPack, setLoadingPack] = useState(false);

  // Unsplash state
  const [unsplashStatus, setUnsplashStatus] = useState<UnsplashStatus | null>(null);
  const [unsplashQuery, setUnsplashQuery] = useState('');
  const [unsplashPhotos, setUnsplashPhotos] = useState<UnsplashPhoto[]>([]);
  const [unsplashLoading, setUnsplashLoading] = useState(false);
  const [unsplashError, setUnsplashError] = useState('');
  const [downloadingPhotoId, setDownloadingPhotoId] = useState<string | null>(null);
  const [configOpen, setConfigOpen] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [proxyInput, setProxyInput] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  // Lazy-load offline 3,100+ icon/sticker pack when modal opens
  useEffect(() => {
    if (!open || pack) return;
    let active = true;
    setLoadingPack(true);
    void loadAssetPack()
      .then((loaded) => {
        if (active) setPack(loaded);
      })
      .finally(() => {
        if (active) setLoadingPack(false);
      });
    return () => {
      active = false;
    };
  }, [open, pack]);

  const runUnsplashSearch = useCallback(async (q: string) => {
    setUnsplashLoading(true);
    setUnsplashError('');
    try {
      const photos = await searchUnsplashNative(q, 1);
      setUnsplashPhotos(photos);
    } catch (err) {
      setUnsplashError(err instanceof Error ? err.message : '搜索 Unsplash 失败');
    } finally {
      setUnsplashLoading(false);
    }
  }, []);

  // Load Unsplash config status when switching to Unsplash tab
  useEffect(() => {
    if (!open || tab !== 'unsplash') return;
    let active = true;
    void getUnsplashStatusNative().then((st) => {
      if (!active) return;
      setUnsplashStatus(st);
      setProxyInput(st.proxy ?? '');
      if (st.configured && unsplashPhotos.length === 0) {
        void runUnsplashSearch(unsplashQuery);
      }
    });
    return () => {
      active = false;
    };
  }, [open, runUnsplashSearch, tab, unsplashPhotos.length, unsplashQuery]);

  const assetHits = useMemo(() => {
    if (!pack || (tab !== 'sticker' && tab !== 'line')) return [];
    return searchAssetPack(pack, tab, query);
  }, [pack, query, tab]);

  if (!open) return null;

  const handleInsertAssetItem = (item: AssetItem, keepOpen: boolean) => {
    const jitter = () => (Math.random() - 0.5) * 0.08;
    const el: CanvasElement = {
      id: createElementId(item.cat),
      kind: item.cat === 'sticker' ? 'sticker' : 'icon',
      assetId: item.id,
      label: item.zh,
      svgBody: item.body,
      viewBox: item.cat === 'sticker' ? '0 0 32 32' : '0 0 24 24',
      x: Number((0.5 + jitter()).toFixed(3)),
      y: Number((0.46 + jitter()).toFixed(3)),
      size: item.cat === 'sticker' ? 0.14 : 0.11,
      aspect: 1,
      rotation: 0,
      opacity: 1,
      colorMode: 'theme-accent',
    };
    onInsertElement(el);
    if (!keepOpen) onClose();
  };

  const handleInsertArtText = (preset: TextPresetDef, keepOpen: boolean) => {
    const el: CanvasElement = {
      id: createElementId('text'),
      kind: 'text',
      assetId: preset.id,
      textPresetId: preset.id,
      textContent: preset.sample,
      label: preset.zh,
      svgBody: '',
      viewBox: '0 0 100 40',
      x: 0.5,
      y: 0.44,
      size: preset.defaultSize,
      aspect: preset.pill ? 2.4 : 2.8,
      rotation: preset.angle ?? 0,
      opacity: 1,
      colorMode: 'theme-accent',
    };
    onInsertElement(el);
    if (!keepOpen) onClose();
  };

  const handleInsertShape = (shape: VectorShapeDef, keepOpen: boolean) => {
    const el: CanvasElement = {
      id: createElementId('shape'),
      kind: 'shape',
      assetId: shape.id,
      label: shape.zh,
      svgBody: shape.body,
      viewBox: shape.viewBox,
      x: 0.5,
      y: 0.48,
      size: 0.16,
      aspect: shape.aspect,
      rotation: 0,
      opacity: 0.85,
      colorMode: 'theme-accent',
    };
    onInsertElement(el);
    if (!keepOpen) onClose();
  };

  const handleInsertDecor = (decor: VectorDecorDef, keepOpen: boolean) => {
    const el: CanvasElement = {
      id: createElementId('decor'),
      kind: 'decor',
      assetId: decor.id,
      label: decor.zh,
      svgBody: decor.body,
      viewBox: decor.viewBox,
      x: 0.5,
      y: 0.45,
      size: decor.defaultSize,
      aspect: decor.aspect,
      rotation: 0,
      opacity: decor.defaultOpacity,
      colorMode: 'theme-accent',
    };
    onInsertElement(el);
    if (!keepOpen) onClose();
  };

  const handleSaveUnsplash = async (clearKey = false) => {
    setSavingConfig(true);
    try {
      const next = await saveUnsplashConfigNative(keyInput, clearKey, proxyInput);
      setUnsplashStatus(next);
      setKeyInput('');
      setConfigOpen(false);
      onNotify(
        clearKey ? '已清除 Unsplash Key' : '已保存 Unsplash 配置到系统钥匙串',
        'success',
      );
      if (next.configured) {
        void runUnsplashSearch(unsplashQuery);
      } else {
        setUnsplashPhotos([]);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '保存 Unsplash 配置失败', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handlePickUnsplash = async (
    photo: UnsplashPhoto,
    target: 'hero' | 'backdrop' | 'inline' | 'floating',
  ) => {
    setDownloadingPhotoId(photo.id);
    try {
      const downloaded = await downloadUnsplashPhotoNative(photo);
      const dataUrl = `data:${downloaded.mimeType || 'image/jpeg'};base64,${downloaded.data}`;
      await onInsertUnsplashImage(dataUrl, target, downloaded.alt || photo.author);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '下载 Unsplash 图片失败', 'error');
    } finally {
      setDownloadingPhotoId(null);
    }
  };

  const previewAccent = activeTheme.accent || '#7C3AED';
  const previewInk = activeTheme.ink || '#181426';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141024]/42 p-4 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-label="添加画布素材与图库"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[min(640px,86vh)] w-[min(760px,94vw)] flex-col overflow-hidden rounded-2xl border border-[#E6E3F0] bg-white shadow-[0_28px_72px_-16px_rgba(24,18,48,0.34)]"
      >
        {/* Header & Tabs */}
        <div className="flex items-center justify-between gap-3 border-b border-[#ECE9F5] bg-[#FAF9FE] px-4 py-3">
          <div className="inline-flex items-center gap-1 rounded-xl border border-[#E6E3F0] bg-[#F3F1FA] p-0.5">
            {(
              [
                { id: 'arttext' as AssetTabId, label: '艺术字', icon: Type },
                { id: 'sticker' as AssetTabId, label: '表情贴纸', icon: Smile },
                { id: 'line' as AssetTabId, label: '线性图标', icon: Compass },
                { id: 'shape' as AssetTabId, label: '图形与装饰', icon: Hexagon },
                { id: 'unsplash' as AssetTabId, label: 'Unsplash 图库', icon: ImageIcon },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setShown(PAGE_SIZE);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                    active
                      ? 'bg-white text-[#6D28D9] shadow-2xs ring-1 ring-[#E6E3F0]'
                      : 'text-[#57506E] hover:text-[#181426]'
                  }`}
                >
                  <Icon size={13} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {onAddFloatingImageFile && (
              <>
                <input
                  ref={localFloatInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = [...(e.target.files ?? [])];
                    e.target.value = '';
                    let added = 0;
                    for (const file of files) {
                      if (file.type.startsWith('image/')) {
                        onAddFloatingImageFile(file);
                        added++;
                      }
                    }
                    if (added > 0) onClose();
                  }}
                />
                <button
                  type="button"
                  onClick={() => localFloatInputRef.current?.click()}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#DDD6FE] bg-[#F5F0FF] px-2.5 py-1 text-[11.5px] font-semibold text-[#6D28D9] transition-colors hover:bg-[#EDE9FE]"
                >
                  <ImagePlus size={12} />
                  <span>本地浮动图</span>
                </button>
              </>
            )}
            <button
              type="button"
              aria-label="关闭素材面板"
              onClick={onClose}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8C85A3] transition-colors hover:bg-[#EFECF8] hover:text-[#181426]"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {tab === 'arttext' && (
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              {TEXT_PRESET_GROUPS.map((grp) => (
                <section key={grp.id} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[12px] font-bold text-[#181426]">{grp.zh}</h4>
                    {grp.id === 'basic' && (
                      <span className="text-[11px] text-[#8C85A3]">
                        插入后双击画布即可改字 · 支持拖动/缩放/旋转/换色
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {TEXT_PRESETS.filter((p) => p.group === grp.id).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={(e) => handleInsertArtText(preset, e.shiftKey)}
                        className="flex flex-col items-center gap-1 overflow-hidden rounded-xl border border-[#ECE9F5] bg-white p-1.5 text-center transition-colors hover:border-[#C4B5FD] hover:bg-[#FAF8FF]"
                      >
                        <img
                          src={buildArtTextThumbUrl(preset)}
                          alt={preset.zh}
                          className="h-12 w-full rounded-lg object-cover"
                        />
                        <span className="whitespace-nowrap text-[10.5px] font-medium text-[#57506E]">
                          {preset.zh}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {(tab === 'sticker' || tab === 'line') && (
            <>
              <div className="space-y-2 border-b border-[#F2EFF8] px-4 py-3">
                <div className="relative">
                  <Search
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8C85A3]"
                  />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setShown(PAGE_SIZE);
                    }}
                    placeholder={
                      tab === 'sticker'
                        ? '中文或英文搜索 1,200+ 表情贴纸（如：火箭、咖啡、猫、奖杯）…'
                        : '中英文搜索 1,900+ 线性图标（如：箭头、电脑、书、clock、heart）…'
                    }
                    className="h-9 w-full rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] pl-9 pr-8 text-[12.5px] text-[#181426] outline-none focus:border-[#7C3AED] focus:bg-white"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="清空搜索"
                      onClick={() => setQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8C85A3] hover:text-[#181426]"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {(tab === 'sticker' ? STICKER_QUICK_TAGS : LINE_QUICK_TAGS).map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        setQuery(tag);
                        setShown(PAGE_SIZE);
                      }}
                      className={`shrink-0 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        query === tag
                          ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                          : 'border-[#ECE9F5] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {loadingPack ? (
                  <div className="flex h-48 items-center justify-center gap-2 text-[12.5px] text-[#57506E]">
                    <Loader2 size={16} className="animate-spin text-[#7C3AED]" />
                    <span>正在解压离线素材库…</span>
                  </div>
                ) : assetHits.length === 0 ? (
                  <div className="flex h-48 flex-col items-center justify-center gap-2 text-center text-[12.5px] text-[#8C85A3]">
                    <p>没有找到与「{query}」匹配的素材</p>
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="rounded-lg bg-[#F5F0FF] px-3 py-1 text-[11.5px] font-medium text-[#6D28D9]"
                    >
                      清除搜索词
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
                      {assetHits.slice(0, shown).map((item) => (
                        <button
                          key={`${item.cat}-${item.id}`}
                          type="button"
                          onClick={(e) => handleInsertAssetItem(item, e.shiftKey)}
                          className="flex flex-col items-center justify-center gap-1 rounded-xl border border-transparent bg-[#F8F7FC] p-2.5 transition-colors hover:border-[#C4B5FD] hover:bg-[#F5F0FF]"
                        >
                          <img
                            src={buildAssetThumbUrl(item, previewAccent)}
                            alt={item.zh}
                            loading="lazy"
                            className="h-8 w-8 object-contain"
                          />
                          <span className="max-w-full truncate text-[10px] text-[#57506E]">
                            {item.zh}
                          </span>
                        </button>
                      ))}
                    </div>
                    {assetHits.length > shown && (
                      <div className="mt-4 flex justify-center">
                        <button
                          type="button"
                          onClick={() => setShown((n) => n + PAGE_SIZE)}
                          className="rounded-xl border border-[#E6E3F0] bg-white px-4 py-1.5 text-[12px] font-medium text-[#57506E] hover:bg-[#F7F6FC]"
                        >
                          加载更多（剩余 {assetHits.length - shown} 个）
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-[#F2EFF8] bg-[#FAF9FE] px-4 py-2 text-[11px] text-[#8C85A3]">
                <span>
                  {tab === 'sticker'
                    ? 'Fluent Emoji · MIT 离线内置，免费商用'
                    : 'Lucide Icons · ISC 离线内置，自动跟随海报配色'}
                </span>
                <span>按住 Shift 点击可连续添加 · 插入后可在画布自由拖动/缩放/旋转</span>
              </div>
            </>
          )}

          {tab === 'shape' && (
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-[12px] font-bold text-[#181426]">矢量图形（22 款）</h4>
                  <span className="text-[11px] text-[#8C85A3]">插入后可自由换色与调透明度</span>
                </div>
                <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
                  {VECTOR_SHAPES.map((shape) => (
                    <button
                      key={shape.id}
                      type="button"
                      onClick={(e) => handleInsertShape(shape, e.shiftKey)}
                      className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[#ECE9F5] bg-[#FAF9FE] p-2.5 transition-colors hover:border-[#C4B5FD] hover:bg-[#F5F0FF]"
                    >
                      <img
                        src={buildDecorPreviewUrl(shape, previewAccent, previewInk)}
                        alt={shape.zh}
                        className="h-7 w-7 object-contain"
                      />
                      <span className="whitespace-nowrap text-[10.5px] font-medium text-[#57506E]">
                        {shape.zh}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-[12px] font-bold text-[#181426]">
                    出版级矢量装饰（19 款 · 自动跟随当前主题配色）
                  </h4>
                  <span className="text-[11px] text-[#8C85A3]">和纸胶带 / 手绘箭头 / 半调网点 / 光晕</span>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {VECTOR_DECORS.map((decor) => (
                    <button
                      key={decor.id}
                      type="button"
                      onClick={(e) => handleInsertDecor(decor, e.shiftKey)}
                      className="flex flex-col items-center gap-1.5 rounded-xl border border-[#ECE9F5] bg-[#FAF9FE] p-3 text-center transition-colors hover:border-[#C4B5FD] hover:bg-[#F5F0FF]"
                    >
                      <div className="flex h-12 w-full items-center justify-center">
                        <img
                          src={buildDecorPreviewUrl(decor, previewAccent, previewInk)}
                          alt={decor.zh}
                          className="max-h-11 max-w-[96px] object-contain"
                        />
                      </div>
                      <span className="text-[11.5px] font-semibold text-[#181426]">
                        {decor.zh}
                      </span>
                      <span className="text-[10px] text-[#8C85A3]">{decor.hint}</span>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {tab === 'unsplash' && (
            <>
              <div className="space-y-2.5 border-b border-[#F2EFF8] px-4 py-3">
                <div className="flex items-center gap-2">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void runUnsplashSearch(unsplashQuery);
                    }}
                    className="relative flex-1"
                  >
                    <Search
                      size={14}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8C85A3]"
                    />
                    <input
                      type="text"
                      value={unsplashQuery}
                      onChange={(e) => setUnsplashQuery(e.target.value)}
                      placeholder="搜索高清无版权摄影图（英文词最准，如 minimal desk, sunset, coffee）…"
                      className="h-9 w-full rounded-xl border border-[#E6E3F0] bg-[#F7F6FC] pl-9 pr-20 text-[12.5px] text-[#181426] outline-none focus:border-[#7C3AED] focus:bg-white"
                    />
                    <button
                      type="submit"
                      disabled={unsplashLoading || !unsplashStatus?.configured}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-[#7C3AED] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-45"
                    >
                      搜索
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={() => setConfigOpen((v) => !v)}
                    className={`inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border px-3 text-[11.5px] font-semibold transition-colors ${
                      configOpen || !unsplashStatus?.configured
                        ? 'border-[#C4B5FD] bg-[#F5F0FF] text-[#6D28D9]'
                        : 'border-[#E6E3F0] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
                    }`}
                  >
                    <KeyRound size={12} />
                    <span>{unsplashStatus?.configured ? 'Key 配置' : '配置 Key'}</span>
                  </button>
                </div>

                {(configOpen || (unsplashStatus && !unsplashStatus.configured)) && (
                  <div className="space-y-2 rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12px] font-semibold text-[#181426]">
                        Unsplash 免费 Access Key（加密存于系统钥匙串）
                      </p>
                      <button
                        type="button"
                        onClick={() => openExternalNative('https://unsplash.com/developers')}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium text-[#6D28D9] hover:underline"
                      >
                        <span>免费申请 Key</span>
                        <ExternalLink size={11} />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="password"
                        value={keyInput}
                        onChange={(e) => setKeyInput(e.target.value)}
                        placeholder={
                          unsplashStatus?.hasKey
                            ? '已保存 Key（留空保持不变，输入新 Key 覆盖）'
                            : '粘贴 Unsplash Access Key'
                        }
                        className="h-8 rounded-lg border border-[#E6E3F0] bg-white px-2.5 text-[12px] text-[#181426] outline-none focus:border-[#7C3AED]"
                      />
                      <input
                        type="text"
                        value={proxyInput}
                        onChange={(e) => setProxyInput(e.target.value)}
                        placeholder="或填写自建代理地址（可选，免填 Key）"
                        className="h-8 rounded-lg border border-[#E6E3F0] bg-white px-2.5 text-[12px] text-[#181426] outline-none focus:border-[#7C3AED]"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      {unsplashStatus?.hasKey && (
                        <button
                          type="button"
                          disabled={savingConfig}
                          onClick={() => void handleSaveUnsplash(true)}
                          className="rounded-lg border border-[#E6E3F0] bg-white px-2.5 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                        >
                          清除 Key
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={savingConfig}
                        onClick={() => void handleSaveUnsplash(false)}
                        className="rounded-lg bg-[#7C3AED] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-50"
                      >
                        {savingConfig ? '保存中…' : '保存并立即搜索'}
                      </button>
                    </div>
                  </div>
                )}

                {unsplashStatus?.configured && (
                  <div className="flex flex-wrap items-center gap-1">
                    {UNSPLASH_QUICK_TAGS.map((t) => (
                      <button
                        key={t.q}
                        type="button"
                        onClick={() => {
                          setUnsplashQuery(t.q);
                          void runUnsplashSearch(t.q);
                        }}
                        className={`shrink-0 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          unsplashQuery === t.q
                            ? 'border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]'
                            : 'border-[#ECE9F5] bg-white text-[#57506E] hover:bg-[#F7F6FC]'
                        }`}
                      >
                        {t.zh}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {unsplashLoading ? (
                  <div className="flex h-48 items-center justify-center gap-2 text-[12.5px] text-[#57506E]">
                    <Loader2 size={16} className="animate-spin text-[#7C3AED]" />
                    <span>正在检索 Unsplash 高清图库…</span>
                  </div>
                ) : unsplashError ? (
                  <div className="flex h-48 flex-col items-center justify-center gap-2 text-center text-[12.5px] text-rose-600">
                    <p>{unsplashError}</p>
                    <button
                      type="button"
                      onClick={() => setConfigOpen(true)}
                      className="rounded-lg bg-[#F5F0FF] px-3 py-1 text-[11.5px] font-medium text-[#6D28D9]"
                    >
                      检查 Unsplash 配置
                    </button>
                  </div>
                ) : !unsplashStatus?.configured ? (
                  <div className="flex h-40 flex-col items-center justify-center gap-1.5 text-center text-[12px] text-[#8C85A3]">
                    <p className="font-medium text-[#57506E]">
                      配置免费的 Unsplash Access Key 后即可一键搜索百万张高质量配图
                    </p>
                    <p>免费开发者账号每小时支持 50 次检索，Key 仅安全加密存储在本机钥匙串中。</p>
                  </div>
                ) : unsplashPhotos.length === 0 ? (
                  <div className="flex h-48 items-center justify-center text-[12.5px] text-[#8C85A3]">
                    未找到相关摄影图，试试英文关键词如 minimal、nature、coffee
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {unsplashPhotos.map((photo) => {
                      const busy = downloadingPhotoId === photo.id;
                      return (
                        <div
                          key={photo.id}
                          style={{ backgroundColor: photo.color }}
                          className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-[#ECE9F5]"
                        >
                          <img
                            src={photo.thumb}
                            alt={photo.alt || photo.author}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                          <div
                            className={`absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/75 via-black/25 to-transparent p-2 transition-opacity duration-150 ${
                              busy ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            <div className="flex justify-end">
                              <span className="truncate rounded-full bg-black/55 px-2 py-0.5 text-[9.5px] text-white/90">
                                {photo.author}
                              </span>
                            </div>
                            {busy ? (
                              <div className="flex items-center justify-center gap-1.5 rounded-lg bg-black/70 py-1.5 text-[11px] font-medium text-white">
                                <Loader2 size={12} className="animate-spin" />
                                <span>正在载入高清图…</span>
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handlePickUnsplash(photo, 'hero')}
                                  className="shrink-0 whitespace-nowrap rounded-lg bg-[#7C3AED] py-1 text-[10.5px] font-semibold text-white hover:bg-[#6D28D9]"
                                >
                                  设为顶图
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handlePickUnsplash(photo, 'floating')}
                                  className="shrink-0 whitespace-nowrap rounded-lg bg-[#181426]/90 py-1 text-[10.5px] font-semibold text-[#DDD6FE] ring-1 ring-white/15 hover:bg-[#181426]"
                                >
                                  自由浮动图
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handlePickUnsplash(photo, 'backdrop')}
                                  className="shrink-0 whitespace-nowrap rounded-lg bg-white/90 py-1 text-[10.5px] font-semibold text-[#181426] hover:bg-white"
                                >
                                  全幅底图
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handlePickUnsplash(photo, 'inline')}
                                  className="shrink-0 whitespace-nowrap rounded-lg bg-white/90 py-1 text-[10.5px] font-semibold text-[#181426] hover:bg-white"
                                >
                                  插进正文
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
