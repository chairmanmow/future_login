/**
 * Sends a grid to the terminal as the smallest ANSI that gets it there.
 *
 * - Diffs against what the terminal was last shown; only changed cells go.
 * - Encodes colors per the detected depth. Backgrounds never exceed palette 7.
 * - Emits the 3dBBS layer-select code when a cell's layer changes (off unless
 *   depth layers were enabled by the probe).
 * - Under a byte budget, ambient cells are deferred to the next flush.
 * - Never writes the bottom-right cell (CTerm ignores DECAWM).
 */
import { Grid } from './grid';
import { quantize, isRgb, toRGB, CGA_TO_ANSI } from './palette';
import { ColorDepth } from '../runtime/types';

export interface WriterSink { write(s: string): void }

export interface Cursor { x: number; y: number }

export class Writer {
  depth: ColorDepth = '16';
  /** Bytes allowed per flush; 0 = unlimited. */
  budget = 0;
  layersEnabled = false;
  private prev: Grid | null = null;
  private curFg = -1;
  private curBg = -1;
  private curLayer = 0;
  private cx = -1;
  private cy = -1;
  private cursorShown = true;
  lastBytes = 0;
  deferred = 0;

  constructor(private sink: WriterSink) { }

  /** Forget what the terminal shows; the next flush repaints everything. */
  invalidate(): void {
    this.prev = null; this.curFg = -1; this.curBg = -1; this.curLayer = 0; this.cx = -1; this.cy = -1;
  }

  /** Clear the terminal and forget state. */
  reset(): void {
    this.sink.write('\x1b[0m\x1b[2J\x1b[H');
    this.invalidate();
    this.cursorShown = true;
  }

  private sgr(fg: number, bg: number): string {
    const d = this.depth;
    const f = quantize(fg, d, false), b = quantize(bg, d, true);
    let s = '\x1b[0';
    if (d === 'true' && isRgb(f)) { const c = toRGB(f); s += ';38;2;' + c[0] + ';' + c[1] + ';' + c[2]; }
    else if (d === '256' && f > 15) s += ';38;5;' + f;
    else { if (f >= 8) s += ';1'; s += ';3' + CGA_TO_ANSI[f & 7]; }
    if (d === 'true' && isRgb(b)) { const c = toRGB(b); s += ';48;2;' + c[0] + ';' + c[1] + ';' + c[2]; }
    else if (d === '256' && b > 15) s += ';48;5;' + b;
    else s += ';4' + CGA_TO_ANSI[b & 7];
    return s + 'm';
  }

  /** Two colors encode the same way at this depth. */
  private same(a: number, b: number, isBg: boolean): boolean {
    return a === b || quantize(a, this.depth, isBg) === quantize(b, this.depth, isBg);
  }

  flush(g: Grid, cursor: Cursor | null): number {
    let out = '';
    let bytes = 0;
    let deferred = 0;
    const full = !this.prev || this.prev.cols !== g.cols || this.prev.rows !== g.rows;
    if (full) { this.prev = new Grid(g.cols, g.rows); this.prev.clear(-1); this.cx = -1; this.cy = -1; }
    const prev = this.prev as Grid;
    const budget = this.budget;
    if (this.cursorShown) { out += '\x1b[?25l'; this.cursorShown = false; }
    for (let y = 0; y < g.rows; y++) {
      for (let x = 0; x < g.cols; x++) {
        if (y === g.rows - 1 && x === g.cols - 1) continue;
        const i = y * g.cols + x;
        const ch = g.ch[i] as string, fg = g.fg[i] as number, bg = g.bg[i] as number, layer = this.layersEnabled ? (g.layer[i] as number) : 0;
        if (prev.ch[i] === ch && this.same(prev.fg[i] as number, fg, false) && this.same(prev.bg[i] as number, bg, true) && prev.layer[i] === layer) {
          // a blank cell's foreground does not matter
          continue;
        }
        if (ch === ' ' && prev.ch[i] === ' ' && this.same(prev.bg[i] as number, bg, true) && prev.layer[i] === layer) { prev.fg[i] = fg; continue; }
        if (budget && bytes + out.length > budget && g.amb[i]) { deferred++; continue; }
        let s = '';
        if (this.cx !== x || this.cy !== y) s += '\x1b[' + (y + 1) + ';' + (x + 1) + 'H';
        if (layer !== this.curLayer) { s += '\x1b[=' + layer + 'z'; this.curLayer = layer; }
        if (this.curFg < 0 || !this.same(this.curFg, fg, false) || !this.same(this.curBg, bg, true)) { s += this.sgr(fg, bg); this.curFg = fg; this.curBg = bg; }
        s += ch.charCodeAt(0) === 0x1b ? '?' : ch;
        out += s;
        prev.ch[i] = ch; prev.fg[i] = fg; prev.bg[i] = bg; prev.layer[i] = layer;
        this.cx = x + 1; this.cy = y;
        if (this.cx >= g.cols) { this.cx = -1; this.cy = -1; }
        if (out.length > 4096) { this.sink.write(out); bytes += out.length; out = ''; }
      }
    }
    if (cursor) {
      out += '\x1b[' + (cursor.y + 1) + ';' + (cursor.x + 1) + 'H\x1b[?25h';
      this.cursorShown = true; this.cx = cursor.x; this.cy = cursor.y;
    }
    if (out.length) { this.sink.write(out); bytes += out.length; }
    this.lastBytes = bytes;
    this.deferred = deferred;
    return bytes;
  }
}
