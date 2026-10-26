/**
 * The slice of the Synchronet JS object model this module touches.
 * Only src/runtime/sbbs.ts may use these globals; everything above it goes
 * through the interfaces in src/runtime/types.ts.
 * Verify additions against /sbbs/repo/src/sbbs3/js_*.cpp.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

declare function load(path: string, ...args: any[]): any;
declare function load(scope: object, path: string, ...args: any[]): any;
declare function log(level: number, msg: string): void;
declare function log(msg: string): void;
declare function mswait(ms: number): void;
declare function exit(code?: number): void;
declare function file_exists(path: string): boolean;
declare function directory(pattern: string): string[];
declare function md5_calc(data: string, hex?: boolean): string;
declare function base64_encode(data: string): string;
declare function netaddr_type(addr: string): number;
declare function format(fmt: string, ...args: any[]): string;
declare function writeln(s: string): void;

declare const LOG_ERR: number;
declare const LOG_WARNING: number;
declare const LOG_INFO: number;
declare const LOG_DEBUG: number;

declare var argv: string[];
declare var js: { global: any; exec_dir: string; version: string };

declare class File {
  constructor(path: string);
  open(mode: string, shareable?: boolean, bufsize?: number): boolean;
  close(): void;
  read(len?: number): string;
  readAll(): string[];
  write(s: string): boolean;
  readonly length: number;
  readonly exists: boolean;
  readonly name: string;
}

declare class User {
  constructor(num: number);
  readonly number: number;
  alias: string;
  name: string;
  handle: string;
  netmail: string;
  settings: number;
  misc: number;
  readonly is_sysop: boolean;
  security: { password: string; password_date: number; restrictions: number; exemptions: number; level: number };
  stats: { firston_date: number; laston_date: number; total_logons: number };
}

declare class MsgBase {
  constructor(code: string);
  open(): boolean;
  close(): void;
  save_msg(hdr: any, body: string): boolean;
  readonly error: string;
}

declare var console: {
  write(s: string): void;
  print(s: string): void;
  clear(attr?: number, autopause?: boolean): void;
  gotoxy(x: number, y: number): void;
  inkey(mode?: number, timeout?: number): string;
  getbyte(timeout?: number): number;
  ungetstr(s: string): boolean;
  getxy(): { x: number; y: number } | null;
  screen_columns: number;
  screen_rows: number;
  autoterm: number;
  mouse_mode: any;
  cterm_version: number;
  terminal: string;
  charset: string;
  max_socket_inactivity: number;
  add_hotspot(cmd: string, hungry?: boolean, min_x?: number, max_x?: number, y?: number): void;
  clear_hotspots(): void;
  term_supports(flags?: number): boolean;
};

declare var bbs: {
  online: number;
  sys_status: number;
  node_num: number;
  login(name: string, prompt?: string, password?: string, syspass?: string): boolean;
  logon(): boolean;
  logout(): void;
  hangup(): void;
  text(id: string | number): string;
};

declare var system: {
  name: string;
  operator: string;
  inetaddr: string;
  text_dir: string;
  mods_dir: string;
  data_dir: string;
  ctrl_dir: string;
  exec_dir: string;
  readonly node_list: { status: number; action: number; useron: number; aux: number; misc: number }[];
  readonly stats: { total_users: number; logons_today: number; total_logons: number };
  matchuser(name: string, sysop_alias?: boolean): number;
  matchuserdata(field: number, data: string, usernumber?: number): number;
  timestr(t?: number): string;
  check_password(pw: string): boolean;
  username(num: number): string;
};

declare var client: {
  ip_address: string;
  host_name: string;
  protocol: string;
  port: number;
};

declare var user: User;
