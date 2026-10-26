/**
 * Neon Rain: a wet brick street under a buzzing neon sign. You log in at a
 * door buzzer panel of recent callers; your button lights when your name is
 * found; the door buzzes open on success.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, bigWord, bigWordWidth, mask, msgColor, SCENE_W, SCENE_H } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier } from '../runtime/types';
import { V_LINE, H_LINE, UPPER, FULL, SQUARE, SHADE_L, SHADE_M } from '../render/cp437';

const BRICK = rgb(74, 32, 28), PINK = rgb(255, 80, 200), RAIN_HI = rgb(150, 180, 220), RAIN_LO = rgb(80, 105, 160);

export class NeonView extends ComposedView {
  id = 'neon';
  name = 'Neon Rain';
  override intro = 'neonflicker' as const;
  override ambient = 'rain' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite'];
  skin: PanelSkin = { fg: 13, bg: 0, title: 15, hiFg: 15, hiBg: 5, barFg: 13 };
  override depth = { bands: ['scene', 'rain', 'panel', 'sign', 'backdrop'], depths: { scene: 0.08, rain: 0.12, panel: 0.4, sign: 0.6, backdrop: 1 } };
  override sounds = {
    success: [{ w: 'SAW' as const, f: 120, ms: 350 }, { w: 'SIN' as const, f: 660, ms: 120 }],
  };
  private drops: number[][] = [];
  private dead = -1;
  private deadUntil = 0;
  private buzzers: string[] = [];
  private word = '';

  protected override onReset(ctx: ViewContext): void {
    this.drops = [];
    for (let i = 0; i < Math.floor(ctx.size.cols * ctx.size.rows / 25); i++) this.drops.push([Math.floor(this.rnd() * ctx.size.cols), Math.floor(this.rnd() * ctx.size.rows), 0.6 + this.rnd()]);
    this.buzzers = ctx.rt.board.onlineNames().slice(0, 4).map((n) => n.toUpperCase());
    if (!this.buzzers.length) this.buzzers = ['SYSOP'];
    this.word = this.boardName().substr(0, 10);
    this.dead = -1; this.deadUntil = 0;
  }

  override onEvent(e: CoreEvent): void { void e; }

  private signX(): number { return Math.floor((SCENE_W - bigWordWidth(this.word) - 4) / 2); }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    // the brick wall fills the terminal; the sign's glow is centered on the scene
    const sx = this.left + this.signX() + Math.floor((bigWordWidth(this.word) + 4) / 2), sy = this.top + 4;
    const brickCol = (x: number, y: number): number => {
      const d = Math.max(0, y - sy - 4) / 6 + Math.max(0, Math.abs(x - sx) - 31) / 8;
      return mix(mix(BRICK, PINK, 0.55), BRICK, Math.min(1, d));
    };
    const floor = this.top + 22;
    for (let y = 0; y < floor; y++) for (let x = 0; x < g.cols; x++) {
      if (y % 2 === 0) g.put(x, y, H_LINE, brickCol(x, y));
      else if (x % 6 === 3) g.put(x, y, V_LINE, brickCol(x, y));
      else if ((y % 2 === 0 && x % 6 === 0)) g.put(x, y, V_LINE, brickCol(x, y));
    }
    for (let pv = 0; pv < g.cols; pv++) g.put(pv, floor, SHADE_L, mix(rgb(34, 44, 76), PINK, 0.55 * Math.max(0, 1 - Math.abs(pv - sx) / 34)), 0);
    for (let y = floor + 1; y < g.rows - 2; y++) g.fill(0, y, g.cols, 1, SHADE_L, rgb(28, 34, 60));
    void t; void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), succ = this.successAge(), now = ctx.rt.clock.now();
    const sx = this.signX(), sw = bigWordWidth(this.word) + 4;
    // the sign: letters buzz out now and then
    if (now > this.deadUntil) { this.dead = this.rnd() < 0.5 ? Math.floor(this.rnd() * this.word.length) : -1; this.deadUntil = now + 300 + this.rnd() * 2500; }
    this.setLayer(s, 'sign');
    s.fill(sx, 1, sw, 7, ' ', 0, 0);
    s.box(sx, 1, sw, 7, 5, 0);
    const dead = this.dead;
    bigWord(s, this.word, sx + 2, 2, (x) => { const li = Math.floor((x - sx - 2) / 6); return li === dead ? rgb(70, 18, 60) : (full && li === dead + 1 && Math.floor(t * 9) % 2 === 0 ? rgb(255, 220, 250) : PINK); });
    for (let c = 0; c < sw; c++) s.put(sx + c, 8, UPPER, c % 3 ? rgb(60, 60, 70) : rgb(110, 110, 120));
    // doorway with the buzzer panel
    this.setLayer(s, 'panel');
    s.fill(28, 10, 24, 12, ' ', 7, 0);
    s.box(28, 10, 24, 12, 8, 0, true);
    const open = succ > 0.8 ? Math.min(22, Math.floor((succ - 0.8) * 20)) : 0;
    s.text(31, 11, 'B U Z Z E R', 14);
    const list = this.buzzers.slice(), me = core.userName() ? core.userName().toUpperCase().substr(0, 12) : '';
    if (me && list.indexOf(me) < 0) list.push(me);
    for (let i = 0; i < list.length && i < 5; i++) {
      const lit = me && list[i] === me;
      s.put(31, 13 + i, SQUARE, lit ? (core.ev === 'badpass' && core.evAge() < 0.8 ? 12 : succ > 0 || Math.floor(t * 2) % 2 === 0 ? 10 : 2) : 8);
      s.text(33, 13 + i, list[i] as string, lit ? 15 : 7);
    }
    this.setLayer(s, 'scene');
    const nameMode = core.mode !== 'password' && core.mode !== 'success';
    s.text(31, 18, 'CALL', 8); s.text(36, 18, nameMode ? core.field.substr(0, 14) : core.userName().substr(0, 14), nameMode ? 11 : 15);
    if (nameMode) this.cursorAt(36 + Math.min(14, core.field.length), 18);
    s.text(31, 19, 'CODE', 8); s.text(36, 19, core.mode === 'password' ? mask(Math.min(14, core.field.length)) : '', 13);
    if (core.mode === 'password') this.cursorAt(36 + Math.min(14, core.field.length), 19);
    if (core.msg) s.text(31, 20, core.msg.substr(0, 20), msgColor(core));
    if (open) { s.fill(29, 11, Math.min(22, open), 10, FULL, 14); if (open > 14) s.text(33, 15, 'BZZZT. COME UP.', 0, 14); }
    // rain in front of everything
    this.setLayer(s, 'rain'); s.curAmbient = true;
    if (full) for (let d = 0; d < this.drops.length; d++) {
      const dr = this.drops[d] as number[];
      const dy = Math.floor(((dr[1] as number) + t * 14 * (dr[2] as number)) % SCENE_H), dx = ((dr[0] as number) + Math.floor(dy / 3)) % SCENE_W;
      const inside = dx >= 28 && dx < 52 && dy >= 10 && dy < 22, onSign = dx >= sx && dx < sx + sw && dy >= 1 && dy < 8;
      if (inside || onSign) continue;
      if (dy >= 21) s.put(dx, 22, '.', RAIN_HI); else s.put(dx, dy, '/', (dr[2] as number) > 1.2 ? RAIN_HI : RAIN_LO);
    }
    s.curAmbient = false;
    void SHADE_M;
  }
}
