/**
 * dist/smoke.js: runs every scenario through every view, tier and color depth
 * on the fake runtime, under jsexec, so the ES5 bundle is proven on the real
 * engine before it ever sees a caller.
 */
import { SCENARIOS, runScenario } from './testing/scenarios';
import { createViews } from './views/all';
import { Tier, ColorDepth } from './runtime/types';

declare function writeln(s: string): void;

const TIERS: Tier[] = ['full', 'lite', 'static'];
const DEPTHS: ColorDepth[] = ['16', '256', 'true'];

let failures = 0, runs = 0;
const views = createViews();
for (let v = 0; v < views.length; v++) for (let t = 0; t < TIERS.length; t++) for (let d = 0; d < DEPTHS.length; d++) for (let s = 0; s < SCENARIOS.length; s++) {
  const view = views[v]!, tier = TIERS[t]!, depth = DEPTHS[d]!, sc = SCENARIOS[s]!;
  runs++;
  try {
    const out = runScenario({ view: view, tier: tier, depth: depth, scenario: sc });
    if (!out.ok) { failures++; writeln('FAIL ' + view.id + '/' + tier + '/' + depth + ' ' + sc.name + ': ' + out.problems.join('; ')); }
  } catch (e) {
    failures++;
    writeln('CRASH ' + view.id + '/' + tier + '/' + depth + ' ' + sc.name + ': ' + String(e));
  }
}
writeln('future-login smoke: ' + runs + ' runs, ' + failures + ' failures');
if (failures) exit(1);
