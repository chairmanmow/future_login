/**
 * High Score: an arcade attract screen. The table shows real top callers;
 * you enter your name in the initials slots; PLAYER 1 READY on success.
 */
import { Grid } from '../render/grid';
import { rgb, mix, hsv } from '../render/palette';
import { ComposedView, blink, bigWord, bigWordWidth, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { Tier, TopCaller } from '../runtime/types';
import { padLeft } from '../core/std';
import { UPPER } from '../render/cp437';

const RANKS = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH', '7TH', '8TH'];

export class ArcadeView extends ComposedView {
  id = 'arcade';
  name = 'High Score';
  override intro = 'coin' as const;
  override ambient = 'arcade' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 12, bg: 0, title: 14, hiFg: 15, hiBg: 4, barFg: 11, upper: true };
  override depth = { bands: ['scene', 'logo', 'table', 'backdrop'], depths: { scene: 0.08, logo: 0.15, table: 0.45, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SQ' as const, f: 1046, ms: 25 }],
    found: [{ w: 'SQ' as const, f: 1318, ms: 60 }, { w: 'SQ' as const, f: 1568, ms: 60 }],
    badpass: [{ w: 'SQ' as const, f: 196, ms: 120 }, { w: 'SQ' as const, f: 147, ms: 220 }],
    success: [{ w: 'SQ' as const, f: 523, ms: 80 }, { w: 'SQ' as const, f: 659, ms: 80 }, { w: 'SQ' as const, f: 784, ms: 80 }, { w: 'SQ' as const, f: 1046, ms: 160 }, { w: 'SQ' as const, f: 784, ms: 80 }, { w: 'SQ' as const, f: 1046, ms: 320 }],
  };
  private scores: TopCaller[] = [];
  private stars: number[][] = [];

  protected override onReset(ctx: ViewContext): void {
    this.scores = ctx.rt.board.topCallers().slice(0, 6);
    if (!this.scores.length) this.scores = [{ name: 'SYSOP', score: 1000 }];
    this.stars = [];
    for (let i = 0; i < Math.floor(ctx.size.cols * ctx.size.rows / 30); i++) this.stars.push([Math.floor(this.rnd() * ctx.size.cols), Math.floor(this.rnd() * (ctx.size.rows - 2)), this.rnd()]);
  }

  protected override backdrop(g: Grid, t: number): void {
    const full = this.full();
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i] as number[];
      const tw = full ? Math.sin(t * 2 + (st[2] as number) * 30) > 0.6 : (st[2] as number) > 0.7;
      g.put(st[0] as number, st[1] as number, (st[2] as number) > 0.85 ? '*' : '.', tw ? 15 : 8);
    }
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), modem = this.still(), succ = this.successAge();
    const top = this.scores[0] ? this.scores[0].score : 0;
    s.text(3, 0, '1UP', 12); s.text(7, 0, '000000', 15); s.text(34, 0, 'HI SCORE', 12); s.text(43, 0, padLeft(String(top), 6, '0'), 15); s.text(SCENE_W - 10, 0, 'NODE ' + ctx.rt.board.nodeNum, 12);
    this.setLayer(s, 'logo');
    const word = this.boardName().substr(0, 12), lx = Math.floor((SCENE_W - bigWordWidth(word)) / 2);
    bigWord(s, word, lx, 2, (x, y) => (modem ? 14 : mix(rgb(255, 90, 220), rgb(90, 210, 255), ((y - 2) / 5 + (full ? (t * 0.4) % 1 : 0)) % 1)));
    this.setLayer(s, 'table');
    s.center(8, 'HIGH SCORES', full && !blink(t, 1) ? 11 : 14);
    const me = core.mode === 'password' || core.mode === 'success', myName = core.userName().toUpperCase().substr(0, 10);
    const rows: TopCaller[] = this.scores.slice();
    if (me) rows.push({ name: myName, score: succ > 0 ? top + 1790 : 0 });
    rows.sort((a, b) => b.score - a.score);
    for (let i = 0; i < rows.length && i < 7; i++) {
      const r = rows[i] as TopCaller, y = 10 + i, mine = me && r.name === myName;
      const col = mine ? (blink(t, 4) || modem ? 15 : 13) : modem ? ([14, 11, 10, 13, 12, 9][i % 6] as number) : hsv(i * 48 + (full ? t * 70 : 0), 0.75, 1);
      s.text(24, y, RANKS[i] as string, col); s.text(30, y, r.name.toUpperCase().substr(0, 12), col);
      s.text(44, y, mine && succ < 0 ? '------' : padLeft(String(r.score), 6, '0'), col);
    }
    this.setLayer(s, 'scene');
    if (succ > 0) {
      s.fill(14, 17, 52, 3, ' ', 15, 5);
      s.center(18, 'PLAYER 1  READY', full && blink(succ, 6) ? 14 : 15, 5);
      return;
    }
    const nameMode = core.mode !== 'password';
    s.text(14, 17, 'ENTER YOUR NAME', nameMode ? 11 : 8);
    const name = nameMode ? core.field : core.userName();
    for (let k = 0; k < 10; k++) s.put(32 + k * 2, 17, (name.charAt(k) || '_').toUpperCase(), name.charAt(k) ? 15 : 8);
    s.text(14, 19, 'SECRET CODE', nameMode ? 8 : 11);
    const bad = core.ev === 'badpass' && core.evAge() < 0.8;
    for (let p = 0; p < 10; p++) s.put(32 + p * 2, 19, !nameMode && p < core.field.length ? '*' : '_', bad ? 12 : !nameMode && p < core.field.length ? 13 : 8);
    const cur = Math.min(9, core.field.length);
    this.cursorAt(32 + cur * 2, nameMode ? 17 : 19);
    if (core.msg) s.center(21, core.msg.toUpperCase().substr(0, 76), core.msgKind === 'ok' ? 10 : core.msgKind === 'bad' ? 12 : 11);
    s.text(3, 22, 'CREDIT 01', 15);
    s.text(SCENE_W - 14, 22, 'PRESS ENTER', full && !blink(t, 1.5) ? 0 : 14);
    void UPPER;
  }
}
