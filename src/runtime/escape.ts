/**
 * Late terminal replies (DA, a DECRQSS echo, the 3DS version, an audio
 * notify) can arrive after a probe's window closed. inkey() translates only
 * the key sequences it knows; anything else would land in a field as text.
 * Given a bare ESC, read what follows and swallow a whole sequence.
 */

/** Reads one more byte within a short wait, '' when none. */
export type ReadMore = () => string;

/**
 * Returns the swallowed sequence (ESC included) or '' when the ESC stood
 * alone and should be delivered as the Escape key.
 */
export function swallowSequence(readMore: ReadMore): string {
  const first = readMore();
  if (!first) return '';
  let seq = '\x1b' + first;
  if (first === '[') {
    // CSI: parameters and intermediates, then one final byte 0x40..0x7E
    for (let i = 0; i < 64; i++) {
      const c = readMore();
      if (!c) break;
      seq += c;
      const code = c.charCodeAt(0);
      if (code >= 0x40 && code <= 0x7e) break;
    }
    return seq;
  }
  if (first === 'P' || first === '_' || first === ']' || first === '^' || first === 'X') {
    // DCS / APC / OSC / PM / SOS: until ESC \ or BEL
    for (let i = 0; i < 512; i++) {
      const c = readMore();
      if (!c) break;
      seq += c;
      if (c === '\x07') break;
      if (c === '\\' && seq.charAt(seq.length - 2) === '\x1b') break;
    }
    return seq;
  }
  if (first === 'O') {
    // SS3 (an application-mode key): one more byte
    const c = readMore();
    return seq + (c || '');
  }
  // ESC + something else: a two-byte sequence (ESC 7, ESC 8, ESC c ...)
  return seq;
}
