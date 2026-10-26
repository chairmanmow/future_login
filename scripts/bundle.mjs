// tsc lowers to ES5 into build/; esbuild links build/ into the single files the
// BBS load()s. target:'es5' is a tripwire: anything post-ES5 fails here rather
// than as a syntax error on the BBS.
import { build } from 'esbuild';

const common = {
  bundle: true,
  format: 'iife',
  target: 'es5',
  platform: 'neutral',
  mainFields: ['main'],
  logLevel: 'info',
};

await build({ ...common, entryPoints: ['build/entry.js'], outfile: 'dist/login.js' });
await build({ ...common, entryPoints: ['build/smoke.js'], outfile: 'dist/smoke.js' });
