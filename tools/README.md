# Link-rate probes for the login screen

`linkprobe.py DURATION OUT.bin "SEC:KEY,..." [READ_BYTES_PER_SEC] [cpr|nocpr] [DRAIN_AT_SEC]`
connects to telnet 127.0.0.1:23, answers the ANSI cursor-position query (unless `nocpr`),
optionally reads at a capped rate to emulate a slow link, sends keys at the given seconds,
and writes per-second byte counts to OUT.bin.log and stream offsets to OUT.bin.off.

`analyze_stream.py OUT.bin [START_OFFSET]` breaks the captured stream down by escape type and screen row.

Baseline 2026-10-10 (before any fix): idle login menu 15 KB/s, 83% of it the row-4 header gradient.

## 2026-10-10 fix pass (see future-login.js "Link tiers")
Fresh baseline before fixes: ~23 KB/s idle (54% header row, rest canvas). A 5.6 KB/s reader leaves the
server send queue under 600 B, so backpressure is invisible; the module now times a cursor-position
round trip (console.getxy) and picks a tier: full / lite / static.

Results after the fix (local telnet, 16 s probes, average of seconds 7-15):
- fast link, full tier, random effect: ~11.5 KB/s; header scroll 8 fps = 1.1 KB/s, shine ~90 B/s, static 0
- 5.6 KB/s reader (56k): opening art+frames drain by 8 s, then lite tier ~100-250 B/s (probe included)
- 1.0 KB/s reader (9600): first probe times out behind the art backlog -> static, 0 B/s idle
- keyed run (arrows, L, alias, Enter, Esc, X) works with probes interleaved; idle_only pause visible

Per-effect cost at full tier, 4 fps, header static (bytes/s) after the canvas-clear fix:
tvstatic 12870, matrix(sparse 4) 1930, life 10933, starfield(192 stars) 6824, fireflies 466,
sine_wave 4541, comet_trails 778, plasma 8712, fireworks 708, aurora 9951, fire_smoke 4011,
ocean_ripple 11235, lissajous 412, lightning 292, tunnel 9707, figlet_message 3960, avatars 4473.
Lite tier, 2 fps, shine header: starfield star_count 12 = 295, fireflies firefly_count 5 = 138,
comet_trails comet_count 2 = 204, lightning 157, matrix sparse 8 = 523, avatars max_entities 3 = 1122,
figlet 3043. The ini lite set is starfield,fireflies,comet_trails,lightning with those overrides.

Why effects were ~10 KB/s before: Frame.clear() -> display.invalidate() resends all 1920 cells, and
starfield/fireflies/comets clear every tick. The canvas frame's clear is now a data-only clear.
Sweep recipe: force link_tier + header_mode + animations.random=false + animations.start=<name> in the
ini (restore afterwards), run linkprobe 16 s, average seconds 7-15 of the .log.
Backups of the pre-fix files: future-login.js.bak-20261010, future-login.ini.bak-20261010.
