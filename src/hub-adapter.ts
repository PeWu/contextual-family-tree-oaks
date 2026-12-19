/**
 * OAKS HubData -> CFT People & Complete Couple Adapter
 * Ported from jlmborges/ContextualFamilyTrees (cft_gramps_adapter.py)
 * Copyright (C) 2019-2026 José Luís Cabral de Moura Borges
 * Licensed under GNU General Public License v3.0 or later.
 */

import type { HubData, HubEvent, HubFamily, HubPerson, SimpleDate } from '@oaksjs/plugin';
import { compareMarriageDates } from './preprocessing.js';
import type {
  CftDate,
  CftMarriage,
  CftNameParts,
  CftPerson,
  CoupleChoice,
  DateQualifier,
  UnionStatus,
} from './types.js';

const BIRTH_FALLBACKS = new Set(['CHR', 'BAPM', 'CHRA']);
const DEATH_FALLBACKS = new Set(['BURI', 'CREM']);
const LIFE_EVENT_TYPES = new Set([
  'ADOP',
  'CHRA',
  'BAPM',
  'BARM',
  'BASM',
  'BLES',
  'CHR',
  'CONF',
  'FCOM',
  'ORDN',
  'CENS',
  'RESI',
  'OCCU',
  'RETI',
  'EDUC',
  'GRAD',
  'MILT',
  '_MILT',
  'EMIG',
  'IMMI',
  'NATU',
  'ENGA',
  'MARR',
  'WILL',
]);

export function mergeHubData(...datasets: HubData[]): HubData {
  const people = new Map<string, HubPerson>();
  const families = new Map<string, HubFamily>();
  const events = new Map<string, HubEvent>();
  for (const ds of datasets) {
    for (const p of ds.people ?? []) people.set(p.id, p);
    for (const f of ds.families ?? []) families.set(f.id, f);
    for (const e of ds.events ?? []) events.set(e.id, e);
  }
  return {
    people: [...people.values()],
    families: [...families.values()],
    events: [...events.values()],
  };
}

function simpleDateToCft(d: SimpleDate | undefined, isFallback = false): CftDate | null {
  if (!d || typeof d.year !== 'number' || !Number.isFinite(d.year) || d.year === 0) {
    return null;
  }
  const month = typeof d.month === 'number' && d.month >= 1 && d.month <= 12 ? d.month : 0;
  const day = typeof d.day === 'number' && d.day >= 1 && d.day <= 31 ? d.day : 0;
  const hasEnd =
    (d.qualifier === 'between' || d.qualifier === 'from_to') &&
    typeof d.end?.year === 'number' &&
    Number.isFinite(d.end.year) &&
    d.end.year !== 0;

  let qualifier: DateQualifier = 'exact';
  if (hasEnd) qualifier = 'range';
  else if (d.qualifier === 'before') qualifier = 'before';
  else if (d.qualifier === 'after') qualifier = 'after';
  else if (d.qualifier === 'about') qualifier = 'about';
  else if (d.qualifier === 'estimated') qualifier = 'estimated';
  else if (d.qualifier === 'calculated') qualifier = 'calculated';

  const sortValue = d.year * 10000 + month * 100 + day;

  if (isFallback) {
    return {
      year: d.year,
      month,
      day,
      endYear: null,
      qualifier: 'estimated',
      sortValue,
    };
  }

  return {
    year: d.year,
    month,
    day,
    endYear: hasEnd ? d.end!.year! : null,
    qualifier,
    sortValue,
  };
}

function earliestDate(a: CftDate | null, b: CftDate | null): CftDate | null {
  if (!a) return b;
  if (!b) return a;
  return compareMarriageDates(a, b) <= 0 ? a : b;
}

function latestDate(a: CftDate | null, b: CftDate | null): CftDate | null {
  if (!a) return b;
  if (!b) return a;
  return compareMarriageDates(a, b) >= 0 ? a : b;
}

function mergeUnions(target: CftMarriage, incoming: CftMarriage): void {
  if (incoming.status !== 'M' && incoming.status !== 'D' && incoming.status !== 'A') return;
  if (target.status !== 'M' && target.status !== 'D' && target.status !== 'A') {
    target.date = incoming.date;
    target.split = incoming.split;
    target.status = incoming.status;
    return;
  }
  target.date = earliestDate(target.date, incoming.date);
  if (
    (incoming.status === 'D' || incoming.status === 'A') &&
    ((target.status !== 'D' && target.status !== 'A') ||
      latestDate(target.split, incoming.split) === incoming.split)
  ) {
    target.status = incoming.status;
    target.split = latestDate(target.split, incoming.split);
  }
}

function resolveFamilyPair(
  fam: HubFamily,
  peopleById: Map<string, HubPerson>,
): { father: string; mother: string } {
  const p1 = fam.partner1Id ? peopleById.get(fam.partner1Id) : undefined;
  const p2 = fam.partner2Id ? peopleById.get(fam.partner2Id) : undefined;
  if (p1 && p2) {
    if (p1.sex === 'M' && p2.sex !== 'M') return { father: p1.id, mother: p2.id };
    if (p1.sex === 'F' && p2.sex !== 'F') return { father: p2.id, mother: p1.id };
    if (p2.sex === 'M' && p1.sex !== 'M') return { father: p2.id, mother: p1.id };
    return { father: p1.id, mother: p2.id };
  }
  if (p1) return p1.sex === 'F' ? { father: '', mother: p1.id } : { father: p1.id, mother: '' };
  if (p2) return p2.sex === 'M' ? { father: p2.id, mother: '' } : { father: '', mother: p2.id };
  return { father: '', mother: '' };
}

function buildNameParts(hp: HubPerson): CftNameParts {
  const given = hp.primaryName.given?.trim() ?? '';
  const surname = hp.primaryName.surname?.trim() ?? '';
  const prefix = hp.primaryName.prefix?.trim() ?? '';
  if (given || surname) {
    return [given, surname, surname ? [[prefix, surname, '']] : []];
  }
  const cleaned = (hp.primaryName.full ?? '').replace(/\//g, ' ').replace(/\s+/g, ' ').trim();
  const tokens = cleaned.split(' ').filter(Boolean);
  if (tokens.length <= 1) return [cleaned, '', []];
  const g = tokens.slice(0, -1).join(' ');
  const s = tokens[tokens.length - 1]!;
  return [g, s, [[prefix, s, '']]];
}

export function hubToCftPeople(hub: HubData): Map<string, CftPerson> {
  const peopleById = new Map<string, HubPerson>(hub.people.map((p) => [p.id, p]));
  const familiesById = new Map<string, HubFamily>(hub.families.map((f) => [f.id, f]));
  const eventsById = new Map<string, HubEvent>((hub.events ?? []).map((e) => [e.id, e]));

  const resolveEvent = (ref: string | HubEvent): HubEvent | undefined =>
    typeof ref === 'string' ? eventsById.get(ref) : ref;

  const familyPairs = new Map<
    string,
    { father: string; mother: string; union: Omit<CftMarriage, 'spouse'> }
  >();
  const childParents = new Map<string, Array<[string, string]>>();
  const hasDesc = new Set<string>();

  for (const fam of hub.families) {
    const pair = resolveFamilyPair(fam, peopleById);
    let marrDate: CftDate | null = null;
    let splitDate: CftDate | null = null;
    let hasMarriage = false;
    let splitStatus: 'D' | 'A' | null = null;

    for (const ref of fam.events) {
      const ev = resolveEvent(ref);
      if (!ev) continue;
      if (ev.type === 'MARR') {
        marrDate = earliestDate(marrDate, simpleDateToCft(ev.date));
        hasMarriage = true;
      } else if (ev.type === 'DIV' || ev.type === 'ANUL') {
        const cand = simpleDateToCft(ev.date);
        if (!splitStatus || latestDate(splitDate, cand) === cand) {
          splitDate = latestDate(splitDate, cand);
          splitStatus = ev.type === 'ANUL' ? 'A' : 'D';
        }
      }
    }

    // In GEDCOM, a couple family with both partners and no explicit unmarried marker is usually married
    // Only mark status='M' when MARR exists (or split exists), otherwise 'O' (unmarried/unrecorded)
    // Wait: if neither MARR nor DIV exists, CFT treats status='O' (no wedding ring drawn, couple still shown!)
    const status: UnionStatus = splitStatus ?? (hasMarriage ? 'M' : 'O');
    familyPairs.set(fam.id, {
      ...pair,
      union: { date: marrDate, split: splitDate, status },
    });

    for (const cid of fam.childIds) {
      if (pair.father) hasDesc.add(pair.father);
      if (pair.mother) hasDesc.add(pair.mother);
      if (pair.father || pair.mother) {
        const list = childParents.get(cid);
        if (list) list.push([pair.father, pair.mother]);
        else childParents.set(cid, [[pair.father, pair.mother]]);
      }
    }
  }

  const out = new Map<string, CftPerson>();

  for (const hp of hub.people) {
    const events = hp.events.map(resolveEvent).filter((e): e is HubEvent => Boolean(e));

    // Vital birth + fallback
    const birthPrimary = events.find((e) => e.type === 'BIRT');
    const birthFallback = events.find(
      (e) => BIRTH_FALLBACKS.has(e.type) && simpleDateToCft(e.date),
    );
    let birthDate = simpleDateToCft(birthPrimary?.date);
    if (!birthDate && birthFallback) {
      birthDate = simpleDateToCft(birthFallback.date, true);
    }

    // Vital death + fallback
    const deathPrimary = events.find((e) => e.type === 'DEAT');
    const deathFallback = events.find((e) => DEATH_FALLBACKS.has(e.type));
    const hasDeathEvent = Boolean(deathPrimary || deathFallback);
    let deathDate = simpleDateToCft(deathPrimary?.date);
    if (!deathDate && deathFallback) {
      deathDate = simpleDateToCft(deathFallback.date, true);
    }

    // Personal life events for child survival heuristic
    const lifeEvents: CftDate[] = [];
    for (const ev of events) {
      if (!LIFE_EVENT_TYPES.has(ev.type)) continue;
      const d = simpleDateToCft(ev.date);
      if (d) lifeEvents.push(d);
    }

    // Parent couples in recorded order
    const parentPairs: Array<[string, string]> = [];
    for (const fid of hp.parentFamilyIds) {
      const fp = familyPairs.get(fid);
      if (fp && (fp.father || fp.mother)) {
        parentPairs.push([fp.father, fp.mother]);
      }
    }
    for (const pair of childParents.get(hp.id) ?? []) {
      if (!parentPairs.some(([f, m]) => f === pair[0] && m === pair[1])) {
        parentPairs.push(pair);
      }
    }
    const completeParent = parentPairs.find(([f, m]) => f && m && f !== m);

    // Marriages (deduplicated per partner)
    const marriages: CftMarriage[] = [];
    for (const fid of hp.spouseFamilyIds) {
      const fp = familyPairs.get(fid);
      if (!fp) continue;
      const partner = fp.father === hp.id ? fp.mother : fp.mother === hp.id ? fp.father : '';
      if (!partner || partner === hp.id) continue;
      const m: CftMarriage = { spouse: partner, ...fp.union };
      const existing = marriages.find((x) => x.spouse === partner);
      if (existing) mergeUnions(existing, m);
      else marriages.push(m);
    }

    const sex: 'M' | 'F' | 'U' = hp.sex === 'M' || hp.sex === 'F' ? hp.sex : 'U';
    const fullName =
      hp.primaryName.full?.trim() ||
      [hp.primaryName.given, hp.primaryName.surname].filter(Boolean).join(' ').trim() ||
      hp.id;

    out.set(hp.id, {
      id: hp.id,
      name: fullName,
      nameParts: buildNameParts(hp),
      sex,
      birth: birthDate,
      death: deathDate,
      lifeEvents,
      alive: hasDeathEvent ? 'N' : 'Y',
      father: completeParent?.[0] ?? '',
      mother: completeParent?.[1] ?? '',
      biologicalParentPairs: parentPairs,
      hasBiologicalDescendants: hasDesc.has(hp.id),
      marriages,
    });
  }

  return out;
}

/**
 * Find all complete root couples available for `personId` (ordered by marriage date).
 * If the person has no complete marriage, falls back to their complete parents' couple,
 * or finally any complete couple in the loaded dataset so the canvas is never needlessly blank.
 */
export function resolveRootCouples(
  people: Map<string, CftPerson>,
  personId: string | null,
): CoupleChoice[] {
  const seen = new Set<string>();
  const makeChoice = (
    hid: string,
    mid: string,
    sortDate: CftDate | null,
    fromParents = false,
  ): CoupleChoice | null => {
    const h = people.get(hid);
    const w = people.get(mid);
    if (!h || !w || hid === mid) return null;
    const key = `${hid}|${mid}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const yr = sortDate?.year ? ` (${sortDate.year})` : '';
    return {
      key,
      husbandId: hid,
      wifeId: mid,
      label: `${h.name} / ${w.name}${yr}`,
      sortDate,
      fromParents,
    };
  };

  const active = personId ? people.get(personId) : undefined;
  const direct: CoupleChoice[] = [];

  if (active) {
    for (const m of active.marriages) {
      const spouse = people.get(m.spouse);
      if (!spouse) continue;
      // Put male left (h), female right (m)
      let hid = active.id;
      let mid = spouse.id;
      if (active.sex === 'F' && spouse.sex !== 'F') {
        hid = spouse.id;
        mid = active.id;
      } else if (spouse.sex === 'M' && active.sex !== 'M') {
        hid = spouse.id;
        mid = active.id;
      }
      const ch = makeChoice(hid, mid, m.date, false);
      if (ch) direct.push(ch);
    }
    direct.sort((a, b) => compareMarriageDates(a.sortDate, b.sortDate));
    if (direct.length > 0) return direct;

    // Fallback 1: active person's parents' complete couple
    if (active.father && active.mother) {
      const father = people.get(active.father);
      const marr = father?.marriages.find((x) => x.spouse === active.mother)?.date ?? null;
      const ch = makeChoice(active.father, active.mother, marr, true);
      if (ch) return [ch];
    }
  }

  // Fallback 2: find first complete couple in dataset (preferring youngest generation)
  const fallback: CoupleChoice[] = [];
  for (const p of people.values()) {
    for (const m of p.marriages) {
      const sp = people.get(m.spouse);
      if (!sp) continue;
      const hid = p.sex === 'F' && sp.sex !== 'F' ? sp.id : p.id;
      const mid = hid === p.id ? sp.id : p.id;
      const ch = makeChoice(hid, mid, m.date, false);
      if (ch) fallback.push(ch);
    }
  }
  fallback.sort((a, b) => compareMarriageDates(b.sortDate, a.sortDate));
  return fallback.slice(0, 1);
}
