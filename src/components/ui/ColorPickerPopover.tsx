/**
 * [INPUT]: depends on hexToHsv, hsvToHex, normalizeHex from ../../core/color
 * [OUTPUT]: exports ColorPickerPopover inline custom HSV color picker component
 * [POS]: zero-native-input custom HSV color picker inside components/ui/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { hexToHsv, hsvToHex, normalizeHex } from '../../core/color';

const QUICK_SWATCHES = [
  '#F7F4EC',
  '#F5F4FA',
  '#8B4CF7',
  '#02CBDA',
  '#EC5FA8',
  '#002FA7',
  '#8C2318',
  '#121316',
];

interface ColorPickerPopoverProps {
  color: string;
  label?: string;
  onChange: (hex: string) => void;
  onClose?: () => void;
}

export function ColorPickerPopover({
  color,
  label,
  onChange,
  onClose,
}: ColorPickerPopoverProps) {
  const normalized = normalizeHex(color) ?? '#EFE7D8';
  const [hsv, setHsv] = useState(() => hexToHsv(normalized));
  const [hexInput, setHexInput] = useState(normalized);
  const svPadRef = useRef<HTMLDivElement | null>(null);
  const hueBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const ext = normalizeHex(color);
    if (!ext) return;
    setHexInput(ext);
    const currentHex = hsvToHex(hsv.h, hsv.s, hsv.v);
    if (currentHex !== ext) {
      const next = hexToHsv(ext);
      setHsv((prev) => ({
        h: next.s === 0 || next.v === 0 ? prev.h : next.h,
        s: next.s,
        v: next.v,
      }));
    }
  }, [color, hsv.h, hsv.s, hsv.v]);

  const commitHsv = (nextH: number, nextS: number, nextV: number) => {
    const clampedH = Math.max(0, Math.min(359.9, nextH));
    const clampedS = Math.max(0, Math.min(1, nextS));
    const clampedV = Math.max(0, Math.min(1, nextV));
    setHsv({ h: clampedH, s: clampedS, v: clampedV });
    const hex = hsvToHex(clampedH, clampedS, clampedV);
    setHexInput(hex);
    onChange(hex);
  };

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const rect = svPadRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    commitHsv(hsv.h, s, v);
  };

  const updateHueFromPointer = (clientX: number) => {
    const rect = hueBarRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    commitHsv(ratio * 359.9, hsv.s, hsv.v);
  };

  const hueHex = hsvToHex(hsv.h, 1, 1);
  const activeHex = hsvToHex(hsv.h, hsv.s, hsv.v);

  return (
    <div className="w-full space-y-2.5 rounded-xl border border-[#E6E3F0] bg-white p-3 shadow-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="h-4 w-4 rounded-full border border-black/15"
            style={{ backgroundColor: activeHex }}
          />
          <span className="text-[11px] font-semibold text-[#181426]">
            {label ?? '自定义取色'}
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="收起取色器"
            className="rounded-md p-1 text-[#8C85A3] transition hover:bg-[#F5F4FA] hover:text-[#181426]"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {/* 2D Saturation & Value Pad */}
      <div
        ref={svPadRef}
        role="slider"
        aria-label="饱和度与明度"
        aria-valuetext={activeHex}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          updateSvFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1) return;
          updateSvFromPointer(e.clientX, e.clientY);
        }}
        className="relative h-28 w-full cursor-crosshair touch-none overflow-hidden rounded-lg border border-black/10 select-none"
        style={{
          backgroundColor: hueHex,
          backgroundImage:
            'linear-gradient(to top, #000000, transparent), linear-gradient(to right, #FFFFFF, transparent)',
        }}
      >
        <span
          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
          style={{
            left: `${hsv.s * 100}%`,
            top: `${(1 - hsv.v) * 100}%`,
            backgroundColor: activeHex,
          }}
        />
      </div>

      {/* Hue Slider */}
      <div
        ref={hueBarRef}
        role="slider"
        aria-label="色相"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          updateHueFromPointer(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1) return;
          updateHueFromPointer(e.clientX);
        }}
        className="relative h-3.5 w-full cursor-pointer touch-none rounded-full border border-black/10 select-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
        }}
      >
        <span
          className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
          style={{
            left: `${(hsv.h / 360) * 100}%`,
            backgroundColor: hueHex,
          }}
        />
      </div>

      {/* Hex Input & Quick Editorial Swatches */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={hexInput}
          maxLength={7}
          spellCheck={false}
          aria-label="十六进制色值"
          onChange={(e) => {
            const val = e.target.value;
            setHexInput(val);
            const cleaned = val.trim().replace(/^#/, '');
            if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
              const norm = `#${cleaned.toUpperCase()}`;
              setHsv(hexToHsv(norm));
              onChange(norm);
            }
          }}
          onBlur={() => {
            const norm = normalizeHex(hexInput);
            if (norm) {
              setHexInput(norm);
              setHsv(hexToHsv(norm));
              onChange(norm);
            } else {
              setHexInput(activeHex);
            }
          }}
          className="w-24 rounded-lg border border-[#E6E3F0] bg-[#F7F6FC] px-2 py-1 font-mono text-[11px] font-medium text-[#181426] uppercase outline-none focus:border-[#7C3AED] focus:bg-white focus:ring-2 focus:ring-[#7C3AED]/15"
        />

        <div className="flex flex-1 items-center justify-end gap-1">
          {QUICK_SWATCHES.map((sw) => {
            const isActive = activeHex === sw;
            return (
              <button
                key={sw}
                type="button"
                aria-label={`选择色值 ${sw}`}
                onClick={() => {
                  setHexInput(sw);
                  setHsv(hexToHsv(sw));
                  onChange(sw);
                }}
                style={{ backgroundColor: sw }}
                className={`h-5 w-5 rounded-full border transition ${
                  isActive
                    ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/35'
                    : 'border-black/15 hover:border-[#7C3AED]/60 hover:ring-2 hover:ring-[#7C3AED]/20'
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
