/**
 * [INPUT]: depends on nothing (pure SVG geometry and palette-adaptive vector decoration builders)
 * [OUTPUT]: exports VECTOR_SHAPES, VECTOR_DECORS, buildShapeElementSpec, buildDecorElementSpec, buildDecorPreviewUrl
 * [POS]: 22 vector shapes and 19 palette-adaptive editorial decorations ported from qiaomu-cover-design inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

export interface VectorShapeDef {
  id: string;
  zh: string;
  viewBox: string;
  aspect: number;
  body: string; // uses {{color}} placeholder
}

export interface VectorDecorDef {
  id: string;
  zh: string;
  hint: string;
  viewBox: string;
  aspect: number;
  defaultSize: number;
  defaultOpacity: number;
  body: string; // uses {{color}} and {{alt}} placeholders
}

const f = (n: number) => (Math.round(n * 100) / 100).toString();

function sunburstBody(): string {
  const cx = 100;
  const cy = 100;
  const n = 28;
  let out = '';
  for (let i = 0; i < n; i += 2) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    out += `<path d="M${cx} ${cy}L${f(cx + Math.cos(a0) * 150)} ${f(cy + Math.sin(a0) * 150)}L${f(cx + Math.cos(a1) * 150)} ${f(cy + Math.sin(a1) * 150)}Z" fill="{{color}}"/>`;
  }
  return out;
}

function halftoneBody(): string {
  let out = '';
  for (let y = 0; y < 9; y++) {
    for (let x = 0; x < 9; x++) {
      const r = 1.2 + 6.4 * Math.max(0, 1 - Math.hypot(x - 8, y) / 11.5);
      if (r > 1.3) {
        out += `<circle cx="${10 + x * 17.5}" cy="${10 + y * 17.5}" r="${f(r)}" fill="{{color}}"/>`;
      }
    }
  }
  return out;
}

function gridBody(): string {
  let out = '';
  for (let i = 0; i <= 8; i++) {
    const p = 4 + i * 24;
    out += `<path d="M${p} 4V196M4 ${p}H196" stroke="{{color}}" stroke-width="1.8" fill="none"/>`;
  }
  return out;
}

function burstBody(): string {
  const n = 14;
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? 62 : 96;
    const a = (i / (n * 2)) * Math.PI * 2;
    d += `${i ? 'L' : 'M'}${f(100 + Math.cos(a) * r)} ${f(100 + Math.sin(a) * r)}`;
  }
  return `<path d="${d}Z" fill="{{color}}"/><path d="${d}Z" fill="none" stroke="{{alt}}" stroke-width="3" transform="translate(100 100) scale(.86) translate(-100 -100)" stroke-dasharray="4 6"/>`;
}

function stripesBody(): string {
  let out = '';
  for (let i = -2; i < 10; i++) {
    out += `<path d="M${i * 24} 200L${i * 24 + 200} 0" stroke="{{color}}" stroke-width="9" fill="none"/>`;
  }
  return `<clipPath id="joka-stripes"><rect width="200" height="200" rx="14"/></clipPath><g clip-path="url(#joka-stripes)">${out}</g>`;
}

function plusBody(): string {
  let out = '';
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 3; x++) {
      const cx = 22 + x * 48;
      const cy = 22 + y * 48;
      out += `<path d="M${cx - 9} ${cy}H${cx + 9}M${cx} ${cy - 9}V${cy + 9}" stroke="{{color}}" stroke-width="5" stroke-linecap="round"/>`;
    }
  }
  return out;
}

export const VECTOR_SHAPES: VectorShapeDef[] = [
  { id: 'rect', zh: '矩形', viewBox: '0 0 24 24', aspect: 1.4, body: '<rect x="2" y="4" width="20" height="16" fill="{{color}}"/>' },
  { id: 'rounded', zh: '圆角框', viewBox: '0 0 24 24', aspect: 1.4, body: '<rect x="2" y="4" width="20" height="16" rx="4" fill="{{color}}"/>' },
  { id: 'circle', zh: '圆形', viewBox: '0 0 24 24', aspect: 1, body: '<circle cx="12" cy="12" r="10" fill="{{color}}"/>' },
  { id: 'triangle', zh: '三角形', viewBox: '0 0 24 24', aspect: 1, body: '<path d="M12 2 22.5 21h-21Z" fill="{{color}}"/>' },
  { id: 'line', zh: '粗线条', viewBox: '0 0 24 24', aspect: 4, body: '<rect x="1" y="10" width="22" height="4" rx="2" fill="{{color}}"/>' },
  { id: 'star', zh: '五角星', viewBox: '0 0 24 24', aspect: 1, body: '<path d="M12 2l3.1 6.3 7 1-5.1 4.9 1.2 7L12 17.9 5.8 21.2 7 14.2 1.9 9.3l7-1Z" fill="{{color}}"/>' },
  { id: 'diamond', zh: '菱形', viewBox: '0 0 24 24', aspect: 1, body: '<path d="M12 1 22.5 12 12 23 1.5 12Z" fill="{{color}}"/>' },
  { id: 'pentagon', zh: '五边形', viewBox: '0 0 24 24', aspect: 1, body: '<path d="M12 1.5 22.5 9 18.5 21.5h-13L1.5 9Z" fill="{{color}}"/>' },
  { id: 'hexagon', zh: '六边形', viewBox: '0 0 24 24', aspect: 1, body: '<path d="M12 1.5 21.5 6.8v10.4L12 22.5 2.5 17.2V6.8Z" fill="{{color}}"/>' },
  { id: 'cross', zh: '十字', viewBox: '0 0 24 24', aspect: 1, body: '<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7Z" fill="{{color}}"/>' },
  { id: 'arrow', zh: '箭头', viewBox: '0 0 24 24', aspect: 1, body: '<path d="M2 9h12V3l8 9-8 9v-6H2Z" fill="{{color}}"/>' },
  { id: 'chevron', zh: '折角箭头', viewBox: '0 0 24 24', aspect: 1, body: '<path d="M7 2l10 10L7 22l-3-3 7-7-7-7Z" fill="{{color}}"/>' },
  { id: 'heart', zh: '爱心', viewBox: '0 0 24 24', aspect: 1, body: '<path d="M12 21.5S2.5 15.8 2.5 9.2A5.2 5.2 0 0 1 12 6.5a5.2 5.2 0 0 1 9.5 2.7c0 6.6-9.5 12.3-9.5 12.3Z" fill="{{color}}"/>' },
  { id: 'drop', zh: '水滴', viewBox: '0 0 24 24', aspect: 1, body: '<path d="M12 2s7.5 8 7.5 13.2a7.5 7.5 0 0 1-15 0C4.5 10 12 2 12 2Z" fill="{{color}}"/>' },
  { id: 'bubble', zh: '对话框', viewBox: '0 0 24 24', aspect: 1.15, body: '<path d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" fill="{{color}}"/>' },
  { id: 'cloud', zh: '云朵', viewBox: '0 0 24 24', aspect: 1.25, body: '<path d="M7 19a4.5 4.5 0 0 1-.8-8.9A6.5 6.5 0 0 1 18.7 11 4 4 0 0 1 18 19Z" fill="{{color}}"/>' },
  { id: 'half', zh: '半圆', viewBox: '0 0 24 24', aspect: 1.5, body: '<path d="M1.5 18a10.5 10.5 0 0 1 21 0Z" fill="{{color}}"/>' },
  { id: 'burst', zh: '爆炸星', viewBox: '0 0 24 24', aspect: 1, body: '<path d="M12 1l2.3 5.2L19.8 4l-1.4 5.6L24 12l-5.6 2.4L19.8 20l-5.5-2.2L12 23l-2.3-5.2L4.2 20l1.4-5.6L0 12l5.6-2.4L4.2 4l5.5 2.2Z" fill="{{color}}"/>' },
  { id: 'ticket', zh: '票券', viewBox: '0 0 24 24', aspect: 1.4, body: '<path d="M2 5h20v4a3 3 0 0 0 0 6v4H2v-4a3 3 0 0 0 0-6Z" fill="{{color}}"/>' },
  { id: 'ribbon', zh: '标签条', viewBox: '0 0 24 24', aspect: 1.5, body: '<path d="M3 4h18l-3 5 3 5H3Z" fill="{{color}}"/>' },
  { id: 'moon', zh: '月牙', viewBox: '0 0 24 24', aspect: 1, body: '<path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z" fill="{{color}}"/>' },
  { id: 'bolt', zh: '闪电', viewBox: '0 0 24 24', aspect: 0.9, body: '<path d="M13 1 4 14h6l-1 9 10-14h-6Z" fill="{{color}}"/>' },
];

export const VECTOR_DECORS: VectorDecorDef[] = [
  { id: 'arrow', zh: '手绘箭头', hint: '指向重点内容', viewBox: '0 0 180 140', aspect: 1.3, defaultSize: 0.16, defaultOpacity: 0.92, body: '<path d="M14 118C40 40 100 22 150 40" fill="none" stroke="{{color}}" stroke-width="9" stroke-linecap="round"/><path d="M118 14l38 28-34 32" fill="none" stroke="{{color}}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>' },
  { id: 'underline', zh: '笔刷下划线', hint: '压在关键词下', viewBox: '0 0 260 40', aspect: 6.5, defaultSize: 0.3, defaultOpacity: 0.78, body: '<path d="M4 26C50 12 150 6 256 12c2 3 1 6-2 8-60 2-140 8-214 18-14 2-38 0-36-12z" fill="{{color}}"/>' },
  { id: 'squiggle', zh: '手绘波浪线', hint: '强调小标题', viewBox: '0 0 240 48', aspect: 5, defaultSize: 0.26, defaultOpacity: 0.88, body: '<path d="M8 26c14-20 28-20 42 0s28 20 42 0 28-20 42 0 28 20 42 0 28-20 36-6" fill="none" stroke="{{color}}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>' },
  { id: 'tape', zh: '和纸胶带', hint: '斜贴图片边角', viewBox: '0 0 200 56', aspect: 3.6, defaultSize: 0.24, defaultOpacity: 0.72, body: '<path d="M0 4l6 6-6 6 6 6-6 6 6 6-6 6 6 6-6 6V4zM200 4l-6 6 6 6-6 6 6 6-6 6 6 6-6 6 6 6V4z" fill="{{color}}"/><rect x="4" y="4" width="192" height="48" fill="{{color}}"/>' },
  { id: 'burst', zh: '爆炸标签底', hint: '放角落做亮点', viewBox: '0 0 200 200', aspect: 1, defaultSize: 0.18, defaultOpacity: 0.9, body: burstBody() },
  { id: 'corners', zh: '取景框角标', hint: '摄影/封面感', viewBox: '0 0 200 200', aspect: 1, defaultSize: 0.24, defaultOpacity: 0.85, body: '<path d="M6 54V6H54M146 6H194V54M194 146V194H146M54 194H6V146" fill="none" stroke="{{color}}" stroke-width="9" stroke-linecap="square"/>' },
  { id: 'ring', zh: '同心圆环', hint: '靶心聚焦装饰', viewBox: '0 0 200 200', aspect: 1, defaultSize: 0.22, defaultOpacity: 0.75, body: '<circle cx="100" cy="100" r="86" fill="none" stroke="{{color}}" stroke-width="14"/><circle cx="100" cy="100" r="54" fill="none" stroke="{{alt}}" stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round"/><circle cx="100" cy="100" r="20" fill="{{color}}"/>' },
  { id: 'halftone', zh: '半调圆点', hint: '杂志边角网点', viewBox: '0 0 160 160', aspect: 1, defaultSize: 0.22, defaultOpacity: 0.5, body: halftoneBody() },
  { id: 'plus', zh: '加号阵列', hint: '科技极简点缀', viewBox: '0 0 140 140', aspect: 1, defaultSize: 0.16, defaultOpacity: 0.7, body: plusBody() },
  { id: 'dots', zh: '渐隐三点', hint: '系列/翻页标记', viewBox: '0 0 120 28', aspect: 4.3, defaultSize: 0.16, defaultOpacity: 0.85, body: '<circle cx="14" cy="14" r="10" fill="{{color}}"/><circle cx="60" cy="14" r="10" fill="{{color}}" opacity=".6"/><circle cx="106" cy="14" r="10" fill="{{color}}" opacity=".3"/>' },
  { id: 'bracket', zh: '编辑大括号', hint: '括住金句/数字', viewBox: '0 0 80 200', aspect: 0.4, defaultSize: 0.08, defaultOpacity: 0.85, body: '<path d="M70 6H22Q10 6 10 18V182Q10 194 22 194H70" fill="none" stroke="{{color}}" stroke-width="10" stroke-linecap="round"/>' },
  { id: 'stripes', zh: '斜纹色块', hint: '复古潮刊点缀', viewBox: '0 0 200 200', aspect: 1, defaultSize: 0.2, defaultOpacity: 0.55, body: stripesBody() },
  { id: 'blob', zh: '有机色块', hint: '柔和背景点缀', viewBox: '0 0 200 200', aspect: 1, defaultSize: 0.28, defaultOpacity: 0.35, body: '<path d="M155 38c24 22 38 56 24 86s-52 56-88 50-62-38-60-72 22-58 56-70 44-14 68 6z" fill="{{color}}"/>' },
  { id: 'glow', zh: '柔光晕', hint: '深色背景氛围', viewBox: '0 0 200 200', aspect: 1, defaultSize: 0.38, defaultOpacity: 0.55, body: '<defs><radialGradient id="jg"><stop offset="0" stop-color="{{color}}" stop-opacity=".85"/><stop offset=".55" stop-color="{{color}}" stop-opacity=".25"/><stop offset="1" stop-color="{{color}}" stop-opacity="0"/></radialGradient></defs><circle cx="100" cy="100" r="100" fill="url(#jg)"/>' },
  { id: 'sunburst', zh: '放射光芒', hint: '冲击感背景光', viewBox: '0 0 200 200', aspect: 1, defaultSize: 0.32, defaultOpacity: 0.25, body: sunburstBody() },
  { id: 'grid', zh: '细网格块', hint: '工具/科技底纹', viewBox: '0 0 200 200', aspect: 1, defaultSize: 0.28, defaultOpacity: 0.3, body: gridBody() },
  { id: 'halfDisc', zh: '几何半圆', hint: '包豪斯海报感', viewBox: '0 0 200 100', aspect: 2, defaultSize: 0.28, defaultOpacity: 0.65, body: '<path d="M0 100a100 100 0 0 1 200 0z" fill="{{color}}"/>' },
  { id: 'beam', zh: '顶部聚光束', hint: '深色舞台光感', viewBox: '0 0 300 300', aspect: 1, defaultSize: 0.42, defaultOpacity: 0.35, body: '<defs><linearGradient id="jb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{{color}}" stop-opacity=".9"/><stop offset="1" stop-color="{{color}}" stop-opacity="0"/></linearGradient></defs><path d="M130 0H170L300 300H0z" fill="url(#jb)"/>' },
  { id: 'wave', zh: '波浪色带', hint: '贴底轻快点缀', viewBox: '0 0 400 90', aspect: 4.4, defaultSize: 0.48, defaultOpacity: 0.55, body: '<path d="M0 50C50 10 100 10 150 50S250 90 300 50 380 20 400 40V90H0z" fill="{{color}}"/>' },
];

export function renderTokenizedSvg(
  viewBox: string,
  body: string,
  color: string,
  altColor: string,
): string {
  const filled = body
    .replace(/\{\{color\}\}/g, color)
    .replace(/\{\{alt\}\}/g, altColor)
    .replace(/currentColor/g, color);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${filled}</svg>`;
}

export function buildDecorPreviewUrl(
  def: Pick<VectorDecorDef, 'viewBox' | 'body'>,
  color: string,
  altColor: string,
): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(renderTokenizedSvg(def.viewBox, def.body, color, altColor))}`;
}
