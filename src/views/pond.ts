/**
 * Pond: each key sends a ripple across the water and a bubble carrying your
 * letter; a wrong password ruffles the surface; fish ring the welcome.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, mask, msgColor, clock, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier } from '../runtime/types';
import { UPPER, LOWER, FULL, SHADE_M } from '../render/cp437';

interface Fish { y: number; sp: number; dir: number; col: number }

export class PondView extends ComposedView {
  id = 'pond';
  name = 'Pond';
  override intro = 'splash' as const;
  override ambient = 'water' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite'];
  skin: PanelSkin = { fg: 11, bg: 1, title: 15, hiFg: 0, hiBg: 3, barFg: 11 };
  override depth = { bands: ['scene', 'bubbles', 'fish', 'water', 'backdrop'], depths: { scene: 0.08, bubbles: 0.2, fish: 0.5, water: 0.8, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SIN' as const, f: 1800, ms: 25 }, { w: 'SIN' as const, f: 900, ms: 20 }],
    badpass: [{ w: 'SAW' as const, f: 200, ms: 60 }, { w: 'SAW' as const, f: 140, ms: 160 }],
    success: [{ w: 'SIN' as const, f: 392, ms: 200 }, { w: 'SIN' as const, f: 494, ms: 200 }, { w: 'SIN' as const, f: 587, ms: 400 }],
  };
  private fish: Fish[] = [];
  private rings: number[][] = [];
  private bubbles: { x: number; at: number; ch: string }[] = [];

  protected override onReset(): void {
    this.fish = [{ y: 5, sp: 0.9, dir: 1, col: rgb(255, 150, 40) }, { y: 11, sp: 0.6, dir: -1, col: rgb(255, 80, 70) }, { y: 15, sp: 0.75, dir: 1, col: rgb(240, 205, 70) }, { y: 8, sp: 0.5, dir: -1, col: rgb(230, 240, 250) }, { y: 13, sp: 1.1, dir: 1, col: rgb(80, 220, 200) }];
    this.rings = []; this.bubbles = [];
  }

  override onEvent(e: CoreEvent, ctx: ViewContext): void {
    const now = ctx.rt.clock.now(), core = ctx.core;
    if (e === 'key') { this.rings.push([8 + Math.floor(this.rnd() * 64), 5 + Math.floor(this.rnd() * 11), now]); this.bubbles.push({ x: 10 + Math.floor(this.rnd() * 60), at: now, ch: core.mode === 'password' ? '*' : core.field.slice(-1) }); }
    if (e === 'badpass') for (let i = 0; i < 4; i++) this.rings.push([10 + Math.floor(this.rnd() * 60), 5 + Math.floor(this.rnd() * 10), now + i * 100]);
  }

  private waterAt(y: number): number { return mix(rgb(24, 96, 128), rgb(4, 28, 60), Math.max(0, Math.min(1, (y - 2) / 16))); }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    const full = this.full();
    for (let y = 0; y < g.rows - 2; y++) {
      const sy = y - this.top;
      if (sy < 2) { g.fill(0, y, g.cols, 1, ' ', 7, 0); continue; }
      if (sy >= 19) { g.fill(0, y, g.cols, 1, SHADE_M, rgb(60, 40, 20), 0); continue; }
      g.fill(0, y, g.cols, 1, ' ', 9, this.waterAt(sy));
    }
    g.curAmbient = true;
    for (let w = 0; w < Math.floor(g.cols * 0.6); w++) {
      const wx = ((w * 17 + Math.floor(full ? t * 2 : 0) * (w % 2 ? 1 : -1)) % g.cols + g.cols) % g.cols, wy = this.top + 3 + (w * 7) % 16;
      if (wy < this.top + 19) g.put(wx, wy, '~', rgb(90, 170, 200));
    }
    void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), succ = this.successAge(), now = ctx.rt.clock.now();
    this.setLayer(s, 'water');
    s.text(2, 0, this.boardName(), 10); s.text(SCENE_W - 7, 0, clock(now), 8);
    const pads = [[6, 4], [62, 6], [20, 15], [70, 15]];
    for (let i = 0; i < pads.length; i++) { const p = pads[i] as number[]; s.text(p[0] as number, p[1] as number, LOWER + FULL + FULL + LOWER, rgb(50, 150, 60)); s.text((p[0] as number) + 1, (p[1] as number) + 1, UPPER + UPPER, rgb(36, 110, 46)); }
    s.put(63, 5, '*', rgb(255, 120, 200));
    this.rings = this.rings.filter((r) => now - (r[2] as number) < 1000);
    for (let ri = 0; ri < this.rings.length; ri++) {
      const r = this.rings[ri] as number[], age = (now - (r[2] as number)) / 1000;
      if (age < 0) continue;
      const rad = 1 + age * 8;
      for (let a = 0; a < Math.PI * 2; a += 0.25) s.put((r[0] as number) + Math.cos(a) * rad, (r[1] as number) + Math.sin(a) * rad / 2.2, age < 0.5 ? 'o' : '\xfa', mix(rgb(200, 240, 255), rgb(90, 170, 200), age));
    }
    this.setLayer(s, 'fish');
    for (let f = 0; f < this.fish.length; f++) {
      const fi = this.fish[f] as Fish;
      let fx: number, fy: number, right: boolean;
      if (succ > 0) { const ang = f * 1.256 + succ * 1.5, k = Math.min(1, succ); fx = 40 + Math.cos(ang) * 16 * k; fy = 10 + Math.sin(ang) * 5 * k; right = Math.sin(ang) < 0; }
      else { fx = ((fi.dir > 0 ? t * fi.sp * 6 : -t * fi.sp * 6) + f * 19) % (SCENE_W + 8); if (fx < 0) fx += SCENE_W + 8; fx -= 4; fy = fi.y + Math.round(Math.sin(t + f) * (full ? 1 : 0)); right = fi.dir > 0; }
      s.text(fx, fy, right ? '><>' : '<><', fi.col);
    }
    this.setLayer(s, 'bubbles');
    this.bubbles = this.bubbles.filter((b) => now - b.at < 2200);
    for (let bi = 0; bi < this.bubbles.length; bi++) { const bb = this.bubbles[bi]!, by = 17 - (now - bb.at) / 1000 * 7; if (by > 2) s.text(bb.x, by, '(' + bb.ch + ')', 15); }
    if (succ > 0.8) s.center(10, ' welcome back, ' + core.userName() + ' ', 15);
    // dock
    this.setLayer(s, 'scene');
    s.fill(0, 19, SCENE_W, 1, UPPER, 1, 6); s.fill(0, 20, SCENE_W, 3, SHADE_M, 6, 0);
    for (let pz = 4; pz < SCENE_W; pz += 12) s.put(pz, 19, FULL, 6);
    s.box(20, 19, 40, 4, 14, 0); s.fill(21, 20, 38, 2, ' ', 7, 0);
    const nameMode = core.mode !== 'password' && core.mode !== 'success';
    s.text(22, 20, 'name', 8); s.text(28, 20, nameMode ? core.field.substr(0, 28) : core.userName(), nameMode ? 11 : 15);
    if (nameMode) this.cursorAt(28 + Math.min(28, core.field.length), 20);
    s.text(22, 21, core.mode === 'password' ? 'pass' : '', 8);
    if (core.mode === 'password') { s.text(28, 21, mask(Math.min(28, core.field.length)), 13); this.cursorAt(28 + Math.min(28, core.field.length), 21); }
    else if (core.msg) s.text(22, 21, core.msg.substr(0, 36), msgColor(core));
  }
}
