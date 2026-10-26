/**
 * Terminal size by parked-cursor CPR: save the cursor, park it at 999;999
 * (the terminal clamps to its real corner), ask where it is, restore.
 * CSI s/u, not ESC 7/8: fTelnet prints ESC 7 as text.
 */
import { TerminalIo } from '../runtime/types';
import { Size } from '../views/view';

export const SIZE_PROBE = '\x1b[s\x1b[999;999H\x1b[6n\x1b[u';

export type Now = () => number;

export function probeSize(term: TerminalIo, timeoutMs: number, now: Now): Size | null {
  if (!term.ansi()) return null;
  term.write(SIZE_PROBE);
  return readCpr(term, timeoutMs, now);
}

/** Read a CSI row;col R reply; other bytes go back to the input queue. */
export function readCpr(term: TerminalIo, timeoutMs: number, now: Now): Size | null {
  const deadline = now() + Math.max(1, timeoutMs);
  let captured = '';
  const pattern = /\x1b\[(\d+);(\d+)R/;
  while (captured.length < 64 && now() < deadline) {
    const remaining = deadline - now();
    const v = term.readByte(Math.max(1, Math.min(50, remaining)));
    if (v < 0) continue;
    captured += String.fromCharCode(v & 255);
    const m = pattern.exec(captured);
    if (m) {
      const idx = m.index || 0;
      const leftovers = captured.substring(0, idx) + captured.substring(idx + m[0].length);
      if (leftovers) term.unget(leftovers);
      const rows = parseInt(m[1] as string, 10), cols = parseInt(m[2] as string, 10);
      if (rows >= 10 && cols >= 40 && rows <= 200 && cols <= 400) return { cols: cols, rows: rows };
      return null;
    }
  }
  if (captured) term.unget(captured);
  return null;
}
