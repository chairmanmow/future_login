/**
 * Background tunes: a small chip sequencer and one short loop per view
 * whose bed is music rather than a recording. Each voice is a string of
 * notes ("c#4/2": C sharp, octave 4, two sixteenths; "r" rests; the length
 * carries until it changes), rendered as square, triangle, saw or noise at
 * 11025 Hz 8-bit, so a loop is a hundred kilobytes and renders in well
 * under a second on the BBS when its file is missing.
 *
 * Melodies that are not original here are public domain: Korobeiniki (trad.,
 * the Tetris tune), In the Hall of the Mountain King (Grieg, 1875), The Blue
 * Danube (Strauss, 1866), The Entertainer (Joplin,
 * 1902), the William Tell finale (Rossini, 1829).
 */
import { wavHeader } from './apc';
import { AMBIENT_RATE, AmbientKind, sample8 } from './ambient';

export type Wave = 'sq' | 'sq25' | 'tri' | 'saw' | 'noise';

export interface Voice {
  wave: Wave;
  /** Mix level 0..1. */
  gain: number;
  notes: string;
  /** Exponential decay time in seconds; none = organ-like sustain. */
  decay?: number;
}

export interface Tune { bpm: number; voices: Voice[] }

const R = AMBIENT_RATE;
const SEMI: { [k: string]: number } = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

interface Ev { at: number; len: number; freq: number; drum: string }

/** Frequency of "c#4"; null for a rest or a drum token. */
export function freqOf(tok: string): number | null {
  const m = /^([a-g])(#|b)?(\d)$/.exec(tok);
  if (!m) return null;
  const midi = (SEMI[m[1] as string] as number) + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (parseInt(m[3] as string, 10) + 1) * 12;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Parse a voice into events; returns the total length in sixteenths. */
export function parseNotes(notes: string, sxSamples: number): { events: Ev[]; sixteenths: number } {
  const out: Ev[] = [];
  const toks = notes.replace(/\s+/g, ' ').replace(/^ | $/g, '').split(' ');
  let len = 4, at = 0;
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i] as string;
    if (!tok) continue;
    const slash = tok.indexOf('/');
    const name = slash >= 0 ? tok.substr(0, slash) : tok;
    if (slash >= 0) len = Math.max(1, parseInt(tok.substr(slash + 1), 10) || len);
    const f = freqOf(name);
    out.push({ at: Math.floor(at * sxSamples), len: Math.floor(len * sxSamples), freq: f || 0, drum: f || name === 'r' ? '' : name });
    at += len;
  }
  return { events: out, sixteenths: at };
}

function osc(wave: Wave, ph: number): number {
  switch (wave) {
    case 'sq': return ph < 0.5 ? 1 : -1;
    case 'sq25': return ph < 0.25 ? 0.75 : -0.25;
    case 'tri': return 1 - 4 * Math.abs(ph - 0.5);
    case 'saw': return 2 * ph - 1;
    default: return 0;
  }
}

/** Render a tune: all voices start together and the loop is the longest voice. */
export function tuneWav(tune: Tune, rng: () => number): string {
  const sx = R * 60 / tune.bpm / 4;
  const voices = tune.voices.map((v) => ({ v: v, p: parseNotes(v.notes, sx), i: 0, ph: 0, lp: 0 }));
  let total = 0;
  for (let k = 0; k < voices.length; k++) total = Math.max(total, (voices[k] as { p: { sixteenths: number } }).p.sixteenths);
  const n = Math.floor(total * sx);
  let out = '';
  for (let i = 0; i < n; i++) {
    let mix = 0;
    for (let k = 0; k < voices.length; k++) {
      const vc = voices[k] as { v: Voice; p: { events: Ev[] }; i: number; ph: number; lp: number };
      const evs = vc.p.events;
      while (vc.i < evs.length && i >= (evs[vc.i] as Ev).at + (evs[vc.i] as Ev).len) vc.i++;
      const ev = evs[vc.i];
      if (!ev || i < ev.at) continue;
      const pos = (i - ev.at) / R, gate = ev.len / R * 0.9;
      if (pos >= gate) continue;
      let env = Math.min(1, pos / 0.004) * Math.min(1, (gate - pos) / 0.008);
      if (vc.v.decay) env *= Math.exp(-pos / vc.v.decay);
      let s = 0;
      if (vc.v.wave === 'noise') {
        const white = rng() * 2 - 1;
        if (ev.drum === 'k') { s = Math.sin(2 * Math.PI * (40 + 110 * Math.exp(-pos / 0.04)) * pos) * Math.exp(-pos / 0.1) * 1.4 + white * Math.exp(-pos / 0.01) * 0.5; }
        else if (ev.drum === 's') { vc.lp += (white - vc.lp) * 0.5; s = vc.lp * Math.exp(-pos / 0.08) * 1.2 + Math.sin(2 * Math.PI * 180 * pos) * Math.exp(-pos / 0.03) * 0.5; }
        else if (ev.drum === 'h') { s = white * Math.exp(-pos / 0.025) * 0.5; }
        else continue;
        env = 1;
      } else {
        vc.ph += ev.freq / R; if (vc.ph >= 1) vc.ph -= 1;
        s = osc(vc.v.wave, vc.ph);
      }
      mix += s * env * vc.v.gain;
    }
    mix = mix / (1 + Math.abs(mix) * 0.25);
    const edge = Math.min(i, n - 1 - i);
    if (edge < 60) mix *= edge / 60;
    out += sample8(mix);
  }
  return wavHeader(out.length, R) + out;
}

// ---- the tunes, by the bed kind of the view that loops them ----

/** Repeat a bar string n times. */
function x(bar: string, n: number): string { let s = ''; for (let i = 0; i < n; i++) s += ' ' + bar; return s + ' '; }
/** Alternating eighths between two notes, a bar's worth. */
function pump(lo: string, hi: string): string { return x(lo + '/2 ' + hi + '/2', 4); }
const ROCK = x('k/2 h/2 s/2 h/2', 2);
const FOUR = x('k/2 h/2 s/2 h/2 k/2 h/2 s/2 h/2', 1);

export const TUNES: { [kind: string]: Tune } = {
  // Cold Start: a boot-up riff
  fans: { bpm: 160, voices: [
    { wave: 'sq', gain: 0.28, decay: 0.25, notes: 'c5/2 e5/2 g5/2 b5/2 c6/4 g5/2 e5/2 a4/2 c5/2 e5/2 g5/2 a5/4 e5/2 c5/2 f4/2 a4/2 c5/2 e5/2 f5/4 c5/2 a4/2 g4/2 b4/2 d5/2 f5/2 g5/4 d5/2 b4/2 c5/2 e5/2 g5/2 b5/2 c6/4 g5/2 e5/2 a4/2 c5/2 e5/2 g5/2 a5/4 e5/2 c5/2 f4/2 a4/2 c5/2 e5/2 f5/4 a5/2 c6/2 g5/2 f5/2 e5/2 d5/2 c6/8' },
    { wave: 'sq25', gain: 0.3, notes: pump('c2', 'c3') + pump('a1', 'a2') + pump('f1', 'f2') + pump('g1', 'g2') + pump('c2', 'c3') + pump('a1', 'a2') + pump('f1', 'f2') + 'g1/2 g2/2 g1/2 g2/2 c2/8' },
    { wave: 'noise', gain: 0.35, notes: x(ROCK, 8) },
  ] },
  // Doorman: elevator bossa
  street: { bpm: 140, voices: [
    { wave: 'tri', gain: 0.45, decay: 0.6, notes: 'e5/4 g5/2 r/2 b5/4 a5/2 g5/2 e5/8 r/4 d5/2 e5/2 f5/4 a5/2 r/2 c6/4 b5/2 a5/2 g5/8 r/8 d5/4 f5/2 r/2 a5/4 g5/2 f5/2 e5/8 r/4 c5/2 d5/2 e5/4 g5/2 r/2 b5/4 a5/2 g5/2 c6/8 r/8' },
    { wave: 'sq25', gain: 0.22, decay: 0.5, notes: x('c2/6 g2/2 c2/4 g2/4', 2) + x('f2/6 c3/2 f2/4 c3/4', 1) + x('g2/6 d3/2 g2/4 d3/4', 1) + x('d2/6 a2/2 d2/4 a2/4', 1) + x('g2/6 d3/2 g2/4 d3/4', 1) + x('c2/6 g2/2 c2/4 g2/4', 2) },
    { wave: 'noise', gain: 0.18, notes: x('k/2 h/2 h/2 k/2 h/2 h/2 k/2 h/2', 8) },
  ] },
  // Vault: In the Hall of the Mountain King
  vault: { bpm: 150, voices: [
    { wave: 'sq', gain: 0.3, decay: 0.3, notes: 'b3/2 c#4/2 d4/2 e4/2 f#4/2 d4/2 f#4/4 f4/2 c#4/2 f4/4 e4/2 c4/2 e4/4 b3/2 c#4/2 d4/2 e4/2 f#4/2 d4/2 f#4/2 b4/2 a4/2 f#4/2 d4/2 f#4/2 a4/8 f#4/2 g#4/2 a4/2 b4/2 c#5/2 a4/2 c#5/4 c5/2 g#4/2 c5/4 b4/2 g4/2 b4/4 f#4/2 g#4/2 a4/2 b4/2 c#5/2 a4/2 c#5/2 f#5/2 e5/2 c#5/2 a4/2 c#5/2 e5/8' },
    { wave: 'sq25', gain: 0.28, decay: 0.12, notes: x('b1/2 r/2', 4) + 'f2/2 r/2 f2/2 r/2 e2/2 r/2 e2/2 r/2' + x('b1/2 r/2', 6) + 'f#2/2 r/2 f#2/2 r/2' + x('f#2/2 r/2', 4) + 'c3/2 r/2 c3/2 r/2 b2/2 r/2 b2/2 r/2' + x('f#2/2 r/2', 6) + 'c#3/2 r/2 c#3/2 r/2' },
    { wave: 'noise', gain: 0.3, notes: x('k/4 h/4', 16) },
  ] },
  // High Score: Korobeiniki
  arcade: { bpm: 160, voices: [
    { wave: 'sq', gain: 0.3, decay: 0.4, notes: 'e5/4 b4/2 c5/2 d5/4 c5/2 b4/2 a4/4 a4/2 c5/2 e5/4 d5/2 c5/2 b4/6 c5/2 d5/4 e5/4 c5/4 a4/4 a4/4 r/4 r/2 d5/4 f5/2 a5/4 g5/2 f5/2 e5/6 c5/2 e5/4 d5/2 c5/2 b4/4 b4/2 c5/2 d5/4 e5/4 c5/4 a4/4 a4/4 r/4' },
    { wave: 'sq25', gain: 0.3, notes: pump('e2', 'e3') + pump('a1', 'a2') + pump('g#1', 'g#2') + 'a1/2 a2/2 a1/2 a2/2 e2/2 e3/2 e2/2 e3/2' + pump('d2', 'd3') + pump('c2', 'c3') + pump('b1', 'b2') + 'a1/2 a2/2 a1/2 a2/2 e2/2 e3/2 e2/2 e3/2' },
    { wave: 'noise', gain: 0.32, notes: x(ROCK, 8) },
  ] },
  // Stack: an arpeggio with the machines
  machine: { bpm: 150, voices: [
    { wave: 'sq', gain: 0.24, decay: 0.15, notes: x('a4/1 c5/1 e5/1 a5/1 e5/1 c5/1 a4/1 c5/1 e5/1 a5/1 e5/1 c5/1 a4/1 c5/1 e5/1 a5/1', 2) + x('f4/1 a4/1 c5/1 f5/1 c5/1 a4/1 f4/1 a4/1 c5/1 f5/1 c5/1 a4/1 f4/1 a4/1 c5/1 f5/1', 2) + x('c5/1 e5/1 g5/1 c6/1 g5/1 e5/1 c5/1 e5/1 g5/1 c6/1 g5/1 e5/1 c5/1 e5/1 g5/1 c6/1', 2) + 'g4/1 b4/1 d5/1 g5/1 d5/1 b4/1 g4/1 b4/1 d5/1 g5/1 d5/1 b4/1 g4/1 b4/1 d5/1 g5/1 e4/1 g#4/1 b4/1 e5/1 b4/1 g#4/1 e4/1 g#4/1 b4/1 e5/1 b4/1 g#4/1 e4/1 g#4/1 b4/1 e5/1' },
    { wave: 'sq25', gain: 0.3, notes: x('a2/2 a2/2 a2/2 a3/2 a2/2 a2/2 a3/2 a2/2', 2) + x('f2/2 f2/2 f2/2 f3/2 f2/2 f2/2 f3/2 f2/2', 2) + x('c2/2 c2/2 c2/2 c3/2 c2/2 c2/2 c3/2 c2/2', 2) + 'g2/2 g2/2 g2/2 g3/2 g2/2 g2/2 g3/2 g2/2 e2/2 e2/2 e2/2 e3/2 e2/2 e2/2 e3/2 e2/2' },
    { wave: 'noise', gain: 0.35, notes: x(FOUR, 8) },
  ] },
  // Orbit: The Blue Danube
  space: { bpm: 200, voices: [
    { wave: 'tri', gain: 0.5, decay: 0.8, notes: 'd4/4 d4/4 f#4/4 a4/4 a4/4 r/4 a5/4 a5/4 r/4 f#5/4 f#5/4 r/4 d4/4 d4/4 f#4/4 a4/4 a4/4 r/4 g5/4 g5/4 r/4 e5/4 e5/4 r/4 c#4/4 c#4/4 e4/4 g4/4 g4/4 r/4 g5/4 g5/4 r/4 e5/4 e5/4 r/4 c#4/4 c#4/4 e4/4 g4/4 g4/4 r/4 f#5/4 f#5/4 r/4 d5/4 d5/4 r/4' },
    { wave: 'sq25', gain: 0.22, decay: 0.3, notes: x('d2/4 a3/4 a3/4', 6) + x('a2/4 g3/4 g3/4', 2) + x('a2/4 g3/4 g3/4', 6) + x('d2/4 a3/4 a3/4', 2) },
  ] },
  // Lighthouse: a jig
  sea: { bpm: 125, voices: [
    { wave: 'sq', gain: 0.28, decay: 0.5, notes: 'd4/4 e4/2 f4/4 g4/2 a4/4 a4/2 a4/6 g4/4 f4/2 e4/4 d4/2 e4/12 d4/4 e4/2 f4/4 g4/2 a4/4 c5/2 a4/6 g4/4 f4/2 e4/4 c4/2 d4/12' },
    { wave: 'sq25', gain: 0.26, decay: 0.4, notes: 'd2/6 d2/6 d2/6 d2/6 c2/6 c2/6 a1/6 a1/6 d2/6 d2/6 f2/6 f2/6 c2/6 c2/6 d2/6 d2/6' },
    { wave: 'noise', gain: 0.25, notes: x('k/4 h/2 s/4 h/2', 8) },
  ] },
  // Switchboard: The Entertainer
  office: { bpm: 180, voices: [
    { wave: 'sq', gain: 0.28, decay: 0.35, notes: 'r/13 d4/1 d#4/1 e4/1 c5/2 e4/1 c5/2 e4/1 c5/7 c5/1 d5/1 d#5/1 e5/1 c5/1 d5/1 e5/2 b4/1 d5/2 c5/4 r/1 d4/1 d#4/1 e4/1 c5/2 e4/1 c5/2 e4/1 c5/7 c5/1 d5/1 d#5/1 e5/1 c5/1 d5/1 e5/2 b4/1 d5/2 c5/8' },
    { wave: 'tri', gain: 0.4, notes: 'r/16 c2/2 g3/2 g2/2 g3/2 c2/2 g3/2 g2/2 g3/2 g2/2 f3/2 d2/2 f3/2 g2/2 f3/2 c2/2 e3/2 c2/2 g3/2 g2/2 g3/2 c2/2 g3/2 g2/2 g3/2 g2/2 f3/2 d2/2 f3/2 c2/2 e3/2 c2/4' },
  ] },
  // Marquee: a fanfare
  cinema: { bpm: 150, voices: [
    { wave: 'sq', gain: 0.26, decay: 0.5, notes: 'c5/2 c5/2 c5/4 e5/4 g5/4 c6/8 g5/4 e5/4 a4/2 a4/2 a4/4 c5/4 e5/4 a5/8 e5/4 c5/4 f4/2 f4/2 f4/4 a4/4 c5/4 f5/8 c5/4 a4/4 g4/2 g4/2 g4/4 b4/4 d5/4 g5/8 r/8' },
    { wave: 'tri', gain: 0.35, decay: 0.5, notes: 'e4/2 e4/2 e4/4 g4/4 c5/4 e5/8 c5/4 g4/4 c4/2 c4/2 c4/4 e4/4 a4/4 c5/8 a4/4 e4/4 a3/2 a3/2 a3/4 c4/4 f4/4 a4/8 f4/4 c4/4 b3/2 b3/2 b3/4 d4/4 g4/4 b4/8 r/8' },
    { wave: 'sq25', gain: 0.26, notes: x('c2/4 c3/4 c2/4 c3/4', 2) + x('a1/4 a2/4 a1/4 a2/4', 2) + x('f1/4 f2/4 f1/4 f2/4', 2) + x('g1/4 g2/4 g1/4 g2/4', 2) },
    { wave: 'noise', gain: 0.3, notes: x('k/4 s/4 k/4 s/4', 8) },
  ] },
  // Platform: a train chug
  platform: { bpm: 160, voices: [
    { wave: 'sq', gain: 0.27, decay: 0.3, notes: 'e5/2 e5/2 g5/4 e5/4 d5/4 c5/2 c5/2 e5/4 c5/4 b4/4 a4/2 a4/2 c5/4 a4/4 g4/4 b4/4 d5/4 g5/8 e5/2 e5/2 g5/4 e5/4 d5/4 c5/2 c5/2 e5/4 c5/4 b4/4 a4/2 a4/2 c5/4 e5/4 d5/4 c5/8 r/8' },
    { wave: 'sq25', gain: 0.3, notes: x('c2/2', 8) + x('a1/2', 8) + x('f1/2', 8) + x('g1/2', 8) + x('c2/2', 8) + x('a1/2', 8) + x('f1/2', 8) + x('g1/2', 4) + x('c2/2', 4) },
    { wave: 'noise', gain: 0.3, notes: x('k/2 h/1 h/1 s/2 h/1 h/1', 16) },
  ] },
  // Darkroom: slow jazz
  darkroom: { bpm: 110, voices: [
    { wave: 'tri', gain: 0.5, decay: 1.0, notes: 'd5/4 f5/4 a5/6 g5/2 f5/4 e5/4 d5/8 e5/4 g5/4 b5/6 a5/2 g5/4 f5/4 e5/8 a4/4 c5/4 e5/4 g5/4 f5/2 e5/2 d5/12' },
    { wave: 'sq25', gain: 0.22, decay: 0.5, notes: 'd2/4 f2/4 a2/4 c3/4 g2/4 b2/4 d3/4 f3/4 c2/4 e2/4 g2/4 b2/4 a2/4 c#3/4 e3/4 g3/4 d2/4 f2/4 a2/4 c3/4 g2/4 c2/4 g2/4 c2/4' },
    { wave: 'noise', gain: 0.14, notes: x('h/4 h/2 h/2 h/4 h/2 h/2', 6) },
  ] },
  // Newsroom: the William Tell finale
  newsroom: { bpm: 180, voices: [
    { wave: 'sq', gain: 0.28, decay: 0.2, notes: x('e5/1 e5/1 e5/2 e5/1 e5/1 e5/2 e5/1 e5/1 e5/2 c5/1 e5/1 g5/2', 2) + 'g5/1 g5/1 g5/2 a5/1 a5/1 a5/2 g5/1 g5/1 f5/2 e5/1 e5/1 d5/2 c5/1 c5/1 c5/2 d5/1 d5/1 d5/2 e5/1 e5/1 c5/2 e5/1 e5/1 g5/2' + x('e5/1 e5/1 e5/2 e5/1 e5/1 e5/2 e5/1 e5/1 e5/2 c5/1 e5/1 g5/2', 2) + 'g5/1 g5/1 g5/2 a5/1 a5/1 a5/2 g5/1 g5/1 f5/2 e5/1 e5/1 d5/2 c5/1 c5/1 c5/2 e5/1 e5/1 e5/2 c5/8' },
    { wave: 'sq25', gain: 0.3, decay: 0.12, notes: x('c2/2', 16) + x('g1/2', 8) + x('c2/2', 8) + x('c2/2', 16) + x('g1/2', 8) + x('c2/2', 8) },
    { wave: 'noise', gain: 0.3, notes: x('k/1 k/1 s/2', 32) },
  ] },
};

/** True when a view's bed is a tune rather than a recording or a sketch. */
export function tuneFor(kind: AmbientKind): Tune | null { return TUNES[kind] || null; }
