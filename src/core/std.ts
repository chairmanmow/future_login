/** ES5-safe helpers. The BBS engine has no Array.find, String.repeat, etc. */

export function repeat(s: string, n: number): string {
  let out = '';
  for (let i = 0; i < n; i++) out += s;
  return out;
}

export function trim(s: string): string {
  return String(s === undefined || s === null ? '' : s).replace(/^\s+|\s+$/g, '');
}

export function padRight(s: string, n: number): string {
  return s.length >= n ? s : s + repeat(' ', n - s.length);
}

export function padLeft(s: string, n: number, ch?: string): string {
  return s.length >= n ? s : repeat(ch || ' ', n - s.length) + s;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function contains<T>(list: T[], v: T): boolean {
  return list.indexOf(v) >= 0;
}

export function find<T>(list: T[], pred: (v: T) => boolean): T | null {
  for (let i = 0; i < list.length; i++) {
    const v = list[i] as T;
    if (pred(v)) return v;
  }
  return null;
}

export function keys(o: object): string[] {
  const out: string[] = [];
  for (const k in o) if (Object.prototype.hasOwnProperty.call(o, k)) out.push(k);
  return out;
}

/** Levenshtein distance; small strings only. */
export function distance(a: string, b: string): number {
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    d[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      const row = d[i] as number[];
      if (i === 0) row[j] = j;
      else {
        const prev = d[i - 1] as number[];
        row[j] = Math.min((prev[j] as number) + 1, (row[j - 1] as number) + 1, (prev[j - 1] as number) + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
    }
  }
  return (d[a.length] as number[])[b.length] as number;
}

/** Word-wrap to width; never splits a word longer than width (it overflows). */
export function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  const paragraphs = String(text).split('\n');
  for (let p = 0; p < paragraphs.length; p++) {
    const words = (paragraphs[p] as string).split(' ');
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const w = words[i] as string;
      if (!w) continue;
      if (cur.length && cur.length + 1 + w.length > width) { out.push(cur); cur = w; }
      else cur = cur ? cur + ' ' + w : w;
    }
    out.push(cur);
  }
  return out;
}

export function maskEmail(e: string): string {
  const at = e.indexOf('@');
  if (at < 2) return e;
  return e.charAt(0) + repeat('*', Math.max(1, at - 2)) + e.charAt(at - 1) + e.substr(at);
}

/** Leetspeak handle from a name: "HM Derdoc" -> "hm.d3rd0c". */
export function leetHandle(name: string): string {
  return trim(name).toLowerCase().replace(/e/g, '3').replace(/o/g, '0').replace(/\s+/g, '.');
}
