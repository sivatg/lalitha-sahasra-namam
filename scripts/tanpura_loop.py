"""The tanpura that the app plays: one loop without a seam, Pa Sa Sa and low Sa, at the Sa of the recordings.

  ~/vagdhenu/.venv/bin/python scripts/tanpura_loop.py      writes tanpura.mp3 (needs numpy and ffmpeg)

The sound is that of Sandhyavandanam's scripts/tanpura-loop.py. Each string is a sum of partials. The curved bridge makes
the upper partials swell after the pluck and die away from the top down. MP3 adds a little silence at both ends, so the
loop is written with MARGIN seconds of itself before and after, and tanpura.js repeats only the part between."""
from pathlib import Path
import subprocess
import numpy as np

SR, SA, BEAT, ROUNDS, MARGIN = 44100, 171.5, 1.05, 5, .25
CYCLE = [(SA * 3 / 4, 1.0), (SA, .92), (SA * 1.0009, .92), (SA / 2, 1.1)]
rng = np.random.default_rng(108)

def pluck(f0, seconds=9.0):
    t = np.arange(int(SR * seconds)) / SR
    out = np.zeros_like(t)
    for n in range(1, int(min(48, 7200 / f0)) + 1):
        f = f0 * n * np.sqrt(1 + 2.2e-6 * n * n)
        amp = n ** -.62 * (1 + .7 * np.exp(-((f - 1100) / 700) ** 2)) * rng.uniform(.8, 1.15) * np.exp(-f / 4200)
        env = (1 - np.exp(-t / (.012 + .05 * n ** .75))) * np.exp(-t / (3.6 / (1 + .055 * n)))
        beat = 1 + .16 * np.sin(2 * np.pi * (.21 + .037 * n) * t + rng.uniform(0, 6.28))
        out += amp * env * beat * np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28))
    out *= np.minimum(1, (t[-1] - t) / 1.5)
    return out / np.abs(out).max()

total = round(SR * BEAT * 4 * ROUNDS)
loop = np.zeros(total)
for r in range(ROUNDS):
    for k, (f, level) in enumerate(CYCLE):
        s = pluck(f) * level * rng.uniform(.93, 1.04)
        np.add.at(loop, (int(SR * (r * 4 + k + rng.normal(0, .012)) * BEAT) + np.arange(len(s))) % total, s)
loop *= .5 / np.abs(loop).max()
m = round(SR * MARGIN)
out = Path(__file__).resolve().parents[1]/'tanpura.mp3'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '96k', str(out)],
               input=np.concatenate([loop[-m:], loop, loop[:m]]).astype(np.float32).tobytes(), check=True)
print(out.name, out.stat().st_size, 'bytes, loop', total / SR, 's, rms', round(float(np.sqrt(np.mean(loop ** 2))), 4))
