/**
 * Orbit: the callers who are online circle the board name while chat lines
 * drift past. Your tag waits at the login card and joins the orbit on success.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, blink, mask, msgColor, SCENE_W } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier } from '../runtime/types';
import { DOT, LOWER } from '../render/cp437';

interface Tag { n: string; ph: number; sp: number; me?: boolean; base?: number }

export class OrbitView extends ComposedView {
  id = 'orbit';
  name = 'Orbit';
  override intro = 'launch' as const;
  override ambient = 'space' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite'];
  skin: PanelSkin = { fg: 5, bg: 0, title: 13, hiFg: 15, hiBg: 5, barFg: 11 };
  override depth = { bands: ['scene', 'front', 'card', 'back', 'backdrop'], depths: { scene: 0.08, front: 0.2, card: 0.35, back: 0.8, backdrop: 1 } };
  private tags: Tag[] = [];
  private joinT = 0;
  private chat: string[] = [];

  protected override onReset(ctx: ViewContext): void {
    const names = ctx.rt.board.onlineNames().slice(0, 8);
    if (!names.length) names.push('nobody yet');
    this.tags = names.map((n, i) => ({ n: n, ph: i * (Math.PI * 2 / names.length), sp: 0.18 + (i % 3) * 0.05 }));
    const b = ctx.rt.board;
    this.chat = ['<' + (names[0] || 'sysop') + '> anyone around tonight?', '<' + (names[1] || names[0] || 'sysop') + '> ' + b.name.toLowerCase() + ' radio has the good stuff on',
      '<' + (names[2] || names[0] || 'sysop') + '> new art in the archive', '<' + (names[3] || names[0] || 'sysop') + '> brb, kettle', '<' + (names[4] || names[0] || 'sysop') + '> ' + b.newMessageCount() + ' new on the boards'];
    this.joinT = 0;
  }

  override onEvent(e: CoreEvent, ctx: ViewContext): void { if (e === 'success') this.joinT = ctx.rt.clock.now(); }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    const full = this.full();
    g.curAmbient = true;
    for (let c = 0; c < this.chat.length; c++) {
      const line = this.chat[c] as string;
      const row = ([1, 2, 3, g.rows - 5, g.rows - 4][c] as number), len = line.length + 30;
      const x = full ? g.cols - Math.floor((t * (3 + c) + c * 23) % (g.cols + len)) : (c % 2 ? g.cols - line.length - 2 : 2);
      g.text(x, row, line, 8);
    }
    void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, now = ctx.rt.clock.now();
    const cx = 40, cy = 11, rx = 31, ry = 6;
    this.setLayer(s, 'back');
    for (let a = 0; a < Math.PI * 2; a += 0.05) s.put(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, DOT, mix(rgb(30, 40, 90), rgb(90, 140, 220), (Math.sin(a) + 1) / 2));
    const tags = this.tags.slice();
    const joinAge = core.mode === 'success' ? (now - this.joinT) / 1000 : -1;
    if (joinAge > 1.3) tags.push({ n: core.userName(), ph: 0, sp: 0.2, me: true, base: this.joinT + 1300 });
    const pos = tags.map((g) => {
      const ang = g.ph + (g.me ? (now - (g.base as number)) / 1000 * g.sp + Math.PI / 2 : t * g.sp);
      return { g: g, x: cx + Math.cos(ang) * rx, y: cy + Math.sin(ang) * ry, front: Math.sin(ang) > 0 };
    });
    const tag = (p: { g: Tag; x: number; y: number; front: boolean }): void => {
      const lab = '[' + p.g.n + ']', k = (p.y - (cy - ry)) / (2 * ry);
      s.text(Math.round(p.x - lab.length / 2), p.y, lab, p.g.me ? 15 : mix(rgb(40, 90, 120), rgb(140, 245, 255), k));
    };
    for (let i = 0; i < pos.length; i++) { const p = pos[i]!; if (!p.front) tag(p); }
    this.setLayer(s, 'card');
    const name = this.boardName().split('').join(' ');
    s.center(10, name, 15);
    s.center(12, tags.length + ' online now', 7);
    this.setLayer(s, 'front');
    for (let i = 0; i < pos.length; i++) { const p = pos[i]!; if (p.front) tag(p); }
    // arrival card
    this.setLayer(s, 'card');
    s.box(18, 16, 44, 5, 5, 0); s.fill(19, 17, 42, 3, ' ', 7, 0);
    this.setLayer(s, 'scene');
    const nameMode = core.mode !== 'password' && core.mode !== 'success';
    s.text(20, 17, 'arriving', 8); s.text(30, 17, nameMode ? core.field : core.userName(), nameMode ? 11 : 15);
    if (nameMode) this.cursorAt(30 + core.field.length, 17);
    s.text(20, 18, 'key', 8); s.text(30, 18, core.mode === 'password' ? mask(core.field.length) : '', 13);
    if (core.mode === 'password') this.cursorAt(30 + core.field.length, 18);
    if (core.msg) s.text(20, 19, core.msg.substr(0, 40), msgColor(core));
    if (core.mode === 'password' || (core.mode === 'success' && joinAge <= 1.3)) {
      let lab = '[' + core.userName() + '?]', px = 40, py = 16;
      if (core.mode === 'success') { const q = Math.min(1, joinAge / 1.3); py = 16 - q * (16 - (cy + ry)); lab = '[' + core.userName() + ']'; }
      if (core.ev === 'badpass' && core.evAge() < 0.6) px += Math.sin(core.evAge() * 40) * 1.5;
      s.text(Math.round(px - lab.length / 2), Math.round(py), lab, core.ev === 'badpass' && core.evAge() < 0.8 ? 12 : blink(t, 1.5) ? 13 : 5);
    }
    void SCENE_W; void LOWER;
  }
}
