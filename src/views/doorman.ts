/**
 * Doorman: a character who talks. His eyes follow what you type, he frowns
 * at a miss, tips his hat and opens the door on success, and speaks each
 * help panel's opening line.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, mask, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier } from '../runtime/types';
import { wrap } from '../core/std';
import { UPPER, LOWER, FULL, LEFT, RIGHT, SHADE_M, SQUARE, TRI_RIGHT, TRI_LEFT, DOT } from '../render/cp437';

const FLOOR = rgb(72, 66, 78), WARM = rgb(235, 180, 80);
const HAT = rgb(86, 28, 110), BAND = rgb(205, 90, 225), SKIN = rgb(232, 186, 150), EAR = rgb(200, 150, 120);
const SUIT = rgb(30, 44, 92), LAPEL = rgb(52, 70, 128);

export class DoormanView extends ComposedView {
  id = 'doorman';
  name = 'Doorman';
  override intro = 'door' as const;
  override ambient = 'street' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 15, bg: 1, title: 14, hiFg: 15, hiBg: 5, barFg: 15 };
  override depth = { bands: ['scene', 'doorman', 'door', 'backdrop'], depths: { scene: 0.08, doorman: 0.4, door: 0.75, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SQ' as const, f: 1800, ms: 6 }],
    badpass: [{ w: 'SIN' as const, f: 220, ms: 120 }, { w: 'SIN' as const, f: 180, ms: 160 }],
    success: [{ w: 'SIN' as const, f: 523, ms: 100 }, { w: 'SIN' as const, f: 784, ms: 220 }],
  };
  private line = '';
  private lineAt = 0;

  protected override onReset(ctx: ViewContext): void {
    this.say('Evening. Who is calling on node ' + ctx.rt.board.nodeNum + '?', ctx);
  }

  private say(l: string, ctx: ViewContext): void { this.line = l; this.lineAt = ctx.rt.clock.now(); }

  override onEvent(e: CoreEvent, ctx: ViewContext): void {
    const core = ctx.core, left = core.opts.maxTries - core.attempts;
    let L: string | null = null;
    if (e === 'found') L = 'Ah, ' + core.userName() + '. Good to see you again. Password, please.';
    if (e === 'notfound') L = '"' + core.lastName + '"? Not on my list. Type NEW and I will get you a key.';
    if (e === 'badpass') L = left > 0 ? 'Hm. That is not it. ' + left + ' more ' + (left === 1 ? 'try' : 'tries') + '.' : 'Let us sort this out.';
    if (e === 'locked') L = 'Too many tries. Let us start over. Your name?';
    if (e === 'new') L = 'A new face. I will walk you over to the signup desk.';
    if (e === 'success') L = 'Right this way, ' + core.userName() + '.';
    if (e === 'panel' && core.panel) L = core.panel.say;
    if (e === 'panelclose') L = core.mode === 'password' ? 'Your password, then.' : 'Who is calling?';
    if (e === 'back') return;
    if (L) this.say(L, ctx);
  }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    // the lobby floor runs the full width
    const fy = this.top + 22;
    for (let x = 0; x < g.cols; x++) g.put(x, fy, UPPER, FLOOR, 0);
    for (let y = fy + 1; y < g.rows - 2; y++) g.fill(0, y, g.cols, 1, SHADE_M, rgb(40, 36, 46));
    void t; void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), modem = this.still(), age = core.evAge(), succ = this.successAge();
    const openW = succ > 0.6 && !modem ? Math.min(12, Math.floor((succ - 0.6) * 10)) : (core.mode === 'success' && modem ? 12 : 0);
    for (let fx = 0; fx < SCENE_W; fx++) s.put(fx, 22, UPPER, mix(FLOOR, WARM, openW / 12 * Math.max(0, 1 - Math.abs(fx - 69) / 40)), 0);
    // doorway at the right; swings open on success
    this.setLayer(s, 'door');
    s.box(63, 3, 14, 19, rgb(120, 85, 40), 0, true);
    s.fill(64, 4, 12, 17, FULL, WARM);
    s.fill(64 + openW, 4, 12 - openW, 17, SHADE_M, rgb(96, 62, 30));
    if (openW < 10) s.put(73, 12, SQUARE, rgb(255, 225, 120));
    // the doorman
    this.setLayer(s, 'doorman');
    const tip = succ > 0.2 && succ < 1.6 ? 1 : 0;
    s.fill(10, 3 - tip, 9, 1, LOWER, HAT); s.fill(10, 4 - tip, 9, 1, FULL, HAT); s.fill(10, 5 - tip, 9, 1, FULL, BAND);
    s.fill(7, 6 - tip, 15, 1, UPPER, HAT);
    s.fill(9, 7, 11, 6, FULL, SKIN); s.put(8, 9, RIGHT, EAR); s.put(20, 9, LEFT, EAR); s.put(8, 10, RIGHT, EAR); s.put(20, 10, LEFT, EAR);
    const typing = (core.ev === 'key' || core.ev === 'back') && age < 1.2;
    const look = typing ? 2 : full ? ([1, 0, 1, 2][Math.floor(t / 1.7) % 4] as number) : 1;
    const blinking = (full && (t % 3.7) < 0.15) || (core.ev === 'badpass' && age < 0.2 && !modem);
    for (let e = 0; e < 2; e++) {
      const ex = e ? 16 : 10;
      for (let i = 0; i < 3; i++) s.put(ex + i, 9, blinking ? LOWER : FULL, blinking ? EAR : 15, SKIN);
      if (!blinking) s.put(ex + look, 9, FULL, rgb(40, 30, 30));
    }
    const sad = (core.ev === 'badpass' || core.ev === 'notfound' || core.ev === 'locked') && age < 2.5;
    const mood = core.mode === 'success' ? 'smile' : sad ? 'frown' : core.ev === 'found' && age < 2 ? 'smile' : 'flat';
    s.text(12, 11, mood === 'smile' ? UPPER + LOWER + LOWER + LOWER + UPPER : mood === 'frown' ? LOWER + UPPER + UPPER + UPPER + LOWER : LOWER + LOWER + LOWER + LOWER + LOWER, rgb(120, 60, 60), SKIN);
    s.fill(12, 13, 5, 1, FULL, rgb(60, 45, 45));
    s.fill(6, 14, 17, 8, FULL, SUIT); s.fill(7, 14, 2, 8, FULL, LAPEL); s.fill(20, 14, 2, 8, FULL, LAPEL);
    for (let r = 0; r < 4; r++) s.fill(13 - (r < 1 ? 1 : 0), 14 + r, r < 1 ? 5 : 3 - (r > 2 ? 2 : 0), 1, FULL, 15);
    s.text(13, 14, TRI_RIGHT + SQUARE + TRI_LEFT, 12, 15);
    s.put(14, 17, DOT, 0, 15); s.put(14, 19, DOT, 15, SUIT); s.put(14, 21, DOT, 15, SUIT);
    // speech bubble, typed out on the full tier
    this.setLayer(s, 'scene');
    const shown = full ? Math.floor((ctx.rt.clock.now() - this.lineAt) / 1000 * 45) : this.line.length;
    const lines = wrap(this.line.substr(0, shown), 30);
    const bh = Math.max(3, lines.length + 2);
    s.fill(27, 5, 32, bh - 2, ' ', 7, 0);
    s.box(26, 4, 34, bh, 15, 0); s.put(25, 6, TRI_LEFT, 15);
    for (let l = 0; l < lines.length; l++) s.text(28, 5 + l, lines[l] as string, 15);
    // the caller's reply
    if (core.mode !== 'success') {
      const pass = core.mode === 'password';
      s.text(31, 13, pass ? 'PASSWORD' : 'YOUR NAME', 8);
      s.box(30, 14, 30, 3, pass ? 13 : 11, 0); s.put(60, 15, TRI_RIGHT, pass ? 13 : 11);
      const val = pass ? mask(core.field.length) : core.field;
      s.fill(31, 15, 28, 1, ' ', 7, 0);
      s.text(32, 15, val, 15);
      this.cursorAt(32 + val.length, 15);
      if (core.msg && !core.panel) s.text(27, 19, core.msg.substr(0, 32), core.msgKind === 'bad' ? 12 : core.msgKind === 'ok' ? 10 : 11);
    }
  }
}
