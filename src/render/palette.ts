/**
 * Colors. A cell color is either a palette index 0..15 or an RGB value with
 * bit 24 set (rgb()). Views author in RGB; the writer quantizes per terminal.
 */

export const RGB = 0x1000000;

export function rgb(r: number, g: number, b: number): number {
  return RGB | ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);
}

export function isRgb(v: number): boolean {
  return (v & RGB) !== 0;
}

/** The 16 CGA colors as RGB triples. */
export const PAL16: number[][] = [
  [0, 0, 0], [0, 0, 170], [0, 170, 0], [0, 170, 170], [170, 0, 0], [170, 0, 170], [170, 85, 0], [170, 170, 170],
  [85, 85, 85], [85, 85, 255], [85, 255, 85], [85, 255, 255], [255, 85, 85], [255, 85, 255], [255, 255, 85], [255, 255, 255],
];

/** CGA palette index <-> ANSI SGR color number (30+n / 40+n). Symmetric. */
export const CGA_TO_ANSI = [0, 4, 2, 6, 1, 5, 3, 7];

export function toRGB(v: number): number[] {
  if (isRgb(v)) return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  return PAL16[v & 15] as number[];
}

export function mix(a: number, b: number, t: number): number {
  const A = toRGB(a), B = toRGB(b);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return rgb(
    (A[0] as number) + ((B[0] as number) - (A[0] as number)) * t,
    (A[1] as number) + ((B[1] as number) - (A[1] as number)) * t,
    (A[2] as number) + ((B[2] as number) - (A[2] as number)) * t);
}

export function hsv(h: number, s: number, v: number): number {
  h = ((h % 360) + 360) % 360;
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
  return rgb((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function dist2(a: number[], b: number[]): number {
  const dr = (a[0] as number) - (b[0] as number), dg = (a[1] as number) - (b[1] as number), db = (a[2] as number) - (b[2] as number);
  // weighted toward how the eye sees green
  return dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
}

/** Nearest of the first n palette entries (8 for backgrounds, 16 for text). */
export function nearest16(c: number[], n: number): number {
  let best = 0, bd = 1e12;
  for (let i = 0; i < n; i++) {
    const d = dist2(c, PAL16[i] as number[]);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

const CUBE = [0, 95, 135, 175, 215, 255];
function cubeLevel(v: number): number {
  let b = 0, bd = 999;
  for (let i = 0; i < 6; i++) { const d = Math.abs((CUBE[i] as number) - v); if (d < bd) { bd = d; b = i; } }
  return b;
}

/** Nearest xterm-256 index (16..255) for an RGB triple. */
export function nearest256(c: number[]): number {
  const lr = cubeLevel(c[0] as number), lg = cubeLevel(c[1] as number), lb = cubeLevel(c[2] as number);
  const cube = [CUBE[lr] as number, CUBE[lg] as number, CUBE[lb] as number];
  const avg = ((c[0] as number) + (c[1] as number) + (c[2] as number)) / 3;
  let gi = Math.round((avg - 8) / 10);
  gi = gi < 0 ? 0 : gi > 23 ? 23 : gi;
  const g = 8 + gi * 10;
  if (dist2([g, g, g], c) < dist2(cube, c)) return 232 + gi;
  return 16 + 36 * lr + 6 * lg + lb;
}

const qCache: { [k: string]: number } = {};

/**
 * Resolve a cell color to what the wire carries for this depth.
 * Returns a palette index (0..15) for '16', a 0..255 index for '256', or the
 * RGB value itself for 'true'. Backgrounds at '16' never exceed 7 (no iCE).
 */
export function quantize(v: number, depth: string, isBg: boolean): number {
  if (!isRgb(v)) return isBg ? (v & 7) : (v & 15);
  if (depth === 'true') return v;
  const key = depth + (isBg ? 'b' : 'f') + v;
  const hit = qCache[key];
  if (hit !== undefined) return hit;
  const c = toRGB(v);
  const out = depth === '256' ? nearest256(c) : nearest16(c, isBg ? 8 : 16);
  qCache[key] = out;
  return out;
}
