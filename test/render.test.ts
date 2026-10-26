import { describe, it, expect } from 'vitest';
import { Grid } from '../src/render/grid';
import { Writer } from '../src/render/writer';
import { rgb, quantize, nearest256, mix } from '../src/render/palette';
import { deIce, parseAnsi, parseBin, readSauce } from '../src/render/art';

function sink() { const out: string[] = []; return { out, write: (s: string) => { out.push(s); } }; }

describe('writer', () => {
  it('sends only changed cells and never the bottom-right one', () => {
    const s = sink(); const w = new Writer(s); const g = new Grid(80, 24);
    g.text(0, 0, 'hi', 15, 0);
    g.put(79, 23, 'X', 15, 0);
    w.flush(g, null);
    const first = s.out.join('');
    expect(first).toContain('hi');
    expect(first).not.toContain('X');
    s.out.length = 0;
    w.flush(g, null);
    expect(s.out.join('')).toBe('');
    g.put(1, 0, 'o', 15, 0);
    w.flush(g, null);
    expect(s.out.join('')).toContain('\x1b[1;2H');
  });
  it('clamps backgrounds to 0-7 at 16 colors and never emits a bright bg', () => {
    const s = sink(); const w = new Writer(s); const g = new Grid(80, 24);
    g.put(0, 0, 'a', 15, 12);
    g.put(1, 0, 'b', 15, rgb(255, 255, 0));
    w.flush(g, null);
    const out = s.out.join('');
    expect(out).toContain('\x1b[0;1;37;41m');
    expect(out).not.toMatch(/;4[89]m/);
  });
  it('encodes truecolor and 256', () => {
    const s = sink(); const w = new Writer(s); w.depth = 'true'; const g = new Grid(80, 24);
    g.put(0, 0, 'a', rgb(10, 20, 30), rgb(1, 2, 3));
    w.flush(g, null);
    expect(s.out.join('')).toContain('38;2;10;20;30;48;2;1;2;3m');
    const s2 = sink(); const w2 = new Writer(s2); w2.depth = '256';
    w2.flush(g, null);
    expect(s2.out.join('')).toMatch(/38;5;\d+;48;5;\d+m/);
  });
  it('emits a layer switch only when layers are enabled', () => {
    const s = sink(); const w = new Writer(s); const g = new Grid(80, 24);
    g.curLayer = 3; g.put(0, 0, 'a', 15, 0);
    w.flush(g, null);
    expect(s.out.join('')).not.toContain('[=3z');
    const s2 = sink(); const w2 = new Writer(s2); w2.layersEnabled = true;
    w2.flush(g, null);
    expect(s2.out.join('')).toContain('\x1b[=3z');
  });
  it('replaces an escape byte in a cell', () => {
    const s = sink(); const w = new Writer(s); const g = new Grid(80, 24);
    g.put(0, 0, '\x1b', 15, 0);
    w.flush(g, null);
    expect(s.out.join('')).toContain('?');
  });
});

describe('palette', () => {
  it('quantizes to the nearest palette entry', () => {
    expect(quantize(rgb(250, 250, 250), '16', false)).toBe(15);
    expect(quantize(rgb(250, 250, 250), '16', true)).toBe(7);
    expect(quantize(rgb(0, 0, 160), '16', false)).toBe(1);
    expect(nearest256([0, 0, 0])).toBe(16);
    expect(nearest256([255, 255, 255])).toBe(231);
    expect(nearest256([128, 128, 128])).toBeGreaterThanOrEqual(232);
    expect(mix(rgb(0, 0, 0), rgb(255, 255, 255), 0.5)).toBe(rgb(127.5, 127.5, 127.5));
  });
});

describe('art', () => {
  it('removes iCE the way Moebius does', () => {
    expect(deIce(32, 7, 12)).toEqual({ code: 219, fg: 12, bg: 0 });
    expect(deIce(176, 1, 12)).toEqual({ code: 178, fg: 12, bg: 1 });
    expect(deIce(65, 15, 9)).toEqual({ code: 65, fg: 15, bg: 1 });
    expect(deIce(65, 15, 3)).toEqual({ code: 65, fg: 15, bg: 3 });
  });
  it('parses ANSI with colors, positioning and blink-as-iCE', () => {
    const g = parseAnsi('\x1b[1;31mA\x1b[0m\x1b[5;44m \x1b[3;5HZ', 80, 10);
    expect(g.cell(0, 0)).toMatchObject({ ch: 'A', fg: 12, bg: 0 });
    // blink + blue bg = bright blue bg; a space becomes a full block in that color
    expect(g.cell(1, 0)).toMatchObject({ ch: '\xdb', fg: 9, bg: 0 });
    expect(g.cell(4, 2).ch).toBe('Z');
  });
  it('reads SAUCE and strips it', () => {
    const body = 'AB';
    let sauce = 'SAUCE00' + new Array(128 - 7 + 1).join('\0');
    const arr = sauce.split('');
    arr[94] = String.fromCharCode(1); arr[96] = String.fromCharCode(80); arr[98] = String.fromCharCode(5); arr[105] = String.fromCharCode(1);
    sauce = arr.join('');
    const s = readSauce(body + '\x1a' + sauce);
    expect(s).toMatchObject({ cols: 80, rows: 5, ice: true, dataEnd: 2 });
  });
  it('parses bin cells', () => {
    const g = parseBin('A' + String.fromCharCode(0x1f) + 'B' + String.fromCharCode(0x9f), 2);
    expect(g.cell(0, 0)).toMatchObject({ ch: 'A', fg: 15, bg: 1 });
    expect(g.cell(1, 0)).toMatchObject({ ch: 'B', fg: 15, bg: 1 });
  });
});
