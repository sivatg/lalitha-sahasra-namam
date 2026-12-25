"""Makes the reminder's bell for the Android app, with the same partials as bell.js: two strokes of the temple bell.
Run ~/vagdhenu/.venv/bin/python scripts/render_bell.py. Needs ffmpeg."""
import subprocess
from pathlib import Path
import numpy as np

RATE, SA = 44100, 171
TONES = [(.5, .25, 1.6), (1, 1, 2.2), (1.183, .45, 1.5), (1.506, .35, 1.1), (2, .5, 1.2), (2.67, .3, .7), (4.1, .18, .35)]
out = np.zeros(int(RATE * 6))
for n, at in enumerate([0, 1.1]):
    for times, loud, fade in TONES:
        fade *= 2.2
        t = np.arange(int(RATE * fade)) / RATE
        level = np.minimum(t / .004, 1) * loud * (.8 if n else 1) * np.exp(-t / fade * np.log(1e4))
        wave = level * np.sin(2 * np.pi * SA * 4 * times * (1.001 if n else 1) * t)
        start = int(at * RATE)
        wave = wave[:len(out) - start]
        out[start:start + len(wave)] += wave
out *= .8 / np.abs(out).max()
target = Path(__file__).resolve().parents[1] / 'android/app/src/main/res/raw/bell.ogg'
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', '64k', str(target)],
               input=out.astype(np.float32).tobytes(), check=True)
print(target.name, target.stat().st_size, 'bytes')
