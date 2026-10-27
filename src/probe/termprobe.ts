/**
 * In-band color depth detection: a port of hmderdoc/termprobe's decision
 * table. One burst of four standard queries, replies read for a bounded
 * time. Silence means 16 colors; only a positive answer raises it.
 *
 *   CSI > q            XTVERSION   DCS > | name ST     known 24-bit terminal -> true; else 256
 *   SGR 38;2;1;2;3 + DECRQSS $qm   echo of the SGR     38;2 kept -> true; 38;5 -> 256 (outranks a name)
 *   CSI ? 2 ; 1 S      XTSMGRAPHICS CSI ? 2;0;w;h S     sixel-capable -> true
 *   CSI c              DA          CSI = 67;84;101;114;109;maj;min c   CTerm >= 1.0 -> true
 *
 * Sixel: CTerm by its CTDA (CSI < c) attribute 4; everyone else by DA1 attribute 4.
 *
 * Two additions over the Go reference. The negotiated terminal type (telnet
 * TERMINAL-TYPE, rlogin) is one more positive answer: "256color" lifts a
 * silent terminal to 256, "truecolor"/"direct" to 24-bit; Mac Terminal answers
 * DA1 and nothing else, so its type string is the only way it can say so.
 * And the burst conceals its own text first (SGR 8, black on black): a
 * terminal that does not know DCS or APC prints the payload as text, and this
 * keeps that off the screen until the first frame resets the attributes.
 */
import { TerminalIo, ColorDepth } from '../runtime/types';
import { Now } from './size';

export const CONCEAL = '\x1b[0;8;30;40m';
export const QUERIES = '\x1b[>q' + CONCEAL + '\x1b[38;2;1;2;3m\x1bP$qm\x1b\\' + '\x1b[?2;1S' + '\x1b[c';
const CTDA_QUERY = '\x1b[<c';

export interface ProbeResult {
  depth: ColorDepth;
  reason: string;
  sixel: boolean;
  sixelReason: string;
  terminal: string;
  cterm: string;
  ctermMajor: number;
  ctermMinor: number;
  replies: number;
}

interface Signals {
  terminal: string; termSeen: boolean;
  rqss: string; rqssSeen: boolean;
  graphics: boolean;
  daSeen: boolean; da1: string;
  ctermOK: boolean; ctermMajor: number; ctermMinor: number;
  ctdaSeen: boolean; ctda: string;
  replies: number;
  leftover: string;
  /** The negotiated terminal type, '' when the link carried none. */
  typeName: string;
}

function blank(): Signals {
  return { terminal: '', termSeen: false, rqss: '', rqssSeen: false, graphics: false, daSeen: false, da1: '', ctermOK: false, ctermMajor: 0, ctermMinor: 0, ctdaSeen: false, ctda: '', replies: 0, leftover: '', typeName: '' };
}

const CTERM_SIG = '67;84;101;114;109';

/** Pull every reply out of buf; what is left is keystrokes. */
export function scan(buf: string): Signals {
  const s = blank();
  let left = '';
  let i = 0;
  while (i < buf.length) {
    if (buf.charCodeAt(i) !== 0x1b) { left += buf.charAt(i); i++; continue; }
    // DCS ... ST
    if (buf.charAt(i + 1) === 'P') {
      const end = buf.indexOf('\x1b\\', i + 2);
      if (end < 0) { left += buf.substr(i); break; }
      const body = buf.substring(i + 2, end);
      if (body.indexOf('>|') === 0) { s.terminal = body.substr(2); s.termSeen = true; s.replies++; }
      else if (body.indexOf('1$r') === 0 || body.indexOf('0$r') === 0) { s.rqss = body.substr(3); s.rqssSeen = true; s.replies++; }
      else left += buf.substring(i, end + 2);
      i = end + 2;
      continue;
    }
    if (buf.charAt(i + 1) === '[') {
      let j = i + 2;
      while (j < buf.length && /[0-9;:?<=>]/.test(buf.charAt(j))) j++;
      if (j >= buf.length) { left += buf.substr(i); break; }
      const final = buf.charAt(j);
      let params = buf.substring(i + 2, j);
      let prefix = '';
      if (params.length && /[?<=>]/.test(params.charAt(0))) { prefix = params.charAt(0); params = params.substr(1); }
      let matched = true;
      if (final === 'c' && (prefix === '?' || prefix === '=' || prefix === '')) {
        s.daSeen = true; s.replies++;
        if (prefix === '=' && params.indexOf(CTERM_SIG) === 0) {
          const rest = params.substr(CTERM_SIG.length + 1).split(';');
          s.ctermOK = true; s.ctermMajor = parseInt(rest[0] || '0', 10) || 0; s.ctermMinor = parseInt(rest[1] || '0', 10) || 0;
        } else if (prefix === '?') s.da1 = params;
      } else if (final === 'c' && prefix === '<') { s.ctdaSeen = true; s.ctda = params; s.replies++; }
      else if (final === 'S' && prefix === '?' && params.indexOf('2;') === 0) { s.graphics = params.indexOf('2;0;') === 0; s.replies++; }
      else matched = false;
      if (!matched) left += buf.substring(i, j + 1);
      i = j + 1;
      continue;
    }
    left += buf.charAt(i); i++;
  }
  s.leftover = left;
  return s;
}

const KNOWN_24BIT = ['iterm', 'kitty', 'wezterm', 'foot', 'ghostty', 'contour', 'alacritty', 'mintty', 'rio', 'windows terminal', 'warp', 'konsole', 'vte', 'mlterm', 'rxvt-unicode', 'zutty', 'tabby', 'hyper', 'terminology'];

function depthForTerminal(name: string): { depth: ColorDepth; why: string } {
  const n = name.toLowerCase();
  for (let i = 0; i < KNOWN_24BIT.length; i++) if (n.indexOf(KNOWN_24BIT[i] as string) >= 0) return { depth: 'true', why: 'known 24-bit terminal: ' + name };
  if (n.indexOf('xterm(') === 0) {
    const v = parseInt(n.substr(6), 10) || 0;
    return v >= 331 ? { depth: 'true', why: 'XTerm patch ' + v + ' renders 24-bit' } : { depth: '256', why: 'XTerm patch ' + v + ' predates 24-bit' };
  }
  return { depth: '16', why: '' };
}

/** What the negotiated terminal type promises; '' or a plain name promises nothing. */
export function depthForType(name: string): { depth: ColorDepth; why: string } {
  const n = name.toLowerCase();
  if (n.indexOf('truecolor') >= 0 || n.indexOf('direct') >= 0 || n.indexOf('24bit') >= 0) return { depth: 'true', why: 'terminal type ' + name };
  if (n.indexOf('256') >= 0) return { depth: '256', why: 'terminal type ' + name };
  return { depth: '16', why: '' };
}

function hasAttr(list: string, attr: string): boolean {
  const parts = list.split(';');
  for (let i = 0; i < parts.length; i++) if (parts[i] === attr) return true;
  return false;
}

export function decide(s: Signals, timeoutMs: number): ProbeResult {
  const res: ProbeResult = { depth: '16', reason: '', sixel: false, sixelReason: '', terminal: s.terminal, cterm: '', ctermMajor: s.ctermMajor, ctermMinor: s.ctermMinor, replies: s.replies };
  if (s.ctermOK) res.cterm = s.ctermMajor + '.' + s.ctermMinor;
  // sixel
  if (s.ctermOK && !s.ctdaSeen) res.sixelReason = 'CTerm ' + res.cterm + ' gave no CTDA reply';
  else if (s.ctermOK) { if (hasAttr(s.ctda, '4')) { res.sixel = true; res.sixelReason = 'CTerm CTDA lists pixel operations'; } else res.sixelReason = 'CTerm CTDA lacks pixel operations: ' + s.ctda; }
  else if (s.da1 && hasAttr(s.da1, '4')) { res.sixel = true; res.sixelReason = 'DA1 lists sixel: ?' + s.da1; }
  else if (s.da1) res.sixelReason = 'DA1 lacks sixel: ?' + s.da1;
  else res.sixelReason = 'no DEC DA1 or CTDA reply';
  // color: the DECRQSS echo outranks a name
  if (s.rqss.indexOf('38;2') >= 0 || s.rqss.indexOf('38:2') >= 0) { res.depth = 'true'; res.reason = 'DECRQSS echoed the 24-bit SGR'; return res; }
  if (s.rqss.indexOf('38;5') >= 0 || s.rqss.indexOf('38:5') >= 0) { res.depth = '256'; res.reason = 'DECRQSS echoed the 24-bit SGR quantized to 256 colors'; return res; }
  if (s.ctermOK) {
    if (s.ctermMajor >= 1) { res.depth = 'true'; res.reason = 'CTerm ' + res.cterm + ' answered Device Attributes'; }
    else res.reason = 'CTerm ' + res.cterm + ' predates 24-bit color';
    return res;
  }
  if (s.termSeen) { const d = depthForTerminal(s.terminal); if (d.depth !== '16') { res.depth = d.depth; res.reason = d.why; return res; } }
  if (s.graphics) { res.depth = 'true'; res.reason = 'terminal reports sixel graphics geometry (XTSMGRAPHICS)'; return res; }
  if (s.termSeen) { res.depth = '256'; res.reason = 'XTVERSION answered by an unlisted terminal: ' + s.terminal; return res; }
  const t = depthForType(s.typeName);
  if (t.depth !== '16') { res.depth = t.depth; res.reason = t.why; return res; }
  res.reason = s.daSeen ? 'Device Attributes answered without a 24-bit signal' : s.rqssSeen ? 'DECRQSS answered without a color SGR' : 'no reply within ' + timeoutMs + ' ms';
  return res;
}

/** Read until a DA reply (CSI ... c) lands or the deadline passes. */
function readUntilDA(term: TerminalIo, timeoutMs: number, seed: string, now: Now): string {
  const deadline = now() + Math.max(1, timeoutMs);
  let buf = seed;
  while (buf.length < 2048 && now() < deadline) {
    const remaining = deadline - now();
    const v = term.readByte(Math.max(1, Math.min(50, remaining)));
    if (v < 0) continue;
    buf += String.fromCharCode(v & 255);
    if (/\x1b\[[?=<]?[0-9;]*c/.test(buf.substr(seed.length))) break;
  }
  return buf;
}

export function probeColorDepth(term: TerminalIo, timeoutMs: number, now: Now): ProbeResult {
  if (!term.ansi()) return decide(blank(), timeoutMs);
  term.write(QUERIES);
  let buf = readUntilDA(term, timeoutMs, '', now);
  let sig = scan(buf);
  if (sig.ctermOK) {
    term.write(CTDA_QUERY + '\x1b[c');
    buf = readUntilDA(term, Math.min(timeoutMs, 300), buf, now);
    sig = scan(buf);
  }
  if (sig.leftover) term.unget(sig.leftover);
  sig.typeName = term.terminalName();
  return decide(sig, timeoutMs);
}
