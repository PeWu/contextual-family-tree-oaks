import type { HubData, OaksPluginContext } from '@oaksjs/plugin';
import {
  hubToCftPeople,
  mergeHubData,
  resolveRootCouples,
  type HubToCftOptions,
  type ResolveRootOptions,
} from './hub-adapter';
import type { CftPerson } from './types';

export interface LoadGraphOptions extends HubToCftOptions, ResolveRootOptions {}

/** Discover the union first: a spouse is not an ancestor of the requested person. */
export async function loadGraph(
  ctx: OaksPluginContext<'hub'>,
  target: string | null,
  key: string | null,
  generations: number,
  signal: AbortSignal,
  options: LoadGraphOptions = {},
): Promise<{ hub: HubData; people: Map<string, CftPerson>; partial: boolean }> {
  if (ctx.init.sourceInfo?.isEager) {
    const result = await ctx.getAll({ signal });
    return {
      hub: result.data,
      people: hubToCftPeople(result.data, options),
      partial: !result.complete,
    };
  }
  if (!target) {
    return { hub: { people: [], families: [], events: [] }, people: new Map(), partial: false };
  }
  const discovery = await ctx.getPeople(
    { ids: [target], depth: 1, includeParents: true, includeSpouses: true },
    { signal },
  );
  signal.throwIfAborted();
  let roots: string[];
  if (options.individualRoot && key === `individual:${target}`) {
    roots = [target];
  } else {
    const choices = resolveRootCouples(hubToCftPeople(discovery.data, options), target, options);
    const active = choices.find((c) => c.key === key) ?? choices[0];
    roots = (active ? [active.husbandId, active.wifeId] : [target]).filter(Boolean);
    if (roots.length === 0) roots = [target];
  }
  const branches = await Promise.all(
    roots.map((personId) => ctx.getAncestors({ personId, generations }, { signal })),
  );
  signal.throwIfAborted();
  const ancestry = mergeHubData(discovery.data, ...branches.map((r) => r.data));
  const ids = [...new Set([...roots, ...ancestry.people.map((p) => p.id)])].slice(0, 250);
  const context = await ctx.getPeople(
    { ids, depth: 2, includeSpouses: true, includeChildren: true },
    { signal },
  );
  signal.throwIfAborted();
  const hub = mergeHubData(ancestry, context.data);
  return { hub, people: hubToCftPeople(hub, options), partial: true };
}
