/*!
 * Contextual Family Trees (CFT) — OAKS v1 Plugin
 * Ported from jlmborges/ContextualFamilyTrees (Borges 2019, Information Visualization)
 * Copyright (C) 2019-2026 José Luís Cabral de Moura Borges
 * Licensed under GNU General Public License v3.0 or later (upgraded from GPL-2.0-or-later).
 */

/// <reference types="@oaksjs/plugin/assets" />

import {
  createPlugin,
  type ExportFormat,
  type HubData,
  type InitPayload,
  type OaksPluginContext,
  type SettingsValues,
  type ThemeMode,
} from '@oaksjs/plugin';
import { exportCftChart } from './export';
import { hubToCftPeople, mergeHubData, resolveRootCouples } from './hub-adapter';
import { getCftStrings } from './i18n';
import { computeCft } from './preprocessing';
import { renderCftSvg, renderLegendSvg } from './renderer';
import {
  buildSchema,
  buildVisualOptions,
  DEFAULT_SETTINGS,
  resolveAncestorGenerations,
} from './schema';
import stylesCss from './styles.css';
import type { CftPayload, CftPerson, CoupleChoice } from './types';
import { ViewportController } from './viewport';

let ctxRef: OaksPluginContext<'hub'> | null = null;
let locale = 'en';
let theme: ThemeMode = 'light';
let isEagerSource = false;
let treeName = '';
let rootPersonId: string | null = null;
let selectedPersonId: string | null = null;
let selectedCoupleKey: string | null = null;
let settings: SettingsValues = { ...DEFAULT_SETTINGS };

let peopleMap = new Map<string, CftPerson>();
let personNames = new Map<string, string>();
let currentChoices: CoupleChoice[] = [];
let currentPayload: CftPayload | null = null;
let legendOpen = false;

let rootEl: HTMLDivElement | null = null;
let stageEl: HTMLDivElement | null = null;
let canvasWrapEl: HTMLDivElement | null = null;
let toolbarEl: HTMLDivElement | null = null;
let coupleBarEl: HTMLDivElement | null = null;
let selectionPillEl: HTMLDivElement | null = null;
let legendModalEl: HTMLDivElement | null = null;
let viewport: ViewportController | null = null;

/** Injects plugin CSS once and updates the active theme attribute on `<html>`. */
function injectStyles(): void {
  document.documentElement.dataset.theme = theme;
  let styleEl = document.getElementById('cft-plugin-style') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'cft-plugin-style';
    styleEl.textContent = stylesCss;
    document.head.appendChild(styleEl);
  }
}

/** Updates the floating bottom-left selection pill with a quick re-root button. */
function updateSelectionPill(): void {
  if (!selectionPillEl) return;
  const s = getCftStrings(locale);
  if (!selectedPersonId || selectedPersonId === rootPersonId) {
    selectionPillEl.classList.remove('visible');
    selectionPillEl.innerHTML = '';
    return;
  }
  const name = personNames.get(selectedPersonId) || selectedPersonId;
  selectionPillEl.innerHTML = '';
  const span = document.createElement('span');
  span.textContent = name;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = s.btnFocusRoot;
  btn.addEventListener('click', () => {
    if (selectedPersonId && ctxRef) {
      ctxRef.setRootPerson(selectedPersonId);
    }
  });
  selectionPillEl.appendChild(span);
  selectionPillEl.appendChild(btn);
  selectionPillEl.classList.add('visible');
}

/** Updates the conditional couple switcher when a root person has multiple unions or falls back to parents. */
function updateCoupleBar(): void {
  if (!coupleBarEl) return;
  const s = getCftStrings(locale);
  coupleBarEl.innerHTML = '';

  if (currentChoices.length === 0) {
    coupleBarEl.classList.remove('visible');
    return;
  }

  const activeChoice = currentChoices.find((c) => c.key === selectedCoupleKey) ?? currentChoices[0];
  const hasMultiple = currentChoices.length > 1;
  const fromParents = Boolean(activeChoice.fromParents);

  if (!hasMultiple && !fromParents) {
    coupleBarEl.classList.remove('visible');
    return;
  }

  if (fromParents && rootPersonId) {
    const note = document.createElement('span');
    note.className = 'cft-couple-note';
    note.textContent = s.parentsCoupleNote(personNames.get(rootPersonId) || rootPersonId);
    coupleBarEl.appendChild(note);
  }

  if (hasMultiple) {
    const lbl = document.createElement('label');
    lbl.textContent = s.coupleLabel;
    const select = document.createElement('select');
    for (const c of currentChoices) {
      const opt = document.createElement('option');
      opt.value = c.key;
      opt.textContent = c.label;
      if (c.key === activeChoice.key) opt.selected = true;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      selectedCoupleKey = select.value;
      recomputeAndRender(true);
    });
    coupleBarEl.appendChild(lbl);
    coupleBarEl.appendChild(select);
  }

  coupleBarEl.classList.add('visible');
}

/** Renders or hides the graphical CFT Legend modal. */
function renderLegendModal(): void {
  if (!legendModalEl) return;
  const s = getCftStrings(locale);
  if (!legendOpen) {
    legendModalEl.classList.remove('open');
    legendModalEl.innerHTML = '';
    return;
  }
  const opts = buildVisualOptions(settings, theme);
  const legendSvg = renderLegendSvg(opts, s);
  legendModalEl.innerHTML = '';
  const dialog = document.createElement('div');
  dialog.className = 'cft-modal';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'cft-modal-close';
  closeBtn.textContent = s.btnClose;
  closeBtn.addEventListener('click', () => {
    legendOpen = false;
    renderLegendModal();
  });
  const body = document.createElement('div');
  body.innerHTML = legendSvg;
  dialog.appendChild(closeBtn);
  dialog.appendChild(body);
  legendModalEl.appendChild(dialog);
  legendModalEl.classList.add('open');
}

/** Renders the floating Legend and viewport zoom/fit toolbar. */
function updateToolbar(): void {
  if (!toolbarEl) return;
  const s = getCftStrings(locale);
  toolbarEl.innerHTML = '';

  const mkBtn = (label: string, title: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cft-btn';
    b.textContent = label;
    b.title = title;
    b.addEventListener('click', onClick);
    return b;
  };

  toolbarEl.appendChild(
    mkBtn(s.btnLegend, s.legendTitle, () => {
      legendOpen = !legendOpen;
      renderLegendModal();
    }),
  );

  const sep = document.createElement('span');
  sep.className = 'cft-btn-sep';
  toolbarEl.appendChild(sep);

  toolbarEl.appendChild(mkBtn('+', s.btnZoomIn, () => viewport?.zoomAt(1.25)));
  toolbarEl.appendChild(mkBtn('−', s.btnZoomOut, () => viewport?.zoomAt(0.8)));
  toolbarEl.appendChild(mkBtn(s.btnFit, s.btnFit, () => viewport?.fitToViewport()));
}

/** Finds the closest person ID from a pointer or keyboard event inside the SVG stage. */
function findTargetPerson(ev: Event): string | null {
  const el = (ev.target as Element | null)?.closest?.('[data-person-id]');
  return el?.getAttribute('data-person-id') ?? null;
}

/** Updates `.cft-selected` classes in place without replacing the SVG DOM (preserving dblclick). */
function updateSelectionInDom(): void {
  if (!canvasWrapEl) return;
  const targets = canvasWrapEl.querySelectorAll<SVGGElement>('[data-person-id]');
  for (const el of targets) {
    const pid = el.getAttribute('data-person-id');
    el.classList.toggle('cft-selected', Boolean(selectedPersonId && pid === selectedPersonId));
  }
}

/** Creates the plugin DOM shell and binds interactive event handlers once. */
function ensureDom(): void {
  if (rootEl) return;
  document.body.innerHTML = '';

  rootEl = document.createElement('div');
  rootEl.className = 'cft-root';

  stageEl = document.createElement('div');
  stageEl.className = 'cft-stage';

  canvasWrapEl = document.createElement('div');
  canvasWrapEl.className = 'cft-canvas-wrap';
  stageEl.appendChild(canvasWrapEl);

  coupleBarEl = document.createElement('div');
  coupleBarEl.className = 'cft-couple-bar';

  toolbarEl = document.createElement('div');
  toolbarEl.className = 'cft-toolbar';

  selectionPillEl = document.createElement('div');
  selectionPillEl.className = 'cft-selection-pill';

  legendModalEl = document.createElement('div');
  legendModalEl.className = 'cft-modal-backdrop';
  legendModalEl.addEventListener('click', (e) => {
    if (e.target === legendModalEl) {
      legendOpen = false;
      renderLegendModal();
    }
  });

  rootEl.appendChild(stageEl);
  rootEl.appendChild(coupleBarEl);
  rootEl.appendChild(toolbarEl);
  rootEl.appendChild(selectionPillEl);
  rootEl.appendChild(legendModalEl);
  document.body.appendChild(rootEl);

  viewport = new ViewportController(stageEl, canvasWrapEl);

  stageEl.addEventListener('click', (e) => {
    if (viewport?.wasDragged()) return;
    const pid = findTargetPerson(e);
    if (!pid) return;
    if (e.detail >= 2) return;
    selectedPersonId = pid;
    ctxRef?.selectPerson(pid);
    updateSelectionInDom();
    updateSelectionPill();
  });

  stageEl.addEventListener('dblclick', (e) => {
    if (viewport?.wasDragged()) return;
    const pid = findTargetPerson(e);
    if (pid) {
      ctxRef?.setRootPerson(pid);
    }
  });

  stageEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const pid = findTargetPerson(e);
    if (!pid) return;
    e.preventDefault();
    if (e.key === 'Enter') {
      ctxRef?.setRootPerson(pid);
    } else {
      selectedPersonId = pid;
      ctxRef?.selectPerson(pid);
      updateSelectionInDom();
      updateSelectionPill();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && legendOpen) {
      legendOpen = false;
      renderLegendModal();
    }
  });
}

/** Re-renders only the SVG stage without re-running CFT preprocessing. */
function renderSvgOnly(): void {
  if (!canvasWrapEl) return;
  const s = getCftStrings(locale);
  if (!currentPayload) {
    canvasWrapEl.innerHTML = `<div class="cft-empty">${s.noCoupleEmpty}</div>`;
    viewport?.clearTransform();
    return;
  }
  const opts = buildVisualOptions(settings, theme);
  const { svg, width, height } = renderCftSvg(currentPayload, opts, s, {
    selectedPersonId,
    personNames,
  });
  viewport?.setContentSize(width, height);
  canvasWrapEl.innerHTML = svg;
  if (viewport?.hasFitted()) {
    viewport.syncViewBox();
  }
}

/** Recomputes CFT couple layout from the loaded people map and redraws the view. */
function recomputeAndRender(refit: boolean): void {
  ensureDom();
  injectStyles();
  updateToolbar();

  const targetPerson = rootPersonId ?? selectedPersonId;
  currentChoices = resolveRootCouples(peopleMap, targetPerson);

  if (currentChoices.length === 0) {
    currentPayload = null;
    selectedCoupleKey = null;
    updateCoupleBar();
    renderSvgOnly();
    updateSelectionPill();
    return;
  }

  let active = currentChoices.find((c) => c.key === selectedCoupleKey);
  if (!active) {
    active = currentChoices[0];
    selectedCoupleKey = active.key;
  }

  const ancestorGens = resolveAncestorGenerations(settings);
  const visibleGens = ancestorGens + 1;
  const referenceYear = new Date().getFullYear();
  const opts = buildVisualOptions(settings, theme);
  const rows = computeCft(peopleMap, active.husbandId, active.wifeId, {
    generations: visibleGens + 1,
    referenceYear,
    maxAge: opts.maxAge,
  });

  currentPayload = {
    couples: rows,
    visibleGenerations: visibleGens,
    referenceYear,
    treeName,
  };

  updateCoupleBar();
  renderSvgOnly();
  updateSelectionPill();
  if (refit || !viewport?.hasFitted()) {
    viewport?.fitToViewport();
  }
  if (legendOpen) {
    renderLegendModal();
  }
}

/** Fetches the relevant Hub dataset (full for eager sources, bounded neighborhood for remote sources). */
async function loadPeopleData(ctx: OaksPluginContext<'hub'>, forceReload = false): Promise<void> {
  let hub: HubData;
  if (isEagerSource) {
    if (!forceReload && peopleMap.size > 0) return;
    const res = await ctx.getAll();
    hub = res.data;
  } else {
    const target = rootPersonId ?? selectedPersonId;
    if (!target) {
      peopleMap = new Map();
      personNames = new Map();
      return;
    }
    const ancGens = resolveAncestorGenerations(settings) + 2;
    const ancRes = await ctx.getAncestors({ personId: target, generations: ancGens });
    const anc = ancRes.data;
    const ids = anc.people.map((p) => p.id);
    if (ids.length > 0) {
      const neighborhoodRes = await ctx.getPeople({
        ids: ids.slice(0, 250),
        depth: 2,
        includeSpouses: true,
        includeChildren: true,
      });
      hub = mergeHubData(anc, neighborhoodRes.data);
    } else {
      hub = anc;
    }
  }

  peopleMap = hubToCftPeople(hub);
  personNames = new Map();
  for (const p of hub.people) {
    personNames.set(p.id, p.primaryName.full || p.id);
  }
}

createPlugin<'hub'>({
  async onInit(init: InitPayload, ctx) {
    ctxRef = ctx;
    locale = init.locale;
    theme = init.theme;
    isEagerSource = Boolean(init.sourceInfo?.isEager);
    treeName = init.sourceInfo?.label ?? '';
    rootPersonId = init.rootPersonId;
    selectedPersonId = init.selectedPersonId;
    settings = { ...settings, ...init.settings };

    await loadPeopleData(ctx, true);
    recomputeAndRender(true);

    return {
      settingsSchema: buildSchema(locale),
      supportedExports: ['svg', 'png', 'print-html'] satisfies ExportFormat[],
    };
  },

  async onRootPersonChange(personId, ctx) {
    rootPersonId = personId;
    selectedCoupleKey = null;
    if (!isEagerSource) {
      await loadPeopleData(ctx, true);
    }
    recomputeAndRender(true);
  },

  onSelectedPersonChange(personId) {
    selectedPersonId = personId;
    updateSelectionInDom();
    updateSelectionPill();
  },

  async onSettingsChange(next, ctx) {
    const prevGens = resolveAncestorGenerations(settings);
    settings = { ...settings, ...next };
    const nextGens = resolveAncestorGenerations(settings);
    if (!isEagerSource && nextGens > prevGens) {
      await loadPeopleData(ctx, true);
    }
    recomputeAndRender(nextGens !== prevGens);
  },

  onLocaleChange(nextLocale, ctx) {
    locale = nextLocale;
    ctx.setSettingsSchema(buildSchema(locale));
    recomputeAndRender(false);
  },

  onThemeChange(nextTheme) {
    theme = nextTheme;
    injectStyles();
    renderSvgOnly();
    if (legendOpen) renderLegendModal();
  },

  onDestroy() {
    viewport?.dispose();
    viewport = null;
  },

  async onExport(format, options) {
    return exportCftChart({
      format,
      options,
      payload: currentPayload,
      strings: getCftStrings(locale),
      theme,
      buildOptions: (targetTheme) => buildVisualOptions(settings, targetTheme),
      personNames,
    });
  },
});
