/**
 * Platform: an underground station. Headlights grow in the tunnel as the
 * login gets closer, a wrong password flashes the board, and on success the
 * train pulls in, stops, and the doors open on you.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, mask, msgColor, clock, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { Tier } from '../runtime/types';
import { FULL, UPPER, LOWER, SHADE_L, SHADE_M, SHADE_D, H_DOUBLE, DOT } from '../render/cp437';

const TILE_A = rgb(214, 206, 180), TILE_B = rgb(196, 188, 164), GROUT = rgb(150, 142, 120), SIGN_BG = rgb(20, 40, 110);
const TRAIN_Y = 10, TRAIN_H = 5, TRACK_Y = 15, EDGE_Y = 17;
const LED_X = 46, LED_W = 32;

export class PlatformView extends ComposedView {
  id = 'platform';
  name = 'Platform';
  override intro = 'arrival' as const;
  override ambient = 'platform' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 3, bg: 0, title: 15, hiFg: 0, hiBg: 3, barFg: 11 };
  override depth = { bands: ['scene', 'train', 'wall', 'backdrop'], depths: { scene: 0.08, train: 0.3, wall: 0.6, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SQ' as const, f: 2200, ms: 8 }],
    badpass: [{ w: 'SQ' as const, f: 880, ms: 80 }, { w: 'SQ' as const, f: 880, ms: 80 }, { w: 'SQ' as const, f: 880, ms: 80 }],
    success: [{ w: 'SIN' as const, f: 784, ms: 180 }, { w: 'SIN' as const, f: 659, ms: 180 }, { w: 'SIN' as const, f: 523, ms: 360 }],
  };
  private dest = '';
  private msgs = 0;
  private aboard = 0;

  protected override onReset(ctx: ViewContext): void {
    const d = ctx.rt.board.doorNames();
    this.dest = (d[0] || 'THE ARCADE').toUpperCase();
    this.msgs = ctx.rt.board.newMessageCount();
    this.aboard = ctx.rt.board.onlineNames().length;
  }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    for (let y = 0; y < g.rows - 2; y++) {
      const sy = y - this.top;
      if (sy < TRAIN_Y) for (let x = 0; x < g.cols; x++) g.put(x, y, x % 6 === 5 ? SHADE_L : ' ', GROUT, (Math.floor(x / 6) + sy) % 2 ? TILE_A : TILE_B);
      else if (sy < TRACK_Y) g.fill(0, y, g.cols, 1, ' ', 7, rgb(14, 14, 18));
      else if (sy < EDGE_Y) g.fill(0, y, g.cols, 1, sy === TRACK_Y ? H_DOUBLE : DOT, rgb(90, 90, 100), rgb(24, 22, 24));
      else g.fill(0, y, g.cols, 1, sy === EDGE_Y ? SHADE_M : FULL, sy === EDGE_Y ? rgb(230, 190, 30) : rgb(70, 68, 72), sy === EDGE_Y ? rgb(90, 80, 60) : null);
    }
    void t; void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
    const nameMode = core.mode !== 'password' && core.mode !== 'success';
    const bad = core.ev === 'badpass' && core.evAge() < 1.5;
    // the wall: the station sign and the LED board
    this.setLayer(s, 'wall');
    s.fill(0, 3, SCENE_W, 3, ' ', 7, SIGN_BG);
    s.fill(0, 3, SCENE_W, 1, UPPER, rgb(230, 230, 240), SIGN_BG); s.fill(0, 5, SCENE_W, 1, LOWER, rgb(230, 230, 240), SIGN_BG);
    let spaced = '';
    const nm = this.boardName();
    for (let i = 0; i < nm.length; i++) spaced += nm.charAt(i) + ' ';
    s.center(4, ' ' + spaced, rgb(255, 255, 255), SIGN_BG);
    s.text(3, 7, ' WAY OUT \x11 ', rgb(240, 240, 240), rgb(30, 110, 50));
    s.text(3, 8, this.aboard + ' aboard tonight', GROUT, null);
    s.text(SCENE_W - 20, 8, this.msgs + ' new in the mail', GROUT, null);
    s.fill(LED_X - 1, 0, LED_W + 2, 3, ' ', 7, rgb(10, 10, 12));
    const led = rgb(255, 150, 30);
    if (bad) { if (Math.floor(core.evAge() * 6) % 2 === 0) s.text(LED_X, 1, 'MIND THE GAP', rgb(255, 60, 40), rgb(10, 10, 12)); }
    else if (succ >= 0) { s.text(LED_X, 1, this.dest.substr(0, 20), led, rgb(10, 10, 12)); s.text(LED_X + LED_W - 7, 1, 'HERE', rgb(120, 255, 120), rgb(10, 10, 12)); }
    else {
      const msg = 'NEXT TRAIN  ' + this.dest + '  ' + clock(now) + '    ';
      const off = still ? 0 : Math.floor(t * (full ? 6 : 3)) % msg.length;
      let shown = '';
      for (let i = 0; i < LED_W; i++) shown += msg.charAt((off + i) % msg.length);
      s.text(LED_X, 1, shown, led, rgb(10, 10, 12));
    }
    // the tunnel mouth and the headlights
    this.setLayer(s, 'train');
    for (let y = TRAIN_Y; y < TRAIN_Y + TRAIN_H; y++) s.fill(70, y, 10, 1, ' ', 7, rgb(6, 6, 8));
    if (succ < 0) {
      const near = nameMode ? Math.min(0.4, core.field.length * 0.04) : Math.min(1, 0.4 + core.field.length * 0.08);
      const glow = mix(rgb(30, 30, 20), rgb(255, 245, 200), near);
      s.put(74, TRAIN_Y + 2, near > 0.05 ? '\xf9' : ' ', glow, rgb(6, 6, 8)); s.put(77, TRAIN_Y + 2, near > 0.05 ? '\xf9' : ' ', glow, rgb(6, 6, 8));
      if (near > 0.5) for (let x = 60; x < 74; x++) s.put(x, TRAIN_Y + 2, SHADE_L, mix(rgb(6, 6, 8), glow, (near - 0.5) * (x - 60) / 14 * 0.6), null);
    } else {
      // the train slides in and stops
      const k = Math.min(1, succ / 2.2), ease = 1 - (1 - k) * (1 - k) * (1 - k);
      const x0 = Math.round(SCENE_W + 4 - ease * (SCENE_W + 4));
      const body = rgb(200, 30, 30), roof = rgb(150, 150, 160), win = rgb(255, 230, 150);
      for (let car = 0; car < 3; car++) {
        const cx = x0 + car * 28;
        s.fill(cx, TRAIN_Y, 27, 1, UPPER, roof, null);
        s.fill(cx, TRAIN_Y + 1, 27, 3, FULL, body);
        for (let w = 0; w < 4; w++) s.fill(cx + 2 + w * 7, TRAIN_Y + 1, 4, 1, SHADE_M, win, rgb(60, 50, 40));
        const open = succ > 2.6 ? Math.min(2, Math.floor((succ - 2.6) * 4)) : 0;
        const dx = cx + 13 - open, dw = 2 + open * 2;
        s.fill(cx + 13, TRAIN_Y + 1, 2, 3, open ? ' ' : SHADE_D, rgb(120, 20, 20), open ? rgb(255, 235, 180) : null);
        if (open) s.fill(dx, TRAIN_Y + 1, dw, 3, ' ', 7, rgb(255, 235, 180));
        for (let wh = 0; wh < 4; wh++) s.put(cx + 3 + wh * 7, TRAIN_Y + 4, 'o', rgb(80, 80, 90), rgb(14, 14, 18));
        if (succ > 3 && car === 1) s.text(cx + 3, TRAIN_Y + 2, 'WELCOME ABOARD', rgb(255, 240, 200), body);
      }
      if (succ < 2.2) { s.put(x0 - 1, TRAIN_Y + 2, '\xf9', rgb(255, 245, 200), null); s.put(x0 - 2, TRAIN_Y + 3, '\xf9', rgb(255, 245, 200), null); }
    }
    // the platform: a ticket machine with the form
    this.setLayer(s, 'scene');
    const face = rgb(30, 34, 44);
    s.fill(3, 18, 44, 5, ' ', 7, face);
    s.box(2, 18, 46, 5, rgb(120, 140, 170), face);
    s.text(4, 18, ' TICKETS ', rgb(200, 220, 255), face);
    s.text(4, 19, 'passenger', rgb(130, 150, 180), face);
    s.text(15, 19, nameMode ? core.field.substr(0, 30) : core.userName(), nameMode ? rgb(255, 255, 255) : rgb(210, 220, 230), face);
    if (nameMode) this.cursorAt(15 + Math.min(30, core.field.length), 19);
    s.text(4, 20, core.mode === 'password' ? 'pin' : '', rgb(130, 150, 180), face);
    if (core.mode === 'password') { s.text(15, 20, mask(Math.min(30, core.field.length)), rgb(255, 230, 150), face); this.cursorAt(15 + Math.min(30, core.field.length), 20); }
    if (succ >= 0) s.text(15, 20, 'ticket issued', rgb(120, 255, 120), face);
    if (core.msg) s.text(4, 21, core.msg.substr(0, 42), msgColor(core), face);
    s.fill(52, 20, 24, 1, UPPER, rgb(120, 90, 50), null); s.fill(52, 21, 24, 1, FULL, rgb(120, 90, 50)); s.put(53, 22, FULL, rgb(80, 60, 40)); s.put(74, 22, FULL, rgb(80, 60, 40));
    s.text(56, 19, 'please stand behind', rgb(130, 130, 140), null);
  }
}
