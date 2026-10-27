/**
 * The chrome every view shares: the hint row, the choice bar with the sysop
 * badge, and the help panels. Drawn after the view so it always wins the
 * bottom rows and the panel area. Returns the hotspots it drew.
 */
import { Grid } from '../render/grid';
import { LoginCore, Panel, Field } from '../core/login';
import { PanelSkin, Size } from '../views/view';
import { wrap, repeat } from '../core/std';
import { Tier } from '../runtime/types';

export interface Hotspot { x0: number; x1: number; y: number; bar?: number; panelRow?: number }

export interface ChromeState {
  tier: Tier;
  /** The badge scrambles and resolves every 12 s on the full tier only. */
  t: number;
  blink: boolean;
  rng(): number;
  /** Set by drawPanel when a field has focus: where the terminal cursor goes. */
  cursor: { x: number; y: number } | null;
}

const SCRAMBLE = '!@#$%&*01<>/\\';

function decoded(handle: string, st: ChromeState): string {
  const ph = st.tier === 'full' ? (st.t % 12) : 9;
  let out = '';
  for (let i = 0; i < handle.length; i++) out += ph < 1.2 && i >= ph / 1.2 * handle.length ? SCRAMBLE.charAt(Math.floor(st.rng() * SCRAMBLE.length)) : handle.charAt(i);
  return out;
}

/** Left edge of the composition: views center in 80 columns on wide screens. */
export function compositionLeft(size: Size): number {
  return size.cols > 80 ? Math.floor((size.cols - 80) / 2) : 0;
}

export function drawChrome(g: Grid, core: LoginCore, skin: PanelSkin, st: ChromeState): Hotspot[] {
  const hot: Hotspot[] = [];
  const rows = g.rows, cols = g.cols;
  const left = compositionLeft({ cols: cols, rows: rows });
  const right = cols > 80 ? left + 80 : cols;
  const p = core.panel, bar = core.bar();
  g.curLayer = 0; g.curAmbient = false;
  g.fill(0, rows - 2, cols, 2, ' ', 7, 0);
  let hint: string;
  // arrows: CP437 24/25 up/down, 17/16 left/right (never 0x1B in a cell)
  if (p) hint = '\x18\x19 choose  Enter select  Esc back';
  else if (core.sel) { const item = bar[core.sel]; hint = 'Enter: ' + (item ? item.label.toLowerCase() : '') + '   \x11\x10 more'; }
  else if (core.mode === 'password') hint = 'Password, then Enter. Esc: not you?';
  else hint = 'Name or email, then Enter. \x11\x10 more';
  g.text(left + 1, rows - 2, hint, 15);
  const b = core.rt.board;
  const info = 'web or ssh -p ' + b.sshPort + ': ', host = b.host;
  if (left + 1 + hint.length + 2 + info.length + host.length < right) {
    g.text(right - 1 - info.length - host.length, rows - 2, info, 8);
    g.text(right - 1 - host.length, rows - 2, host, 11);
  }
  // every item must show, since the arrows visit all of them: padding and gaps
  // shrink until the row fits, and past that the badge gives up handle letters
  const bi = bar.length - 1;
  const labels: string[] = [];
  let sum = 0;
  for (let i = 0; i < bi; i++) { const l = (bar[i] as { label: string }).label; labels.push(l); sum += l.length; }
  let handle = decoded(core.handle, st);
  let pad = 1, gap = 1;
  const width = (): number => sum + labels.length * 2 * pad + Math.max(0, labels.length - 1) * gap;
  const room = (): number => right - 1 - (handle.length + 8) - 1 - left;
  const tries = [[1, 0], [0, 1], [0, 0]];
  for (let k = 0; k < tries.length && width() > room(); k++) { pad = (tries[k] as number[])[0] as number; gap = (tries[k] as number[])[1] as number; }
  if (width() > room()) handle = handle.substr(0, Math.max(0, handle.length - (width() - room())));
  let x = left;
  for (let i = 0; i < bi; i++) {
    const lab = pad ? ' ' + labels[i] + ' ' : labels[i] as string;
    const on = !p && i === core.sel;
    g.text(x, rows - 1, lab, on ? skin.hiFg : p ? 8 : skin.barFg, on ? skin.hiBg : 0);
    hot.push({ x0: x, x1: x + lab.length, y: rows - 1, bar: i });
    x += lab.length + gap;
  }
  // the sysop badge doubles as "message the sysop"
  const bx = right - 1 - (handle.length + 8), on2 = !p && core.sel === bi;
  g.text(bx, rows - 1, ' sysop ', on2 ? skin.hiFg : 8, on2 ? skin.hiBg : 0);
  g.text(bx + 7, rows - 1, handle + ' ', on2 ? skin.hiFg : 10, on2 ? skin.hiBg : 0);
  hot.push({ x0: bx, x1: right - 1, y: rows - 1, bar: bi });
  if (p) { st.cursor = null; drawPanel(g, core, p, skin, st, hot); }
  return hot;
}

interface Row { text?: string; note?: boolean; field?: Field; i?: number; label?: boolean; line?: string; item?: { label: string }; itemIndex?: number }

export function panelWidth(cols: number): number { return cols >= 100 ? 70 : 58; }

export function drawPanel(g: Grid, core: LoginCore, p: Panel, skin: PanelSkin, st: ChromeState, hot: Hotspot[]): void {
  const cols = g.cols, R = g.rows;
  const w = panelWidth(cols), x = Math.floor((cols - w) / 2);
  const up = (v: string): string => (skin.upper ? v.toUpperCase() : v);
  const rows: Row[] = [];
  for (let i = 0; i < p.body.length; i++) rows.push({ text: p.body[i] as string });
  if (p.fields.length) rows.push({ text: '' });
  for (let i = 0; i < p.fields.length; i++) {
    const f = p.fields[i] as Field;
    if (f.multi) {
      rows.push({ field: f, i: i, label: true });
      const ls = wrap(f.value + (p.focus === i ? '_' : ''), w - 8);
      while (ls.length < 3) ls.push('');
      const tail = ls.slice(-3);
      for (let k = 0; k < tail.length; k++) rows.push({ field: f, i: i, line: tail[k] as string });
    } else rows.push({ field: f, i: i });
  }
  if (p.note) { rows.push({ text: '' }); const nl = wrap(p.note, w - 6); for (let k = 0; k < nl.length; k++) rows.push({ text: nl[k] as string, note: true }); }
  rows.push({ text: '' });
  for (let i = 0; i < p.items.length; i++) rows.push({ item: p.items[i] as { label: string }, itemIndex: p.fields.length + i });
  const h = rows.length + 3, y = Math.max(0, Math.floor((R - 2 - h) / 2));
  g.curLayer = 0; g.curAmbient = false;
  g.fill(x, y, w, h, ' ', 7, skin.bg);
  g.box(x, y, w, h, skin.fg, skin.bg, !!skin.dbl);
  g.text(x + 2, y, ' ' + up(p.title) + ' ', skin.title, skin.bg);
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] as Row, yy = y + 2 + r;
    if (row.item) {
      const idx = row.itemIndex as number, on = p.focus === idx, lab = (on ? ' \x10 ' : '   ') + up(row.item.label) + ' ';
      g.text(x + 3, yy, lab, on ? skin.hiFg : 15, on ? skin.hiBg : skin.bg);
      hot.push({ x0: x + 3, x1: x + 3 + lab.length, y: yy, panelRow: idx });
    } else if (row.field) {
      const f = row.field, idx = row.i as number, focused = p.focus === idx;
      if (row.label || !f.multi) g.text(x + 3, yy, up(f.label), focused ? skin.title : 8, skin.bg);
      if (!f.multi) {
        const shown = f.mask ? repeat('*', f.value.length) : f.value, fx = x + 23, fw = w - 26;
        g.fill(fx, yy, fw, 1, ' ', 15, 0);
        g.text(fx, yy, shown.length > fw - 1 ? shown.substr(shown.length - (fw - 1)) : shown, 15, 0);
        if (focused) st.cursor = { x: fx + Math.min(shown.length, fw - 1), y: yy };
      } else if (!row.label) {
        g.fill(x + 5, yy, w - 8, 1, ' ', 15, 0); g.text(x + 5, yy, row.line as string, 15, 0);
        if (focused) st.cursor = { x: x + 5 + Math.min((row.line as string).length, w - 9), y: yy };
      }
      hot.push({ x0: x + 3, x1: x + w - 3, y: yy, panelRow: idx });
    } else g.text(x + 3, yy, row.text as string, row.note ? 14 : 7, skin.bg);
  }
}
