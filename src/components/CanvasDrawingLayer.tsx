/**
 * [INPUT]: depends on react, lucide-react icons, CanvasElement from ../core/types
 * [OUTPUT]: exports CanvasDrawingLayer providing 60FPS smooth freehand ink/highlighter drawing on canvas that converts each finished stroke into a movable/resizable/deletable CanvasElement
 * [POS]: freehand ink brush overlay inspired by qiaomu-cover-design drawing.ts, mounted inside PosterPreview.tsx
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Check, Trash2, Undo2 } from 'lucide-react';
import type { CanvasElement } from '../core/types';

interface CanvasDrawingLayerProps {
  active: boolean;
  logicalWidth: number;
  logicalHeight: number;
  accentColor: string;
  inkColor: string;
  drawingCount?: number;
  onFinishStroke: (el: CanvasElement) => void;
  onUndoLastStroke?: () => void;
  onClearDrawings?: () => void;
  onExit: () => void;
}

const BRUSH_PRESETS = [
  { id: 'thin', label: '细笔', width: 5, opacity: 1 },
  { id: 'medium', label: '中笔', width: 10, opacity: 1 },
  { id: 'bold', label: '粗笔', width: 18, opacity: 1 },
  { id: 'marker', label: '荧光笔', width: 28, opacity: 0.45 },
] as const;

const BRUSH_COLORS = ['#7C3AED', '#E11D48', '#F59E0B', '#10B981', '#0EA5E9', '#181426', '#FFFFFF'];

function buildSmoothPath(pts: Array<[number, number]>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) {
    const [x, y] = pts[0]!;
    return `M${x.toFixed(1)} ${y.toFixed(1)} L${(x + 0.5).toFixed(1)} ${(y + 0.5).toFixed(1)}`;
  }
  let d = `M${pts[0]![0].toFixed(1)} ${pts[0]![1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    d += ` Q${x0.toFixed(1)} ${y0.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const last = pts[pts.length - 1]!;
  d += ` L${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
  return d;
}

export function CanvasDrawingLayer({
  active,
  logicalWidth,
  logicalHeight,
  accentColor,
  inkColor,
  drawingCount = 0,
  onFinishStroke,
  onUndoLastStroke,
  onClearDrawings,
  onExit,
}: CanvasDrawingLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointsRef = useRef<Array<[number, number]>>([]);
  const drawingRef = useRef(false);
  const [brushIdx, setBrushIdx] = useState(1);
  const [color, setColor] = useState<string>(accentColor || '#7C3AED');

  useEffect(() => {
    if (!active) return;
    setColor(accentColor || '#7C3AED');
  }, [accentColor, active]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onExit();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && onUndoLastStroke) {
        e.preventDefault();
        e.stopPropagation();
        onUndoLastStroke();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active, onExit, onUndoLastStroke]);

  if (!active) return null;

  const brush = BRUSH_PRESETS[brushIdx] ?? BRUSH_PRESETS[1]!;

  const toLogicalPoint = (e: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const el = canvasRef.current!;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * logicalWidth;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * logicalHeight;
    return [x, y];
  };

  const paintLivePreview = () => {
    const el = canvasRef.current;
    if (!el) return;
    if (el.width !== logicalWidth || el.height !== logicalHeight) {
      el.width = logicalWidth;
      el.height = logicalHeight;
    }
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, el.width, el.height);
    const pts = pointsRef.current;
    if (pts.length === 0) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = brush.opacity;
    ctx.lineWidth = brush.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(new Path2D(buildSmoothPath(pts)));
    ctx.restore();
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    pointsRef.current = [toLogicalPoint(e)];
    paintLivePreview();
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const pt = toLogicalPoint(e);
    const prev = pointsRef.current[pointsRef.current.length - 1];
    if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) >= 2.2) {
      pointsRef.current.push(pt);
      paintLivePreview();
    }
  };

  const finishStroke = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    drawingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const pts = pointsRef.current;
    pointsRef.current = [];
    const el = canvasRef.current;
    el?.getContext('2d')?.clearRect(0, 0, el.width, el.height);

    if (pts.length < 2) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [px, py] of pts) {
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    const pad = brush.width * 0.75;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(logicalWidth, maxX + pad);
    maxY = Math.min(logicalHeight, maxY + pad);
    const minStrokeBox = Math.max(8, brush.width * 1.4);
    const boxW = Math.max(minStrokeBox, maxX - minX);
    const boxH = Math.max(minStrokeBox, maxY - minY);

    const relPts: Array<[number, number]> = pts.map(([px, py]) => [px - minX, py - minY]);
    const pathD = buildSmoothPath(relPts);
    const svgBody = `<path d="${pathD}" fill="none" stroke="{{color}}" stroke-width="${brush.width}" stroke-linecap="round" stroke-linejoin="round"/>`;

    const element: CanvasElement = {
      id: `el-draw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      kind: 'drawing',
      assetId: brush.id,
      label: brush.id === 'marker' ? '荧光笔迹' : '手绘笔迹',
      svgBody,
      viewBox: `0 0 ${boxW.toFixed(1)} ${boxH.toFixed(1)}`,
      x: Number(((minX + boxW / 2) / Math.max(1, logicalWidth)).toFixed(5)),
      y: Number(((minY + boxH / 2) / Math.max(1, logicalHeight)).toFixed(5)),
      size: Number(Math.max(0.004, Math.min(1, boxW / Math.max(1, logicalWidth))).toFixed(5)),
      aspect: Number((boxW / Math.max(1, boxH)).toFixed(5)),
      rotation: 0,
      opacity: brush.opacity,
      colorMode: color === accentColor ? 'theme-accent' : color === inkColor ? 'theme-ink' : 'custom',
      customColor: color,
    };
    onFinishStroke(element);
  };

  const paletteColors = [...new Set([accentColor, inkColor, ...BRUSH_COLORS])].slice(0, 8);

  return (
    <div className="pointer-events-auto absolute inset-0 z-35">
      {/* Floating Brush Toolbar at top of poster */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="absolute left-1/2 top-2.5 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#181426]/92 px-2.5 py-1.5 text-[10.5px] text-white shadow-xl ring-1 ring-white/15 backdrop-blur-md"
      >
        <div className="flex items-center gap-1">
          {BRUSH_PRESETS.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setBrushIdx(idx)}
              className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 font-medium transition-colors ${
                brushIdx === idx
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-white/80 hover:bg-white/15 hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <span className="h-3.5 w-px bg-white/15" />
        <div className="flex items-center gap-1">
          {paletteColors.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={`画笔颜色 ${hex}`}
              onClick={() => setColor(hex)}
              className={`h-3.5 w-3.5 shrink-0 rounded-full transition-colors ${
                color === hex ? 'ring-2 ring-white' : 'ring-1 ring-white/30'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
        <span className="h-3.5 w-px bg-white/15" />
        {onUndoLastStroke && (
          <button
            type="button"
            disabled={drawingCount === 0}
            onClick={onUndoLastStroke}
            className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-2 py-0.5 font-medium text-white/85 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-35"
          >
            <Undo2 size={10.5} />
            <span>撤一笔</span>
          </button>
        )}
        {onClearDrawings && drawingCount > 0 && (
          <button
            type="button"
            onClick={onClearDrawings}
            className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-2 py-0.5 font-medium text-rose-300 transition-colors hover:bg-rose-500/20 hover:text-rose-200"
          >
            <Trash2 size={10.5} />
            <span>清空</span>
          </button>
        )}
        <button
          type="button"
          onClick={onExit}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white px-2.5 py-0.5 font-semibold text-[#181426] hover:bg-[#F5F0FF]"
        >
          <Check size={11} />
          <span>完成选移</span>
        </button>
      </div>
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#181426]/82 px-3 py-1 text-[10.5px] font-medium text-white/90 shadow-md ring-1 ring-white/15 backdrop-blur-md">
        涂鸦模式中 · 点「完成选移」或按 Esc 即可选中/拖动/调图层/删除任意笔迹
      </div>

      {/* Live 60FPS Drawing Surface */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        className="h-full w-full cursor-crosshair touch-none rounded-xl"
      />
    </div>
  );
}
