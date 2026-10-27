/**
 * future-login.ini, [future_login] section. Every key has a default, so a
 * missing file still runs.
 */
import { CoreOptions, DEFAULT_CORE_OPTIONS } from './core/login';
import { Tier, ColorDepth } from './runtime/types';
import { trim } from './core/std';

export interface AppConfig {
  core: CoreOptions;
  debug: boolean;
  inputPollMs: number;
  /** Seconds the logon art waits for a key; 0 waits until the caller acts. */
  artTimeoutS: number;
  /** Seconds of idleness before the screen switches to another view, keeping the form; 0 never switches. */
  rotateSeconds: number;
  successHoldMs: number;
  view: string | null;
  weights: { [id: string]: number };
  tier: Tier | null;
  color: ColorDepth | null;
  sound: boolean;
  /** Directory of sound files; blank = sounds/ beside the module. */
  soundDir: string;
  depth3d: boolean;
  host: string;
  webUrl: string;
  inactiveHangup: number;
  linkProbeIntervalS: number;
  /** World units from the glass to the deepest band on 3dBBS (0.5..8). */
  depthSpread: number;
}

export function defaultConfig(): AppConfig {
  return {
    core: { ...DEFAULT_CORE_OPTIONS },
    debug: false,
    inputPollMs: 50,
    artTimeoutS: 0,
    rotateSeconds: 60,
    successHoldMs: 2600,
    view: null,
    weights: {},
    tier: null,
    color: null,
    sound: true,
    soundDir: '',
    depth3d: true,
    host: '',
    webUrl: '',
    inactiveHangup: 30,
    linkProbeIntervalS: 10,
    depthSpread: 3,
  };
}

export function parseIni(raw: string): { [section: string]: { [key: string]: string } } {
  const out: { [section: string]: { [key: string]: string } } = {};
  const lines = raw.split(/\r?\n/);
  let current: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    let line = trim(lines[i] as string);
    if (!line || line.charAt(0) === ';' || line.charAt(0) === '#') continue;
    const m = /^\[(.+?)\]$/.exec(line);
    if (m) { current = m[1] as string; if (!out[current]) out[current] = {}; continue; }
    if (!current) continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const k = trim(line.substr(0, eq)), v = trim(line.substr(eq + 1));
    (out[current] as { [key: string]: string })[k] = v;
  }
  return out;
}

function bool(v: string | undefined, d: boolean): boolean {
  if (v === undefined) return d;
  return /^(true|yes|on|1)$/i.test(v);
}
/** auto | on | off: only an explicit off/false/no/0 disables; blank, auto and on all enable. */
function onOff(v: string | undefined, d: boolean): boolean {
  if (v === undefined || v === '') return d;
  return !/^(off|false|no|0)$/i.test(v);
}
function num(v: string | undefined, d: number): number {
  if (v === undefined) return d;
  const n = parseFloat(v);
  return isNaN(n) ? d : n;
}

export function configFromIni(raw: string): AppConfig {
  const cfg = defaultConfig();
  const ini = parseIni(raw);
  const s = ini['future_login'] || {};
  cfg.core.maxTries = num(s['max_attempts'], cfg.core.maxTries);
  cfg.core.allowGuest = bool(s['allow_guest'], cfg.core.allowGuest);
  cfg.core.nudgeSeconds = num(s['nudge_seconds'], cfg.core.nudgeSeconds);
  cfg.core.resetMinutes = num(s['reset_code_minutes'], cfg.core.resetMinutes);
  cfg.core.maxMissesPerIp = num(s['max_misses_per_ip'], cfg.core.maxMissesPerIp);
  cfg.core.sysopMessagesPerHour = num(s['sysop_messages_per_hour'], cfg.core.sysopMessagesPerHour);
  cfg.core.sysopHandle = s['sysop_handle'] || '';
  cfg.core.sysopSecret = s['sysop_secret'] || '';
  cfg.debug = bool(s['debug'], false);
  cfg.inputPollMs = num(s['input_poll_ms'], 50);
  cfg.artTimeoutS = num(s['art_timeout'], 0);
  cfg.rotateSeconds = num(s['rotate_seconds'], cfg.rotateSeconds);
  cfg.successHoldMs = num(s['success_hold_ms'], cfg.successHoldMs);
  const view = s['view'];
  cfg.view = view && view !== 'random' ? view : null;
  for (const k in s) if (Object.prototype.hasOwnProperty.call(s, k) && k.indexOf('weight.') === 0) cfg.weights[k.substr(7)] = num(s[k], 1);
  const tier = s['link_tier'];
  cfg.tier = tier === 'full' || tier === 'lite' || tier === 'static' ? tier : null;
  const color = s['color'];
  cfg.color = color === 'true' || color === '256' || color === '16' ? color : null;
  cfg.sound = onOff(s['sound'], true);
  cfg.soundDir = s['sound_dir'] || '';
  cfg.depth3d = onOff(s['depth3d'], true) && onOff(s['scene3d.text_depth'], true);
  cfg.depthSpread = Math.max(0.5, Math.min(8, num(s['scene3d.text_depth_spread'], 3)));
  cfg.host = s['host'] || '';
  cfg.webUrl = s['web_url'] || '';
  cfg.inactiveHangup = num(s['inactive_hangup'], 30);
  cfg.linkProbeIntervalS = num(s['link_probe_interval'], 10);
  return cfg;
}
