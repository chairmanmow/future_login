/**
 * Newsroom: a teleprinter hammers out the bulletin a character at a time
 * and then asks for your name on the same paper. A wrong password prints a
 * line of overstrike; on success the wire signs off with your name.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, mask, clock, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier } from '../runtime/types';
import { FULL, UPPER, LOWER, SHADE_L, SHADE_M, SQUARE, BULLET } from '../render/cp437';

const PAPER_X = 6, PAPER_Y = 1, PAPER_W = 56, PAPER_H = 16;
const PAPER = rgb(236, 226, 200), INK = rgb(44, 42, 52), FAINT = rgb(120, 112, 100), STEEL = rgb(90, 92, 100), RED = rgb(170, 40, 40);
const CPS = 80;

export class NewsroomView extends ComposedView {
  id = 'newsroom';
  name = 'Newsroom';
  override intro = 'teletype' as const;
  override ambient = 'newsroom' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 7, bg: 0, title: 15, hiFg: 0, hiBg: 7, barFg: 15 };
  override depth = { bands: ['scene', 'paper', 'machine', 'backdrop'], depths: { scene: 0.08, paper: 0.25, machine: 0.5, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SQ' as const, f: 2400, ms: 10 }],
    back: [{ w: 'SQ' as const, f: 1600, ms: 10 }],
    badpass: [{ w: 'SQ' as const, f: 2400, ms: 10 }, { w: 'SQ' as const, f: 2400, ms: 10 }, { w: 'SQ' as const, f: 2400, ms: 10 }, { w: 'SQ' as const, f: 2400, ms: 10 }],
    success: [{ w: 'SIN' as const, f: 2637, ms: 300 }],
  };
  private preamble: string[] = [];
  private startedAt = 0;
  private lastKey = '';
  private keyAt = 0;
  private strikes: string[] = [];

  protected override onReset(ctx: ViewContext): void {
    const b = ctx.rt.board, d = new Date(ctx.rt.clock.now());
    const online = b.onlineNames().length, msgs = b.newMessageCount(), doors = b.doorNames();
    this.preamble = [
      'ZCZC ' + b.name.toUpperCase().replace(/[^A-Z0-9]/g, '').substr(0, 6) + '001  ' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(),
      b.name.toUpperCase() + ' WIRE SERVICE  ' + clock(ctx.rt.clock.now()),
      '',
      'BULLETIN -- ' + online + ' CALLER' + (online === 1 ? '' : 'S') + ' ONLINE, ' + msgs + ' NEW MESSAGE' + (msgs === 1 ? '' : 'S'),
      'OPEN TONIGHT: ' + (doors.length ? doors.slice(0, 3).join(', ').toUpperCase() : 'CHAT, MAIL, GAMES'),
      '',
      'OPERATOR: STATE YOUR NAME AND PRESS ENTER',
    ];
    this.startedAt = ctx.rt.clock.now();
    this.strikes = []; this.lastKey = '';
  }

  override onEvent(e: CoreEvent, ctx: ViewContext): void {
    const core = ctx.core;
    if (e === 'key') { this.lastKey = core.field.slice(-1).toUpperCase(); this.keyAt = ctx.rt.clock.now(); }
    if (e === 'badpass') this.strikes.push('XXXXXXXXXXXXXXXX  ' + (core.msg || 'NOT ACCEPTED').toUpperCase());
    if (e === 'found') this.strikes = [];
  }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    for (let y = 0; y < g.rows - 2; y++) g.fill(0, y, g.cols, 1, (y + this.top) % 2 ? SHADE_L : ' ', rgb(40, 44, 50), rgb(26, 28, 34));
    void t; void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), still = this.still(), succ = this.successAge(), now = ctx.rt.clock.now();
    const nameMode = core.mode !== 'password' && core.mode !== 'success';
    // what the wire has printed so far; a caller who starts typing gets the prompt at once
    let budget = still || core.field.length || core.mode !== 'name' || core.touched ? 1000000 : Math.floor((now - this.startedAt) / 1000 * CPS);
    const lines: { text: string; col: number }[] = [];
    let done = true;
    for (let i = 0; i < this.preamble.length; i++) {
      const ln = this.preamble[i] as string;
      if (budget >= ln.length) { lines.push({ text: ln, col: INK }); budget -= ln.length + 1; }
      else { lines.push({ text: ln.substr(0, Math.max(0, budget)), col: INK }); done = false; break; }
    }
    let cursor: number[] | null = null;
    if (done) {
      lines.push({ text: '> ' + (nameMode ? core.field : core.userName()), col: INK });
      if (nameMode) cursor = [2 + core.field.length, lines.length - 1];
      for (let i = 0; i < this.strikes.length; i++) lines.push({ text: this.strikes[i] as string, col: RED });
      if (core.mode === 'password' || succ >= 0) {
        lines.push({ text: 'OPERATOR: STATE YOUR PASSWORD', col: INK });
        lines.push({ text: '> ' + (core.mode === 'password' ? mask(core.field.length) : '********'), col: INK });
        if (core.mode === 'password') cursor = [2 + core.field.length, lines.length - 1];
      }
      if (succ >= 0) { lines.push({ text: '', col: INK }); lines.push({ text: 'WELCOME ' + core.userName().toUpperCase() + ' -- PATCHING YOU THROUGH', col: rgb(30, 110, 50) }); lines.push({ text: 'NNNN', col: INK }); }
      else if (core.msg && core.ev !== 'badpass') lines.push({ text: core.msg.toUpperCase(), col: core.msgKind === 'bad' ? RED : FAINT });
    }
    const first = Math.max(0, lines.length - (PAPER_H - 1));
    // the paper
    this.setLayer(s, 'paper');
    s.fill(PAPER_X, PAPER_Y, PAPER_W, PAPER_H, ' ', 7, PAPER);
    for (let x = PAPER_X; x < PAPER_X + PAPER_W; x++) { s.put(x, PAPER_Y - 1, x % 2 ? LOWER : ' ', PAPER, null); s.put(x, PAPER_Y + PAPER_H, UPPER, PAPER, null); }
    for (let y = PAPER_Y; y < PAPER_Y + PAPER_H; y += 2) { s.put(PAPER_X, y, 'o', FAINT, PAPER); s.put(PAPER_X + PAPER_W - 1, y, 'o', FAINT, PAPER); }
    for (let i = first; i < lines.length; i++) {
      const ln = lines[i] as { text: string; col: number }, y = PAPER_Y + 1 + i - first;
      s.text(PAPER_X + 3, y, ln.text.substr(0, PAPER_W - 6), ln.col, PAPER);
      if (i === lines.length - 1 && !cursor) s.put(PAPER_X + 3 + Math.min(PAPER_W - 6, ln.text.length), y, !full || Math.floor(t * 5) % 2 ? FULL : ' ', FAINT, PAPER);
    }
    if (cursor) this.cursorAt(PAPER_X + 3 + Math.min(PAPER_W - 7, cursor[0] as number), PAPER_Y + 1 + (cursor[1] as number) - first);
    // the machine beside the paper: reels and lamps
    this.setLayer(s, 'machine');
    s.fill(PAPER_X + PAPER_W + 2, PAPER_Y, 14, PAPER_H + 1, ' ', 7, STEEL);
    s.box(PAPER_X + PAPER_W + 2, PAPER_Y, 14, PAPER_H + 1, rgb(140, 142, 150), STEEL);
    const spin = still ? 0 : Math.floor(t * (done ? 2 : 8)) % 4;
    const reel = (x: number, y: number): void => { s.text(x, y, '/---\\', rgb(200, 200, 210), STEEL); s.text(x, y + 1, '| ' + '|/-\\'.charAt(spin) + ' |', rgb(200, 200, 210), STEEL); s.text(x, y + 2, '\\---/', rgb(200, 200, 210), STEEL); };
    reel(PAPER_X + PAPER_W + 4, PAPER_Y + 1); reel(PAPER_X + PAPER_W + 4, PAPER_Y + 5);
    const lamp = (y: number, label: string, on: boolean, col: number): void => { s.put(PAPER_X + PAPER_W + 4, y, on ? SQUARE : BULLET, on ? col : rgb(60, 60, 66), STEEL); s.text(PAPER_X + PAPER_W + 6, y, label, rgb(200, 200, 210), STEEL); };
    lamp(PAPER_Y + 10, 'LINE', true, rgb(110, 240, 120));
    lamp(PAPER_Y + 11, 'MOTOR', !done || core.evAge() < 0.3 || succ >= 0, rgb(255, 190, 60));
    lamp(PAPER_Y + 12, 'BELL', succ >= 0 ? Math.floor(t * 4) % 2 === 0 : core.ev === 'badpass' && core.evAge() < 1, rgb(255, 80, 60));
    s.text(PAPER_X + PAPER_W + 4, PAPER_Y + 14, this.boardName().substr(0, 10), rgb(230, 230, 240), STEEL);
    s.text(PAPER_X + PAPER_W + 4, PAPER_Y + 15, 'MODEL ' + (ctx.rt.board.nodeNum || 1) + '5', rgb(150, 152, 160), STEEL);
    // the keyboard
    this.setLayer(s, 'scene');
    s.fill(0, 18, SCENE_W, 5, FULL, rgb(44, 46, 54));
    const rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] as string, y = 19 + r, x0 = 12 + r * 2;
      for (let k = 0; k < row.length; k++) {
        const ch = row.charAt(k), hot = ch === this.lastKey && now - this.keyAt < 180;
        s.text(x0 + k * 5, y, hot ? '[' + ch + ']' : ' ' + ch + ' ', hot ? rgb(20, 20, 24) : rgb(230, 230, 240), hot ? rgb(255, 230, 150) : rgb(70, 72, 84));
      }
    }
    s.text(14, 22, '                SPACE                ', rgb(230, 230, 240), rgb(70, 72, 84));
    s.text(60, 19, 'ENTER', rgb(230, 230, 240), rgb(70, 72, 84));
    void SHADE_M; void mix;
  }
}
