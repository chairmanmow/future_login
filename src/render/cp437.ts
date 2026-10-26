/**
 * CP437 glyphs by name. Views use these, never Unicode: the writer sends one
 * byte per cell and the terminal reads it as CP437.
 */
export const FULL = '\xdb';
export const UPPER = '\xdf';
export const LOWER = '\xdc';
export const LEFT = '\xdd';
export const RIGHT = '\xde';
export const SHADE_L = '\xb0';
export const SHADE_M = '\xb1';
export const SHADE_D = '\xb2';
export const DOT = '\xfa';
export const BULLET = '\xf9';
export const SQUARE = '\xfe';
export const TRI_UP = '\x1e';
export const TRI_DOWN = '\x1f';
export const TRI_RIGHT = '\x10';
export const TRI_LEFT = '\x11';
export const ARROW_UP = '\x18';
export const ARROW_DOWN = '\x19';
export const H_LINE = '\xc4';
export const V_LINE = '\xb3';
export const H_DOUBLE = '\xcd';
export const V_DOUBLE = '\xba';
export const T_LEFT_D = '\xcc';   // left tee, double
export const T_RIGHT_D = '\xb9';  // right tee, double
export const BL_D = '\xc8';
export const BR_D = '\xbc';
export const TL_D = '\xc9';
export const TR_D = '\xbb';
export const BOX_SINGLE = '\xda\xbf\xc0\xd9\xc4\xb3';
export const BOX_DOUBLE = '\xc9\xbb\xc8\xbc\xcd\xba';
export const SHADES = [SHADE_L, SHADE_M, SHADE_D, DOT];
