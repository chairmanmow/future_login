import { describe, it, expect } from 'vitest';
import { LoginCore } from '../src/core/login';
import { drawChrome } from '../src/chrome/chrome';
import { Grid } from '../src/render/grid';
import { createFakeRuntime } from '../src/runtime/fake';
import { selectView } from '../src/select/selector';
import { createViews } from '../src/views/all';
import { configFromIni } from '../src/config';
import { leetHandle, distance, wrap, maskEmail } from '../src/core/std';

function typeIn(core: LoginCore, s: string): void { for (const c of s) core.input(c); core.input('Enter'); }

describe('core', () => {
  it('sends "new" to signup without any lookup', () => {
    const rt = createFakeRuntime();
    rt.accounts.users.push({ number: 9, alias: 'New', email: '', disabled: false, isSysop: false, password: 'SSH' });
    const core = new LoginCore(rt);
    typeIn(core, 'New');
    expect(core.handoff).toBe('signup');
    expect(core.acct).toBeNull();
  });
  it('suggests a near miss and lets the caller take it', () => {
    const core = new LoginCore(createFakeRuntime());
    typeIn(core, 'nightowi');
    expect(core.panel?.id).toBe('notfound');
    expect(core.panel?.items[0]?.label).toBe('Yes, I am nightowl');
    core.input('Enter');
    expect(core.mode).toBe('password');
    expect(core.acct?.alias).toBe('nightowl');
  });
  it('escalates password misses into the help panel', () => {
    const core = new LoginCore(createFakeRuntime());
    typeIn(core, 'nightowl');
    typeIn(core, 'a'); expect(core.msg).toMatch(/case-sensitive/);
    typeIn(core, 'b'); expect(core.sel).toBe(core.barIndex('stuck'));
    typeIn(core, 'c'); expect(core.panel?.id).toBe('stuck');
  });
  it('resets by code and signs in with the new password', () => {
    const rt = createFakeRuntime();
    const core = new LoginCore(rt);
    typeIn(core, 'nightowl');
    core.openPanel('recover');
    core.input('Enter'); // send the code
    expect(core.panel?.id).toBe('code');
    const code = rt.mail.lastCode();
    expect(code).toMatch(/^\d{6}$/);
    typeIn(core, '000000');
    expect(core.panel?.note).toMatch(/match/);
    typeIn(core, code);
    expect(core.panel?.id).toBe('newpass');
    typeIn(core, 'moonlit'); typeIn(core, 'moonlit');
    expect(core.mode).toBe('success');
    expect(rt.accounts.loggedIn).toBe('nightowl');
    expect(rt.store.reset('nightowl')).toBeNull();
  });
  it('no email on file routes to the sysop with a prefilled message', () => {
    const core = new LoginCore(createFakeRuntime());
    typeIn(core, 'moth');
    core.openPanel('recover');
    expect(core.panel?.body[0]).toMatch(/no email on file/);
    core.input('Enter');
    expect(core.panel?.id).toBe('contact');
    expect(core.panel?.fields[2]?.value).toMatch(/reset the password for moth/);
  });
  it('rate limits sysop messages per IP', () => {
    const rt = createFakeRuntime();
    const core = new LoginCore(rt, { sysopMessagesPerHour: 1 });
    core.openPanel('contact');
    core.input('ArrowDown'); core.input('ArrowDown'); typeIn(core, 'hello');
    core.input('Enter'); // warned about no email
    core.input('Enter'); // sent anyway
    expect(core.panel?.id).toBe('sent');
    core.openPanel('contact');
    core.input('ArrowDown'); core.input('ArrowDown'); typeIn(core, 'again'); core.input('Enter'); core.input('Enter');
    expect(core.panel?.id).toBe('contact');
    expect(core.panel?.note).toMatch(/sent a few/);
  });
  it('Esc goes back, never hangs up', () => {
    const core = new LoginCore(createFakeRuntime());
    typeIn(core, 'nightowl');
    core.input('Escape');
    expect(core.mode).toBe('name');
    core.input('Escape');
    expect(core.handoff).toBeNull();
  });
  it('a disabled account gets its own panel', () => {
    const core = new LoginCore(createFakeRuntime());
    typeIn(core, 'ghost');
    expect(core.panel?.id).toBe('disabled');
  });
  it('nudges an idle first-time caller once', () => {
    const rt = createFakeRuntime();
    const core = new LoginCore(rt, { nudgeSeconds: 2 });
    rt.clock.t += 3000; core.tick();
    expect(core.panel?.id).toBe('nudge');
    core.closePanel(); rt.clock.t += 3000; core.tick();
    expect(core.panel).toBeNull();
  });
  it('never nudges a caller who has touched anything', () => {
    const rt = createFakeRuntime();
    const core = new LoginCore(rt, { nudgeSeconds: 2 });
    core.input('n'); core.input('Backspace');
    rt.clock.t += 60000; core.tick();
    expect(core.panel).toBeNull();
    const c2 = new LoginCore(rt, { nudgeSeconds: 2 });
    c2.clickBar(0);
    rt.clock.t += 60000; c2.tick();
    expect(c2.panel).toBeNull();
  });
  it('the nudge opens on Back to sign in, and signup from it asks first', () => {
    const rt = createFakeRuntime();
    const core = new LoginCore(rt, { nudgeSeconds: 2 });
    rt.clock.t += 3000; core.tick();
    expect(core.panel?.items[0]?.label).toBe('Back to sign in');
    core.input('Enter');
    expect(core.panel).toBeNull();
    core.clickBar(1); // New here
    expect(core.panel?.id).toBe('join');
    expect(core.handoff).toBeNull();
    core.input('Enter'); // No, back
    expect(core.panel).toBeNull();
    core.clickBar(1); core.input('ArrowDown'); core.input('Enter');
    expect(core.handoff).toBe('signup');
  });
});

describe('selector', () => {
  it('skips the last view and honors a forced one', () => {
    const views = createViews();
    const v = selectView({ views, tier: 'full', size: { cols: 80, rows: 24 }, lastView: null, forced: 'coldstart', weights: {}, rng: { next: () => 0.5 } });
    expect(v.id).toBe('coldstart');
  });
  it('skips the views already seen this call until every one has had a turn', () => {
    const views = createViews();
    const ids = views.map((v) => v.id);
    const inp = { views, tier: 'full' as const, size: { cols: 80, rows: 24 }, lastView: ids[0]!, forced: null, weights: {}, rng: { next: () => 0 } };
    expect(selectView({ ...inp, seen: [ids[0]!, ids[1]!] }).id).toBe(ids[2]);
    expect(selectView({ ...inp, seen: ids }).id).toBe(ids[1]);
  });
});

describe('config', () => {
  it('reads the ini keys with defaults', () => {
    const cfg = configFromIni('[future_login]\nallow_guest = true\nview = coldstart\nweight.vault = 3\ncolor = 256\nsysop_handle = zz\n');
    expect(cfg.core.allowGuest).toBe(true);
    expect(cfg.view).toBe('coldstart');
    expect(cfg.weights['vault']).toBe(3);
    expect(cfg.color).toBe('256');
    expect(cfg.core.sysopHandle).toBe('zz');
    expect(configFromIni('').core.maxTries).toBe(3);
    expect(configFromIni('').rotateSeconds).toBe(60);
    expect(configFromIni('[future_login]\nrotate_seconds = 0\n').rotateSeconds).toBe(0);
  });
  it('sound and depth3d are on for auto, blank and on; off only when told', () => {
    expect(configFromIni('[future_login]\nsound = auto\ndepth3d = auto\n').sound).toBe(true);
    expect(configFromIni('[future_login]\nsound = auto\ndepth3d = auto\n').depth3d).toBe(true);
    expect(configFromIni('[future_login]\nsound =\n').sound).toBe(true);
    expect(configFromIni('[future_login]\nsound = on\n').sound).toBe(true);
    expect(configFromIni('[future_login]\nsound = off\n').sound).toBe(false);
    expect(configFromIni('[future_login]\ndepth3d = no\n').depth3d).toBe(false);
    expect(configFromIni('[future_login]\nscene3d.text_depth = false\n').depth3d).toBe(false);
  });
});

describe('std', () => {
  it('helpers', () => {
    expect(leetHandle('HM Derdoc')).toBe('hm.d3rd0c');
    expect(distance('nightowi', 'nightowl')).toBe(1);
    expect(wrap('one two three four', 9)).toEqual(['one two', 'three', 'four']);
    expect(maskEmail('nightowl@example.net')).toBe('n******l@example.net');
  });
});

describe('the bar fits', () => {
  it('draws every item the arrows can reach, with sound, guest and a long handle', () => {
    const rt = createFakeRuntime();
    rt.accounts.guest = true;
    const core = new LoginCore(rt, { sysopHandle: 'ch41rm4nm0w', allowGuest: true });
    core.audio = { supported: () => true, muted: () => false, toggle: () => { /* nothing */ } };
    const n = core.bar().length;
    expect(n).toBe(8);
    const g = new Grid(80, 24);
    const st = { tier: 'full' as const, t: 5, blink: false, rng: () => 0, cursor: null };
    const hot = drawChrome(g, core, { fg: 7, bg: 0, title: 15, hiFg: 0, hiBg: 7, barFg: 15 }, st);
    const seen: { [i: number]: boolean } = {};
    for (let i = 0; i < hot.length; i++) if (hot[i]!.bar !== undefined) { expect(hot[i]!.x1).toBeLessThanOrEqual(80); seen[hot[i]!.bar as number] = true; }
    for (let i = 0; i < n; i++) expect(seen[i]).toBe(true);
    // every selection highlights something on the bar row
    for (let sel = 1; sel < n; sel++) {
      core.sel = sel;
      const g2 = new Grid(80, 24);
      drawChrome(g2, core, { fg: 7, bg: 0, title: 15, hiFg: 0, hiBg: 7, barFg: 15 }, st);
      let lit = 0;
      for (let x = 0; x < 80; x++) if (g2.cell(x, 23).bg === 7) lit++;
      expect(lit).toBeGreaterThan(2);
    }
  });
  it('the Delete key erases like Backspace', () => {
    const core = new LoginCore(createFakeRuntime());
    core.input('a'); core.input('b'); core.input('Delete');
    expect(core.field).toBe('a');
  });
});
