import { describe, it, expect } from 'vitest';
import { wavHeader, wavSeconds, base64, tonesWire, ambientWav, silentWav, apcQueue, AMBIENT_KINDS } from '../src/audio/apc';

/** One copy of the bed appended to the ambient channel, without the loop flag. */
const QUEUE_BED = 'A;Queue;C=3;S=3\x1b\\';
function count(s: string, sub: string): number { let n = 0, at = 0; for (;;) { at = s.indexOf(sub, at); if (at < 0) return n; n++; at += sub.length; } }
import { detectSink, Player, parseCacheList, readCacheList, filesFor, SoundFile, bedName } from '../src/audio/player';
import { fxWav, FX_KINDS } from '../src/audio/fx';
import { TUNES, tuneWav, parseNotes, freqOf } from '../src/audio/tunes';
import { probe3d, depthTableWire, may3dbbs, supportsTextLayers } from '../src/probe/depth3d';
import { createFakeRuntime } from '../src/runtime/fake';
import { SCENARIOS, runScenario } from '../src/testing/scenarios';
import { createViews } from '../src/views/all';
import { LoginCore } from '../src/core/login';
import { runSession } from '../src/app';
import { defaultConfig } from '../src/config';

describe('apc audio builders', () => {
  it('writes a valid 8-bit mono RIFF header', () => {
    const h = wavHeader(100, 11025);
    expect(h.length).toBe(44);
    expect(h.substr(0, 4)).toBe('RIFF');
    expect(h.substr(8, 8)).toBe('WAVEfmt ');
    expect(h.charCodeAt(22)).toBe(1);   // channels
    expect(h.charCodeAt(24) | (h.charCodeAt(25) << 8)).toBe(11025);
    expect(h.charCodeAt(34)).toBe(8);   // bits
    expect(h.charCodeAt(40)).toBe(100);
  });
  it('base64 matches the standard encoding', () => {
    expect(base64('Man')).toBe('TWFu');
    expect(base64('Ma')).toBe('TWE=');
    expect(base64('M')).toBe('TQ==');
    expect(base64('\x00\xff\x10')).toBe('AP8Q');
  });
  it('tones flush then synth+queue each tone on channel 2', () => {
    const w = tonesWire([{ w: 'SQ', f: 440, ms: 50 }, { w: 'SIN', f: 880.4, ms: 100 }]);
    expect(w).toBe('\x1b_SyncTERM:A;Flush;C=2\x1b\\\x1b_SyncTERM:A;Synth;S=2;W=SQ;F=440;T=50\x1b\\\x1b_SyncTERM:A;Queue;C=2;S=2\x1b\\\x1b_SyncTERM:A;Synth;S=2;W=SIN;F=880;T=100\x1b\\\x1b_SyncTERM:A;Queue;C=2;S=2\x1b\\');
  });
  it('ambient loops are bounded 8-bit samples with faded ends', () => {
    let seed = 1; const rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >>> 8) / 0x800000; };
    const w = ambientWav('rain', 0.5, rng);
    expect(w.length).toBe(44 + Math.floor(11025 * 0.5));
    expect(w.charCodeAt(44)).toBe(128);
    for (let i = 44; i < w.length; i++) expect(w.charCodeAt(i)).toBeLessThanOrEqual(255);
    expect(silentWav().charCodeAt(60)).toBe(128);
    expect(apcQueue(3, 3, true)).toContain(';L');
  });
});

describe('sink detection', () => {
  it('a feature reply means a real sink; silence means none', () => {
    const rt = createFakeRuntime();
    rt.term.replies.push({ query: 'Q;libsndfile', reply: '\x1b[=7;100;1n' });
    expect(detectSink(rt.term, () => rt.clock.now())).toBe('syncterm');
    const rt2 = createFakeRuntime();
    expect(detectSink(rt2.term, () => rt2.clock.now())).toBe('none');
    expect(rt2.term.text()).toContain('fl-probe.wav');
  });
  it('a drain notify after the silent clip means an APC sink', () => {
    const rt = createFakeRuntime();
    rt.term.replies.push({ query: 'A;Queue;C=2;S=0', reply: '\x1b[=7;2;0n' });
    expect(detectSink(rt.term, () => rt.clock.now())).toBe('apc');
  });
  it('mute flushes and stops playing; unmute restarts the bed', () => {
    const rt = createFakeRuntime();
    const p = new Player(rt.term, 'syncterm', false, () => 0.5);
    p.ambient('rain');
    expect(rt.term.text()).toContain(bedName('rain'));
    rt.term.out.length = 0;
    p.setMuted(true);
    expect(rt.term.text()).toContain('A;Flush;C=3');
    p.play('key', [{ w: 'SQ', f: 440, ms: 10 }]);
    expect(rt.term.text()).not.toContain('Synth');
    rt.term.out.length = 0;
    p.setMuted(false);
    expect(rt.term.text()).toContain(QUEUE_BED);
    expect(rt.term.text()).not.toContain(';L\x1b');
    expect(rt.term.text()).not.toContain('C;S;' + bedName('rain'));   // uploaded once
  });
});

describe('synthesized fallbacks', () => {
  it('every bed and every startup effect renders as bounded 8-bit samples', () => {
    let seed = 7; const rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >>> 8) / 0x800000; };
    for (let k = 0; k < AMBIENT_KINDS.length; k++) {
      const w = ambientWav(AMBIENT_KINDS[k]!, 0.6, rng);
      expect(w.length).toBe(44 + Math.floor(11025 * 0.6));
      let lo = 255, hi = 0;
      for (let i = 44; i < w.length; i++) { const c = w.charCodeAt(i); if (c < lo) lo = c; if (c > hi) hi = c; }
      expect(hi).toBeGreaterThan(128);   // not silence
      expect(lo).toBeLessThan(128);
    }
    for (let k = 0; k < FX_KINDS.length; k++) {
      const w = fxWav(FX_KINDS[k]!, rng);
      expect(w.length).toBeGreaterThan(44 + 11025);
      expect(w.length).toBeLessThan(44 + 11025 * 4);
      let hi = 0;
      for (let i = 44; i < w.length; i++) if (w.charCodeAt(i) > hi) hi = w.charCodeAt(i);
      expect(hi).toBeGreaterThan(140);
    }
  });
  it('every tune parses, lines up on the bar and renders as a bounded loop of 6 to 16 seconds', () => {
    expect(freqOf('a4')).toBeCloseTo(440, 3);
    expect(freqOf('c#4')).toBeCloseTo(277.18, 1);
    expect(freqOf('bb3')).toBeCloseTo(233.08, 1);
    expect(parseNotes('c4/2 d4 r/4 k', 10).sixteenths).toBe(12);
    const rng = (() => { let s = 3; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();
    for (const kind in TUNES) {
      const tune = TUNES[kind]!;
      const lens = tune.voices.map((v) => parseNotes(v.notes, 1).sixteenths);
      for (const l of lens) expect(l % 4, kind + ' voice ends off the beat').toBe(0);
      expect(Math.max(...lens) - Math.min(...lens), kind + ' voices disagree on the length').toBeLessThanOrEqual(0);
      const w = tuneWav(tune, rng);
      const secs = (w.length - 44) / 11025;
      expect(secs, kind).toBeGreaterThan(6); expect(secs, kind).toBeLessThan(16);
      let hi = 0;
      for (let i = 44; i < w.length; i += 7) { const c = w.charCodeAt(i); expect(c).toBeLessThanOrEqual(255); hi = Math.max(hi, c); }
      expect(hi, kind).toBeGreaterThan(150);
      expect(w.charCodeAt(44)).toBe(128); expect(w.charCodeAt(w.length - 1)).toBe(128);
    }
  });
  it('every view has its own startup effect and bed', () => {
    const views = createViews();
    const intros: { [k: string]: boolean } = {}, beds: { [k: string]: boolean } = {};
    for (let i = 0; i < views.length; i++) {
      const v = views[i]!;
      expect(v.intro, v.id).toBeTruthy();
      expect(v.ambient, v.id).toBeTruthy();
      expect(intros[v.intro as string], v.id).toBeUndefined();
      expect(beds[v.ambient as string], v.id).toBeUndefined();
      intros[v.intro as string] = true; beds[v.ambient as string] = true;
    }
  });
});

describe('sound files', () => {
  const WAV = wavHeader(10, 22050) + '\x80\x80\x80\x80\x80\x80\x80\x80\x80\x80';
  it('parses the cache listing and asks the terminal for it', () => {
    expect(parseCacheList('\nfl-classic-intro.wav\t0123456789abcdef0123456789ABCDEF\nfl-x.wav\tnope\n')).toEqual({ 'fl-classic-intro.wav': '0123456789abcdef0123456789abcdef' });
    const rt = createFakeRuntime();
    rt.term.replies.push({ query: 'C;L;fl-*', reply: '\x1b_SyncTERM:C;L\nfl-a.wav\t00000000000000000000000000000000\n\x1b\\' });
    expect(parseCacheList(readCacheList(rt.term, () => rt.clock.now()))).toEqual({ 'fl-a.wav': '00000000000000000000000000000000' });
    const rt2 = createFakeRuntime();
    expect(readCacheList(rt2.term, () => rt2.clock.now())).toBe('');
  });
  it('picks the view file over common, the first extension, and skips files over the cap', () => {
    const rt = createFakeRuntime();
    rt.sounds.files = { 'classic/intro.wav': WAV, 'classic/key.ogg': WAV, 'classic/key.wav': WAV + 'x', 'common/key.wav': WAV, 'common/found.wav': WAV, 'common/intro.wav': WAV, 'classic/loop.wav': WAV + WAV + WAV };
    const files = filesFor(rt.sounds, 'classic', (s) => rt.hasher.hash(s), 100);
    const roles = files.map((f) => f.role + ':' + f.name);
    expect(roles).toEqual(['classic:fl-classic-intro.wav'.replace('classic:', 'intro:'), 'key:fl-classic-key.wav', 'found:fl-common-found.wav']);
    expect(files[1]!.data).toBe(WAV + 'x');
    const vault = filesFor(rt.sounds, 'vault', (s) => rt.hasher.hash(s), 100);
    expect(vault.map((f) => f.role)).toEqual(['key', 'found']);   // no intro from common
  });
  it('uploads the intro at once, drips the rest, and skips what the terminal already holds', () => {
    const rt = createFakeRuntime();
    const p = new Player(rt.term, 'syncterm', false, () => 0.5);
    const H = '0123456789abcdef0123456789abcdef';
    const mk = (role: string, name: string): SoundFile => ({ role, name, data: WAV, md5: H });
    p.setCache('fl-v-key.wav\t' + H + '\n');
    p.prepare([mk('intro', 'fl-v-intro.wav'), mk('loop', 'fl-v-loop.wav'), mk('key', 'fl-v-key.wav')], 'full');
    expect(rt.term.text()).toContain('C;S;fl-v-intro.wav');
    expect(rt.term.text()).not.toContain('C;S;fl-v-loop.wav');
    p.ambient('hum');                       // the loop file is on its way: no synthesized bed
    expect(rt.term.text()).not.toContain(bedName('hum'));
    p.pump(rt.clock.now()); p.pump(rt.clock.now());
    expect(rt.term.text()).toContain('C;S;fl-v-loop.wav');
    expect(rt.term.text()).toContain('A;Load;S=3;fl-v-loop.wav');   // the bed starts when its file lands
    expect(rt.term.text()).toContain(QUEUE_BED);
    expect(rt.term.text()).not.toContain(';L\x1b');
    rt.clock.t += 1000; p.pump(rt.clock.now());
    expect(rt.term.text()).not.toContain('C;S;fl-v-key.wav');       // cached with the same md5
    expect(p.hasFile('key')).toBe(true);
    rt.term.out.length = 0;
    p.play('key', [{ w: 'SQ', f: 440, ms: 10 }]);
    expect(rt.term.text()).toContain('A;Load;S=4;fl-v-key.wav');
    expect(rt.term.text()).not.toContain('Synth');
    p.play('found', [{ w: 'SQ', f: 440, ms: 10 }]);
    expect(rt.term.text()).toContain('Synth');                      // no file for found: the tones
    rt.term.out.length = 0;
    p.intro('modem');
    expect(rt.term.text()).toContain('A;Load;S=4;fl-v-intro.wav');
    expect(rt.term.text()).not.toContain('fl-fx-modem');
  });
  it('keeps the bed going by queueing the next copy ahead of the end, on any sink', () => {
    const rt = createFakeRuntime();
    const p = new Player(rt.term, 'apc', false, () => 0.5, () => rt.clock.now());
    const two = wavHeader(22050, 11025) + Array(22051).join('\x80');   // a 2 s clip
    expect(wavSeconds(two)).toBeCloseTo(2, 5);
    p.prepare([{ role: 'loop', name: 'fl-v-loop.wav', data: two, md5: '0123456789abcdef0123456789abcdef' }], 'full');
    p.ambient('hum');
    expect(p.pump(rt.clock.now())).toBeGreaterThan(0);      // the loop file goes up and the bed starts
    const text = () => rt.term.text();
    expect(count(text(), QUEUE_BED)).toBe(2);               // one playing, one ahead
    expect(text()).not.toContain(';L\x1b');
    rt.clock.t += 1000; expect(p.pump(rt.clock.now())).toBe(0);
    expect(count(text(), QUEUE_BED)).toBe(2);
    rt.clock.t += 1000; expect(p.pump(rt.clock.now())).toBe(0);       // 2 s in: the next copy, not an upload
    expect(count(text(), QUEUE_BED)).toBe(3);
    rt.clock.t += 1800; p.pump(rt.clock.now());
    expect(count(text(), QUEUE_BED)).toBe(4);
    expect(count(text(), 'A;Load;S=3;fl-v-loop.wav')).toBe(4);
    p.setMuted(true);
    rt.clock.t += 5000; p.pump(rt.clock.now());
    expect(count(text(), QUEUE_BED)).toBe(4);               // muted: nothing appended
    p.setMuted(false);
    expect(count(text(), QUEUE_BED)).toBe(6);               // restarted: two copies again
    p.stop();
    rt.clock.t += 5000; p.pump(rt.clock.now());
    expect(count(text(), QUEUE_BED)).toBe(6);
  });
  it('switching views stops the old bed at once; the new one starts when its file lands', () => {
    const rt = createFakeRuntime();
    const p = new Player(rt.term, 'syncterm', false, () => 0.5, () => rt.clock.now());
    const two = wavHeader(22050, 11025) + Array(22051).join('\x80');
    const H = '0123456789abcdef0123456789abcdef';
    p.prepare([{ role: 'loop', name: 'fl-a-loop.wav', data: two, md5: H }], 'full');
    p.ambient('hum'); p.pump(rt.clock.now());
    expect(rt.term.text()).toContain('A;Load;S=3;fl-a-loop.wav');
    rt.term.out.length = 0;
    p.prepare([{ role: 'intro', name: 'fl-b-intro.wav', data: two, md5: H }, { role: 'loop', name: 'fl-b-loop.wav', data: two, md5: H }], 'full');
    p.ambient('vault');
    expect(rt.term.text()).toContain('A;Flush;C=3');
    expect(rt.term.text()).toContain('A;Flush;C=2');
    rt.clock.t += 5000; p.pump(rt.clock.now());        // the old bed is not re-queued while the new loop is on its way
    expect(rt.term.text()).not.toContain('A;Load;S=3;fl-a-loop.wav');
    rt.clock.t += 1000; p.pump(rt.clock.now());
    expect(rt.term.text()).toContain('A;Load;S=3;fl-b-loop.wav');
    rt.term.out.length = 0;
    p.ambient('vault');                                 // a tier change asks again: the same bed is not restarted
    expect(rt.term.text()).not.toContain('A;Flush;C=3');
  });
  it('a synthesized bed is kept going the same way', () => {
    const rt = createFakeRuntime();
    const p = new Player(rt.term, 'syncterm', false, () => 0.5, () => rt.clock.now());
    p.ambient('rain');
    expect(count(rt.term.text(), QUEUE_BED)).toBe(2);
    rt.clock.t += Player.AMBIENT_SECONDS * 1000; p.pump(rt.clock.now());
    expect(count(rt.term.text(), QUEUE_BED)).toBe(3);
    p.ambient('none');
    rt.clock.t += 10000; p.pump(rt.clock.now());
    expect(count(rt.term.text(), QUEUE_BED)).toBe(3);
  });
  it('with no files the startup effect is synthesized and the bed too', () => {
    const rt = createFakeRuntime();
    const p = new Player(rt.term, 'syncterm', false, () => 0.5);
    p.prepare([], 'lite');
    p.intro('modem');
    expect(rt.term.text()).toContain('C;S;fl-fx-modem.wav');
    expect(rt.term.text()).toContain('A;Load;S=4;fl-fx-modem.wav');
    p.ambient('hum');
    expect(rt.term.text()).toContain('C;S;' + bedName('hum'));
    expect(rt.term.text()).toContain(QUEUE_BED);
    expect(rt.term.text()).not.toContain(';L\x1b');
  });
});

describe('3dBBS depth', () => {
  it('probes only CTerm 1.332 and parses the version', () => {
    expect(may3dbbs(0, 0)).toBe(false);
    expect(may3dbbs(1332, 0)).toBe(true);
    expect(may3dbbs(0, 332)).toBe(true);
    const rt = createFakeRuntime();
    rt.term.replies.push({ query: '3DS:Query', reply: '\x1b_3DS:Ver;0;4\x1b\\' });
    const v = probe3d(rt.term, 200, () => rt.clock.now());
    expect(v).toEqual({ major: 0, minor: 4 });
    expect(supportsTextLayers(v)).toBe(true);
    expect(supportsTextLayers({ major: 0, minor: 2 })).toBe(false);
  });
  it('the depth table maps bands to layers 1.. with layer 0 at the glass', () => {
    const w = depthTableWire(['scene', 'dial'], { scene: 0.1, dial: 0.5 }, 3, { dial: 9 });
    expect(w).toContain('\x1b[=0;0*z');
    expect(w).toContain('\x1b[=1;30*z');
    expect(w).toContain('\x1b[=2;900*z');
    expect(w).toContain('\x1b[=15;0*z');
  });
});

describe('a fully capable terminal', () => {
  it('gets sound, a mute item, depth layers and truecolor', () => {
    const view = createViews().filter((v) => v.id === 'vault')[0]!;
    const out = runScenario({ view, tier: 'full', depth: 'true', scenario: SCENARIOS[0]!, cfg: { color: null }, setup: (rt) => {
      rt.term.cterm = 1332;
      rt.term.replies.push({ query: '\x1b[c', reply: '\x1b[=67;84;101;114;109;1;332c' });
      rt.term.replies.push({ query: '\x1b[<c', reply: '\x1b[<0;2;4;7c' });
      rt.term.replies.push({ query: '3DS:Query', reply: '\x1b_3DS:Ver;0;4\x1b\\' });
      rt.term.replies.push({ query: 'Q;libsndfile', reply: '\x1b[=7;100;1n' });
    } });
    expect(out.problems).toEqual([]);
    const text = out.rt.term.text();
    expect(out.res.depth).toBe('true');
    expect(text).toContain('A;Synth');                 // key clicks
    expect(text).toContain('\x1b[=1z');                 // a layer select
    expect(text).toContain('\x1b[=15;1800*z');          // the art receded
    expect(text).toContain('A;Flush;C=2');              // silenced before the handoff
    expect(out.res.core.bar().map((b) => b.id)).toContain('mute');
  });
  it('a silent terminal never sees a mute item or an APC verb after the probe', () => {
    const view = createViews()[0]!;
    const out = runScenario({ view, tier: 'full', depth: '16', scenario: SCENARIOS[0]! });
    expect(out.res.core.bar().map((b) => b.id)).not.toContain('mute');
    const text = out.rt.term.text();
    const probeEnd = text.indexOf('A;Queue;C=2;S=0') + 10;
    expect(text.substr(probeEnd)).not.toContain('A;Synth');
  });
  it('the sysop secret opens the test keys', () => {
    const rt = createFakeRuntime();
    const core = new LoginCore(rt, { sysopSecret: 'xyzzy' });
    for (const c of 'xyzzy') core.input(c);
    core.input('Enter');
    expect(core.sysopMode).toBe(true);
  });
});

describe('sound in the session', () => {
  const SINK = { query: 'Q;libsndfile', reply: '\x1b[=7;100;1n' };
  it('the link probe waits for a clip upload or a big frame to drain before timing a round trip', () => {
    const view = createViews()[0]!;
    const writes: { at: number; bytes: number }[] = [], trips: number[] = [];
    const out = runScenario({ view, tier: 'full', depth: 'true', scenario: SCENARIOS[2]!, cfg: { tier: null, linkProbeIntervalS: 1 }, setup: (rt) => {
      rt.term.replies.push(SINK);
      const w = rt.term.write.bind(rt.term);
      rt.term.write = (s: string) => { writes.push({ at: rt.clock.now(), bytes: s.length }); w(s); };
      const link = rt.link;
      link.roundTrip = () => { link.trips++; trips.push(rt.clock.now()); return 30; };
    } });
    expect(out.problems).toEqual([]);
    expect(writes.filter((x) => x.bytes > 20000).length).toBeGreaterThan(0);   // a clip went up
    expect(trips.length).toBeGreaterThan(0);
    // at every round trip, a 30 KB/s link would have drawn all but 2 KB of what was sent
    for (let i = 0; i < trips.length; i++) {
      let backlog = 0, at = 0;
      for (let j = 0; j < writes.length && (writes[j] as { at: number }).at <= (trips[i] as number); j++) {
        const x = writes[j] as { at: number; bytes: number };
        backlog = Math.max(0, backlog - (x.at - at) * 30) + x.bytes; at = x.at;
      }
      backlog = Math.max(0, backlog - ((trips[i] as number) - at) * 30);
      // the session's own model leaves out the probes' few-byte queries, hence the margin
      expect(backlog, 'trip at ' + trips[i]).toBeLessThan(3000);
    }
  });
  it('the sysop view keys play each view\'s startup effect', () => {
    const rt = createFakeRuntime();
    rt.term.replies.push(SINK);
    const cfg = defaultConfig();
    cfg.tier = 'full'; cfg.color = '16'; cfg.core.sysopSecret = 'xyzzy'; cfg.view = 'classic';
    const t0 = rt.clock.now();
    const keys: { at: number; key: string }[] = [{ at: t0 + 300, key: ' ' }];
    let at = t0 + 2500;
    for (const c of 'xyzzy') { keys.push({ at, key: c }); at += 100; }
    keys.push({ at: at + 200, key: 'Enter' }, { at: at + 1500, key: ']' }, { at: at + 3000, key: ']' }, { at: at + 4500, key: 'ArrowRight' }, { at: at + 4700, key: 'ArrowRight' }, { at: at + 4900, key: 'ArrowRight' }, { at: at + 5100, key: 'ArrowRight' }, { at: at + 5300, key: 'Enter' }, { at: at + 5600, key: 'ArrowDown' }, { at: at + 5800, key: 'Enter' });
    rt.term.script = keys;
    const views = createViews();
    runSession(rt, cfg, views);
    const text = rt.term.text();
    const first = views[0]!.intro as string, second = views[1]!.intro as string, third = views[2]!.intro as string;
    for (const k of [first, second, third]) {
      expect(text, k).toContain('C;S;fl-fx-' + k + '.wav');
      expect(text, k).toContain('A;Load;S=4;fl-fx-' + k + '.wav');
    }
    expect(text).toContain(bedName(views[2]!.ambient!));
  });
  it('an idle caller gets another view with its startup effect, the form left as typed', () => {
    const rt = createFakeRuntime();
    rt.term.replies.push(SINK);
    rt.rng.next = () => 0; // the first eligible view that is not the last one
    const cfg = defaultConfig();
    cfg.tier = 'full'; cfg.color = '16'; cfg.rotateSeconds = 30;
    const t0 = rt.clock.now();
    const keys: { at: number; key: string }[] = [{ at: t0 + 300, key: ' ' }];
    let at = t0 + 2500;
    for (const c of 'nigh') { keys.push({ at, key: c }); at += 100; }
    // idle well past two rotations, then hang up from the bar (Sign in, New here, Can't get in, What's this?, Hang up)
    at += 70000;
    for (let i = 0; i < 4; i++) { keys.push({ at, key: 'ArrowRight' }); at += 150; }
    keys.push({ at, key: 'Enter' }, { at: at + 300, key: 'ArrowDown' }, { at: at + 500, key: 'Enter' });
    rt.term.script = keys;
    const views = createViews();
    const res = runSession(rt, cfg, views);
    expect(res.core.field).toBe('nigh');
    expect(res.view.id).toBe(views[2]!.id);
    const text = rt.term.text();
    for (const v of [views[1]!, views[2]!]) expect(text, v.id).toContain('A;Load;S=4;fl-fx-' + v.intro + '.wav');
    expect(rt.log.lines.filter((l) => l.indexOf('idle: view') >= 0)).toHaveLength(2);
    expect(rt.store.ip(rt.client.ip).lastView).toBe(views[2]!.id);
  });
  it('a pinned view never rotates', () => {
    const rt = createFakeRuntime();
    const cfg = defaultConfig();
    cfg.tier = 'full'; cfg.color = '16'; cfg.rotateSeconds = 30; cfg.view = 'classic';
    const t0 = rt.clock.now();
    const keys: { at: number; key: string }[] = [{ at: t0 + 300, key: ' ' }, { at: t0 + 2500, key: 'n' }];
    let at = t0 + 70000;
    for (let i = 0; i < 4; i++) { keys.push({ at, key: 'ArrowRight' }); at += 150; }
    keys.push({ at, key: 'Enter' }, { at: at + 300, key: 'ArrowDown' }, { at: at + 500, key: 'Enter' });
    rt.term.script = keys;
    const res = runSession(rt, cfg, createViews());
    expect(res.view.id).toBe('classic');
  });
});
