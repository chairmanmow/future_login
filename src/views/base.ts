/**
 * A view composed in an 80x23 scene centered on the screen over a backdrop
 * that fills the whole terminal. Bigger terminals get more backdrop and a
 * centered scene, never a scene stuck in a corner.
 */
import { Grid } from '../render/grid';
import { View, ViewContext, PanelSkin, Size, DepthSpec, SoundSpec, AmbientSpec, IntroSpec } from './view';
import { CoreEvent, LoginCore } from '../core/login';
import { Tier } from '../runtime/types';
import { compositionLeft } from '../chrome/chrome';

export const SCENE_W = 80;
export const SCENE_H = 23;

export function blink(t: number, hz?: number): boolean { return Math.floor(t * (hz || 2)) % 2 === 0; }
export function mask(n: number): string { let s = ''; for (let i = 0; i < n; i++) s += '*'; return s; }
export function msgColor(core: LoginCore): number { return core.msgKind === 'ok' ? 10 : core.msgKind === 'bad' ? 12 : 11; }
export function clock(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours(), m = d.getMinutes();
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}

export abstract class ComposedView implements View {
  abstract id: string;
  abstract name: string;
  abstract weight: number;
  abstract tiers: Tier[];
  abstract skin: PanelSkin;
  minSize: Size = { cols: 80, rows: 24 };
  depth?: DepthSpec;
  sounds?: { [e: string]: SoundSpec };
  intro?: IntroSpec;
  ambient?: AmbientSpec;
  protected scene: Grid = new Grid(SCENE_W, SCENE_H);
  protected left = 0;
  protected top = 0;
  protected ctx!: ViewContext;

  reset(ctx: ViewContext): void {
    this.ctx = ctx;
    this.left = compositionLeft(ctx.size);
    this.top = Math.max(0, Math.floor((ctx.size.rows - 2 - SCENE_H) / 2));
    this.scene = new Grid(SCENE_W, SCENE_H);
    this.onReset(ctx);
  }

  /** Per-view state for a new call, size or tier. */
  protected onReset(ctx: ViewContext): void { void ctx; }

  /** Fill the whole terminal behind the scene. Default: black. */
  protected backdrop(g: Grid, t: number, ctx: ViewContext): void { void g; void t; void ctx; }

  /** Draw the 80x23 scene. Cells left with bg -1 show the backdrop. */
  protected abstract drawScene(s: Grid, t: number, ctx: ViewContext): void;

  onEvent(e: CoreEvent, ctx: ViewContext): void { void e; void ctx; }

  draw(g: Grid, t: number, ctx: ViewContext): void {
    this.ctx = ctx;
    g.curLayer = ctx.layerOf('backdrop'); g.curAmbient = true;
    g.clear(0);
    this.backdrop(g, t, ctx);
    const s = this.scene;
    s.curLayer = ctx.layerOf('scene'); s.curAmbient = false;
    s.clear(-1);
    this.drawScene(s, t, ctx);
    g.blit(s, this.left, this.top);
  }

  /** Place the terminal cursor at a scene coordinate. */
  protected cursorAt(x: number, y: number): void { this.ctx.cursor = { x: this.left + x, y: this.top + y }; }
  protected rnd(): number { return this.ctx.rt.rng.next(); }
  protected full(): boolean { return this.ctx.tier === 'full'; }
  protected still(): boolean { return this.ctx.tier === 'static'; }
  protected nameMode(): boolean { const m = this.ctx.core.mode; return m === 'name'; }
  protected successAge(): number { return this.ctx.core.mode === 'success' ? this.ctx.core.modeAge() : -1; }
  protected boardName(): string { return this.ctx.rt.board.name.toUpperCase(); }
  protected setLayer(s: Grid, band: string): void { s.curLayer = this.ctx.layerOf(band); }
}

/** A 5x5 block font for the board name. */
const FONT5: { [c: string]: string[] } = {
  F: ['#####', '#....', '####.', '#....', '#....'], U: ['#...#', '#...#', '#...#', '#...#', '.###.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..'], R: ['####.', '#...#', '####.', '#..#.', '#...#'],
  E: ['#####', '#....', '####.', '#....', '#####'], L: ['#....', '#....', '#....', '#....', '#####'],
  A: ['.###.', '#...#', '#####', '#...#', '#...#'], N: ['#...#', '##..#', '#.#.#', '#..##', '#...#'],
  D: ['####.', '#...#', '#...#', '#...#', '####.'], S: ['.####', '#....', '.###.', '....#', '####.'],
  B: ['####.', '#...#', '####.', '#...#', '####.'], O: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  I: ['#####', '..#..', '..#..', '..#..', '#####'], C: ['.####', '#....', '#....', '#....', '.####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'], H: ['#...#', '#...#', '#####', '#...#', '#...#'],
  G: ['.####', '#....', '#..##', '#...#', '.####'], K: ['#...#', '#..#.', '###..', '#..#.', '#...#'],
  P: ['####.', '#...#', '####.', '#....', '#....'], W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  Y: ['#...#', '.#.#.', '..#..', '..#..', '..#..'], V: ['#...#', '#...#', '#...#', '.#.#.', '..#..'],
  X: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'], Z: ['#####', '...#.', '..#..', '.#...', '#####'],
  J: ['..###', '...#.', '...#.', '#..#.', '.##..'], Q: ['.###.', '#...#', '#.#.#', '#..#.', '.##.#'],
  ' ': ['.....', '.....', '.....', '.....', '.....'], '-': ['.....', '.....', '#####', '.....', '.....'],
  '0': ['.###.', '#..##', '#.#.#', '##..#', '.###.'], '1': ['..#..', '.##..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '...#.', '..#..', '#####'], '3': ['####.', '....#', '.###.', '....#', '####.'],
  '4': ['#...#', '#...#', '#####', '....#', '....#'], '5': ['#####', '#....', '####.', '....#', '####.'],
  '6': ['.####', '#....', '####.', '#...#', '.###.'], '7': ['#####', '....#', '...#.', '..#..', '..#..'],
  '8': ['.###.', '#...#', '.###.', '#...#', '.###.'], '9': ['.###.', '#...#', '.####', '....#', '####.'],
};

/** Draw a word in the block font at (x, y); colorAt picks each cell's color. Width = letters*6-1. */
export function bigWord(s: Grid, word: string, x: number, y: number, colorAt: (x: number, y: number) => number, shadow?: boolean): void {
  word = word.toUpperCase();
  for (let k = 0; k < word.length; k++) {
    const gl = FONT5[word.charAt(k)];
    if (!gl) continue;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if ((gl[j] as string).charAt(i) === '#') {
      const cx = x + k * 6 + i;
      if (shadow !== false) s.put(cx + 1, y + j + 1, '\xdb', 8);
      s.put(cx, y + j, '\xdb', colorAt(cx, y + j));
    }
  }
}

export function bigWordWidth(word: string): number { return word.length * 6 - 1; }
