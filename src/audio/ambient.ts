/**
 * Ambient beds: one short synthesized loop per view, 8-bit mono at 11025 Hz,
 * uploaded once and looped on the ambient channel. Everything is made from
 * noise, a few sine oscillators and decaying pings, so a loop costs a few
 * tens of kilobytes on the wire and nothing on disk.
 */
import { wavHeader } from './apc';

export const AMBIENT_RATE = 11025;

export type AmbientKind =
  | 'hum'      // Classic: a warm line hum with the odd crackle
  | 'fans'     // Cold Start: case fans with a slow wobble and disk seeks
  | 'street'   // Doorman: a city at night, traffic swells, a far horn
  | 'hall'     // Departures: a murmuring concourse and split-flap clatter
  | 'vault'    // Vault: a sub-bass drone and a slow mechanical tick
  | 'hiss'     // Tuner: between-station static with a station bleeding in
  | 'arcade'   // High Score: cabinet hum, crowd, distant bleeps
  | 'machine'  // Stack: a machine room, relays and a two-tone cycle
  | 'space'    // Orbit: beating sines and telemetry pings
  | 'water'    // Pond: moving water, drips and crickets
  | 'rain'     // Neon Rain: rain, a neon buzz and distant thunder
  | 'sea'      // Lighthouse: swells breaking, spray, a gull now and then
  | 'office'   // Switchboard: an exchange floor, ventilation and far typing
  | 'cinema'   // Marquee: crickets outside, the projector whirring within
  | 'platform' // Platform: a tiled hall, a train rumbling somewhere, a PA tone
  | 'darkroom' // Darkroom: a tap dripping into the sink, the extractor fan
  | 'fire'     // Campfire: a low roar and random pops
  | 'storm'    // Storm: wind over rain, thunder rolling far off
  | 'newsroom' // Newsroom: a floor of teleprinters hammering
  | 'none';

/** The kinds a view may ask for, in the order the views are listed. */
export const AMBIENT_KINDS: AmbientKind[] = ['hum', 'fans', 'street', 'hall', 'vault', 'hiss', 'arcade', 'machine', 'space', 'water', 'rain', 'sea', 'office', 'cinema', 'platform', 'darkroom', 'fire', 'storm', 'newsroom'];

export const TWO_PI = Math.PI * 2;

/** A decaying sine ping, started at a sample index. */
export interface Ping { at: number; f: number; tau: number; amp: number; w?: 'sq' }

function pingAt(p: Ping, i: number): number {
  const dt = (i - p.at) / AMBIENT_RATE;
  if (dt < 0) return 0;
  const env = Math.exp(-dt / p.tau);
  if (env < 0.002) return 0;
  const s = Math.sin(TWO_PI * p.f * dt);
  return (p.w === 'sq' ? (s >= 0 ? 1 : -1) * 0.6 : s) * env * p.amp;
}

/** Sum the pings that can still be heard at i; drop the ones that have died. */
export function pings(list: Ping[], i: number): number {
  let v = 0;
  for (let k = list.length - 1; k >= 0; k--) {
    const p = list[k] as Ping;
    if (i > p.at && (i - p.at) / AMBIENT_RATE > p.tau * 6.5) { list.splice(k, 1); continue; }
    v += pingAt(p, i);
  }
  return v;
}

/** Random event times across the loop, at least `gap` seconds apart. */
export function times(rng: () => number, seconds: number, count: number, gap: number): number[] {
  const out: number[] = [];
  for (let tries = 0; tries < count * 10 && out.length < count; tries++) {
    const t = 0.1 + rng() * (seconds - 0.4);
    let ok = true;
    for (let i = 0; i < out.length; i++) if (Math.abs((out[i] as number) - t) < gap) { ok = false; break; }
    if (ok) out.push(t);
  }
  out.sort(function (a, b) { return a - b; });
  return out;
}

export function sine(hz: number, i: number): number { return Math.sin(TWO_PI * hz * i / AMBIENT_RATE); }

export function ambientWav(kind: AmbientKind, seconds: number, rng: () => number): string {
  const n = Math.floor(AMBIENT_RATE * seconds);
  const R = AMBIENT_RATE;
  let out = '';
  let lp = 0, lp2 = 0, brown = 0;
  const live: Ping[] = [];
  const queued: Ping[] = [];
  const queue = (t: number, f: number, tau: number, amp: number, w?: 'sq'): void => { queued.push({ at: Math.floor(t * R), f: f, tau: tau, amp: amp, w: w }); };

  // ---- per-kind one-off scheduling ----
  const PENT = [523, 587, 659, 784, 880, 1046, 1174];
  if (kind === 'hum') { const ts = times(rng, seconds, 3, 0.3); for (let k = 0; k < ts.length; k++) queue(ts[k] as number, 3000 + rng() * 2000, 0.004, 0.5); }
  if (kind === 'fans') { const ts = times(rng, seconds, 2, 0.6); for (let k = 0; k < ts.length; k++) for (let j = 0; j < 4; j++) queue((ts[k] as number) + j * 0.03, 2400, 0.003, 0.35); }
  if (kind === 'street') { const ts = times(rng, seconds, 1, 1); for (let k = 0; k < ts.length; k++) { queue(ts[k] as number, 349, 0.25, 0.08); queue(ts[k] as number, 440, 0.25, 0.06); } }
  if (kind === 'hall') { const ts = times(rng, seconds, Math.max(1, Math.round(seconds / 1.4)), 0.9); for (let k = 0; k < ts.length; k++) { const c = 6 + Math.floor(rng() * 5); for (let j = 0; j < c; j++) queue((ts[k] as number) + j * 0.028, 1800 + rng() * 600, 0.004, 0.4); } }
  if (kind === 'vault') { for (let t = 0.5; t < seconds; t += 1) queue(t, 2200, 0.025, 0.3); }
  if (kind === 'arcade') { const ts = times(rng, seconds, Math.round(seconds * 1.5), 0.25); for (let k = 0; k < ts.length; k++) { const f = PENT[Math.floor(rng() * PENT.length)] as number; queue(ts[k] as number, f, 0.05, 0.14, 'sq'); if (rng() < 0.5) queue((ts[k] as number) + 0.07, f * 1.5, 0.05, 0.12, 'sq'); } }
  if (kind === 'machine') { const ts = times(rng, seconds, Math.round(seconds * 1.2), 0.3); for (let k = 0; k < ts.length; k++) queue(ts[k] as number, 1200 + rng() * 2000, 0.003, 0.45); for (let t = 1; t < seconds; t += 2) { queue(t, 220, 0.02, 0.2, 'sq'); queue(t + 0.05, 330, 0.02, 0.2, 'sq'); } }
  if (kind === 'space') { const ts = times(rng, seconds, Math.round(seconds * 0.75), 0.5); for (let k = 0; k < ts.length; k++) queue(ts[k] as number, rng() < 0.3 ? 2600 : 1800, 0.09, 0.22); }
  if (kind === 'water') { const ts = times(rng, seconds, Math.round(seconds * 0.9), 0.35); for (let k = 0; k < ts.length; k++) queue(ts[k] as number, 1400 + rng() * 1200, 0.06, 0.35); }
  if (kind === 'rain') { const ts = times(rng, seconds, 1, 1); for (let k = 0; k < ts.length; k++) queue(ts[k] as number, 55, 0.9, 0.001); }
  if (kind === 'sea') { const ts = times(rng, seconds, 1, 1); for (let k = 0; k < ts.length; k++) { queue(ts[k] as number, 1500, 0.08, 0.1); queue((ts[k] as number) + 0.12, 1700, 0.1, 0.08); } }
  if (kind === 'office') { const ts = times(rng, seconds, Math.round(seconds * 4), 0.08); for (let k = 0; k < ts.length; k++) queue(ts[k] as number, 1800 + rng() * 900, 0.003, 0.25); }
  if (kind === 'platform') { const ts = times(rng, seconds, 1, 1); for (let k = 0; k < ts.length; k++) { queue(ts[k] as number, 880, 0.25, 0.06); queue((ts[k] as number) + 0.3, 660, 0.3, 0.06); } }
  if (kind === 'darkroom') { let t = 0.2; while (t < seconds - 0.1) { queue(t, 1100 + rng() * 800, 0.05, 0.35); queue(t + 0.03, 2400, 0.02, 0.15); t += 0.7 + rng() * 0.6; } }
  if (kind === 'fire') { const ts = times(rng, seconds, Math.round(seconds * 7), 0.04); for (let k = 0; k < ts.length; k++) queue(ts[k] as number, 2500 + rng() * 2500, 0.002 + rng() * 0.004, 0.3 + rng() * 0.5, 'sq'); }
  if (kind === 'storm') { const ts = times(rng, seconds, 1, 1); for (let k = 0; k < ts.length; k++) queue(ts[k] as number, 50, 0.9, 0.001); }
  if (kind === 'newsroom') { const ts = times(rng, seconds, Math.round(seconds * 24), 0.02); for (let k = 0; k < ts.length; k++) queue(ts[k] as number, 1500 + rng() * 1800, 0.002, 0.25 + rng() * 0.2); }
  queued.sort(function (a, b) { return a.at - b.at; });
  let nextQueued = 0;
  // thunder, crickets and station bleed are gated by slow envelopes
  const thunderAt = (kind === 'rain' || kind === 'storm') && queued.length ? (queued[0] as Ping).at : -1;
  const cricketAt = kind === 'water' ? Math.floor(rng() * n * 0.5) : -1;

  for (let i = 0; i < n; i++) {
    while (nextQueued < queued.length && (queued[nextQueued] as Ping).at <= i) live.push(queued[nextQueued++] as Ping);
    const white = rng() * 2 - 1;
    const t = i / R;
    let v = 0;
    switch (kind) {
      case 'hum':
        lp += (white - lp) * 0.05;
        v = sine(60, i) * 0.22 + sine(120, i) * 0.07 + lp * 0.12 + pings(live, i);
        break;
      case 'fans':
        lp += (white - lp) * 0.12;
        v = lp * (0.62 + 0.18 * sine(0.7, i)) * 0.9 + pings(live, i);
        break;
      case 'street':
        brown += (white - brown) * 0.02;
        lp += (white - lp) * 0.08;
        v = brown * 5 * (0.55 + 0.45 * sine(0.15, i)) + lp * 0.06 + pings(live, i);
        break;
      case 'hall':
        lp += (white - lp) * 0.08;
        lp2 += (white - lp2) * 0.002;
        v = lp * (0.3 + lp2 * 6) * 0.6 + pings(live, i);
        break;
      case 'vault':
        lp += (white - lp) * 0.03;
        v = sine(41, i) * 0.2 + sine(41.6, i) * 0.18 + lp * 0.5 * 0.1 + pings(live, i);
        break;
      case 'hiss': {
        lp += (white - lp) * 0.6;
        const bleed = Math.max(0, sine(0.1, i)) * 0.06;
        v = lp * 0.25 * (0.85 + 0.15 * sine(0.3, i)) + Math.sin(TWO_PI * (440 + 30 * sine(2, i)) * t) * bleed;
        break;
      }
      case 'arcade':
        lp += (white - lp) * 0.08;
        v = (sine(100, i) >= 0 ? 1 : -1) * 0.05 + lp * 0.08 + pings(live, i);
        break;
      case 'machine':
        lp += (white - lp) * 0.2;
        v = lp * 0.4 + sine(50, i) * 0.06 + pings(live, i);
        break;
      case 'space':
        v = (sine(110, i) * 0.22 + sine(110.7, i) * 0.2) * (0.8 + 0.2 * sine(0.08, i)) + sine(165, i) * 0.06 * Math.max(0, sine(0.05, i)) + pings(live, i);
        break;
      case 'water': {
        lp += (white - lp) * 0.04; lp2 += (lp - lp2) * 0.02;
        const swell = 0.6 + 0.4 * sine(0.3, i);
        let cricket = 0;
        if (cricketAt >= 0 && i >= cricketAt && i < cricketAt + R * 1.2) cricket = sine(4200, i) * Math.max(0, sine(30, i)) * 0.07;
        v = lp2 * 6 * swell + cricket + pings(live, i);
        break;
      }
      case 'rain': {
        lp += (white - lp) * 0.25;
        v = lp * 0.5;
        if (rng() < 0.004) v += (rng() - 0.5) * 1.2;
        brown += (white - brown) * 0.015;
        if (thunderAt >= 0 && i >= thunderAt) { const dt = (i - thunderAt) / R; if (dt < 1.4) v += brown * 10 * Math.sin(Math.PI * dt / 1.4); }
        const flicker = sine(0.9, i) > 0.7 ? 0.3 : 1;
        v += sine(120, i) * 0.05 * flicker;
        break;
      }
      case 'sea': {
        brown += (white - brown) * 0.03;
        lp += (white - lp) * 0.3;
        const swell = 0.35 + 0.65 * Math.max(0, sine(0.25, i));
        v = brown * 6 * swell + lp * 0.12 * swell + pings(live, i);
        break;
      }
      case 'office':
        lp += (white - lp) * 0.06;
        v = lp * 0.35 + sine(60, i) * 0.04 + pings(live, i);
        break;
      case 'cinema': {
        lp += (white - lp) * 0.5;
        const sprocket = sine(24, i) > 0.6 ? 1 : 0.25;
        const cricket = sine(4200, i) * Math.max(0, sine(28, i)) * (0.5 + 0.5 * sine(0.4, i)) * 0.07;
        v = lp * 0.08 * sprocket + sine(48, i) * 0.05 + cricket;
        break;
      }
      case 'platform': {
        lp += (white - lp) * 0.07; lp2 += (white - lp2) * 0.003;
        brown += (white - brown) * 0.02;
        const far = Math.max(0, sine(0.12, i));
        v = lp * (0.25 + lp2 * 4) * 0.5 + brown * 5 * far * 0.6 + pings(live, i);
        break;
      }
      case 'darkroom':
        lp += (white - lp) * 0.1;
        v = lp * 0.18 + sine(50, i) * 0.07 + sine(100, i) * 0.03 + pings(live, i);
        break;
      case 'fire':
        brown += (white - brown) * 0.04;
        lp += (white - lp) * 0.25;
        v = brown * 5 * (0.7 + 0.3 * sine(0.5, i)) + lp * 0.1 + pings(live, i);
        break;
      case 'storm': {
        lp += (white - lp) * 0.3;
        brown += (white - brown) * 0.012;
        const gust = 0.5 + 0.5 * sine(0.2, i) * sine(0.33, i);
        v = lp * 0.35 + brown * 12 * gust;
        if (thunderAt >= 0 && i >= thunderAt) { const dt = (i - thunderAt) / R; if (dt < 1.6) v += brown * 10 * Math.sin(Math.PI * dt / 1.6); }
        break;
      }
      case 'newsroom':
        lp += (white - lp) * 0.15;
        v = lp * 0.12 + sine(100, i) * 0.06 + pings(live, i);
        break;
      default:
        break;
    }
    // fade the loop ends so the seam does not click
    const edge = Math.min(i, n - 1 - i);
    if (edge < 400) v *= edge / 400;
    out += sample8(v);
  }
  return wavHeader(out.length, AMBIENT_RATE) + out;
}

/** One unsigned 8-bit sample from a -1..1 value. */
export function sample8(v: number): string {
  let s = Math.round(128 + v * 100);
  s = s < 0 ? 0 : s > 255 ? 255 : s;
  return String.fromCharCode(s);
}
