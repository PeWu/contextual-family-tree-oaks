/**
 * Contextual Family Trees (CFT) — Layout, Tree & Legend Renderer
 * Ported from jlmborges/ContextualFamilyTrees (cft_cairo_renderer.py)
 * Copyright (C) 2019-2026 José Luís Cabral de Moura Borges
 * Licensed under GNU General Public License v3.0 or later (upgraded from GPL-2.0-or-later).
 */

import type { CftStrings } from './i18n';
import {
  ASPECT,
  arrivalControls,
  BACKGROUND_COLOR,
  connectorCurvature,
  cubicXBounds,
  escXml,
  FEMALE_COLOR,
  INK_COLOR,
  MALE_COLOR,
  type Point2D,
  STROKE_COLOR,
  SvgPainter,
  UNION_LINE_WEIGHT,
  UNION_MIN_WIDTH,
  UNKNOWN_COLOR,
} from './svg-painter';
import type { CertaintyCode, CftNameParts, CftPayload, CftVisualOptions, CoupleRow } from './types';

export const DEFAULT_VISUAL_OPTIONS: CftVisualOptions = {
  fontFactor: 1.0,
  titleFontFactor: 1.3,
  nameLength: 7,
  lineFactor: 1.0,
  arrowReturnClearance: 1.0,
  arrowCurvature: 1.0,
  longArrowCurvature: 1.0,
  arrowheadFactor: 1.0,
  ringAlpha: 0.45,
  missingDotFactor: 1.0,
  showTitle: false,
  showFooter: false,
  showDates: true,
  showAges: true,
  multipleMarriages: true,
  maxAge: 95,
  autoCoupleSpan: true,
  coupleTimeSpan: 100,
  maleColor: MALE_COLOR,
  femaleColor: FEMALE_COLOR,
  unknownColor: UNKNOWN_COLOR,
  backgroundColor: BACKGROUND_COLOR,
  inkColor: INK_COLOR,
  strokeColor: STROKE_COLOR,
};

export interface Position {
  row: number;
  generation: number;
  x: number;
  y: number;
}

export class CftLayout {
  readonly positions: Position[];
  readonly boxWidth: number;
  readonly boxHeight: number;
  readonly maxChildren: number;
  readonly maxAge: number;

  constructor(
    positions: Position[],
    boxWidth: number,
    boxHeight: number,
    maxChildren: number,
    maxAge: number,
  ) {
    this.positions = positions;
    this.boxWidth = boxWidth;
    this.boxHeight = boxHeight;
    this.maxChildren = maxChildren;
    this.maxAge = maxAge;
  }

  widthAt(generation: number): number {
    if (generation === 0) return this.boxWidth * 1.5;
    if (generation === 1) return this.boxWidth * 1.25;
    return this.boxWidth;
  }
}

export interface Geometry {
  marriageY: number;
  anchors: Map<number, number>;
  base: number;
}

export interface EdgeSpec {
  points: Point2D[];
  side: 'h' | 'm';
  targetSize: [number, number];
}

export interface RenderCftResult {
  svg: string;
  width: number;
  height: number;
  title: string;
}

const CHILD_BAR_FRACTIONS: Record<string, number> = {
  i: 0.2,
  m: 0.66,
  s: 1.0,
  c: 1.0,
  g: 1.0,
  a: 1.0,
};

const NAME_PARTICLES = new Set([
  'de',
  'da',
  'do',
  'e',
  'd’',
  "d'",
  'di',
  'du',
  'la',
  'le',
  'el',
  'y',
]);

const GIVEN_NAME_PARTICLES = new Set([
  ...NAME_PARTICLES,
  'van',
  'von',
  'den',
  'der',
  'dos',
  'das',
  'del',
  'della',
  'bin',
  'al',
]);

function numVal(v: number | null | undefined): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function bitLength(n: number): number {
  return n > 0 ? Math.floor(Math.log2(n)) + 1 : 0;
}

export function generationLineScale(ancestorGenerations: number): number {
  if (ancestorGenerations === 5) return 0.6;
  if (ancestorGenerations === 6) return 0.35;
  if (ancestorGenerations === 7) return 0.25;
  return 1.0;
}

export function layoutFor(rows: CoupleRow[], n: number, options: CftVisualOptions): CftLayout {
  if (n < 2 || n > 7 || rows.length !== 2 ** (n + 1) - 1) {
    throw new Error('Expected complete binary slots with an auxiliary generation.');
  }
  const h = Math.min(0.25, 0.975 / n);
  const w = Math.min(0.08, 0.975 / 2 ** (n - 1) - 0.002) * (n <= 4 ? 1.4 : 1.0);
  const ys: number[] = [n < 4 ? 0.25 : n === 4 ? 0.2 : n === 5 ? 0.15 : 0.1];
  for (let g = 1; g <= n; g++) {
    let y: number;
    if (g === 1) {
      y = n > 5 ? 0.2 : n === 5 ? 0.25 : ys[ys.length - 1] + h * (n === 4 ? 0.5 : 1.25);
    } else {
      y = ys[ys.length - 1] + h;
    }
    ys.push(y);
  }
  const positions: Position[] = [];
  for (let i = 0; i < rows.length; i++) {
    const g = bitLength(i + 1) - 1;
    const k = i - (2 ** g - 1);
    positions.push({ row: i, generation: g, x: (k + 0.5) / 2 ** g, y: ys[g] });
  }
  let maxChildren = 10;
  const ages: number[] = [];
  for (const r of rows) {
    if (r.filhos && r.filhos > maxChildren) maxChildren = r.filhos;
    if (r.nasc_h !== null && r.last_h !== null) ages.push(r.last_h - r.nasc_h);
    if (r.nasc_m !== null && r.last_m !== null) ages.push(r.last_m - r.nasc_m);
  }
  const peakAge = ages.length > 0 ? Math.max(...ages) : 100;
  let maxAge = Math.max(100, 10 * Math.ceil(peakAge / 10));
  if (!options.autoCoupleSpan) {
    maxAge = options.coupleTimeSpan;
  }
  return new CftLayout(positions, w, h, maxChildren, maxAge);
}

export function coupleKey(row: CoupleRow): string | null {
  return row.id_h && row.id_m ? `${row.id_h}\0${row.id_m}` : null;
}

export function yearText(
  year: number | null,
  certain: CertaintyCode | null,
  living = false,
  currentYear?: number,
): string {
  if (year === null || (living && currentYear !== undefined && Math.trunc(year) === currentYear)) {
    return '';
  }
  if (certain === 'n') return '?';
  const prefix = certain === 'e' ? '~' : certain === 'a' ? '<' : certain === 'd' ? '>' : '';
  return prefix + String(Math.trunc(year));
}

export function nameWords(value: string | null | undefined): string[] {
  const tokens = String(value || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const filtered = tokens.filter(
    (t) => !NAME_PARTICLES.has(t.toLowerCase().replace(/^,+|,+$/g, '')),
  );
  return filtered.length > 0 ? filtered : tokens;
}

export function givenNameWords(value: string | null | undefined): string[] {
  const tokens = String(value || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length <= 1) return tokens;
  const units: string[] = [];
  const pending: string[] = [];
  for (const token of tokens) {
    if (GIVEN_NAME_PARTICLES.has(token.toLowerCase().replace(/^,+|,+$/g, ''))) {
      pending.push(token);
    } else {
      units.push([...pending, token].join(' '));
      pending.length = 0;
    }
  }
  return units.length > 0 ? units : [tokens.join(' ')];
}

export function shortenNameUnit(unit: string, maxLength: number): string {
  return unit
    .split(/\s+/)
    .filter(Boolean)
    .map((word) =>
      word.length > maxLength && !GIVEN_NAME_PARTICLES.has(word.toLowerCase())
        ? word.slice(0, 4) + '.'
        : word,
    )
    .join(' ');
}

export function surnameWords(parts: CftNameParts): string[] {
  if (!parts[2] || parts[2].length === 0) {
    return nameWords(parts[1]);
  }
  const result: string[] = [];
  let previousConnector = '';
  for (const [prefix, surname, connector] of parts[2]) {
    const core = nameWords(surname);
    if (core.length === 0) continue;
    const prefixes = String(prefix || '')
      .trim()
      .split(/\s+/)
      .filter((t) => t && !NAME_PARTICLES.has(t.toLowerCase()));
    if (result.length > 0 && ['-', '‐', '‑', '\u00a0'].includes(previousConnector)) {
      result[result.length - 1] += previousConnector + [...prefixes, core[0]].join(' ');
      result.push(...core.slice(1));
    } else {
      result.push(...prefixes, ...core);
    }
    previousConnector = String(connector || '').replace(/^ +| +$/g, '');
  }
  return result;
}

export function displayName(
  name: string | null | undefined,
  maxLength = 7,
  parts?: CftNameParts | null,
): [string, string] {
  let words: [string, string];
  if (parts) {
    const given = givenNameWords(parts[0]);
    const surname = surnameWords(parts);
    words = [given[0] ?? '', surname[surname.length - 1] ?? ''];
  } else {
    const trimmed = String(name || '').trim();
    if (trimmed.includes(',')) {
      const idx = trimmed.indexOf(',');
      const a = givenNameWords(trimmed.slice(idx + 1));
      const b = nameWords(trimmed.slice(0, idx));
      words = [a[0] ?? '', b[b.length - 1] ?? ''];
    } else {
      const a = trimmed.split(/\s+/).filter(Boolean);
      words = [a[0] ?? '', a.length > 1 ? a[a.length - 1] : ''];
    }
  }
  return [shortenNameUnit(words[0], maxLength), shortenNameUnit(words[1], maxLength)];
}

export function extendedName(
  name: string | null | undefined,
  maxLength = 7,
  parts?: CftNameParts | null,
  fits?: (text: string) => boolean,
): [string, string] {
  let a: string[];
  let b: string[];
  if (parts) {
    a = givenNameWords(parts[0]);
    b = surnameWords(parts);
  } else {
    const raw = String(name || '');
    if (raw.includes(',')) {
      const idx = raw.indexOf(',');
      a = givenNameWords(raw.slice(idx + 1));
      b = nameWords(raw.slice(0, idx));
    } else {
      a = givenNameWords(raw);
      b = [];
    }
  }
  if (a.length === 0 || b.length === 0) {
    const tokens = a.length > 0 ? a : b;
    if (tokens.length === 0) return ['', ''];
    a = tokens.slice(0, 1);
    b = tokens.slice(1);
  }

  const line = (tokens: string[], primaryFirst: boolean): string => {
    if (tokens.length === 0) return '';
    const primary = primaryFirst ? tokens[0] : tokens[tokens.length - 1];
    const optional =
      tokens.length > 1 ? (primaryFirst ? tokens[1] : tokens[tokens.length - 2]) : '';
    const short = (w: string) => shortenNameUnit(w, maxLength);
    const combine = (main: string, extra: string) =>
      (primaryFirst ? [main, extra] : [extra, main]).filter(Boolean).join(' ');
    const candidates = Array.from(
      new Set([
        combine(primary, optional),
        combine(primary, short(optional)),
        primary,
        combine(short(primary), short(optional)),
        short(primary),
      ]),
    );
    if (!fits) return combine(short(primary), short(optional));
    for (const candidate of candidates) {
      if (fits(candidate)) return candidate;
    }
    return short(primary);
  };

  return [line(a, true), line(b, false)];
}

export function labelDistances(
  ideal: number[],
  halves: number[],
  boundaries: number[],
  gap: number,
): number[] {
  if (ideal.length === 0) return [];
  const positions = [Math.max(ideal[0], halves[0] + gap)];
  for (let i = 1; i < ideal.length; i++) {
    const step = Math.max(ideal[i] - ideal[i - 1], halves[i - 1] + halves[i] + 0.15 * gap);
    positions.push(positions[positions.length - 1] + step);
  }
  const edges = Array.from(new Set(boundaries.filter((b) => b > 0))).sort((x, y) => x - y);
  if (edges.length > 0) {
    const edge = edges[0];
    const shift = Math.max(
      0,
      positions[positions.length - 1] + halves[halves.length - 1] + gap - edge,
    );
    if (shift <= positions[0] - halves[0] - gap + 1e-12) {
      for (let i = 0; i < positions.length; i++) positions[i] -= shift;
    }
  }
  for (let i = 0; i < halves.length; i++) {
    const half = halves[i];
    if (i > 0) {
      positions[i] = Math.max(
        positions[i],
        positions[i - 1] + Math.max(ideal[i] - ideal[i - 1], halves[i - 1] + half + 0.15 * gap),
      );
    }
    for (const edge of edges) {
      if (Math.abs(positions[i] - edge) < half + gap) {
        positions[i] = edge + half + gap;
      }
    }
  }
  return positions;
}

export function nameBlockDistances(
  ideal: number[],
  fontHeight: number,
  lower: number,
  upper: number,
  gap: number,
): [number[], number] {
  const half = 0.62 * fontHeight;
  if (ideal.length === 0) return [[], half];
  const floor = Math.max(0, lower);

  const fit = (envHalf: number, margin: number, compactStep: number | null): number[] | null => {
    const earliest = floor + envHalf + margin;
    let start = Math.max(ideal[0], earliest);
    let step = 0;
    if (ideal.length === 2) {
      step = Math.max(ideal[1] - ideal[0], 2 * envHalf + 0.15 * margin);
      if (compactStep !== null) {
        step = Math.max(compactStep, 2 * envHalf + 0.15 * margin);
      }
    }
    const latest = upper - envHalf - margin - step;
    if (latest + 1e-12 < earliest) return null;
    start = Math.min(start, latest);
    return ideal.map((_, i) => start + i * step);
  };

  const smallGap = Math.min(gap, 0.025 * fontHeight);
  const attempts: Array<[number, number, number | null]> = [
    [half, gap, null],
    [half, smallGap, null],
    [0.54 * fontHeight, smallGap, 1.09 * fontHeight],
    [0.47 * fontHeight, smallGap, 0.96 * fontHeight],
  ];
  for (const [env, margin, step] of attempts) {
    const positions = fit(env, margin, step);
    if (positions !== null) return [positions, env];
  }
  const start = Math.max(ideal[0], Math.max(0, upper) + half + gap);
  const step = Math.max(ideal[ideal.length - 1] - ideal[0], 2 * half + 0.15 * gap);
  return [ideal.map((_, i) => start + i * step), half];
}

function personTooltip(
  name: string | null,
  birth: number | null,
  bc: CertaintyCode | null,
  death: number | null,
  dc: CertaintyCode | null,
  living: boolean,
  year: number,
  strings: CftStrings,
): string {
  const bt = yearText(birth, bc);
  const dt = yearText(death, dc, living, year);
  const parts: string[] = [name || '?'];
  if (bt || dt) {
    const span = `${bt ? `${strings.bornPrefix} ${bt}` : ''}${bt && dt ? ' – ' : ''}${dt ? `${strings.diedPrefix} ${dt}` : ''}`;
    if (span) parts.push(span);
  }
  return parts.join('\n');
}

function drawCouple(
  p: SvgPainter | null,
  row: CoupleRow,
  x: number,
  y: number,
  w: number,
  h: number,
  layout: CftLayout,
  year: number,
  visible: boolean,
  generation: number,
  strings: CftStrings,
  selectedPersonId?: string | null,
  personNames?: Map<string, string>,
): Geometry {
  const x0 = x - w / 2;
  const y0 = y - h / 2;
  const life = 0.9 * h;
  const tri = 0.02 * h;
  const strip = 0.06 * h;
  const base = y0 + 0.1 * h;
  const childBottom = base - strip - tri;

  const ends: [number | null, number | null] = [numVal(row.last_h), numVal(row.last_m)];
  const finiteEnds = ends.filter((v): v is number => v !== null);
  const ymax = finiteEnds.length > 0 ? Math.max(...finiteEnds) : year;
  const ordinate = (v: number) => base + ((ymax - v) * life) / layout.maxAge;

  const births: [number | null, number | null] = [numVal(row.nasc_h), numVal(row.nasc_m)];
  const knownBirths = births.filter((v): v is number => v !== null);
  const wedding = numVal(row.cas);

  let my: number;
  let knownWedding: boolean;
  if (wedding !== null && knownBirths.length > 0) {
    my = ordinate(wedding);
    knownWedding = row.cas_c === 's';
  } else if (knownBirths.length > 0) {
    my = ordinate(Math.max(...knownBirths) + 25);
    knownWedding = false;
  } else {
    my = base + 0.3 * life;
    knownWedding = false;
  }

  const status = String(row.cas_status || '').toUpperCase();
  const has = (status === 'M' || status === 'D' || status === 'A') && Boolean(row.id_h && row.id_m);
  knownWedding = knownWedding && has;

  const childCount = Math.trunc(numVal(row.filhos) ?? 0);
  const statuses = String(row.status || '');
  const genders = String(row.genero || '');
  const cw = layout.boxWidth / layout.maxChildren;
  const anchors = new Map<number, number>();

  if (row.id_h && row.id_m) {
    for (let j = 0; j < childCount; j++) {
      const cx = x + (j - (childCount - 1) / 2) * cw;
      anchors.set(j, cx);
      if (!visible || !p) continue;
      const childId = row.child_ids[j] ?? null;
      const st = j < statuses.length ? statuses[j].toLowerCase() : 'n';
      const sex = j < genders.length ? genders[j].toUpperCase() : 'U';
      const color =
        sex === 'M' || sex === 'H'
          ? p.options.maleColor
          : sex === 'F'
            ? p.options.femaleColor
            : p.options.unknownColor;
      const childName = childId ? personNames?.get(childId) : undefined;
      const interactive = childId
        ? {
            personId: childId,
            tooltip: childName || 'N.N.',
            kind: 'child' as const,
            selected: Boolean(selectedPersonId && childId === selectedPersonId),
          }
        : undefined;

      if (st in CHILD_BAR_FRACTIONS) {
        const bh = strip * CHILD_BAR_FRACTIONS[st];
        p.rect(cx - cw / 2, base - bh, cw, bh, color, { rounded: true, interactive });
      } else {
        p.triangle(
          [
            [cx - cw / 2, base - strip * 0.33],
            [cx - cw / 2, base],
            [cx + cw / 2, base],
          ],
          color,
          interactive,
        );
      }
      if (st === 'a' || st === 'g') {
        p.triangle(
          [
            [cx, childBottom],
            [cx + cw / 2, childBottom + tri],
            [cx - cw / 2, childBottom + tri],
          ],
          color,
          interactive,
        );
      } else if (st === 'c') {
        p.triangle(
          [
            [cx, childBottom + tri],
            [cx + cw / 2, childBottom],
            [cx - cw / 2, childBottom],
          ],
          color,
          interactive,
        );
      }
    }
  }

  if (!visible || !p) {
    return { marriageY: my, anchors, base: childBottom };
  }

  const sexColor = (side: 'h' | 'm'): string => {
    const sex = side === 'h' ? (row.sex_h ?? 'M') : (row.sex_m ?? 'F');
    return sex === 'M'
      ? p.options.maleColor
      : sex === 'F'
        ? p.options.femaleColor
        : p.options.unknownColor;
  };

  const boxBounds: Partial<Record<'h' | 'm', [number, number]>> = {};
  const sides: Array<'h' | 'm'> = ['h', 'm'];
  for (let i = 0; i < 2; i++) {
    const side = sides[i];
    const id = side === 'h' ? row.id_h : row.id_m;
    if (!id) continue;
    const color = sexColor(side);
    const birth = births[i];
    const last = ends[i];
    const xx = x0 + (i * w) / 2;
    const living = (side === 'h' ? row.vivo_h : row.viva_m) === 'Y';
    const bc = side === 'h' ? row.nasc_h_c : row.nasc_m_c;
    const lc = side === 'h' ? row.last_h_c : row.last_m_c;
    const fullName = side === 'h' ? row.nome_h : row.nome_m;
    const interactive = {
      personId: id,
      tooltip: personTooltip(fullName, birth, bc, last, lc, living, year, strings),
      kind: 'person' as const,
      selected: Boolean(selectedPersonId && id === selectedPersonId),
    };

    if (birth === null || last === null) {
      const low = base;
      const high = base + life;
      boxBounds[side] = [low, high];
      p.rect(xx, base, w / 2, life, p.options.unknownColor, {
        dashed: true,
        rounded: true,
        interactive,
      });
    } else {
      const low = ordinate(last);
      const high = ordinate(birth);
      boxBounds[side] = [low, high];
      p.rect(xx, low, w / 2, Math.max(high - low, 0.001), color, {
        rounded: true,
        interactive,
      });
      if (bc === 'n') {
        p.dots(xx + w * 0.05, xx + w * 0.45, high);
      }
      if (lc === 'n' && !living) {
        p.dots(xx + w * 0.05, xx + w * 0.45, low);
      }
    }
  }

  if (knownWedding) {
    p.line(
      [
        [x0, my],
        [x0 + w, my],
      ],
      UNION_LINE_WEIGHT,
      false,
      UNION_MIN_WIDTH,
    );
  }

  const drawRings = (yy: number): number => {
    const r = Math.min(layout.boxWidth, h) * 0.035;
    const spacing = 0.6 * r;
    p.circle(x - spacing, yy, r, sexColor('h'));
    p.circle(x + spacing, yy, r, sexColor('m'));
    return r;
  };

  if (has) {
    drawRings(my);
  }

  if (p.options.multipleMarriages) {
    for (const side of sides) {
      const id = side === 'h' ? row.id_h : row.id_m;
      if (!id) continue;
      const total = side === 'h' ? row.cas_total_h : row.cas_total_m;
      const order = (side === 'h' ? row.cas_order_h : row.cas_order_m) ?? 1;
      const beforeRaw = side === 'h' ? row.cas_before_h : row.cas_before_m;
      const before =
        beforeRaw !== undefined && beforeRaw !== null ? beforeRaw : has ? order - 1 : 0;
      const after = Math.max(0, total - before - (has ? 1 : 0));
      const edge = side === 'h' ? x0 : x0 + w;
      const inward = side === 'h' ? 1 : -1;
      for (let offset = 1; offset <= before; offset++) {
        const yy = my + offset * 0.025 * h;
        p.line([
          [edge, yy],
          [edge + inward * w * 0.025, yy],
        ]);
      }
      for (let offset = 1; offset <= after; offset++) {
        const yy = my - offset * 0.025 * h;
        p.line([
          [edge, yy],
          [edge + inward * w * 0.025, yy],
        ]);
      }
    }
  }

  const split = numVal(row.cas_split);
  let sy: number | null = null;
  if (has && (status === 'D' || status === 'A') && split !== null && knownBirths.length > 0) {
    sy = ordinate(split);
    if (row.cas_split_c === 's') {
      p.line(
        [
          [x0, sy],
          [x0 + w, sy],
        ],
        UNION_LINE_WEIGHT,
        true,
        UNION_MIN_WIDTH,
      );
    }
  } else if (has && (status === 'D' || status === 'A') && knownBirths.length > 0) {
    const endpoint = finiteEnds.length > 0 ? Math.min(...finiteEnds) : ymax;
    const ref = wedding !== null ? wedding : Math.max(...knownBirths) + 25;
    sy = base + ((ymax - endpoint + (endpoint - ref) * 0.3) * life) / layout.maxAge;
  }
  if (sy !== null) {
    const r = drawRings(sy);
    p.line(
      [
        [x - r * 1.45, sy + r * 0.3],
        [x + r * 1.45, sy - r * 0.3],
      ],
      UNION_LINE_WEIGHT,
      false,
      UNION_MIN_WIDTH,
    );
  }

  const fs = Math.min(14, Math.max(2.6, layout.boxWidth * 1600 * 0.092)) * p.options.fontFactor;
  const ds = fs * 0.78;
  const unit = p.scale / p.h;
  const gap = Math.max(0.004 * h, 0.12 * ds * unit);

  for (let i = 0; i < 2; i++) {
    const side = sides[i];
    const id = side === 'h' ? row.id_h : row.id_m;
    if (!id) continue;
    const xx = x0 + w * (0.25 + i * 0.5);
    const [low, high] = boxBounds[side] ?? [base, base + life];
    const rawName = side === 'h' ? row.nome_h : row.nome_m;
    const parts = side === 'h' ? row.name_parts_h : row.name_parts_m;
    const [first, last] =
      generation === 0 || generation === 1
        ? extendedName(rawName, p.options.nameLength, parts, (text) =>
            p.textFits(text, fs, w * 0.46),
          )
        : displayName(rawName, p.options.nameLength, parts);

    const nameLines = [first, last].filter(Boolean);
    const nameIdeal =
      nameLines.length === 1 ? [0.06 * h] : nameLines.length === 2 ? [0.036 * h, 0.086 * h] : [];
    const [nameDist] = nameBlockDistances(nameIdeal, fs * unit, low - my, high - my, gap);
    const namePositions = [...nameDist].reverse().map((d) => my + d);

    const birth = births[i];
    const ending = ends[i];
    const bc = side === 'h' ? row.nasc_h_c : row.nasc_m_c;
    const ec = side === 'h' ? row.last_h_c : row.last_m_c;
    const living = (side === 'h' ? row.vivo_h : row.viva_m) === 'Y';
    const bt = yearText(birth, bc);
    const dt = yearText(ending, ec, living, year);

    const metaLines: Array<['left' | 'center', string, number]> = [];
    if (bt && p.options.showDates) {
      metaLines.push(['left', `${strings.bornPrefix} ${bt}`, ds]);
    }
    if (dt && p.options.showDates) {
      metaLines.push(['left', `${strings.diedPrefix} ${dt}`, ds]);
    }
    if (
      p.options.showAges &&
      birth !== null &&
      ending !== null &&
      (bc === 's' || bc === 'e' || bc === 'c') &&
      (ec === 's' || ec === 'e' || living)
    ) {
      const mark = bc === 'e' || ec === 'e' ? '~' : '';
      metaLines.push(['center', `(${mark}${Math.trunc(ending - birth)})`, ds * 0.89]);
    }

    const metaIdeal = metaLines.map((_, j) => (0.042 + 0.04 * j) * h);
    const metaHalves = metaLines.map(([, , size]) => 0.62 * size * unit);
    const metaDist = labelDistances(metaIdeal, metaHalves, [my - high, my - low], gap);
    const metaPositions = metaDist.map((d) => my - d);

    const labelMeta = { personId: id, kind: 'label' as const };
    for (let k = 0; k < nameLines.length; k++) {
      p.text(xx, namePositions[k], nameLines[k], fs, 'center', w * 0.46, labelMeta);
    }
    for (let k = 0; k < metaLines.length; k++) {
      const [align, label, size] = metaLines[k];
      if (align === 'left') {
        p.text(xx - w * 0.195, metaPositions[k], label, size, 'left', w * 0.42, labelMeta);
      } else {
        p.text(xx, metaPositions[k], label, size, 'center', w * 0.46, labelMeta);
      }
    }
  }

  return { marriageY: my, anchors, base: childBottom };
}

export function route(source: Point2D, dest: Point2D, side: 'h' | 'm', index: number): Point2D[] {
  const [x1, y1] = source;
  const [x2, y2] = dest;
  const arc = 0.025;
  const sx = Math.abs(x1 - x2) < 0.02;
  const sy = Math.abs(y1 - y2) < 0.02;
  if (side === 'h') {
    if ((x1 <= x2 || sx) && (y1 >= y2 || sy)) {
      if (index <= 3) {
        return [source, [x1 + arc / 2, y1 - (y1 - y2) * 0.75], dest];
      }
      if (sx) {
        return [source, [x1 - arc, sy ? y1 - arc : y1 - (y1 - y2) * 0.75], dest];
      }
      if (x2 - x1 >= 0.3 && !sy) {
        return [source, [x1, y1 - (y1 - y2) * 0.28], [x2 - arc * 1.5, y2], dest];
      }
      return [source, [x1 + arc / 2, sy ? y1 - arc : y1 - (y1 - y2) * 0.75], dest];
    }
    if (x1 > x2 && y1 < y2) {
      const y3 = y1 - (y2 - y1) * 0.25;
      return [source, [x1 - arc / 2, y3], [x2 - arc * 1.5, y3], dest];
    }
    if (x1 > x2 && y1 > y2) {
      const y3 = y1 - (y1 - y2) * 0.25;
      return [source, [x1 - arc / 2, y3], [x2 - arc, y3], dest];
    }
    const y3 = y1 - (y2 - y1) * 0.25;
    return [source, [x1 + arc / 2, y3], [x2 - arc, y3], dest];
  }
  if ((x1 >= x2 || sx) && (y1 >= y2 || sy)) {
    if (index <= 3) {
      return [source, [x1 - arc / 2, y1 - (y1 - y2) * 0.75], dest];
    }
    return [source, [sx ? x1 + arc : x1 - arc / 2, sy ? y1 - arc : y1 - (y1 - y2) * 0.75], dest];
  }
  if (x1 < x2 && y1 < y2) {
    const y3 = y1 - (y2 - y1) * 0.25;
    return [source, [x1 + arc / 2, y3], [x2 + arc * 1.5, y3], dest];
  }
  if (x1 < x2 && y1 > y2) {
    const y3 = y1 - (y1 - y2) * 0.25;
    return [source, [x1 + arc / 2, y3], [x2 + arc, y3], dest];
  }
  const y3 = y1 - (y2 - y1) * 0.25;
  return [source, [x1 - arc / 2, y3], [x2 + arc, y3], dest];
}

export function rootTitle(row: CoupleRow, strings: CftStrings): string {
  const fullName = (side: 'h' | 'm'): string => {
    const parts = side === 'h' ? row.name_parts_h : row.name_parts_m;
    if (parts) {
      const full = [parts[0], parts[1]]
        .map((s) => String(s || '').trim())
        .filter(Boolean)
        .join(' ');
      if (full) return full;
    }
    const raw = String((side === 'h' ? row.nome_h : row.nome_m) || '?').trim();
    if (raw.includes(',')) {
      const idx = raw.indexOf(',');
      return [raw.slice(idx + 1).trim(), raw.slice(0, idx).trim()].filter(Boolean).join(' ');
    }
    return raw;
  };
  return strings.titleFor(fullName('h'), fullName('m'));
}

export function figureFooter(payload: CftPayload, strings: CftStrings, generatedOn?: Date): string {
  const tree = String(payload.treeName || '')
    .trim()
    .replace(/\s+/g, ' ');
  const day = generatedOn ?? new Date();
  const stamp = day.toISOString().slice(0, 10);
  const generated = strings.generatedOn(stamp);
  return tree ? `${tree}  |  ${generated}` : generated;
}

export function treeTop(rows: CoupleRow[], lay: CftLayout, visible: number, year: number): number {
  let top = 0;
  const seen = new Set<string>();
  for (let i = 0; i < visible; i++) {
    const row = rows[i];
    const pos = lay.positions[i];
    const key = coupleKey(row);
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    const h = lay.boxHeight;
    const base = pos.y - 0.4 * h;
    const life = 0.9 * h;
    const ends = [numVal(row.last_h), numVal(row.last_m)];
    const finiteEnds = ends.filter((v): v is number => v !== null);
    const ymax = finiteEnds.length > 0 ? Math.max(...finiteEnds) : year;
    const sides: Array<['h' | 'm', number | null]> = [
      ['h', ends[0]],
      ['m', ends[1]],
    ];
    for (const [side, ending] of sides) {
      const id = side === 'h' ? row.id_h : row.id_m;
      if (!id) continue;
      const birth = numVal(side === 'h' ? row.nasc_h : row.nasc_m);
      let high: number;
      if (birth === null || ending === null) {
        high = base + life;
      } else {
        const low = base + ((ymax - ending) * life) / lay.maxAge;
        high = Math.max(low + 0.001, base + ((ymax - birth) * life) / lay.maxAge);
      }
      if (high > top) top = high;
    }
  }
  return top;
}

export function treeGeometry(
  rows: CoupleRow[],
  lay: CftLayout,
  visible: number,
  year: number,
  strings: CftStrings,
): { drawn: number[]; edges: EdgeSpec[] } {
  const canonical = new Map<string, number>();
  const geo: Geometry[] = [];
  const drawn: number[] = [];

  for (let i = 0; i < lay.positions.length; i++) {
    const pos = lay.positions[i];
    const key = coupleKey(rows[i]);
    let first = i;
    if (key) {
      const existing = canonical.get(key);
      if (existing !== undefined) {
        first = existing;
      } else {
        canonical.set(key, i);
      }
    }
    if (i < visible && first === i) {
      drawn.push(i);
    }
    geo.push(
      drawCouple(
        null,
        rows[i],
        pos.x,
        pos.y,
        lay.widthAt(pos.generation),
        lay.boxHeight,
        lay,
        year,
        false,
        pos.generation,
        strings,
      ),
    );
  }

  const done = new Set<string>();
  const edges: EdgeSpec[] = [];

  for (let i = 1; i < lay.positions.length; i++) {
    const pos = lay.positions[i];
    const target = Math.floor((i - 1) / 2);
    const side: 'h' | 'm' = i % 2 === 1 ? 'h' : 'm';
    const row = rows[i];
    const key = coupleKey(row);
    const targetPersonId = side === 'h' ? rows[target].id_h : rows[target].id_m;
    if (!key || !targetPersonId) continue;
    const source = canonical.get(key)!;
    if (source >= visible) continue;
    const targetKey = coupleKey(rows[target]);
    const targetDisplay = targetKey ? (canonical.get(targetKey) ?? target) : target;
    if (targetDisplay >= visible) continue;

    const statuses = String(row.status || '');
    const genders = String(row.genero || '');
    const allowed = side === 'h' ? new Set(['M', 'H']) : new Set(['F']);

    // Prefer exact child_id match (resilient for unknown-sex or same-sex partners in GEDCOM),
    // falling back to upstream's (status === 'a' && sex matches) rule, then any 'a' child.
    let matchIdx = row.child_ids.findIndex(
      (cid, j) => cid === targetPersonId && geo[i].anchors.has(j),
    );
    if (matchIdx < 0) {
      const sexMatches: number[] = [];
      for (let j = 0; j < statuses.length; j++) {
        if (statuses[j].toLowerCase() === 'a' && allowed.has((genders[j] || '').toUpperCase())) {
          sexMatches.push(j);
        }
      }
      if (sexMatches.length === 1 && geo[i].anchors.has(sexMatches[0])) {
        matchIdx = sexMatches[0];
      } else {
        for (let j = 0; j < statuses.length; j++) {
          if (statuses[j].toLowerCase() === 'a' && geo[i].anchors.has(j)) {
            matchIdx = j;
            break;
          }
        }
      }
    }
    if (matchIdx < 0 || !geo[i].anchors.has(matchIdx)) {
      continue;
    }

    const edgeKey = `${source}\0${targetDisplay}\0${targetPersonId}\0${side}`;
    if (done.has(edgeKey)) continue;
    done.add(edgeKey);

    const cx = geo[i].anchors.get(matchIdx)! + lay.positions[source].x - pos.x;
    const destPos = lay.positions[targetDisplay];
    const dx = destPos.x + (side === 'h' ? -1 : 1) * (lay.widthAt(destPos.generation) / 2);
    edges.push({
      points: route([cx, geo[source].base], [dx, geo[targetDisplay].marriageY], side, i + 1),
      side,
      targetSize: [lay.widthAt(destPos.generation), lay.boxHeight],
    });
  }

  return { drawn, edges };
}

export function treeHorizontalFactor(
  rows: CoupleRow[],
  lay: CftLayout,
  drawn: number[],
  edges: EdgeSpec[],
  opts: CftVisualOptions,
): number {
  let left = 0.5;
  let right = 0.5;
  for (const i of drawn) {
    const row = rows[i];
    const pos = lay.positions[i];
    if (row.id_h || row.id_m) {
      const half = lay.widthAt(pos.generation) / 2;
      left = Math.min(left, pos.x - half);
      right = Math.max(right, pos.x + half);
    }
  }
  for (const edge of edges) {
    const [c1, c2] = arrivalControls(
      edge.points,
      connectorCurvature(edge.points, opts),
      edge.side,
      edge.targetSize,
      opts.arrowReturnClearance,
    );
    const [lo, hi] = cubicXBounds(edge.points[0], c1, c2, edge.points[edge.points.length - 1]);
    left = Math.min(left, lo);
    right = Math.max(right, hi);
  }
  const radius = Math.max(0.5 - left, right - 0.5, 0.001);
  return Math.min(1.0, 0.48 / radius);
}

function fitFooterSize(
  p: SvgPainter,
  lines: string[],
  maxWidth: number,
  startSize: number,
): number {
  let size = startSize;
  while (size > 0.01 && lines.some((line) => !p.textFits(line, size, maxWidth))) {
    size *= 0.9;
  }
  return size;
}

export interface RenderOptionsExtra {
  staticArt?: boolean;
  width?: number;
  height?: number;
  selectedPersonId?: string | null;
  personNames?: Map<string, string>;
  generatedOn?: Date;
}

/**
 * Render the complete Contextual Family Tree figure as a standalone SVG string.
 */
export function renderCftSvg(
  payload: CftPayload,
  options: CftVisualOptions,
  strings: CftStrings,
  extra: RenderOptionsExtra = {},
): RenderCftResult {
  const w = extra.width ?? 1600;
  const h = extra.height ?? Math.round(w / ASPECT);
  const rows = payload.couples;
  const n = payload.visibleGenerations;
  const lay = layoutFor(rows, n, options);
  const year = payload.referenceYear;
  const visible = 2 ** n - 1;

  const titlePainter = new SvgPainter({ width: w, height: h, options });
  const title = rootTitle(rows[0], strings);
  let titleSize = Math.min(16 * options.titleFontFactor, (0.1 * h) / titlePainter.scale);
  let band = 0;
  if (options.showTitle) {
    while (titleSize > 2 && !titlePainter.textFits(title, titleSize, 0.96)) {
      titleSize *= 0.9;
    }
    const titlePx = titleSize * titlePainter.scale;
    band = Math.max(0.045 * h, 2.4 * titlePx);
  }

  const availableTop = Math.max(0.01, 1 - band / h);
  const extent = treeTop(rows, lay, visible, year) + 0.012;
  const { drawn, edges } = treeGeometry(rows, lay, visible, year, strings);
  const factor = Math.min(
    1.0,
    availableTop / Math.max(extent, 0.001),
    treeHorizontalFactor(rows, lay, drawn, edges, options),
  );
  let verticalFactor = factor;
  if (!options.showTitle) {
    verticalFactor = Math.min(factor * 1.1, 1.0 / Math.max(extent, 0.001));
  }
  const tw = w * factor;
  const th = h * verticalFactor;
  const tx = (w - tw) / 2;
  const ty = h - th;

  const treePainter = new SvgPainter({
    staticArt: extra.staticArt,
    width: tw,
    height: th,
    options,
    dotScale: 0.42,
    lineScale: generationLineScale(n - 1),
    offsetX: tx,
    offsetY: ty,
  });

  for (const i of drawn) {
    const pos = lay.positions[i];
    drawCouple(
      treePainter,
      rows[i],
      pos.x,
      pos.y,
      lay.widthAt(pos.generation),
      lay.boxHeight,
      lay,
      year,
      true,
      pos.generation,
      strings,
      extra.selectedPersonId,
      extra.personNames,
    );
  }
  for (const edge of edges) {
    treePainter.arrow(edge.points, edge.side, edge.targetSize);
  }

  if (options.showTitle) {
    titlePainter.text(0.5, 1 - band / (2 * h), title, titleSize);
  }

  const root = lay.positions[0];
  const rootRight = (tx + tw * (root.x + lay.widthAt(0) / 2)) / w;
  const unit = titlePainter.scale / h;
  const footerWidth = 0.985 - rootRight - 0.015;
  if (options.showFooter && footerWidth > 0.005) {
    const footer = figureFooter(payload, strings, extra.generatedOn);
    const fSize = fitFooterSize(titlePainter, [footer], footerWidth, Math.min(10, 0.035 / unit));
    const fy = Math.max(0.015, fSize * unit);
    titlePainter.text(0.985, fy, footer, fSize, 'right');
  }

  const clipId = 'cft-tree-clip';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="cft-svg" role="${extra.staticArt ? 'img' : 'region'}" aria-label="${escXml(title)}">` +
    `<defs><clipPath id="${clipId}"><rect x="0" y="${band.toFixed(2)}" width="${w}" height="${(h - band).toFixed(2)}" /></clipPath></defs>` +
    `<rect x="0" y="0" width="${w}" height="${h}" fill="${escXml(options.backgroundColor)}" />` +
    `<g clip-path="url(#${clipId})">${treePainter.elements.join('')}</g>` +
    `<g>${titlePainter.elements.join('')}</g>` +
    `</svg>`;

  return { svg, width: w, height: h, title };
}

function legendChild(
  p: SvgPainter,
  x: number,
  y: number,
  width: number,
  height: number,
  state: string,
  color: string,
): void {
  const l = x - width / 2;
  const r = x + width / 2;
  const tri = height * 0.28;
  if (state === 'n') {
    p.triangle(
      [
        [l, y + height * 0.67],
        [l, y + height],
        [r, y + height],
      ],
      color,
    );
    return;
  }
  const used = height * (CHILD_BAR_FRACTIONS[state] ?? 1);
  p.rect(l, y + height - used, width, used, color, { rounded: true });
  if (state === 'a' || state === 'g') {
    p.triangle(
      [
        [x, y - tri],
        [r, y],
        [l, y],
      ],
      color,
    );
  } else if (state === 'c') {
    p.triangle(
      [
        [x, y],
        [r, y - tri],
        [l, y - tri],
      ],
      color,
    );
  }
}

/**
 * Render the complete CFT graphical legend using the exact same SVG painter.
 * Port of `paint_legend` from cft_cairo_renderer.py.
 */
export function renderLegendSvg(options: CftVisualOptions, strings: CftStrings): string {
  const w = 660;
  const h = 760;
  const opts: CftVisualOptions = { ...options, arrowheadFactor: 2 / 3 };
  const p = new SvgPainter({ width: w, height: h, options: opts, scale: 1.0 });
  const male = opts.maleColor;
  const female = opts.femaleColor;

  const states: Array<[string, string, string]> = [
    ['n', male, strings.stateNoNews],
    ['i', female, strings.stateInfant],
    ['m', male, strings.stateMinor],
    ['s', male, strings.stateAdult],
    ['c', female, strings.statePartner],
    ['g', female, strings.stateDescendants],
    ['a', male, strings.stateAncestor],
  ];

  p.text(0.5, 0.965, strings.legendTitle, 20);
  const left = 0.29;
  const mid = 0.49;
  const right = 0.69;
  const bottom = 0.58;
  const mt = 0.89;
  const ft = 0.84;

  p.rect(left, bottom, mid - left, mt - bottom, male, { rounded: true });
  p.rect(mid, bottom, right - mid, ft - bottom, female, { rounded: true });

  const wedding = 0.765;
  const divorce = 0.64;
  p.line(
    [
      [left, wedding],
      [right, wedding],
    ],
    UNION_LINE_WEIGHT,
    false,
    UNION_MIN_WIDTH,
  );
  p.line(
    [
      [left, divorce],
      [right, divorce],
    ],
    UNION_LINE_WEIGHT,
    true,
    UNION_MIN_WIDTH,
  );
  for (const yy of [wedding, divorce]) {
    p.circle(mid - 0.008, yy, 0.013, male);
    p.circle(mid + 0.008, yy, 0.013, female);
  }
  p.line(
    [
      [mid - 0.019, divorce + 0.009],
      [mid + 0.019, divorce - 0.009],
    ],
    UNION_LINE_WEIGHT,
    false,
    UNION_MIN_WIDTH,
  );

  p.text(0.39, 0.805, strings.husband, 15);
  p.text(0.59, 0.805, strings.wife, 15);
  for (const [xx, birth, death] of [
    [0.315, '1900', '?'],
    [0.515, '1910', '1970'],
  ] as const) {
    p.text(xx, 0.735, `${strings.bornPrefix} ${birth}`, 13, 'left');
    p.text(xx, 0.708, `${strings.diedPrefix} ${death}`, 13, 'left');
  }
  p.text(0.59, 0.675, '(60)', 12);
  p.dots(left + 0.012, mid - 0.012, bottom);

  const endpointAnnots: Array<[number, number, number, string, number]> = [
    [left, mt, 0.265, '1900', 0.225],
    [right, ft, 0.715, '1910', 0.755],
    [left, bottom, 0.265, '?', 0.225],
    [right, bottom, 0.715, '1970', 0.755],
  ];
  for (const [x, y, x2, label, tx] of endpointAnnots) {
    p.line(
      [
        [x, y],
        [x2, y],
      ],
      0.8,
    );
    p.text(tx, y, label, 13);
  }

  p.text(0.135, 0.815, strings.marriageRecorded, 12, 'center', 0.24);
  p.line(
    [
      [0.255, 0.815],
      [0.31, 0.785],
      [0.46, 0.785],
      [mid - 0.013, wedding + 0.011],
    ],
    0.65,
  );
  p.text(0.135, wedding, strings.marriageDateKnown, 12, 'center', 0.24);
  p.line(
    [
      [0.255, wedding],
      [left, wedding],
    ],
    0.65,
  );
  p.text(0.135, divorce, strings.divorceDateKnown, 12, 'center', 0.24);
  p.line(
    [
      [0.255, divorce],
      [left, divorce],
    ],
    0.65,
    true,
  );
  p.text(0.135, 0.605, strings.divorceRecorded, 12, 'center', 0.24);
  p.line(
    [
      [0.255, 0.605],
      [0.31, 0.61],
      [0.46, 0.61],
      [mid - 0.013, divorce - 0.011],
    ],
    0.65,
  );
  p.text(0.15, 0.548, strings.missingDates, 13);
  p.line(
    [
      [0.225, 0.548],
      [0.32, 0.58],
    ],
    0.65,
  );

  for (const [yy, label] of [
    [0.805, strings.previousMarriage],
    [0.69, strings.subsequentMarriage],
  ] as const) {
    p.line([
      [right, yy],
      [right - (right - left) * 0.025, yy],
    ]);
    p.line(
      [
        [right + 0.007, yy],
        [0.735, yy],
      ],
      0.55,
    );
    p.text(0.855, yy, label, 12, 'center', 0.24);
  }

  for (let j = 0; j < states.length; j++) {
    const [state, color] = states[j];
    legendChild(p, 0.315 + j * 0.05, 0.542, 0.043, 0.038, state, color);
  }

  for (const [xx, color, label] of [
    [0.12, male, strings.male],
    [0.38, female, strings.female],
    [0.64, opts.unknownColor, strings.unknownSex],
  ] as const) {
    p.rect(xx, 0.485 - 9 / 760, 18 / 660, 18 / 760, color);
    p.text(xx + 0.045, 0.485, label, 14, 'left');
  }

  p.text(0.12, 0.442, strings.children, 15, 'left');
  for (let j = 0; j < states.length; j++) {
    const [state, color, label] = states[j];
    const y = 0.399 - j * 0.047;
    const height = 0.029;
    const used = height * (state === 'n' ? 0.33 : (CHILD_BAR_FRACTIONS[state] ?? 1));
    let base = y - height + used / 2;
    if (state === 'a' || state === 'g' || state === 'c') {
      base += (height * 0.28) / 2;
    }
    legendChild(p, 0.095, base, 0.037, height, state, color);
    if (state === 'a') {
      const tip = base - height * 0.28;
      p.arrow([
        [0.095, tip],
        [0.105, tip - 0.013],
        [0.145, tip - 0.011],
      ]);
    }
    p.text(0.16, y, label, 14, 'left', 0.81);
  }

  p.text(0.05, 0.055, strings.footDotted, 12, 'left');
  p.text(0.05, 0.033, strings.footPrefixes, 12, 'left');
  p.text(0.05, 0.011, strings.footDashed, 12, 'left');

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="cft-legend-svg" role="img" aria-label="${escXml(strings.legendTitle)}">` +
    `<rect x="0" y="0" width="${w}" height="${h}" fill="${escXml(opts.backgroundColor)}" />` +
    p.elements.join('') +
    `</svg>`
  );
}
