/**
 * Contextual Family Trees (CFT) — In-Memory Preprocessing
 * Ported faithfully from jlmborges/ContextualFamilyTrees/source/CFTGramplet/cft_preprocessing.py
 * Copyright (C) 2019-2026 José Luís Cabral de Moura Borges
 * Licensed under GNU General Public License v3.0 or later (upgraded from GPL-2.0-or-later).
 */

import type {
  CertaintyCode,
  CftDate,
  CftMarriage,
  CftPerson,
  ChildStatusCode,
  CoupleRow,
} from './types.js';

export function dateYear(value: CftDate | null, which: 1 | 2 | 3 = 1): number | null {
  if (!value) return null;
  if (value.endYear !== null) {
    if (which === 2) return value.endYear;
    if (which === 3) return Math.round((value.year + value.endYear) / 2);
  }
  return value.year;
}

export function dateMonth(value: CftDate | null): number | null {
  if (!value) return null;
  return value.month > 0 ? value.month : null;
}

export function compareMarriageDates(a: CftDate | null, b: CftDate | null): number {
  if (!a && !b) return 0;
  if (!a) return 1; // unknown dates last
  if (!b) return -1;
  if (a.sortValue !== b.sortValue) return a.sortValue - b.sortValue;
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

export function dateCertainty(value: CftDate | null, death = false): CertaintyCode {
  if (!value) return 'n';
  const tag = value.qualifier;
  if (tag === 'exact') return 's';
  if (tag === 'before' || (tag === 'range' && death)) return 'a';
  if (tag === 'after' || tag === 'range') return 'd';
  return 'e';
}

export function marriageYear(value: CftDate | null): [number | null, CertaintyCode] {
  if (!value) return [null, 'n'];
  if (value.qualifier === 'range') return [dateYear(value, 3), 's'];
  return [value.year, value.qualifier === 'exact' ? 's' : 'n'];
}

function otherMarriages(
  person: CftPerson | undefined,
  spouseId: string,
): { order: number | null; total: number; additional: CftMarriage[] } {
  if (!person) return { order: null, total: 0, additional: [] };
  const marriages = person.marriages.filter(
    (m) => m.status === 'M' || m.status === 'D' || m.status === 'A',
  );
  const ordered = [...marriages].sort((a, b) => compareMarriageDates(a.date, b.date));
  const idx = ordered.findIndex((m) => m.spouse === spouseId);
  const order = idx >= 0 ? idx + 1 : null;
  return {
    order,
    total: marriages.length,
    additional: ordered.filter((m) => m.spouse !== spouseId),
  };
}

function coupleMarriage(h: CftPerson | undefined, w: CftPerson | undefined): CftMarriage | null {
  if (!h || !w) return null;
  return (
    h.marriages.find((m) => m.spouse === w.id) ?? w.marriages.find((m) => m.spouse === h.id) ?? null
  );
}

interface PartnerFields {
  id: string | null;
  nome: string | null;
  name_parts: CftPerson['nameParts'] | null;
  sex: 'M' | 'F' | 'U' | null;
  nasc: number | null;
  nasc_c: CertaintyCode | null;
  last: number | null;
  last_c: CertaintyCode | null;
  alive: 'Y' | 'N' | null;
  pai: string | null;
  mae: string | null;
}

function buildPartnerFields(
  p: CftPerson | undefined,
  marriage: number | null,
  marriageC: CertaintyCode,
  referenceYear: number,
  maxAge: number,
  avgAge: number,
  wedAge: number,
): PartnerFields {
  if (!p) {
    return {
      id: null,
      nome: null,
      name_parts: null,
      sex: null,
      nasc: null,
      nasc_c: null,
      last: null,
      last_c: null,
      alive: null,
      pai: null,
      mae: null,
    };
  }

  let b = dateYear(p.birth);
  const d = dateYear(p.death);
  const bc = dateCertainty(p.birth);
  let dc = dateCertainty(p.death, true);
  let alive: 'Y' | 'N' = p.alive;
  if (d !== null) alive = 'N';

  let last: number | null = null;
  if (d !== null) {
    last = p.death?.qualifier === 'range' ? dateYear(p.death, 2) : d;
    if (b === null) {
      b = marriage !== null && marriageC === 's' ? marriage - wedAge : d - avgAge;
    }
  } else if (b !== null) {
    if (alive === 'N' || referenceYear - b > maxAge) {
      last = Math.min(b + avgAge, referenceYear);
      dc = 'n';
      alive = 'N';
    } else {
      last = referenceYear;
      dc = 's';
    }
  } else if (marriage !== null && marriageC === 's') {
    b = marriage - wedAge;
    if (referenceYear - b > maxAge) {
      last = b + avgAge;
      alive = 'N';
      dc = 'n';
    } else {
      last = referenceYear;
      dc = 's';
    }
  }

  return {
    id: p.id,
    nome: p.name,
    name_parts: p.nameParts,
    sex: p.sex,
    nasc: b,
    nasc_c: bc,
    last,
    last_c: last !== null ? dc : null,
    alive,
    pai: p.father || null,
    mae: p.mother || null,
  };
}

function childLifeAge(child: CftPerson, referenceYear: number, maxAge: number): number | null {
  const b = dateYear(child.birth);
  if (b === null || b > referenceYear) return null;
  const age = referenceYear - b;
  if (child.alive !== 'N' && age <= maxAge) return age;
  let maxEvAge: number | null = null;
  for (const evDate of child.lifeEvents) {
    if (dateCertainty(evDate) === 'a') continue;
    const evYear = dateYear(evDate);
    if (evYear !== null && evYear >= b && evYear <= referenceYear) {
      const diff = evYear - b;
      if (maxEvAge === null || diff > maxEvAge) maxEvAge = diff;
    }
  }
  return maxEvAge;
}

export function classifyChildStatus(
  child: CftPerson,
  ancestorId: string,
  descendantIds: Set<string>,
  marriageYearVal: number | null,
  referenceYear: number,
  maxAge: number,
  minorAge: number,
  infantAge: number,
): ChildStatusCode {
  const b = dateYear(child.birth);
  const d = dateYear(child.death);
  if (child.id === ancestorId) return 'a';
  if (descendantIds.has(child.id)) return 'g';
  if (child.marriages.length > 0) return 'c';
  if (d === null) {
    return childLifeAge(child, referenceYear, maxAge) !== null ? 's' : 'n';
  }
  if (b === null) {
    return marriageYearVal !== null && d - marriageYearVal > 40 ? 's' : 'n';
  }
  const age = d - b;
  if (age < infantAge) return 'i';
  if (age < minorAge) return 'm';
  return 's';
}

function adjustSpouses(r: CoupleRow): void {
  // Align birth years
  if (r.nasc_h !== null && r.nasc_m !== null) {
    if (r.nasc_h_c === 'n' && r.nasc_m_c === 'n') {
      const avg = (r.nasc_h + r.nasc_m) / 2;
      r.nasc_h = avg;
      r.nasc_m = avg;
    } else if (r.nasc_h_c === 'n' && r.nasc_m_c !== 'n') {
      r.nasc_h = r.nasc_m;
    } else if (r.nasc_h_c !== 'n' && r.nasc_m_c === 'n') {
      r.nasc_m = r.nasc_h;
    }
  }
  // Align end years
  if (r.last_h !== null && r.last_m !== null) {
    if (r.last_h_c === 'n' && r.last_m_c === 'n') {
      const avg = (r.last_h + r.last_m) / 2;
      r.last_h = avg;
      r.last_m = avg;
    } else if (r.last_h_c === 'n' && r.last_m_c !== 'n' && r.vivo_h === 'N') {
      r.last_h = r.last_m;
    } else if (r.last_h_c !== 'n' && r.last_m_c === 'n' && r.viva_m === 'N') {
      r.last_m = r.last_h;
    }
  }
}

export interface ComputeOptions {
  generations?: number; // total internal generations = visibleGenerations + 1 (root is gen 1)
  referenceYear?: number;
  maxAge?: number;
  avgAge?: number;
  wedAge?: number;
  minorAge?: number;
  infantAge?: number;
}

export function computeCft(
  people: Map<string, CftPerson>,
  rootH: string,
  rootM: string,
  opts: ComputeOptions = {},
): CoupleRow[] {
  const generations = opts.generations ?? 5;
  const referenceYear = opts.referenceYear ?? new Date().getFullYear();
  const maxAge = opts.maxAge ?? 95;
  const avgAge = opts.avgAge ?? 65;
  const wedAge = opts.wedAge ?? 20;
  const minorAge = opts.minorAge ?? 18;
  const infantAge = opts.infantAge ?? 5;

  if (!people.has(rootH) || !people.has(rootM)) {
    throw new Error('Both root couple IDs must exist in dataset.');
  }

  const childrenByParents = new Map<string, CftPerson[]>();
  const descendantIds = new Set<string>();

  for (const p of people.values()) {
    if (p.hasBiologicalDescendants) descendantIds.add(p.id);
    const seenPairs = new Set<string>();
    for (const [father, mother] of p.biologicalParentPairs) {
      if (father) descendantIds.add(father);
      if (mother) descendantIds.add(mother);
      if (father && mother && father !== mother) {
        const pairKey = coupleKey(father, mother);
        if (!seenPairs.has(pairKey)) {
          seenPairs.add(pairKey);
          const list = childrenByParents.get(pairKey);
          if (list) list.push(p);
          else childrenByParents.set(pairKey, [p]);
        }
      }
    }
  }

  const queue: Array<[number, number, string, string, string]> = [[1, 1, rootH, rootM, '']];
  const output: CoupleRow[] = [];

  while (queue.length > 0) {
    const [slot, generation, hid, mid, ancestorId] = queue.shift()!;
    const h = hid ? people.get(hid) : undefined;
    const w = mid ? people.get(mid) : undefined;
    const marriage = coupleMarriage(h, w);
    const [cas, casC] = marriageYear(marriage?.date ?? null);
    const [split, splitC] = marriageYear(marriage?.split ?? null);
    const hasCouple = Boolean(h && w);

    const hf = buildPartnerFields(h, cas, casC, referenceYear, maxAge, avgAge, wedAge);
    const wf = buildPartnerFields(w, cas, casC, referenceYear, maxAge, avgAge, wedAge);

    const mh = otherMarriages(h, mid);
    const mw = otherMarriages(w, hid);

    const calcBefore = (info: { order: number | null; additional: CftMarriage[] }): number => {
      if (info.order !== null) return info.order - 1;
      const knownBirths = [dateYear(h?.birth ?? null), dateYear(w?.birth ?? null)].filter(
        (v): v is number => v !== null,
      );
      const ref = knownBirths.length > 0 ? Math.max(...knownBirths) + 25 : null;
      if (ref === null) return 0;
      return info.additional.filter((item) => {
        const y = dateYear(item.date);
        return y !== null && y < ref;
      }).length;
    };

    const row: CoupleRow = {
      id: slot,
      ger: generation,
      cas,
      cas_c: hasCouple ? casC : null,
      cas_status: marriage?.status ?? null,
      cas_split: split,
      cas_split_c: hasCouple ? (marriage && !marriage.split ? 's' : splitC) : null,

      id_h: hf.id,
      nome_h: hf.nome,
      name_parts_h: hf.name_parts,
      sex_h: hf.sex,
      nasc_h: hf.nasc,
      nasc_h_c: hf.nasc_c,
      last_h: hf.last,
      last_h_c: hf.last_c,
      vivo_h: hf.alive,
      pai_h: hf.pai,
      mae_h: hf.mae,
      cas_order_h: mh.order,
      cas_total_h: mh.total,
      cas_before_h: calcBefore(mh),

      id_m: wf.id,
      nome_m: wf.nome,
      name_parts_m: wf.name_parts,
      sex_m: wf.sex,
      nasc_m: wf.nasc,
      nasc_m_c: wf.nasc_c,
      last_m: wf.last,
      last_m_c: wf.last_c,
      viva_m: wf.alive,
      pai_m: wf.pai,
      mae_m: wf.mae,
      cas_order_m: mw.order,
      cas_total_m: mw.total,
      cas_before_m: calcBefore(mw),

      child_ids: [],
      filhos: null,
      genero: null,
      status: null,
    };

    if (h || w) {
      const pairKey = coupleKey(hid, mid);
      const children = [...(childrenByParents.get(pairKey) ?? [])].sort((a, b) => {
        const ay = dateYear(a.birth);
        const by = dateYear(b.birth);
        if (ay === null && by === null) return 0;
        if (ay === null) return 1;
        if (by === null) return -1;
        if (ay !== by) return ay - by;
        return (dateMonth(a.birth) ?? 0) - (dateMonth(b.birth) ?? 0);
      });
      row.child_ids = children.map((c) => c.id);
      row.filhos = children.length;
      row.genero = children.map((c) => c.sex).join('');
      row.status = children
        .map((c) =>
          classifyChildStatus(
            c,
            ancestorId,
            descendantIds,
            cas,
            referenceYear,
            maxAge,
            minorAge,
            infantAge,
          ),
        )
        .join('');
    }

    adjustSpouses(row);
    output.push(row);

    if (generation < generations) {
      const pair: Array<CftPerson | undefined> = [h, w];
      for (let side = 0; side < 2; side++) {
        const person = pair[side];
        const father = person?.father ?? '';
        const mother = person?.mother ?? '';
        const known = Boolean(father && mother && people.has(father) && people.has(mother));
        queue.push([
          slot * 2 + side,
          generation + 1,
          known ? father : '',
          known ? mother : '',
          known && person ? person.id : '',
        ]);
      }
    }
  }

  return output;
}

export function coupleKey(a: string, b: string): string {
  return JSON.stringify([a, b].sort());
}
