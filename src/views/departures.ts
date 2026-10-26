/**
 * Departures: a split-flap board of live board data; your name flips in
 * letter by letter.
 */
import { Grid } from '../render/grid';
import { rgb } from '../render/palette';
import { ComposedView, clock, mask, SCENE_W, SCENE_H } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier, Rng } from '../runtime/types';
import { H_LINE, H_DOUBLE, T_LEFT_D, T_RIGHT_D } from '../render/cp437';

const FLAPCH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const TILE = rgb(46, 47, 54), TILE_SPIN = rgb(70, 72, 82), CREAM = rgb(242, 232, 200), AMBER = rgb(255, 182, 40), GREEN = rgb(110, 240, 120);

class Flap {
  cur: string[] = [];
  tgt: string[] = [];
  rem: number[] = [];
  constructor(public len: number, private rng: Rng) {
    for (let i = 0; i < len; i++) { this.cur.push(' '); this.tgt.push(' '); this.rem.push(0); }
  }
  set(str: string, tier: Tier, stagger?: number): void {
    str = String(str).toUpperCase();
    for (let i = 0; i < this.len; i++) {
      const ch = str.charAt(i) || ' ';
      if (ch === this.tgt[i]) continue;
      this.tgt[i] = ch;
      this.rem[i] = tier === 'static' ? 0 : tier === 'lite' ? 1 + Math.floor(this.rng.next() * 2) : 3 + Math.floor(this.rng.next() * 5) + (stagger ? Math.floor(i * stagger) : 0);
      if (!this.rem[i]) this.cur[i] = ch;
    }
  }
  step(): void {
    for (let i = 0; i < this.len; i++) if ((this.rem[i] as number) > 0) {
      this.rem[i] = (this.rem[i] as number) - 1;
      this.cur[i] = this.rem[i] ? FLAPCH.charAt(Math.floor(this.rng.next() * FLAPCH.length)) : (this.tgt[i] as string);
    }
  }
  draw(s: Grid, x: number, y: number, fg: number, bg: number, gap?: boolean): void {
    for (let i = 0; i < this.len; i++) s.put(x + i * (gap ? 2 : 1), y, this.cur[i] as string, this.rem[i] ? rgb(150, 150, 160) : fg, this.rem[i] ? TILE_SPIN : bg);
  }
  text(): string { return this.tgt.join(''); }
}

interface Row { t: Flap; d: Flap; g: Flap; m: Flap; alt: number; remarks: string[] }

export class DeparturesView extends ComposedView {
  id = 'departures';
  name = 'Departures';
  override intro = 'flapboard' as const;
  override ambient = 'hall' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 14, bg: 0, title: 14, hiFg: 0, hiBg: 3, barFg: 14, dbl: true, upper: true };
  override depth = { bands: ['scene', 'rows', 'board', 'backdrop'], depths: { scene: 0.08, rows: 0.3, board: 0.55, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SQ' as const, f: 300, ms: 6 }, { w: 'SQ' as const, f: 260, ms: 6 }],
    found: [{ w: 'SQ' as const, f: 300, ms: 6 }, { w: 'SQ' as const, f: 260, ms: 6 }, { w: 'SQ' as const, f: 300, ms: 6 }, { w: 'SIN' as const, f: 880, ms: 120 }],
    success: [{ w: 'SIN' as const, f: 660, ms: 120 }, { w: 'SIN' as const, f: 880, ms: 120 }, { w: 'SIN' as const, f: 1100, ms: 240 }],
  };
  private title!: Flap;
  private clk!: Flap;
  private rows: Row[] = [];
  private nameF!: Flap;
  private passF!: Flap;
  private stat!: Flap;
  private nextLife = 0;
  private lastStep = 0;

  protected override onReset(ctx: ViewContext): void {
    const rng = ctx.rt.rng, tier = ctx.tier, b = ctx.rt.board;
    this.title = new Flap(28, rng); this.clk = new Flap(5, rng);
    this.rows = [];
    const online = b.onlineNames(), doors = b.doorNames(), msgs = b.newMessageCount();
    const h = new Date(ctx.rt.clock.now()).getHours();
    const times = [0, 5, 10, 25, 30].map((m) => (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m);
    const specs: [string, string, string[]][] = [
      [doors[0] || 'ARCADE', 'N3', ['BOARDING', online.length ? online.length + ' IN ARENA' : 'OPEN']],
      ['CHAT', 'N1', [online.length + ' ABOARD', Math.max(0, online.length - 1) + ' ABOARD']],
      ['MESSAGE BOARDS', '--', [msgs + ' NEW', (msgs + 1) + ' NEW']],
      [doors[1] || 'FILES', 'N5', ['DELAYED', 'ON TIME']],
      [b.name.toUpperCase() + ' RADIO', '--', ['ON AIR', 'REQUESTS OPEN']],
    ];
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i] as [string, string, string[]];
      const r: Row = { t: new Flap(5, rng), d: new Flap(18, rng), g: new Flap(2, rng), m: new Flap(14, rng), alt: 0, remarks: sp[2] };
      r.t.set(times[i] as string, tier, 0.6); r.d.set(sp[0], tier, 0.6); r.g.set(sp[1], tier); r.m.set(sp[2][0] as string, tier, 0.6);
      this.rows.push(r);
    }
    this.title.set(b.name.toUpperCase() + ' DEPARTURES', tier, 0.5);
    this.nameF = new Flap(14, rng); this.passF = new Flap(10, rng); this.stat = new Flap(30, rng);
    this.stat.set('CHECK IN BELOW', tier, 0.3);
    this.nextLife = ctx.rt.clock.now() + 4000;
    this.lastStep = 0;
  }

  override onEvent(e: CoreEvent, ctx: ViewContext): void {
    const core = ctx.core, tier = ctx.tier;
    if (e === 'success') {
      this.title.set('WELCOME ABOARD ' + core.userName(), tier, 0.4);
      for (let i = 0; i < this.rows.length; i++) (this.rows[i] as Row).m.set('DEPARTED', tier, 0.8 + i);
    }
    const m = core.msg.replace(/[^A-Za-z0-9 ,.']/g, '');
    if (e !== 'key' && e !== 'back' && e !== 'panel' && e !== 'panelclose') this.stat.set(e === 'found' ? 'FOUND. PROCEED TO GATE' : m, tier, 0.3);
  }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    // hall floor and ceiling lights beyond the 80 columns
    for (let y = 0; y < g.rows - 2; y++) for (let x = 0; x < g.cols; x++) if ((x + y) % 11 === 0) g.put(x, y, '\xfa', rgb(36, 36, 44));
    void t; void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, tier = ctx.tier, now = ctx.rt.clock.now();
    if (tier !== 'static' && now > this.nextLife && core.mode !== 'success') {
      const r = this.rows[Math.floor(this.rnd() * this.rows.length)] as Row;
      r.alt ^= 1; r.m.set(r.remarks[r.alt] as string, tier);
      this.nextLife = now + 3000 + this.rnd() * 4000;
    }
    const nameMode = core.mode !== 'password' && core.mode !== 'success';
    const quick: Tier = tier === 'static' ? 'static' : 'lite';
    this.nameF.set(nameMode ? core.field : core.userName(), quick);
    this.passF.set(core.mode === 'password' ? mask(core.field.length) : core.mode === 'success' ? '**********' : '', quick);
    this.clk.set(clock(now), tier);
    // flaps step at most 10 times a second whatever the frame rate
    if (t - this.lastStep >= 0.1 || tier === 'static') {
      this.lastStep = t;
      this.title.step(); this.clk.step(); this.nameF.step(); this.passF.step(); this.stat.step();
      for (let i = 0; i < this.rows.length; i++) { const r = this.rows[i] as Row; r.t.step(); r.d.step(); r.g.step(); r.m.step(); }
    }
    this.setLayer(s, 'board');
    s.box(0, 0, SCENE_W, SCENE_H, 8, 0, true);
    this.title.draw(s, 3, 1, AMBER, 0);
    this.clk.draw(s, SCENE_W - 9, 1, AMBER, 0);
    s.text(3, 3, 'TIME', 3); s.text(11, 3, 'DESTINATION', 3); s.text(32, 3, 'GATE', 3); s.text(40, 3, 'REMARKS', 3);
    s.fill(1, 4, SCENE_W - 2, 1, H_LINE, 8);
    this.setLayer(s, 'rows');
    for (let j = 0; j < this.rows.length; j++) {
      const row = this.rows[j] as Row, y = 5 + j * 2;
      s.fill(3, y, 5, 1, ' ', 7, TILE); s.fill(11, y, 18, 1, ' ', 7, TILE); s.fill(32, y, 2, 1, ' ', 7, TILE); s.fill(40, y, 14, 1, ' ', 7, TILE);
      row.t.draw(s, 3, y, AMBER, TILE); row.d.draw(s, 11, y, CREAM, TILE); row.g.draw(s, 32, y, AMBER, TILE);
      const dep = row.m.text().replace(/\s+$/, '') === 'DEPARTED';
      row.m.draw(s, 40, y, dep ? GREEN : AMBER, TILE);
    }
    this.setLayer(s, 'board');
    s.fill(1, 15, SCENE_W - 2, 1, H_DOUBLE, 8); s.put(0, 15, T_LEFT_D, 8); s.put(SCENE_W - 1, 15, T_RIGHT_D, 8);
    this.setLayer(s, 'scene');
    s.text(3, 17, 'PASSENGER', 3);
    for (let a = 0; a < 14; a++) s.put(17 + a * 2, 17, ' ', 7, TILE);
    this.nameF.draw(s, 17, 17, CREAM, TILE, true);
    if (nameMode) this.cursorAt(17 + Math.min(13, core.field.length) * 2, 17);
    s.text(3, 19, 'BOARDING PASS', 3);
    for (let b = 0; b < 10; b++) s.put(17 + b * 2, 19, ' ', 7, TILE);
    this.passF.draw(s, 17, 19, core.mode === 'success' ? GREEN : AMBER, TILE, true);
    if (core.mode === 'password') this.cursorAt(17 + Math.min(9, core.field.length) * 2, 19);
    s.text(3, 21, 'STATUS', 3);
    this.stat.draw(s, 17, 21, core.msgKind === 'bad' ? 12 : core.msgKind === 'ok' ? 10 : 14, 0);
  }
}
