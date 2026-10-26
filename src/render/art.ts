/**
 * Logon art: .ans / .asc / .txt / .bin into a Grid, SAUCE stripped, iCE
 * removed with the Moebius "Remove iCE Colors" rule so the terminal is never
 * put into bright-background mode.
 */
import { Grid } from './grid';
import { CGA_TO_ANSI } from './palette';

export interface Sauce { cols: number; rows: number; ice: boolean; dataEnd: number }

/** Read the SAUCE trailer if present. dataEnd is where the art bytes stop. */
export function readSauce(data: string): Sauce | null {
  if (data.length < 128) return null;
  const rec = data.substr(data.length - 128);
  if (rec.substr(0, 7) !== 'SAUCE00') return null;
  const u8 = (o: number): number => rec.charCodeAt(o) & 255;
  const u16 = (o: number): number => u8(o) | (u8(o + 1) << 8);
  const u32 = (o: number): number => u16(o) | (u16(o + 2) << 16);
  const fileSize = u32(90), dataType = u8(94), fileType = u8(95), tinfo1 = u16(96), tinfo2 = u16(98), comments = u8(104), tflags = u8(105);
  let cols = 0, rows = 0, ice = false;
  if (dataType === 5) { cols = fileType * 2; rows = cols ? Math.floor(fileSize / (cols * 2)) : 0; ice = (tflags & 1) !== 0; }
  else if (dataType === 1) { cols = tinfo1; rows = tinfo2; ice = (tflags & 1) !== 0; }
  let dataEnd = data.length - 128;
  if (comments > 0) {
    const cpos = data.lastIndexOf('COMNT', dataEnd);
    if (cpos >= 0 && dataEnd - cpos === 5 + comments * 64) dataEnd = cpos;
  }
  // a stray EOF byte before the record
  if (dataEnd > 0 && data.charCodeAt(dataEnd - 1) === 0x1a) dataEnd--;
  return { cols: cols, rows: rows, ice: ice, dataEnd: dataEnd };
}

/**
 * Moebius libtextmode remove_ice_color_for_block: a cell with a bright
 * background becomes one the classic palette can show.
 */
export function deIce(code: number, fg: number, bg: number): { code: number; fg: number; bg: number } {
  if (bg < 8) return { code: code, fg: fg, bg: bg };
  if (fg === bg) return { code: 219, fg: bg, bg: 0 };
  if (code === 0 || code === 32 || code === 255) return { code: 219, fg: bg, bg: 0 };
  if (code === 219) return { code: 219, fg: fg, bg: 0 };
  if (fg < 8) {
    switch (code) {
      case 176: return { code: 178, fg: bg, bg: fg };
      case 177: return { code: 177, fg: bg, bg: fg };
      case 178: return { code: 176, fg: bg, bg: fg };
      case 220: return { code: 223, fg: bg, bg: fg };
      case 221: return { code: 222, fg: bg, bg: fg };
      case 222: return { code: 221, fg: bg, bg: fg };
      case 223: return { code: 220, fg: bg, bg: fg };
    }
  }
  return { code: code, fg: fg, bg: bg - 8 };
}

function stamp(g: Grid, x: number, y: number, code: number, fg: number, bg: number): void {
  const c = deIce(code, fg, bg);
  g.put(x, y, String.fromCharCode(c.code), c.fg, c.bg);
}

/** .bin: 2 bytes per cell, attr = fg low nibble, bg bits 4-6, blink bit 7 (iCE bright bg). */
export function parseBin(data: string, cols: number): Grid {
  const n = Math.floor(data.length / 2);
  const rows = Math.max(1, Math.ceil(n / cols));
  const g = new Grid(cols, rows);
  for (let i = 0; i < n; i++) {
    const code = data.charCodeAt(i * 2) & 255, attr = data.charCodeAt(i * 2 + 1) & 255;
    stamp(g, i % cols, Math.floor(i / cols), code, attr & 15, (attr >> 4) & 15);
  }
  return g;
}

/** A small ANSI interpreter: enough for art files. Blink (SGR 5) is read as bright bg. */
export function parseAnsi(data: string, cols: number, maxRows: number): Grid {
  const rows = Math.max(1, maxRows);
  const g = new Grid(cols, rows);
  let x = 0, y = 0, fg = 7, bg = 0, bold = false, blink = false, sx = 0, sy = 0, used = 1;
  const attrFg = (): number => fg + (bold ? 8 : 0);
  const attrBg = (): number => bg + (blink ? 8 : 0);
  let i = 0;
  const len = data.length;
  const newline = (): void => { x = 0; y++; };
  while (i < len) {
    const c = data.charCodeAt(i);
    if (c === 0x1b && data.charAt(i + 1) === '[') {
      let j = i + 2, params = '';
      while (j < len && /[0-9;?]/.test(data.charAt(j))) params += data.charAt(j++);
      const cmd = data.charAt(j);
      const p = params.split(';').map((v) => (v === '' ? NaN : parseInt(v, 10)));
      const p0 = isNaN(p[0] as number) ? 1 : (p[0] as number);
      switch (cmd) {
        case 'm':
          if (!params.length) { fg = 7; bg = 0; bold = false; blink = false; }
          for (let k = 0; k < p.length; k++) {
            const v = p[k] as number;
            if (isNaN(v) || v === 0) { fg = 7; bg = 0; bold = false; blink = false; }
            else if (v === 1) bold = true; else if (v === 5) blink = true; else if (v === 22) bold = false; else if (v === 25) blink = false;
            else if (v >= 30 && v <= 37) fg = CGA_TO_ANSI[v - 30] as number; else if (v >= 40 && v <= 47) bg = CGA_TO_ANSI[v - 40] as number;
            else if (v >= 90 && v <= 97) { fg = CGA_TO_ANSI[v - 90] as number; bold = true; } else if (v >= 100 && v <= 107) { bg = CGA_TO_ANSI[v - 100] as number; blink = true; }
          }
          break;
        case 'A': y = Math.max(0, y - p0); break;
        case 'B': y = Math.min(rows - 1, y + p0); break;
        case 'C': x = Math.min(cols - 1, x + p0); break;
        case 'D': x = Math.max(0, x - p0); break;
        case 'H': case 'f': { const r = p0, cc = isNaN(p[1] as number) ? 1 : (p[1] as number); y = Math.max(0, r - 1); x = Math.max(0, cc - 1); break; }
        case 'J': if (p0 === 2 || (p[0] as number) === 2) { g.clear(0); x = 0; y = 0; } break;
        case 'K': for (let k = x; k < cols; k++) g.put(k, y, ' ', 7, 0); break;
        case 's': sx = x; sy = y; break;
        case 'u': x = sx; y = sy; break;
        default: break;
      }
      i = j + 1;
      continue;
    }
    i++;
    if (c === 13) { x = 0; continue; }
    if (c === 10) { newline(); if (y >= rows) break; continue; }
    if (c === 0x1a) break;
    if (c === 9) { x = Math.min(cols - 1, (Math.floor(x / 8) + 1) * 8); continue; }
    if (c === 0x1b) continue;
    if (x >= cols) { newline(); if (y >= rows) break; }
    stamp(g, x, y, c, attrFg(), attrBg());
    used = Math.max(used, y + 1);
    x++;
  }
  g.rows = Math.min(rows, Math.max(used, 1));
  const n = g.rows * g.cols;
  g.ch.length = n; g.fg.length = n; g.bg.length = n; g.layer.length = n; g.amb.length = n;
  return g;
}

export interface Art { grid: Grid; name: string }

/** Load art bytes (already read) into a grid. ext decides the parser. */
export function parseArt(data: string, ext: string, name: string, maxRows: number): Art | null {
  const sauce = readSauce(data);
  const body = sauce ? data.substr(0, sauce.dataEnd) : data;
  ext = ext.toLowerCase();
  if (ext === '.bin') {
    const cols = sauce && sauce.cols ? sauce.cols : 160 / 2;
    return { grid: parseBin(body, cols), name: name };
  }
  if (ext === '.xb' || ext === '.xbin') return null;
  const cols = sauce && sauce.cols ? sauce.cols : 80;
  const rows = sauce && sauce.rows ? sauce.rows : maxRows;
  return { grid: parseAnsi(body, cols, Math.max(rows, 1)), name: name };
}
