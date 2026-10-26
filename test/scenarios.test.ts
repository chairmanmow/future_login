import { describe, it, expect } from 'vitest';
import { SCENARIOS, runScenario } from '../src/testing/scenarios';
import { createViews } from '../src/views/all';
import { Tier, ColorDepth } from '../src/runtime/types';

const TIERS: Tier[] = ['full', 'lite', 'static'];
const DEPTHS: ColorDepth[] = ['16', '256', 'true'];

describe('every caller through every view', () => {
  const views = createViews();
  for (const view of views) for (const tier of TIERS) for (const depth of DEPTHS) for (const sc of SCENARIOS) {
    it(`${view.id} ${tier} ${depth}: ${sc.name}`, () => {
      const out = runScenario({ view, tier, depth, scenario: sc });
      expect(out.problems).toEqual([]);
    });
  }
});

describe('screen sizes', () => {
  const views = createViews();
  for (const view of views) for (const size of [[80, 24], [80, 25], [100, 30], [132, 50], [240, 100]]) {
    it(`${view.id} at ${size[0]}x${size[1]}`, () => {
      const out = runScenario({ view, tier: 'full', depth: 'true', scenario: SCENARIOS[0]!, cols: size[0], rows: size[1] });
      expect(out.problems).toEqual([]);
      expect(out.res.size).toEqual({ cols: size[0], rows: size[1] });
    });
  }
});

describe('mouse', () => {
  it('clicking the New here bar item asks, then starts signup', () => {
    const view = createViews()[0]!;
    const out = runScenario({ view, tier: 'full', depth: '16', scenario: {
      name: 'click', expect: { handoff: 'signup' },
      script: (s) => { s.q(300, ' '); s.q(1500, '|m1|'); s.q(400, 'ArrowDown'); s.q(300, 'Enter'); },
    } });
    expect(out.problems).toEqual([]);
    // hotspots were registered for the bar
    expect(out.rt.term.clears).toBeGreaterThan(0);
  });
});
