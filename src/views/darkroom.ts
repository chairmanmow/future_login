/**
 * Darkroom: under the safelight a print develops in the tray, the board
 * name coming up out of blank paper and your name under it as you type. A
 * wrong password sloshes the bath; on success the lights come on and the
 * image is fixed.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, mask, clock, bigWord, bigWordWidth, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier } from '../runtime/types';
import { FULL, UPPER, LOWER, SHADE_L, SHADE_M, SHADE_D, V_LINE } from '../render/cp437';

const TRAY_X = 8, TRAY_Y = 4, TRAY_W = 64, TRAY_H = 12;

/** A stable 0..1 per cell, so the grain of the print does not crawl. */
function grain(x: number, y: number): number { const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return n - Math.floor(n); }

export class DarkroomView extends ComposedView {
  id = 'darkroom';
  name = 'Darkroom';
  override intro = 'shutter' as const;
  override ambient = 'darkroom' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 4, bg: 0, title: 12, hiFg: 0, hiBg: 4, barFg: 12 };
  override depth = { bands: ['scene', 'tray', 'bench', 'backdrop'], depths: { scene: 0.08, tray: 0.3, bench: 0.6, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SIN' as const, f: 1400, ms: 10 }],
    badpass: [{ w: 'SAW' as const, f: 160, ms: 90 }, { w: 'SAW' as const, f: 120, ms: 200 }],
    success: [{ w: 'SQ' as const, f: 2000, ms: 15 }, { w: 'SIN' as const, f: 660, ms: 400 }],
  };
  private startedAt = 0;
  private sloshAt = -1;
  private ripples: number[][] = [];

  protected override onReset(ctx: ViewContext): void { this.startedAt = ctx.rt.clock.now(); this.sloshAt = -1; this.ripples = []; }

  override onEvent(e: CoreEvent, ctx: ViewContext): void {
    const now = ctx.rt.clock.now();
    if (e === 'badpass') this.sloshAt = now;
    if (e === 'key') this.ripples.push([TRAY_X + 2 + Math.floor(this.rnd() * (TRAY_W - 4)), TRAY_Y + 1 + Math.floor(this.rnd() * (TRAY_H - 2)), now]);
  }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    const lit = this.successAge() >= 0;
    for (let y = 0; y < g.rows - 2; y++) g.fill(0, y, g.cols, 1, ' ', 7, lit ? rgb(40, 40, 44) : rgb(16, 4, 4));
    void t; void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
    const nameMode = core.mode !== 'password' && core.mode !== 'success';
    const lit = succ >= 0;
    const safe = (k: number): number => lit ? mix(rgb(40, 40, 44), rgb(240, 236, 228), k) : mix(rgb(20, 4, 4), rgb(255, 70, 50), k);
    const ink = (k: number): number => lit ? mix(rgb(230, 226, 218), rgb(20, 20, 24), k) : mix(rgb(120, 20, 16), rgb(255, 120, 90), 1 - k);
    // the line of drying prints
    this.setLayer(s, 'bench');
    s.fill(0, 0, SCENE_W, 1, '\xc4', safe(0.5));
    for (let p = 0; p < 6; p++) { const x = 5 + p * 13; s.put(x + 3, 0, '\xc2', safe(0.7)); s.fill(x, 1, 7, 2, SHADE_M, safe(0.35), safe(0.08)); }
    // the tray and the bath
    this.setLayer(s, 'tray');
    s.box(TRAY_X - 1, TRAY_Y - 1, TRAY_W + 2, TRAY_H + 2, safe(0.6), safe(0.05));
    s.fill(TRAY_X, TRAY_Y, TRAY_W, TRAY_H, ' ', 7, safe(0.1));
    const dev = Math.min(1, (now - this.startedAt) / 7000 + core.field.length * 0.04 + (core.mode === 'password' ? 0.3 : 0));
    const title = this.boardName().substr(0, 10), tw = bigWordWidth(title), tx = TRAY_X + Math.floor((TRAY_W - tw) / 2);
    bigWord(s, title, tx, TRAY_Y + 2, (x, y) => { const g = grain(x, y); const k = lit ? 1 : Math.max(0, Math.min(1, (dev - g * 0.8) / 0.4)); return k <= 0.02 ? safe(0.1) : ink(k); }, false);
    // the caption under the print: your name, in pencil
    const cap = nameMode ? core.field : core.userName();
    s.text(tx, TRAY_Y + 9, cap.substr(0, 40), lit ? rgb(60, 60, 70) : rgb(170, 60, 50), safe(0.1));
    if (nameMode) this.cursorAt(tx + Math.min(40, cap.length), TRAY_Y + 9);
    if (core.mode === 'password') { s.text(tx, TRAY_Y + 10, mask(Math.min(40, core.field.length)), rgb(200, 80, 60), safe(0.1)); this.cursorAt(tx + Math.min(40, core.field.length), TRAY_Y + 10); }
    if (lit) s.text(tx, TRAY_Y + 10, 'fixed. welcome back, ' + core.userName(), rgb(40, 110, 60), safe(0.1));
    // the bath moves: ripples from each key, a slosh after a wrong password
    s.curAmbient = true;
    const slosh = this.sloshAt > 0 && now - this.sloshAt < 1200 ? 1 - (now - this.sloshAt) / 1200 : 0;
    if (!still) for (let x = TRAY_X; x < TRAY_X + TRAY_W; x++) {
      const wy = TRAY_Y + 1 + Math.floor((Math.sin(x * 0.4 + t * (full ? 2 : 1)) + 1) * (TRAY_H - 3) / 2 * (0.3 + slosh));
      if (this.rnd() < 0.15 + slosh * 0.6) s.put(x, wy, '~', safe(0.3), null);
    }
    this.ripples = this.ripples.filter((r) => now - (r[2] as number) < 900);
    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i] as number[], age = (now - (r[2] as number)) / 900, rad = 1 + age * 6;
      for (let a = 0; a < Math.PI * 2; a += 0.35) { const px = (r[0] as number) + Math.cos(a) * rad, py = (r[1] as number) + Math.sin(a) * rad / 2.2; if (py > TRAY_Y && py < TRAY_Y + TRAY_H - 1 && px > TRAY_X && px < TRAY_X + TRAY_W - 1) s.put(px, py, age < 0.4 ? 'o' : '\xfa', safe(0.35), null); }
    }
    s.curAmbient = false;
    // the timer and the bottles
    this.setLayer(s, 'bench');
    s.box(73, 4, 7, 3, safe(0.5), safe(0.05)); s.text(74, 5, clock(now), lit ? rgb(60, 200, 90) : rgb(255, 90, 60), safe(0.05));
    const labels = ['DEV', 'STOP', 'FIX'];
    for (let b = 0; b < 3; b++) { const y = 8 + b * 3; s.text(74, y, UPPER + UPPER + UPPER + UPPER, safe(0.45)); s.text(74, y + 1, labels[b] as string, lit && b === 2 ? rgb(40, 140, 70) : safe(0.6), safe(0.15)); }
    s.put(73, 16, V_LINE, safe(0.4)); s.put(79, 16, V_LINE, safe(0.4));
    // the bench with the log
    s.fill(0, 17, SCENE_W, 1, UPPER, safe(0.35), safe(0.05)); s.fill(0, 18, SCENE_W, 5, SHADE_D, safe(0.2), safe(0.04));
    s.fill(TRAY_X, 18, TRAY_W, 4, ' ', 7, safe(0.08));
    s.box(TRAY_X - 1, 18, TRAY_W + 2, 5, safe(0.55), safe(0.08));
    s.text(TRAY_X + 1, 18, lit ? ' LIGHTS ON ' : ' SAFELIGHT ON ', lit ? rgb(255, 240, 200) : rgb(255, 90, 60), safe(0.08));
    s.text(TRAY_X + 2, 19, nameMode ? 'write your name on the print and press Enter' : core.mode === 'password' ? 'now the password, under it' : 'the print is fixed', safe(0.7), safe(0.08));
    if (core.msg) s.text(TRAY_X + 2, 20, core.msg.substr(0, TRAY_W - 4), core.msgKind === 'bad' ? rgb(255, 110, 80) : core.msgKind === 'ok' ? (lit ? rgb(40, 140, 70) : rgb(255, 170, 120)) : safe(0.8), safe(0.08));
    s.text(TRAY_X + 2, 21, 'developer ' + Math.round(dev * 100) + '%', safe(0.5), safe(0.08));
    void SHADE_L; void LOWER; void FULL;
  }
}
