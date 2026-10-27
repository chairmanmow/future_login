/**
 * Picks the view for this call: filter by tier, size and preferences, weighted
 * random, skipping the view this caller saw last. An ini `view=` pins one.
 */
import { View, Size } from '../views/view';
import { Tier, Rng } from '../runtime/types';

export interface SelectInput {
  views: View[];
  tier: Tier;
  size: Size;
  lastView: string | null;
  /** Views already shown this call: skipped until every eligible view has had a turn. */
  seen?: string[];
  forced: string | null;
  weights: { [id: string]: number };
  rng: Rng;
  /** Extra weight multiplier per view (e.g. 3D-heavy views for 3dBBS callers). */
  bonus?: { [id: string]: number };
}

export function eligible(views: View[], tier: Tier, size: Size): View[] {
  return views.filter((v) => v.tiers.indexOf(tier) >= 0 && v.minSize.cols <= size.cols && v.minSize.rows <= size.rows);
}

export function selectView(inp: SelectInput): View {
  const list = eligible(inp.views, inp.tier, inp.size);
  const fallback = inp.views[0] as View;
  if (!list.length) return fallback;
  if (inp.forced) {
    for (let i = 0; i < list.length; i++) if ((list[i] as View).id === inp.forced) return list[i] as View;
  }
  const seen = inp.seen || [];
  let pool = list.filter((v) => v.id !== inp.lastView && seen.indexOf(v.id) < 0);
  if (!pool.length) pool = list.filter((v) => v.id !== inp.lastView);
  if (!pool.length) pool = list;
  let total = 0;
  const w: number[] = [];
  for (let i = 0; i < pool.length; i++) {
    const v = pool[i] as View;
    let wt = inp.weights[v.id] !== undefined ? (inp.weights[v.id] as number) : v.weight;
    if (inp.bonus && inp.bonus[v.id]) wt *= inp.bonus[v.id] as number;
    if (wt < 0) wt = 0;
    w.push(wt); total += wt;
  }
  if (total <= 0) return pool[0] as View;
  let r = inp.rng.next() * total;
  for (let i = 0; i < pool.length; i++) { r -= w[i] as number; if (r < 0) return pool[i] as View; }
  return pool[pool.length - 1] as View;
}
