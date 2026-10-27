/**
 * Detection and playback on top of TerminalIo. The ladder is the one
 * fl_records uses: the feature query first, then a silent clip with a drain
 * notify for sinks that answer APC but not the query. No sound without a
 * positive answer, and never gated on cterm_version.
 *
 * Sounds are files first: sounds/<view>/intro.*, loop.* and <event>.* (with
 * sounds/common/<event>.* behind them) are uploaded into the terminal's
 * cache, skipping what a returning caller's terminal still holds (the C;L
 * listing carries an MD5 per file), one file per pump so the uploads never
 * swamp the link. A view with no file gets the synthesized fallback.
 *
 * The bed is never queued with the protocol's loop flag: one sink in use
 * plays a queued clip once and ignores the flag, and on the other a looping
 * clip would play forever ahead of anything queued behind it. Instead the
 * cached clip is queued twice to start and one more copy is appended just
 * before the playing one ends, which both sinks play gapless from their FIFO.
 */
import { TerminalIo, SoundSource, Tier } from '../runtime/types';
import { Now } from '../probe/size';
import {
  apcFeatureQuery, apcStore, apcLoad, apcQueue, apcFlush, apcVolume, apcUpdate, apcCacheList, tonesWire, silentWav, ambientWav, base64, wavSeconds,
  Tone, AmbientKind, FX_CHANNEL, AMBIENT_CHANNEL, AMBIENT_SLOT, PROBE_SLOT, FILE_SLOT,
} from './apc';
import { fxWav, FxKind } from './fx';
import { tuneFor, tuneWav, Tune } from './tunes';

export type SinkKind = 'none' | 'syncterm' | 'apc';

/** Read bytes until `pattern` matches or the deadline passes; other bytes go back. */
function waitFor(term: TerminalIo, pattern: RegExp, timeoutMs: number, now: Now): RegExpExecArray | null {
  const deadline = now() + Math.max(1, timeoutMs);
  let buf = '';
  let hit: RegExpExecArray | null = null;
  while (buf.length < 65536 && now() < deadline) {
    const remaining = deadline - now();
    const v = term.readByte(Math.max(1, Math.min(50, remaining)));
    if (v < 0) continue;
    buf += String.fromCharCode(v & 255);
    const m = pattern.exec(buf);
    if (m) { hit = m; buf = buf.substring(0, m.index || 0) + buf.substring((m.index || 0) + m[0].length); break; }
  }
  if (buf) term.unget(buf);
  return hit;
}

export function detectSink(term: TerminalIo, now: Now): SinkKind {
  if (!term.ansi()) return 'none';
  term.write(apcFeatureQuery());
  if (waitFor(term, /\x1b\[=7;100;1n/, 700, now)) return 'syncterm';
  term.write(apcStore('fl-probe.wav', base64(silentWav())) + apcLoad(PROBE_SLOT, 'fl-probe.wav') + apcUpdate(FX_CHANNEL) + apcQueue(FX_CHANNEL, PROBE_SLOT));
  if (waitFor(term, /\x1b\[=7;2;0n/, 1200, now)) return 'apc';
  return 'none';
}

/** The terminal's cache listing: wire name -> md5, from a C;L reply. */
export function parseCacheList(reply: string): { [name: string]: string } {
  const out: { [name: string]: string } = {};
  const lines = reply.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = /^([^\t\r]+)\t([0-9a-fA-F]{32})/.exec(lines[i] as string);
    if (m) out[m[1] as string] = (m[2] as string).toLowerCase();
  }
  return out;
}

/** Ask the terminal what fl-* files it already holds; '' when it does not answer. */
export function readCacheList(term: TerminalIo, now: Now): string {
  term.write(apcCacheList('fl-*'));
  const m = waitFor(term, /\x1b_SyncTERM:C;L([\s\S]*?)(?:\x1b\\|\x9c)/, 1200, now);
  return m ? (m[1] as string) : '';
}

export interface SoundFile { role: string; name: string; data: string; md5: string }

/** The wire name of a view's synthesized bed: a tune where one is written, else the sketch. */
export function bedName(kind: AmbientKind): string { return (tuneFor(kind) ? 'fl-tune-' : 'fl-bed-') + kind + '.wav'; }

/** The events a view may back with a file. */
export const EVENT_ROLES = ['key', 'back', 'found', 'notfound', 'badpass', 'locked', 'success', 'panel', 'panelclose', 'invalid', 'accepted', 'sent', 'new'];
const EXTS = ['wav', 'ogg', 'flac', 'mp3'];

/** Upload caps per tier, raw bytes per file; a bigger file is left to the fallback. */
export const FILE_CAP: { [t: string]: number } = { full: 1500000, lite: 200000, static: 0 };

/** A view's files from the source: intro, loop and events, common/ behind the view's own. */
export function filesFor(src: SoundSource, viewId: string, hash: (s: string) => string, cap: number): SoundFile[] {
  const all = src.list();
  const have: { [rel: string]: boolean } = {};
  for (let i = 0; i < all.length; i++) have[all[i] as string] = true;
  const pick = (dir: string, role: string): string | null => {
    for (let e = 0; e < EXTS.length; e++) { const rel = dir + '/' + role + '.' + EXTS[e]; if (have[rel]) return rel; }
    return null;
  };
  const out: SoundFile[] = [];
  const roles = ['intro', 'loop'].concat(EVENT_ROLES);
  for (let r = 0; r < roles.length; r++) {
    const role = roles[r] as string;
    const rel = pick(viewId, role) || (role !== 'intro' && role !== 'loop' ? pick('common', role) : null);
    if (!rel) continue;
    const data = src.read(rel);
    if (!data || data.length > cap) continue;
    const ext = rel.substr(rel.lastIndexOf('.'));
    out.push({ role: role, name: 'fl-' + rel.substr(0, rel.indexOf('/')) + '-' + role + ext, data: data, md5: hash(data).toLowerCase() });
  }
  return out;
}

export class Player {
  kind: SinkKind;
  private isMuted: boolean;
  private ambientKind: AmbientKind = 'none';
  private ambientUploaded: { [k: string]: boolean } = {};
  private ambientSeconds: { [k: string]: number } = {};
  private cached: { [name: string]: string } = {};
  /** Files staged for this view, by role, once their upload has been sent. */
  private ready: { [role: string]: string } = {};
  private queue: SoundFile[] = [];
  private lastUpload = 0;
  private loopWanted = false;
  private pumpGapMs = 300;
  /** Seconds in the view's loop file, read from its header; 0 = unknown. */
  private loopFileSeconds = 0;
  /** The bed being kept going: its cached name, length and when the next copy is due. */
  private loopName = '';
  private loopSeconds = 0;
  private loopNextAt = 0;
  /** Queue the next copy this far into the playing one, so the door's clock running slow never leaves a gap. */
  private static LOOP_AHEAD = 0.9;
  /** Length of a synthesized bed. */
  static AMBIENT_SECONDS = 4;

  constructor(private term: TerminalIo, kind: SinkKind, muted: boolean, private rng: () => number, private now: () => number = () => 0) {
    this.kind = kind;
    this.isMuted = muted;
    if (this.on()) this.term.write(apcVolume(FX_CHANNEL, 60) + apcVolume(AMBIENT_CHANNEL, 25));
  }

  supported(): boolean { return this.kind !== 'none'; }
  muted(): boolean { return this.isMuted; }
  private on(): boolean { return this.supported() && !this.isMuted; }

  /** What the terminal already holds, from a C;L reply. */
  setCache(listing: string): void { this.cached = parseCacheList(listing); }

  /** Stage a view's files: the intro goes up now, the rest one per pump. Returns the bytes that went out. */
  prepare(files: SoundFile[], tier: Tier): number {
    this.ready = {};
    this.queue = [];
    this.loopWanted = false;
    this.pumpGapMs = tier === 'full' ? 300 : 700;
    if (!this.supported()) return 0;
    // the view is changing: nothing of the old one plays on while the new files travel
    this.term.write(apcFlush(FX_CHANNEL));
    this.stopBed();
    let sent = 0;
    for (let i = 0; i < files.length; i++) {
      const f = files[i] as SoundFile;
      if (f.role === 'intro') sent += this.send(f); else this.queue.push(f);
    }
    return sent;
  }

  /** The bytes written for the file: none when the terminal's cache already holds it. */
  private send(f: SoundFile): number {
    let sent = 0;
    if (this.cached[f.name] !== f.md5) { const w = apcStore(f.name, base64(f.data)); this.term.write(w); this.cached[f.name] = f.md5; sent = w.length; }
    this.ready[f.role] = f.name;
    if (f.role === 'loop') { this.loopFileSeconds = wavSeconds(f.data); if (this.loopWanted && !this.isMuted) this.startLoop(); }
    return sent;
  }

  /**
   * Called every loop tick: drip one queued upload at a time. Returns the
   * bytes that went out, so the caller can keep its link timing clear of them.
   */
  pump(nowMs: number): number {
    this.keepLooping(nowMs);
    if (!this.queue.length || nowMs - this.lastUpload < this.pumpGapMs) return 0;
    this.lastUpload = nowMs;
    return this.send(this.queue.shift() as SoundFile);
  }

  /** Append the next copy of the bed once the playing one is nearly done. A few bytes, never counted as an upload. */
  private keepLooping(nowMs: number): void {
    if (!this.loopName || this.isMuted || nowMs < this.loopNextAt) return;
    this.queueBed();
    this.loopNextAt += this.loopSeconds * 1000 * Player.LOOP_AHEAD;
  }

  private queueBed(): void {
    this.term.write(apcLoad(AMBIENT_SLOT, this.loopName) + apcQueue(AMBIENT_CHANNEL, AMBIENT_SLOT));
  }

  /** Start a bed from the terminal's cache: two copies now, one more each time the playing one nears its end. */
  private beginBed(name: string, seconds: number, prefix: string): void {
    this.term.write(prefix + apcFlush(AMBIENT_CHANNEL));
    this.loopName = name;
    this.loopSeconds = seconds;
    if (seconds <= 0) {
      // length unknown (not a WAV): the loop flag is the only option left
      this.term.write(apcLoad(AMBIENT_SLOT, name) + apcQueue(AMBIENT_CHANNEL, AMBIENT_SLOT, true));
      this.loopName = '';
      return;
    }
    this.queueBed(); this.queueBed();
    this.loopNextAt = this.now() + seconds * 1000 * Player.LOOP_AHEAD;
  }

  private stopBed(): void {
    this.loopName = '';
    this.term.write(apcFlush(AMBIENT_CHANNEL));
  }

  /** True when a file backs this role for the current view. */
  hasFile(role: string): boolean { return !!this.ready[role]; }

  private playFile(name: string): void {
    this.term.write(apcFlush(FX_CHANNEL) + apcLoad(FILE_SLOT, name) + apcQueue(FX_CHANNEL, FILE_SLOT));
  }

  setMuted(m: boolean): void {
    this.isMuted = m;
    if (!this.supported()) return;
    if (m) { this.term.write(apcFlush(FX_CHANNEL)); this.stopBed(); }
    else if (this.ready['loop'] && this.loopWanted) this.startLoop();
    else if (this.ambientKind !== 'none') this.startAmbient(this.ambientKind);
  }

  /** The view's startup effect: its file, else the synthesized sketch. Returns the bytes uploaded for it. */
  intro(fallback: FxKind | undefined): number {
    if (!this.on()) return 0;
    const name = this.ready['intro'];
    if (name) { this.playFile(name); return 0; }
    if (!fallback) return 0;
    // any earlier rendering of the sketch the terminal still holds will do
    const fx = 'fl-fx-' + fallback + '.wav';
    let sent = 0;
    if (!this.cached[fx]) { const w = apcStore(fx, base64(fxWav(fallback, this.rng))); this.term.write(w); this.cached[fx] = 'synth'; sent = w.length; }
    this.playFile(fx);
    return sent;
  }

  /** An event sound: the event's file when there is one, else the tones. */
  play(role: string, tones: Tone[] | undefined): void {
    if (!this.on()) return;
    const name = this.ready[role];
    if (name) { this.playFile(name); return; }
    if (tones && tones.length) this.term.write(tonesWire(tones));
  }

  /** Loop the view's bed: its loop file once it has landed, else the synthesized bed; 'none' stops it. Returns the bytes uploaded for it. */
  ambient(kind: AmbientKind): number {
    this.ambientKind = kind;
    this.loopWanted = kind !== 'none';
    if (!this.supported()) return 0;
    if (kind === 'none') { this.stopBed(); return 0; }
    if (this.isMuted) return 0;
    if (this.ready['loop']) { if (this.loopName !== this.ready['loop']) this.startLoop(); return 0; }
    if (this.queuedRole('loop')) return 0;
    return this.startAmbient(kind);
  }

  private queuedRole(role: string): boolean {
    for (let i = 0; i < this.queue.length; i++) if ((this.queue[i] as SoundFile).role === role) return true;
    return false;
  }

  private startLoop(): void {
    this.beginBed(this.ready['loop'] as string, this.loopFileSeconds, '');
  }

  private startAmbient(kind: AmbientKind): number {
    const name = bedName(kind);
    let s = '', seconds = Player.AMBIENT_SECONDS;
    if (!this.ambientUploaded[kind] && !this.cached[name]) {
      const tune = tuneFor(kind);
      const wav = tune ? tuneWav(tune, this.rng) : ambientWav(kind, Player.AMBIENT_SECONDS, this.rng);
      seconds = wavSeconds(wav) || seconds;
      s += apcStore(name, base64(wav)); this.ambientUploaded[kind] = true; this.ambientSeconds[kind] = seconds;
    } else seconds = this.ambientSeconds[kind] || (tuneFor(kind) ? wavSeconds(tuneWav(tuneFor(kind) as Tune, this.rng)) : seconds);
    this.beginBed(name, seconds, s);
    return s.length;
  }

  /** Silence everything; called before the handoff. */
  stop(): void {
    if (!this.supported()) return;
    this.queue = [];
    this.term.write(apcFlush(FX_CHANNEL));
    this.stopBed();
  }
}
