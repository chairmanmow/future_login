/**
 * Cold Start: a CRT powers on, prints a boot log with the measured link, and
 * gives a plain login: prompt. Powers off on success. The cheapest view, and
 * the one a modem caller is most likely to get.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, SCENE_W, SCENE_H } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier } from '../runtime/types';
import { UPPER, FULL, SQUARE } from '../render/cp437';

interface Line { text: string; kind: number }

export class ColdStartView extends ComposedView {
  id = 'coldstart';
  name = 'Cold Start';
  override intro = 'post' as const;
  override ambient = 'fans' as const;
  weight = 1.3;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 2, bg: 0, title: 10, hiFg: 0, hiBg: 2, barFg: 2 };
  override depth = { bands: ['scene', 'log', 'backdrop'], depths: { scene: 0.08, log: 0.35, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SQ' as const, f: 2600, ms: 5 }],
    success: [{ w: 'SAW' as const, f: 220, ms: 150 }, { w: 'SAW' as const, f: 110, ms: 200 }, { w: 'SAW' as const, f: 55, ms: 300 }],
  };
  private t0 = 0;
  private log: Line[] = [];
  private bootLen = 0;
  private led = 0;

  protected override onReset(ctx: ViewContext): void {
    const r = ctx.rt.link.reading(), b = ctx.rt.board;
    const link = r ? r.kbps.toFixed(1) + ' KB/s  ' + ctx.tier : 'unmeasured  ' + ctx.tier;
    this.t0 = ctx.rt.clock.now();
    this.log = [
      { text: b.name.toUpperCase(), kind: 10 }, { text: 'node ' + b.nodeNum + ' of ' + b.nodeCount, kind: 2 }, { text: '', kind: 2 },
      { text: 'link ........... ' + link, kind: 2 },
      { text: 'terminal ....... ' + ctx.size.cols + 'x' + ctx.size.rows + ' cp437 ' + (ctx.depth === 'true' ? 'truecolor' : ctx.depth === '256' ? '256 colors' : 'ansi'), kind: 2 },
      { text: 'online ......... ' + b.onlineNames().length + ' callers', kind: 2 }, { text: '', kind: 2 },
    ];
    this.bootLen = this.log.length;
    this.led = 0;
  }

  override onEvent(e: CoreEvent, ctx: ViewContext): void {
    const core = ctx.core;
    if (e === 'key' || e === 'back') { this.led = ctx.rt.clock.now(); return; }
    if (e === 'found') this.log.push({ text: 'login: ' + core.userName(), kind: 2 });
    if (e === 'notfound') { this.log.push({ text: 'login: ' + core.lastName, kind: 2 }); this.log.push({ text: 'no such user. type new to join', kind: 12 }); }
    if (e === 'badpass' || e === 'locked') { this.log.push({ text: 'password:', kind: 2 }); this.log.push({ text: e === 'locked' ? 'too many tries' : 'login incorrect', kind: 12 }); this.log.push({ text: '', kind: 2 }); }
    if (e === 'new') { this.log.push({ text: 'login: new', kind: 2 }); this.log.push({ text: 'starting signup...', kind: 11 }); }
    if (e === 'success') { this.log.push({ text: 'password:', kind: 2 }); this.log.push({ text: 'welcome back, ' + core.userName().toLowerCase() + '.', kind: 10 }); }
    if (e === 'sent') this.log.push({ text: 'mail queued.', kind: 11 });
  }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    // the CRT bezel: a dark beige frame around the scene when there is room
    const bz = rgb(70, 62, 50);
    if (ctx.size.cols > 82 && ctx.size.rows > 26) {
      const x0 = this.left - 1, y0 = this.top - 1, w = SCENE_W + 2, h = SCENE_H + 2;
      g.fill(x0 - 1, y0 - 1, w + 2, 1, FULL, bz); g.fill(x0 - 1, y0 + h, w + 2, 1, FULL, bz);
      g.fill(x0 - 1, y0, 1, h, FULL, bz); g.fill(x0 + w, y0, 1, h, FULL, bz);
    }
    void t;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), modem = this.still(), bt = (ctx.rt.clock.now() - this.t0) / 1000;
    s.fill(0, 0, SCENE_W, SCENE_H, ' ', 7, 0);
    if (!modem && bt < 0.8) {
      if (bt < 0.45) { const w = Math.floor(bt / 0.45 * SCENE_W); s.fill(40 - w / 2, 12, w, 1, UPPER, 15); }
      else { const k = Math.floor((bt - 0.45) / 0.35 * 12); s.fill(0, 12 - k, SCENE_W, k * 2 + 1, FULL, 2); s.fill(0, 12, SCENE_W, 1, FULL, 10); }
      return;
    }
    const since = bt - (modem ? 0 : 0.8);
    let budget = modem ? 1e9 : full ? since * 160 : Math.floor(since * 4) * 40;
    const lines: { text: string; kind: number; prompt?: boolean }[] = [];
    for (let i = 0; i < this.log.length; i++) {
      const l = this.log[i] as Line;
      let text = l.text;
      if (i < this.bootLen) { if (budget <= 0) break; text = text.substr(0, Math.max(0, Math.floor(budget))); budget -= l.text.length + 6; }
      lines.push({ text: text, kind: l.kind });
    }
    const booted = budget > 0;
    if (booted && core.mode !== 'success') lines.push({ text: core.mode === 'password' ? 'password: ' : 'login: ' + core.field, kind: 10, prompt: true });
    this.setLayer(s, 'log');
    if (!modem) for (let sy = 0; sy < SCENE_H; sy += 2) s.fill(0, sy, SCENE_W, 1, ' ', 7, rgb(0, 9, 3));
    const top = Math.max(0, lines.length - 20);
    for (let j = top; j < lines.length; j++) {
      const y = 2 + j - top, age = lines.length - 1 - j, l = lines[j] as { text: string; kind: number; prompt?: boolean };
      const col = l.kind === 2 ? mix(rgb(150, 255, 150), rgb(36, 150, 60), Math.min(1, age / 6)) : l.kind === 10 ? rgb(170, 255, 170) : l.kind;
      s.text(3, y, l.text, col);
      if (l.prompt) this.cursorAt(3 + l.text.length, y);
    }
    if (core.msg && core.mode !== 'success' && booted) s.text(3, Math.min(SCENE_H - 1, 2 + lines.length - top), '# ' + core.msg, core.msgKind === 'bad' ? 12 : core.msgKind === 'ok' ? 10 : 11);
    this.setLayer(s, 'scene');
    s.text(3, 0, 'node ' + ctx.rt.board.nodeNum, 2);
    const led = this.led && ctx.rt.clock.now() - this.led < 120;
    s.text(SCENE_W - 12, 0, 'RX', 2); s.put(SCENE_W - 9, 0, SQUARE, led ? 10 : 2); s.text(SCENE_W - 7, 0, 'TX', 2); s.put(SCENE_W - 4, 0, SQUARE, full && this.rnd() < 0.1 ? 10 : 2);
    if (full) {
      const band = Math.floor((t * 4) % 40);
      if (band < SCENE_H) for (let x = 0; x < SCENE_W; x++) { const c = s.cell(x, band); if (c.fg === 2) s.put(x, band, c.ch, 10); }
    }
    if (core.mode === 'success' && !modem) {
      const age = core.modeAge();
      if (age > 1.6) {
        const q = (age - 1.6) / 0.6; s.fill(0, 0, SCENE_W, SCENE_H, ' ', 7, 0);
        if (q < 1) { const lw = Math.floor((1 - q) * SCENE_W); s.fill(40 - lw / 2, 12, lw, 1, UPPER, 15); }
        else if (q < 1.8) s.put(40, 12, SQUARE, q < 1.4 ? 15 : 7);
      }
    }
  }
}
