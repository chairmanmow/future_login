/**
 * Everything that touches the BBS goes through these interfaces. One adapter
 * implements them on Synchronet (runtime/sbbs.ts); a fake implements them for
 * tests and the smoke runner (runtime/fake.ts). Core, chrome, views and the
 * selector import only this file.
 */

export type Tier = 'full' | 'lite' | 'static';
export type ColorDepth = 'true' | '256' | '16';

/** A key from the caller. Printable characters arrive as themselves. */
export type Key =
  | 'Enter' | 'Backspace' | 'Escape' | 'Tab' | 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'
  | 'Home' | 'End' | 'Delete'
  | string;

export interface TerminalIo {
  write(s: string): void;
  /** One key, '' when none arrived within timeoutMs. Hotspot clicks arrive as '|mN|' tokens. */
  readKey(timeoutMs: number): Key;
  /** One raw byte, -1 when none arrived within timeoutMs. Used by probes. */
  readByte(timeoutMs: number): number;
  /** Push bytes back to the front of the input queue. */
  unget(s: string): void;
  rows(): number;
  cols(): number;
  ansi(): boolean;
  utf8(): boolean;
  ctermVersion(): number;
  terminalName(): string;
  mouseOn(): void;
  mouseOff(): void;
  /** Zero-based cell range on one row; clicking it injects cmd into input. */
  addHotspot(cmd: string, x0: number, x1: number, y: number): void;
  clearHotspots(): void;
  online(): boolean;
}

export interface AccountInfo {
  number: number;
  alias: string;
  email: string;
  disabled: boolean;
  isSysop: boolean;
}

export interface Accounts {
  findByAlias(name: string): AccountInfo | null;
  findByEmail(email: string): AccountInfo | null;
  /** Active aliases, for typo suggestions. */
  aliases(): string[];
  checkPassword(acct: AccountInfo, password: string): boolean;
  /** The real login. On success the session is that user's. */
  login(acct: AccountInfo, password: string): boolean;
  /** Problem text, or null when the password is acceptable for this account. */
  passwordProblem(acct: AccountInfo, password: string): string | null;
  setPassword(acct: AccountInfo, password: string): boolean;
  guestExists(): boolean;
  loginGuest(): boolean;
}

export interface Mail {
  sendResetCode(acct: AccountInfo, code: string, minutes: number): boolean;
  sendAliasReminder(email: string): boolean;
  sendSysopMessage(name: string, replyTo: string, text: string): boolean;
}

export interface LinkReading { kbps: number; source: string }
export interface Link {
  tier(): Tier;
  reading(): LinkReading | null;
  /** One cursor-position round trip in ms, or null when the terminal did not answer. */
  roundTrip(): number | null;
}

export interface IpState {
  lastView?: string;
  muted?: boolean;
  misses?: number;
  sysopMessages?: number[];
  updated?: number;
}
export interface ResetState {
  codeHash: string;
  expires: number;
  tries: number;
}
export interface Store {
  ip(ip: string): IpState;
  setIp(ip: string, state: IpState): void;
  reset(alias: string): ResetState | null;
  setReset(alias: string, state: ResetState | null): void;
}

export interface Clock {
  now(): number;
  sleep(ms: number): void;
}

export interface Rng {
  /** [0, 1) */
  next(): number;
}

export interface Logger {
  debug(msg: string): void;
  info(msg: string): void;
  warn(msg: string): void;
  error(msg: string): void;
}

export interface TopCaller { name: string; score: number }
export interface Board {
  name: string;
  sysopName: string;
  host: string;
  sshPort: number;
  telnetPort: number;
  webUrl: string;
  nodeNum: number;
  nodeCount: number;
  onlineNames(): string[];
  newMessageCount(): number;
  topCallers(): TopCaller[];
  doorNames(): string[];
}

export interface ClientInfo {
  ip: string;
  host: string;
  protocol: string;
  port: number;
}

export interface Hasher {
  hash(s: string): string;
}

export interface ArtSource {
  /** Paths of candidate logon art files. */
  list(): string[];
  /** Raw bytes of one file, or null. */
  read(path: string): string | null;
}

/** Sound files under sounds/: paths relative to it, like 'classic/intro.wav'. */
export interface SoundSource {
  list(): string[];
  /** Raw bytes of one file, or null. */
  read(rel: string): string | null;
}

export interface Runtime {
  art: ArtSource;
  sounds: SoundSource;
  term: TerminalIo;
  accounts: Accounts;
  mail: Mail;
  link: Link;
  store: Store;
  clock: Clock;
  rng: Rng;
  log: Logger;
  board: Board;
  client: ClientInfo;
  hasher: Hasher;
}
