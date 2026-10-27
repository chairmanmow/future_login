/**
 * Lighthouse: the beam sweeps the sea and lights the harbor log as it
 * passes; a wrong password sends a wave over the rocks; on success the beam
 * stops on you.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, mask, msgColor, clock, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier } from '../runtime/types';
import { FULL, UPPER, SHADE_L, SHADE_M, SHADE_D, DOT, H_DOUBLE, SQUARE } from '../render/cp437';

const LAMP_X = 9, LAMP_Y = 3;
const SEA_TOP = 13, SEA_BOTTOM = 18;
const SIGN_X = 42, SIGN_Y = 16, SIGN_W = 37, SIGN_BOTTOM = SIGN_Y + 6;
const SIGN_ANGLE = 0.66;            // where the beam points when it lights the sign
const BEAM_W = 0.12;

function angleFrom(x: number, y: number): number { return Math.atan2(y - LAMP_Y, (x - LAMP_X) * 0.5); }

export class LighthouseView extends ComposedView {
  id = 'lighthouse';
  name = 'Lighthouse';
  override intro = 'foghorn' as const;
  override ambient = 'sea' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 7, bg: 0, title: 15, hiFg: 0, hiBg: 3, barFg: 11 };
  override depth = { bands: ['scene', 'spray', 'tower', 'sea', 'backdrop'], depths: { scene: 0.08, spray: 0.2, tower: 0.4, sea: 0.7, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SIN' as const, f: 1200, ms: 15 }],
    badpass: [{ w: 'SAW' as const, f: 70, ms: 400 }],
    success: [{ w: 'SIN' as const, f: 110, ms: 600 }, { w: 'SIN' as const, f: 165, ms: 600 }],
  };
  private stars: number[][] = [];
  private waveAt = -1;
  private center = 0.3;

  protected override onReset(): void {
    this.stars = [];
    for (let i = 0; i < 45; i++) this.stars.push([14 + Math.floor(this.rnd() * 66), Math.floor(this.rnd() * 11), this.rnd()]);
    this.waveAt = -1;
  }

  override onEvent(e: CoreEvent, ctx: ViewContext): void {
    if (e === 'badpass') this.waveAt = ctx.rt.clock.now();
  }

  private seaColor(y: number): number { return mix(rgb(20, 60, 100), rgb(4, 18, 40), (y - SEA_TOP) / (SEA_BOTTOM - SEA_TOP)); }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    const drift = this.full() ? t * 1.5 : 0;
    for (let y = 0; y < g.rows - 2; y++) {
      const sy = y - this.top;
      if (sy >= SEA_TOP && sy <= SEA_BOTTOM) g.fill(0, y, g.cols, 1, ' ', 7, this.seaColor(sy));
      else if (sy > SEA_BOTTOM) g.fill(0, y, g.cols, 1, SHADE_D, rgb(40, 36, 34), 0);
    }
    g.curAmbient = true;
    // a fog bank on the horizon, drifting
    for (let x = 0; x < g.cols; x++) if ((x * 7 + Math.floor(drift)) % 5 < 3) g.put(x, this.top + SEA_TOP - 1, SHADE_L, rgb(70, 80, 90));
    void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
    const nameMode = core.mode !== 'password' && core.mode !== 'success';
    // the sweep: locked on the sign once you are in
    const sweep = still ? 0.45 : 0.3 + Math.sin(t * 0.45) * 0.45;
    const target = succ >= 0 ? SIGN_ANGLE : sweep;
    this.center = full ? this.center + (target - this.center) * (succ >= 0 ? 0.08 : 1) : target;
    const lit = Math.max(0, 1 - Math.abs(this.center - SIGN_ANGLE) / 0.25);
    // sky
    this.setLayer(s, 'sea');
    for (let i = 0; i < this.stars.length; i++) { const st = this.stars[i] as number[]; s.put(st[0] as number, st[1] as number, (st[2] as number) > 0.8 ? '*' : DOT, (st[2] as number) > 0.5 || !full || Math.floor(t * 3 + (st[2] as number) * 10) % 4 ? rgb(170, 180, 200) : rgb(80, 90, 110)); }
    s.curAmbient = true;
    for (let y = 0; y <= SEA_BOTTOM; y++) for (let x = 12; x < SCENE_W; x++) {
      const d = Math.abs(angleFrom(x, y) - this.center);
      if (d >= BEAM_W) { if (y >= SEA_TOP) s.put(x, y, y === SEA_TOP ? '~' : ((x * 5 + y * 3 + Math.floor(full ? t * 2 : 0)) % 9 === 0 ? SHADE_L : ' '), rgb(60, 110, 150), this.seaColor(y)); continue; }
      const k = 1 - d / BEAM_W;
      if (y < SEA_TOP) s.put(x, y, k > 0.6 ? SHADE_M : SHADE_L, mix(rgb(40, 42, 30), rgb(255, 240, 170), k));
      else s.put(x, y, k > 0.5 ? SHADE_M : SHADE_L, mix(rgb(90, 140, 170), rgb(240, 240, 200), k), this.seaColor(y));
    }
    s.curAmbient = false;
    // the tower on its rock
    this.setLayer(s, 'tower');
    s.fill(3, 12, 14, 3, SHADE_D, rgb(70, 66, 64), rgb(30, 28, 28));
    s.fill(2, 15, 16, 4, FULL, rgb(44, 42, 42));
    for (let y = 5; y < 12; y++) { const red = y % 2 === 0; s.fill(7, y, 5, 1, FULL, red ? rgb(200, 40, 40) : rgb(235, 230, 220)); }
    s.text(6, 4, H_DOUBLE + H_DOUBLE + H_DOUBLE + H_DOUBLE + H_DOUBLE + H_DOUBLE + H_DOUBLE, rgb(120, 120, 130));
    s.fill(8, 2, 3, 2, ' ', 7, rgb(40, 40, 50));
    s.put(LAMP_X, LAMP_Y, SQUARE, !full || Math.floor(t * 8) % 2 ? rgb(255, 250, 200) : rgb(255, 220, 120), rgb(40, 40, 50));
    s.text(8, 1, UPPER + UPPER + UPPER, rgb(120, 120, 130));
    // the wave after a wrong password
    if (this.waveAt > 0 && now - this.waveAt < 1400) {
      this.setLayer(s, 'spray');
      const age = (now - this.waveAt) / 1400;
      const rise = Math.sin(age * Math.PI);
      for (let x = 2; x < 22; x++) for (let k = 0; k < 3; k++) {
        const y = 13 - Math.round(rise * (3 + ((x * 7 + k * 5) % 4))) + k;
        if (y < 13 && this.rnd() < 0.6) s.put(x, y, k === 0 ? '*' : SHADE_L, mix(rgb(240, 245, 255), rgb(120, 160, 190), k / 2));
      }
    }
    // the harbor log on the pier
    this.setLayer(s, 'scene');
    s.fill(SIGN_X - 2, SIGN_BOTTOM, SCENE_W - SIGN_X + 2, 1, UPPER, rgb(90, 70, 50));
    const ink = mix(rgb(120, 110, 90), rgb(255, 250, 220), lit), bg = mix(rgb(24, 22, 20), rgb(70, 60, 40), lit);
    s.box(SIGN_X, SIGN_Y, SIGN_W, 6, mix(rgb(110, 100, 80), rgb(230, 220, 180), lit), bg, true);
    s.fill(SIGN_X + 1, SIGN_Y + 1, SIGN_W - 2, 4, ' ', 7, bg);
    s.text(SIGN_X + 2, SIGN_Y + 1, succ >= 0 ? 'WELCOME HOME, ' + core.userName().toUpperCase() : this.boardName() + ' HARBOR LOG', succ >= 0 ? rgb(170, 255, 170) : ink, bg);
    s.text(SIGN_X + SIGN_W - 7, SIGN_Y + 1, clock(now), mix(rgb(90, 80, 60), rgb(200, 190, 150), lit), bg);
    s.text(SIGN_X + 2, SIGN_Y + 2, 'keeper', mix(rgb(90, 80, 60), rgb(200, 190, 150), lit), bg);
    s.text(SIGN_X + 10, SIGN_Y + 2, nameMode ? core.field.substr(0, 24) : core.userName(), nameMode ? mix(rgb(150, 140, 110), rgb(255, 255, 230), lit) : ink, bg);
    if (nameMode) this.cursorAt(SIGN_X + 10 + Math.min(24, core.field.length), SIGN_Y + 2);
    s.text(SIGN_X + 2, SIGN_Y + 3, core.mode === 'password' ? 'watch' : '', mix(rgb(90, 80, 60), rgb(200, 190, 150), lit), bg);
    if (core.mode === 'password') { s.text(SIGN_X + 10, SIGN_Y + 3, mask(Math.min(24, core.field.length)), ink, bg); this.cursorAt(SIGN_X + 10 + Math.min(24, core.field.length), SIGN_Y + 3); }
    if (core.msg) s.text(SIGN_X + 2, SIGN_Y + 4, core.msg.substr(0, SIGN_W - 4), msgColor(core), bg);
  }
}
