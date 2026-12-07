/**
 * [INPUT]: depends on PosterTheme from ./types, drawRoundedRect from ./rendererDecor, roughLine/roughRoundedRect/roughEllipse from ./roughDraw, FALLBACK_SANS_STACK from ./fonts, hexToRgb from ./color
 * [OUTPUT]: exports DiagramDirection, DiagramNodeShape, DiagramNode, DiagramEdge, ParsedDiagram, parseMermaidDiagram, measureDiagramBlock, drawDiagramBlock
 * [POS]: zero-dependency pure-Canvas Mermaid flowchart/architecture diagram parser, layered DAG layout engine, and theme-adaptive (plus Rough.js sketch mode) vector renderer inside core/ (O01)
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { PosterTheme } from './types';
import { hexToRgb } from './color';
import { FALLBACK_SANS_STACK } from './fonts';
import { drawRoundedRect } from './rendererDecor';
import { roughEllipse, roughLine, roughRoundedRect } from './roughDraw';

function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export type DiagramDirection = 'TD' | 'LR';
export type DiagramNodeShape = 'rect' | 'rounded' | 'stadium' | 'diamond' | 'circle';

export interface DiagramNode {
  id: string;
  label: string;
  shape: DiagramNodeShape;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
  style: 'solid' | 'dashed' | 'bold';
}

export interface ParsedDiagram {
  direction: DiagramDirection;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

function parseNodeToken(raw: string): { id: string; label?: string; shape?: DiagramNodeShape } {
  const t = raw.trim();
  // Stadium: A([Label])
  let m = t.match(/^([A-Za-z0-9_.-]+)\(\[(.+?)\]\)$/);
  if (m) return { id: m[1]!, label: m[2]!.trim(), shape: 'stadium' };
  // Circle: A((Label))
  m = t.match(/^([A-Za-z0-9_.-]+)\(\((.+?)\)\)$/);
  if (m) return { id: m[1]!, label: m[2]!.trim(), shape: 'circle' };
  // Diamond: A{Label}
  m = t.match(/^([A-Za-z0-9_.-]+)\{(.+?)\}$/);
  if (m) return { id: m[1]!, label: m[2]!.trim(), shape: 'diamond' };
  // Rounded: A(Label)
  m = t.match(/^([A-Za-z0-9_.-]+)\((.+?)\)$/);
  if (m) return { id: m[1]!, label: m[2]!.trim(), shape: 'rounded' };
  // Rect: A[Label]
  m = t.match(/^([A-Za-z0-9_.-]+)\[(.+?)\]$/);
  if (m) return { id: m[1]!, label: m[2]!.trim(), shape: 'rect' };
  // Bare identifier
  m = t.match(/^([A-Za-z0-9_.-]+)$/);
  if (m) return { id: m[1]! };
  // Fallback arbitrary label
  const safeId = t.replace(/[^A-Za-z0-9_]/g, '_').slice(0, 24) || 'node';
  return { id: safeId, label: t, shape: 'rounded' };
}

function stripOuterQuotes(s: string): string {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).trim();
  }
  return t;
}

/**
 * Parses a Mermaid flowchart/graph definition (`graph TD`, `flowchart LR`, nodes, edges, labels)
 * into a clean structured DAG. Returns null if no valid nodes/edges are found.
 */
export function parseMermaidDiagram(lines: string[]): ParsedDiagram | null {
  let direction: DiagramDirection = 'TD';
  const nodeMap = new Map<string, DiagramNode>();
  const edges: DiagramEdge[] = [];

  const ensureNode = (rawToken: string): string => {
    const parsed = parseNodeToken(rawToken);
    const existing = nodeMap.get(parsed.id);
    if (existing) {
      if (parsed.label) existing.label = stripOuterQuotes(parsed.label);
      if (parsed.shape) existing.shape = parsed.shape;
      return existing.id;
    }
    const node: DiagramNode = {
      id: parsed.id,
      label: stripOuterQuotes(parsed.label ?? parsed.id),
      shape: parsed.shape ?? 'rounded',
    };
    nodeMap.set(node.id, node);
    return node.id;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('%%') || line.startsWith('style ') || line.startsWith('classDef ')) {
      continue;
    }

    const headerMatch = line.match(/^(?:graph|flowchart)\s+(TD|TB|LR|RL|BT)\b/i);
    if (headerMatch?.[1]) {
      const dir = headerMatch[1].toUpperCase();
      direction = dir === 'LR' || dir === 'RL' ? 'LR' : 'TD';
      continue;
    }

    // Split chained edges: A --> B -->|yes| C  or  A -- label --> B  or  A -.-> B  or  A ==> B
    const edgeRe = /\s*(?:--\s*([^-\n>]+?)\s*-->|(-->|-.->|==>)(?:\|([^|]+)\|)?)\s*/g;
    const matches = [...line.matchAll(edgeRe)];
    if (matches.length > 0) {
      let cursor = 0;
      const segments: string[] = [];
      const edgeSpecs: { label?: string; style: DiagramEdge['style'] }[] = [];

      for (const m of matches) {
        const idx = m.index ?? 0;
        segments.push(line.slice(cursor, idx).trim());
        const arrow = m[2] ?? '-->';
        const label = (m[1] ?? m[3])?.trim();
        const style: DiagramEdge['style'] =
          arrow === '-.->' ? 'dashed' : arrow === '==>' ? 'bold' : 'solid';
        edgeSpecs.push({ label: label ? stripOuterQuotes(label) : undefined, style });
        cursor = idx + m[0].length;
      }
      segments.push(line.slice(cursor).trim());

      for (let i = 0; i < edgeSpecs.length; i++) {
        const fromRaw = segments[i];
        const toRaw = segments[i + 1];
        if (!fromRaw || !toRaw) continue;
        // Support `A & B --> C`
        const fromList = fromRaw.split('&').map((s) => s.trim()).filter(Boolean);
        const toList = toRaw.split('&').map((s) => s.trim()).filter(Boolean);
        for (const f of fromList) {
          const fromId = ensureNode(f);
          for (const t of toList) {
            const toId = ensureNode(t);
            edges.push({
              from: fromId,
              to: toId,
              label: edgeSpecs[i]!.label,
              style: edgeSpecs[i]!.style,
            });
          }
        }
      }
      continue;
    }

    // Standalone node declaration: A[Title]
    if (/^[A-Za-z0-9_.-]+[\[\(\{]/.test(line)) {
      ensureNode(line.replace(/;$/, ''));
    }
  }

  const nodes = [...nodeMap.values()];
  if (nodes.length === 0) return null;
  return { direction, nodes, edges };
}

interface PositionedNode {
  node: DiagramNode;
  x: number;
  y: number;
  w: number;
  h: number;
  layer: number;
}

interface DiagramLayout {
  width: number;
  height: number;
  nodes: PositionedNode[];
  nodeMap: Map<string, PositionedNode>;
  fontSize: number;
}

function assignLayers(diagram: ParsedDiagram): Map<string, number> {
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const n of diagram.nodes) {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of diagram.edges) {
    if (e.from === e.to) continue;
    adj.get(e.from)?.push(e.to);
    inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1);
  }

  const layer = new Map<string, number>();
  const queue: string[] = [];
  for (const n of diagram.nodes) {
    if ((inDegree.get(n.id) ?? 0) === 0) {
      queue.push(n.id);
      layer.set(n.id, 0);
    }
  }
  if (queue.length === 0 && diagram.nodes[0]) {
    queue.push(diagram.nodes[0].id);
    layer.set(diagram.nodes[0].id, 0);
  }

  const visited = new Set<string>();
  while (queue.length > 0) {
    const u = queue.shift()!;
    if (visited.has(u)) continue;
    visited.add(u);
    const curL = layer.get(u) ?? 0;
    for (const v of adj.get(u) ?? []) {
      const prevL = layer.get(v) ?? -1;
      if (curL + 1 > prevL && curL < 10) {
        layer.set(v, curL + 1);
      }
      if (!visited.has(v)) queue.push(v);
    }
  }

  for (const n of diagram.nodes) {
    if (!layer.has(n.id)) layer.set(n.id, 0);
  }
  return layer;
}

function layoutDiagram(
  ctx: CanvasRenderingContext2D,
  diagram: ParsedDiagram,
  maxWidth: number,
  bodyFontSize: number,
): DiagramLayout {
  const fontSize = Math.max(17, Math.min(24, Math.round(bodyFontSize * 0.62)));
  const padX = 20;
  const padY = 18;
  const layerMap = assignLayers(diagram);

  const layers: DiagramNode[][] = [];
  for (const n of diagram.nodes) {
    const l = layerMap.get(n.id) ?? 0;
    while (layers.length <= l) layers.push([]);
    layers[l]!.push(n);
  }

  // Decide effective orientation: if LR is too wide for maxWidth, gracefully switch to TD
  let effectiveDir: DiagramDirection = diagram.direction;
  if (effectiveDir === 'LR' && layers.length >= 4 && maxWidth < 760) {
    effectiveDir = 'TD';
  }

  ctx.save();
  ctx.font = `600 ${fontSize}px ${FALLBACK_SANS_STACK}`;
  const nodeDims = new Map<string, { w: number; h: number }>();
  for (const n of diagram.nodes) {
    const textW = ctx.measureText(n.label).width;
    const isDiamond = n.shape === 'diamond';
    const isCircle = n.shape === 'circle';
    let w = Math.ceil(textW) + (isDiamond ? 48 : 34);
    let h = Math.round(fontSize * 2.15) + (isDiamond ? 14 : 0);
    if (isCircle) {
      const d = Math.max(w, h, Math.round(fontSize * 2.8));
      w = d;
      h = d;
    }
    w = Math.min(Math.round(maxWidth * 0.44), Math.max(84, w));
    nodeDims.set(n.id, { w, h });
  }
  ctx.restore();

  const positioned: PositionedNode[] = [];
  const nodeMap = new Map<string, PositionedNode>();

  if (effectiveDir === 'TD') {
    const rowGap = 44;
    const colGap = 24;
    let curY = padY;
    for (let li = 0; li < layers.length; li++) {
      const rowNodes = layers[li]!;
      const totalW =
        rowNodes.reduce((sum, n) => sum + (nodeDims.get(n.id)?.w ?? 100), 0) +
        Math.max(0, rowNodes.length - 1) * colGap;
      const scaleX = totalW > maxWidth - padX * 2 ? (maxWidth - padX * 2) / totalW : 1;
      const scaledTotalW = totalW * scaleX;
      let curX = (maxWidth - scaledTotalW) / 2;
      let rowH = 0;

      for (const n of rowNodes) {
        const d = nodeDims.get(n.id)!;
        const w = Math.round(d.w * scaleX);
        const h = d.h;
        rowH = Math.max(rowH, h);
        const pn: PositionedNode = { node: n, x: curX, y: curY, w, h, layer: li };
        positioned.push(pn);
        nodeMap.set(n.id, pn);
        curX += w + colGap * scaleX;
      }
      curY += rowH + (li < layers.length - 1 ? rowGap : 0);
    }
    return {
      width: maxWidth,
      height: Math.round(curY + padY),
      nodes: positioned,
      nodeMap,
      fontSize,
    };
  }

  // Horizontal LR layout
  const colGap = 48;
  const rowGap = 22;
  const colWidths = layers.map((col) =>
    col.reduce((m, n) => Math.max(m, nodeDims.get(n.id)?.w ?? 100), 84),
  );
  const rawTotalW =
    colWidths.reduce((a, b) => a + b, 0) + Math.max(0, layers.length - 1) * colGap;
  const scaleX = rawTotalW > maxWidth - padX * 2 ? (maxWidth - padX * 2) / rawTotalW : 1;

  const colHeights = layers.map(
    (col) =>
      col.reduce((sum, n) => sum + (nodeDims.get(n.id)?.h ?? 46), 0) +
      Math.max(0, col.length - 1) * rowGap,
  );
  const maxColH = Math.max(...colHeights, 64);

  let curX = (maxWidth - rawTotalW * scaleX) / 2;
  for (let li = 0; li < layers.length; li++) {
    const col = layers[li]!;
    const cw = Math.round(colWidths[li]! * scaleX);
    let curY = padY + (maxColH - colHeights[li]!) / 2;
    for (const n of col) {
      const d = nodeDims.get(n.id)!;
      const w = Math.min(cw, Math.round(d.w * scaleX));
      const h = d.h;
      const pn: PositionedNode = {
        node: n,
        x: curX + (cw - w) / 2,
        y: curY,
        w,
        h,
        layer: li,
      };
      positioned.push(pn);
      nodeMap.set(n.id, pn);
      curY += h + rowGap;
    }
    curX += cw + colGap * scaleX;
  }

  return {
    width: maxWidth,
    height: Math.round(maxColH + padY * 2),
    nodes: positioned,
    nodeMap,
    fontSize,
  };
}

export function measureDiagramBlock(
  ctx: CanvasRenderingContext2D,
  diagram: ParsedDiagram,
  maxWidth: number,
  bodyFontSize: number,
): number {
  return layoutDiagram(ctx, diagram, maxWidth, bodyFontSize).height;
}

function drawArrowhead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  color: string,
): void {
  const size = 9;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.52);
  ctx.lineTo(-size * 0.72, 0);
  ctx.lineTo(-size, size * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawDiagramBlock(
  ctx: CanvasRenderingContext2D,
  diagram: ParsedDiagram,
  x: number,
  y: number,
  maxWidth: number,
  bodyFontSize: number,
  theme: PosterTheme,
  sketchStyle = false,
): number {
  const layout = layoutDiagram(ctx, diagram, maxWidth, bodyFontSize);
  const dark = Boolean(theme.dark);
  const panelBg = dark ? 'rgba(255,255,255,0.045)' : 'rgba(24,20,38,0.025)';
  const nodeFill = dark ? 'rgba(255,255,255,0.08)' : (theme.surface ?? '#FFFFFF');
  const firstLayerFill = hexToRgba(theme.accent, dark ? 0.24 : 0.12);
  const strokeColor = dark ? 'rgba(255,255,255,0.28)' : 'rgba(24,20,38,0.28)';
  const edgeColor = dark ? 'rgba(255,255,255,0.48)' : 'rgba(24,20,38,0.46)';

  ctx.save();
  ctx.translate(x, y);

  // Outer diagram container frame
  ctx.fillStyle = panelBg;
  drawRoundedRect(ctx, 0, 0, layout.width, layout.height, 14);
  ctx.fill();
  if (sketchStyle) {
    roughRoundedRect(ctx, 0.5, 0.5, layout.width - 1, layout.height - 1, 14, {
      color: theme.rule,
      lineWidth: 1.2,
      seed: 19,
    });
  } else {
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, 0.5, 0.5, layout.width - 1, layout.height - 1, 14);
    ctx.stroke();
  }

  // 1. Draw edges behind nodes
  for (let ei = 0; ei < diagram.edges.length; ei++) {
    const e = diagram.edges[ei]!;
    const a = layout.nodeMap.get(e.from);
    const b = layout.nodeMap.get(e.to);
    if (!a || !b || a === b) continue;

    const aCx = a.x + a.w / 2;
    const aCy = a.y + a.h / 2;
    const bCx = b.x + b.w / 2;
    const bCy = b.y + b.h / 2;
    const mostlyVert = Math.abs(bCy - aCy) >= Math.abs(bCx - aCx);

    let x1 = aCx;
    let y1 = aCy;
    let x2 = bCx;
    let y2 = bCy;

    if (mostlyVert) {
      if (bCy >= aCy) {
        y1 = a.y + a.h;
        y2 = b.y - 2;
      } else {
        y1 = a.y;
        y2 = b.y + b.h + 2;
      }
    } else {
      if (bCx >= aCx) {
        x1 = a.x + a.w;
        x2 = b.x - 2;
      } else {
        x1 = a.x;
        x2 = b.x + b.w + 2;
      }
    }

    const lw = e.style === 'bold' ? 2.6 : 1.7;
    const dash = e.style === 'dashed' ? [6, 5] : undefined;

    if (sketchStyle) {
      roughLine(ctx, x1, y1, x2, y2, {
        color: edgeColor,
        lineWidth: lw,
        dash,
        seed: 500 + ei * 17,
      });
    } else {
      ctx.save();
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = lw;
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      if (mostlyVert) {
        ctx.bezierCurveTo(x1, midY, x2, midY, x2, y2);
      } else {
        ctx.bezierCurveTo(midX, y1, midX, y2, x2, y2);
      }
      ctx.stroke();
      ctx.restore();
    }

    const angle = Math.atan2(y2 - y1, x2 - x1);
    drawArrowhead(ctx, x2, y2, angle, edgeColor);

    if (e.label) {
      const lx = (x1 + x2) / 2;
      const ly = (y1 + y2) / 2;
      ctx.save();
      ctx.font = `500 ${Math.max(13, layout.fontSize - 5)}px ${FALLBACK_SANS_STACK}`;
      const lwText = ctx.measureText(e.label).width;
      const pillW = lwText + 14;
      const pillH = 22;
      ctx.fillStyle = dark ? '#181426' : (theme.surface ?? theme.bg);
      drawRoundedRect(ctx, lx - pillW / 2, ly - pillH / 2, pillW, pillH, 6);
      ctx.fill();
      ctx.fillStyle = theme.soft;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(e.label, lx, ly + 0.5);
      ctx.restore();
    }
  }

  // 2. Draw nodes on top
  ctx.font = `600 ${layout.fontSize}px ${FALLBACK_SANS_STACK}`;
  for (let ni = 0; ni < layout.nodes.length; ni++) {
    const pn = layout.nodes[ni]!;
    const isAccentNode = pn.layer === 0;
    const fill = isAccentNode ? firstLayerFill : nodeFill;
    const border = isAccentNode ? theme.accent : strokeColor;
    const radius =
      pn.node.shape === 'stadium'
        ? pn.h / 2
        : pn.node.shape === 'rect'
          ? 6
          : 12;

    if (pn.node.shape === 'diamond') {
      const cx = pn.x + pn.w / 2;
      const cy = pn.y + pn.h / 2;
      ctx.save();
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(cx, pn.y);
      ctx.lineTo(pn.x + pn.w, cy);
      ctx.lineTo(cx, pn.y + pn.h);
      ctx.lineTo(pn.x, cy);
      ctx.closePath();
      ctx.fill();
      if (sketchStyle) {
        roughLine(ctx, cx, pn.y, pn.x + pn.w, cy, { color: border, lineWidth: 1.6, seed: 800 + ni });
        roughLine(ctx, pn.x + pn.w, cy, cx, pn.y + pn.h, { color: border, lineWidth: 1.6, seed: 820 + ni });
        roughLine(ctx, cx, pn.y + pn.h, pn.x, cy, { color: border, lineWidth: 1.6, seed: 840 + ni });
        roughLine(ctx, pn.x, cy, cx, pn.y, { color: border, lineWidth: 1.6, seed: 860 + ni });
      } else {
        ctx.strokeStyle = border;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    } else if (pn.node.shape === 'circle') {
      const cx = pn.x + pn.w / 2;
      const cy = pn.y + pn.h / 2;
      const r = Math.min(pn.w, pn.h) / 2;
      ctx.save();
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      if (sketchStyle) {
        roughEllipse(ctx, cx, cy, r, r, { color: border, lineWidth: 1.6, seed: 900 + ni });
      } else {
        ctx.strokeStyle = border;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = fill;
      drawRoundedRect(ctx, pn.x, pn.y, pn.w, pn.h, radius);
      ctx.fill();
      if (sketchStyle) {
        roughRoundedRect(ctx, pn.x, pn.y, pn.w, pn.h, radius, {
          color: border,
          lineWidth: isAccentNode ? 1.9 : 1.5,
          seed: 700 + ni * 19,
        });
      } else {
        ctx.strokeStyle = border;
        ctx.lineWidth = isAccentNode ? 1.8 : 1.4;
        drawRoundedRect(ctx, pn.x, pn.y, pn.w, pn.h, radius);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Node label (clipped cleanly to box)
    ctx.save();
    ctx.fillStyle = isAccentNode && !dark ? theme.ink : theme.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let label = pn.node.label;
    const availW = pn.w - 18;
    while (label.length > 2 && ctx.measureText(label).width > availW) {
      label = `${label.slice(0, -2)}…`;
    }
    ctx.fillText(label, pn.x + pn.w / 2, pn.y + pn.h / 2 + 0.5);
    ctx.restore();
  }

  ctx.restore();
  return layout.height;
}
