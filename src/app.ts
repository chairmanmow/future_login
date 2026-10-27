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
import { probeColorDepth, ProbeResult, CONCEAL } from './probe/termprobe';
import { probe3d, may3dbbs, supportsTextLayers, depthTableWire, defineTextLayerSeq, selectTextLayerSeq, Version3d } from './probe/depth3d';
import { Player, detectSink, readCacheList, filesFor, FILE_CAP } from './audio/player';
import { DEFAULT_SOUNDS } from './audio/apc';
import { LoginCore, Handoff, CoreEvent } from './core/login';
import { View, ViewContext, Size, CHROME_ROWS } from './views/view';
import { drawChrome, Hotspot, ChromeState } from './chrome/chrome';
import { selectView, eligible } from './select/selector';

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
  clockNow = (): number => this.rt.clock.now();
  player: Player | null = null;
  version3d: Version3d | null = null;
  private depthOverride: { [band: string]: number } = {};
  private static ART_LAYER = 15;
  // link re-probe state
  private nextLinkProbe = 0;
  private goodStreak = 0;
  private ceiling: Tier = 'full';
  private ceilingUntil = 0;
  private linkTimeouts = 0;
  private linkDisabled = false;
  private probeTurn = 0;
  /** A bad reading waiting for a second one before the tier drops. */
  private suspect = false;
  private static CONFIRM_MS = 2000;
  private static CEILING_MS = 60000;
  /**
   * What we have sent that an acceptable link may still be drawing: a leaky
   * bucket drained at DRAIN_BPMS. A round trip timed behind a big frame or a
   * clip upload would measure that backlog, not the link, so the probe waits
   * until the bucket is nearly empty. A link slower than the drain rate is
   * lagging for real and deserves the reading it gets.
   */
  private backlog = 0;
  private backlogAt = 0;
  private static DRAIN_BPMS = 30;
  private static QUIET_BYTES = 2000;
  /** When the idle rotation last switched views, and what it has shown so far this call. */
  private lastRotate = 0;
  private shown: string[] = [];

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
      layerDepth: function (band: string, world: number | null): void {
        if (!self.layersEnabled) return;
        if (world === null) delete self.depthOverride[band]; else self.depthOverride[band] = world;
        self.writeDepthTable();
      },
    };
  }

  /** Push the view's band table to the client; cheap enough to resend on any change. */
  private writeDepthTable(): void {
    if (!this.layersEnabled) return;
    const d = this.view.depth || { bands: ['scene'], depths: { scene: 0.08 } };
    const bands = d.bands.slice();
    this.layerTable = {};
    for (let i = 0; i < bands.length && i < 14; i++) this.layerTable[bands[i] as string] = i + 1;
    this.rt.term.write(depthTableWire(bands, d.depths, this.cfg.depthSpread, this.depthOverride));
  }

  // ---- sound and depth probes --------------------------------------------------------
  probeAudio(): void {
    if (!this.cfg.sound || this.tier === 'static') return;
    try {
      const kind = detectSink(this.rt.term, this.clockNow);
      const st = this.rt.store.ip(this.rt.client.ip);
      this.player = new Player(this.rt.term, kind, !!st.muted, () => this.rt.rng.next(), this.clockNow);
      this.rt.log.info('audio ' + kind);
      if (kind === 'none') return;
      // what the terminal still holds from an earlier call; files it has are not sent again
      this.player.setCache(readCacheList(this.rt.term, this.clockNow));
      const self = this;
      this.core.audio = {
        supported: function (): boolean { return !!self.player && self.player.supported(); },
        muted: function (): boolean { return !!self.player && self.player.muted(); },
        toggle: function (): void {
          if (!self.player) return;
          self.player.setMuted(!self.player.muted());
          const s = self.rt.store.ip(self.rt.client.ip); s.muted = self.player.muted(); self.rt.store.setIp(self.rt.client.ip, s);
        },
      };
    } catch (e) { this.rt.log.warn('audio probe failed: ' + e); }
  }

  probeDepth(): void {
    if (!this.cfg.depth3d) return;
    const term = this.rt.term;
    if (!may3dbbs(term.ctermVersion(), this.probe ? this.probe.ctermMinor : 0)) return;
    try {
      const v = probe3d(term, 500, this.clockNow);
      this.version3d = v;
      if (!supportsTextLayers(v)) return;
      this.layersEnabled = true;
      this.writer.layersEnabled = true;
      this.rt.log.info('3dBBS ' + (v as Version3d).major + '.' + (v as Version3d).minor + ': text depth on, spread ' + this.cfg.depthSpread);
    } catch (e) { this.rt.log.warn('3dBBS probe failed: ' + e); }
  }

  private playFor(e: string): void {
    if (!this.player) return;
    const own = this.view.sounds ? this.view.sounds[e] : undefined;
    this.player.play(e, own || DEFAULT_SOUNDS[e]);
  }

  /** Stage the view's sound files (intro now, the rest dripped) and start its bed. */
  private soundsFor(): void {
    if (!this.player || !this.player.supported()) return;
    const cap = FILE_CAP[this.tier] || 0;
    const files = cap > 0 ? filesFor(this.rt.sounds, this.view.id, (s) => this.rt.hasher.hash(s), cap) : [];
    this.sent(this.player.prepare(files, this.tier));
    this.ambientFor();
  }

  /** Account for bytes written to the terminal; see `backlog`. */
  private sent(bytes: number): void {
    this.drainBacklog();
    this.backlog += bytes;
  }

  private drainBacklog(): void {
    const now = this.rt.clock.now();
    this.backlog = Math.max(0, this.backlog - (now - this.backlogAt) * Session.DRAIN_BPMS);
    this.backlogAt = now;
  }

  /** True once an acceptable link would have drawn everything sent so far. */
  private linkQuiet(): boolean {
    this.drainBacklog();
    return this.backlog < Session.QUIET_BYTES;
  }

  private ambientFor(): void {
    if (!this.player) return;
    this.sent(this.player.ambient(this.tier !== 'static' && this.view.ambient ? this.view.ambient : 'none'));
  }

  /** The view is on screen: its startup effect. */
  private introFor(): void {
    if (!this.player || this.tier === 'static') return;
    this.sent(this.player.intro(this.view.intro));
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
    // on 3dBBS, the views with the most depth are the better pick
    const bonus: { [id: string]: number } = {};
    if (this.layersEnabled) for (let i = 0; i < this.views.length; i++) { const v = this.views[i] as View; if (v.depth && v.depth.bands.length >= 4) bonus[v.id] = 1.5; }
    this.view = selectView({
      views: this.views, tier: this.tier, size: this.size, lastView: ipState.lastView || null,
      forced: this.cfg.view, weights: this.cfg.weights, rng: this.rt.rng, bonus: bonus,
    });
    ipState.lastView = this.view.id;
    this.rt.store.setIp(this.rt.client.ip, ipState);
    this.depthOverride = {};
    this.writeDepthTable();
    this.ctx = this.makeCtx();
    this.view.reset(this.ctx);
    const self = this;
    this.core.on(function (e: CoreEvent) { self.view.onEvent(e, self.ctx); self.playFor(e); });
    this.soundsFor();
  }

  /** Put another view on screen with its startup effect and bed; the core, and so the form, carries on. */
  private useView(v: View): void {
    this.view = v;
    this.depthOverride = {};
    this.writeDepthTable();
    this.ctx = this.makeCtx();
    this.view.reset(this.ctx);
    this.writer.invalidate();
    this.soundsFor();
    this.introFor();
    this.core.dirty = true;
  }

  /** Switch views live (sysop test key). */
  switchView(dir: number): void {
    const list = this.views;
    let i = list.indexOf(this.view);
    i = (i + dir + list.length) % list.length;
    this.useView(list[i] as View);
  }

  /**
   * A caller idle for rotateSeconds gets another view, chosen the way the
   * first one was, with whatever they had typed left in place. It repeats
   * for as long as they stay idle, each eligible view once before any comes
   * back. A pinned view never rotates.
   */
  private rotateIfIdle(): void {
    const secs = this.cfg.rotateSeconds;
    if (secs <= 0 || this.cfg.view || this.melting) return;
    const core = this.core;
    if (core.mode === 'success' || core.mode === 'handoff') return;
    const now = this.rt.clock.now();
    if (core.idleSeconds() < secs || now - this.lastRotate < secs * 1000) return;
    this.lastRotate = now;
    const ipState = this.rt.store.ip(this.rt.client.ip);
    if (this.shown.indexOf(this.view.id) < 0) this.shown.push(this.view.id);
    const pool = eligible(this.views, this.tier, this.size);
    let left = 0;
    for (let i = 0; i < pool.length; i++) if (this.shown.indexOf((pool[i] as View).id) < 0) left++;
    if (!left) this.shown = [this.view.id]; // every view has had a turn: start over
    const next = selectView({
      views: this.views, tier: this.tier, size: this.size, lastView: this.view.id, seen: this.shown,
      forced: null, weights: this.cfg.weights, rng: this.rt.rng,
    });
    if (next === this.view) return;
    this.shown.push(next.id);
    ipState.lastView = next.id;
    this.rt.store.setIp(this.rt.client.ip, ipState);
    this.rt.log.info('future-login idle: view ' + this.view.id + ' -> ' + next.id);
    this.useView(next);
  }

  setTier(t: Tier, why?: string): void {
    if (t === this.tier) return;
    this.tier = t;
    this.writer.budget = budgetFor(t);
    this.ctx = this.makeCtx();
    this.view.reset(this.ctx);
    this.ambientFor();
    this.core.dirty = true;
    this.rt.log.info('future-login tier -> ' + t + (why ? ' (' + why + ')' : ''));
  }

  setDepth(d: ColorDepth): void {
    this.depth = d; this.writer.depth = d; this.ctx = this.makeCtx(); this.writer.invalidate(); this.core.dirty = true;
  }

  /** Color depth and sixel from the terminal's own answers; config can pin it. */
  probeColor(): void {
    if (this.cfg.color) return;
    try {
      const r = probeColorDepth(this.rt.term, 400, this.clockNow);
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
   * caller sees. A bad reading is checked again two seconds later and the
   * tier drops only when the second agrees, so one spike never freezes the
   * screen; two good readings raise it one step, never above a ceiling held
   * for a minute after a drop.
   */
  probeLink(): void {
    if (this.cfg.tier || this.linkDisabled) return;
    const now = this.rt.clock.now();
    const lag = this.rt.link.roundTrip();
    const rank = Session.RANK;
    const bad = lag === null || lag >= Session.LAG_LITE_MS;
    if (bad && !this.suspect) {
      this.suspect = true;
      this.nextLinkProbe = now + Session.CONFIRM_MS;
      return;
    }
    this.suspect = false;
    this.nextLinkProbe = now + this.cfg.linkProbeIntervalS * 1000;
    if (lag === null) {
      this.linkTimeouts++; this.goodStreak = 0;
      this.setTier('static', 'no reply twice');
      if (this.linkTimeouts >= 2) this.linkDisabled = true;
      return;
    }
    if (bad) {
      let target: Tier = lag >= Session.LAG_SLOW_MS ? 'static' : 'lite';
      if ((rank[target] as number) <= (rank[this.tier] as number)) target = this.tier === 'full' ? 'lite' : 'static';
      this.ceiling = target; this.ceilingUntil = now + Session.CEILING_MS; this.goodStreak = 0;
      this.setTier(target, 'lag ' + lag + ' ms twice');
      return;
    }
    this.goodStreak++;
    if (now > this.ceilingUntil) this.ceiling = 'full';
    if (this.goodStreak >= 2 && this.tier !== 'full') {
      const up: Tier = this.tier === 'static' ? 'lite' : 'full';
      if ((rank[up] as number) >= (rank[this.ceiling] as number)) { this.setTier(up, 'lag ' + lag + ' ms'); this.goodStreak = 0; }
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

  /** On 3dBBS the art sinks into the distance before it melts. */
  private recedeArt(): void {
    if (!this.layersEnabled || !this.artGrid) return;
    const term = this.rt.term, g = this.artGrid;
    for (let i = 0; i < g.layer.length; i++) g.layer[i] = Session.ART_LAYER;
    this.writer.invalidate();
    this.writer.flush(g, null);
    for (let k = 1; k <= 8; k++) { term.write(defineTextLayerSeq(Session.ART_LAYER, k * 2.25)); this.rt.clock.sleep(70); }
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
    if (age > MELT_SECONDS) { this.melting = false; this.artGrid = null; this.core.wake(); this.introFor(); return; }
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
    this.sent(this.writer.flush(g, this.core.mode === 'success' || this.core.mode === 'handoff' ? null : this.ctx.cursor));
    this.core.dirty = false;
    this.lastFrame = t;
  }

  run(initialKey: string): Handoff {
    const term = this.rt.term, core = this.core, cfg = this.cfg;
    this.writer.budget = budgetFor(this.tier);
    this.nextLinkProbe = this.rt.clock.now() + cfg.linkProbeIntervalS * 1000;
    term.mouseOn();
    if (initialKey) core.input(initialKey);
    this.recedeArt();
    this.startMelt();
    core.wake();
    if (!this.melting) this.introFor();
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
        if (now >= this.nextLinkProbe && this.linkQuiet() && this.probeTurn++ % 2 === 0) this.probeLink();
        else if (core.mode === 'name' && now - this.lastSizeProbe > 1500) {
          this.lastSizeProbe = now;
          const s = probeSize(term, 400, this.clockNow);
          if (s) this.resize(s);
        }
      }
      core.tick();
      this.rotateIfIdle();
      if (this.player) this.sent(this.player.pump(this.rt.clock.now()));
      if (core.mode === 'success' && core.modeAge() * 1000 >= cfg.successHoldMs) core.finish(core.handoff || 'logon');
      const t = this.now();
      const due = interval ? (t - this.lastFrame) * 1000 >= interval : false;
      if (core.dirty || due || this.melting) this.draw();
    }
    // leave the terminal the way we found it
    if (this.player) this.player.stop();
    term.clearHotspots();
    term.mouseOff();
    this.writer.reset();
    if (this.layersEnabled) term.write(selectTextLayerSeq(0) + depthTableWire([], {}, 0));
    return core.handoff || 'hangup';
  }
}

export function runSession(rt: Runtime, cfg: AppConfig, views: View[], hooks?: SessionHooks): SessionResult {
  const s = new Session(rt, cfg, views);
  const probed = probeSize(rt.term, 1500, s.clockNow);
  if (probed) s.resize(probed);
  const key = s.artStage();
  // the probes' own text, on a terminal that prints what it does not know,
  // lands concealed on the bottom row rather than wrapping the art away
  rt.term.write('\x1b[' + s.size.rows + ';1H' + CONCEAL);
  s.probeColor();
  s.probeDepth();
  s.probeAudio();
  s.select();
  const handoff = s.run(key);
  const res: SessionResult = { handoff: handoff, core: s.core, view: s.view, size: s.size, tier: s.tier, depth: s.depth };
  if (hooks && hooks.beforeHandoff) hooks.beforeHandoff(res);
  return res;
}
