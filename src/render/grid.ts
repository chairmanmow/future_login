/**
 * The cell grid a view draws into: glyph, foreground, background, depth layer,
 * and an "ambient" flag the writer may use to drop cells under a byte budget.
 * Coordinates are zero-based. Colors are palette indices or rgb() values.
 */

import { BOX_SINGLE, BOX_DOUBLE } from './cp437';

export class Grid {
  cols: number;
  rows: number;
  ch: string[];
  fg: number[];
  bg: number[];
  layer: number[];
  amb: number[];
  /** Layer stamped on cells drawn from now on. */
  curLayer = 0;
  /** Ambient flag stamped on cells drawn from now on. */
  curAmbient = false;

  constructor(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    this.ch = new Array(n);
    this.fg = new Array(n);
    this.bg = new Array(n);
    this.layer = new Array(n);
    this.amb = new Array(n);
    this.clear(0);
  }

  clear(bg: number): void {
    const n = this.cols * this.rows;
    for (let i = 0; i < n; i++) { this.ch[i] = ' '; this.fg[i] = 7; this.bg[i] = bg; this.layer[i] = this.curLayer; this.amb[i] = 0; }
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows;
  }

  put(x: number, y: number, ch: string, fg?: number | null, bg?: number | null): void {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const i = y * this.cols + x;
    this.ch[i] = ch;
    if (fg !== undefined && fg !== null) this.fg[i] = fg;
    if (bg !== undefined && bg !== null) this.bg[i] = bg;
    else if ((this.bg[i] as number) < 0) this.bg[i] = 0; // a drawn cell is opaque unless told otherwise
    this.layer[i] = this.curLayer;
    this.amb[i] = this.curAmbient ? 1 : 0;
  }

  text(x: number, y: number, s: string, fg?: number | null, bg?: number | null): void {
    for (let k = 0; k < s.length; k++) this.put(x + k, y, s.charAt(k), fg, bg);
  }

  center(y: number, s: string, fg?: number | null, bg?: number | null): void {
    this.text(Math.floor((this.cols - s.length) / 2), y, s, fg, bg);
  }

  fill(x: number, y: number, w: number, h: number, ch: string, fg?: number | null, bg?: number | null): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, ch, fg, bg);
  }

  box(x: number, y: number, w: number, h: number, fg: number, bg?: number | null, dbl?: boolean): void {
    const k = dbl ? BOX_DOUBLE : BOX_SINGLE;
    for (let i = 1; i < w - 1; i++) { this.put(x + i, y, k.charAt(4), fg, bg); this.put(x + i, y + h - 1, k.charAt(4), fg, bg); }
    for (let j = 1; j < h - 1; j++) { this.put(x, y + j, k.charAt(5), fg, bg); this.put(x + w - 1, y + j, k.charAt(5), fg, bg); }
    this.put(x, y, k.charAt(0), fg, bg); this.put(x + w - 1, y, k.charAt(1), fg, bg);
    this.put(x, y + h - 1, k.charAt(2), fg, bg); this.put(x + w - 1, y + h - 1, k.charAt(3), fg, bg);
  }

  cell(x: number, y: number): { ch: string; fg: number; bg: number; layer: number } {
    const i = y * this.cols + x;
    return { ch: this.ch[i] as string, fg: this.fg[i] as number, bg: this.bg[i] as number, layer: this.layer[i] as number };
  }

  copyFrom(o: Grid): void {
    if (o.cols !== this.cols || o.rows !== this.rows) { this.cols = o.cols; this.rows = o.rows; }
    this.ch = o.ch.slice(); this.fg = o.fg.slice(); this.bg = o.bg.slice(); this.layer = o.layer.slice(); this.amb = o.amb.slice();
  }

  /** Blit another grid at an offset; cells with bg<0 are skipped (transparent). Layer and ambient come with the cell. */
  blit(src: Grid, ox: number, oy: number): void {
    for (let y = 0; y < src.rows; y++) for (let x = 0; x < src.cols; x++) {
      const i = y * src.cols + x;
      const b = src.bg[i] as number;
      if (b < 0) continue;
      const tx = ox + x, ty = oy + y;
      if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) continue;
      const j = ty * this.cols + tx;
      this.ch[j] = src.ch[i] as string; this.fg[j] = src.fg[i] as number; this.bg[j] = b; this.layer[j] = src.layer[i] as number; this.amb[j] = src.amb[i] as number;
    }
  }
}
