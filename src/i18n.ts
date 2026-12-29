/**
 * Contextual Family Trees (CFT) — Localization
 * Ported from jlmborges/ContextualFamilyTrees (GPL-3.0-or-later).
 */

import { bg } from './locales/bg';
import { cs } from './locales/cs';
import { de } from './locales/de';
import { en } from './locales/en';
import { es } from './locales/es';
import { fi } from './locales/fi';
import { fr } from './locales/fr';
import { hu } from './locales/hu';
import { it } from './locales/it';
import { nl } from './locales/nl';
import { pl } from './locales/pl';
import { pt } from './locales/pt';
import { ru } from './locales/ru';
import { sv } from './locales/sv';
import { uk } from './locales/uk';

export interface CftStrings {
  titleFor: (husband: string, wife: string) => string;
  titleForPerson: (person: string) => string;
  generatedOn: (date: string) => string;
  bornPrefix: string;
  diedPrefix: string;
  legendTitle: string;
  husband: string;
  wife: string;
  marriageRecorded: string;
  marriageDateKnown: string;
  divorceDateKnown: string;
  divorceRecorded: string;
  missingDates: string;
  previousMarriage: string;
  subsequentMarriage: string;
  male: string;
  female: string;
  unknownSex: string;
  children: string;
  stateNoNews: string;
  stateInfant: string;
  stateMinor: string;
  stateAdult: string;
  statePartner: string;
  stateDescendants: string;
  stateAncestor: string;
  legendNonBiological: string;
  footDotted: string;
  footPrefixes: string;
  footDashed: string;
  btnLegend: string;
  btnClose: string;
  btnFit: string;
  btnZoomIn: string;
  btnZoomOut: string;
  btnFocusRoot: string;
  coupleLabel: string;
  rootModeIndividual: string;
  parentsCoupleNote: (personName: string) => string;
  loading: string;
  retry: string;
  loadError: string;
  partial: string;
  selected: string;
  noCoupleEmpty: string;
  secTree: string;
  secDisplay: string;
  secColors: string;
  fAncestorGens: string;
  fMaxAge: string;
  fAutoSpan: string;
  fCoupleSpan: string;
  fParentalFamilyOrder: string;
  optOrderBiological: string;
  optOrderNonBiological: string;
  optOrderSource: string;
  fShowTitle: string;
  fShowFooter: string;
  fShowDates: string;
  fShowAges: string;
  fMultiMarriages: string;
  fEnableSingleRoots: string;
  fFontFactor: string;
  fLineFactor: string;
  fArrowCurvature: string;
  fNameLength: string;
  fMaleColor: string;
  fFemaleColor: string;
  fUnknownColor: string;
}

export const SUPPORTED_LOCALES = [
  'bg',
  'cs',
  'de',
  'en',
  'es',
  'fi',
  'fr',
  'hu',
  'it',
  'nl',
  'pl',
  'pt',
  'ru',
  'sv',
  'uk',
] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

const LOCALES: Record<SupportedLocale, CftStrings> = {
  bg,
  cs,
  de,
  en,
  es,
  fi,
  fr,
  hu,
  it,
  nl,
  pl,
  pt,
  ru,
  sv,
  uk,
};

export function getCftStrings(locale?: string): CftStrings {
  const primary =
    locale
      ?.trim()
      .split(/[-_.@]/)[0]
      ?.toLowerCase() ?? '';
  if (Object.prototype.hasOwnProperty.call(LOCALES, primary)) {
    return LOCALES[primary as SupportedLocale];
  }
  return en;
}
