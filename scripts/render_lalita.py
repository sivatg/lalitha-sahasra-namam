"""Vāgdhenu recitation of Lalitā Sahasranāmam with tanpura, from Śloka 1.

Run ~/vagdhenu/.venv/bin/python -u scripts/render_lalita.py [LAST_SLOKA] (5 when omitted).
Dry passages stay in Archive/dry/lalita and are reused, so a longer run only adds new ślokas.
Writes audio/lalita.mp3 and recitation-cues.js together, after the encoded file has been checked."""
import json, subprocess, sys, tempfile
import numpy as np
import soundfile as sf
from render_devi import archive, mixer, render, root
import hashlib

last = int(sys.argv[1]) if len(sys.argv) > 1 else 5
verses = {v['id']: v for v in json.loads((root/'data/verses.json').read_text())['verses']}
rows = [verses[f'S{i}'] for i in range(1, last + 1)]
dry = archive/'lalita'
dry.mkdir(parents=True, exist_ok=True)

def second_line(wave, rate):
    """The engine joins the two half verses with digital silence. Its end is where the second one starts."""
    edges = np.flatnonzero(np.diff(np.concatenate([[0], (np.abs(wave) < 1e-4).astype(np.int8), [0]])))
    runs = [(end - start, start, end) for start, end in edges.reshape(-1, 2) if start > 0 and end < len(wave)]
    length, _, end = max(runs)
    if length < rate * .5 or not .3 < end / len(wave) < .7:
        raise ValueError('No clear pause between the half verses')
    return int(end)

segments, cues, at = [], {}, 0
for row in rows:
    text = row['scripts']['dev']
    if len(text.split('\n')) != 2: raise ValueError(row['id'] + ' is not two lines')
    wave, rate = render(text, dry/f'{hashlib.sha256(text.encode()).hexdigest()[:20]}.flac')
    half = second_line(wave, rate)
    wave = wave * min(.94 / max(.001, np.abs(wave).max()), .135 / max(.001, np.std(wave)))
    rest = np.zeros(int(rate * .6), np.float32)
    cues[row['id']] = [at, at + half, at + len(wave) + len(rest)]
    at = cues[row['id']][-1]
    segments += [wave, rest]
    print(row['id'], round(len(wave) / rate, 2), 'half', round(half / rate, 2), flush=True)

voice = np.concatenate(segments)
sa = mixer.detect_sa(voice[:rate * 20], rate)
mixed = mixer.mix(voice, mixer.synthesize_tanpura(len(voice), rate, sa), .08)
with tempfile.TemporaryDirectory(dir=root/'audio') as tmp:
    wav, mp3 = f'{tmp}/master.wav', f'{tmp}/master.mp3'
    sf.write(wav, mixed * .91, rate, subtype='FLOAT')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', wav, '-ar', '48000', '-b:a', '96k', mp3], check=True)
    check, sample = sf.read(mp3)
    peak = np.max(np.abs(check))
    if sample != 48000 or abs(len(check) / sample - len(voice) / rate) > .001 or not 0 < peak < 1:
        raise ValueError('Encode verification failed')
    lines = ''.join(f"  {name}: [{', '.join(f'{t / rate:.2f}' for t in times)}],\n" for name, times in cues.items())
    (root/'recitation-cues.js').write_text(
        '// Half-verse starts and passage ends, in seconds from the start of audio/lalita.mp3.\n'
        '// Written by scripts/render_lalita.py from the rendered segment lengths.\n'
        'window.lalitaRecitationCues = Object.freeze({\n' + lines + '});\n')
    (root/'audio/lalita.mp3').write_bytes(open(mp3, 'rb').read())
print(f'MASTER S1-S{last} Sa {sa:.2f} Hz, {len(voice) / rate:.2f} s, peak {peak:.3f}', flush=True)
