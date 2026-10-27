import { describe, it, expect } from 'vitest';
import { scan, decide, probeColorDepth } from '../src/probe/termprobe';
import { createFakeRuntime } from '../src/runtime/fake';
import { SCENARIOS, runScenario } from '../src/testing/scenarios';
import { createViews } from '../src/views/all';

describe('termprobe', () => {
  it('silence means 16 colors', () => {
    const r = decide(scan(''), 400);
    expect(r.depth).toBe('16');
  });
  it('CTerm 1.x answering DA is truecolor; CTDA attribute 4 is sixel', () => {
    const s = scan('\x1b[=67;84;101;114;109;1;332c\x1b[<0;2;4;7c');
    const r = decide(s, 400);
    expect(r.depth).toBe('true');
    expect(r.sixel).toBe(true);
    expect(r.cterm).toBe('1.332');
  });
  it('the DECRQSS echo outranks the terminal name', () => {
    const s = scan('\x1bP>|kitty 0.31\x1b\\\x1bP1$r0;38;5;23m\x1b\\\x1b[?62;4c');
    expect(decide(s, 400).depth).toBe('256');
    const s2 = scan('\x1bP>|NetRunner\x1b\\\x1bP1$r0;38;2;1;2;3m\x1b\\');
    expect(decide(s2, 400).depth).toBe('true');
  });
  it('an unlisted XTVERSION answer is 256; a known one is true; sixel geometry is true', () => {
    expect(decide(scan('\x1bP>|SomethingElse 1.0\x1b\\'), 400).depth).toBe('256');
    expect(decide(scan('\x1bP>|iTerm2 3.5\x1b\\'), 400).depth).toBe('true');
    expect(decide(scan('\x1b[?2;0;800;600S'), 400).depth).toBe('true');
    expect(decide(scan('\x1bP>|XTerm(380)\x1b\\'), 400).depth).toBe('true');
  });
  it('keystrokes typed during the probe survive as leftovers', () => {
    const s = scan('ab\x1b[?62;4cc');
    expect(s.leftover).toBe('abc');
  });
  it('runs through the terminal and ungets leftovers', () => {
    const rt = createFakeRuntime();
    rt.term.pending = 'x\x1b[=67;84;101;114;109;1;332c';
    const r = probeColorDepth(rt.term, 200, () => rt.clock.now());
    expect(r.depth).toBe('true');
    expect(rt.term.pending).toBe('x');
  });
});

describe('link re-probe', () => {
  it('drops the tier on lag and climbs back after good readings', () => {
    const view = createViews()[0]!;
    const out = runScenario({ view, tier: 'full', depth: '16', scenario: SCENARIOS[2]!, cfg: { tier: null, linkProbeIntervalS: 1 } });
    expect(out.problems).toEqual([]);
    expect(out.rt.link.trips).toBeGreaterThan(0);
  });
  it('one slow round trip is a spike and changes nothing', () => {
    const view = createViews()[0]!;
    const spike = runScenario({ view, tier: 'full', depth: '16', scenario: SCENARIOS[2]!, cfg: { tier: null, linkProbeIntervalS: 1 }, setup: (rt) => {
      const link = rt.link;
      link.roundTrip = () => { link.trips++; return link.trips === 1 ? 2000 : 30; };
    } });
    expect(spike.problems).toEqual([]);
    expect(spike.res.tier).toBe('full');
    expect(spike.rt.link.trips).toBeGreaterThan(2);
  });
  it('two slow round trips land on the lite tier; two unanswered ones on static', () => {
    const view = createViews()[0]!;
    // 400 ms behind on the full tier, twice; fine once the lite tier eases the link
    const slow = runScenario({ view, tier: 'full', depth: '16', scenario: SCENARIOS[2]!, cfg: { tier: null, linkProbeIntervalS: 1 }, setup: (rt) => {
      const link = rt.link;
      link.roundTrip = () => { link.trips++; return link.trips <= 2 ? 400 : 30; };
    } });
    expect(slow.problems).toEqual([]);
    expect(slow.res.tier).toBe('lite');
    const dead = runScenario({ view, tier: 'full', depth: '16', scenario: SCENARIOS[2]!, cfg: { tier: null, linkProbeIntervalS: 1 }, setup: (rt) => { rt.link.lagMs = null; } });
    expect(dead.problems).toEqual([]);
    expect(dead.res.tier).toBe('static');
  });
});

describe('terminal type as a color signal', () => {
  it('lifts a terminal that answers only DA1 by the type it negotiated', () => {
    const rt = createFakeRuntime();
    rt.term.pending = '\x1b[?1;2c';
    rt.term.name = 'xterm-256color';
    const r = probeColorDepth(rt.term, 200, () => rt.clock.now());
    expect(r.depth).toBe('256');
    expect(r.reason).toContain('xterm-256color');
    rt.term.pending = '\x1b[?1;2c'; rt.term.name = 'VT100';
    expect(probeColorDepth(rt.term, 200, () => rt.clock.now()).depth).toBe('16');
    rt.term.pending = '\x1b[?1;2c'; rt.term.name = 'xterm-direct';
    expect(probeColorDepth(rt.term, 200, () => rt.clock.now()).depth).toBe('true');
  });
  it('a byte-stream answer outranks the type', () => {
    const s = scan('\x1bP1$r0;38;5;23m\x1b\\');
    s.typeName = 'xterm-direct';
    expect(decide(s, 400).depth).toBe('256');
  });
  it('the burst conceals its own text and never resets attributes mid-way', () => {
    const rt = createFakeRuntime();
    probeColorDepth(rt.term, 50, () => rt.clock.now());
    const w = rt.term.out.join('');
    expect(w.indexOf('\x1b[0;8;30;40m')).toBeLessThan(w.indexOf('\x1bP$qm'));
    expect(w).not.toContain('\x1b[0m');
  });
});
