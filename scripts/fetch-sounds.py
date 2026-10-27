#!/usr/bin/env python3
"""Fetch CC0 recordings from Freesound for each view and convert them into
sounds/<view>/intro.wav and loop.wav. Only sounds published under Creative
Commons 0 are considered (the search is filtered on the license), so nothing
here needs attribution; sounds/SOURCES.md records where each one came from.

Usage: python3 -I scripts/fetch-sounds.py [-f] [view ...]
Needs: ffmpeg on PATH, internet. A file that already exists is kept unless -f.
Only the views whose bed is a recording have a 'loop' entry; the others loop a
tune rendered by scripts/render-tunes.mjs.
"""
import html
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'sounds')
UA = 'Mozilla/5.0 (X11; Linux x86_64) future-login sound fetch (sysop tool)'

# role: (queries tried in order, min seconds, max seconds, output seconds, sample rate, title words to avoid)
WANT = {
    'classic':    {'intro': (('modem handshake', 'modem', 'dial up'), 4, 60, 6.0, 16000, ('generative', 'synth', 'loop', 'music')),
                   'loop':  (('crt monitor hum', 'crt hum', 'monitor whine'), 3, 120, 8.0, 22050, ('music', 'song', 'vocal'))},
    'coldstart':  {'intro': (('computer boot', 'pc startup', 'power on computer'), 1.5, 30, 5.0, 16000, ('music', 'song', 'windows', 'mac', 'voice'))},
    'doorman':    {'intro': (('doorbell', 'door bell ding dong', 'doorbell ring'), 0.5, 12, 4.0, 16000, ('music', 'song'))},
    'departures': {'intro': (('split flap', 'flip board', 'solari'), 1, 30, 4.0, 16000, ('music',)),
                   'loop':  (('airport', 'train station ambience', 'terminal ambience'), 8, 600, 12.0, 11025, ('music', 'song', 'announcement'))},
    'vault':      {'intro': (('vault', 'safe door', 'metal door heavy'), 1, 20, 5.0, 16000, ('music',))},
    'tuner':      {'intro': (('radio tuning', 'tuning dial', 'radio scan'), 1, 30, 4.0, 16000, ('music',))},
    'arcade':     {'intro': (('coin insert', 'arcade coin', 'coin drop'), 0.4, 8, 2.5, 16000, ('music',))},
    'stack':      {'intro': (('power on', 'relay click', 'switch on hum'), 0.8, 15, 4.0, 16000, ('music', 'windows', 'mac', 'voice'))},
    'orbit':      {'intro': (('rocket launch', 'rocket', 'launch rumble'), 2, 90, 6.0, 16000, ('music', 'song'))},
    'pond':       {'intro': (('splash', 'water splash', 'plop'), 0.4, 8, 2.5, 16000, ('music',)),
                   'loop':  (('pond', 'frogs crickets', 'night pond'), 8, 600, 12.0, 11025, ('music',))},
    'neon':       {'intro': (('neon', 'neon buzz', 'fluorescent flicker'), 1, 20, 4.0, 16000, ('music',)),
                   'loop':  (('rain loop', 'rain', 'rain on roof'), 8, 600, 12.0, 11025, ('music', 'song', 'thunder'))},
    'lighthouse': {'intro': (('foghorn', 'fog horn', 'ship horn'), 1, 15, 5.0, 16000, ('music', 'synth'))},
    'switchboard': {'intro': (('rotary dial', 'rotary phone dial', 'telephone dial'), 1, 20, 5.0, 16000, ('music',))},
    'marquee':    {'intro': (('film projector start', 'film projector', 'projector'), 1, 30, 5.0, 16000, ('music', 'song'))},
    'platform':   {'intro': (('subway chime', 'train door chime', 'metro chime'), 0.5, 15, 4.0, 16000, ('music',))},
    'darkroom':   {'intro': (('camera shutter', 'shutter click', 'slr shutter'), 0.2, 6, 2.0, 16000, ('music',))},
    'campfire':   {'intro': (('match strike', 'match light', 'striking match'), 0.3, 8, 3.0, 16000, ('music',)),
                   'loop':  (('campfire', 'fire crackling', 'crackling fire'), 8, 600, 12.0, 11025, ('music', 'song'))},
    'storm':      {'intro': (('thunder clap', 'thunder', 'thunder crack'), 1, 30, 6.0, 16000, ('music', 'song', 'synth')),
                   'loop':  (('rain wind', 'storm wind rain', 'heavy rain'), 8, 600, 12.0, 11025, ('music', 'song'))},
    'newsroom':   {'intro': (('typewriter bell', 'typewriter carriage return', 'typewriter ding'), 0.3, 10, 3.0, 16000, ('music',))},
}

# hand-picked sound ids where the search's top result was off the mark
PICK = {
    ('classic', 'intro'): 188828,      # modem_dial.wav by 0ktober: the dial and handshake
    ('departures', 'intro'): 244583,   # A320 tritone chime by nachosose: the boarding chime
    ('stack', 'intro'): 500246,        # Server Startup by Janosch-JR
    ('stack', 'loop'): 429188,         # Electrical server room by OSFX
    ('switchboard', 'intro'): 610190,  # Phone: Rotary Dial by BennettFilmTeacher (the search's top hit was an intercept message)
    ('classic', 'loop'): 693863,       # CRT TV Whine by Fission9: the light whine of a monitor, not a transformer buzz
}

LOOP_X = 1.5   # seconds of the tail crossfaded into the head so a loop has no seam

PAUSE = 8.0   # seconds between requests: freesound answers 429 to anything faster
LAST = [0.0]


def polite():
    wait = LAST[0] + PAUSE - time.time()
    if wait > 0:
        time.sleep(wait)
    LAST[0] = time.time()


PLAYER_RE = re.compile(r'<div\s+class="bw-player"([^>]*)>')
ATTR_RE = re.compile(r'data-([a-z-]+)="([^"]*)"')


def fetch(url, binary=False):
    for attempt in range(4):
        polite()
        req = urllib.request.Request(url, headers={'User-Agent': UA})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            return data if binary else data.decode('utf-8', 'replace')
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 3:
                raise
            time.sleep(60 * (attempt + 1))


def search(query):
    q = urllib.parse.urlencode({'q': query, 'f': 'license:"Creative Commons 0"', 's': 'score desc'})
    page = fetch('https://freesound.org/search/?' + q)
    out = []
    for m in PLAYER_RE.finditer(page):
        a = {k: html.unescape(v) for k, v in ATTR_RE.findall(m.group(1))}
        try:
            out.append({
                'id': int(a['sound-id']), 'user': a['username'], 'uid': int(a['user-id']),
                'title': a['title'], 'dur': float(a['duration']), 'downloads': int(a.get('num-downloads', '0') or 0),
                'preview': a.get('mp3') or a['ogg'],
            })
        except (KeyError, ValueError):
            continue
    return out


def sound(sid):
    """One sound by id, from its own page (any username in the URL redirects)."""
    page = fetch('https://freesound.org/s/%d/' % sid)
    for m in PLAYER_RE.finditer(page):
        a = {k: html.unescape(v) for k, v in ATTR_RE.findall(m.group(1))}
        if a.get('sound-id') == str(sid):
            # the sound page's player carries no username; the canonical link does
            link = re.search(r'/people/([^/"]+)/sounds/%d/' % sid, page)
            return {'id': sid, 'user': a.get('username') or (link.group(1) if link else '?'), 'uid': int(a['user-id']), 'title': a['title'], 'dur': float(a['duration']),
                    'downloads': int(a.get('num-downloads', '0') or 0), 'preview': a.get('mp3') or a['ogg']}
    return None


def pick(cands, lo, hi, avoid):
    ok = [c for c in cands if lo <= c['dur'] <= hi and not any(w in c['title'].lower() for w in avoid)]
    ok.sort(key=lambda c: -c['downloads'])
    return ok[0] if ok else None


def convert(src, dst, seconds, rate, loop):
    norm = 'loudnorm=I=-18:TP=-2:LRA=11'
    if loop:
        # body = [X, L], then the tail [L, L+X] fading out under the head [0, X] fading in: the seam
        L, X = seconds, LOOP_X
        fc = ('[0:a]aformat=channel_layouts=mono,{norm},asplit=3[s0][s1][s2];'
              '[s0]atrim=start={X}:end={L},asetpts=PTS-STARTPTS[body];'
              '[s1]atrim=start={L}:end={LX},asetpts=PTS-STARTPTS,afade=t=out:d={X}[tail];'
              '[s2]atrim=start=0:end={X},asetpts=PTS-STARTPTS,afade=t=in:d={X}[head];'
              '[tail][head]amix=inputs=2:normalize=0[seam];[body][seam]concat=n=2:v=0:a=1[out]').format(norm=norm, X=X, L=L, LX=L + X)
        cmd = ['ffmpeg', '-v', 'error', '-y', '-i', src, '-filter_complex', fc, '-map', '[out]', '-ar', str(rate), '-acodec', 'pcm_u8', dst]
    else:
        fade = 0.25
        af = '%s,afade=t=in:d=%.2f,afade=t=out:st=%.2f:d=%.2f' % (norm, fade, seconds - fade, fade)
        cmd = ['ffmpeg', '-v', 'error', '-y', '-i', src, '-t', str(seconds), '-ac', '1', '-ar', str(rate), '-af', af, '-acodec', 'pcm_u8', dst]
    subprocess.run(cmd, check=True)


def main(views, force=False):
    sources = []
    for view in views:
        for role, (queries, lo, hi, seconds, rate, avoid) in WANT[view].items():
            dst = os.path.join(OUT, view, role + '.wav')
            if os.path.exists(dst) and not force:
                print('%s/%s: kept' % (view, role)); continue
            c = None
            if (view, role) in PICK:
                try:
                    c = sound(PICK[(view, role)])
                except Exception as e:
                    print('%s/%s: picked sound %d failed: %s' % (view, role, PICK[(view, role)], e))
            cands = [c] if c else []
            for query in ([] if c else queries):
                try:
                    found = search(query)
                except Exception as e:
                    print('%s/%s: search "%s" failed: %s' % (view, role, query, e)); continue
                ok = [x for x in found if lo <= x['dur'] <= hi and not any(w in x['title'].lower() for w in avoid)]
                ok.sort(key=lambda x: -x['downloads'])
                if ok:
                    cands = ok[:3]; break
                print('%s/%s: nothing suitable for "%s" (%d results)' % (view, role, query, len(found)))
            c = None
            for cand in cands:
                # a preview that ffmpeg cannot read (truncated, odd codec) falls through to the next pick
                ext = cand['preview'][cand['preview'].rfind('.'):]
                hq = cand['preview'].replace('-lq' + ext, '-hq' + ext)
                tmp = '/tmp/fl-sound-%d%s' % (cand['id'], ext)
                try:
                    try:
                        open(tmp, 'wb').write(fetch(hq, binary=True))
                    except Exception:
                        open(tmp, 'wb').write(fetch(cand['preview'], binary=True))
                    os.makedirs(os.path.join(OUT, view), exist_ok=True)
                    want = min(seconds, max(2.0, cand['dur'] - LOOP_X - 0.1)) if role == 'loop' else min(seconds, cand['dur'])
                    convert(tmp, dst, want, rate, role == 'loop')
                except Exception as e:
                    print('%s/%s: "%s" unusable: %s' % (view, role, cand['title'], e)); continue
                finally:
                    if os.path.exists(tmp): os.unlink(tmp)
                c = cand; break
            if not c:
                continue
            url = 'https://freesound.org/people/%s/sounds/%d/' % (c['user'], c['id'])
            sources.append((view, role, c['title'], c['user'], url, c['dur']))
            print('%s/%s: "%s" by %s (%.1fs, %d downloads) -> %s (%d bytes)' % (view, role, c['title'], c['user'], c['dur'], c['downloads'], dst, os.path.getsize(dst)))
    if sources:
        path = os.path.join(OUT, 'SOURCES.md')
        old = open(path).read() if os.path.exists(path) else '# Where the sound files came from\n\nAll Creative Commons 0 (public domain dedication) from freesound.org, trimmed and converted by scripts/fetch-sounds.py.\n\n| file | sound | by | source |\n|---|---|---|---|\n'
        lines = old.rstrip('\n').split('\n')
        keep = [l for l in lines if not any(l.startswith('| %s/%s.wav' % (v, r)) for v, r, *_ in sources)]
        for v, r, title, user, url, dur in sources:
            keep.append('| %s/%s.wav | %s (%.0fs) | %s | %s |' % (v, r, title.replace('|', '/'), dur, user, url))
        open(path, 'w').write('\n'.join(keep) + '\n')


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != '-f']
    main(args or list(WANT.keys()), force='-f' in sys.argv)
