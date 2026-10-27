#!/usr/bin/env python3
"""Fetch CC0 recordings from Freesound for each view and convert them into
sounds/<view>/intro.wav and loop.wav. Only sounds published under Creative
Commons 0 are considered (the search is filtered on the license), so nothing
here needs attribution; sounds/SOURCES.md records where each one came from.

Usage: python3 -I scripts/fetch-sounds.py [view ...]
Needs: ffmpeg on PATH, internet. Re-running replaces the files.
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
                   'loop':  (('electric hum', 'hum', 'fluorescent'), 3, 120, 10.0, 11025, ('music', 'song', 'vocal'))},
    'coldstart':  {'intro': (('computer boot', 'pc startup', 'power on computer'), 1.5, 30, 5.0, 16000, ('music', 'song', 'windows', 'mac', 'voice')),
                   'loop':  (('computer fan', 'fan noise', 'pc fan'), 4, 300, 10.0, 11025, ('music',))},
    'doorman':    {'intro': (('door creak', 'heavy door', 'wooden door open'), 1, 12, 4.0, 16000, ('music',)),
                   'loop':  (('city night', 'city ambience', 'street ambience'), 8, 600, 12.0, 11025, ('music', 'song'))},
    'departures': {'intro': (('split flap', 'flip board', 'solari'), 1, 30, 4.0, 16000, ('music',)),
                   'loop':  (('airport', 'train station ambience', 'terminal ambience'), 8, 600, 12.0, 11025, ('music', 'song', 'announcement'))},
    'vault':      {'intro': (('vault', 'safe door', 'metal door heavy'), 1, 20, 5.0, 16000, ('music',)),
                   'loop':  (('dark drone', 'drone ambient', 'low drone'), 5, 300, 10.0, 11025, ('music', 'song', 'melody'))},
    'tuner':      {'intro': (('radio tuning', 'tuning dial', 'radio scan'), 1, 30, 4.0, 16000, ('music',)),
                   'loop':  (('radio static', 'static noise', 'white noise radio'), 3, 120, 8.0, 11025, ('music',))},
    'arcade':     {'intro': (('coin insert', 'arcade coin', 'coin drop'), 0.4, 8, 2.5, 16000, ('music',)),
                   'loop':  (('arcade', 'arcade ambience', 'game room'), 8, 600, 12.0, 11025, ('music', 'song'))},
    'stack':      {'intro': (('power on', 'relay click', 'switch on hum'), 0.8, 15, 4.0, 16000, ('music', 'windows', 'mac', 'voice')),
                   'loop':  (('server room', 'data center', 'computer room'), 5, 600, 10.0, 11025, ('music',))},
    'orbit':      {'intro': (('rocket launch', 'rocket', 'launch rumble'), 2, 90, 6.0, 16000, ('music', 'song')),
                   'loop':  (('space ambience', 'spaceship ambience', 'space drone'), 5, 600, 12.0, 11025, ('music', 'song', 'melody'))},
    'pond':       {'intro': (('splash', 'water splash', 'plop'), 0.4, 8, 2.5, 16000, ('music',)),
                   'loop':  (('pond', 'frogs crickets', 'night pond'), 8, 600, 12.0, 11025, ('music',))},
    'neon':       {'intro': (('neon', 'neon buzz', 'fluorescent flicker'), 1, 20, 4.0, 16000, ('music',)),
                   'loop':  (('rain loop', 'rain', 'rain on roof'), 8, 600, 12.0, 11025, ('music', 'song', 'thunder'))},
}

PAUSE = 8.0   # seconds between requests: freesound answers 429 to anything faster
LAST = [0.0]


def polite():
    wait = LAST[0] + PAUSE - time.time()
    if wait > 0:
        time.sleep(wait)
    LAST[0] = time.time()


PLAYER_RE = re.compile(r'<div class="bw-player"([^>]*)>')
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
                'mp3': a['mp3'],
            })
        except (KeyError, ValueError):
            continue
    return out


def pick(cands, lo, hi, avoid):
    ok = [c for c in cands if lo <= c['dur'] <= hi and not any(w in c['title'].lower() for w in avoid)]
    ok.sort(key=lambda c: -c['downloads'])
    return ok[0] if ok else None


def convert(src, dst, seconds, rate, loop):
    fade = 0.4 if loop else 0.25
    af = 'loudnorm=I=-18:TP=-2:LRA=11,afade=t=in:d=%.2f,afade=t=out:st=%.2f:d=%.2f' % (fade, seconds - fade, fade)
    cmd = ['ffmpeg', '-v', 'error', '-y', '-i', src, '-t', str(seconds), '-ac', '1', '-ar', str(rate), '-af', af, '-acodec', 'pcm_u8', dst]
    subprocess.run(cmd, check=True)


def main(views):
    sources = []
    for view in views:
        for role, (queries, lo, hi, seconds, rate, avoid) in WANT[view].items():
            c = None
            for query in queries:
                try:
                    cands = search(query)
                except Exception as e:
                    print('%s/%s: search "%s" failed: %s' % (view, role, query, e)); continue
                c = pick(cands, lo, hi, avoid)
                if c:
                    break
                print('%s/%s: nothing suitable for "%s" (%d results)' % (view, role, query, len(cands)))
            if not c:
                continue
            hq = c['mp3'].replace('-lq.mp3', '-hq.mp3')
            tmp = '/tmp/fl-sound-%d.mp3' % c['id']
            try:
                open(tmp, 'wb').write(fetch(hq, binary=True))
            except Exception:
                open(tmp, 'wb').write(fetch(c['mp3'], binary=True))
            os.makedirs(os.path.join(OUT, view), exist_ok=True)
            dst = os.path.join(OUT, view, role + '.wav')
            convert(tmp, dst, min(seconds, c['dur']), rate, role == 'loop')
            os.unlink(tmp)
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
    views = sys.argv[1:] or list(WANT.keys())
    main(views)
