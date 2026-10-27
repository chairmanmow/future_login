/**
 * Campfire: pines, stars and a fire that lights the trail register on its
 * post. Sparks rise as you type, a wrong password makes the fire gutter,
 * and on success it flares up for the welcome.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, mask, msgColor, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier } from '../runtime/types';
import { FULL, UPPER, SHADE_L, SHADE_M, SHADE_D, DOT, BULLET, V_DOUBLE } from '../render/cp437';

const FIRE_X = 40, FIRE_BASE = 16, FIRE_W = 9, FIRE_H = 8;
const SIGN_X = 54, SIGN_Y = 11, SIGN_W = 25;
const PINE = rgb(10, 42, 22), PINE_LIT = rgb(60, 70, 30), GROUND = rgb(40, 32, 22);

interface Spark { x: number; y: number; vx: number; at: number }

export class CampfireView extends ComposedView {
  id = 'campfire';
  name = 'Campfire';
  override intro = 'match' as const;
  override ambient = 'fire' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 6, bg: 0, title: 14, hiFg: 0, hiBg: 6, barFg: 14 };
  override depth = { bands: ['scene', 'sparks', 'fire', 'trees', 'backdrop'], depths: { scene: 0.08, sparks: 0.18, fire: 0.35, trees: 0.65, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SQ' as const, f: 3000, ms: 6 }],
    badpass: [{ w: 'SAW' as const, f: 110, ms: 250 }],
    success: [{ w: 'SIN' as const, f: 330, ms: 200 }, { w: 'SIN' as const, f: 415, ms: 200 }, { w: 'SIN' as const, f: 494, ms: 400 }],
  };
  private stars: number[][] = [];
  private sparks: Spark[] = [];

  protected override onReset(): void {
    this.stars = []; this.sparks = [];
    for (let i = 0; i < 50; i++) this.stars.push([Math.floor(this.rnd() * SCENE_W), Math.floor(this.rnd() * 9), this.rnd()]);
  }

  override onEvent(e: CoreEvent, ctx: ViewContext): void {
    const now = ctx.rt.clock.now();
    if (e === 'key') for (let i = 0; i < 3; i++) this.sparks.push({ x: FIRE_X - 3 + this.rnd() * 6, y: FIRE_BASE - 4 - this.rnd() * 3, vx: (this.rnd() - 0.5) * 3, at: now });
  }

  private pine(s: Grid, cx: number, base: number, h: number, lit: number): void {
    for (let r = 0; r < h; r++) { const w = 1 + Math.floor(r * 2.2 / 2) * 2 + (r % 2); const y = base - h + 1 + r; s.fill(cx - Math.floor(w / 2), y, w, 1, r % 3 === 2 ? SHADE_D : FULL, mix(PINE, PINE_LIT, lit * (1 - r / h) * 0.6)); }
    s.put(cx, base + 1, FULL, rgb(50, 36, 24));
  }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    for (let y = 0; y < g.rows - 2; y++) { const sy = y - this.top; if (sy >= 17) g.fill(0, y, g.cols, 1, sy === 17 ? UPPER : SHADE_L, sy === 17 ? GROUND : rgb(28, 24, 18), sy === 17 ? 0 : GROUND); }
    g.curAmbient = true;
    for (let i = 0; i < 40; i++) { const x = (i * 29) % g.cols, y = (i * 11) % Math.max(1, this.top + 8); if (y < this.top) g.put(x, y, DOT, rgb(140, 140, 160)); }
    void t; void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
    const nameMode = core.mode !== 'password' && core.mode !== 'success';
    const gutter = core.ev === 'badpass' && core.evAge() < 1.2 ? 0.35 : 1;
    const flare = succ >= 0 ? 1.35 : gutter;
    const flick = still ? 1 : 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 5.3);
    // sky and trees
    this.setLayer(s, 'trees');
    for (let i = 0; i < this.stars.length; i++) { const st = this.stars[i] as number[]; s.put(st[0] as number, st[1] as number, (st[2] as number) > 0.85 ? '*' : DOT, !full || (st[2] as number) > 0.4 || Math.floor(t * 2 + (st[2] as number) * 20) % 3 ? rgb(190, 190, 210) : rgb(90, 90, 110)); }
    s.text(68, 1, '(', rgb(230, 230, 200)); s.put(69, 1, FULL, rgb(230, 230, 200));
    const trees: number[][] = [[5, 15, 11], [15, 16, 8], [25, 14, 7], [63, 13, 6], [72, 15, 10], [78, 14, 7]];
    for (let i = 0; i < trees.length; i++) { const tr = trees[i] as number[]; this.pine(s, tr[0] as number, tr[1] as number, tr[2] as number, Math.max(0, 1 - Math.abs((tr[0] as number) - FIRE_X) / 40) * flare); }
    // the ground glow
    for (let y = 17; y < 23; y++) for (let x = 0; x < SCENE_W; x++) { const d = Math.sqrt(((x - FIRE_X) / 2) * ((x - FIRE_X) / 2) + (y - FIRE_BASE) * (y - FIRE_BASE)); const k = Math.max(0, 1 - d / 14) * flare * flick; s.put(x, y, y === 17 ? UPPER : k > 0.5 ? SHADE_M : SHADE_L, mix(GROUND, rgb(220, 120, 40), k * 0.8), mix(rgb(28, 24, 18), rgb(90, 50, 20), k * 0.6)); }
    // the logs, the fire
    this.setLayer(s, 'fire');
    s.fill(FIRE_X - 6, FIRE_BASE + 1, 13, 1, UPPER, rgb(110, 70, 30), rgb(60, 36, 16));
    s.fill(FIRE_X - 5, FIRE_BASE + 2, 11, 1, FULL, rgb(80, 50, 24));
    s.curAmbient = true;
    for (let y = FIRE_BASE - FIRE_H; y <= FIRE_BASE; y++) for (let x = FIRE_X - FIRE_W; x <= FIRE_X + FIRE_W; x++) {
      const dx = (x - FIRE_X) / FIRE_W, dy = (FIRE_BASE - y) / FIRE_H;
      const shape = Math.max(0, 1 - dx * dx * (1 + dy * 2.5) - dy * dy * 0.9);
      const n = still ? 0.6 : this.rnd();
      const k = shape * (0.5 + 0.7 * n) * flare * flick;
      if (k < 0.12) continue;
      const ch = k > 0.8 ? FULL : k > 0.55 ? SHADE_D : k > 0.3 ? SHADE_M : SHADE_L;
      const col = k > 0.9 ? rgb(255, 250, 200) : mix(rgb(200, 30, 10), rgb(255, 210, 60), Math.min(1, k));
      s.put(x, y, ch, col, mix(rgb(28, 24, 18), rgb(120, 30, 10), Math.min(1, k) * 0.5));
    }
    // sparks
    this.setLayer(s, 'sparks');
    if (full && this.rnd() < 0.5 * flare) this.sparks.push({ x: FIRE_X - 2 + this.rnd() * 4, y: FIRE_BASE - 5, vx: (this.rnd() - 0.5) * 2, at: now });
    this.sparks = this.sparks.filter((p) => now - p.at < 1600);
    for (let i = 0; i < this.sparks.length; i++) { const p = this.sparks[i] as Spark, age = (now - p.at) / 1000; s.put(p.x + p.vx * age + Math.sin(age * 7 + p.x) * 0.8, p.y - age * 5, age < 0.6 ? BULLET : DOT, mix(rgb(255, 220, 90), rgb(120, 50, 20), age / 1.6)); }
    s.curAmbient = false;
    // the trail register on its post
    this.setLayer(s, 'scene');
    const glow = Math.min(1, 0.55 + 0.45 * flare * flick);
    const board = mix(rgb(30, 22, 14), rgb(90, 62, 30), glow), edge = mix(rgb(90, 70, 40), rgb(210, 160, 90), glow), paper = mix(rgb(120, 110, 90), rgb(240, 225, 190), glow);
    s.fill(SIGN_X, SIGN_Y, SIGN_W, 7, ' ', 7, board);
    s.box(SIGN_X, SIGN_Y, SIGN_W, 7, edge, board);
    s.put(SIGN_X + 12, SIGN_Y + 7, V_DOUBLE, edge); s.put(SIGN_X + 12, SIGN_Y + 8, V_DOUBLE, edge);
    s.text(SIGN_X + 2, SIGN_Y + 1, succ >= 0 ? 'WELCOME TO THE CIRCLE' : 'TRAIL REGISTER', succ >= 0 ? rgb(170, 255, 170) : paper, board);
    s.text(SIGN_X + 2, SIGN_Y + 2, this.boardName().substr(0, SIGN_W - 4), mix(paper, board, 0.4), board);
    s.text(SIGN_X + 2, SIGN_Y + 3, 'hiker', mix(paper, board, 0.4), board);
    s.text(SIGN_X + 8, SIGN_Y + 3, nameMode ? core.field.substr(0, 15) : core.userName().substr(0, 15), paper, board);
    if (nameMode) this.cursorAt(SIGN_X + 8 + Math.min(15, core.field.length), SIGN_Y + 3);
    s.text(SIGN_X + 2, SIGN_Y + 4, core.mode === 'password' ? 'word' : '', mix(paper, board, 0.4), board);
    if (core.mode === 'password') { s.text(SIGN_X + 8, SIGN_Y + 4, mask(Math.min(15, core.field.length)), rgb(255, 200, 120), board); this.cursorAt(SIGN_X + 8 + Math.min(15, core.field.length), SIGN_Y + 4); }
    if (core.msg) s.text(SIGN_X + 2, SIGN_Y + 5, core.msg.substr(0, SIGN_W - 4), msgColor(core), board);
    // the sitting logs
    s.fill(22, 19, 6, 1, FULL, rgb(90, 62, 36)); s.fill(21, 20, 7, 1, FULL, rgb(70, 48, 28));
  }
}
