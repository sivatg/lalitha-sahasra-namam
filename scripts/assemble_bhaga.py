"""Puts the sung pieces of the Pūrva Bhāga and Uttara Bhāga together, voice only like Lalitā, and times every line.

  ~/vagdhenu/.venv/bin/python scripts/assemble_bhaga.py      after render_bhaga.py

Writes audio/purva.mp3, audio/uttara.mp3 and bhaga-cues.js. It renders nothing. Run voice_light.py afterwards."""
import subprocess, tempfile
import numpy as np
import soundfile as sf
from render_bhaga import parts, rows, target
from render_devi import SA, mixer, root

def line_starts(wave, rate, wanted):
    """The engine joins lines with digital silence. The end of each silence is where the next line starts."""
    edges = np.flatnonzero(np.diff(np.concatenate([[0], (np.abs(wave) < 1e-4).astype(np.int8), [0]])))
    gaps = [int(b) for a, b in edges.reshape(-1, 2) if a > 0 and b < len(wave) and b - a >= rate * .5]
    return gaps if len(gaps) == wanted else None

written = []
for name in ('purva', 'uttara'):
    segments, cues, unclear, at = [], {}, [], 0
    for row in (row for row in rows if row['category'] == name):
        marks, clear, pieces = [], True, parts(row)
        for n, text in enumerate(pieces):
            wave, rate = sf.read(target(text), dtype='float32')
            starts = line_starts(wave, rate, text.count('\n'))
            clear = clear and starts is not None
            marks += [at, *(at + s for s in starts or [])]
            wave = wave * min(.94 / max(.001, np.abs(wave).max()), .135 / max(.001, np.std(wave)))
            rest = np.zeros(int(rate * (.45 if n < len(pieces) - 1 else .6)), np.float32)
            segments += [wave, rest]
            at += len(wave) + len(rest)
        if not clear: unclear.append(row['id'])
        cues[row['id']] = [*(marks if clear else marks[:1]), at]
        if clear and len(cues[row['id']]) != row['scripts']['dev'].count('\n') + 2: raise ValueError(row['id'])
    voice = np.concatenate(segments)
    with tempfile.TemporaryDirectory(dir=root/'Archive') as tmp:
        wav, mp3 = f'{tmp}/master.wav', f'{tmp}/master.mp3'
        sf.write(wav, mixer.mix(voice, 0, 0) * .91, rate, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', wav, '-ar', '48000', '-b:a', '96k', mp3], check=True)
        check, sample = sf.read(mp3)
        peak = np.max(np.abs(check))
        if sample != 48000 or abs(len(check) / sample - len(voice) / rate) > .001 or not 0 < peak < 1: raise ValueError('Encode verification failed')
        (root/f'audio/{name}.mp3').write_bytes(open(mp3, 'rb').read())
    written.append(f'  {name}: {{\n' + ''.join(f"    {k}: [{', '.join(f'{t / rate:.2f}' for t in v)}],\n" for k, v in cues.items()) + '  },\n')
    print(f'{name}: {len(cues)} verses, {len(voice) / rate:.1f} s, peak {peak:.3f}, no clear line break: {unclear or "none"}', flush=True)
(root/'bhaga-cues.js').write_text('// Line starts and passage ends, in seconds from the start of audio/purva.mp3 and audio/uttara.mp3.\n'
    '// Written by scripts/assemble_bhaga.py.\nwindow.bhagaCues = Object.freeze({\n' + ''.join(written) + f'}});\nwindow.bhagaSa = {SA};\n')
