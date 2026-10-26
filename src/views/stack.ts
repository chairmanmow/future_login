/**
 * Stack: a falling-block well. Each key drops a lettered block; a found name
 * clears the row; a wrong password crumbles it; success fills the well.
 */
import { Grid } from '../render/grid';
import { rgb, mix, isRgb } from '../render/palette';
import { ComposedView, blink, mask, msgColor, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier } from '../runtime/types';
import { wrap } from '../core/std';
import { V_DOUBLE, H_DOUBLE, BL_D, BR_D, UPPER, LOWER, FULL, LEFT } from '../render/cp437';

const COLORS = [rgb(232, 72, 72), rgb(244, 204, 60), rgb(84, 222, 104), rgb(70, 212, 232), rgb(96, 122, 255), rgb(224, 92, 232)];

interface Clear { kind: string; at: number; text: string }

export class StackView extends ComposedView {
  id = 'stack';
  name = 'Stack';
  override intro = 'rackpower' as const;
  override ambient = 'machine' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 9, bg: 0, title: 11, hiFg: 15, hiBg: 1, barFg: 9, dbl: true };
  override depth = { bands: ['scene', 'falling', 'blocks', 'well', 'backdrop'], depths: { scene: 0.08, falling: 0.15, blocks: 0.45, well: 0.7, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SAW' as const, f: 80, ms: 40 }],
    found: [{ w: 'SIN' as const, f: 440, ms: 40 }, { w: 'SIN' as const, f: 660, ms: 40 }, { w: 'SIN' as const, f: 880, ms: 40 }, { w: 'SIN' as const, f: 1320, ms: 120 }],
    badpass: [{ w: 'SAW' as const, f: 120, ms: 60 }, { w: 'SAW' as const, f: 90, ms: 60 }, { w: 'SAW' as const, f: 60, ms: 120 }],
  };
  private spawn: number[] = [];
  private clearing: Clear | null = null;
  private lastPass = '';

  protected override onReset(): void { this.spawn = []; this.clearing = null; this.lastPass = ''; }

  override onEvent(e: CoreEvent, ctx: ViewContext): void {
    const core = ctx.core, now = ctx.rt.clock.now();
    if (e === 'key') this.spawn[core.field.length - 1] = now;
    if (e === 'found' || e === 'badpass' || e === 'notfound' || e === 'locked' || e === 'new' || e === 'success') {
      this.clearing = { kind: e, at: now, text: e === 'found' || e === 'notfound' || e === 'new' ? core.lastName : this.lastPass };
      this.spawn = [];
    }
  }

  private block(s: Grid, x: number, y: number, ch: string, col: number): void {
    const rgbCol = isRgb(col), lit = rgbCol ? mix(col, rgb(255, 255, 255), 0.45) : 15, dark = rgbCol ? mix(col, rgb(0, 0, 0), 0.55) : (col === 8 ? 0 : 8);
    s.fill(x, y, 4, 1, ' ', 15, col); s.put(x, y, LEFT, lit, col); s.put(x + 1, y, ch, rgbCol ? rgb(255, 255, 255) : (col === 15 || col === 14 ? 0 : 15), col); s.fill(x, y + 1, 4, 1, UPPER, dark);
  }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    // faint grid lines beyond the well
    for (let y = 1; y < g.rows - 2; y += 2) for (let x = 0; x < g.cols; x += 4) g.put(x, y, '\xfa', rgb(30, 34, 60));
    void t; void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), modem = this.still(), fall = full ? 0.45 : 0.25, now = ctx.rt.clock.now();
    if (core.mode === 'password') this.lastPass = core.field;
    s.text(3, 1, this.boardName(), 13);
    this.setLayer(s, 'well');
    s.fill(28, 1, 24, 21, ' ', 7, 0);
    for (let y = 1; y < 22; y++) { s.put(27, y, V_DOUBLE, 8); s.put(52, y, V_DOUBLE, 8); }
    s.fill(27, 22, 26, 1, H_DOUBLE, 8); s.put(27, 22, BL_D, 8); s.put(52, 22, BR_D, 8);
    const pass = core.mode === 'password';
    const str = core.mode === 'success' ? '' : pass ? mask(core.field.length) : core.field;
    this.setLayer(s, 'blocks');
    for (let i = 0; i < str.length && i < 30; i++) {
      const col = i % 6, row = Math.floor(i / 6), ty = 20 - row * 2;
      const sp = this.spawn[i] || 0, q = modem ? 1 : Math.min(1, (now - sp) / 1000 / fall);
      const yy = Math.round(1 + (ty - 1) * q * q);
      if (q < 1) this.setLayer(s, 'falling'); else this.setLayer(s, 'blocks');
      this.block(s, 28 + col * 4, yy, str.charAt(i).toUpperCase(), pass ? 5 : (COLORS[(i + row) % 6] as number));
    }
    this.setLayer(s, 'blocks');
    // clearing: the submitted row flashes, then drops away or bursts
    const c = this.clearing;
    if (c && !modem) {
      const age = (now - c.at) / 1000, bad = c.kind === 'badpass' || c.kind === 'locked' || c.kind === 'notfound';
      const txt = c.kind === 'badpass' || c.kind === 'locked' || c.kind === 'success' ? mask(c.text.length) : c.text;
      if (age < 0.9) for (let k = 0; k < txt.length && k < 30; k++) {
        const cc = k % 6, rr = Math.floor(k / 6);
        let by = 20 - rr * 2;
        if (bad) { by += Math.floor(age * age * 30); if (by > 21) continue; this.block(s, 28 + cc * 4, by, txt.charAt(k).toUpperCase(), 8); }
        else this.block(s, 28 + cc * 4, by, txt.charAt(k).toUpperCase(), blink(age, 8) ? 15 : 14);
      }
    }
    if (core.mode === 'success') {
      const sa = core.modeAge();
      for (let ln = 0; ln < 10; ln++) { const lc = COLORS[(ln + Math.floor(sa * 6)) % 6] as number; if (sa > 0.4 + ln * 0.12) s.fill(28, 20 - ln * 2, 24, 2, ln % 2 ? LOWER : FULL, lc, 0); }
      if (sa > 1.6) s.text(31, 11, ' WELCOME BACK ', 0, 7);
    }
    // side panels
    this.setLayer(s, 'scene');
    const nameMode = core.mode !== 'password' && core.mode !== 'success';
    s.text(3, 4, 'PLAYER', 8); s.text(3, 5, nameMode ? core.field.substr(0, 22) : core.userName(), nameMode ? 11 : 15);
    if (nameMode) this.cursorAt(3 + Math.min(22, core.field.length), 5);
    s.text(3, 8, 'CODE', 8); s.text(3, 9, pass ? mask(Math.min(22, core.field.length)) : '', 13);
    if (pass) this.cursorAt(3 + Math.min(22, core.field.length), 9);
    if (core.msg) { const lines = wrap(core.msg, 22); for (let l = 0; l < lines.length && l < 6; l++) s.text(3, 12 + l, lines[l] as string, msgColor(core)); }
    s.text(56, 4, 'NEXT', 8); this.block(s, 56, 5, '?', full && blink(t, 1) ? 13 : 5);
    s.text(56, 9, 'LEVEL', 8); s.text(56, 10, (ctx.rt.board.nodeNum < 10 ? '0' : '') + ctx.rt.board.nodeNum, 15);
    s.text(56, 12, 'ONLINE', 8); s.text(56, 13, (ctx.rt.board.onlineNames().length < 10 ? '0' : '') + ctx.rt.board.onlineNames().length, 15);
    s.text(56, 15, 'TRIES', 8); s.text(56, 16, String(Math.max(0, core.opts.maxTries - core.attempts)), 15);
    void SCENE_W;
  }
}
