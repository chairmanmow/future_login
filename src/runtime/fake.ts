/**
 * In-memory Runtime for tests and the smoke runner. Input is a script of
 * timed keys; the clock advances as the session waits for them.
 */
import {
  Runtime, TerminalIo, Accounts, AccountInfo, Mail, Link, Store, IpState, ResetState, Clock, Rng, Logger, Board,
  ClientInfo, Hasher, ArtSource, SoundSource, Tier, LinkReading,
} from './types';

export interface ScriptedKey { at: number; key: string }

export class FakeClock implements Clock {
  t = 1000000;
  now(): number { return this.t; }
  sleep(ms: number): void { this.t += ms; }
}

export class SeededRng implements Rng {
  constructor(private seed: number) { }
  next(): number {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return (this.seed >>> 8) / 0x800000;
  }
}

export class FakeTerminal implements TerminalIo {
  out: string[] = [];
  bytes = 0;
  script: ScriptedKey[] = [];
  pending = '';
  hotspots: { cmd: string; x0: number; x1: number; y: number }[] = [];
  clears = 0;
  mouse = false;
  isOnline = true;
  isAnsi = true;
  colsN = 80;
  rowsN = 24;
  /** Bytes the fake terminal answers with on a size probe. */
  cprReply: string | null = null;
  /** What the fake terminal answers to other queries it sees in the output. */
  replies: { query: string; reply: string }[] = [];
  maxReads = 200000;
  reads = 0;
  constructor(public clock: FakeClock) { }
  write(s: string): void {
    this.out.push(s); this.bytes += s.length;
    if (this.cprReply && s.indexOf('\x1b[6n') >= 0) this.pending += this.cprReply;
    for (let i = 0; i < this.replies.length; i++) { const r = this.replies[i] as { query: string; reply: string }; if (s.indexOf(r.query) >= 0) this.pending += r.reply; }
  }
  readKey(timeoutMs: number): string {
    if (++this.reads > this.maxReads) throw new Error('fake terminal: too many reads (session never ended)');
    this.clock.t += timeoutMs;
    const k = this.script[0];
    if (k && k.at <= this.clock.t) { this.script.shift(); return k.key; }
    return '';
  }
  readByte(timeoutMs: number): number {
    if (this.pending.length) { const c = this.pending.charCodeAt(0); this.pending = this.pending.substr(1); return c; }
    this.clock.t += timeoutMs;
    return -1;
  }
  unget(s: string): void { this.pending = s + this.pending; }
  rows(): number { return this.rowsN; }
  cols(): number { return this.colsN; }
  ansi(): boolean { return this.isAnsi; }
  utf8(): boolean { return false; }
  cterm = 0;
  ctermVersion(): number { return this.cterm; }
  name = 'fake';
  terminalName(): string { return this.name; }
  mouseOn(): void { this.mouse = true; }
  mouseOff(): void { this.mouse = false; }
  addHotspot(cmd: string, x0: number, x1: number, y: number): void { this.hotspots.push({ cmd: cmd, x0: x0, x1: x1, y: y }); }
  clearHotspots(): void { this.hotspots = []; this.clears++; }
  online(): boolean { return this.isOnline; }
  /** Everything written so far, joined. */
  text(): string { return this.out.join(''); }
  /** Inject a click on the hotspot covering (x, y), if any. */
  click(x: number, y: number, at: number): boolean {
    for (let i = 0; i < this.hotspots.length; i++) {
      const h = this.hotspots[i] as { cmd: string; x0: number; x1: number; y: number };
      if (h.y === y && x >= h.x0 && x <= h.x1) { this.script.unshift({ at: at, key: h.cmd }); return true; }
    }
    return false;
  }
}

export interface FakeAccount extends AccountInfo { password: string }

export class FakeAccounts implements Accounts {
  users: FakeAccount[] = [];
  loggedIn: string | null = null;
  guest = false;
  loginFails = false;
  constructor() {
    this.users = [
      { number: 2, alias: 'nightowl', email: 'nightowl@example.net', disabled: false, isSysop: false, password: 'DEMO' },
      { number: 3, alias: 'moth', email: '', disabled: false, isSysop: false, password: 'LANTERN' },
      { number: 4, alias: 'ziggy', email: 'z@example.org', disabled: false, isSysop: false, password: 'X1' },
      { number: 5, alias: 'kestrel', email: '', disabled: false, isSysop: false, password: 'X2' },
      { number: 6, alias: 'r4dio', email: 'r@example.org', disabled: false, isSysop: false, password: 'X3' },
      { number: 7, alias: 'ghost', email: 'g@example.org', disabled: true, isSysop: false, password: 'X4' },
    ];
  }
  findByAlias(name: string): AccountInfo | null {
    const n = name.toLowerCase();
    for (let i = 0; i < this.users.length; i++) if ((this.users[i] as FakeAccount).alias.toLowerCase() === n) return this.users[i] as FakeAccount;
    return null;
  }
  findByEmail(email: string): AccountInfo | null {
    const e = email.toLowerCase();
    for (let i = 0; i < this.users.length; i++) { const u = this.users[i] as FakeAccount; if (u.email && u.email.toLowerCase() === e) return u; }
    return null;
  }
  aliases(): string[] { return this.users.filter((u) => !u.disabled).map((u) => u.alias); }
  checkPassword(acct: AccountInfo, pw: string): boolean { return (acct as FakeAccount).password === pw.toUpperCase(); }
  login(acct: AccountInfo, pw: string): boolean { if (this.loginFails || !this.checkPassword(acct, pw)) return false; this.loggedIn = acct.alias; return true; }
  passwordProblem(acct: AccountInfo, pw: string): string | null {
    if (pw.length < 4) return 'Use at least 4 characters.';
    if (pw.toLowerCase() === acct.alias.toLowerCase()) return "That's your name. Pick something else.";
    return null;
  }
  setPassword(acct: AccountInfo, pw: string): boolean { (acct as FakeAccount).password = pw.toUpperCase(); return true; }
  guestExists(): boolean { return this.guest; }
  loginGuest(): boolean { if (!this.guest) return false; this.loggedIn = 'guest'; return true; }
}

export class FakeMail implements Mail {
  sent: { kind: string; to: string; text: string }[] = [];
  fail = false;
  sendResetCode(acct: AccountInfo, code: string, minutes: number): boolean {
    if (this.fail) return false;
    this.sent.push({ kind: 'reset', to: acct.email, text: code + ' ' + minutes });
    return true;
  }
  sendAliasReminder(email: string): boolean { this.sent.push({ kind: 'alias', to: email, text: '' }); return true; }
  sendSysopMessage(name: string, replyTo: string, text: string): boolean {
    if (this.fail) return false;
    this.sent.push({ kind: 'sysop', to: replyTo, text: name + ': ' + text });
    return true;
  }
  lastCode(): string { for (let i = this.sent.length - 1; i >= 0; i--) { const m = this.sent[i] as { kind: string; text: string }; if (m.kind === 'reset') return m.text.split(' ')[0] as string; } return ''; }
}

export class FakeLink implements Link {
  t: Tier = 'full';
  /** What a round trip reports; null = unanswered. */
  lagMs: number | null = 30;
  trips = 0;
  tier(): Tier { return this.t; }
  reading(): LinkReading | null { return { kbps: this.t === 'full' ? 40 : this.t === 'lite' ? 5 : 1.5, source: 'fake' }; }
  roundTrip(): number | null { this.trips++; return this.lagMs; }
}

export class FakeStore implements Store {
  ips: { [ip: string]: IpState } = {};
  resets: { [alias: string]: ResetState } = {};
  ip(ip: string): IpState { return { ...(this.ips[ip] || {}) }; }
  setIp(ip: string, st: IpState): void { this.ips[ip] = st; }
  reset(alias: string): ResetState | null { const r = this.resets[alias.toLowerCase()]; return r ? { ...r } : null; }
  setReset(alias: string, st: ResetState | null): void { if (st) this.resets[alias.toLowerCase()] = st; else delete this.resets[alias.toLowerCase()]; }
}

export class FakeLogger implements Logger {
  lines: string[] = [];
  debug(m: string): void { this.lines.push('D ' + m); }
  info(m: string): void { this.lines.push('I ' + m); }
  warn(m: string): void { this.lines.push('W ' + m); }
  error(m: string): void { this.lines.push('E ' + m); }
}

export class FakeBoard implements Board {
  name = 'FUTURELAND';
  sysopName = 'HM Derdoc';
  host = 'futureland.today';
  sshPort = 4022;
  telnetPort = 23;
  webUrl = 'https://futureland.today';
  nodeNum = 2;
  nodeCount = 9;
  onlineNames(): string[] { return ['ziggy', 'moth', 'kestrel', 'r4dio', 'vex']; }
  newMessageCount(): number { return 12; }
  topCallers() { return [{ name: 'ZIGGY', score: 48210 }, { name: 'KESTREL', score: 41775 }, { name: 'MOTH', score: 39020 }, { name: 'R4DIO', score: 31440 }, { name: 'VEX', score: 27615 }]; }
  doorNames(): string[] { return ['SPECTRE ARENA', 'SIM TOWER', 'LAMEBOY']; }
}

/** A small ANSI file: two colored lines and a SAUCE-free tail. */
export const SAMPLE_ANSI = '\x1b[0;1;35mFUTURELAND\x1b[0m\r\n\x1b[36mest. somewhere after midnight\x1b[0m\r\n\x1b[5;44m \x1b[0m\r\n';

export class FakeArt implements ArtSource {
  files: { [path: string]: string } = { '/art/one.ans': SAMPLE_ANSI };
  list(): string[] { const out: string[] = []; for (const k in this.files) if (Object.prototype.hasOwnProperty.call(this.files, k)) out.push(k); return out; }
  read(path: string): string | null { return this.files[path] !== undefined ? (this.files[path] as string) : null; }
}

export class FakeSounds implements SoundSource {
  files: { [rel: string]: string } = {};
  list(): string[] { const out: string[] = []; for (const k in this.files) if (Object.prototype.hasOwnProperty.call(this.files, k)) out.push(k); return out; }
  read(rel: string): string | null { return this.files[rel] !== undefined ? (this.files[rel] as string) : null; }
}

export class FakeHasher implements Hasher {
  hash(s: string): string {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) & 0x7fffffff;
    return 'h' + h.toString(16);
  }
}

export interface FakeRuntime extends Runtime {
  term: FakeTerminal;
  accounts: FakeAccounts;
  mail: FakeMail;
  link: FakeLink;
  store: FakeStore;
  clock: FakeClock;
  log: FakeLogger;
  board: FakeBoard;
  art: FakeArt;
  sounds: FakeSounds;
}

export function createFakeRuntime(seed?: number): FakeRuntime {
  const clock = new FakeClock();
  const client: ClientInfo = { ip: '203.0.113.7', host: 'caller.example', protocol: 'SSH', port: 4022 };
  return {
    term: new FakeTerminal(clock),
    accounts: new FakeAccounts(),
    mail: new FakeMail(),
    link: new FakeLink(),
    store: new FakeStore(),
    clock: clock,
    rng: new SeededRng(seed || 7),
    log: new FakeLogger(),
    board: new FakeBoard(),
    client: client,
    hasher: new FakeHasher(),
    art: new FakeArt(),
    sounds: new FakeSounds(),
  };
}
