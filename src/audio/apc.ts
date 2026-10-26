/**
 * APC audio: the SyncTERM:A dialect the board already speaks in fl_records
 * and ctr_remake. Pure builders here; the player and the probe write them.
 *
 *   APC SyncTERM:Q;libsndfile ST            -> CSI = 7 ; 100 ; <0|1> n
 *   APC SyncTERM:C;S;<name>;<base64> ST     store a file in the client cache
 *   APC SyncTERM:A;Load;S=<slot>;<name> ST  decode into a patch slot
 *   APC SyncTERM:A;Synth;S=<slot>;W=SQ|SIN|SAW|SILENCE;F=<hz>;T=<ms> ST
 *   APC SyncTERM:A;Queue;C=<ch>;S=<slot>[;L] ST   play (the slot empties)
 *   APC SyncTERM:A;Flush;C=<ch> ST
 *   APC SyncTERM:A;Volume;C=<ch>;V=<0..100> ST
 *   APC SyncTERM:A;Update;C=<ch> ST         one-shot drain notify: CSI = 7 ; <ch> ; 0 n
 */
const APC = '\x1b_SyncTERM:';
const ST = '\x1b\\';

export const FX_CHANNEL = 2;
export const AMBIENT_CHANNEL = 3;
export const FX_SLOT = 2;
export const AMBIENT_SLOT = 3;
export const PROBE_SLOT = 0;

export type Wave = 'SQ' | 'SIN' | 'SAW' | 'SILENCE';
export interface Tone { w: Wave; f: number; ms: number }

export function apcFeatureQuery(): string { return APC + 'Q;libsndfile' + ST; }
export function apcStore(name: string, base64: string): string { return APC + 'C;S;' + name + ';' + base64 + ST; }
export function apcLoad(slot: number, name: string): string { return APC + 'A;Load;S=' + slot + ';' + name + ST; }
export function apcSynth(slot: number, t: Tone): string { return APC + 'A;Synth;S=' + slot + ';W=' + t.w + ';F=' + Math.round(t.f) + ';T=' + Math.round(t.ms) + ST; }
export function apcQueue(ch: number, slot: number, loop?: boolean): string { return APC + 'A;Queue;C=' + ch + ';S=' + slot + (loop ? ';L' : '') + ST; }
export function apcFlush(ch: number): string { return APC + 'A;Flush;C=' + ch + ST; }
export function apcVolume(ch: number, percent: number): string { return APC + 'A;Volume;C=' + ch + ';V=' + Math.max(0, Math.min(100, Math.round(percent))) + ST; }
export function apcUpdate(ch: number): string { return APC + 'A;Update;C=' + ch + ST; }

/** A run of tones on the effects channel, replacing whatever was playing. */
export function tonesWire(tones: Tone[]): string {
  let s = apcFlush(FX_CHANNEL);
  for (let i = 0; i < tones.length; i++) s += apcSynth(FX_SLOT, tones[i] as Tone) + apcQueue(FX_CHANNEL, FX_SLOT);
  return s;
}

// ---- WAV ---------------------------------------------------------------------
function u16(v: number): string { return String.fromCharCode(v & 255, (v >> 8) & 255); }
function u32(v: number): string { return String.fromCharCode(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255); }

/** RIFF header for 8-bit unsigned mono PCM. */
export function wavHeader(dataBytes: number, rate: number): string {
  return 'RIFF' + u32(36 + dataBytes) + 'WAVE' + 'fmt ' + u32(16) + u16(1) + u16(1) + u32(rate) + u32(rate) + u16(1) + u16(8) + 'data' + u32(dataBytes);
}

export const AMBIENT_RATE = 11025;

export type AmbientKind = 'rain' | 'hiss' | 'water' | 'none';

/**
 * A short loop of shaped noise, 8-bit mono. Rain: filtered noise with sparse
 * droplet ticks. Hiss: quiet broadband noise. Water: slow, low-passed swell.
 */
export function ambientWav(kind: AmbientKind, seconds: number, rng: () => number): string {
  const n = Math.floor(AMBIENT_RATE * seconds);
  let out = '';
  let lp = 0, lp2 = 0;
  for (let i = 0; i < n; i++) {
    const white = rng() * 2 - 1;
    let v = 0;
    if (kind === 'rain') {
      lp += (white - lp) * 0.25;
      v = lp * 0.5;
      if (rng() < 0.004) v += (rng() - 0.5) * 1.2;
    } else if (kind === 'hiss') {
      lp += (white - lp) * 0.6;
      v = lp * 0.25;
    } else {
      lp += (white - lp) * 0.04; lp2 += (lp - lp2) * 0.02;
      const swell = 0.6 + 0.4 * Math.sin(i / AMBIENT_RATE * Math.PI * 2 * 0.3);
      v = lp2 * 6 * swell;
    }
    // fade the loop ends so the seam does not click
    const edge = Math.min(i, n - 1 - i);
    if (edge < 400) v *= edge / 400;
    let s = Math.round(128 + v * 100);
    s = s < 0 ? 0 : s > 255 ? 255 : s;
    out += String.fromCharCode(s);
  }
  return wavHeader(out.length, AMBIENT_RATE) + out;
}

/** 60 ms of silence: the probe clip for sinks that do not answer the feature query. */
export function silentWav(): string {
  const n = Math.floor(AMBIENT_RATE * 0.06);
  let out = '';
  for (let i = 0; i < n; i++) out += '\x80';
  return wavHeader(n, AMBIENT_RATE) + out;
}

/** Base64 of a byte string; the BBS has base64_encode but tests do not. */
export function base64(bytes: string): string {
  const T = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes.charCodeAt(i) & 255, b = i + 1 < bytes.length ? bytes.charCodeAt(i + 1) & 255 : 0, c = i + 2 < bytes.length ? bytes.charCodeAt(i + 2) & 255 : 0;
    const trip = (a << 16) | (b << 8) | c;
    out += T.charAt((trip >> 18) & 63) + T.charAt((trip >> 12) & 63) + (i + 1 < bytes.length ? T.charAt((trip >> 6) & 63) : '=') + (i + 2 < bytes.length ? T.charAt(trip & 63) : '=');
  }
  return out;
}

// ---- tone vocabulary ------------------------------------------------------------
export function note(semisFromC4: number): number { return 261.63 * Math.pow(2, semisFromC4 / 12); }

/** The sounds every view gets unless it says otherwise. */
export const DEFAULT_SOUNDS: { [e: string]: Tone[] } = {
  key: [{ w: 'SQ', f: 1400, ms: 10 }],
  back: [{ w: 'SQ', f: 900, ms: 10 }],
  found: [{ w: 'SIN', f: note(0), ms: 60 }, { w: 'SIN', f: note(7), ms: 90 }],
  notfound: [{ w: 'SAW', f: 220, ms: 70 }, { w: 'SAW', f: 180, ms: 110 }],
  badpass: [{ w: 'SAW', f: 110, ms: 180 }],
  locked: [{ w: 'SAW', f: 110, ms: 120 }, { w: 'SILENCE', f: 100, ms: 60 }, { w: 'SAW', f: 90, ms: 220 }],
  success: [{ w: 'SIN', f: note(0), ms: 90 }, { w: 'SIN', f: note(4), ms: 90 }, { w: 'SIN', f: note(7), ms: 140 }, { w: 'SIN', f: note(12), ms: 260 }],
  panel: [{ w: 'SIN', f: 880, ms: 30 }],
  panelclose: [{ w: 'SIN', f: 660, ms: 30 }],
  invalid: [{ w: 'SQ', f: 200, ms: 90 }],
  accepted: [{ w: 'SIN', f: note(7), ms: 60 }, { w: 'SIN', f: note(12), ms: 120 }],
  sent: [{ w: 'SIN', f: note(12), ms: 50 }, { w: 'SIN', f: note(19), ms: 110 }],
  new: [{ w: 'SIN', f: note(5), ms: 80 }, { w: 'SIN', f: note(9), ms: 80 }, { w: 'SIN', f: note(12), ms: 160 }],
};
