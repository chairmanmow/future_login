/**
 * The Synchronet adapter: the only file that touches the BBS object model.
 */
import {
  Runtime, TerminalIo, Accounts, AccountInfo, Mail, Link, Store, IpState, ResetState, Clock, Rng, Logger, Board, ClientInfo,
  Hasher, ArtSource, SoundSource, Tier, LinkReading, TopCaller,
} from './types';
import { parseIni } from '../config';
import { trim } from '../core/std';
import { swallowSequence } from './escape';

declare function time(): number;
declare function mkdir(path: string): boolean;

// sbbsdefs.js / userdefs.js / smbdefs.js values, pinned here so nothing
// depends on which def file happens to be loaded
const U_NETMAIL = 7;
const USER_DELETED = 1 << 0;
const USER_INACTIVE = 1 << 6;
const NET_INTERNET = 5;
const K_NOECHO = 1 << 17;
const K_NOSPIN = 1 << 21;
const USER_ANSI = 1 << 1;
const USER_UTF8 = 1 << 29;
const USER_MOUSE = 1 << 31;
const NODE_INUSE = 3;
const PASSWORD_PROMPT = '\x01n\x01c\x01hPassword: \x01w';

const KEYMAP: { [k: string]: string } = {
  '\r': 'Enter', '\n': 'ArrowDown', '\b': 'Backspace', '\x7f': 'Delete', '\t': 'Tab',
  '\x1e': 'ArrowUp', '\x1d': 'ArrowLeft', '\x06': 'ArrowRight', '\x02': 'Home', '\x05': 'End',
};

class SbbsTerminal implements TerminalIo {
  write(s: string): void { console.write(s); }
  readKey(timeoutMs: number): string {
    let k = console.inkey(K_NOECHO | K_NOSPIN, timeoutMs);
    if (!k) return '';
    if (k === '\x1b') {
      // a bare Esc is the Escape key; anything following it is a terminal reply to drop
      const seq = swallowSequence(() => console.inkey(K_NOECHO | K_NOSPIN, 25));
      if (!seq) return 'Escape';
      try { log(LOG_DEBUG, 'future-login dropped terminal reply ' + JSON.stringify(seq)); } catch (e) { /* nothing */ }
      return '';
    }
    if (k === '|') {
      // a hotspot token |mN| arrives one character at a time
      let tok = '|';
      for (let i = 0; i < 6; i++) {
        const c = console.inkey(K_NOECHO | K_NOSPIN, 20);
        if (!c) break;
        tok += c;
        if (c === '|') break;
      }
      if (/^\|m\d+\|$/.test(tok)) return tok;
      if (tok.length > 1) console.ungetstr(tok.substr(1));
      return '|';
    }
    const m = KEYMAP[k];
    if (m) return m;
    if (k.length === 1 && k.charCodeAt(0) < 32) return '';
    return k;
  }
  readByte(timeoutMs: number): number {
    try { const v = console.getbyte(timeoutMs); return v === null || v === undefined ? -1 : v; } catch (e) { return -1; }
  }
  unget(s: string): void { try { console.ungetstr(s); } catch (e) { /* nothing to do */ } }
  rows(): number { return console.screen_rows; }
  cols(): number { return console.screen_columns; }
  ansi(): boolean { return (console.autoterm & USER_ANSI) !== 0; }
  utf8(): boolean { return (console.autoterm & USER_UTF8) !== 0; }
  ctermVersion(): number { return console.cterm_version || 0; }
  terminalName(): string { return console.terminal || ''; }
  mouseOn(): void { if (this.ansi()) { try { console.autoterm |= USER_MOUSE; } catch (e) { /* read-only on old builds */ } } }
  mouseOff(): void { try { console.clear_hotspots(); } catch (e) { /* nothing */ } try { console.mouse_mode = 0; } catch (e) { /* nothing */ } }
  addHotspot(cmd: string, x0: number, x1: number, y: number): void { try { console.add_hotspot(cmd, false, x0, x1, y); } catch (e) { /* no hotspot support */ } }
  clearHotspots(): void { try { console.clear_hotspots(); } catch (e) { /* nothing */ } }
  online(): boolean { return !!bbs.online; }
}

function info(u: User): AccountInfo {
  return { number: u.number, alias: u.alias, email: u.netmail || '', disabled: (u.settings & (USER_DELETED | USER_INACTIVE)) !== 0, isSysop: u.is_sysop };
}

class SbbsAccounts implements Accounts {
  private policy: any;
  private aliasCache: string[] | null = null;
  constructor() {
    try { this.policy = load({}, '/sbbs/mods/load/user_policy.js'); } catch (e) { this.policy = null; }
  }
  findByAlias(name: string): AccountInfo | null {
    const n = system.matchuser(name);
    if (!n) return null;
    return info(new User(n));
  }
  findByEmail(email: string): AccountInfo | null {
    const n = system.matchuserdata(U_NETMAIL, email, 1);
    if (!n) return null;
    return info(new User(n));
  }
  aliases(): string[] {
    if (this.aliasCache) return this.aliasCache;
    const out: string[] = [];
    const total = system.stats.total_users;
    for (let i = 1; i <= total && i < 20000; i++) {
      try {
        const name = system.username(i);
        if (!name) continue;
        const u = new User(i);
        if (u.settings & (USER_DELETED | USER_INACTIVE)) continue;
        out.push(u.alias);
      } catch (e) { /* skip */ }
    }
    this.aliasCache = out;
    return out;
  }
  checkPassword(acct: AccountInfo, pw: string): boolean {
    const u = new User(acct.number);
    return !!pw && pw.toUpperCase() === u.security.password;
  }
  login(acct: AccountInfo, pw: string): boolean {
    // bbs.login matches aliases only (main.ini login=0): always pass the alias
    return bbs.login(acct.alias, PASSWORD_PROMPT, pw.toUpperCase());
  }
  passwordProblem(acct: AccountInfo, pw: string): string | null {
    const u = new User(acct.number);
    if (this.policy && typeof this.policy.passwordProblem === 'function') {
      try { return this.policy.passwordProblem(pw.toUpperCase(), { alias: u.alias, name: u.name, handle: u.handle }); } catch (e) { /* fall through */ }
    }
    return pw.length < 4 ? 'Use at least 4 characters.' : null;
  }
  setPassword(acct: AccountInfo, pw: string): boolean {
    try {
      const u = new User(acct.number);
      u.security.password = pw.toUpperCase();
      u.security.password_date = time();
      return true;
    } catch (e) { return false; }
  }
  guestExists(): boolean { return !!system.matchuser('guest'); }
  loginGuest(): boolean { try { return bbs.login('guest', PASSWORD_PROMPT); } catch (e) { return false; } }
}

class SbbsMail implements Mail {
  constructor(private client: ClientInfo) { }
  private send(hdr: any, body: string): boolean {
    const mb = new MsgBase('mail');
    if (!mb.open()) return false;
    const ok = mb.save_msg(hdr, body);
    if (!ok) log(LOG_WARNING, 'future-login mail failed: ' + mb.error);
    mb.close();
    return ok;
  }
  sendResetCode(acct: AccountInfo, code: string, minutes: number): boolean {
    const body = 'Your ' + system.name + ' password reset code is:\r\n\r\n    ' + code + '\r\n\r\n'
      + 'It works for ' + minutes + ' minutes. Type it at the login screen, then choose a new password.\r\n\r\n'
      + 'If you did not ask for this, ignore this message; your password has not changed.\r\n'
      + 'Requested from ' + this.client.ip + ' via ' + this.client.protocol + ' on ' + system.timestr() + '\r\n';
    return this.send({ to: acct.alias, to_net_addr: acct.email, to_net_type: NET_INTERNET, from: system.operator, from_ext: '1', subject: system.name + ' password reset code' }, body);
  }
  sendAliasReminder(email: string): boolean {
    const n = system.matchuserdata(U_NETMAIL, email, 1);
    if (!n) return true; // never reveal whether an email is on file
    const u = new User(n);
    if (u.settings & (USER_DELETED | USER_INACTIVE)) return true;
    const body = 'The ' + system.name + ' account with this email is:\r\n\r\n    ' + u.alias + '\r\n\r\nSign in with that name. Forgot the password too? Pick "Can\'t get in" at the login screen.\r\n';
    return this.send({ to: u.alias, to_net_addr: email, to_net_type: NET_INTERNET, from: system.operator, from_ext: '1', subject: system.name + ' account name' }, body);
  }
  sendSysopMessage(name: string, replyTo: string, text: string): boolean {
    const body = text + '\r\n\r\n--\r\nSent from the login screen by ' + (name || 'a caller') + (replyTo ? ' <' + replyTo + '>' : ' (no email given)')
      + '\r\nFrom ' + this.client.host + ' [' + this.client.ip + '] via ' + this.client.protocol + ' on ' + system.timestr() + '\r\n';
    const hdr: any = { to: system.operator, to_ext: '1', from: name || 'caller', subject: 'Login screen message from ' + (name || 'a caller') };
    if (replyTo && replyTo.indexOf('@') > 0) { hdr.replyto = name || replyTo; hdr.replyto_net_addr = replyTo; hdr.replyto_net_type = NET_INTERNET; }
    return this.send(hdr, body);
  }
}

class SbbsLink implements Link {
  private lib: any = null;
  constructor() { try { this.lib = load({}, '/sbbs/mods/load/linkspeed.js'); } catch (e) { log(LOG_WARNING, 'future-login linkspeed unavailable: ' + e); } }
  tier(): Tier { try { const t = this.lib ? this.lib.tier() : 'full'; return t === 'lite' || t === 'static' ? t : 'full'; } catch (e) { return 'full'; } }
  reading(): LinkReading | null { try { return this.lib ? this.lib.reading() : null; } catch (e) { return null; } }
  roundTrip(): number | null { try { return this.lib ? this.lib.roundTrip() : null; } catch (e) { return null; } }
}

const STORE_DAYS = 7;

class SbbsStore implements Store {
  private path: string;
  private data: { ips: { [ip: string]: IpState }; resets: { [alias: string]: ResetState } } = { ips: {}, resets: {} };
  constructor() {
    const dir = system.data_dir + 'future-login/';
    try { if (!file_exists(dir)) mkdir(dir); } catch (e) { /* nothing */ }
    this.path = dir + 'state.json';
    try {
      const f = new File(this.path);
      if (f.open('r')) { const raw = f.read(f.length); f.close(); const parsed = JSON.parse(raw); if (parsed && parsed.ips) this.data = parsed; }
    } catch (e) { this.data = { ips: {}, resets: {} }; }
    this.prune();
  }
  private prune(): void {
    const cutoff = Date.now() - STORE_DAYS * 86400000;
    for (const ip in this.data.ips) if (Object.prototype.hasOwnProperty.call(this.data.ips, ip)) { const st = this.data.ips[ip] as IpState; if ((st.updated || 0) < cutoff) delete this.data.ips[ip]; }
    for (const a in this.data.resets) if (Object.prototype.hasOwnProperty.call(this.data.resets, a)) { const r = this.data.resets[a] as ResetState; if (r.expires < Date.now()) delete this.data.resets[a]; }
  }
  private save(): void {
    try { const f = new File(this.path); if (f.open('w')) { f.write(JSON.stringify(this.data)); f.close(); } } catch (e) { log(LOG_WARNING, 'future-login store save failed: ' + e); }
  }
  ip(ip: string): IpState { return { ...(this.data.ips[ip] || {}) }; }
  setIp(ip: string, st: IpState): void { st.updated = Date.now(); this.data.ips[ip] = st; this.save(); }
  reset(alias: string): ResetState | null { const r = this.data.resets[alias.toLowerCase()]; return r ? { ...r } : null; }
  setReset(alias: string, st: ResetState | null): void { if (st) this.data.resets[alias.toLowerCase()] = st; else delete this.data.resets[alias.toLowerCase()]; this.save(); }
}

class SbbsClock implements Clock {
  now(): number { return Date.now(); }
  sleep(ms: number): void { mswait(ms); }
}

class SbbsRng implements Rng { next(): number { return Math.random(); } }

class SbbsLogger implements Logger {
  constructor(private verbose: boolean) { }
  debug(m: string): void { if (this.verbose) log(LOG_DEBUG, 'future-login ' + m); }
  info(m: string): void { log(LOG_INFO, 'future-login ' + m); }
  warn(m: string): void { log(LOG_WARNING, 'future-login ' + m); }
  error(m: string): void { log(LOG_ERR, 'future-login ' + m); }
}

function readPorts(): { ssh: number; telnet: number } {
  const out = { ssh: 22, telnet: 23 };
  try {
    const f = new File(system.ctrl_dir + 'sbbs.ini');
    if (f.open('r')) {
      const ini = parseIni(f.read(f.length)); f.close();
      const bbsSec = ini['BBS'] || {};
      const ssh = parseInt(bbsSec['SSHPort'] || '', 10), telnet = parseInt(bbsSec['TelnetPort'] || '', 10);
      if (!isNaN(ssh)) out.ssh = ssh;
      if (!isNaN(telnet)) out.telnet = telnet;
    }
  } catch (e) { /* defaults */ }
  return out;
}

class SbbsBoard implements Board {
  name: string; sysopName: string; host: string; sshPort: number; telnetPort: number; webUrl: string; nodeNum: number; nodeCount: number;
  constructor(host: string, webUrl: string) {
    const ports = readPorts();
    this.name = system.name; this.sysopName = system.operator;
    this.host = host || system.inetaddr || 'localhost';
    this.sshPort = ports.ssh; this.telnetPort = ports.telnet;
    this.webUrl = webUrl || 'https://' + this.host;
    this.nodeNum = bbs.node_num; this.nodeCount = system.node_list.length;
  }
  onlineNames(): string[] {
    const out: string[] = [];
    try {
      const list = system.node_list;
      for (let i = 0; i < list.length; i++) { const n = list[i] as { status: number; useron: number }; if (n.status === NODE_INUSE && n.useron) { const name = system.username(n.useron); if (name) out.push(name); } }
    } catch (e) { /* nothing */ }
    return out;
  }
  newMessageCount(): number { return 0; }
  topCallers(): TopCaller[] {
    // the points ledger the shell keeps; absent on a fresh install
    try {
      const f = new File(system.data_dir + 'points/leaderboard.json');
      if (f.open('r')) { const raw = f.read(f.length); f.close(); const parsed = JSON.parse(raw); if (parsed && parsed.length) return parsed.slice(0, 10); }
    } catch (e) { /* nothing */ }
    return [];
  }
  doorNames(): string[] { return []; }
}

class SbbsHasher implements Hasher { hash(s: string): string { return md5_calc(s, true); } }

class SbbsArt implements ArtSource {
  constructor(private dir: string) { }
  list(): string[] {
    const patterns = ['*.ans', '*.asc', '*.txt', '*.bin'];
    let out: string[] = [];
    for (let i = 0; i < patterns.length; i++) { try { out = out.concat(directory(this.dir + patterns[i])); } catch (e) { /* nothing */ } }
    return out;
  }
  read(path: string): string | null {
    try { const f = new File(path); if (!f.open('rb')) return null; const d = f.read(f.length); f.close(); return d && d.length ? d : null; } catch (e) { return null; }
  }
}

class SbbsSounds implements SoundSource {
  constructor(private dir: string) { }
  list(): string[] {
    const out: string[] = [];
    let subs: string[] = [];
    try { subs = directory(this.dir + '*'); } catch (e) { return out; }
    for (let i = 0; i < subs.length; i++) {
      const sub = (subs[i] as string).replace(/[\\/]+$/, '');
      const base = sub.substr(sub.lastIndexOf('/') + 1);
      let files: string[] = [];
      try { files = directory(sub + '/*.*'); } catch (e) { continue; }
      for (let j = 0; j < files.length; j++) { const f = files[j] as string; out.push(base + '/' + f.substr(f.lastIndexOf('/') + 1)); }
    }
    return out;
  }
  read(rel: string): string | null {
    try { const f = new File(this.dir + rel); if (!f.open('rb')) return null; const d = f.read(f.length); f.close(); return d && d.length ? d : null; } catch (e) { return null; }
  }
}

export function createSbbsRuntime(opts: { host: string; webUrl: string; debug: boolean; artDir?: string; soundDir?: string }): Runtime {
  const clientInfo: ClientInfo = { ip: client.ip_address, host: client.host_name, protocol: client.protocol, port: client.port };
  return {
    term: new SbbsTerminal(),
    accounts: new SbbsAccounts(),
    mail: new SbbsMail(clientInfo),
    link: new SbbsLink(),
    store: new SbbsStore(),
    clock: new SbbsClock(),
    rng: new SbbsRng(),
    log: new SbbsLogger(opts.debug),
    board: new SbbsBoard(trim(opts.host), trim(opts.webUrl)),
    client: clientInfo,
    hasher: new SbbsHasher(),
    art: new SbbsArt(opts.artDir || system.text_dir + 'futureland/'),
    sounds: new SbbsSounds(opts.soundDir || js.exec_dir + 'sounds/'),
  };
}
