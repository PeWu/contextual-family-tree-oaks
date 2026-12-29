/**
 * OAKS HubData -> CFT People & Complete Couple Adapter
 * Ported from jlmborges/ContextualFamilyTrees (cft_gramps_adapter.py)
 * Copyright (C) 2019-2026 José Luís Cabral de Moura Borges
 * Licensed under GNU General Public License v3.0 or later.
 */

import type { HubData, HubEvent, HubFamily, HubPerson, SimpleDate } from '@oaksjs/plugin';
import { coupleKey, compareMarriageDates } from './preprocessing.js';
import type {
  CftDate,
  CftFamilyRecord,
  CftMarriage,
  CftNameParts,
  CftParentRelationship,
  CftPerson,
  CoupleChoice,
  DateQualifier,
  ParentalFamilyOrder,
  UnionStatus,
} from './types.js';

export interface HubToCftOptions {
  parentalFamilyOrder?: ParentalFamilyOrder;
}

export interface ResolveRootOptions {
  individualRoot?: boolean;
  forceSingle?: boolean;
}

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

function classifyPedigree(pedigree: string | undefined): {
  biological: boolean;
  ineligible: boolean;
} {
  // In OAKS Hub, absent pedigree means untyped (e.g. standard GEDCOM without PEDI).
  // Treat untyped and 'birth' as biological; only explicit non-birth tags are hatched.
  if (!pedigree) return { biological: true, ineligible: false };
  const norm = pedigree.trim().toLowerCase();
  if (!norm || norm === 'birth') return { biological: true, ineligible: false };
  return {
    biological: false,
    ineligible: norm === 'sponsored' || norm === 'none',
  };
}

function samePair(a: [string, string], b: [string, string]): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

export function hubToCftPeople(
  hub: HubData,
  options: HubToCftOptions = {},
): Map<string, CftPerson> {
  const parentalOrder: ParentalFamilyOrder = options.parentalFamilyOrder ?? 'biological';
  const peopleById = new Map<string, HubPerson>(hub.people.map((p) => [p.id, p]));
  const eventsById = new Map<string, HubEvent>((hub.events ?? []).map((e) => [e.id, e]));

  const resolveEvent = (ref: string | HubEvent): HubEvent | undefined =>
    typeof ref === 'string' ? eventsById.get(ref) : ref;

  const familyPairs = new Map<
    string,
    { father: string; mother: string; union: Omit<CftMarriage, 'spouse'>; childIds: string[] }
  >();
  const childParents = new Map<string, Array<{ familyId: string; pair: [string, string] }>>();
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

    const status: UnionStatus = splitStatus ?? (hasMarriage ? 'M' : 'O');
    const childIds = [...new Set(fam.childIds)];
    familyPairs.set(fam.id, {
      ...pair,
      union: { date: marrDate, split: splitDate, status },
      childIds,
    });

    if ((pair.father || pair.mother) && pair.father !== pair.mother) {
      for (const cid of childIds) {
        if (pair.father) hasDesc.add(pair.father);
        if (pair.mother) hasDesc.add(pair.mother);
        const list = childParents.get(cid);
        const entry = { familyId: fam.id, pair: [pair.father, pair.mother] as [string, string] };
        if (list) list.push(entry);
        else childParents.set(cid, [entry]);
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

    // Parental families in recorded order, keeping pedigree classification per family.
    const pedigreeByFamily = new Map<string, string>();
    for (const link of hp.parentFamilyLinks ?? []) {
      if (!pedigreeByFamily.has(link.familyId)) {
        pedigreeByFamily.set(link.familyId, link.pedigree);
      }
    }

    interface ParentCandidate extends CftParentRelationship {
      ineligible: boolean;
    }
    const candidates: ParentCandidate[] = [];
    const seenFamilyIds = new Set<string>();
    const addCandidate = (familyId: string, pair: [string, string]) => {
      if (seenFamilyIds.has(familyId)) return;
      if (!(pair[0] || pair[1]) || pair[0] === pair[1]) return;
      seenFamilyIds.add(familyId);
      const { biological, ineligible } = classifyPedigree(pedigreeByFamily.get(familyId));
      candidates.push({ familyId, pair, biological, ineligible });
    };

    for (const fid of hp.parentFamilyIds) {
      const fp = familyPairs.get(fid);
      if (fp) addCandidate(fid, [fp.father, fp.mother]);
    }
    for (const entry of childParents.get(hp.id) ?? []) {
      addCandidate(entry.familyId, entry.pair);
    }

    const eligible = candidates.filter((c) => !c.ineligible);
    let selected: ParentCandidate | undefined;
    if (parentalOrder === 'biological') {
      selected = eligible.find((c) => c.biological) ?? eligible[0];
    } else if (parentalOrder === 'non_biological') {
      selected = eligible.find((c) => !c.biological) ?? eligible[0];
    } else {
      selected = eligible[0];
    }

    const parentPairs: Array<[string, string]> = [];
    for (const c of candidates) {
      if (!parentPairs.some((p) => samePair(p, c.pair))) {
        parentPairs.push(c.pair);
      }
    }
    const parentRelationships: CftParentRelationship[] = candidates.map(
      ({ familyId, pair, biological }) => ({ familyId, pair, biological }),
    );

    // Recorded families in source order (including single-parent families without partner)
    // and merged partner marriages for union geometry.
    const families: CftFamilyRecord[] = [];
    const seenSpouseFamilies = new Set<string>();
    const marriages: CftMarriage[] = [];
    for (const fid of hp.spouseFamilyIds) {
      if (seenSpouseFamilies.has(fid)) continue;
      seenSpouseFamilies.add(fid);
      const fp = familyPairs.get(fid);
      if (!fp || fp.father === fp.mother) continue;
      if (fp.father !== hp.id && fp.mother !== hp.id) continue;
      families.push({
        id: fid,
        father: fp.father,
        mother: fp.mother,
        ...fp.union,
        childIds: fp.childIds,
      });
      const partner = fp.father === hp.id ? fp.mother : fp.father;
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
      'N.N.';

    out.set(hp.id, {
      id: hp.id,
      name: fullName,
      nameParts: buildNameParts(hp),
      sex,
      birth: birthDate,
      death: deathDate,
      lifeEvents,
      alive: hasDeathEvent ? 'N' : 'Y',
      father: selected?.pair[0] ?? '',
      mother: selected?.pair[1] ?? '',
      parentFamilyId: selected?.familyId ?? null,
      parentBiological: selected?.biological ?? true,
      parentPairs,
      parentRelationships,
      hasDescendants: hasDesc.has(hp.id),
      families,
      marriages,
    });
  }

  return out;
}

function representativeFamilyId(person: CftPerson, hid: string, mid: string): string | undefined {
  const matches = person.families.filter(
    (f) => (f.father === hid && f.mother === mid) || (f.father === mid && f.mother === hid),
  );
  if (matches.length === 0) return undefined;
  matches.sort((a, b) => compareMarriageDates(a.date, b.date) || a.id.localeCompare(b.id));
  return matches[0].id;
}

/** Builds a synthetic standalone individual-root choice (no children shown). */
export function makeIndividualRootChoice(person: CftPerson): CoupleChoice {
  const isFemale = person.sex === 'F';
  return {
    key: `individual:${person.id}`,
    husbandId: isFemale ? '' : person.id,
    wifeId: isFemale ? person.id : '',
    label: person.name,
    sortDate: null,
    individualOnly: true,
    rootChildIds: [],
  };
}

/**
 * Find all eligible root choices available for `personId` (ordered by marriage date).
 * In default couple mode, falls back to the person's complete parents' couple.
 * When `individualRoot` is enabled, single-parent families and standalone individual
 * roots are also supported.
 */
export function resolveRootCouples(
  people: Map<string, CftPerson>,
  personId: string | null,
  options: ResolveRootOptions = {},
): CoupleChoice[] {
  const individualRoot = Boolean(options.individualRoot);
  const forceSingle = individualRoot && Boolean(options.forceSingle);
  const seen = new Set<string>();
  const makeChoice = (
    hid: string,
    mid: string,
    sortDate: CftDate | null,
    fromParents = false,
    familyId?: string,
  ): CoupleChoice | null => {
    const h = people.get(hid);
    const w = people.get(mid);
    if (!h || !w || hid === mid) return null;
    const key = coupleKey(hid, mid);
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
      familyId,
    };
  };

  const active = personId ? people.get(personId) : undefined;
  if (!active) return [];
  if (forceSingle) return [makeIndividualRootChoice(active)];

  const direct: CoupleChoice[] = [];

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
    const ch = makeChoice(hid, mid, m.date, false, representativeFamilyId(active, hid, mid));
    if (ch) direct.push(ch);
  }

  if (individualRoot) {
    for (const fam of active.families) {
      if (fam.father && fam.mother) continue;
      const isFather = fam.father === active.id;
      const key = `fam:${fam.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      direct.push({
        key,
        husbandId: isFather ? active.id : '',
        wifeId: isFather ? '' : active.id,
        label: active.name,
        sortDate: fam.date,
        familyId: fam.id,
        rootChildIds: [...fam.childIds],
      });
    }
  }

  direct.sort((a, b) => compareMarriageDates(a.sortDate, b.sortDate));
  if (direct.length > 0) return direct;

  if (individualRoot) {
    return [makeIndividualRootChoice(active)];
  }

  // Fallback 1: active person's parents' complete couple
  if (active.father && active.mother) {
    const father = people.get(active.father);
    const marr = father?.marriages.find((x) => x.spouse === active.mother)?.date ?? null;
    const ch = makeChoice(
      active.father,
      active.mother,
      marr,
      true,
      active.parentFamilyId ?? undefined,
    );
    if (ch) return [ch];
  }

  return [];
}
