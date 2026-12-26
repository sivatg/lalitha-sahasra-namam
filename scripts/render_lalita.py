"""Vāgdhenu recitation of the whole Lalitā Sahasranāmam, voice only: Dhyānam, 182 ślokas and the last couplet.

  ~/vagdhenu/.venv/bin/python -u scripts/render_lalita.py            render, then write Archive/review/ to listen to
  ~/vagdhenu/.venv/bin/python -u scripts/render_lalita.py --ready    make a recording of the ślokas finished so far, from the first
  ~/vagdhenu/.venv/bin/python -u scripts/render_lalita.py --use      put the recording in Archive/review into the app

Dry passages stay in Archive/dry/lalita and are reused, so it can be stopped and run again.
Nothing in audio/ changes until --use, which moves the recording and recitation-cues.js together."""
import hashlib, json, subprocess, sys, tempfile
from pathlib import Path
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

# The engine rests only between the pieces it is given. Dhyānam 1 is sung in shorter pieces, each with its seed and the
# rest after it in seconds: at the caesura of line 1, briefly inside the compound where the printed line ends, then at
# the half-verse. The last line has its own seed: 60 leaves out saumyāṃ, and 61 blurs the m of parām (docs/research/dhyanam-1.md).
BREATHS = {'D1': ('shardulavikridita', [
    ('सिन्दूरारुणविग्रहां त्रिनयनां', 60, .24), ('माणिक्यमौलिस्फुरत्', 60, .36), ('तारानायकशेखरां स्मितमुखीमापीनवक्षोरुहाम्', 60, .8),
    ('पाणिभ्यामलिपूर्णरत्नचषकं रक्तोत्पलं बिभ्रतीं', 60, .55), ('सौम्यां रत्नघटस्थरक्तचरणां ध्यायेत्परामम्बिकाम्', 65, 0)])}

# A line that ends in a hyphen runs on into the next. The rest there is too short to be found as a line break, so this is
# where the second line begins, in seconds, measured in the take.
RUN_ON = {'D1': 5.41}

# Sung with another seed because 60 blurs a word: the first sa of saśaracāpa (Dhyānam 4), the r of
# tryakṣarī (S123), the v of parvata (S140) and the r of tryambakā (S142).
# Two seeds are one for each line: 66 sings tryambakā whole but clips the k that opens the śloka, so line 1 stays with 60.
SEEDS = {'D4': 61, 'S123': 62, 'S140': 62, 'S142': (60, 66)}

def parts(row):
    """A passage with two ślokas is sung as two, each in its own metre. A line-end hyphen is for the eye only."""
    lines = row['scripts']['dev'].replace('-\n', '').split('\n')
    if row['category'] == 'dhyanam' or len(lines) == 2: return ['\n'.join(lines)]
    if len(lines) != 4: raise ValueError(row['id'])
    return ['\n'.join(lines[:2]), '\n'.join(lines[2:])]

def take(row, text):
    """Where a passage's recording is kept. One sung in shorter pieces or with its own seed is named apart from the older take."""
    name = json.dumps(BREATHS[row['id']], ensure_ascii=False) if row['id'] in BREATHS else text + (f" {SEEDS[row['id']]}" if row['id'] in SEEDS else '')
    return dry/f'{hashlib.sha256(name.encode()).hexdigest()[:20]}.flac'

def sing(row, text):
    target = take(row, text)
    if isinstance(seeds := SEEDS.get(row['id']), tuple) and not target.exists():
        (one, rate), (two, _) = [render(text, dry/f'{hashlib.sha256((text + tail).encode()).hexdigest()[:20]}.flac', None, seed) for seed, tail in zip(seeds, ('', f' {seeds[1]}'))]
        sf.write(target, np.concatenate([one[:line_starts(one, rate, 1)[0]], two[line_starts(two, rate, 1)[0]:]]), rate)
    if row['id'] not in BREATHS or target.exists(): return render(text, target, METRES.get(row['id']), SEEDS.get(row['id'], 60))
    metre, pieces = BREATHS[row['id']]
    out = []
    for piece, seed, rest in pieces:
        with tempfile.TemporaryDirectory() as tmp: wave, rate = render(piece, Path(tmp)/'piece.flac', metre, seed)
        out += [wave * (.135 / np.std(wave)), np.zeros(int(rate * rest), np.float32)]
    wave = np.concatenate(out)
    sf.write(target, wave * min(1, .94 / np.abs(wave).max()), rate)
    return sf.read(target, dtype='float32')

def line_starts(wave, rate, wanted):
    """The engine joins lines with digital silence. The end of each silence is where the next line starts."""
    edges = np.flatnonzero(np.diff(np.concatenate([[0], (np.abs(wave) < 1e-4).astype(np.int8), [0]])))
    gaps = [int(b) for a, b in edges.reshape(-1, 2) if a > 0 and b < len(wave) and b - a >= rate * .5]
    return gaps if len(gaps) == wanted else None

if sys.argv[1:] == ['--check']:
    from collections import Counter
    print(Counter((row['category'], detect_meter_key(text)) for row in rows for text in parts(row)))
    print('unknown metre', [r['id'] for r in rows for t in parts(r) if not detect_meter_key(t) and r['id'] not in METRES])
    print('ready', sum(take(r, t).exists() for r in rows for t in parts(r)), 'of', sum(len(parts(r)) for r in rows))
    sys.exit()

if sys.argv[1:] == ['--ready']:
    done, everything = [], all(take(r, t).exists() for r in rows for t in parts(r))
    for row in rows:
        if row['category'] == 'dhyanam' and not everything: continue
        if not all(take(row, t).exists() for t in parts(row)): break
        done.append(row)
    rows = done

# The names come first, so the longest-awaited part is ready soonest. The Dhyānam verses are sung last and placed first.
for row in sorted(rows, key=lambda row: row['category'] == 'dhyanam'):
    for text in parts(row):
        if take(row, text).exists(): continue
        wave, rate = sing(row, text)
        print(row['id'], round(len(wave) / rate, 2), flush=True)

segments, cues, unclear, at = [], {}, [], 0
for row in rows:
    marks, clear = [at], True
    pieces = parts(row)
    for n, text in enumerate(pieces):
        wave, rate = sing(row, text)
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
