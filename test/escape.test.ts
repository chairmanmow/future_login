import { describe, it, expect } from 'vitest';
import { swallowSequence } from '../src/runtime/escape';

function feeder(s: string) { let i = 0; return () => (i < s.length ? s.charAt(i++) : ''); }

describe('late terminal replies', () => {
  it('a bare Esc is delivered as the key', () => {
    expect(swallowSequence(feeder(''))).toBe('');
  });
  it('swallows a CSI reply and stops at its final byte', () => {
    const read = feeder('[=67;84;101;114;109;1;332cXY');
    expect(swallowSequence(read)).toBe('\x1b[=67;84;101;114;109;1;332c');
    expect(read()).toBe('X');
  });
  it('swallows DCS and APC replies through their terminator', () => {
    const read = feeder('P1$r0;38;2;1;2;3m\x1b\\next');
    expect(swallowSequence(read)).toBe('\x1bP1$r0;38;2;1;2;3m\x1b\\');
    expect(read()).toBe('n');
    expect(swallowSequence(feeder('_3DS:Ver;0;4\x1b\\'))).toBe('\x1b_3DS:Ver;0;4\x1b\\');
    expect(swallowSequence(feeder(']11;rgb:00/00/00\x07'))).toBe('\x1b]11;rgb:00/00/00\x07');
  });
  it('an audio notify is a CSI reply too', () => {
    expect(swallowSequence(feeder('[=7;2;0n'))).toBe('\x1b[=7;2;0n');
  });
});
