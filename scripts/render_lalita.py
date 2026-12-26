"""Vāgdhenu recitation of the whole Lalitā Sahasranāmam, voice only: Dhyānam, 182 ślokas and the last couplet.

  ~/vagdhenu/.venv/bin/python -u scripts/render_lalita.py            render, then write Archive/review/ to listen to
  ~/vagdhenu/.venv/bin/python -u scripts/render_lalita.py --ready    make a recording of the ślokas finished so far, from the first
  ~/vagdhenu/.venv/bin/python -u scripts/render_lalita.py --use      put the recording in Archive/review into the app

Dry passages stay in Archive/dry/lalita and are reused, so it can be stopped and run again.
Nothing in audio/ changes until --use, which moves the recording and recitation-cues.js together."""
import hashlib, json, subprocess, sys, tempfile
import numpy as np
import soundfile as sf
from render_devi import SA, archive, mixer, render, root, detect_meter_key

review = root/'Archive/review'
if sys.argv[1:] == ['--use']:
    (root/'audio/lalita.mp3').write_bytes((review/'lalita.mp3').read_bytes())
    (root/'recitation-cues.js').write_text((review/'recitation-cues.js').read_text())
    print('The reviewed recording is now in the app. Run voice_light.py, then npm run build:web.')
    sys.exit()

rows = json.loads((root/'data/verses.json').read_text())['verses']
dry = archive/'lalita'
dry.mkdir(parents=True, exist_ok=True)
review.mkdir(parents=True, exist_ok=True)

# The engine does not recognise these metres. Dhyānam 3 is Sragdharā, which it has a model for. It has none for
# Dhyānam 2 (Mālabhāriṇī) or 4 (Pṛthvī), so they borrow the nearest and need a listener's judgement. S1 opens with Oṃ.
METRES = {'D2': 'drutavilambita', 'D3': 'sragdhara', 'D4': 'shardulavikridita', 'S1': 'anushtubh'}

# A line that ends in a hyphen runs on into the next, so the two are sung as one breath. There is no silence to find the
# second line by: this is where it begins, in seconds, measured in the take (the release of the tt in sphurat-tārā).
RUN_ON = {'D1': 4.55}

def parts(row):
    """A passage with two ślokas is sung as two, each in its own metre. A line-end hyphen is for the eye only."""
    lines = row['scripts']['dev'].replace('-\n', '').split('\n')
    if row['category'] == 'dhyanam' or len(lines) == 2: return ['\n'.join(lines)]
    if len(lines) != 4: raise ValueError(row['id'])
    return ['\n'.join(lines[:2]), '\n'.join(lines[2:])]

def line_starts(wave, rate, wanted):
    """The engine joins lines with digital silence. The end of each silence is where the next line starts."""
    edges = np.flatnonzero(np.diff(np.concatenate([[0], (np.abs(wave) < 1e-4).astype(np.int8), [0]])))
    gaps = [int(b) for a, b in edges.reshape(-1, 2) if a > 0 and b < len(wave) and b - a >= rate * .5]
    return gaps if len(gaps) == wanted else None

if sys.argv[1:] == ['--check']:
    from collections import Counter
    print(Counter((row['category'], detect_meter_key(text)) for row in rows for text in parts(row)))
    print('unknown metre', [r['id'] for r in rows for t in parts(r) if not detect_meter_key(t) and r['id'] not in METRES])
    print('ready', sum((dry/f'{hashlib.sha256(t.encode()).hexdigest()[:20]}.flac').exists() for r in rows for t in parts(r)), 'of', sum(len(parts(r)) for r in rows))
    sys.exit()

if sys.argv[1:] == ['--ready']:
    done, everything = [], all((dry/f'{hashlib.sha256(t.encode()).hexdigest()[:20]}.flac').exists() for r in rows for t in parts(r))
    for row in rows:
        if row['category'] == 'dhyanam' and not everything: continue
        if not all((dry/f'{hashlib.sha256(t.encode()).hexdigest()[:20]}.flac').exists() for t in parts(row)): break
        done.append(row)
    rows = done

# The names come first, so the longest-awaited part is ready soonest. The Dhyānam verses are sung last and placed first.
for row in sorted(rows, key=lambda row: row['category'] == 'dhyanam'):
    for text in parts(row):
        target = dry/f'{hashlib.sha256(text.encode()).hexdigest()[:20]}.flac'
        if target.exists(): continue
        wave, rate = render(text, target, METRES.get(row['id']))
        print(row['id'], round(len(wave) / rate, 2), flush=True)

segments, cues, unclear, at = [], {}, [], 0
for row in rows:
    marks, clear = [at], True
    pieces = parts(row)
    for n, text in enumerate(pieces):
        wave, rate = render(text, dry/f'{hashlib.sha256(text.encode()).hexdigest()[:20]}.flac')
        starts = line_starts(wave, rate, text.count('\n'))
        clear = clear and starts is not None
        if n: marks.append(at)
        marks += [at + s for s in starts or []]
        wave = wave * min(.94 / max(.001, np.abs(wave).max()), .135 / max(.001, np.std(wave)))
        rest = np.zeros(int(rate * (.45 if n < len(pieces) - 1 else .6)), np.float32)
        segments += [wave, rest]
        at += len(wave) + len(rest)
    if '-\n' in row['scripts']['dev']: marks = sorted([*marks, marks[0] + int(RUN_ON[row['id']] * rate)])
    if clear and len(marks) != row['scripts']['dev'].count('\n') + 1: raise ValueError(row['id'])
    if not clear: unclear.append(row['id'])
    # Without a clear break the passage keeps only its start and end, and the app does not light its lines.
    cues[row['id']] = [*(marks if clear else marks[:1]), at]

voice = np.concatenate(segments)
mixed = mixer.mix(voice, 0, 0)  # the voice alone: the app plays the tanpura beside it, at this Sa and at the volume chosen there
with tempfile.TemporaryDirectory(dir=review) as tmp:
    wav, mp3 = f'{tmp}/master.wav', f'{tmp}/master.mp3'
    sf.write(wav, mixed * .91, rate, subtype='FLOAT')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', wav, '-ar', '48000', '-b:a', '96k', mp3], check=True)
    check, sample = sf.read(mp3)
    peak = np.max(np.abs(check))
    if sample != 48000 or abs(len(check) / sample - len(voice) / rate) > .001 or not 0 < peak < 1:
        raise ValueError('Encode verification failed')
    lines = ''.join(f"  {name}: [{', '.join(f'{t / rate:.2f}' for t in times)}],\n" for name, times in cues.items())
    (review/'recitation-cues.js').write_text(
        '// Line starts and passage ends, in seconds from the start of audio/lalita.mp3.\n'
        '// Written by scripts/render_lalita.py from the rendered segment lengths.\n'
        'window.lalitaRecitationCues = Object.freeze({\n' + lines + '});\n'
        f'window.lalitaSa = {SA};\n')
    (review/'lalita.mp3').write_bytes(open(mp3, 'rb').read())
print(f'MASTER {rows[0]["id"]}-{rows[-1]["id"]} Sa {SA} Hz, {len(voice) / rate:.2f} s, peak {peak:.3f}, no clear line break: {unclear or "none"}', flush=True)
