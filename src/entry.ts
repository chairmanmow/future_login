/**
 * dist/login.js: what mods/login.js loads. Runs the session on the Synchronet
 * runtime and hands off. Under jsexec (no bbs object) it only proves the
 * bundle parses. Any failure before the caller is signed in falls back to the
 * previous module so a bad build never locks callers out.
 */
import { configFromIni, defaultConfig, AppConfig } from './config';
import { createSbbsRuntime } from './runtime/sbbs';
import { runSession } from './app';
import { VIEWS } from './views/all';

const SS_USERON = 1 << 3;   // sbbsdefs.js
const NODE_LOGON = 1;       // nodedefs.js

const MODULE_DIR = '/sbbs/xtrn/future-login/';
const OLD_MODULE = MODULE_DIR + 'future-login.js';

function loadConfig(): AppConfig {
  try {
    const f = new File(MODULE_DIR + 'future-login.ini');
    if (f.open('r')) { const raw = f.read(f.length); f.close(); return configFromIni(raw); }
  } catch (e) { log(LOG_WARNING, 'future-login config: ' + e); }
  return defaultConfig();
}

function fallback(reason: string): void {
  log(LOG_ERR, 'future-login: ' + reason + '; falling back to the previous module');
  try { console.write('\x1b[0m\x1b[2J\x1b[H'); } catch (e) { /* nothing */ }
  load(OLD_MODULE);
}

function main(): void {
  const cfg = loadConfig();
  const rt = createSbbsRuntime({ host: cfg.host, webUrl: cfg.webUrl, debug: cfg.debug, soundDir: cfg.soundDir ? cfg.soundDir.replace(/([^\/])$/, '$1/') : MODULE_DIR + 'sounds/' });
  // mirrors the stock login module's inactivity handling for non-ANSI callers
  try {
    if (cfg.inactiveHangup && cfg.inactiveHangup < console.max_socket_inactivity && !rt.term.ansi()) console.max_socket_inactivity = cfg.inactiveHangup;
  } catch (e) { /* nothing */ }
  if (bbs.sys_status & SS_USERON) {
    // re-login: drop the current user first, as the previous module did
    bbs.logout();
    try { const n = system.node_list[bbs.node_num - 1]; if (n) n.status = NODE_LOGON; } catch (e) { /* nothing */ }
  }
  const res = runSession(rt, cfg, VIEWS);
  rt.log.info('view ' + res.view.id + ' tier ' + res.tier + ' color ' + res.depth + ' size ' + res.size.cols + 'x' + res.size.rows + ' -> ' + res.handoff);
  switch (res.handoff) {
    case 'logon':
    case 'guest':
      bbs.logon();
      exit();
      return;
    case 'signup':
      load(system.mods_dir + 'future_signup/future_signup.js');
      return;
    default:
      if (bbs.online) bbs.hangup();
      return;
  }
}

(function () {
  if (typeof bbs === 'undefined' || typeof console === 'undefined' || !console.write) return;
  let signedIn = false;
  try {
    main();
    signedIn = true;
  } catch (e) {
    const err = e as { message?: string; fileName?: string; lineNumber?: number };
    const where = err && err.fileName ? ' (' + err.fileName + ':' + (err.lineNumber || '?') + ')' : '';
    if (!signedIn && !(bbs.sys_status & SS_USERON)) fallback('crashed: ' + (err && err.message ? err.message : String(e)) + where);
    else log(LOG_ERR, 'future-login: error after sign-in: ' + String(e) + where);
  }
})();
