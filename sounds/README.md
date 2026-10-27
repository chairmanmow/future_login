# Sound files

Drop real recordings here and the login plays them instead of its synthesized
sketches. Nothing is required; every view works with no files at all.

`python3 -I scripts/fetch-sounds.py [view ...]` fills this folder with
Creative Commons 0 recordings from freesound.org (searches filtered on the
license, so nothing needs attribution) and lists each one in `SOURCES.md`.
Replace any of them by hand; the script only overwrites what it fetches.

```
sounds/<view>/intro.wav     the startup effect, once the art has melted away
sounds/<view>/loop.wav      the bed that loops under the view (make it seamless)
sounds/<view>/<event>.wav   a sound for one event, overriding the tones
sounds/common/<event>.wav   the same, for every view that has no file of its own
```

`.wav`, `.ogg`, `.flac` and `.mp3` are accepted; when several exist the first
in that order wins. The terminal decodes whatever libsndfile reads, but the
iTerm2 proxy only decodes WAV, so WAV is the safe choice. Keep files small:
they go over the caller's link once and then live in the terminal's cache
across calls. Mono 8-bit 22 kHz is plenty for an effect, 11 kHz for a bed:

```
ffmpeg -i in.wav -ac 1 -ar 22050 -acodec pcm_u8 sounds/classic/intro.wav
ffmpeg -i in.wav -ac 1 -ar 11025 -acodec pcm_u8 sounds/classic/loop.wav
```

A file bigger than 100 KB is skipped on the lite link tier (1.5 MB on full), so
a lite caller gets the intro and a synthesized bed rather than a 130 KB loop.

Events: `key back found notfound badpass locked success panel panelclose
invalid accepted sent new`.

## What each view is after

| view | id | intro | loop |
|---|---|---|---|
| Classic | `classic` | modem dial and handshake | line hum, faint crackle |
| Cold Start | `coldstart` | fans spin up, disk seeks, POST beep | case fans, disk ticks |
| Doorman | `doorman` | a heavy door creaks open and thuds | city at night, traffic, a far horn |
| Departures | `departures` | the split-flap board cascades, PA chime | a murmuring concourse, flap clatter |
| Vault | `vault` | wheel spins, bolts retract, the door swings | sub-bass drone, a slow mechanical tick |
| Tuner | `tuner` | static with a whistle sweeping onto a station | between-station static, a station bleeding in |
| High Score | `arcade` | coin drop, rattle, credit bleep | cabinet hum, crowd, distant bleeps |
| Stack | `stack` | relay, fans ramp, disk spin-up, ready beep | machine room, relays, a two-tone cycle |
| Orbit | `orbit` | a rumble swells, telemetry chirps | beating drones, telemetry pings |
| Pond | `pond` | a splash, then drips | moving water, drips, crickets |
| Neon Rain | `neon` | the sign stutters on and buzzes | rain, neon buzz, distant thunder |
