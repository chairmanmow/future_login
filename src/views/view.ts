/**
 * The view contract. A view is pure: given a grid, a time and the core's state
 * it draws; it never reads input or the terminal.
 */
import { Grid } from '../render/grid';
import { LoginCore, CoreEvent } from '../core/login';
import { Tier, ColorDepth, Runtime } from '../runtime/types';
import { Tone, AmbientKind } from '../audio/apc';
import { FxKind } from '../audio/fx';

export interface PanelSkin {
  /** Border and body colors. bg must be a palette index 0..7. */
  fg: number;
  bg: number;
  title: number;
  hiFg: number;
  hiBg: number;
  barFg: number;
  dbl?: boolean;
  upper?: boolean;
}

export interface Size { cols: number; rows: number }

export interface ViewContext {
  core: LoginCore;
  rt: Runtime;
  size: Size;
  tier: Tier;
  depth: ColorDepth;
  /** Depth layer for a named band of this view; 0 when depth is off. */
  layerOf(band: string): number;
  /** Set by the view while drawing: where the terminal cursor should rest. */
  cursor: { x: number; y: number } | null;
  /** On 3dBBS: move a band to an explicit depth (world units) without a repaint. */
  layerDepth(band: string, world: number | null): void;
}

export type SoundSpec = Tone[];
export type AmbientSpec = AmbientKind;
export type IntroSpec = FxKind;

export interface DepthSpec {
  /** Bands near to far. Index 0 is the glass and must be the chrome's band. */
  bands: string[];
  /** Depth fraction (0 glass .. 1 deepest) per band. */
  depths: { [band: string]: number };
}

export interface View {
  id: string;
  name: string;
  weight: number;
  tiers: Tier[];
  minSize: Size;
  skin: PanelSkin;
  /** Rows at the bottom the chrome owns; the view draws above them. */
  reset(ctx: ViewContext): void;
  draw(g: Grid, t: number, ctx: ViewContext): void;
  onEvent(e: CoreEvent, ctx: ViewContext): void;
  /** Returns true when the transition has finished. */
  transitionIn?(g: Grid, t: number, ctx: ViewContext): boolean;
  transitionOut?(g: Grid, t: number, ctx: ViewContext): boolean;
  /** Synth tones per core event; events not listed use the default table. */
  sounds?: { [e: string]: SoundSpec };
  /** The startup effect: sounds/<id>/intro.* when present, else this synthesized sketch. */
  intro?: IntroSpec;
  /** The bed looped under the view: sounds/<id>/loop.* when present, else this synthesized one. */
  ambient?: AmbientSpec;
  depth?: DepthSpec;
}

export const CHROME_ROWS = 2;
