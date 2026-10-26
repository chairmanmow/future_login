/**
 * Vault: a combination dial that turns a notch per key, tumbler pins that
 * light per password character, doors that part on success.
 */
import { Grid } from '../render/grid';
import { rgb, mix } from '../render/palette';
import { ComposedView, blink, clock, msgColor, SCENE_W, SCENE_H } from './base';
import { ViewContext, PanelSkin } from './view';
import { CoreEvent } from '../core/login';
import { Tier } from '../runtime/types';
import { SHADE_D, SHADE_L, LOWER, FULL, SQUARE, DOT, TRI_DOWN, UPPER } from '../render/cp437';

const STEEL_HI = rgb(120, 126, 140), STEEL_LO = rgb(28, 30, 38);

export class VaultView extends ComposedView {
  id = 'vault';
  name = 'Vault';
  override intro = 'vaultdoor' as const;
  override ambient = 'vault' as const;
  weight = 1;
  tiers: Tier[] = ['full', 'lite', 'static'];
  skin: PanelSkin = { fg: 14, bg: 0, title: 14, hiFg: 0, hiBg: 6, barFg: 7, dbl: true };
  override depth = { bands: ['scene', 'tumblers', 'dial', 'backdrop'], depths: { scene: 0.08, tumblers: 0.3, dial: 0.6, backdrop: 1 } };
  override sounds = {
    key: [{ w: 'SQ' as const, f: 2200, ms: 8 }],
    back: [{ w: 'SQ' as const, f: 1600, ms: 8 }],
    found: [{ w: 'SQ' as const, f: 160, ms: 40 }, { w: 'SILENCE' as const, f: 100, ms: 40 }, { w: 'SQ' as const, f: 120, ms: 70 }],
    success: [{ w: 'SAW' as const, f: 60, ms: 400 }, { w: 'SIN' as const, f: 523, ms: 120 }, { w: 'SIN' as const, f: 784, ms: 260 }],
  };
  private ang = 0;
  private target = 0;
  private tmp = new Grid(SCENE_W, SCENE_H);

  protected override onReset(): void { this.ang = 0; this.target = 0; }

  override onEvent(e: CoreEvent): void {
    if (e === 'key') this.target += 0.42;
    if (e === 'back') this.target -= 0.42;
    if (e === 'found') this.target += Math.PI;
    if (e === 'success') this.target += Math.PI * 4;
  }

  protected override backdrop(g: Grid, t: number, ctx: ViewContext): void {
    // a faint vault-room grid behind the scene
    for (let y = 0; y < g.rows - 2; y += 4) for (let x = 0; x < g.cols; x += 8) g.put(x, y, DOT, rgb(40, 42, 52));
    void t; void ctx;
  }

  protected override drawScene(s: Grid, t: number, ctx: ViewContext): void {
    const core = ctx.core, full = this.full(), modem = this.still();
    const shake = core.ev === 'badpass' && core.evAge() < 0.5 && !modem ? Math.sin(core.evAge() * 50) * 0.12 : 0;
    this.ang = full ? this.ang + (this.target - this.ang) * 0.18 + 0.003 : this.target;
    s.text(2, 0, this.boardName(), 13); s.text(SCENE_W - 7, 0, clock(ctx.rt.clock.now()), 8);
    const cx = 40, cy = 9, rx = 19, ry = 8;
    this.setLayer(s, 'dial');
    if (!modem) {
      for (let fy = cy - ry; fy <= cy + ry; fy++) for (let fx = cx - rx - 1; fx <= cx + rx + 1; fx++) {
        const nx = (fx - cx) / (rx + 1), ny = (fy - cy) / (ry + 0.5);
        if (nx * nx + ny * ny <= 1) s.put(fx, fy, ' ', 7, mix(STEEL_HI, STEEL_LO, (nx + ny + 2) / 4));
      }
      for (let a = 0; a < Math.PI * 2; a += 0.02) s.put(cx + Math.cos(a) * (rx + 2), cy + Math.sin(a) * (ry + 1), SHADE_D, rgb(70, 74, 86), 0);
      const ticks = 50;
      for (let k = 0; k < ticks; k++) {
        const aa = this.ang + shake + k * Math.PI * 2 / ticks - Math.PI / 2;
        const x = cx + Math.cos(aa) * rx, y = cy + Math.sin(aa) * ry;
        if (k % 5 === 0) s.text(Math.round(x) - (k ? 1 : 0), y, String(k * 2), 14); else s.put(x, y, DOT, 7);
      }
      for (let sp = 0; sp < 3; sp++) {
        const sa = this.ang * 1.6 + shake + sp * Math.PI * 2 / 3;
        for (let r = 0.25; r < 0.72; r += 0.09) s.put(cx + Math.cos(sa) * rx * r, cy + Math.sin(sa) * ry * r, r > 0.6 ? SQUARE : DOT, r > 0.6 ? 15 : 8);
      }
      s.text(cx - 1, cy, '(' + SQUARE + ')', 15);
      s.put(cx, cy - ry - 2, TRI_DOWN, 12);
    } else {
      const open = core.mode === 'success' ? 1 : 0;
      s.text(36, 4 - open, LOWER + UPPER + UPPER + UPPER + LOWER, 7); s.text(36, 5 - open, FULL + '   ' + FULL, 7);
      s.fill(34, 6, 11, 1, LOWER, 14); s.fill(34, 7, 11, 5, FULL, 6); s.fill(34, 12, 11, 1, UPPER, 6);
      s.put(39, 8, LOWER, 0, 6); s.put(39, 9, FULL, 0, 6); s.put(39, 10, FULL, 0, 6);
    }
    this.setLayer(s, 'scene');
    const nameMode = this.nameMode();
    s.text(13, 20, 'ACCOUNT', 8);
    s.text(23, 20, nameMode ? core.field : core.userName(), nameMode ? 11 : 15);
    if (nameMode) this.cursorAt(23 + core.field.length, 20);
    this.setLayer(s, 'tumblers');
    s.text(13, 22, 'TUMBLERS', 8);
    const plen = core.mode === 'password' ? core.field.length : core.mode === 'success' ? 12 : 0;
    if (core.mode === 'password') this.cursorAt(23 + Math.min(11, plen) * 3, 22);
    const bad = core.ev === 'badpass' && core.evAge() < 0.8;
    for (let i = 0; i < 12; i++) {
      const lit = i < plen, rising = full && lit && i === plen - 1 && core.ev === 'key' && core.evAge() < 0.15;
      const glow = lit ? Math.min(1, 0.55 + (plen - i) * 0.06) : 0;
      const col = core.mode === 'success' ? rgb(255, 240, 160) : bad ? rgb(230, 60, 60) : lit ? mix(rgb(255, 200, 80), rgb(255, 255, 230), glow - 0.55) : rgb(70, 56, 38);
      s.put(23 + i * 3, 22, lit && !rising ? FULL : LOWER, bad && !lit ? rgb(120, 40, 40) : col);
      s.put(23 + i * 3, 21, lit && !rising ? LOWER : ' ', col);
    }
    this.setLayer(s, 'scene');
    if (core.msg) s.center(19, core.msg, msgColor(core));
    if (core.mode === 'success' && !modem) {
      const age = core.modeAge();
      if (age > 0.9) {
        const off = Math.min(42, Math.floor(Math.pow((age - 0.9) / 1.2, 2) * 42));
        this.splitReveal(s, off, core.userName());
      }
    }
    void blink; void SHADE_L;
  }

  /** The scene splits apart from the middle; gold light pours through. */
  private splitReveal(s: Grid, off: number, who: string): void {
    const tmp = this.tmp;
    tmp.copyFrom(s);
    s.clear(-1);
    for (let y = 0; y < SCENE_H; y++) for (let gx = 40 - off; gx < 40 + off; gx++) s.put(gx, y, y % 2 ? SHADE_D : FULL, mix(rgb(255, 215, 90), rgb(130, 80, 10), Math.abs(gx - 40) / 42), 0);
    const w = 'WELCOME BACK, ' + who.toUpperCase();
    if (off > w.length / 2 + 2) s.text(40 - Math.floor(w.length / 2), 12, w, 0, 6);
    for (let y = 0; y < SCENE_H; y++) for (let x = 0; x < SCENE_W; x++) {
      const i = y * SCENE_W + x;
      if ((tmp.bg[i] as number) < 0) continue;
      const nx = x < 40 ? x - off : x + off;
      if (nx >= 0 && nx < SCENE_W) s.put(nx, y, tmp.ch[i] as string, tmp.fg[i] as number, tmp.bg[i] as number);
    }
  }
}
