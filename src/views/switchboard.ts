/**
 * Switchboard: an operator's board. Each letter lights the next lamp on the
 * line, the password runs a cord up to a jack, a wrong one pulls it out, and
 * on success you are patched through to the sysop's line.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, mask, msgColor, clock, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier } from '../runtime/types';
import { FULL, UPPER, LOWER, SHADE_D, SQUARE, BULLET, V_LINE, H_DOUBLE } from '../render/cp437';

const LINES = ['CHAT', 'MAIL', 'DOORS', 'FILES', 'RADIO', 'SYSOP'];
const JACKS = 10, JACK_X = 14, JACK_STEP = 6, LINE_Y = 2;
const RACK_Y = 14;
const WOOD = rgb(96, 62, 34), PANEL = rgb(32, 30, 28), AMBER = rgb(255, 170, 40), DIM = rgb(70, 52, 30), JACK = rgb(130, 122, 112), CORD = rgb(170, 50, 50), GREEN = rgb(110, 240, 120);

function jackX(j: number): number { return JACK_X + j * JACK_STEP; }
function lineY(l: number): number { return LINE_Y + l * 2; }

export class SwitchboardView extends ComposedView {
  id = 'switchboard';
  name = 'Switchboard';
  override intro = 'dialring' as const;
  override ambient = 'office' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 6, bg: 0, title: 14, hiFg: 0, hiBg: 6, barFg: 14 };
  override depth = { bands: ['scene', 'cords', 'board', 'backdrop'], depths: { scene: 0.08, cords: 0.25, board: 0.5, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SQ' as const, f: 1800, ms: 8 }],
    badpass: [{ w: 'SQ' as const, f: 500, ms: 50 }, { w: 'SQ' as const, f: 350, ms: 120 }],
    success: [{ w: 'SIN' as const, f: 440, ms: 180 }, { w: 'SIN' as const, f: 480, ms: 180 }, { w: 'SIN' as const, f: 660, ms: 300 }],
  };
  /** Cords other callers have up: [line, jack]. */
  private busy: number[][] = [];
  private blinkLine = 0;
  private nextBlink = 0;

  protected override onReset(ctx: ViewContext): void {
    this.busy = [];
    const online = ctx.rt.board.onlineNames().length;
    for (let i = 0; i < Math.min(6, 1 + online); i++) this.busy.push([Math.floor(this.rnd() * 5), Math.floor(this.rnd() * JACKS)]);
    this.nextBlink = 0;
  }

  override onEvent(e: CoreEvent, ctx: ViewContext): void { void e; void ctx; }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    for (let y = 0; y < g.rows - 2; y++) g.fill(0, y, g.cols, 1, (y + 3) % 4 === 0 ? SHADE_D : FULL, mix(WOOD, rgb(50, 32, 16), 0.65), 0);
    void t; void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
    const nameMode = core.mode !== 'password' && core.mode !== 'success';
    const len = core.field.length;
    const bad = core.ev === 'badpass' && core.evAge() < 1.0;
    // the board
    this.setLayer(s, 'board');
    s.fill(0, 0, SCENE_W, RACK_Y + 3, ' ', 7, PANEL);
    s.box(0, 0, SCENE_W, RACK_Y + 3, mix(WOOD, rgb(160, 110, 60), 0.5), PANEL, true);
    s.text(2, 0, ' ' + this.boardName() + ' EXCHANGE ', rgb(230, 200, 140), PANEL);
    s.text(SCENE_W - 9, 0, ' ' + clock(now) + ' ', rgb(230, 200, 140), PANEL);
    if (!still && now > this.nextBlink) { this.blinkLine = Math.floor(this.rnd() * 5); this.nextBlink = now + 1500 + this.rnd() * 4000; }
    for (let l = 0; l < LINES.length; l++) {
      const y = lineY(l), label = LINES[l] as string;
      s.text(3, y, label, rgb(190, 170, 130), PANEL);
      for (let j = 0; j < JACKS; j++) {
        const x = jackX(j);
        // the lamp above each jack
        let lamp = DIM;
        if (succ >= 0) lamp = GREEN;
        else if (bad && l === 1) lamp = Math.floor(core.evAge() * 10) % 2 ? rgb(255, 60, 40) : DIM;
        else if (l === 0 && nameMode && j < len) lamp = AMBER;
        else if (l === 1 && core.mode === 'password' && j < len) lamp = AMBER;
        else if (l === this.blinkLine && full && Math.floor(t * 4) % 2 === 0 && j === 7) lamp = AMBER;
        s.put(x, y - 1, lamp === DIM ? BULLET : SQUARE, lamp, PANEL);
        s.put(x, y, 'o', JACK, PANEL);
      }
    }
    // the cord rack: a bar with the cords hanging below it
    s.fill(1, RACK_Y, SCENE_W - 2, 1, H_DOUBLE, mix(WOOD, rgb(160, 110, 60), 0.5), PANEL);
    for (let j = 0; j < JACKS; j++) { s.put(jackX(j), RACK_Y + 1, V_LINE, CORD, PANEL); s.put(jackX(j), RACK_Y + 2, UPPER, rgb(200, 190, 170), PANEL); }
    // cords up on the board
    this.setLayer(s, 'cords');
    for (let i = 0; i < this.busy.length; i++) {
      const b = this.busy[i] as number[], l = b[0] as number, j = b[1] as number;
      for (let y = lineY(l) + 1; y <= RACK_Y - 1; y++) s.put(jackX(j), y, V_LINE, rgb(60, 60, 72), PANEL);
      s.put(jackX(j), lineY(l), FULL, rgb(60, 60, 72), PANEL);
    }
    const plug = (l: number, j: number, col: number): void => {
      for (let y = lineY(l) + 1; y <= RACK_Y - 1; y++) s.put(jackX(j), y, V_LINE, col, PANEL);
      s.put(jackX(j), lineY(l), FULL, col, PANEL);
      s.put(jackX(j), RACK_Y + 1, ' ', col, PANEL); s.put(jackX(j), RACK_Y + 2, ' ', col, PANEL);
    };
    if (succ >= 0) plug(5, Math.min(JACKS - 1, Math.max(0, len)), GREEN);
    else if (core.mode === 'password' && len > 0 && !bad) plug(1, Math.min(JACKS - 1, len - 1), CORD);
    // the operator's desk
    this.setLayer(s, 'scene');
    s.fill(0, RACK_Y + 3, SCENE_W, 6, FULL, mix(WOOD, rgb(130, 90, 50), 0.3));
    s.fill(0, RACK_Y + 3, SCENE_W, 1, LOWER, mix(WOOD, rgb(130, 90, 50), 0.3), PANEL);
    const desk = rgb(26, 22, 18);
    s.fill(14, RACK_Y + 4, 52, 5, ' ', 7, desk);
    s.box(13, RACK_Y + 4, 54, 5, rgb(150, 120, 70), desk);
    s.text(15, RACK_Y + 4, succ >= 0 ? ' CONNECTED ' : bad ? ' NO CONNECTION ' : nameMode ? ' Number, please? ' : ' One moment... ', succ >= 0 ? GREEN : bad ? rgb(255, 90, 60) : rgb(230, 200, 140), desk);
    s.text(15, RACK_Y + 5, 'caller', rgb(150, 130, 100), desk);
    s.text(24, RACK_Y + 5, nameMode ? core.field.substr(0, 40) : core.userName(), nameMode ? rgb(255, 220, 150) : rgb(230, 220, 200), desk);
    if (nameMode) this.cursorAt(24 + Math.min(40, len), RACK_Y + 5);
    s.text(15, RACK_Y + 6, core.mode === 'password' ? 'code' : '', rgb(150, 130, 100), desk);
    if (core.mode === 'password') { s.text(24, RACK_Y + 6, mask(Math.min(40, len)), rgb(255, 220, 150), desk); this.cursorAt(24 + Math.min(40, len), RACK_Y + 6); }
    if (succ >= 0) s.text(24, RACK_Y + 6, 'patching you through to the sysop', GREEN, desk);
    if (core.msg) s.text(15, RACK_Y + 7, core.msg.substr(0, 50), msgColor(core), desk);
  }
}
