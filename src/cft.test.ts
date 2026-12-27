import { describe, expect, it, vi } from 'vitest';
import type { HubData, HubEvent, HubFamily, HubPerson, SimpleDate } from '@oaksjs/plugin';
import { hubToCftPeople, resolveRootCouples } from './hub-adapter';
import { getCftStrings, SUPPORTED_LOCALES } from './i18n';
import { loadGraph } from './loader';
import { computeCft, coupleKey } from './preprocessing';
import { DEFAULT_VISUAL_OPTIONS, renderCftSvg, renderLegendSvg } from './renderer';
import { ViewportController } from './viewport';

function mkEv(id: string, type: string, date?: SimpleDate): HubEvent {
  return { id, type, date };
}

function mkPerson(opts: {
  id: string;
  sex: 'M' | 'F' | 'U';
  given: string;
  surname: string;
  birth?: SimpleDate;
  death?: SimpleDate;
  parentFamilyIds?: string[];
  spouseFamilyIds?: string[];
}): HubPerson {
  const events: HubEvent[] = [];
  if (opts.birth) events.push(mkEv(`${opts.id}_B`, 'BIRT', opts.birth));
  if (opts.death) events.push(mkEv(`${opts.id}_D`, 'DEAT', opts.death));
  return {
    id: opts.id,
    sex: opts.sex,
    primaryName: {
      full: `${opts.given} ${opts.surname}`,
      given: opts.given,
      surname: opts.surname,
    },
    events,
    parentFamilyIds: opts.parentFamilyIds ?? [],
    spouseFamilyIds: opts.spouseFamilyIds ?? [],
    mediaIds: [],
  };
}

function mkFam(opts: {
  id: string;
  p1?: string;
  p2?: string;
  children?: string[];
  marr?: SimpleDate;
  div?: SimpleDate;
}): HubFamily {
  const events: HubEvent[] = [];
  if (opts.marr) events.push(mkEv(`${opts.id}_M`, 'MARR', opts.marr));
  if (opts.div) events.push(mkEv(`${opts.id}_DIV`, 'DIV', opts.div));
  return {
    id: opts.id,
    partner1Id: opts.p1,
    partner2Id: opts.p2,
    childIds: opts.children ?? [],
    events,
  };
}

function buildRichFamilyHub(): HubData {
  return {
    people: [
      mkPerson({
        id: 'I1',
        sex: 'M',
        given: 'John',
        surname: 'Smith',
        birth: { year: 1930, qualifier: 'exact' },
        death: { year: 2010, qualifier: 'exact' },
        parentFamilyIds: ['F_PAT'],
        spouseFamilyIds: ['F_PREV', 'F_ROOT'],
      }),
      mkPerson({
        id: 'I1_EX',
        sex: 'F',
        given: 'Clara',
        surname: 'Adams',
        birth: { year: 1931, qualifier: 'exact' },
        death: { year: 1953, qualifier: 'exact' },
        spouseFamilyIds: ['F_PREV'],
      }),
      mkPerson({
        id: 'I2',
        sex: 'F',
        given: 'Mary',
        surname: 'Jones',
        birth: { year: 1933, qualifier: 'exact' },
        death: { year: 2015, qualifier: 'exact' },
        parentFamilyIds: ['F_MAT'],
        spouseFamilyIds: ['F_ROOT'],
      }),
      // Children of F_ROOT covering statuses i, m, s, c, g
      mkPerson({
        id: 'C1',
        sex: 'M',
        given: 'Infant',
        surname: 'Smith',
        birth: { year: 1956, qualifier: 'exact' },
        death: { year: 1958, qualifier: 'exact' },
        parentFamilyIds: ['F_ROOT'],
      }),
      mkPerson({
        id: 'C2',
        sex: 'F',
        given: 'Minor',
        surname: 'Smith',
        birth: { year: 1958, qualifier: 'exact' },
        death: { year: 1970, qualifier: 'exact' },
        parentFamilyIds: ['F_ROOT'],
      }),
      mkPerson({
        id: 'C3',
        sex: 'M',
        given: 'Adult',
        surname: 'Smith',
        birth: { year: 1960, qualifier: 'exact' },
        death: { year: 2020, qualifier: 'exact' },
        parentFamilyIds: ['F_ROOT'],
      }),
      mkPerson({
        id: 'C4',
        sex: 'F',
        given: 'Partnered',
        surname: 'Smith',
        birth: { year: 1962, qualifier: 'exact' },
        parentFamilyIds: ['F_ROOT'],
        spouseFamilyIds: ['F_C4'],
      }),
      mkPerson({
        id: 'C4_SP',
        sex: 'M',
        given: 'Paul',
        surname: 'Green',
        birth: { year: 1961, qualifier: 'exact' },
        spouseFamilyIds: ['F_C4'],
      }),
      mkPerson({
        id: 'C5',
        sex: 'M',
        given: 'Parent',
        surname: 'Smith',
        birth: { year: 1965, qualifier: 'exact' },
        parentFamilyIds: ['F_ROOT'],
        spouseFamilyIds: ['F_C5'],
      }),
      mkPerson({
        id: 'C5_SP',
        sex: 'F',
        given: 'Eva',
        surname: 'White',
        birth: { year: 1966, qualifier: 'exact' },
        spouseFamilyIds: ['F_C5'],
      }),
      mkPerson({
        id: 'GC1',
        sex: 'F',
        given: 'Grandchild',
        surname: 'Smith',
        birth: { year: 1992, qualifier: 'exact' },
        parentFamilyIds: ['F_C5'],
      }),
      // Paternal grandparents
      mkPerson({
        id: 'P1',
        sex: 'M',
        given: 'Robert',
        surname: 'Smith',
        birth: { year: 1900, qualifier: 'about' },
        death: { year: 1975, qualifier: 'exact' },
        parentFamilyIds: ['F_SHARED_GGP'],
        spouseFamilyIds: ['F_PAT'],
      }),
      mkPerson({
        id: 'P2',
        sex: 'F',
        given: 'Anna',
        surname: 'Brown',
        birth: { year: 1904, qualifier: 'exact' },
        death: { year: 1988, qualifier: 'exact' },
        spouseFamilyIds: ['F_PAT'],
      }),
      mkPerson({
        id: 'SIB_N',
        sex: 'M',
        given: 'Lost',
        surname: 'Smith',
        birth: { year: 1928, qualifier: 'exact' }, // no death & born > 95y ago -> 'n'
        parentFamilyIds: ['F_PAT'],
      }),
      // Maternal grandparents (pedigree collapse: P3 shares F_SHARED_GGP with P1)
      mkPerson({
        id: 'P3',
        sex: 'M',
        given: 'Thomas',
        surname: 'Jones',
        birth: { year: 1902, qualifier: 'exact' },
        death: { year: 1978, qualifier: 'exact' },
        parentFamilyIds: ['F_SHARED_GGP'],
        spouseFamilyIds: ['F_MAT'],
      }),
      mkPerson({
        id: 'P4',
        sex: 'F',
        given: 'Helen',
        surname: 'Taylor',
        birth: { year: 1906, qualifier: 'exact' },
        death: { year: 1991, qualifier: 'exact' },
        spouseFamilyIds: ['F_MAT'],
      }),
      // Shared great-grandparents
      mkPerson({
        id: 'GG1',
        sex: 'M',
        given: 'Arthur',
        surname: 'Founder',
        birth: { year: 1870, qualifier: 'exact' },
        death: { year: 1945, qualifier: 'exact' },
        spouseFamilyIds: ['F_SHARED_GGP'],
      }),
      mkPerson({
        id: 'GG2',
        sex: 'F',
        given: 'Eleanor',
        surname: 'Founder',
        birth: { year: 1874, qualifier: 'exact' },
        death: { year: 1952, qualifier: 'exact' },
        spouseFamilyIds: ['F_SHARED_GGP'],
      }),
    ],
    families: [
      mkFam({ id: 'F_PREV', p1: 'I1', p2: 'I1_EX', marr: { year: 1951, qualifier: 'exact' } }),
      mkFam({
        id: 'F_ROOT',
        p1: 'I1',
        p2: 'I2',
        children: ['C1', 'C2', 'C3', 'C4', 'C5'],
        marr: { year: 1955, qualifier: 'exact' },
        div: { year: 1980, qualifier: 'exact' },
      }),
      mkFam({ id: 'F_C4', p1: 'C4_SP', p2: 'C4', marr: { year: 1988, qualifier: 'exact' } }),
      mkFam({
        id: 'F_C5',
        p1: 'C5',
        p2: 'C5_SP',
        children: ['GC1'],
        marr: { year: 1990, qualifier: 'exact' },
      }),
      mkFam({
        id: 'F_PAT',
        p1: 'P1',
        p2: 'P2',
        children: ['SIB_N', 'I1'],
        marr: { year: 1925, qualifier: 'exact' },
      }),
      mkFam({
        id: 'F_MAT',
        p1: 'P3',
        p2: 'P4',
        children: ['I2'],
        marr: { year: 1929, qualifier: 'exact' },
      }),
      mkFam({
        id: 'F_SHARED_GGP',
        p1: 'GG1',
        p2: 'GG2',
        children: ['P1', 'P3'],
        marr: { year: 1896, qualifier: 'exact' },
      }),
    ],
  };
}

describe('Contextual Family Trees (CFT)', () => {
  it('resolves root couples ordered by marriage date and falls back to parents for unmarried person', () => {
    const people = hubToCftPeople(buildRichFamilyHub());

    const johnCouples = resolveRootCouples(people, 'I1');
    expect(johnCouples).toHaveLength(2);
    expect(johnCouples[0].wifeId).toBe('I1_EX'); // 1951 first
    expect(johnCouples[1].wifeId).toBe('I2'); // 1955 second

    // Unmarried child C3 should fall back to parents' couple (I1 + I2)
    const fallback = resolveRootCouples(people, 'C3');
    expect(fallback).toHaveLength(1);
    expect(fallback[0].husbandId).toBe('I1');
    expect(fallback[0].wifeId).toBe('I2');
    expect(fallback[0].fromParents).toBe(true);
  });

  it('never substitutes unrelated unions and uses structured names', () => {
    const hub = buildRichFamilyHub();
    const person = mkPerson({ id: 'orphan', sex: 'U', given: '', surname: 'Smith' });
    person.primaryName.full = '';
    hub.people.push(person);
    const people = hubToCftPeople(hub);
    expect(people.get('orphan')?.name).toBe('Smith');
    for (const id of ['orphan', 'missing', null])
      expect(resolveRootCouples(people, id)).toEqual([]);
    expect(coupleKey('A|B', 'C')).not.toBe(coupleKey('A', 'B|C'));
  });
  it.each(['M', 'F', 'U'] as const)('keeps children when either %s partner is root', (sex) => {
    const hub = buildRichFamilyHub();
    for (const p of hub.people) if (['I1', 'I2'].includes(p.id)) p.sex = sex;
    const people = hubToCftPeople(hub);
    const child = people.get('C1')!;
    child.biologicalParentPairs.push(['I2', 'I1']);
    for (const id of ['I1', 'I2']) {
      const pair = resolveRootCouples(people, id).find((c) => c.key === coupleKey('I1', 'I2'))!;
      const root = computeCft(people, pair.husbandId, pair.wifeId, {
        generations: 4,
        referenceYear: 2026,
        maxAge: 95,
      })[0];
      expect(root.child_ids).toEqual(['C1', 'C2', 'C3', 'C4', 'C5']);
      expect(root.status).toBe('imscg');
    }
  });
  it('queries both sides of the chosen union and caps context seeds', async () => {
    const hub = buildRichFamilyHub();
    const getAncestors = vi.fn(async ({ personId }: { personId: string }) => ({
      data: {
        people: Array.from({ length: 251 }, (_, i) =>
          mkPerson({ id: personId + '-' + i, sex: 'U', given: '', surname: '' }),
        ),
        families: [],
      },
    }));
    const getPeople = vi.fn(async (_params: { ids: string[] }) => ({ data: hub }));
    const ctx = { init: {}, getPeople, getAncestors };
    for (const id of ['I2', 'I1_EX']) {
      const result = await loadGraph(
        ctx as never,
        'I1',
        coupleKey('I1', id),
        5,
        new AbortController().signal,
      );
      expect(result.partial).toBe(true);
      expect(result.people.has(id + '-250')).toBe(true);
      expect(result.people.has('I1-250')).toBe(true);
      expect(getPeople.mock.calls.at(-1)![0].ids).toHaveLength(250);
    }
    expect(getAncestors.mock.calls.map(([arg]) => arg.personId)).toEqual([
      'I1',
      'I2',
      'I1',
      'I1_EX',
    ]);
  });
  it('classifies all 7 child statuses, multiple marriages, divorce, and pedigree collapse', () => {
    const people = hubToCftPeople(buildRichFamilyHub());
    const rows = computeCft(people, 'I1', 'I2', {
      generations: 4,
      referenceYear: 2026,
      maxAge: 95,
    });

    // 2^4 - 1 = 15 binary slots
    expect(rows).toHaveLength(15);

    // Root couple (slot 1, index 0): I1 & I2
    const root = rows[0];
    expect(root.cas).toBe(1955);
    expect(root.cas_status).toBe('D');
    expect(root.cas_split).toBe(1980);
    expect(root.cas_total_h).toBe(2);
    expect(root.cas_before_h).toBe(1);
    expect(root.filhos).toBe(5);
    // Children sorted by birth: C1(i), C2(m), C3(s), C4(c), C5(g)
    expect(root.status).toBe('imscg');

    // Paternal parents (slot 2, index 1): P1 & P2 -> children SIB_N ('n'), I1 ('a')
    const pat = rows[1];
    expect(pat.id_h).toBe('P1');
    expect(pat.id_m).toBe('P2');
    expect(pat.nasc_h_c).toBe('e'); // about 1900 -> estimated
    expect(pat.status).toBe('na');

    // Pedigree collapse: both slot 4 (index 3, P1's parents) and slot 6 (index 5, P3's parents) are GG1 & GG2
    expect(rows[3].id_h).toBe('GG1');
    expect(rows[3].id_m).toBe('GG2');
    expect(rows[5].id_h).toBe('GG1');
    expect(rows[5].id_m).toBe('GG2');
  });

  it('renders valid SVG with deduplicated pedigree-collapse couple and Bézier connectors', () => {
    const people = hubToCftPeople(buildRichFamilyHub());
    const rows = computeCft(people, 'I1', 'I2', {
      generations: 5,
      referenceYear: 2026,
      maxAge: 95,
    });
    const strings = getCftStrings('en');
    const result = renderCftSvg(
      {
        couples: rows,
        visibleGenerations: 4,
        referenceYear: 2026,
        treeName: 'Test Tree',
      },
      DEFAULT_VISUAL_OPTIONS,
      strings,
      { selectedPersonId: 'I1', generatedOn: new Date('2026-01-01') },
    );

    expect(result.svg).toContain('<svg ');
    expect(result.title).toBe('CFT for John Smith and Mary Jones');
    expect(result.svg).not.toContain('>CFT for John Smith and Mary Jones<');
    expect(result.svg).not.toContain('Generated on 2026-01-01');
    const withChrome = renderCftSvg(
      {
        couples: rows,
        visibleGenerations: 4,
        referenceYear: 2026,
        treeName: 'Test Tree',
      },
      { ...DEFAULT_VISUAL_OPTIONS, showTitle: true, showFooter: true },
      strings,
      { selectedPersonId: 'I1', generatedOn: new Date('2026-01-01') },
    );
    expect(withChrome.svg).toContain('CFT for John Smith and Mary Jones');
    expect(withChrome.svg).toContain('Test Tree  |  Generated on 2026-01-01');
    // GG1 should only be drawn once as a person box despite appearing in two ancestor slots
    const gg1Boxes = result.svg.match(/class="cft-target" data-person-id="GG1"/g) ?? [];
    expect(gg1Boxes).toHaveLength(1);
    // Contains curved Bézier connector paths
    expect(result.svg).toContain(' C');
  });

  it('resolves all 15 locales with exact key and placeholder parity against English', () => {
    expect(SUPPORTED_LOCALES).toHaveLength(15);
    const en = getCftStrings('en');
    const enKeys = Object.keys(en).sort();

    for (const loc of SUPPORTED_LOCALES) {
      const strings = getCftStrings(loc);
      expect(Object.keys(strings).sort()).toEqual(enKeys);

      for (const key of enKeys as Array<keyof typeof en>) {
        expect(typeof strings[key]).toBe(typeof en[key]);
        if (typeof strings[key] === 'string') {
          expect((strings[key] as string).trim().length).toBeGreaterThan(0);
        }
      }

      const title = strings.titleFor('Alice', 'Bob');
      expect(title).toContain('Alice');
      expect(title).toContain('Bob');
      expect(strings.generatedOn('2026-12-27')).toContain('2026-12-27');
      expect(strings.parentsCoupleNote('Charlie')).toContain('Charlie');

      if (loc !== 'en') {
        expect(strings.legendTitle).not.toBe(en.legendTitle);
      }

      // Primary-subtag extraction handles region, script, encoding, case, and whitespace
      expect(getCftStrings(` ${loc.toUpperCase()}-XX_UTF.8@latin `)).toBe(strings);
    }

    expect(getCftStrings('de-DE')).toBe(getCftStrings('de'));
    expect(getCftStrings('pt_BR.UTF-8')).toBe(getCftStrings('pt'));
    expect(getCftStrings('zh-Hant')).toBe(en);
    expect(getCftStrings('')).toBe(en);
    expect(getCftStrings(undefined)).toBe(en);
    expect(getCftStrings('constructor')).toBe(en);
  });

  it('renders localized graphical legend SVG in all 15 locales', () => {
    for (const loc of SUPPORTED_LOCALES) {
      const strings = getCftStrings(loc);
      const legend = renderLegendSvg(DEFAULT_VISUAL_OPTIONS, strings);
      expect(legend).toContain('<svg ');
      expect(legend).toContain(strings.legendTitle);
      expect(legend).toContain(strings.stateAncestor);
    }
  });

  it('marks decorative overlays pointer-events="none" and person targets keyboard-focusable', () => {
    const people = hubToCftPeople(buildRichFamilyHub());
    const rows = computeCft(people, 'I1', 'I2', {
      generations: 4,
      referenceYear: 2026,
      maxAge: 95,
    });
    const result = renderCftSvg(
      {
        couples: rows,
        visibleGenerations: 3,
        referenceYear: 2026,
        treeName: 'Test Tree',
      },
      DEFAULT_VISUAL_OPTIONS,
      getCftStrings('en'),
      { selectedPersonId: 'I1' },
    );

    expect(result.svg).toContain(
      'class="cft-target cft-selected" data-person-id="I1" tabindex="0" role="button"',
    );
    expect(result.svg).toContain('role="region"');
    expect(result.svg).toContain('aria-pressed="true"');
    const art = renderCftSvg(
      { couples: rows, visibleGenerations: 3, referenceYear: 2026, treeName: 'Test' },
      DEFAULT_VISUAL_OPTIONS,
      getCftStrings('en'),
      { staticArt: true },
    );
    expect(art.svg).toContain('role="img"');
    expect(art.svg).not.toMatch(/tabindex|role="button"|aria-pressed/);
    expect(result.svg).toMatch(/<polyline [^>]*pointer-events="none"/);
    expect(result.svg).toMatch(/<circle [^>]*pointer-events="none"/);
  });

  it('defers setPointerCapture until drag threshold is crossed so clicks are not retargeted', () => {
    const stageListeners = new Map<string, Array<(e: unknown) => void>>();
    const windowListeners = new Map<string, Array<(e: unknown) => void>>();
    const setPointerCapture = vi.fn();
    const releasePointerCapture = vi.fn();
    const addClass = vi.fn();
    const removeClass = vi.fn();

    const origWindow = globalThis.window;
    const origResizeObserver = globalThis.ResizeObserver;
    const fakeWindow = {
      addEventListener: (type: string, fn: (e: unknown) => void) => {
        const list = windowListeners.get(type) ?? [];
        list.push(fn);
        windowListeners.set(type, list);
      },
      removeEventListener: vi.fn(),
    };
    let resize: () => void = () => {};
    class FakeResizeObserver {
      constructor(fn: () => void) {
        resize = fn;
      }
      observe() {}
      disconnect() {}
    }

    (globalThis as unknown as { window: unknown }).window = fakeWindow;
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;

    try {
      const stageEl = {
        clientWidth: 800,
        clientHeight: 600,
        classList: { add: addClass, remove: removeClass },
        setPointerCapture,
        releasePointerCapture,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
        addEventListener: (type: string, fn: (e: unknown) => void) => {
          const list = stageListeners.get(type) ?? [];
          list.push(fn);
          stageListeners.set(type, list);
        },
      } as unknown as HTMLDivElement;

      let viewBox = '';
      const canvasWrapEl = {
        querySelector: () => ({
          setAttribute: (_: string, v: string) => {
            viewBox = v;
          },
        }),
      } as unknown as HTMLDivElement;

      const dispatchStage = (type: string, ev: unknown) => {
        for (const fn of stageListeners.get(type) ?? []) fn(ev);
      };

      const vp = new ViewportController(stageEl, canvasWrapEl);

      const width = () => Number(viewBox.split(' ')[2]);
      vp.fitToViewport();
      Object.assign(stageEl, { clientWidth: 324 });
      resize();
      expect(width()).toBeCloseTo(1728);
      const fit = width();
      vp.zoomAt(0.8);
      expect(width()).toBeGreaterThan(fit);
      const manual = width();
      Object.assign(stageEl, { clientWidth: 648 });
      resize();
      expect(width()).toBeCloseTo(2 * manual);
      // Plain click (no drag): pointerdown -> small jitter (<= 4px) -> pointerup
      dispatchStage('pointerdown', { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
      dispatchStage('pointermove', { buttons: 1, pointerId: 1, clientX: 102, clientY: 101 });
      dispatchStage('pointerup', { pointerId: 1, clientX: 102, clientY: 101 });

      expect(setPointerCapture).not.toHaveBeenCalled();
      expect(releasePointerCapture).not.toHaveBeenCalled();
      expect(vp.wasDragged()).toBe(false);

      // Real drag (> 4px): pointerdown -> move 20px -> pointerup
      dispatchStage('pointerdown', { button: 0, pointerId: 2, clientX: 100, clientY: 100 });
      dispatchStage('pointermove', { buttons: 1, pointerId: 2, clientX: 120, clientY: 100 });
      expect(setPointerCapture).toHaveBeenCalledWith(2);
      expect(vp.wasDragged()).toBe(true);

      dispatchStage('pointerup', { pointerId: 2, clientX: 120, clientY: 100 });
      expect(releasePointerCapture).toHaveBeenCalledWith(2);

      vp.dispose();
    } finally {
      (globalThis as unknown as { window: unknown }).window = origWindow;
      (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = origResizeObserver;
    }
  });
});
