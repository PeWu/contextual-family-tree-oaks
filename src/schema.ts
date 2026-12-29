/**
 * Contextual Family Trees (CFT) — Settings Schema & Visual Options
 * Ported from jlmborges/ContextualFamilyTrees (Borges 2019, Information Visualization)
 * Copyright (C) 2019-2026 José Luís Cabral de Moura Borges
 * Licensed under GNU General Public License v3.0 or later.
 */

import type { SettingsSchema, SettingsValues, ThemeMode } from '@oaksjs/plugin';
import { getCftStrings } from './i18n';
import { DEFAULT_VISUAL_OPTIONS } from './renderer';
import {
  BACKGROUND_COLOR,
  FEMALE_COLOR,
  INK_COLOR,
  MALE_COLOR,
  STROKE_COLOR,
  UNKNOWN_COLOR,
} from './svg-painter';
import type { CftVisualOptions, ParentalFamilyOrder } from './types';

/** Default plugin settings values. */
export const DEFAULT_SETTINGS: SettingsValues = {
  ancestorGenerations: '3',
  maxAge: 95,
  autoCoupleSpan: true,
  coupleTimeSpan: 100,
  parentalFamilyOrder: 'biological',
  showTitle: false,
  showFooter: false,
  showDates: true,
  showAges: true,
  multipleMarriages: true,
  enableSinglePersonRoots: false,
  fontFactor: 1.0,
  lineFactor: 1.0,
  arrowCurvature: 1.0,
  nameLength: 7,
  maleColor: MALE_COLOR,
  femaleColor: FEMALE_COLOR,
  unknownColor: UNKNOWN_COLOR,
};

/** Clamps a numeric value to `[lo, hi]`, falling back to `lo` for non-finite inputs. */
export function clamp(v: number, lo: number, hi: number): number {
  return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo;
}

/** Resolves the configured ancestor generation count (1..6). */
export function resolveAncestorGenerations(settings: SettingsValues): number {
  return Math.round(clamp(Number(settings.ancestorGenerations ?? 3) || 3, 1, 6));
}

/** Resolves the configured parental family selection priority. */
export function resolveParentalFamilyOrder(settings: SettingsValues): ParentalFamilyOrder {
  const raw = settings.parentalFamilyOrder;
  return raw === 'non_biological' || raw === 'source' ? raw : 'biological';
}

/** Builds the localized OAKS host settings schema for Contextual Family Trees. */
export function buildSchema(locale: string): SettingsSchema {
  const s = getCftStrings(locale);
  return {
    sections: [
      {
        id: 'tree',
        title: s.secTree,
        fields: [
          {
            key: 'ancestorGenerations',
            type: 'select',
            label: s.fAncestorGens,
            options: [
              { value: '1', label: '1' },
              { value: '2', label: '2' },
              { value: '3', label: '3' },
              { value: '4', label: '4' },
              { value: '5', label: '5' },
              { value: '6', label: '6' },
            ],
            default: '3',
          },
          {
            key: 'maxAge',
            type: 'number',
            label: s.fMaxAge,
            min: 65,
            max: 130,
            step: 5,
            default: 95,
          },
          {
            key: 'autoCoupleSpan',
            type: 'boolean',
            label: s.fAutoSpan,
            default: true,
          },
          {
            key: 'coupleTimeSpan',
            type: 'number',
            label: s.fCoupleSpan,
            min: 100,
            max: 250,
            step: 10,
            default: 100,
          },
          {
            key: 'parentalFamilyOrder',
            type: 'select',
            label: s.fParentalFamilyOrder,
            options: [
              { value: 'biological', label: s.optOrderBiological },
              { value: 'non_biological', label: s.optOrderNonBiological },
              { value: 'source', label: s.optOrderSource },
            ],
            default: 'biological',
          },
        ],
      },
      {
        id: 'display',
        title: s.secDisplay,
        fields: [
          {
            key: 'showTitle',
            type: 'boolean',
            label: s.fShowTitle,
            default: false,
          },
          {
            key: 'showFooter',
            type: 'boolean',
            label: s.fShowFooter,
            default: false,
          },
          {
            key: 'showDates',
            type: 'boolean',
            label: s.fShowDates,
            default: true,
          },
          {
            key: 'showAges',
            type: 'boolean',
            label: s.fShowAges,
            default: true,
          },
          {
            key: 'multipleMarriages',
            type: 'boolean',
            label: s.fMultiMarriages,
            default: true,
          },
          {
            key: 'enableSinglePersonRoots',
            type: 'boolean',
            label: s.fEnableSingleRoots,
            default: false,
          },
          {
            key: 'fontFactor',
            type: 'number',
            label: s.fFontFactor,
            min: 0.5,
            max: 2.0,
            step: 0.1,
            default: 1.0,
          },
          {
            key: 'lineFactor',
            type: 'number',
            label: s.fLineFactor,
            min: 0.5,
            max: 3.0,
            step: 0.1,
            default: 1.0,
          },
          {
            key: 'arrowCurvature',
            type: 'number',
            label: s.fArrowCurvature,
            min: 0,
            max: 2.5,
            step: 0.1,
            default: 1.0,
          },
          {
            key: 'nameLength',
            type: 'number',
            label: s.fNameLength,
            min: 4,
            max: 30,
            step: 1,
            default: 7,
          },
        ],
      },
      {
        id: 'colors',
        title: s.secColors,
        fields: [
          {
            key: 'maleColor',
            type: 'color',
            label: s.fMaleColor,
            default: MALE_COLOR,
          },
          {
            key: 'femaleColor',
            type: 'color',
            label: s.fFemaleColor,
            default: FEMALE_COLOR,
          },
          {
            key: 'unknownColor',
            type: 'color',
            label: s.fUnknownColor,
            default: UNKNOWN_COLOR,
          },
        ],
      },
    ],
  };
}

/** Converts host settings and theme mode into SVG renderer visual options. */
export function buildVisualOptions(
  settings: SettingsValues,
  targetTheme: ThemeMode,
): CftVisualOptions {
  const isDark = targetTheme === 'dark';
  const rawMale = String(settings.maleColor || MALE_COLOR).toLowerCase();
  const rawFemale = String(settings.femaleColor || FEMALE_COLOR).toLowerCase();
  const rawUnknown = String(settings.unknownColor || UNKNOWN_COLOR).toLowerCase();
  const curvature = clamp(Number(settings.arrowCurvature ?? 1.0), 0, 2.5);

  return {
    ...DEFAULT_VISUAL_OPTIONS,
    fontFactor: clamp(Number(settings.fontFactor ?? 1.0), 0.5, 2.0),
    nameLength: Math.round(clamp(Number(settings.nameLength ?? 7), 4, 30)),
    lineFactor: clamp(Number(settings.lineFactor ?? 1.0), 0.5, 3.0),
    arrowCurvature: curvature,
    longArrowCurvature: curvature,
    showTitle: Boolean(settings.showTitle ?? false),
    showFooter: Boolean(settings.showFooter ?? false),
    showDates: Boolean(settings.showDates ?? true),
    showAges: Boolean(settings.showAges ?? true),
    multipleMarriages: Boolean(settings.multipleMarriages ?? true),
    showIndividualRoot: Boolean(settings.enableSinglePersonRoots ?? false),
    parentalFamilyOrder: resolveParentalFamilyOrder(settings),
    maxAge: Math.round(clamp(Number(settings.maxAge ?? 95), 65, 130)),
    autoCoupleSpan: Boolean(settings.autoCoupleSpan ?? true),
    coupleTimeSpan: Math.round(clamp(Number(settings.coupleTimeSpan ?? 100), 100, 250)),
    maleColor: isDark && rawMale === MALE_COLOR ? '#1e3a5f' : rawMale,
    femaleColor: isDark && rawFemale === FEMALE_COLOR ? '#5c2635' : rawFemale,
    unknownColor:
      isDark && (rawUnknown === UNKNOWN_COLOR || rawUnknown === '#ffffff') ? '#1e293b' : rawUnknown,
    backgroundColor: isDark ? '#0f172a' : BACKGROUND_COLOR,
    inkColor: isDark ? '#f1f5f9' : INK_COLOR,
    strokeColor: isDark ? '#94a3b8' : STROKE_COLOR,
  };
}
