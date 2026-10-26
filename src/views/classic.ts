/**
 * Classic: the look the board has had, carried over so nothing is lost on the
 * day the module flips. A bordered card with the gradient header, the message
 * line and the prompt, over a starfield with fireflies. Also the floor every
 * other view degrades to: 80x24, 16 colors, any tier.
 */
import { Grid } from '../render/grid';
import { View, ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { compositionLeft } from '../chrome/chrome';

const HEADER_GRADIENT = [13, 12, 14, 10, 11, 9, 11, 10, 14, 12];

interface Star { x: number; y: number; k: number }
interface Fly { x: number; y: number; vx: number; vy: number; ph: number }

export class ClassicView implements View {
  id = 'classic';
  name = 'Classic';
  intro = 'modem' as const;
  ambient = 'hum' as const;
  weight = 1;
  tiers: ('full' | 'lite' | 'static')[] = ['full', 'lite', 'static'];
  minSize = { cols: 80, rows: 24 };
  skin: PanelSkin = { fg: 12, bg: 0, title: 14, hiFg: 15, hiBg: 5, barFg: 7, dbl: true };
  depth = { bands: ['content', 'card', 'canvas', 'backdrop'], depths: { content: 0.08, card: 0.22, canvas: 0.85, backdrop: 1.0 } };
  private stars: Star[] = [];
  private flies: Fly[] = [];
  private gradOffset = 0;
  private lastTick = 0;

  reset(ctx: ViewContext): void {
    this.stars = []; this.flies = [];
    const rnd = ctx.rt.rng;
    const n = Math.floor(ctx.size.cols * ctx.size.rows / 28);
    for (let i = 0; i < n; i++) this.stars.push({ x: Math.floor(rnd.next() * ctx.size.cols), y: Math.floor(rnd.next() * (ctx.size.rows - 2)), k: rnd.next() });
    for (let i = 0; i < 6; i++) this.flies.push({ x: rnd.next() * ctx.size.cols, y: rnd.next() * (ctx.size.rows - 2), vx: (rnd.next() - 0.5) * 6, vy: (rnd.next() - 0.5) * 2, ph: rnd.next() * 6 });
  }

  onEvent(e: CoreEvent, ctx: ViewContext): void {
    if (e === 'success') for (let i = 0; i < this.flies.length; i++) (this.flies[i] as Fly).ph = i;
    void ctx;
  }

  draw(g: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, size = ctx.size, animate = ctx.tier === 'full';
    const left = compositionLeft(size);
    g.curLayer = ctx.layerOf('backdrop'); g.curAmbient = false;
    g.clear(0);
    // backdrop
    g.curLayer = ctx.layerOf('canvas'); g.curAmbient = true;
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i] as Star;
      const tw = animate ? Math.sin(t * 1.5 + s.k * 20) > 0.7 : s.k > 0.6;
      g.put(s.x, s.y, s.k > 0.8 ? '*' : '.', tw ? 15 : 8);
    }
    if (ctx.tier !== 'static') {
      const dt = this.lastTick ? Math.min(0.25, t - this.lastTick) : 0;
      this.lastTick = t;
      for (let i = 0; i < this.flies.length; i++) {
        const f = this.flies[i] as Fly;
        if (animate) {
          f.x += f.vx * dt; f.y += f.vy * dt;
          if (f.x < 0 || f.x >= size.cols) f.vx = -f.vx;
          if (f.y < 0 || f.y >= size.rows - 2) f.vy = -f.vy;
        }
        const on = Math.sin(t * 2 + f.ph) > 0.2;
        g.put(f.x, f.y, on ? '\xf9' : '\xfa', on ? 14 : 6);
      }
    }
    // the card, centered in the composition and vertically on the screen
    const cardW = 70, cardH = 8;
    const cx = left + Math.floor((Math.min(80, size.cols) - cardW) / 2), cy = Math.max(1, Math.floor((size.rows - 2 - cardH) / 2) - 1);
    g.curLayer = ctx.layerOf('card'); g.curAmbient = false;
    g.fill(cx, cy, cardW, cardH, ' ', 7, 0);
    g.box(cx, cy, cardW, cardH, 12, 0, true);
    g.curLayer = ctx.layerOf('content');
    // header gradient: scroll on full, shine on lite, static otherwise
    const title = ctx.rt.board.name;
    if (animate) this.gradOffset = Math.floor(t * 8);
    const shine = ctx.tier === 'lite' ? Math.floor(t * 4) % (title.length * 2) : -1;
    for (let i = 0; i < title.length; i++) {
      let col = HEADER_GRADIENT[(this.gradOffset + i) % HEADER_GRADIENT.length] as number;
      if (i === shine) col = 15;
      g.put(cx + 3 + i, cy + 1, title.charAt(i), col);
    }
    g.text(cx + cardW - 3 - 11, cy + 1, 'node ' + ctx.rt.board.nodeNum + ' of ' + ctx.rt.board.nodeCount, 8);
    const pass = core.mode === 'password', done = core.mode === 'success';
    const label = pass ? 'Password' : 'Name or email';
    g.text(cx + 3, cy + 3, label, 11);
    g.text(cx + 3 + label.length, cy + 3, ' : ', 14);
    const fx = cx + 3 + label.length + 3;
    const shown = done ? core.userName() : core.fieldText();
    g.text(fx, cy + 3, shown, 13);
    if (!done && !core.panel) ctx.cursor = { x: fx + shown.length, y: cy + 3 };
    if (core.acct && !done) g.text(cx + 3, cy + 4, 'signing in as ' + core.acct.alias, 8);
    if (core.msg) g.text(cx + 3, cy + 5, core.msg.substr(0, cardW - 6), core.msgKind === 'ok' ? 10 : core.msgKind === 'bad' ? 12 : 11);
    g.text(cx + 3, cy + 6, 'type NEW to join', 8);
    if (done) {
      const age = core.modeAge();
      const w = Math.min(cardW - 2, Math.floor(age * 60));
      g.fill(cx + 1, cy + cardH - 1, w, 1, '\xdf', 10);
    }
  }
}
