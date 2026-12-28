/**
 * Contextual Family Trees (CFT) — SVG Painter & Bézier Geometry
 * Ported from jlmborges/ContextualFamilyTrees (cft_cairo_renderer.py)
 * Copyright (C) 2019-2026 José Luís Cabral de Moura Borges
 * Licensed under GNU General Public License v3.0 or later (upgraded from GPL-2.0-or-later).
 */

import type { CftVisualOptions } from './types';

export const MALE_COLOR = '#c9e6ed';
export const FEMALE_COLOR = '#ffa5a5';
export const UNKNOWN_COLOR = '#ebebeb';
export const BACKGROUND_COLOR = '#ffffff';
export const INK_COLOR = '#303030';
export const STROKE_COLOR = '#555555';

export const UNION_LINE_WEIGHT = 0.9;
export const UNION_MIN_WIDTH = 0.82;
export const ASPECT = 1.618;

export const FONT_FAMILY =
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export type Point2D = [number, number];

export interface InteractiveMeta {
  personId?: string | null;
  tooltip?: string;
  kind?: 'person' | 'child' | 'label';
  selected?: boolean;
}

export function escXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmt(v: number): string {
  return Number.isFinite(v) ? Number(v.toFixed(2)).toString() : '0';
}

function smooth(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

/**
 * Return cubic controls, preserving ordinary short connectors.
 * Exact port of `bezier_controls` from cft_cairo_renderer.py.
 */
export function bezierControls(
  points: Point2D[],
  curvature: number,
  arrivalSide?: 'h' | 'm' | null,
): [Point2D, Point2D] {
  const a = points[0];
  const b = points[points.length - 1];
  const controls: Point2D[] = [];
  for (let idx = 1; idx < points.length - 1; idx++) {
    const point = points[idx];
    const t = idx / (points.length - 1);
    const cx = a[0] + t * (b[0] - a[0]);
    const cy = a[1] + t * (b[1] - a[1]);
    controls.push([cx + curvature * (point[0] - cx), cy + curvature * (point[1] - cy)]);
  }
  let c1: Point2D;
  let c2: Point2D;
  if (controls.length === 1) {
    const c = controls[0];
    c1 = [a[0] + (2 * (c[0] - a[0])) / 3, a[1] + (2 * (c[1] - a[1])) / 3];
    c2 = [b[0] + (2 * (c[0] - b[0])) / 3, b[1] + (2 * (c[1] - b[1])) / 3];
  } else if (controls.length >= 2) {
    c1 = controls[0];
    c2 = controls[1];
  } else {
    c1 = [a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3];
    c2 = [a[0] + (2 * (b[0] - a[0])) / 3, a[1] + (2 * (b[1] - a[1])) / 3];
  }

  const span = Math.abs(b[0] - a[0]);
  if ((arrivalSide !== 'h' && arrivalSide !== 'm') || span < 0.04 || curvature <= 0) {
    return [c1, c2];
  }

  const height = Math.abs(b[1] - a[1]);
  const longWeight = smooth((span - 0.18) / 0.12);
  const shallowWeight = smooth((span - 0.04) / 0.1) * smooth((0.5 - height / span) / 0.35);
  const blend = Math.max(longWeight, shallowWeight);
  if (blend === 0) {
    return [c1, c2];
  }

  const shallowRatio = height / Math.max(span, 0.001);
  const shallowBias = 1 - smooth((shallowRatio - 0.38) / 0.42);
  const extra = Math.max(0, curvature - 1);
  const bendBase = Math.max(0.04, span * 0.16, height * 0.38);
  const bendScale = 1 + 0.32 * extra + 0.1 * extra * extra;
  const bendLimit = Math.max(
    0.14,
    Math.min(0.3, 0.11 + 0.3 * span + 0.12 * shallowBias + 0.05 * height),
  );
  const bend = Math.min(bendLimit, bendBase * bendScale);

  const departureLimit = Math.max(0.17, Math.min(0.3, 0.12 + 0.22 * span + 0.1 * shallowBias));
  const departure = Math.max(
    0,
    Math.min(departureLimit, bend * (0.9 + 0.25 * shallowBias) + Math.max(0, a[1] - b[1]) * 0.25),
  );
  const local1: Point2D = [a[0], a[1] - departure];

  const offset = Math.min(0.1, Math.max(0.025, span * (0.15 + 0.05 * shallowBias)));
  const arrivalLimit = Math.max(0.075, Math.min(0.16, 0.05 + 0.22 * span + 0.05 * shallowBias));
  const arrivalDrop = Math.min(arrivalLimit, bend * (0.58 + 0.18 * shallowBias));
  const steep = smooth((a[1] - b[1]) / span / 0.5);
  const local2: Point2D = [
    b[0] + (arrivalSide === 'h' ? -offset : offset),
    b[1] + arrivalDrop * (2 * steep - 1),
  ];

  return [
    [c1[0] + blend * (local1[0] - c1[0]), c1[1] + blend * (local1[1] - c1[1])],
    [c2[0] + blend * (local2[0] - c2[0]), c2[1] + blend * (local2[1] - c2[1])],
  ];
}

export function connectorCurvature(points: Point2D[], options: CftVisualOptions): number {
  const isLong = Math.abs(points[points.length - 1][0] - points[0][0]) >= 0.18;
  return 1.4 * (isLong ? options.longArrowCurvature : options.arrowCurvature);
}

function originalArrivalControls(
  points: Point2D[],
  curvature: number,
  arrivalSide?: 'h' | 'm' | null,
  targetSize?: [number, number] | null,
  returnClearance = 1.0,
): [Point2D, Point2D] {
  let [c1, c2] = bezierControls(points, curvature, arrivalSide);
  if ((arrivalSide !== 'h' && arrivalSide !== 'm') || !targetSize) {
    return [c1, c2];
  }
  const a = points[0];
  const b = points[points.length - 1];
  const outward = arrivalSide === 'h' ? -1 : 1;
  const span = Math.abs(a[0] - b[0]);
  const reverse = outward * (a[0] - b[0]) < 0;
  const outside = outward * (c2[0] - b[0]);
  if (!reverse && outside > 0) {
    return [c1, c2];
  }
  const [width, height] = targetSize;
  const factor = 0.7 + 0.35 * curvature;
  if (reverse) {
    const offset = Math.max(0.018, outside, 0.34 * width * factor, 0.12 * span * factor);
    const drop = Math.max(0.018, Math.abs(c2[1] - b[1]), 0.22 * height * factor, 0.55 * offset);
    c2 = [b[0] + outward * offset, b[1] - drop];
    c1 = [c1[0] + (b[0] - c1[0]) * 0.1, c1[1] + (b[1] - c1[1]) * 0.06];

    const dy = a[1] - b[1];
    let close = 1 - smooth((span / width - 0.25) / 0.4);
    close *= 1 - smooth((span - 0.055) / 0.055);
    close *= 1 - smooth((Math.abs(dy) / height - 0.7) / 0.4);
    const steep = smooth((Math.abs(dy) / Math.max(span, 0.001) - 0.4) / 0.7);
    const weight = close * steep;
    if (weight > 0) {
      const compactOffset = width * (0.12 + 0.045 * curvature) + 0.15 * span;
      const compact1: Point2D = [a[0] + 0.45 * (b[0] - a[0]), a[1] - 0.55 * dy];
      const compact2: Point2D = [b[0] + outward * compactOffset, b[1] + 0.24 * dy];
      c1 = [c1[0] + weight * (compact1[0] - c1[0]), c1[1] + weight * (compact1[1] - c1[1])];
      c2 = [c2[0] + weight * (compact2[0] - c2[0]), c2[1] + weight * (compact2[1] - c2[1])];
    }
    c2 = [b[0] + (c2[0] - b[0]) * returnClearance, c2[1]];
  } else {
    const offset = Math.max(0.012, 0.22 * width * factor);
    c2 = [b[0] + outward * offset, c2[1]];
  }
  return [c1, c2];
}

export function arrivalControls(
  points: Point2D[],
  curvature: number,
  arrivalSide?: 'h' | 'm' | null,
  targetSize?: [number, number] | null,
  returnClearance = 1.0,
): [Point2D, Point2D] {
  if ((arrivalSide === 'h' || arrivalSide === 'm') && targetSize && curvature > 0) {
    const a = points[0];
    const b = points[points.length - 1];
    const dy = a[1] - b[1];
    const span = Math.abs(a[0] - b[0]);
    if (dy > 0.001 && span < 0.12 && span < 0.75 * dy) {
      let weight = 1 - smooth((span / dy - 0.3) / 0.45);
      weight *= 1 - smooth((span - 0.075) / 0.045);
      const outward = arrivalSide === 'h' ? -1 : 1;
      const [width] = targetSize;
      const factor = 0.7 + 0.35 * curvature;
      const signedSpan = outward * (a[0] - b[0]);
      const offset = Math.max(0.36 * width, 0.24 * dy) * factor;
      const firstOffset = Math.max(offset, signedSpan + 0.09 * width * factor);
      let lastOffset = Math.max(0.27 * width * factor, 0.78 * offset);
      if (signedSpan < 0) {
        lastOffset *= returnClearance;
      }
      const open1: Point2D = [b[0] + outward * firstOffset, a[1] - 0.36 * dy];
      const arrivalRise = Math.min(0.14 * dy, 0.45 * lastOffset);
      const open2: Point2D = [b[0] + outward * lastOffset, b[1] + arrivalRise];
      if (weight >= 1) {
        return [open1, open2];
      }
      const [old1, old2] = originalArrivalControls(
        points,
        curvature,
        arrivalSide,
        targetSize,
        returnClearance,
      );
      return [
        [old1[0] + weight * (open1[0] - old1[0]), old1[1] + weight * (open1[1] - old1[1])],
        [old2[0] + weight * (open2[0] - old2[0]), old2[1] + weight * (open2[1] - old2[1])],
      ];
    }
  }
  return originalArrivalControls(points, curvature, arrivalSide, targetSize, returnClearance);
}

/**
 * Exact horizontal bounds of a cubic Bézier, not its control polygon.
 */
export function cubicXBounds(a: Point2D, c1: Point2D, c2: Point2D, b: Point2D): [number, number] {
  const [x0, x1, x2, x3] = [a[0], c1[0], c2[0], b[0]];
  const A = -x0 + 3 * x1 - 3 * x2 + x3;
  const B = 2 * (x0 - 2 * x1 + x2);
  const C = x1 - x0;
  const candidates: number[] = [];
  if (Math.abs(A) < 1e-12) {
    if (Math.abs(B) >= 1e-12) {
      candidates.push(-C / B);
    }
  } else {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const r = Math.sqrt(disc);
      candidates.push((-B - r) / (2 * A), (-B + r) / (2 * A));
    }
  }
  const values = [x0, x3];
  for (const t of candidates) {
    if (t > 0 && t < 1) {
      const u = 1 - t;
      values.push(u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3);
    }
  }
  return [Math.min(...values), Math.max(...values)];
}

// Lazily initialized 2D canvas context for accurate browser font measurement
let measureCtx: CanvasRenderingContext2D | null | undefined = undefined;

function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (measureCtx !== undefined) return measureCtx;
  try {
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      measureCtx = canvas.getContext('2d');
      return measureCtx;
    }
  } catch {
    // Non-browser environment (Node/Vitest)
  }
  measureCtx = null;
  return null;
}

function measureTextPx(text: string, fontSizePx: number): number {
  const ctx = getMeasureCtx();
  if (ctx) {
    ctx.font = `${fontSizePx}px ${FONT_FAMILY}`;
    return ctx.measureText(text).width;
  }
  // Deterministic fallback for headless/Node unit tests
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if ("ilI1|.,:;!' ".includes(ch)) units += 0.34;
    else if ('mwMW@'.includes(ch)) units += 0.85;
    else if (ch >= 'A' && ch <= 'Z') units += 0.68;
    else units += 0.56;
  }
  return units * fontSizePx;
}

export interface SvgPainterConfig {
  staticArt?: boolean;
  width: number;
  height: number;
  options: CftVisualOptions;
  dotScale?: number;
  lineScale?: number;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  selectedStrokeColor?: string;
  idPrefix?: string;
}

/**
 * Vector SVG equivalent of CFT's Cairo `Painter`.
 * Uses normalized lower-left `(0..1, 0..1)` coordinates mapped to top-down SVG coordinates.
 */
export class SvgPainter {
  readonly w: number;
  readonly h: number;
  readonly options: CftVisualOptions;
  scale: number;
  readonly dotScale: number;
  readonly lineScale: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly selectedStrokeColor: string;
  readonly idPrefix: string;
  private clipCounter = 0;
  readonly defs: string[] = [];
  readonly elements: string[] = [];

  constructor(private readonly cfg: SvgPainterConfig) {
    this.w = cfg.width;
    this.h = cfg.height;
    this.options = cfg.options;
    this.scale = cfg.scale ?? cfg.width / 1600;
    this.dotScale = cfg.dotScale ?? 1.0;
    this.lineScale = cfg.lineScale ?? 1.0;
    this.offsetX = cfg.offsetX ?? 0;
    this.offsetY = cfg.offsetY ?? 0;
    this.selectedStrokeColor = cfg.selectedStrokeColor ?? '#2563eb';
    this.idPrefix = cfg.idPrefix ?? 'cft';
  }

  xy(x: number, y: number): Point2D {
    return [this.offsetX + x * this.w, this.offsetY + (1 - y) * this.h];
  }

  private strokeWidth(lw = 1, minWidth = 0): number {
    return Math.max(minWidth, lw * this.scale * this.options.lineFactor * this.lineScale);
  }

  private dashAttr(dashed: boolean): string {
    if (!dashed) return '';
    return ` stroke-dasharray="${fmt(5 * this.scale)} ${fmt(4 * this.scale)}"`;
  }

  private wrapInteractive(inner: string, meta?: InteractiveMeta): string {
    if (!meta || !meta.personId) return inner;
    const isLabel = meta.kind === 'label';
    const cls = isLabel ? 'cft-label-target' : 'cft-target';
    const sel = meta.selected ? ' cft-selected' : '';
    const a11y =
      isLabel || this.cfg.staticArt
        ? ''
        : ` tabindex="0" role="button" aria-pressed="${!!meta.selected}"${meta.tooltip ? ` aria-label="${escXml(meta.tooltip)}"` : ''}`;
    const titleEl = meta.tooltip ? `<title>${escXml(meta.tooltip)}</title>` : '';
    return `<g class="${cls}${sel}" data-person-id="${escXml(meta.personId)}"${a11y}>${titleEl}${inner}</g>`;
  }

  private buildHatchOverlay(
    clipShape: string,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): string {
    if (x2 <= x1 || y2 <= y1) return '';
    const step = Math.max(3.2 * this.scale, Math.min(x2 - x1, y2 - y1) * 0.35);
    const h = y2 - y1;
    const segs: string[] = [];
    for (let x = x1 - h + step * 0.5; x < x2; x += step) {
      segs.push(`M${fmt(x)},${fmt(y2)}L${fmt(x + h)},${fmt(y1)}`);
    }
    if (segs.length === 0) return '';
    const clipId = `${this.idPrefix}-hatch-${++this.clipCounter}`;
    this.defs.push(`<clipPath id="${clipId}">${clipShape}</clipPath>`);
    const hatchSw = Math.min(this.strokeWidth(0.55), step * 0.3);
    return (
      `<g clip-path="url(#${clipId})" pointer-events="none">` +
      `<path d="${segs.join('')}" fill="none" stroke="${escXml(this.options.strokeColor)}"` +
      ` stroke-opacity="0.66" stroke-width="${fmt(hatchSw)}" /></g>`
    );
  }

  rect(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    opts: {
      dashed?: boolean;
      rounded?: boolean;
      hatched?: boolean;
      interactive?: InteractiveMeta;
    } = {},
  ): void {
    if (h <= 0 || w <= 0) return;
    const [X, Y] = this.xy(x, y + h);
    const W = w * this.w;
    const H = h * this.h;
    const r = opts.rounded ? Math.min(W, H) * 0.1 : 0;
    const sw = this.strokeWidth(0.85);
    const rxAttr = r > 0.05 ? ` rx="${fmt(r)}" ry="${fmt(r)}"` : '';
    const geom = `<rect x="${fmt(X)}" y="${fmt(Y)}" width="${fmt(W)}" height="${fmt(H)}"${rxAttr}`;
    const base =
      `${geom} fill="${escXml(fill)}" stroke="${escXml(this.options.strokeColor)}"` +
      ` stroke-width="${fmt(sw)}"${this.dashAttr(Boolean(opts.dashed))} />`;
    const hatch = opts.hatched ? this.buildHatchOverlay(`${geom} />`, X, Y, X + W, Y + H) : '';
    this.elements.push(this.wrapInteractive(base + hatch, opts.interactive));
  }

  line(points: Point2D[], lw = 0.9, dashed = false, minWidth = 0): void {
    if (points.length < 2) return;
    const sw = this.strokeWidth(lw, minWidth);
    const pts = points
      .map(([px, py]) => {
        const [X, Y] = this.xy(px, py);
        return `${fmt(X)},${fmt(Y)}`;
      })
      .join(' ');
    this.elements.push(
      `<polyline points="${pts}" fill="none" stroke="${escXml(this.options.strokeColor)}"` +
        ` stroke-width="${fmt(sw)}" stroke-linecap="round" stroke-linejoin="round"${this.dashAttr(dashed)} pointer-events="none" />`,
    );
  }

  dots(x1: number, x2: number, y: number): void {
    const [start, Y] = this.xy(x1, y);
    const [end] = this.xy(x2, y);
    const span = end - start;
    if (span <= 0) return;
    const radius =
      Math.min(4.2 * this.scale * this.options.missingDotFactor, span / 8) * this.dotScale;
    const gap = Math.max((3.5 * radius) / this.dotScale, 5 * this.scale);
    const count = Math.max(2, Math.round(span / gap));
    const parts: string[] = [];
    for (let i = 0; i <= count; i++) {
      const X = start + (span * i) / count;
      parts.push(
        `<circle cx="${fmt(X)}" cy="${fmt(Y)}" r="${fmt(radius)}" fill="${escXml(this.options.strokeColor)}" pointer-events="none" />`,
      );
    }
    this.elements.push(parts.join(''));
  }

  private roundedPolygon(
    vertices: Point2D[],
    fill: string,
    lw = 0.8,
    trimFactor = 0.08,
    interactive?: InteractiveMeta,
    hatched = false,
  ): void {
    if (vertices.length < 3) return;
    let minEdge = Infinity;
    for (let i = 0; i < vertices.length; i++) {
      const prev = vertices[(i - 1 + vertices.length) % vertices.length];
      const cur = vertices[i];
      const d = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
      if (d < minEdge) minEdge = d;
    }
    const trim = trimFactor * minEdge;

    const towards = (v: Point2D, other: Point2D): Point2D => {
      const len = Math.hypot(other[0] - v[0], other[1] - v[1]);
      const frac = len > 0 ? trim / len : 0;
      return [v[0] + frac * (other[0] - v[0]), v[1] + frac * (other[1] - v[1])];
    };

    const cmds: string[] = [];
    for (let i = 0; i < vertices.length; i++) {
      const v = vertices[i];
      const prev = vertices[(i - 1 + vertices.length) % vertices.length];
      const next = vertices[(i + 1) % vertices.length];
      const a = towards(v, prev);
      const b = towards(v, next);
      cmds.push(`${i === 0 ? 'M' : 'L'}${fmt(a[0])},${fmt(a[1])}`);
      const c1: Point2D = [a[0] + ((v[0] - a[0]) * 2) / 3, a[1] + ((v[1] - a[1]) * 2) / 3];
      const c2: Point2D = [b[0] + ((v[0] - b[0]) * 2) / 3, b[1] + ((v[1] - b[1]) * 2) / 3];
      cmds.push(
        `C${fmt(c1[0])},${fmt(c1[1])} ${fmt(c2[0])},${fmt(c2[1])} ${fmt(b[0])},${fmt(b[1])}`,
      );
    }
    cmds.push('Z');
    const dAttr = cmds.join(' ');
    const strokeAttrs =
      lw > 0
        ? ` stroke="${escXml(this.options.strokeColor)}" stroke-width="${fmt(this.strokeWidth(lw))}"`
        : ' stroke="none"';
    const pathEl = `<path d="${dAttr}" fill="${escXml(fill)}"${strokeAttrs} />`;
    let hatch = '';
    if (hatched && lw > 0) {
      let x1 = Infinity;
      let y1 = Infinity;
      let x2 = -Infinity;
      let y2 = -Infinity;
      for (const [vx, vy] of vertices) {
        if (vx < x1) x1 = vx;
        if (vy < y1) y1 = vy;
        if (vx > x2) x2 = vx;
        if (vy > y2) y2 = vy;
      }
      hatch = this.buildHatchOverlay(`<path d="${dAttr}" />`, x1, y1, x2, y2);
    }
    this.elements.push(this.wrapInteractive(pathEl + hatch, interactive));
  }

  triangle(
    points: Point2D[],
    fill: string,
    interactive?: InteractiveMeta,
    opts: { hatched?: boolean } = {},
  ): void {
    this.roundedPolygon(
      points.map(([px, py]) => this.xy(px, py)),
      fill,
      0.8,
      0.08,
      interactive,
      Boolean(opts.hatched),
    );
  }

  circle(x: number, y: number, r: number, fill: string): void {
    const [cx, cy] = this.xy(x, y);
    const radius = r * this.w;
    const sw = this.strokeWidth(UNION_LINE_WEIGHT, UNION_MIN_WIDTH);
    this.elements.push(
      `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(radius)}" fill="${escXml(fill)}"` +
        ` fill-opacity="${fmt(this.options.ringAlpha)}" stroke="${escXml(this.options.strokeColor)}" stroke-width="${fmt(sw)}" pointer-events="none" />`,
    );
  }

  textWidth(text: string, size: number): number {
    return measureTextPx(text, size * this.scale) / Math.max(this.w, 1e-12);
  }

  textFits(text: string, size: number, maxWidth: number): boolean {
    const px = size * this.scale;
    return measureTextPx(text, px) <= maxWidth * this.w;
  }

  private truncateToFit(text: string, size: number, maxWidth: number): string {
    const limit = maxWidth * this.w;
    const px = size * this.scale;
    if (measureTextPx(text, px) <= limit) return text;
    let s = text;
    while (s.length > 1 && measureTextPx(s + '…', px) > limit) {
      s = s.slice(0, -1);
    }
    return s.trimEnd() + '…';
  }

  text(
    x: number,
    y: number,
    s: string,
    size = 12,
    align: 'center' | 'left' | 'right' = 'center',
    maxWidth?: number,
    interactive?: InteractiveMeta,
  ): void {
    if (!s) return;
    const [X, Y] = this.xy(x, y);
    const fontSize = size * this.scale;
    const label =
      maxWidth !== undefined ? this.truncateToFit(String(s), size, maxWidth) : String(s);
    const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
    const el =
      `<text x="${fmt(X)}" y="${fmt(Y)}" text-anchor="${anchor}" dominant-baseline="central"` +
      ` font-family="${escXml(FONT_FAMILY)}" font-size="${fmt(fontSize)}" fill="${escXml(this.options.inkColor)}">` +
      `${escXml(label)}</text>`;
    this.elements.push(this.wrapInteractive(el, interactive));
  }

  arrow(
    points: Point2D[],
    arrivalSide?: 'h' | 'm' | 'top' | null,
    targetSize?: [number, number] | null,
    opts: { controls?: [Point2D, Point2D]; dashed?: boolean } = {},
  ): void {
    const a = this.xy(points[0][0], points[0][1]);
    const b = this.xy(points[points.length - 1][0], points[points.length - 1][1]);
    const controls =
      opts.controls ??
      arrivalControls(
        points,
        connectorCurvature(points, this.options),
        arrivalSide === 'top' ? null : arrivalSide,
        targetSize,
        this.options.arrowReturnClearance,
      );
    const c1 = this.xy(controls[0][0], controls[0][1]);
    const c2 = this.xy(controls[1][0], controls[1][1]);
    const dx = b[0] - c2[0];
    const dy = b[1] - c2[1];
    const norm = Math.hypot(dx, dy);
    const hasHead = norm >= 1e-8;
    let left: Point2D = b;
    let right: Point2D = b;
    if (hasHead) {
      const ux = dx / norm;
      const uy = dy / norm;
      const headScale = this.scale * this.lineScale * (1.5 * this.options.arrowheadFactor);
      const length = 5 * headScale;
      const half = 1.8 * headScale;
      left = [b[0] - ux * length - uy * half, b[1] - uy * length + ux * half];
      right = [b[0] - ux * length + uy * half, b[1] - uy * length - ux * half];
    }
    const shaftEnd: Point2D =
      arrivalSide === 'top' && hasHead ? [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2] : b;
    const sw = this.strokeWidth(0.8);
    this.elements.push(
      `<path d="M${fmt(a[0])},${fmt(a[1])} C${fmt(c1[0])},${fmt(c1[1])} ${fmt(c2[0])},${fmt(c2[1])} ${fmt(shaftEnd[0])},${fmt(shaftEnd[1])}"` +
        ` fill="none" stroke="${escXml(this.options.strokeColor)}" stroke-width="${fmt(sw)}"` +
        ` stroke-linecap="round" stroke-linejoin="round"${this.dashAttr(Boolean(opts.dashed))} pointer-events="none" />`,
    );
    if (hasHead) {
      this.roundedPolygon([b, left, right], this.options.strokeColor, 0, 0.12);
    }
  }
}
