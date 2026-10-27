/**
 * Fallback startup effects, one per view, synthesized when sounds/<view>/intro.*
 * is missing. Each is a short 8-bit clip built from noise, sweeps and pings:
 * a sketch of the real sound, so a sysop can hear what a dropped-in file
 * should replace.
 */
import { wavHeader } from './apc';
import { AMBIENT_RATE, TWO_PI, Ping, pings, sine, sample8 } from './ambient';

export type FxKind =
  | 'modem'      // Classic: dial tone, DTMF, answer tone, handshake, carrier
  | 'post'       // Cold Start: fans spin up, disk seeks, the POST beep
  | 'door'       // Doorman: a heavy door creaks open and thuds
  | 'flapboard'  // Departures: the split-flap board cascades, then the PA chime
  | 'vaultdoor'  // Vault: the wheel spins, bolts retract, the door swings
  | 'tuning'     // Tuner: static with a heterodyne whistle sweeping down to a station
  | 'coin'       // High Score: a coin drops, bounces and rattles; the credit bleep
  | 'rackpower'  // Stack: relay, fans ramp, a disk spins up, the ready beep
  | 'launch'     // Orbit: a rumble swells; telemetry chirps
  | 'splash'     // Pond: a splash, then drips
  | 'neonflicker' // Neon Rain: the sign stutters on, then buzzes
  | 'foghorn'    // Lighthouse: a long low horn over the sea
  | 'dialring'   // Switchboard: a rotary dial winds and returns, then the ring
  | 'projector'  // Marquee: the motor comes up to speed, the film starts to clatter
  | 'arrival'    // Platform: a three-note chime, then the brakes hiss
  | 'shutter'    // Darkroom: mirror up, shutter, mirror down
  | 'match'      // Campfire: a scratch, the head flares, it settles to a crackle
  | 'thunder'    // Storm: a crack, then the roll
  | 'teletype';  // Newsroom: a burst of printing, the carriage returns, the bell

export const FX_KINDS: FxKind[] = ['modem', 'post', 'door', 'flapboard', 'vaultdoor', 'tuning', 'coin', 'rackpower', 'launch', 'splash', 'neonflicker', 'foghorn', 'dialring', 'projector', 'arrival', 'shutter', 'match', 'thunder', 'teletype'];

const R = AMBIENT_RATE;
const DTMF: number[][] = [[941, 1336], [697, 1209], [697, 1336], [697, 1477], [770, 1209], [770, 1336], [770, 1477], [852, 1209], [852, 1336], [852, 1477]];

function between(t: number, a: number, b: number): boolean { return t >= a && t < b; }
/** Linear ramp 0..1 across [a, b], clamped. */
function ramp(t: number, a: number, b: number): number { return t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a); }

export function fxWav(kind: FxKind, rng: () => number): string {
  const live: Ping[] = [];
  const q: Ping[] = [];
  const ping = (t: number, f: number, tau: number, amp: number, w?: 'sq'): void => { q.push({ at: Math.floor(t * R), f: f, tau: tau, amp: amp, w: w }); };
  let seconds = 2;
  // ---- schedule the one-offs ----
  const digits: number[] = [];
  switch (kind) {
    case 'modem': seconds = 3.3; for (let d = 0; d < 7; d++) digits.push(Math.floor(rng() * 10)); break;
    case 'post': seconds = 2.1; ping(0.3, 2400, 0.003, 0.4); ping(0.34, 2400, 0.003, 0.4); ping(0.37, 2200, 0.003, 0.3); ping(0.95, 2400, 0.003, 0.35); break;
    case 'door': seconds = 1.7; ping(1.35, 3000, 0.004, 0.5); break;
    case 'flapboard': {
      seconds = 1.9;
      for (let t = 0.05; t < 1.1; t += 0.025) if (rng() < 1 - t * 0.55) ping(t, 1500 + rng() * 1200, 0.004, 0.2 + rng() * 0.3);
      ping(1.2, 1046, 0.18, 0.35); ping(1.42, 880, 0.18, 0.33); ping(1.64, 698, 0.25, 0.3);
      break;
    }
    case 'vaultdoor': {
      seconds = 2.7;
      let t = 0.02, gap = 0.11;
      while (t < 1.2) { ping(t, 1800 + rng() * 400, 0.004, 0.35); t += gap; gap = t < 0.6 ? Math.max(0.03, gap * 0.82) : gap * 1.25; }
      for (let k = 0; k < 3; k++) { const at = 1.3 + k * 0.2; ping(at, 180, 0.03, 0.5, 'sq'); ping(at, 2200, 0.05, 0.3); }
      break;
    }
    case 'tuning': seconds = 2.4; ping(0.5, 660, 0.06, 0.12); ping(1.1, 880, 0.05, 0.1); break;
    case 'coin':
      seconds = 1.5;
      ping(0, 2600, 0.03, 0.5); ping(0.18, 2600, 0.025, 0.35); ping(0.3, 2600, 0.02, 0.25); ping(0.38, 2600, 0.015, 0.18);
      for (let t = 0.45; t < 0.7; t += 0.02) ping(t, 2000 + rng() * 1500, 0.003, 0.2);
      ping(0.9, 1318, 0.06, 0.3, 'sq'); ping(0.98, 1760, 0.14, 0.3, 'sq');
      break;
    case 'rackpower': seconds = 2.2; ping(0, 1500, 0.004, 0.6); ping(0.005, 90, 0.03, 0.5); ping(1.75, 880, 0.1, 0.25, 'sq'); break;
    case 'launch': seconds = 2.6; break;
    case 'splash': seconds = 1.8; ping(0.6, 2200, 0.06, 0.3); ping(0.95, 1800, 0.06, 0.3); ping(1.3, 2600, 0.06, 0.28); break;
    case 'neonflicker': seconds = 2.0; break;
    case 'foghorn': seconds = 2.6; break;
    case 'dialring': {
      seconds = 2.8;
      for (let t = 0.05; t < 0.5; t += 0.045) ping(t, 2400, 0.003, 0.3);           // winding the dial
      for (let t = 0.65; t < 1.25; t += 0.1) ping(t, 1800, 0.004, 0.45);            // the pulses on the way back
      break;
    }
    case 'projector': seconds = 2.4; for (let t = 0.9; t < 2.4; t += 1 / 24) ping(t, 2200 + rng() * 600, 0.003, 0.12 + 0.18 * ramp(t, 0.9, 1.8)); break;
    case 'arrival': seconds = 2.2; ping(0.05, 784, 0.3, 0.35); ping(0.35, 659, 0.3, 0.33); ping(0.65, 523, 0.45, 0.3); break;
    case 'shutter': seconds = 1.1; ping(0.02, 3200, 0.004, 0.6); ping(0.03, 900, 0.01, 0.4, 'sq'); ping(0.3, 3400, 0.004, 0.5); ping(0.31, 700, 0.01, 0.35, 'sq'); break;
    case 'match': seconds = 1.8; for (let t = 0.7; t < 1.8; t += 0.07) if (rng() < 0.6) ping(t, 3000 + rng() * 2000, 0.003, 0.15 + rng() * 0.2, 'sq'); break;
    case 'thunder': seconds = 3.2; break;
    case 'teletype': {
      seconds = 2.1;
      for (let t = 0.05; t < 1.3; t += 0.08) ping(t, 1800 + rng() * 1200, 0.003, 0.45, 'sq');
      ping(1.55, 2637, 0.3, 0.4);
      break;
    }
    default: break;
  }
  q.sort(function (a, b) { return a.at - b.at; });
  // the flicker gate pattern for the neon sign
  const gate: boolean[] = [];
  if (kind === 'neonflicker') { let on = false; for (let t = 0; t < 1.1; t += 0.04) { if (rng() < 0.45) on = !on; gate.push(on); } }

  const n = Math.floor(R * seconds);
  let out = '', next = 0, lp = 0, lp2 = 0, brown = 0, lpCoef = 0.5;
  for (let i = 0; i < n; i++) {
    while (next < q.length && (q[next] as Ping).at <= i) live.push(q[next++] as Ping);
    const t = i / R, white = rng() * 2 - 1;
    let v = 0;
    switch (kind) {
      case 'modem': {
        if (between(t, 0, 0.35)) v = (sine(350, i) + sine(440, i)) * 0.18;
        else if (between(t, 0.45, 1.5)) {
          const k = Math.floor((t - 0.45) / 0.15), ph = (t - 0.45) % 0.15;
          if (k < digits.length && ph < 0.09) { const d = DTMF[digits[k] as number] as number[]; v = (sine(d[0] as number, i) + sine(d[1] as number, i)) * 0.2; }
        } else if (between(t, 1.6, 2.1)) v = sine(2100, i) * 0.28 * (Math.floor(t * 2.2) % 2 === 0 ? 1 : -1);
        else if (between(t, 2.1, 2.8)) {
          const step = Math.floor((t - 2.1) / 0.035) % 2;
          lp += (white - lp) * 0.5;
          v = (step ? sine(1200, i) : sine(2250, i)) * 0.22 + lp * 0.12 + sine(600, i) * 0.06;
        } else if (between(t, 2.8, 3.3)) { lp += (white - lp) * 0.35; v = lp * 0.4 * (1 - ramp(t, 3.0, 3.3)); }
        break;
      }
      case 'post':
        lp += (white - lp) * 0.12;
        v = lp * 0.5 * ramp(t, 0, 1.2) * (0.8 + 0.2 * sine(5 * ramp(t, 0, 1.2), i));
        if (between(t, 1.3, 1.46)) v += (sine(1000, i) >= 0 ? 1 : -1) * 0.25;
        v += pings(live, i);
        break;
      case 'door': {
        if (t < 0.95) {
          const f = 160 - 50 * ramp(t, 0, 0.9) + 15 * sine(6, i);
          const ph = (f * t) % 1;
          lp += (white - lp) * 0.3;
          v = (ph * 2 - 1) * 0.22 * ramp(t, 0, 0.5) + lp * 0.08 * ramp(t, 0, 0.3);
        }
        if (t >= 0.95) { brown += (white - brown) * 0.05; v = brown * 7 * Math.exp(-(t - 0.95) / 0.18); }
        v += pings(live, i);
        break;
      }
      case 'flapboard':
        lp += (white - lp) * 0.06; v = lp * 0.12 + pings(live, i);
        break;
      case 'vaultdoor':
        if (t >= 1.8) { brown += (white - brown) * 0.02; v = brown * 8 * Math.sin(Math.PI * ramp(t, 1.8, 2.7)); }
        v += sine(41, i) * 0.08 + pings(live, i);
        break;
      case 'tuning': {
        lp += (white - lp) * 0.6;
        const settle = ramp(t, 1.6, 2.0);
        v = lp * (0.28 - 0.18 * settle);
        if (t < 1.7) { const f = 2200 - 2050 * ramp(t, 0, 1.6); v += Math.sin(TWO_PI * f * t) * 0.15 * (1 - ramp(t, 1.4, 1.7)); }
        v += pings(live, i);
        break;
      }
      case 'coin': v = pings(live, i); break;
      case 'rackpower': {
        lp += (white - lp) * 0.2;
        v = lp * 0.45 * ramp(t, 0.1, 1.5);
        if (between(t, 0.2, 1.6)) { const f = 60 + 180 * ramp(t, 0.2, 1.6); v += Math.sin(TWO_PI * f * t) * 0.12; }
        v += pings(live, i);
        break;
      }
      case 'launch': {
        brown += (white - brown) * 0.015;
        v = brown * 9 * Math.sin(Math.PI * Math.min(1, t / 2.0)) * 0.9;
        lp += (white - lp) * 0.5; v += lp * 0.04;
        for (let k = 0; k < 3; k++) { const at = 1.9 + k * 0.2; if (between(t, at, at + 0.06)) v += Math.sin(TWO_PI * (800 + 1600 * (t - at) / 0.06) * (t - at)) * 0.25; }
        break;
      }
      case 'splash': {
        lpCoef = 0.9 - 0.8 * ramp(t, 0, 0.5);
        lp += (white - lp) * lpCoef;
        v = lp * 0.6 * Math.exp(-t / 0.25);
        lp2 += (lp - lp2) * 0.02; v += lp2 * 3 * ramp(t, 0.3, 1.0);
        v += pings(live, i);
        break;
      }
      case 'neonflicker': {
        const on = t < 1.1 ? !!gate[Math.min(gate.length - 1, Math.floor(t / 0.04))] : true;
        const buzz = (sine(120, i) + sine(240, i) * 0.5 + sine(360, i) * 0.3) * 0.2;
        v = on ? buzz * (t < 1.1 ? 1 : 0.6 + 0.4 * ramp(t, 1.1, 1.5)) : 0;
        if (t < 1.1 && rng() < 0.01) v += (rng() - 0.5) * 0.8;
        break;
      }
      case 'foghorn': {
        const env = ramp(t, 0.1, 0.5) * (1 - ramp(t, 1.9, 2.5));
        const vib = 1 + 0.004 * sine(5, i);
        v = (Math.sin(TWO_PI * 110 * vib * t) * 0.3 + Math.sin(TWO_PI * 165 * vib * t) * 0.16 + Math.sin(TWO_PI * 220 * t) * 0.06) * env;
        brown += (white - brown) * 0.03; v += brown * 3;
        break;
      }
      case 'dialring': {
        v = pings(live, i);
        if (between(t, 1.5, 2.1) || between(t, 2.3, 2.8)) v += (sine(440, i) + sine(480, i)) * 0.16;
        break;
      }
      case 'projector': {
        lp += (white - lp) * 0.5;
        const speed = ramp(t, 0, 1.4);
        const motor = Math.sin(TWO_PI * (20 + 40 * speed) * t);
        v = motor * 0.12 * speed + lp * 0.06 * speed + pings(live, i);
        break;
      }
      case 'arrival': {
        v = pings(live, i);
        if (t >= 1.0) { lp += (white - lp) * 0.4; v += lp * 0.35 * Math.exp(-(t - 1.0) / 0.5); }
        break;
      }
      case 'shutter': {
        v = pings(live, i);
        if (between(t, 0.06, 0.28)) { lp += (white - lp) * 0.3; v += lp * 0.06; }
        break;
      }
      case 'match': {
        if (t < 0.25) { lp += (white - lp) * 0.85; v = lp * 0.5 * ramp(t, 0, 0.2); }
        else if (t < 0.75) { lp += (white - lp) * 0.12; v = lp * 0.9 * Math.sin(Math.PI * ramp(t, 0.25, 0.75)); }
        else { brown += (white - brown) * 0.05; v = brown * 4; }
        v += pings(live, i);
        break;
      }
      case 'thunder': {
        if (between(t, 0.1, 0.16)) v = white * 0.9 * (1 - ramp(t, 0.1, 0.16));
        brown += (white - brown) * 0.01;
        const roll = ramp(t, 0.12, 0.6) * (1 - ramp(t, 1.6, 3.2)) * (0.7 + 0.3 * sine(2.3, i) * sine(1.1, i));
        v += brown * 14 * roll;
        break;
      }
      case 'teletype': {
        v = pings(live, i) + sine(100, i) * 0.04;
        if (between(t, 1.35, 1.5)) { lp += (white - lp) * 0.6; v += lp * 0.3; }
        break;
      }
      default: break;
    }
    const edge = Math.min(i, n - 1 - i);
    if (edge < 200) v *= edge / 200;
    out += sample8(v);
  }
  return wavHeader(out.length, R) + out;
}
