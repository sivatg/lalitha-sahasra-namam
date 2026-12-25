"""Finds where each line of a rendered Durgā chapter starts, for the line highlight.

Run ~/vagdhenu/.venv/bin/python scripts/line_cues.py [CHAPTER ...] after render_devi.py.
The engine joins lines with digital silence. This reads the dry passages and renders nothing."""
import hashlib, json, sys
from pathlib import Path
import numpy as np
import soundfile as sf

root = Path(__file__).resolve().parents[1]
chapters = json.loads((root/'data/devi.json').read_text())
dry = root/'Archive/dry'

def source(text):
    for j, row in enumerate(chapters[0]):
        if text == row['scripts']['dev'] and (dry/'sapta'/f'{j + 1}.wav').exists(): return dry/'sapta'/f'{j + 1}.wav'
    return dry/'devi'/f'{hashlib.sha256(text.encode()).hexdigest()[:20]}.flac'

for i in map(int, sys.argv[1:] or range(14)):
    key = root/'audio'/f'devi-{i}.json'
    if not key.exists(): continue
    master = json.loads(key.read_text())
    starts, unclear = [], []
    for n, row in enumerate(chapters[i][:len(master['cues']) - 1]):
        text = row['scripts']['dev']
        wave, rate = sf.read(source(text), dtype='float32')
        edges = np.flatnonzero(np.diff(np.concatenate([[0], (np.abs(wave) < 1e-4).astype(np.int8), [0]])))
        gaps = [int(b) for a, b in edges.reshape(-1, 2) if a > 0 and b < len(wave) and b - a >= rate * .5]
        wanted = text.count('\n')
        if len(gaps) != wanted:
            unclear.append(row['n']); gaps = []
        starts.append([round(gap / rate, 3) for gap in gaps])
    (root/'audio'/f'devi-{i}.lines.json').write_text(json.dumps(dict(digest=master['digest'], starts=starts)))
    print(f'chapter {i}: {len(starts)} passages' + (f', no clear line break in {", ".join(unclear)}' if unclear else ''))
