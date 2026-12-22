import type { CftPerson } from './types';
import type { OaksPluginContext } from '@oaksjs/plugin';
import { hubToCftPeople, mergeHubData, resolveRootCouples } from './hub-adapter';

/** Discover the union first: a spouse is not an ancestor of the requested person. */
export async function loadGraph(
  ctx: OaksPluginContext<'hub'>,
  target: string | null,
  key: string | null,
  generations: number,
  signal: AbortSignal,
) {
  if (ctx.init.sourceInfo?.isEager) {
    const result = await ctx.getAll({ signal });
    return { people: hubToCftPeople(result.data), partial: !result.complete };
  }
  if (!target) return { people: new Map<string, CftPerson>(), partial: false };
  const discovery = await ctx.getPeople(
    { ids: [target], depth: 1, includeParents: true, includeSpouses: true },
    { signal },
  );
  signal.throwIfAborted();
  const choices = resolveRootCouples(hubToCftPeople(discovery.data), target);
  const active = choices.find((c) => c.key === key) ?? choices[0];
  const roots = active ? [active.husbandId, active.wifeId] : [target];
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
  return { people: hubToCftPeople(mergeHubData(ancestry, context.data)), partial: true };
}
