/**
 * 3dBBS text depth: the probe and the two wire builders from
 * mods/load/scene3d.js, which already run on the board. The writer emits the
 * layer select; this file owns the depth table.
 *
 *   APC 3DS:Query ST      -> APC 3DS:Ver;maj;min ST   (only 3dBBS answers)
 *   CSI = Ps z            select the active text layer (0..15)
 *   CSI = Ps ; Pd * z     set layer Ps depth, centi-units behind the glass (0..1800)
 */
import { TerminalIo } from '../runtime/types';
import { Now } from './size';

export const QUERY_3DS = '\x1b_3DS:Query\x1b\\';
export const MAX_TEXT_LAYERS = 16;
/** The CTerm revision the 3dBBS client reports; the cheap pre-filter. */
export const CTERM_3DBBS = 1332;

export interface Version3d { major: number; minor: number }

export function selectTextLayerSeq(layer: number): string { return '\x1b[=' + (layer | 0) + 'z'; }
export function defineTextLayerSeq(layer: number, depthWorld: number): string {
  const d = depthWorld < 0 ? 0 : depthWorld > 18 ? 18 : depthWorld;
  return '\x1b[=' + (layer | 0) + ';' + Math.round(d * 100) + '*z';
}
export function supportsTextLayers(v: Version3d | null): boolean { return !!v && (v.major > 0 || v.minor >= 3); }

/** Is this terminal even worth asking? CTerm 1.332 by the login's own probe or the BBS's. */
export function may3dbbs(ctermVersion: number, probedMinor: number): boolean {
  return ctermVersion >= CTERM_3DBBS || probedMinor === CTERM_3DBBS - 1000;
}

export function probe3d(term: TerminalIo, timeoutMs: number, now: Now): Version3d | null {
  const deadline = now() + Math.max(1, timeoutMs);
  let captured = '';
  const pattern = /\x1b_3DS:Ver;(\d+);(\d+)\x1b\\/;
  term.write(QUERY_3DS);
  while (captured.length < 256 && now() < deadline) {
    const remaining = deadline - now();
    const v = term.readByte(Math.max(1, Math.min(50, remaining)));
    if (v < 0) continue;
    captured += String.fromCharCode(v & 255);
    const m = pattern.exec(captured);
    if (m) {
      const idx = m.index || 0;
      const leftovers = captured.substring(0, idx) + captured.substring(idx + m[0].length);
      if (leftovers) term.unget(leftovers);
      return { major: parseInt(m[1] as string, 10), minor: parseInt(m[2] as string, 10) };
    }
  }
  if (captured) term.unget(captured);
  return null;
}

/** The whole 16-entry table for a band list: layer i+1 is bands[i]; layer 0 stays the glass. */
export function depthTableWire(bands: string[], depths: { [b: string]: number }, spread: number, override?: { [b: string]: number }): string {
  let out = '';
  for (let l = 0; l < MAX_TEXT_LAYERS; l++) {
    const band = bands[l - 1];
    let d = 0;
    if (l > 0 && band !== undefined) {
      const frac = depths[band];
      d = spread * (frac === undefined ? 0 : frac);
      if (override && override[band] !== undefined) d = override[band] as number;
    }
    out += defineTextLayerSeq(l, d);
  }
  return out;
}
