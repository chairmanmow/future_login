# Future Login

The FUTURELAND login screen. One login core with the help a lost caller
needs built in, and a set of views the screen rotates through so no two
calls look the same.

## What a caller gets

- A logon ANSI, held until a key. A letter typed at the art carries into the
  name field.
- One of nineteen views: Classic, Cold Start, Doorman, Departures, Vault,
  Tuner, High Score, Stack, Orbit, Pond, Neon Rain, Lighthouse, Switchboard,
  Marquee, Platform, Darkroom, Campfire, Storm, Newsroom. Picked at random by
  weight, filtered by the caller's link speed and screen size, never the one
  this address saw last.
- The same way out on every view: a choice bar (Sign in, New here, Can't get
  in, What's this?, Hang up, Mute when sound works, and the sysop badge that
  doubles as "message the sysop") plus the web and SSH address.
- Help that does something: typo suggestions for a name, an email instead of
  a name, password hints that escalate into the help panel, a reset by a
  one-time emailed code, a plain "no email on file, message the sysop" path,
  a sysop message form that needs no account, and a help panel that opens by
  itself only for a caller who has touched nothing for a while.
- A caller idle for a minute gets another view, startup sound and bed
  included, with whatever they had typed left in place; it keeps rotating
  while they stay idle (`rotate_seconds`, 0 turns it off).
- Signup is one way out of this screen, so every route to it but a typed
  `new` asks first.
- `new` at the name prompt goes straight to signup, before any lookup.
- Esc is always back. It never hangs up.
- Mouse: every bar item, badge, panel choice and field is clickable.
- Adapts to the terminal: measured link speed picks a full, lite or static
  tier; color depth is probed (truecolor, 256 or 16: the terminal's own
  answers, then the terminal type it negotiated, so a Mac Terminal declared
  as xterm-256color gets 256 and one declared as vt100 gets 16) and views
  are authored in truecolor and quantized on the way out; the screen size is probed and
  re-probed, and views center themselves on bigger terminals; sound plays
  through the terminal's APC audio when it answers the probe; on the 3dBBS
  client the views separate into depth layers.
- Sound per view: a startup effect once the art melts away (a modem
  handshake for Classic, a doorbell for Doorman, thunder for Storm...) and
  something that loops under the view: a chip tune for most (the Tetris
  tune in the arcade, a waltz on the Classic terminal, elevator bossa for the
  Doorman, Grieg in the Vault, the Blue Danube in Orbit), a recording where
  the place has its own sound (the departures hall, rain on the neon, the
  pond, the campfire, the storm). Files live in `sounds/<view>/` (see the
  README there), tunes are rendered from `src/audio/tunes.ts` by
  `npm run tunes`, everything is cached in the terminal across calls, and a
  view with no file synthesizes the same thing on the spot.
- No bright backgrounds, ever. Art that uses them is converted on load.

## Layout

```
src/entry.ts        what mods/login.js loads; the only file that knows the BBS exists
src/app.ts          the session: art, probes, selection, the loop, the handoff
src/config.ts       future-login.ini
src/core/           the login core: rules, help panels, reset codes, sysop mail
src/chrome/         the hint row, the bar, the panels, the hotspots
src/views/          one file per view; base.ts composes an 80x23 scene over a backdrop
src/render/         cell grid, diff writer, palette quantization, art loader, CP437 glyphs
src/probe/          terminal size, color depth and sixel, 3dBBS depth
src/audio/          APC audio: detection, synth tones, generated ambient loops
src/select/         the view selector
src/runtime/        the interfaces, the fake for tests, the Synchronet adapter
src/testing/        the callers every view has to serve
test/               vitest
dist/login.js       the bundle; dist/smoke.js runs the callers on the BBS engine
```

Everything above `runtime/` runs without a BBS. The views never read input
or the terminal: they draw the core's state into a grid and react to its
events. The writer sends only the cells that changed.

## Working on it

```
npm install
npm run check      # typecheck, vitest, build, then the smoke run under jsexec
npm run build      # dist/login.js and dist/smoke.js
jsexec scripts/jsexec-stub.js   # a stubbed session through the real adapter
```

The engine is ES5. `tsconfig.json` keeps the type checker on the ES5 lib and
the bundler refuses anything newer, so a build that passes will load.

Settings live in `future-login.ini`; every key has a default. Typing the
`sysop_secret` at the name prompt turns on the test keys: `[` `]` cycle views,
`{` `}` cycle link tiers, `\` cycles color depth, `=` prints the probe
readout.

`mods/login.js` loads `dist/login.js` and runs the previous module
(`future-login.js`) if the bundle fails to load. The bundle does the same if
it crashes before a caller is signed in.
