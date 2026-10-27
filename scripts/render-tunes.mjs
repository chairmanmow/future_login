// Render every tune in src/audio/tunes.ts to sounds/<view>/loop.wav, the same
// clip the BBS would synthesize when the file is missing, so the file is there
// to cache and the runtime never has to. Usage: node scripts/render-tunes.mjs
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const tmp = join(tmpdir(), 'fl-render-tunes.cjs');
await build({
  stdin: { contents: "export { TUNES, tuneWav } from './src/audio/tunes'; export { createViews } from './src/views/all';", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, format: 'cjs', platform: 'node', outfile: tmp, logLevel: 'warning',
});
const { TUNES, tuneWav, createViews } = createRequire(import.meta.url)(tmp);
let seed = 7;
const rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
for (const v of createViews()) {
  const tune = v.ambient && TUNES[v.ambient];
  if (!tune) continue;
  const wav = tuneWav(tune, rng);
  mkdirSync(join('sounds', v.id), { recursive: true });
  writeFileSync(join('sounds', v.id, 'loop.wav'), Buffer.from(wav, 'latin1'));
  console.log(v.id + ': ' + v.ambient + ' ' + ((wav.length - 44) / 11025).toFixed(1) + ' s, ' + wav.length + ' bytes');
}
