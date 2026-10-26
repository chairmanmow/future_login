/**
 * Tuner: a radio whose dial bands are the board's areas. Each key moves the
 * needle; static clears into a carrier as the login gets further; ON AIR on
 * success. A wrong password is a burst of static.
 */
import { Grid } from '../render/grid';
import { rgb, mix, hsv } from '../render/palette';
import { ComposedView, mask, msgColor, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { Tier } from '../runtime/types';
import { V_LINE, DOT, FULL, SQUARE, TRI_DOWN, SHADE_M, SHADE_L, SHADE_D, LOWER } from '../render/cp437';

const BANDS: [string, number][] = [['CHAT', 9], ['DOORS', 22], ['MAIL', 35], ['RADIO', 48], ['ART', 61]];
const WOOD = rgb(112, 70, 34), BACKLIT = rgb(248, 234, 192), INK = rgb(80, 58, 28);
const NOISE_CHARS = [SHADE_L, SHADE_M, SHADE_D, DOT];

export class TunerView extends ComposedView {
  id = 'tuner';
  name = 'Tuner';
  override intro = 'tuning' as const;
  override ambient = 'hiss' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 6, bg: 0, title: 14, hiFg: 0, hiBg: 6, barFg: 14, dbl: true };
  override depth = { bands: ['scene', 'needle', 'dial', 'cabinet', 'backdrop'], depths: { scene: 0.08, needle: 0.2, dial: 0.45, cabinet: 0.7, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SIN' as const, f: 600, ms: 20 }, { w: 'SIN' as const, f: 900, ms: 20 }],
    badpass: [{ w: 'SAW' as const, f: 90, ms: 300 }],
    success: [{ w: 'SIN' as const, f: 440, ms: 500 }],
  };
  private needle = 8;

  protected override onReset(): void { this.needle = 8; }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    // a shelf the radio sits on, when there is room below
    const shelf = this.top + 23;
    if (shelf < g.rows - 2) for (let y = shelf; y < g.rows - 2; y++) g.fill(0, y, g.cols, 1, y === shelf ? LOWER : FULL, mix(WOOD, rgb(40, 24, 10), 0.6));
    void t; void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), modem = this.still(), succ = this.successAge();
    const len = core.field.length, nameMode = core.mode !== 'password' && core.mode !== 'success';
    const target = succ > 0 ? 50 : nameMode ? 8 + len * 2.2 : 30 + len * 2.4;
    this.needle = full ? this.needle + (target - this.needle) * 0.2 : target;
    const noise = succ > 0 ? 0 : core.ev === 'badpass' && core.evAge() < 0.9 ? 1 : nameMode ? Math.max(0.35, 0.95 - len * 0.06) : Math.max(0.1, 0.5 - len * 0.07);
    // cabinet
    this.setLayer(s, 'cabinet');
    for (let wy = 1; wy < 23; wy++) for (let wx = 2; wx < 78; wx++) { const g = ((wx * 7 + wy * 13) % 7) / 7; s.put(wx, wy, FULL, mix(WOOD, rgb(80, 46, 20), g * 0.6)); }
    s.fill(4, 2, 72, 20, ' ', 7, 0);
    s.text(5, 2, this.boardName(), rgb(255, 215, 120)); s.text(6 + this.boardName().length, 2, 'SIX-BAND RECEIVER', rgb(150, 110, 60));
    s.put(72, 2, SQUARE, succ > 0 ? 12 : 4); s.text(66, 2, 'ON AIR', succ > 0 ? 12 : 8);
    // dial window
    this.setLayer(s, 'dial');
    s.fill(6, 5, 68, 4, ' ', 7, BACKLIT);
    s.box(5, 4, 70, 6, rgb(190, 150, 80), 0);
    for (let x = 7; x < 73; x++) s.put(x, 5, x % 4 === 0 ? V_LINE : DOT, INK, BACKLIT);
    for (let f = 0; f <= 10; f++) s.text(7 + f * 6 + (f > 5 ? -1 : 0), 6, String(88 + f * 2), INK, BACKLIT);
    for (let b = 0; b < BANDS.length; b++) s.text((BANDS[b] as [string, number])[1], 8, (BANDS[b] as [string, number])[0], rgb(40, 100, 160), BACKLIT);
    this.setLayer(s, 'needle');
    const nx = Math.round(7 + this.needle);
    for (let ny = 5; ny < 9; ny++) { s.put(nx, ny, V_LINE, rgb(220, 30, 30), BACKLIT); if (nx + 1 < 73) s.put(nx + 1, ny, V_LINE, rgb(220, 205, 165), BACKLIT); }
    s.put(nx, 4, TRI_DOWN, rgb(220, 30, 30));
    // scope: noise fades into a clean carrier as the login progresses
    this.setLayer(s, 'dial');
    s.box(5, 11, 50, 7, 2, 0);
    s.curAmbient = true;
    for (let sx = 6; sx < 54; sx++) {
      const phase = modem ? sx * 0.45 : sx * 0.45 - t * 7;
      const wy = 14 + Math.round(Math.sin(phase) * 2 * (1 - noise * 0.6));
      if (!modem) { const gy = 14 + Math.round(Math.sin(phase - 0.35) * 2 * (1 - noise * 0.6)); s.put(sx, gy, SHADE_M, rgb(20, 90, 36)); }
      if (this.rnd() > noise || modem) s.put(sx, wy, FULL, succ > 0 ? rgb(120, 255, 140) : rgb(60, 220, 90));
      if (!modem && this.rnd() < noise) s.put(sx, 12 + Math.floor(this.rnd() * 5), NOISE_CHARS[Math.floor(this.rnd() * 4)] as string, 8);
    }
    s.curAmbient = false;
    // signal meter + knobs
    const bars = Math.round((1 - noise) * 10);
    s.text(58, 12, 'SIGNAL', 8);
    for (let m = 0; m < 10; m++) s.put(58 + m, 13, m < bars ? FULL : LOWER, m < bars ? hsv(40 + m * 8, 0.9, 1) : rgb(70, 60, 50));
    s.text(58, 15, 'TUNE', 8); s.text(66, 15, 'VOL', 8);
    const ka = this.needle / 6;
    s.text(58, 16, '(' + '|/-\\'.charAt(Math.floor(ka) % 4) + ')', 15); s.text(66, 16, '(' + (succ > 0 ? '/' : '-') + ')', 15);
    // fields
    this.setLayer(s, 'scene');
    s.text(6, 19, 'CALL SIGN', 8); s.text(17, 19, nameMode ? core.field.substr(0, 20) : core.userName(), nameMode ? 11 : 15);
    if (nameMode) this.cursorAt(17 + Math.min(20, core.field.length), 19);
    s.text(40, 19, 'CODE', 8); s.text(46, 19, core.mode === 'password' ? mask(Math.min(20, core.field.length)) : succ > 0 ? 'LOCKED' : '', succ > 0 ? 10 : 13);
    if (core.mode === 'password') this.cursorAt(46 + Math.min(20, core.field.length), 19);
    if (core.msg) s.text(6, 20, core.msg.substr(0, 66), msgColor(core));
    void SCENE_W;
  }
}
