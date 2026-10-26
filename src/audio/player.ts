/**
 * Detection and playback on top of TerminalIo. The ladder is the one
 * fl_records uses: the feature query first, then a silent clip with a drain
 * notify for sinks that answer APC but not the query. No sound without a
 * positive answer, and never gated on cterm_version.
 */
import { TerminalIo } from '../runtime/types';
import { Now } from '../probe/size';
import {
  apcFeatureQuery, apcStore, apcLoad, apcQueue, apcFlush, apcVolume, apcUpdate, tonesWire, silentWav, ambientWav, base64,
  Tone, AmbientKind, FX_CHANNEL, AMBIENT_CHANNEL, AMBIENT_SLOT, PROBE_SLOT,
} from './apc';

export type SinkKind = 'none' | 'syncterm' | 'apc';

/** Read bytes until `pattern` matches or the deadline passes; other bytes go back. */
function waitFor(term: TerminalIo, pattern: RegExp, timeoutMs: number, now: Now): boolean {
  const deadline = now() + Math.max(1, timeoutMs);
  let buf = '';
  let hit = false;
  while (buf.length < 1024 && now() < deadline) {
    const remaining = deadline - now();
    const v = term.readByte(Math.max(1, Math.min(50, remaining)));
    if (v < 0) continue;
    buf += String.fromCharCode(v & 255);
    const m = pattern.exec(buf);
    if (m) { hit = true; buf = buf.substring(0, m.index || 0) + buf.substring((m.index || 0) + m[0].length); break; }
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

export class Player {
  kind: SinkKind;
  private isMuted: boolean;
  private ambientKind: AmbientKind = 'none';
  private ambientUploaded: { [k: string]: boolean } = {};

  constructor(private term: TerminalIo, kind: SinkKind, muted: boolean, private rng: () => number) {
    this.kind = kind;
    this.isMuted = muted;
    if (this.on()) this.term.write(apcVolume(FX_CHANNEL, 60) + apcVolume(AMBIENT_CHANNEL, 25));
  }

  supported(): boolean { return this.kind !== 'none'; }
  muted(): boolean { return this.isMuted; }
  private on(): boolean { return this.supported() && !this.isMuted; }

  setMuted(m: boolean): void {
    this.isMuted = m;
    if (!this.supported()) return;
    if (m) this.term.write(apcFlush(FX_CHANNEL) + apcFlush(AMBIENT_CHANNEL));
    else if (this.ambientKind !== 'none') this.startAmbient(this.ambientKind);
  }

  play(tones: Tone[] | undefined): void {
    if (!tones || !tones.length || !this.on()) return;
    this.term.write(tonesWire(tones));
  }

  /** Upload (once) and loop an ambient bed; 'none' stops it. */
  ambient(kind: AmbientKind): void {
    this.ambientKind = kind;
    if (!this.supported()) return;
    if (kind === 'none') { this.term.write(apcFlush(AMBIENT_CHANNEL)); return; }
    if (!this.isMuted) this.startAmbient(kind);
  }

  private startAmbient(kind: AmbientKind): void {
    const name = 'fl-' + kind + '.wav';
    let s = apcFlush(AMBIENT_CHANNEL);
    if (!this.ambientUploaded[kind]) { s += apcStore(name, base64(ambientWav(kind, 2, this.rng))); this.ambientUploaded[kind] = true; }
    s += apcLoad(AMBIENT_SLOT, name) + apcQueue(AMBIENT_CHANNEL, AMBIENT_SLOT, true);
    this.term.write(s);
  }

  /** Silence everything; called before the handoff. */
  stop(): void {
    if (!this.supported()) return;
    this.term.write(apcFlush(FX_CHANNEL) + apcFlush(AMBIENT_CHANNEL));
  }
}
