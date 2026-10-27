/**
 * The login core: every field, rule and help path. Views draw its state and
 * react to its events; they never decide whether a login worked and never own
 * a help flow. Chrome draws the bar and panels it describes.
 */
import { AccountInfo, Runtime } from '../runtime/types';
import { trim, distance, maskEmail, leetHandle, find } from './std';

export type Mode = 'name' | 'password' | 'success' | 'handoff';
export type Handoff = 'logon' | 'signup' | 'hangup' | 'guest';
export type CoreEvent =
  | 'key' | 'back' | 'found' | 'notfound' | 'badpass' | 'locked' | 'new' | 'panel' | 'panelclose'
  | 'success' | 'handoff' | 'nudge' | 'invalid' | 'accepted' | 'sent';
export type MsgKind = '' | 'ok' | 'bad' | 'info';

export interface Field {
  label: string;
  max: number;
  mask: boolean;
  value: string;
  multi?: boolean;
  submit?: (value: string, p: Panel) => void;
}
export interface Item { label: string; act: (p: Panel) => void }
export interface Panel {
  id: string;
  title: string;
  /** One line a talking view can speak when the panel opens. */
  say: string;
  body: string[];
  fields: Field[];
  items: Item[];
  focus: number;
  note: string;
  warned?: boolean;
}
export interface PanelSpec {
  title: string; say: string; body: string[]; fields?: Field[]; items: Item[];
}

export interface BarItem { id: string; label: string; act: (() => void) | null }

export interface AudioControl {
  supported(): boolean;
  muted(): boolean;
  toggle(): void;
}

export interface CoreOptions {
  maxTries: number;
  nudgeSeconds: number;
  allowGuest: boolean;
  resetMinutes: number;
  maxMissesPerIp: number;
  sysopMessagesPerHour: number;
  sysopHandle: string;
  /** Typing this at the name prompt opens the sysop test keys. '' disables. */
  sysopSecret: string;
}

export const DEFAULT_CORE_OPTIONS: CoreOptions = {
  maxTries: 3,
  nudgeSeconds: 15,
  allowGuest: false,
  resetMinutes: 15,
  maxMissesPerIp: 12,
  sysopMessagesPerHour: 3,
  sysopHandle: '',
  sysopSecret: '',
};

export type Listener = (e: CoreEvent) => void;

export class LoginCore {
  mode: Mode = 'name';
  modeAt = 0;
  field = '';
  acct: AccountInfo | null = null;
  attempts = 0;
  msg = '';
  msgKind: MsgKind = '';
  ev: CoreEvent | null = null;
  evAt = 0;
  lastName = '';
  panel: Panel | null = null;
  /** Bar selection: 0 = the input field, 1..n = bar items. */
  sel = 0;
  nudged = false;
  /** Set by the first key, click or mouse action; the nudge is only for an untouched screen. */
  touched = false;
  lastKeyAt = 0;
  handoff: Handoff | null = null;
  /** The password just accepted; the entry uses it for the real login. */
  acceptedPassword = '';
  sysopMode = false;
  audio: AudioControl | null = null;
  opts: CoreOptions;
  private listeners: Listener[] = [];
  readonly handle: string;

  constructor(public rt: Runtime, opts?: Partial<CoreOptions>) {
    this.opts = { ...DEFAULT_CORE_OPTIONS, ...(opts || {}) };
    this.handle = this.opts.sysopHandle || leetHandle(rt.board.sysopName);
    this.modeAt = rt.clock.now();
    this.lastKeyAt = this.modeAt;
  }

  on(fn: Listener): void { this.listeners.push(fn); }

  /** The bar, left to right. Index 0 is the input field (no item). */
  bar(): BarItem[] {
    const items: BarItem[] = [
      { id: 'signin', label: 'Sign in', act: null },
      { id: 'new', label: 'New here', act: () => this.openPanel('join') },
      { id: 'stuck', label: "Can't get in", act: () => this.openPanel('stuck') },
      { id: 'about', label: "What's this?", act: () => this.openPanel('about') },
    ];
    if (this.opts.allowGuest && this.rt.accounts.guestExists()) items.push({ id: 'guest', label: 'Guest', act: () => this.loginGuest() });
    items.push({ id: 'bye', label: 'Hang up', act: () => this.openPanel('bye') });
    if (this.audio && this.audio.supported()) items.push({ id: 'mute', label: this.audio.muted() ? 'Unmute' : 'Mute', act: () => { if (this.audio) this.audio.toggle(); this.dirty = true; } });
    items.push({ id: 'sysop', label: 'sysop ' + this.handle, act: () => this.openPanel('contact') });
    return items;
  }

  /** Set by anything that changed what is on screen. The loop clears it. */
  dirty = true;

  now(): number { return this.rt.clock.now(); }

  setMode(m: Mode): void { this.mode = m; this.modeAt = this.now(); this.dirty = true; }

  emit(e: CoreEvent): void {
    this.ev = e; this.evAt = this.now(); this.dirty = true;
    for (let i = 0; i < this.listeners.length; i++) (this.listeners[i] as Listener)(e);
  }

  say(text: string, kind: MsgKind): void { this.msg = text; this.msgKind = kind; this.dirty = true; }

  /** Seconds since the last key. */
  idleSeconds(): number { return (this.now() - this.lastKeyAt) / 1000; }

  /** The screen just became interactive (the art melted away): idle counts from here. */
  wake(): void { this.lastKeyAt = this.now(); }

  /**
   * Called by the loop every tick. The help panel opens by itself only for a
   * caller who has done nothing at all for nudgeSeconds: no key, no click, no
   * name. Anything typed is a sign they know what they are doing.
   */
  tick(): void {
    if (this.mode === 'name' && !this.panel && !this.touched && !this.nudged && this.idleSeconds() >= this.opts.nudgeSeconds) {
      this.nudged = true;
      this.openPanel('nudge');
      this.emit('nudge');
    }
  }

  // ---- accounts ---------------------------------------------------------------
  private findAccount(s: string): AccountInfo | null {
    s = trim(s);
    if (!s) return null;
    if (s.indexOf('@') > 0) return this.rt.accounts.findByEmail(s);
    return this.rt.accounts.findByAlias(s);
  }

  suggest(s: string): AccountInfo | null {
    s = trim(s).toLowerCase();
    if (s.length < 3) return null;
    const names = this.rt.accounts.aliases();
    let best: string | null = null, bd = 3;
    for (let i = 0; i < names.length; i++) {
      const n = names[i] as string;
      if (Math.abs(n.length - s.length) > 2) continue;
      const d = distance(s, n.toLowerCase());
      if (d < bd) { bd = d; best = n; }
    }
    return best ? this.rt.accounts.findByAlias(best) : null;
  }

  private ipState() { return this.rt.store.ip(this.rt.client.ip); }
  private saveIp(st: { [k: string]: any }): void { this.rt.store.setIp(this.rt.client.ip, st); }

  // ---- the name and password prompts ---------------------------------------------
  submitName(): void {
    const n = trim(this.field);
    if (!n) { this.say('type your name or email first, or use the arrows below', 'info'); return; }
    this.lastName = n; this.field = ''; this.dirty = true;
    const lower = n.toLowerCase();
    // "new" is a shortcut, not a name: straight to signup, never a lookup of the New account
    if (lower === 'new') { this.startSignup(); return; }
    if (n === '?') { this.openPanel('nudge'); return; }
    if (this.opts.sysopSecret && n === this.opts.sysopSecret) { this.sysopMode = true; this.say('sysop test keys on: [ ] view  { } tier  \\ color  = probes', 'info'); return; }
    const a = this.findAccount(n);
    if (!a) { this.say('', ''); this.emit('notfound'); this.openPanel('notfound', n); return; }
    if (a.disabled) { this.acct = a; this.emit('notfound'); this.openPanel('disabled'); return; }
    this.acceptAccount(a, n.indexOf('@') > 0 ? 'that email is the account ' + a.alias : '');
  }

  acceptAccount(a: AccountInfo, note: string): void {
    this.acct = a; this.attempts = 0; this.field = '';
    this.say(note || a.alias + ' found. Now your password', 'ok');
    this.setMode('password');
    this.emit('found');
  }

  submitPass(): void {
    const a = this.acct as AccountInfo;
    const pw = this.field;
    this.field = '';
    if (pw && this.rt.accounts.checkPassword(a, pw)) {
      if (!this.rt.accounts.login(a, pw)) { this.say('login failed. Message the sysop', 'bad'); this.emit('badpass'); return; }
      this.acceptedPassword = pw;
      this.signedIn();
      return;
    }
    this.attempts++;
    const st = this.ipState();
    st.misses = (st.misses || 0) + 1;
    this.saveIp(st);
    if (st.misses >= this.opts.maxMissesPerIp) { this.say('too many tries from this address. Call back later', 'bad'); this.emit('locked'); this.finish('hangup'); return; }
    if (this.attempts === 1) this.say("not it. Passwords here aren't case-sensitive", 'bad');
    else if (this.attempts === 2) { this.say("still not it. Forgot it? Pick Can't get in below", 'bad'); this.sel = this.barIndex('stuck'); }
    else { this.say('', ''); this.emit('badpass'); this.openPanel('stuck'); return; }
    this.emit('badpass');
  }

  barIndex(id: string): number {
    const items = this.bar();
    for (let i = 0; i < items.length; i++) if ((items[i] as BarItem).id === id) return i;
    return 0;
  }

  private signedIn(): void {
    this.panel = null;
    this.say('welcome back, ' + (this.acct as AccountInfo).alias, 'ok');
    this.setMode('success');
    this.emit('success');
  }

  finish(h: Handoff): void {
    this.panel = null;
    this.handoff = h;
    this.setMode('handoff');
    this.emit('handoff');
  }

  startSignup(): void { this.say('opening signup', 'info'); this.emit('new'); this.finish('signup'); }

  loginGuest(): void {
    if (!this.rt.accounts.loginGuest()) { this.say('guest access is not available right now', 'bad'); return; }
    this.say('welcome, guest', 'ok'); this.setMode('success'); this.emit('success'); this.handoff = 'guest';
  }

  backToName(): void {
    this.acct = null; this.field = ''; this.attempts = 0; this.sel = 0; this.say('', '');
    this.setMode('name'); this.emit('back');
  }

  // ---- panels ---------------------------------------------------------------------
  openPanel(id: string, ctx?: any): void {
    const spec = this.panelSpec(id, ctx);
    const p: Panel = { id: id, title: spec.title, say: spec.say, body: spec.body, fields: spec.fields || [], items: spec.items, focus: 0, note: '' };
    this.panel = p; this.dirty = true;
    this.emit('panel');
  }

  closePanel(): void { this.panel = null; this.dirty = true; this.emit('panelclose'); }

  private it(label: string, act: (p: Panel) => void): Item { return { label: label, act: act }; }
  private go(id: string, ctx?: any): (p: Panel) => void { return () => this.openPanel(id, ctx); }
  private fld(label: string, max: number, mask: boolean, init: string, submit?: (v: string, p: Panel) => void): Field {
    const f: Field = { label: label, max: max, mask: mask, value: init };
    if (submit) f.submit = submit;
    return f;
  }

  panelSpec(id: string, ctx?: any): PanelSpec {
    const H = this.handle, a = this.acct, b = this.rt.board;
    const close = (): void => this.closePanel();
    switch (id) {
      case 'nudge':
        return { title: 'Need a hand?', say: 'Need a hand?',
          body: ['Have an account? Go back and type your name.', 'Otherwise, pick one of these:'],
          items: [this.it('Back to sign in', close), this.it("I can't get in", this.go('stuck')), this.it('What is this place?', this.go('about')),
            this.it('Message the sysop, ' + H, this.go('contact')), this.it("I'm new here", this.go('join'))] };
      case 'join':
        return { title: 'Make a new account?', say: 'Want to join?',
          body: ['Signup leaves this screen. You pick a name and a', 'password, then sign in with them from now on.', 'Already have an account? Go back and sign in.'],
          items: [this.it('No, back to sign in', close), this.it('Yes, sign me up', () => this.startSignup())] };
      case 'notfound': {
        const name = String(ctx || ''), sug = this.suggest(name), items: Item[] = [];
        if (sug) items.push(this.it('Yes, I am ' + sug.alias, () => { this.closePanel(); this.acceptAccount(sug, ''); }));
        items.push(this.it('Try a different name', close),
          this.it('I signed up with my email', () => { this.closePanel(); this.say('type the email you signed up with', 'info'); }),
          this.it("I'm new here", this.go('join')), this.it('Message the sysop', this.go('contact', { name: name })));
        return { title: 'No one by that name', say: '"' + name + '"? Not on my list.',
          body: ['There is no account called "' + name + '".', sug ? 'Did you mean ' + sug.alias + '?' : "Names aren't case-sensitive. Your email works too."], items: items };
      }
      case 'disabled':
        return { title: 'Account disabled', say: 'That account is closed.',
          body: [(a ? a.alias : 'That account') + ' is disabled. Only the sysop can', 'reopen it. Leave a message and say how to reach you.'],
          items: [this.it('Message the sysop', this.go('contact', { name: a ? a.alias : '', msg: 'My account says it is disabled. ' })), this.it('Back', () => this.backToName())] };
      case 'stuck':
        return { title: "Can't get in?", say: "Let's sort it out.",
          body: a ? ['Account: ' + a.alias, 'What is going on?'] : ['What is going on?'],
          items: [this.it('I forgot my password', this.go('recover')), this.it('I forgot my name', this.go('forgotname')),
            this.it('It says my account is disabled', this.go('contact', { msg: 'My account says it is disabled. ' })),
            this.it('Message the sysop', this.go('contact')), this.it(a ? 'Try the password again' : 'Back', close)] };
      case 'recover': {
        if (!a) return { title: 'Reset your password', say: 'Whose account is it?', body: ['Type your name or the email you signed up with.'],
          fields: [this.fld('Name or email', 30, false, '', (v, p) => {
            const f = this.findAccount(v);
            if (!f) { p.note = 'No account matches that. Try again, or message the sysop.'; this.emit('invalid'); this.dirty = true; return; }
            this.acct = f; this.mode = 'password'; this.openPanel('recover');
          })],
          items: [this.it('Message the sysop', this.go('contact')), this.it('Back', close)] };
        if (!a.email) return { title: 'Reset your password', say: 'Hm. No email on file.',
          body: [a.alias + ' has no email on file, so a reset code', 'has nowhere to go. The sysop can reset it for', 'you. Leave a message and say how to reach you.'],
          items: [this.it('Message the sysop', this.go('contact', { name: a.alias, msg: 'Please reset the password for ' + a.alias + '. ' })), this.it('Back', close)] };
        return { title: 'Reset your password', say: 'I will email you a code.',
          body: ['We will email a 6-digit code to', '    ' + maskEmail(a.email), 'The code works for ' + this.opts.resetMinutes + ' minutes.'],
          items: [this.it('Send the code', () => this.sendCode()),
            this.it("That's not my email any more", this.go('contact', { name: a.alias, msg: 'My email changed. Please help me reset ' + a.alias + '. ' })), this.it('Back', close)] };
      }
      case 'code': {
        const acct = a as AccountInfo;
        return { title: 'Check your email', say: 'The code, please.',
          body: ['We sent a code to ' + maskEmail(acct.email) + '.', 'It can take a minute. Check spam too.'],
          fields: [this.fld('Code', 6, false, '', (v, p) => this.checkCode(trim(v), p))],
          items: [this.it('Send a new code', () => this.sendCode()), this.it('Message the sysop', this.go('contact', { name: acct.alias })), this.it('Back', close)] };
      }
      case 'newpass': {
        const acct = a as AccountInfo;
        const p1 = this.fld('New password', 20, true, '');
        const p2 = this.fld('Type it again', 20, true, '', (v, p) => {
          const problem = this.rt.accounts.passwordProblem(acct, p1.value);
          if (problem) p.note = problem;
          else if (v !== p1.value) p.note = "Those two don't match. Try again.";
          else {
            if (!this.rt.accounts.setPassword(acct, p1.value) || !this.rt.accounts.login(acct, p1.value)) { p.note = 'Could not save that. Message the sysop.'; this.emit('invalid'); this.dirty = true; return; }
            this.rt.store.setReset(acct.alias, null);
            this.acceptedPassword = p1.value;
            this.emit('accepted');
            this.signedIn();
            return;
          }
          p1.value = ''; p2.value = ''; p.focus = 0; this.emit('invalid'); this.dirty = true;
        });
        return { title: 'Choose a new password', say: 'Pick a new one.', body: ['Same rules as signup. Not case-sensitive.'], fields: [p1, p2], items: [this.it('Back', close)] };
      }
      case 'forgotname':
        return { title: 'Forgot your name?', say: 'Happens to everyone.',
          body: ['Type the email you signed up with. If it is on', 'an account, we will email you the name.'],
          fields: [this.fld('Email', 30, false, '', (v) => { const e = trim(v); if (e.indexOf('@') > 0) this.rt.mail.sendAliasReminder(e); this.openPanel('namesent', e); })],
          items: [this.it("I didn't use an email", this.go('contact')), this.it('Back', close)] };
      case 'namesent':
        return { title: 'Check your email', say: 'Sent, if it is ours.',
          body: ['If ' + String(ctx || '') + ' is on an account,', 'its name is on the way. Then come back and', 'sign in with it.'],
          items: [this.it('Back to sign in', close), this.it('Message the sysop', this.go('contact'))] };
      case 'contact': {
        const c = ctx || {};
        const n = this.fld('Your name', 24, false, c.name || (a ? a.alias : '') || this.lastName || '');
        const e = this.fld('Email for the reply', 30, false, c.email || (a ? a.email : '') || '');
        const m = this.fld('Message', 160, false, c.msg || '');
        m.multi = true;
        return { title: 'Message the sysop, ' + H, say: 'I will pass it along to ' + H + '.',
          body: ['No account needed. ' + H + ' reads these and', 'replies by email.'], fields: [n, e, m],
          items: [this.it('Send', (p) => {
            if (!trim(m.value)) { p.note = 'Write a message first.'; p.focus = 2; this.emit('invalid'); return; }
            if (e.value.indexOf('@') < 1 && !p.warned) { p.note = "Without an email the sysop can't reply. Send again to send anyway."; p.warned = true; this.emit('invalid'); return; }
            this.sendSysopMessage(trim(n.value), trim(e.value), trim(m.value), p);
          }), this.it('Cancel', close)] };
      }
      case 'sent': {
        const email = String(ctx || '');
        return { title: 'Message sent', say: 'Delivered.',
          body: ["It's in the sysop's mailbox.", email ? 'The reply will go to ' + email + '.' : 'Call back later to check for an answer.'],
          items: [this.it('Back to sign in', () => { this.backToName(); this.closePanel(); }), this.it('Hang up', this.go('bye'))] };
      }
      case 'about':
        return { title: 'What is this place?', say: 'Welcome in.',
          body: [b.name + ' is a bulletin board: message boards,', 'chat, games and files, all in this terminal.', '',
            'Joining is free and takes a couple of minutes.', 'You pick a name and a password. An email is', 'optional, but it is how you reset a lost password.', '',
            'Web     ' + b.webUrl, 'SSH     ssh -p ' + b.sshPort + ' ' + b.host, 'Telnet  ' + b.host + ', port ' + b.telnetPort, 'Sysop   ' + H],
          items: [this.it('Join now', this.go('join')), this.it('I already have an account', close)] };
      case 'bye':
        return { title: 'Hang up?', say: 'Leaving already?', body: ['You can call back any time.'],
          items: [this.it('No, go back', close), this.it('Yes, hang up', () => this.finish('hangup'))] };
      default:
        return { title: id, say: '', body: [], items: [this.it('Back', close)] };
    }
  }

  // ---- reset codes and sysop mail ---------------------------------------------------
  private sendCode(): void {
    const a = this.acct as AccountInfo;
    let code = '';
    for (let i = 0; i < 6; i++) code += String(Math.floor(this.rt.rng.next() * 10));
    this.rt.store.setReset(a.alias, { codeHash: this.rt.hasher.hash(a.alias.toLowerCase() + ':' + code), expires: this.now() + this.opts.resetMinutes * 60000, tries: 0 });
    if (!this.rt.mail.sendResetCode(a, code, this.opts.resetMinutes)) {
      this.openPanel('contact', { name: a.alias, msg: 'The reset email could not be sent. ' });
      return;
    }
    this.emit('sent');
    this.openPanel('code');
  }

  private checkCode(v: string, p: Panel): void {
    const a = this.acct as AccountInfo;
    const st = this.rt.store.reset(a.alias);
    const f = p.fields[0] as Field;
    f.value = '';
    if (!st || st.expires < this.now()) { p.note = 'That code has expired. Send a new one.'; this.emit('invalid'); this.dirty = true; return; }
    if (st.tries >= 5) { p.note = 'Too many wrong codes. Send a new one.'; this.emit('invalid'); this.dirty = true; return; }
    if (this.rt.hasher.hash(a.alias.toLowerCase() + ':' + v) !== st.codeHash) {
      st.tries++; this.rt.store.setReset(a.alias, st);
      p.note = "That code doesn't match. Use the newest email."; this.emit('invalid'); this.dirty = true; return;
    }
    this.emit('accepted');
    this.openPanel('newpass');
  }

  private sendSysopMessage(name: string, email: string, text: string, p: Panel): void {
    const st = this.ipState();
    const hourAgo = this.now() - 3600000;
    const recent = (st.sysopMessages || []).filter((t) => t > hourAgo);
    if (recent.length >= this.opts.sysopMessagesPerHour) { p.note = 'You have sent a few already. Give the sysop time to answer.'; this.emit('invalid'); this.dirty = true; return; }
    if (!this.rt.mail.sendSysopMessage(name, email, text)) { p.note = 'Could not deliver that. Try again in a moment.'; this.emit('invalid'); this.dirty = true; return; }
    recent.push(this.now());
    st.sysopMessages = recent;
    this.saveIp(st);
    this.emit('sent');
    this.openPanel('sent', email.indexOf('@') > 0 ? email : '');
  }

  // ---- input --------------------------------------------------------------------------
  input(key: string): void {
    this.lastKeyAt = this.now(); this.touched = true;
    if (this.mode === 'success' || this.mode === 'handoff') return;
    // Mac Terminal, PuTTY and most xterms send DEL for the backspace key
    if (key === 'Delete') key = 'Backspace';
    if (this.panel) this.panelKey(key); else this.homeKey(key);
  }

  /** A click on bar item i (0 = the field). */
  clickBar(i: number): void {
    if (this.panel || this.mode === 'success' || this.mode === 'handoff') return;
    this.lastKeyAt = this.now(); this.touched = true;
    this.sel = i;
    const item = this.bar()[i];
    if (item && item.act) item.act();
    this.dirty = true;
  }

  /** A click on panel row i (fields first, then items). */
  clickPanel(i: number): void {
    const p = this.panel;
    if (!p) return;
    this.lastKeyAt = this.now(); this.touched = true;
    p.focus = i;
    if (i >= p.fields.length) { const item = p.items[i - p.fields.length]; if (item) item.act(p); }
    this.dirty = true;
  }

  private panelKey(k: string): void {
    const p = this.panel as Panel, nf = p.fields.length, n = nf + p.items.length;
    if (k === 'Escape') { this.closePanel(); return; }
    if (k === 'ArrowUp') { p.focus = (p.focus + n - 1) % n; this.dirty = true; return; }
    if (k === 'ArrowDown' || k === 'Tab') { p.focus = (p.focus + 1) % n; this.dirty = true; return; }
    if (p.focus < nf) {
      const f = p.fields[p.focus] as Field;
      if (k === 'Enter') { if (f.submit) f.submit(f.value, p); else p.focus++; this.dirty = true; return; }
      if (k === 'Backspace') { if (f.value) { f.value = f.value.slice(0, -1); this.emit('back'); } return; }
      if (k.length === 1 && k >= ' ' && f.value.length < f.max) { f.value += k; p.note = ''; this.emit('key'); }
      return;
    }
    if (k === 'Enter') { const item = p.items[p.focus - nf]; if (item) item.act(p); this.dirty = true; }
  }

  private homeKey(k: string): void {
    const n = this.bar().length;
    if (k === 'ArrowRight' || k === 'Tab') { this.sel = (this.sel + 1) % n; this.dirty = true; return; }
    if (k === 'ArrowLeft') { this.sel = (this.sel + n - 1) % n; this.dirty = true; return; }
    // Esc is always "back", never "hang up"
    if (k === 'Escape') { if (this.mode === 'password') this.backToName(); else { this.sel = 0; this.field = ''; this.dirty = true; } return; }
    if (k === 'Enter') {
      if (this.sel) { const item = this.bar()[this.sel]; if (item && item.act) item.act(); return; }
      if (this.mode === 'password') this.submitPass(); else this.submitName();
      return;
    }
    if (k === 'Backspace') { this.sel = 0; if (this.field) { this.field = this.field.slice(0, -1); this.emit('back'); } return; }
    if (k.length === 1 && k >= ' ' && this.field.length < 30) { this.sel = 0; this.field += k; this.emit('key'); }
  }

  /** Masked or plain text of the current field, for views. */
  fieldText(): string {
    if (this.mode !== 'password') return this.field;
    let s = '';
    for (let i = 0; i < this.field.length; i++) s += '*';
    return s;
  }

  userName(): string { return this.acct ? this.acct.alias : ''; }

  secondsSince(t: number): number { return (this.now() - t) / 1000; }
  evAge(): number { return this.secondsSince(this.evAt); }
  modeAge(): number { return this.secondsSince(this.modeAt); }

  /** For tests: the account named, if any. */
  static findItem(p: Panel, label: string): Item | null { return find(p.items, (i) => i.label === label); }
}
