/**
 * Storm: a window on a wet night. Rain streaks the glass, lightning shows
 * the hills for a frame, a candle on the sill leans with every key, and a
 * wrong password brings a strike. On success the rain eases.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, mask, msgColor, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier } from '../runtime/types';
import { FULL, UPPER, LOWER, SHADE_L, SHADE_M, SHADE_D, V_DOUBLE, H_DOUBLE, DOT } from '../render/cp437';

const WIN_X = 8, WIN_Y = 1, WIN_W = 64, WIN_H = 15;
const SKY = rgb(10, 12, 26), HILL = rgb(16, 20, 30), FRAME = rgb(70, 50, 36);

export class StormView extends ComposedView {
  id = 'storm';
  name = 'Storm';
  override intro = 'thunder' as const;
  override ambient = 'storm' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 7, bg: 0, title: 15, hiFg: 0, hiBg: 4, barFg: 11 };
  override depth = { bands: ['scene', 'rain', 'window', 'backdrop'], depths: { scene: 0.08, rain: 0.22, window: 0.5, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SIN' as const, f: 1000, ms: 10 }],
    badpass: [{ w: 'SAW' as const, f: 60, ms: 500 }],
    success: [{ w: 'SIN' as const, f: 392, ms: 250 }, { w: 'SIN' as const, f: 523, ms: 500 }],
  };
  private flashAt = -10000;
  private nextFlash = 0;
  private boltX = 30;
  private lean = 0;
  private lights: number[][] = [];

  protected override onReset(ctx: ViewContext): void {
    this.nextFlash = ctx.rt.clock.now() + 2500 + this.rnd() * 5000;
    this.flashAt = -10000; this.lean = 0;
    this.lights = [];
    for (let i = 0; i < 12; i++) this.lights.push([WIN_X + 2 + Math.floor(this.rnd() * (WIN_W - 4)), WIN_Y + 9 + Math.floor(this.rnd() * 3), this.rnd()]);
  }

  override onEvent(e: CoreEvent, ctx: ViewContext): void {
    const now = ctx.rt.clock.now();
    if (e === 'badpass') { this.flashAt = now; this.boltX = WIN_X + 4 + Math.floor(this.rnd() * (WIN_W - 8)); }
    if (e === 'key') this.lean = this.rnd() < 0.5 ? -1 : 1;
  }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    for (let y = 0; y < g.rows - 2; y++) { const sy = y - this.top; g.fill(0, y, g.cols, 1, sy >= 16 ? SHADE_D : (sy + 1) % 3 === 0 ? SHADE_L : ' ', rgb(50, 40, 34), sy >= 16 ? rgb(34, 26, 22) : rgb(28, 24, 24)); }
    void t; void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
    const nameMode = core.mode !== 'password' && core.mode !== 'success';
    if (!still && now > this.nextFlash && succ < 0) { this.flashAt = now; this.boltX = WIN_X + 4 + Math.floor(this.rnd() * (WIN_W - 8)); this.nextFlash = now + 4000 + this.rnd() * 7000; }
    const flashAge = (now - this.flashAt) / 1000;
    const flash = flashAge >= 0 && flashAge < 0.35 ? (flashAge < 0.08 ? 1 : 0.6 * (1 - flashAge / 0.35)) : 0;
    const ease = succ >= 0 ? Math.max(0.15, 1 - succ / 3) : 1;
    // the view out: sky, hills, the town's lights
    this.setLayer(s, 'window');
    const sky = mix(SKY, rgb(200, 210, 240), flash), hill = mix(HILL, rgb(60, 70, 90), flash);
    s.fill(WIN_X, WIN_Y, WIN_W, WIN_H, ' ', 7, sky);
    for (let x = WIN_X; x < WIN_X + WIN_W; x++) {
      const h = 10 + Math.round(Math.sin(x * 0.11) * 1.5 + Math.sin(x * 0.31 + 1) * 1.2);
      for (let y = WIN_Y + h; y < WIN_Y + WIN_H; y++) s.put(x, y, y === WIN_Y + h ? UPPER : FULL, hill, sky);
    }
    for (let i = 0; i < this.lights.length; i++) { const l = this.lights[i] as number[]; if (!full || Math.floor(t * 2 + (l[2] as number) * 10) % 5) s.put(l[0] as number, l[1] as number, DOT, rgb(220, 190, 90), null); }
    if (flashAge >= 0 && flashAge < 0.14) {
      let bx = this.boltX;
      for (let y = WIN_Y; y < WIN_Y + 9; y++) { s.put(bx, y, y % 2 ? '\\' : '/', rgb(255, 255, 255), sky); bx += Math.floor(Math.sin(y * 3.7 + this.boltX) * 2); bx = Math.max(WIN_X + 1, Math.min(WIN_X + WIN_W - 2, bx)); }
    }
    // rain on the glass
    this.setLayer(s, 'rain');
    s.curAmbient = true;
    const drops = still ? 0 : Math.floor((full ? 70 : 35) * ease);
    for (let i = 0; i < drops; i++) {
      const sp = 14 + (i % 5) * 4, x = WIN_X + 1 + ((i * 37 + Math.floor(t * 3)) % (WIN_W - 2)), y = WIN_Y + ((i * 11 + Math.floor(t * sp)) % WIN_H);
      s.put(x, y, i % 3 ? '/' : SHADE_L, mix(rgb(80, 100, 140), rgb(200, 215, 240), flash), null);
    }
    s.curAmbient = false;
    // the frame and mullions
    this.setLayer(s, 'window');
    s.box(WIN_X - 1, WIN_Y - 1, WIN_W + 2, WIN_H + 2, FRAME, FRAME);
    for (let y = WIN_Y; y < WIN_Y + WIN_H; y++) s.put(WIN_X + WIN_W / 2 - 1, y, V_DOUBLE, FRAME, FRAME);
    for (let x = WIN_X; x < WIN_X + WIN_W; x++) s.put(x, WIN_Y + 7, H_DOUBLE, FRAME, FRAME);
    s.fill(0, WIN_Y + WIN_H + 1, SCENE_W, 1, UPPER, rgb(100, 72, 50), rgb(28, 24, 24));
    // the candle on the sill
    this.setLayer(s, 'scene');
    const cx = 12, flick = still ? 0 : Math.sin(t * 11) * 0.5 + Math.sin(t * 17);
    const lx = cx + (full ? Math.round(this.lean * 0.6 + flick * 0.4) : 0);
    if (full) this.lean *= 0.9;
    s.put(cx, WIN_Y + WIN_H, '\xb3', rgb(240, 230, 200), null); s.put(cx, WIN_Y + WIN_H - 1, '\xb3', rgb(240, 230, 200), null);
    s.put(lx, WIN_Y + WIN_H - 2, flick > 0.6 ? '^' : '*', rgb(255, 220, 90), null);
    for (let x = cx - 6; x <= cx + 6; x++) s.put(x, WIN_Y + WIN_H + 1, UPPER, mix(rgb(100, 72, 50), rgb(230, 170, 80), Math.max(0, 1 - Math.abs(x - cx) / 7) * 0.5), rgb(28, 24, 24));
    // the guest book on the desk
    const page = rgb(228, 216, 190), ink = rgb(50, 40, 40), desk = rgb(60, 42, 30);
    s.fill(20, 17, 44, 6, FULL, desk);
    s.fill(22, 18, 40, 4, ' ', 7, page);
    s.put(42, 18, LOWER, mix(page, desk, 0.4), page); s.put(42, 19, '\xb3', mix(page, desk, 0.4), page); s.put(42, 20, '\xb3', mix(page, desk, 0.4), page); s.put(42, 21, '\xb3', mix(page, desk, 0.4), page);
    s.text(23, 18, succ >= 0 ? 'come in out of the rain,' : 'guest book', succ >= 0 ? rgb(40, 110, 60) : ink, page);
    s.text(23, 19, 'name', mix(ink, page, 0.5), page);
    s.text(28, 19, nameMode ? core.field.substr(0, 13) : core.userName().substr(0, 13), ink, page);
    if (nameMode) this.cursorAt(28 + Math.min(13, core.field.length), 19);
    s.text(23, 20, core.mode === 'password' ? 'word' : '', mix(ink, page, 0.5), page);
    if (core.mode === 'password') { s.text(28, 20, mask(Math.min(13, core.field.length)), rgb(100, 40, 40), page); this.cursorAt(28 + Math.min(13, core.field.length), 20); }
    if (succ >= 0) s.text(44, 19, core.userName().substr(0, 17), rgb(40, 110, 60), page);
    else s.text(44, 19, this.boardName().substr(0, 17), mix(ink, page, 0.3), page);
    if (core.msg) s.text(44, 20, core.msg.substr(0, 17), core.msgKind === 'bad' ? rgb(160, 40, 40) : msgColor(core) === 10 ? rgb(40, 110, 60) : mix(ink, page, 0.2), page);
    if (core.msg && core.msg.length > 17) s.text(44, 21, core.msg.substr(17, 17), core.msgKind === 'bad' ? rgb(160, 40, 40) : mix(ink, page, 0.2), page);
    void SHADE_M;
  }
}
