/**
 * The session: logon art, probes, view selection, the run loop, the handoff.
 * Runs on any Runtime, so the tests and the smoke runner drive it with the fake.
 */
import { Runtime, Tier, ColorDepth } from './runtime/types';
import { AppConfig } from './config';
import { Grid } from './render/grid';
import { Writer } from './render/writer';
import { parseArt, Art } from './render/art';
import { probeSize } from './probe/size';
import { probeColorDepth, ProbeResult } from './probe/termprobe';
import { LoginCore, Handoff, CoreEvent } from './core/login';
import { View, ViewContext, Size, CHROME_ROWS } from './views/view';
import { drawChrome, Hotspot, ChromeState } from './chrome/chrome';
import { selectView } from './select/selector';

export interface SessionResult {
  handoff: Handoff;
  core: LoginCore;
  view: View;
  size: Size;
  tier: Tier;
  depth: ColorDepth;
}

export interface SessionHooks {
  /** Called once the terminal is reset, before the handoff happens. */
  beforeHandoff?(res: SessionResult): void;
}

const MELT_SECONDS = 1.1;

/** A letter typed at the art carries into the name field; anything else just dismisses it. */
function carried(k: string): string {
  return k.length === 1 && k > ' ' ? k : '';
}

function frameIntervalMs(tier: Tier): number {
  return tier === 'full' ? 50 : tier === 'lite' ? 250 : 0;
}

function budgetFor(tier: Tier): number {
  return tier === 'full' ? 0 : tier === 'lite' ? 1200 : 0;
}

export class Session {
  writer: Writer;
  size: Size;
  tier: Tier;
  depth: ColorDepth;
  core: LoginCore;
  view: View;
  grid: Grid;
  ctx: ViewContext;
  private start: number;
  private lastHotSig = '';
  private lastSizeProbe = 0;
  private lastFrame = 0;
  private artGrid: Grid | null = null;
  private meltDelay: number[] = [];
  private meltAt = 0;
  private melting = false;
  layersEnabled = false;
  layerTable: { [band: string]: number } = {};
  probe: ProbeResult | null = null;
  // link re-probe state (same shape as the previous module's)
  private lastLinkProbe = 0;
  private goodStreak = 0;
  private ceiling: Tier = 'full';
  private ceilingUntil = 0;
  private linkTimeouts = 0;
  private linkDisabled = false;
  private probeTurn = 0;

  constructor(public rt: Runtime, public cfg: AppConfig, public views: View[]) {
    const term = rt.term;
    this.writer = new Writer(term);
    this.start = rt.clock.now();
    this.size = { cols: term.cols() || 80, rows: term.rows() || 24 };
    this.tier = cfg.tier || rt.link.tier();
    this.depth = cfg.color || '16';
    this.writer.depth = this.depth;
    this.core = new LoginCore(rt, cfg.core);
    this.view = views[0] as View;
    this.grid = new Grid(this.size.cols, this.size.rows);
    this.ctx = this.makeCtx();
  }

  private makeCtx(): ViewContext {
    const self = this;
    return {
      core: this.core, rt: this.rt, size: this.size, tier: this.tier, depth: this.depth, cursor: null,
      layerOf: function (band: string): number { return self.layersEnabled ? (self.layerTable[band] || 0) : 0; },
    };
  }

  now(): number { return (this.rt.clock.now() - this.start) / 1000; }

  // ---- the logon art -------------------------------------------------------------
  private pickArt(): Art | null {
    const files = this.rt.art.list();
    if (!files.length) return null;
    const path = files[Math.floor(this.rt.rng.next() * files.length)] as string;
    const data = this.rt.art.read(path);
    if (!data || !data.length) return null;
    const dot = path.lastIndexOf('.');
    const ext = dot >= 0 ? path.substr(dot) : '';
    try { return parseArt(data, ext, path, this.size.rows); } catch (e) { this.rt.log.warn('art parse failed ' + path + ': ' + e); return null; }
  }

  /** Draw the art, hold for a key. Returns the printable key typed, if any. */
  artStage(): string {
    const term = this.rt.term;
    const art = this.pickArt();
    if (!art) return '';
    const screen = new Grid(this.size.cols, this.size.rows);
    const g = art.grid;
    const ox = Math.max(0, Math.floor((this.size.cols - g.cols) / 2));
    const visibleRows = Math.min(g.rows, this.size.rows);
    screen.blit(g, ox, 0);
    this.artGrid = screen;
    // reveal top to bottom at a rate the tier can carry; static tier cuts straight in
    const rowsPerStep = this.tier === 'full' ? 3 : 1;
    const stepMs = this.tier === 'full' ? 50 : 120;
    const partial = new Grid(this.size.cols, this.size.rows);
    this.writer.reset();
    if (this.tier === 'static') { this.writer.flush(screen, null); }
    else {
      for (let shown = 0; shown < visibleRows; shown += rowsPerStep) {
        for (let y = shown; y < Math.min(visibleRows, shown + rowsPerStep); y++) for (let x = 0; x < this.size.cols; x++) {
          const c = screen.cell(x, y); partial.put(x, y, c.ch, c.fg, c.bg);
        }
        this.writer.flush(partial, null);
        const k = term.readKey(stepMs);
        if (k) { this.writer.flush(screen, null); return carried(k); }
        if (!term.online()) return '';
      }
    }
    const deadline = this.cfg.artTimeoutS > 0 ? this.rt.clock.now() + this.cfg.artTimeoutS * 1000 : 0;
    for (;;) {
      const k = term.readKey(100);
      if (k) return carried(k);
      if (!term.online()) return '';
      if (deadline && this.rt.clock.now() >= deadline) return '';
    }
  }

  // ---- selection ---------------------------------------------------------------------
  select(): void {
    const ipState = this.rt.store.ip(this.rt.client.ip);
    this.view = selectView({
      views: this.views, tier: this.tier, size: this.size, lastView: ipState.lastView || null,
      forced: this.cfg.view, weights: this.cfg.weights, rng: this.rt.rng,
    });
    ipState.lastView = this.view.id;
    this.rt.store.setIp(this.rt.client.ip, ipState);
    this.ctx = this.makeCtx();
    this.view.reset(this.ctx);
    const self = this;
    this.core.on(function (e: CoreEvent) { self.view.onEvent(e, self.ctx); });
  }

  /** Switch views live (sysop test key); the core carries on. */
  switchView(dir: number): void {
    const list = this.views;
    let i = list.indexOf(this.view);
    i = (i + dir + list.length) % list.length;
    this.view = list[i] as View;
    this.ctx = this.makeCtx();
    this.view.reset(this.ctx);
    this.writer.invalidate();
    this.core.dirty = true;
  }

  setTier(t: Tier): void {
    if (t === this.tier) return;
    this.tier = t;
    this.writer.budget = budgetFor(t);
    this.ctx = this.makeCtx();
    this.view.reset(this.ctx);
    this.core.dirty = true;
    this.rt.log.info('future-login tier -> ' + t);
  }

  setDepth(d: ColorDepth): void {
    this.depth = d; this.writer.depth = d; this.ctx = this.makeCtx(); this.writer.invalidate(); this.core.dirty = true;
  }

  /** Color depth and sixel from the terminal's own answers; config can pin it. */
  probeColor(): void {
    if (this.cfg.color) return;
    try {
      const r = probeColorDepth(this.rt.term, 400);
      this.probe = r;
      this.rt.log.info('color ' + r.depth + ' (' + r.reason + ')' + (r.sixel ? ', sixel' : '') + (r.terminal ? ', ' + r.terminal : ''));
      this.setDepth(r.depth);
    } catch (e) { this.rt.log.warn('color probe failed: ' + e); }
  }

  private static RANK: { [t: string]: number } = { full: 0, lite: 1, static: 2 };
  private static LAG_LITE_MS = 250;
  private static LAG_SLOW_MS = 800;

  /**
   * While idle, time a cursor round trip. The reply only comes back once the
   * terminal has drawn everything queued ahead of it, so the lag is what the
   * caller sees. Lag drops the tier at once; two good readings raise it one
   * step, never above a ceiling held for two minutes after a drop.
   */
  probeLink(): void {
    if (this.cfg.tier || this.linkDisabled) return;
    const now = this.rt.clock.now();
    this.lastLinkProbe = now;
    const lag = this.rt.link.roundTrip();
    const rank = Session.RANK;
    if (lag === null) {
      this.linkTimeouts++; this.goodStreak = 0;
      this.setTier('static');
      if (this.linkTimeouts >= 2) this.linkDisabled = true;
      return;
    }
    if (lag >= Session.LAG_LITE_MS) {
      let target: Tier = lag >= Session.LAG_SLOW_MS ? 'static' : 'lite';
      if ((rank[target] as number) <= (rank[this.tier] as number)) target = this.tier === 'full' ? 'lite' : 'static';
      this.ceiling = target; this.ceilingUntil = now + 120000; this.goodStreak = 0;
      this.setTier(target);
      return;
    }
    this.goodStreak++;
    if (now > this.ceilingUntil) this.ceiling = 'full';
    if (this.goodStreak >= 2 && this.tier !== 'full') {
      const up: Tier = this.tier === 'static' ? 'lite' : 'full';
      if ((rank[up] as number) >= (rank[this.ceiling] as number)) { this.setTier(up); this.goodStreak = 0; }
    }
  }

  resize(size: Size): void {
    if (size.cols === this.size.cols && size.rows === this.size.rows) return;
    this.size = size;
    this.grid = new Grid(size.cols, size.rows);
    this.ctx = this.makeCtx();
    this.view.reset(this.ctx);
    this.writer.reset();
    this.core.dirty = true;
  }

  private startMelt(): void {
    if (!this.artGrid || this.tier === 'static') { this.artGrid = null; return; }
    this.meltDelay = [];
    for (let x = 0; x < this.size.cols; x++) this.meltDelay.push(this.rt.rng.next() * 0.35);
    this.meltAt = this.now();
    this.melting = true;
  }

  private drawMelt(g: Grid): void {
    const art = this.artGrid as Grid, age = this.now() - this.meltAt;
    if (age > MELT_SECONDS) { this.melting = false; this.artGrid = null; return; }
    for (let x = 0; x < this.size.cols; x++) {
      const a = Math.max(0, age - (this.meltDelay[x] as number)), off = Math.floor(a * a * 70);
      for (let y = this.size.rows - 1; y >= 0; y--) {
        const sy = y - off;
        if (sy < 0) break;
        const c = art.cell(x, sy);
        if (c.ch === ' ' && c.bg === 0) continue;
        g.put(x, y, c.ch, c.fg, c.bg);
      }
    }
  }

  // ---- hotspots --------------------------------------------------------------------------
  private hot: Hotspot[] = [];
  private registerHotspots(hot: Hotspot[]): void {
    let sig = '';
    for (let i = 0; i < hot.length; i++) { const h = hot[i] as Hotspot; sig += h.x0 + ',' + h.x1 + ',' + h.y + ';'; }
    this.hot = hot;
    if (sig === this.lastHotSig) return;
    this.lastHotSig = sig;
    const term = this.rt.term;
    term.clearHotspots();
    for (let i = 0; i < hot.length; i++) { const h = hot[i] as Hotspot; term.addHotspot('|m' + i + '|', h.x0, h.x1 - 1, h.y); }
  }

  private clickToken(tok: string): void {
    const m = /^\|m(\d+)\|$/.exec(tok);
    if (!m) return;
    const h = this.hot[parseInt(m[1] as string, 10)];
    if (!h) return;
    if (h.panelRow !== undefined) this.core.clickPanel(h.panelRow);
    else if (h.bar !== undefined) this.core.clickBar(h.bar);
  }

  private sysopKey(k: string): boolean {
    if (!this.core.sysopMode) return false;
    if (k === ']') { this.switchView(1); return true; }
    if (k === '[') { this.switchView(-1); return true; }
    if (k === '}') { this.setTier(this.tier === 'full' ? 'lite' : this.tier === 'lite' ? 'static' : 'full'); return true; }
    if (k === '{') { this.setTier(this.tier === 'full' ? 'static' : this.tier === 'static' ? 'lite' : 'full'); return true; }
    if (k === '\\') { this.setDepth(this.depth === '16' ? '256' : this.depth === '256' ? 'true' : '16'); return true; }
    if (k === '=') {
      const r = this.rt.link.reading(), p = this.probe;
      this.core.say('view ' + this.view.id + ' tier ' + this.tier + ' color ' + this.depth + (p ? ' (' + p.reason + ')' : '') + ' size ' + this.size.cols + 'x' + this.size.rows + (r ? ' link ' + r.kbps.toFixed(1) + ' KB/s' : '') + (p && p.sixel ? ' sixel' : ''), 'info');
      return true;
    }
    return false;
  }

  // ---- the loop ----------------------------------------------------------------------------
  draw(): void {
    const t = this.now(), g = this.grid;
    this.ctx.cursor = null;
    this.view.draw(g, t, this.ctx);
    const st: ChromeState = { tier: this.tier, t: t, blink: Math.floor(t * 2) % 2 === 0, rng: () => this.rt.rng.next(), cursor: null };
    const hot = drawChrome(g, this.core, this.view.skin, st);
    if (this.core.panel) this.ctx.cursor = st.cursor;
    if (this.melting) this.drawMelt(g);
    this.registerHotspots(hot);
    this.writer.flush(g, this.core.mode === 'success' || this.core.mode === 'handoff' ? null : this.ctx.cursor);
    this.core.dirty = false;
    this.lastFrame = t;
  }

  run(initialKey: string): Handoff {
    const term = this.rt.term, core = this.core, cfg = this.cfg;
    this.writer.budget = budgetFor(this.tier);
    term.mouseOn();
    if (initialKey) core.input(initialKey);
    this.startMelt();
    this.writer.reset();
    this.draw();
    const interval = frameIntervalMs(this.tier);
    while (core.mode !== 'handoff') {
      if (!term.online()) { core.handoff = 'hangup'; break; }
      const k = term.readKey(cfg.inputPollMs);
      if (k) {
        if (k.charAt(0) === '|' && k.length > 2) this.clickToken(k);
        else if (!this.sysopKey(k)) core.input(k);
      } else if (!core.panel && core.idleSeconds() > 2) {
        // idle: alternate the two probes that need the input channel
        const now = this.rt.clock.now();
        if (now - this.lastLinkProbe > cfg.linkProbeIntervalS * 1000 && this.probeTurn++ % 2 === 0) this.probeLink();
        else if (core.mode === 'name' && now - this.lastSizeProbe > 1500) {
          this.lastSizeProbe = now;
          const s = probeSize(term, 400);
          if (s) this.resize(s);
        }
      }
      core.tick();
      if (core.mode === 'success' && core.modeAge() * 1000 >= cfg.successHoldMs) core.finish(core.handoff || 'logon');
      const t = this.now();
      const due = interval ? (t - this.lastFrame) * 1000 >= interval : false;
      if (core.dirty || due || this.melting) this.draw();
    }
    // leave the terminal the way we found it
    term.clearHotspots();
    term.mouseOff();
    this.writer.reset();
    return core.handoff || 'hangup';
  }
}

export function runSession(rt: Runtime, cfg: AppConfig, views: View[], hooks?: SessionHooks): SessionResult {
  const s = new Session(rt, cfg, views);
  const probed = probeSize(rt.term, 1500);
  if (probed) s.resize(probed);
  const key = s.artStage();
  s.probeColor();
  s.select();
  const handoff = s.run(key);
  const res: SessionResult = { handoff: handoff, core: s.core, view: s.view, size: s.size, tier: s.tier, depth: s.depth };
  if (hooks && hooks.beforeHandoff) hooks.beforeHandoff(res);
  return res;
}
