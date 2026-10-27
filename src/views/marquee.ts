/**
 * Marquee: a night cinema front. The bulbs chase around the board name,
 * your name goes up on the marquee as you type, a wrong password kills the
 * lights for a beat, and on success the doors open on a lit lobby.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, mask, msgColor, bigWord, bigWordWidth, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { Tier } from '../runtime/types';
import { FULL, UPPER, LOWER, SHADE_M, SHADE_D, SQUARE, BULLET } from '../render/cp437';

const BULB_ON = rgb(255, 230, 120), BULB_OFF = rgb(110, 80, 20), BOARD = rgb(16, 14, 24), CREAM = rgb(250, 240, 210), RED = rgb(240, 60, 70);
const DOOR_X = 30, DOOR_W = 20, DOOR_Y = 11, DOOR_H = 7;

export class MarqueeView extends ComposedView {
  id = 'marquee';
  name = 'Marquee';
  override intro = 'projector' as const;
  override ambient = 'cinema' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 13, bg: 0, title: 15, hiFg: 0, hiBg: 5, barFg: 14 };
  override depth = { bands: ['scene', 'bulbs', 'marquee', 'backdrop'], depths: { scene: 0.08, bulbs: 0.2, marquee: 0.45, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SIN' as const, f: 1500, ms: 12 }],
    badpass: [{ w: 'SQ' as const, f: 120, ms: 200 }],
    success: [{ w: 'SIN' as const, f: 523, ms: 150 }, { w: 'SIN' as const, f: 659, ms: 150 }, { w: 'SIN' as const, f: 784, ms: 150 }, { w: 'SIN' as const, f: 1046, ms: 350 }],
  };
  private doors: string[] = [];
  private online = 0;

  protected override onReset(ctx: ViewContext): void {
    this.doors = ctx.rt.board.doorNames().slice(0, 4);
    this.online = ctx.rt.board.onlineNames().length;
  }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    for (let y = 0; y < g.rows - 2; y++) {
      const sy = y - this.top;
      if (sy >= 18) g.fill(0, y, g.cols, 1, sy === 18 ? UPPER : SHADE_D, rgb(60, 56, 60), rgb(28, 26, 30));
      else if (sy >= 10) g.fill(0, y, g.cols, 1, FULL, rgb(48, 40, 52));
    }
    g.curAmbient = true;
    for (let i = 0; i < 30; i++) { const x = (i * 37) % g.cols, y = (i * 13) % Math.max(1, this.top + 9); if (y < this.top) g.put(x, y, BULLET, rgb(120, 120, 140)); }
    void t; void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge();
    const nameMode = core.mode !== 'password' && core.mode !== 'success';
    const dark = core.ev === 'badpass' && core.evAge() < 0.6;
    const rate = still ? 0 : succ >= 0 ? 24 : full ? 8 : 4;
    const phase = Math.floor(t * rate);
    // the marquee board
    this.setLayer(s, 'marquee');
    s.fill(0, 0, SCENE_W, 10, ' ', 7, BOARD);
    const title = this.boardName(), tw = bigWordWidth(title);
    const tx = Math.max(2, Math.floor((SCENE_W - tw) / 2));
    s.center(1, 'N O W   S H O W I N G', mix(CREAM, BOARD, 0.4), BOARD);
    bigWord(s, title.substr(0, 12), tx, 2, (x) => dark ? rgb(80, 70, 60) : mix(CREAM, rgb(255, 200, 120), ((x + phase) % 12) / 12), false);
    let line = succ >= 0 ? 'WELCOME ' + core.userName().toUpperCase() : nameMode ? core.field.toUpperCase() : core.userName().toUpperCase() + (core.mode === 'password' ? ' - ADMIT ONE' : '');
    if (!line) line = 'TONIGHT: ' + (this.doors.length ? this.doors.join(' / ').toUpperCase() : 'CHAT, MAIL, GAMES');
    let spaced = '';
    for (let i = 0; i < Math.min(36, line.length); i++) spaced += line.charAt(i) + ' ';
    s.center(8, spaced, dark ? rgb(90, 40, 40) : RED, BOARD);
    // the bulbs around the edge
    this.setLayer(s, 'bulbs');
    const bulb = (x: number, y: number, i: number): void => { const on = !dark && (i + phase) % 3 === 0; s.put(x, y, on ? SQUARE : BULLET, on ? BULB_ON : BULB_OFF, BOARD); };
    let i = 0;
    for (let x = 0; x < SCENE_W; x++) bulb(x, 0, i++);
    for (let y = 1; y < 9; y++) bulb(SCENE_W - 1, y, i++);
    for (let x = SCENE_W - 1; x >= 0; x--) bulb(x, 9, i++);
    for (let y = 8; y > 0; y--) bulb(0, y, i++);
    // the front: posters either side, the doors in the middle
    this.setLayer(s, 'scene');
    s.fill(0, 10, SCENE_W, 8, FULL, rgb(48, 40, 52));
    const poster = (x: number, head: string, body: string[]): void => {
      s.fill(x, 11, 20, 6, ' ', 7, rgb(60, 20, 30));
      s.box(x, 11, 20, 6, rgb(200, 170, 90), rgb(60, 20, 30));
      s.text(x + 2, 12, head, rgb(250, 220, 120), rgb(60, 20, 30));
      for (let k = 0; k < body.length && k < 3; k++) s.text(x + 2, 13 + k, body[k] as string, rgb(220, 200, 180), rgb(60, 20, 30));
    };
    poster(4, 'NOW PLAYING', this.doors.length ? this.doors.slice(0, 3) : ['chat', 'mail', 'games']);
    poster(56, 'INSIDE TONIGHT', [this.online + ' caller' + (this.online === 1 ? '' : 's'), 'open all night']);
    const gap = succ >= 0 ? Math.min(DOOR_W / 2, Math.floor(succ * 6)) : 0;
    for (let y = DOOR_Y; y < DOOR_Y + DOOR_H; y++) for (let x = DOOR_X; x < DOOR_X + DOOR_W; x++) {
      const inGap = x >= DOOR_X + DOOR_W / 2 - gap && x < DOOR_X + DOOR_W / 2 + gap;
      if (inGap) { s.put(x, y, y === DOOR_Y + DOOR_H - 1 ? LOWER : ' ', rgb(255, 220, 140), rgb(255, 200, 90)); continue; }
      const glass = y > DOOR_Y && y < DOOR_Y + DOOR_H - 2 && x !== DOOR_X + DOOR_W / 2 - 1 && x !== DOOR_X + DOOR_W / 2;
      s.put(x, y, glass ? SHADE_M : FULL, glass ? rgb(70, 90, 110) : rgb(120, 90, 40), glass ? rgb(30, 36, 44) : null);
    }
    s.text(DOOR_X + 7, DOOR_Y - 1, succ >= 0 ? 'ENTER' : 'LOBBY', rgb(255, 230, 120), rgb(48, 40, 52));
    // the box office
    const booth = rgb(24, 20, 28);
    s.fill(22, 18, 36, 5, ' ', 7, booth);
    s.box(21, 18, 38, 5, rgb(200, 170, 90), booth);
    s.text(23, 18, ' BOX OFFICE ', rgb(250, 220, 120), booth);
    s.text(23, 19, 'name', rgb(150, 130, 110), booth);
    s.text(29, 19, nameMode ? core.field.substr(0, 28) : core.userName(), nameMode ? CREAM : rgb(200, 190, 170), booth);
    if (nameMode) this.cursorAt(29 + Math.min(28, core.field.length), 19);
    s.text(23, 20, core.mode === 'password' ? 'pass' : '', rgb(150, 130, 110), booth);
    if (core.mode === 'password') { s.text(29, 20, mask(Math.min(28, core.field.length)), rgb(255, 200, 120), booth); this.cursorAt(29 + Math.min(28, core.field.length), 20); }
    if (core.msg) s.text(23, 21, core.msg.substr(0, 34), msgColor(core), booth);
  }
}
