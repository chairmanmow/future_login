/**
 * The callers every view has to serve. Shared by vitest and the jsexec smoke
 * runner so the ES5 output is exercised on the real engine too.
 */
import { createFakeRuntime, FakeRuntime, ScriptedKey } from '../runtime/fake';
import { runSession, SessionResult } from '../app';
import { defaultConfig, AppConfig } from '../config';
import { View } from '../views/view';
import { Tier, ColorDepth } from '../runtime/types';

export interface Scenario {
  name: string;
  /** Build the key script; `code` resolves to the reset code the fake mailed. */
  script(q: Script): void;
  expect: { handoff: string; loggedIn?: string | null; mails?: number; sysopMail?: boolean };
}

export class Script {
  keys: ScriptedKey[] = [];
  at = 0;
  constructor(private base: number) { }
  q(ms: number, key?: string): void { this.at += ms; if (key) this.keys.push({ at: this.base + this.at, key: key }); }
  type(s: string, ms?: number): void { for (let i = 0; i < s.length; i++) this.q(ms || 120, s.charAt(i)); }
  /** A placeholder the harness fills with the mailed reset code. */
  code(): void { this.q(400, '<CODE>'); }
}

export const SCENARIOS: Scenario[] = [
  {
    name: 'knows their login',
    script: (s) => { s.q(300, ' '); s.q(1300); s.type('nightowl'); s.q(500, 'Enter'); s.q(1200); s.type('demo'); s.q(450, 'Enter'); },
    expect: { handoff: 'logon', loggedIn: 'nightowl' },
  },
  {
    name: 'typo, then forgot the password',
    script: (s) => {
      s.q(300, ' '); s.q(1300); s.type('nightowi'); s.q(500, 'Enter'); s.q(1600, 'Enter');
      s.q(900); s.type('hunter2'); s.q(400, 'Enter'); s.q(900); s.type('Hunter3'); s.q(400, 'Enter'); s.q(900); s.type('owl123'); s.q(400, 'Enter');
      s.q(1200, 'Enter'); s.q(1200, 'Enter'); s.q(1200); s.code(); s.q(300, 'Enter');
      s.q(800); s.type('moonlit'); s.q(300, 'Enter'); s.q(200); s.type('moonlit'); s.q(400, 'Enter');
    },
    expect: { handoff: 'logon', loggedIn: 'nightowl', mails: 1 },
  },
  {
    name: 'first visit, not sure what to do',
    script: (s) => { s.q(300, ' '); s.q(20000, 'ArrowUp'); s.q(500, 'Enter'); s.q(1500, 'ArrowDown'); s.q(400, 'Enter'); },
    expect: { handoff: 'signup', loggedIn: null },
  },
  {
    name: 'no email on file, writes to the sysop',
    script: (s) => {
      s.q(300, ' '); s.q(1300); s.type('moth'); s.q(500, 'Enter'); s.q(800); s.type('lantrn'); s.q(400, 'Enter'); s.q(800); s.type('latern'); s.q(400, 'Enter'); s.q(800); s.type('lanturn'); s.q(400, 'Enter');
      s.q(1200, 'Enter'); s.q(1200, 'Enter'); s.q(1200, 'ArrowDown'); s.type('moth@example.org', 70); s.q(400, 'Enter'); s.type('Locked out. Thanks!', 70); s.q(500, 'Enter'); s.q(900, 'Enter');
      s.q(1500, 'ArrowDown'); s.q(300, 'Enter'); s.q(800, 'ArrowDown'); s.q(300, 'Enter');
    },
    expect: { handoff: 'hangup', loggedIn: null, sysopMail: true },
  },
  {
    name: 'types NEW',
    script: (s) => { s.q(300, ' '); s.q(1000); s.type('new'); s.q(300, 'Enter'); },
    expect: { handoff: 'signup', loggedIn: null },
  },
  {
    name: 'signs in with email',
    script: (s) => { s.q(300, 'n'); s.q(900); s.type('ightowl@example.net'); s.q(300, 'Enter'); s.q(900); s.type('DEMO'); s.q(300, 'Enter'); },
    expect: { handoff: 'logon', loggedIn: 'nightowl' },
  },
];

export interface RunOptions {
  view: View;
  tier: Tier;
  depth: ColorDepth;
  scenario: Scenario;
  cols?: number;
  rows?: number;
  cfg?: Partial<AppConfig>;
  /** Adjust the fake runtime before the session starts. */
  setup?(rt: FakeRuntime): void;
}

export interface RunOutcome { rt: FakeRuntime; res: SessionResult; ok: boolean; problems: string[] }

export function runScenario(o: RunOptions): RunOutcome {
  const rt = createFakeRuntime(11);
  rt.link.t = o.tier;
  if (o.cols) rt.term.colsN = o.cols;
  if (o.rows) rt.term.rowsN = o.rows;
  rt.term.cprReply = '\x1b[' + rt.term.rowsN + ';' + rt.term.colsN + 'R';
  const cfg = { ...defaultConfig(), ...(o.cfg || {}) };
  cfg.view = o.view.id;
  cfg.color = o.depth;
  if (!o.cfg || o.cfg.tier === undefined) cfg.tier = o.tier;
  cfg.successHoldMs = 800;
  if (o.setup) o.setup(rt);
  const s = new Script(rt.clock.now());
  o.scenario.script(s);
  rt.term.script = s.keys;
  // the reset code is only known once the fake mail has it: patch the script lazily
  const origRead = rt.term.readKey.bind(rt.term);
  rt.term.readKey = function (ms: number): string {
    const k = origRead(ms);
    if (k === '<CODE>') {
      const code = rt.mail.lastCode();
      for (let i = code.length - 1; i >= 0; i--) rt.term.script.unshift({ at: rt.clock.now(), key: code.charAt(i) });
      return '';
    }
    return k;
  };
  const res = runSession(rt, cfg, [o.view]);
  const problems: string[] = [];
  const e = o.scenario.expect;
  if (res.handoff !== e.handoff) problems.push('handoff ' + res.handoff + ' expected ' + e.handoff);
  if (e.loggedIn !== undefined && rt.accounts.loggedIn !== e.loggedIn) problems.push('loggedIn ' + rt.accounts.loggedIn + ' expected ' + e.loggedIn);
  if (e.mails !== undefined && rt.mail.sent.filter((m) => m.kind === 'reset').length !== e.mails) problems.push('reset mails ' + rt.mail.sent.length);
  if (e.sysopMail && !rt.mail.sent.filter((m) => m.kind === 'sysop').length) problems.push('no sysop mail');
  const out = rt.term.text();
  if (/\x1b\[\?33h/.test(out)) problems.push('iCE mode enabled');
  if (/\x1b\[[0-9;]*;4[89]m/.test(out) || /\x1b\[[0-9;]*;4[0-7];1m/.test(out)) problems.push('bright background');
  const br = '\x1b[' + rt.term.rowsN + ';' + rt.term.colsN + 'H';
  if (out.indexOf(br) >= 0) problems.push('bottom-right cell written');
  for (let i = 0; i < out.length; i++) if (out.charCodeAt(i) > 255) { problems.push('non-CP437 glyph U+' + out.charCodeAt(i).toString(16)); break; }
  return { rt: rt, res: res, ok: !problems.length, problems: problems };
}
