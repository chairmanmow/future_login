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
 *   APC SyncTERM:C;L;<glob> ST              -> APC SyncTERM:C;L <name TAB md5 lines> ST
 */
const APC = '\x1b_SyncTERM:';
const ST = '\x1b\\';

export const FX_CHANNEL = 2;
export const AMBIENT_CHANNEL = 3;
export const FX_SLOT = 2;
export const AMBIENT_SLOT = 3;
export const PROBE_SLOT = 0;
/** Sound files play from here; Queue empties the slot, so every play re-Loads from the cache. */
export const FILE_SLOT = 4;

export type Wave = 'SQ' | 'SIN' | 'SAW' | 'SILENCE';
export interface Tone { w: Wave; f: number; ms: number }

export function apcFeatureQuery(): string { return APC + 'Q;libsndfile' + ST; }
/** List the cache: the reply is APC SyncTERM:C;L then name TAB md5 lines, ST. */
export function apcCacheList(glob: string): string { return APC + 'C;L;' + glob + ST; }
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
/** Seconds of audio in a WAV, from its fmt and data chunks; 0 when it cannot be read. */
export function wavSeconds(data: string): number {
  if (data.length < 44 || data.substr(0, 4) !== 'RIFF' || data.substr(8, 4) !== 'WAVE') return 0;
  const u32 = (at: number): number => (data.charCodeAt(at) | (data.charCodeAt(at + 1) << 8) | (data.charCodeAt(at + 2) << 16)) + data.charCodeAt(at + 3) * 16777216;
  let byteRate = 0, dataBytes = 0;
  for (let at = 12; at + 8 <= data.length;) {
    const id = data.substr(at, 4), size = u32(at + 4);
    if (id === 'fmt ' && size >= 16) byteRate = u32(at + 16);
    if (id === 'data') { dataBytes = Math.min(size, data.length - at - 8); break; }
    at += 8 + size + (size & 1);
  }
  return byteRate > 0 && dataBytes > 0 ? dataBytes / byteRate : 0;
}

export function wavHeader(dataBytes: number, rate: number): string {
  return 'RIFF' + u32(36 + dataBytes) + 'WAVE' + 'fmt ' + u32(16) + u16(1) + u16(1) + u32(rate) + u32(rate) + u16(1) + u16(8) + 'data' + u32(dataBytes);
}

export { ambientWav, AMBIENT_RATE, AMBIENT_KINDS } from './ambient';
export type { AmbientKind } from './ambient';
import { AMBIENT_RATE } from './ambient';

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
