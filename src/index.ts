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
  type OaksPluginCallbacks,
  type InitPayload,
  type OaksPluginContext,
  type SettingsValues,
  type ThemeMode,
} from '@oaksjs/plugin';
import { exportCftChart } from './export';
import { loadGraph } from './loader';
import { hubToCftPeople, makeIndividualRootChoice, resolveRootCouples } from './hub-adapter';
import { getCftStrings } from './i18n';
import { computeCft } from './preprocessing';
import { renderCftSvg, renderLegendSvg } from './renderer';
import {
  buildSchema,
  buildVisualOptions,
  DEFAULT_SETTINGS,
  resolveAncestorGenerations,
  resolveParentalFamilyOrder,
} from './schema';
import stylesCss from './styles.css';
import type { CftPayload, CftPerson, CoupleChoice } from './types';
import { ViewportController } from './viewport';

export function createCftPluginCallbacks(): OaksPluginCallbacks<'hub'> {
  let request: AbortController | null = null;
  let state: 'loading' | 'error' | 'ready' = 'loading';
  let partial = false;
  let notice: HTMLButtonElement;
  let ctxRef: OaksPluginContext<'hub'> | null = null;
  let locale = 'en';
  let theme: ThemeMode = 'light';
  let isEagerSource = false;
  let treeName = '';
  let rootPersonId: string | null = null;
  let selectedPersonId: string | null = null;
  let selectedCoupleKey: string | null = null;
  let settings: SettingsValues = { ...DEFAULT_SETTINGS };

  let rawHub: HubData | null = null;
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
    document.documentElement.style.colorScheme = theme;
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
    const name = personNames.get(selectedPersonId) || s.selected;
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

    const activeChoice =
      currentChoices.find((c) => c.key === selectedCoupleKey) ?? currentChoices[0];
    const hasMultiple = currentChoices.length > 1;
    const fromParents = Boolean(activeChoice.fromParents);

    if (!hasMultiple && !fromParents) {
      coupleBarEl.classList.remove('visible');
      return;
    }

    if (fromParents && rootPersonId) {
      const note = document.createElement('span');
      note.className = 'cft-couple-note';
      note.textContent = s.parentsCoupleNote(personNames.get(rootPersonId) || 'N.N.');
      coupleBarEl.appendChild(note);
    }

    if (hasMultiple) {
      const lbl = document.createElement('label');
      lbl.textContent = s.coupleLabel;
      const select = document.createElement('select');
      lbl.htmlFor = select.id = 'cft-union';
      for (const c of currentChoices) {
        const opt = document.createElement('option');
        opt.value = c.key;
        opt.textContent = c.label;
        if (c.key === activeChoice.key) opt.selected = true;
        select.appendChild(opt);
      }
      select.addEventListener('change', () => {
        selectedCoupleKey = select.value;
        if (isEagerSource) recomputeAndRender(true);
        else void reload();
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
      b.setAttribute('aria-label', title);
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
      if (el.hasAttribute('aria-pressed'))
        el.setAttribute('aria-pressed', String(pid === selectedPersonId));
      el.classList.toggle('cft-selected', Boolean(selectedPersonId && pid === selectedPersonId));
    }
  }

  /** Creates the plugin DOM shell and binds interactive event handlers once. */
  function ensureDom(): void {
    if (rootEl) return;
    const app =
      document.getElementById('app') ?? document.body.appendChild(document.createElement('div'));
    app.id = 'app';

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
    notice = document.createElement('button');
    notice.type = 'button';
    notice.className = 'cft-notice';
    notice.hidden = true;
    notice.onclick = () => {
      partial = false;
      notice.hidden = true;
    };
    rootEl.appendChild(notice);
    app.replaceChildren(rootEl);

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

    window.addEventListener('keydown', onEscape);
  }
  function onEscape(e: KeyboardEvent) {
    if (e.key === 'Escape' && legendOpen) {
      legendOpen = false;
      renderLegendModal();
    }
  }

  /** Re-renders only the SVG stage without re-running CFT preprocessing. */
  function renderSvgOnly(): void {
    if (!canvasWrapEl) return;
    const s = getCftStrings(locale);
    notice.hidden = !partial;
    notice.textContent = s.partial + ' ×';
    notice.title = s.btnClose;
    notice.setAttribute('aria-label', s.partial + ' ' + s.btnClose);
    if (state !== 'ready') {
      const box = document.createElement('div');
      box.className = 'cft-empty';
      box.setAttribute('role', 'status');
      box.textContent = state === 'loading' ? s.loading : s.loadError;
      if (state === 'error') {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = s.retry;
        retry.onclick = () => void reload();
        box.append(retry);
      }
      canvasWrapEl.replaceChildren(box);
      return;
    }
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

    if (state !== 'ready') {
      renderSvgOnly();
      return;
    }
    const s = getCftStrings(locale);
    const individualRoot = Boolean(settings.enableSinglePersonRoots ?? false);
    const targetPerson = rootPersonId ?? selectedPersonId;
    currentChoices = resolveRootCouples(peopleMap, targetPerson, { individualRoot });
    if (
      individualRoot &&
      targetPerson &&
      currentChoices.length > 0 &&
      !currentChoices[0].individualOnly
    ) {
      const target = peopleMap.get(targetPerson);
      if (target) {
        currentChoices = [
          ...currentChoices,
          { ...makeIndividualRootChoice(target), label: s.rootModeIndividual },
        ];
      }
    }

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
      rootFamilyId: active.familyId ?? null,
      individualOnly: active.individualOnly,
      rootChildIds: active.rootChildIds ?? null,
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

  function getLoadOptions() {
    return {
      parentalFamilyOrder: resolveParentalFamilyOrder(settings),
      individualRoot: Boolean(settings.enableSinglePersonRoots ?? false),
    };
  }

  async function reload(): Promise<void> {
    if (!ctxRef) return;
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    state = 'loading';
    currentPayload = null;
    currentChoices = [];
    partial = false;
    rawHub = null;
    peopleMap.clear();
    personNames.clear();
    updateCoupleBar();
    updateSelectionPill();
    recomputeAndRender(false);
    try {
      const result = await loadGraph(
        ctxRef,
        rootPersonId ?? selectedPersonId,
        selectedCoupleKey,
        resolveAncestorGenerations(settings) + 2,
        signal,
        getLoadOptions(),
      );
      if (signal.aborted) return;
      rawHub = result.hub;
      peopleMap = result.people;
      partial = result.partial;
      personNames = new Map([...peopleMap].map(([id, p]) => [id, p.name]));
      state = 'ready';
      recomputeAndRender(true);
    } catch {
      if (signal.aborted) return;
      request?.abort();
      state = 'error';
      partial = false;
      currentPayload = null;
      renderSvgOnly();
    }
  }
  return {
    onInit(init: InitPayload, ctx) {
      ctxRef = ctx;
      locale = init.locale;
      theme = init.theme;
      isEagerSource = Boolean(init.sourceInfo?.isEager);
      treeName = init.sourceInfo?.label ?? '';
      rootPersonId = init.rootPersonId;
      selectedPersonId = init.selectedPersonId;
      settings = { ...DEFAULT_SETTINGS, ...init.settings };

      void reload();

      return {
        settingsSchema: buildSchema(locale),
        supportedExports: ['svg', 'png', 'print-html'] satisfies ExportFormat[],
      };
    },

    onRootPersonChange(personId) {
      rootPersonId = personId;
      selectedCoupleKey = null;
      if (!isEagerSource || state !== 'ready') void reload();
      else recomputeAndRender(true);
    },

    onSelectedPersonChange(personId) {
      selectedPersonId = personId;
      updateSelectionInDom();
      updateSelectionPill();
    },

    onSettingsChange(next) {
      const prevGens = resolveAncestorGenerations(settings);
      const prevOrder = resolveParentalFamilyOrder(settings);
      const prevSingle = Boolean(settings.enableSinglePersonRoots ?? false);
      settings = { ...DEFAULT_SETTINGS, ...next };
      const nextGens = resolveAncestorGenerations(settings);
      const nextOrder = resolveParentalFamilyOrder(settings);
      const nextSingle = Boolean(settings.enableSinglePersonRoots ?? false);
      if (
        prevSingle &&
        !nextSingle &&
        selectedCoupleKey &&
        (selectedCoupleKey.startsWith('individual:') || selectedCoupleKey.startsWith('fam:'))
      ) {
        selectedCoupleKey = null;
      }
      if (
        !isEagerSource &&
        (nextGens > prevGens || nextOrder !== prevOrder || (nextSingle && !prevSingle))
      ) {
        void reload();
        return;
      }
      if (nextOrder !== prevOrder && rawHub) {
        peopleMap = hubToCftPeople(rawHub, getLoadOptions());
        personNames = new Map([...peopleMap].map(([id, p]) => [id, p.name]));
      }
      recomputeAndRender(
        nextGens !== prevGens || nextOrder !== prevOrder || nextSingle !== prevSingle,
      );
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
      request?.abort();
      ctxRef = null;
      window.removeEventListener('keydown', onEscape);
      rootEl?.remove();
      document.getElementById('cft-plugin-style')?.remove();
      rawHub = null;
      currentPayload = null;
      viewport?.dispose();
      viewport = null;
    },

    async onExport(format, options) {
      if (state !== 'ready') {
        const s = getCftStrings(locale);
        throw new Error(state === 'loading' ? s.loading : s.loadError);
      }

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
  };
}
createPlugin<'hub'>(createCftPluginCallbacks());
