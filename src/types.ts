/**
 * Contextual Family Trees (CFT) — Data & Layout Types
 * Ported from jlmborges/ContextualFamilyTrees (Copyright (C) 2019-2026 José Luís Cabral de Moura Borges)
 * Licensed under GNU General Public License v3.0 or later (upgraded from GPL-2.0-or-later).
 */

export type DateQualifier =
  'exact' | 'before' | 'after' | 'about' | 'estimated' | 'calculated' | 'range';
export type CertaintyCode = 's' | 'n' | 'a' | 'd' | 'e' | 'c';
export type UnionStatus = 'M' | 'D' | 'A' | 'O';
export type ChildStatusCode = 'a' | 'g' | 'c' | 's' | 'm' | 'i' | 'n';
export type ParentalFamilyOrder = 'biological' | 'non_biological' | 'source';

export interface CftDate {
  year: number;
  month: number; // 0 if unknown, 1..12
  day: number; // 0 if unknown, 1..31
  endYear: number | null;
  qualifier: DateQualifier;
  sortValue: number;
}

export interface CftMarriage {
  spouse: string;
  date: CftDate | null;
  split: CftDate | null;
  status: UnionStatus;
}

export interface CftFamilyRecord {
  id: string;
  father: string;
  mother: string;
  date: CftDate | null;
  split: CftDate | null;
  status: UnionStatus;
  childIds: string[];
}

export interface CftParentRelationship {
  familyId: string;
  pair: [string, string];
  biological: boolean;
}

export type CftNameParts = [
  given: string,
  surname: string,
  surnames: Array<[prefix: string, surname: string, connector: string]>,
];

export interface CftPerson {
  id: string;
  name: string;
  nameParts: CftNameParts;
  sex: 'M' | 'F' | 'U';
  birth: CftDate | null;
  death: CftDate | null;
  lifeEvents: CftDate[];
  alive: 'Y' | 'N';
  father: string;
  mother: string;
  parentFamilyId: string | null;
  parentBiological: boolean;
  parentPairs: Array<[string, string]>;
  parentRelationships: CftParentRelationship[];
  hasDescendants: boolean;
  families: CftFamilyRecord[];
  marriages: CftMarriage[];
}

export interface CoupleRow {
  id: number; // 1-based binary slot
  ger: number; // 1-based internal generation
  cas: number | null;
  cas_c: CertaintyCode | null;
  cas_status: UnionStatus | null;
  cas_split: number | null;
  cas_split_c: CertaintyCode | null;
  individual_root?: boolean;
  individual_only?: boolean;

  id_h: string | null;
  nome_h: string | null;
  name_parts_h: CftNameParts | null;
  sex_h: 'M' | 'F' | 'U' | null;
  nasc_h: number | null;
  nasc_h_c: CertaintyCode | null;
  nasc_h_range?: [number, number] | null;
  last_h: number | null;
  last_h_c: CertaintyCode | null;
  last_h_range?: [number, number] | null;
  vivo_h: 'Y' | 'N' | null;
  pai_h: string | null;
  mae_h: string | null;
  parent_biological_h?: boolean;
  cas_order_h: number | null;
  cas_total_h: number;
  cas_before_h: number;
  family_before_h?: number;
  family_after_h?: number;

  id_m: string | null;
  nome_m: string | null;
  name_parts_m: CftNameParts | null;
  sex_m: 'M' | 'F' | 'U' | null;
  nasc_m: number | null;
  nasc_m_c: CertaintyCode | null;
  nasc_m_range?: [number, number] | null;
  last_m: number | null;
  last_m_c: CertaintyCode | null;
  last_m_range?: [number, number] | null;
  viva_m: 'Y' | 'N' | null;
  pai_m: string | null;
  mae_m: string | null;
  parent_biological_m?: boolean;
  cas_order_m: number | null;
  cas_total_m: number;
  cas_before_m: number;
  family_before_m?: number;
  family_after_m?: number;

  child_ids: string[];
  child_biological?: boolean[];
  filhos: number | null;
  genero: string | null;
  status: string | null;
}

export interface CoupleChoice {
  key: string;
  husbandId: string;
  wifeId: string;
  label: string;
  sortDate: CftDate | null;
  fromParents?: boolean;
  familyId?: string;
  individualOnly?: boolean;
  rootChildIds?: string[];
}

export interface CftVisualOptions {
  fontFactor: number;
  titleFontFactor: number;
  nameLength: number;
  lineFactor: number;
  arrowReturnClearance: number;
  arrowCurvature: number;
  longArrowCurvature: number;
  arrowheadFactor: number;
  ringAlpha: number;
  missingDotFactor: number;
  showTitle: boolean;
  showFooter: boolean;
  showDates: boolean;
  showAges: boolean;
  multipleMarriages: boolean;
  showIndividualRoot: boolean;
  parentalFamilyOrder: ParentalFamilyOrder;
  maxAge: number;
  autoCoupleSpan: boolean;
  coupleTimeSpan: number;
  maleColor: string;
  femaleColor: string;
  unknownColor: string;
  backgroundColor: string;
  inkColor: string;
  strokeColor: string;
}

export interface CftPayload {
  couples: CoupleRow[];
  visibleGenerations: number; // 2..7 (includes root gen 0 + ancestor gens 1..6)
  referenceYear: number;
  treeName: string;
}
