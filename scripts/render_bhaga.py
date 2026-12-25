"""Vāgdhenu recitation of the Pūrva Bhāga and Uttara Bhāga, voice only. The tanpura is added when the recordings are put together.

  ~/vagdhenu/.venv/bin/python -u scripts/render_bhaga.py            sing every piece that is not in Archive/dry/bhaga yet
  ~/vagdhenu/.venv/bin/python -u scripts/render_bhaga.py --check    count the pieces, sing nothing

It can be stopped and run again."""
import hashlib, json, sys
from render_devi import archive, render, root, detect_meter_key

rows = json.loads((root/'data/bhaga.json').read_text())
dry = archive/'bhaga'

def parts(row):
    """'Hayagrīva said' is sung by itself, so that it does not break the metre of the verse."""
    out = [[]]
    for line in row['scripts']['dev'].split('\n'):
        if 'उवाच' in line: out += [[line.replace('।', '॥')], []]
        else: out[-1].append(line)
    return ['\n'.join(piece) for piece in out if piece]

def target(text): return dry/f'{hashlib.sha256(text.encode()).hexdigest()[:20]}.flac'

if __name__ == '__main__':
    pieces = [(row['id'], text) for row in rows for text in parts(row)]
    if sys.argv[1:] == ['--check']:
        from collections import Counter
        print(Counter((text.count('\n') + 1, detect_meter_key(text)) for _, text in pieces))
        print('ready', sum(target(text).exists() for _, text in pieces), 'of', len(pieces))
        sys.exit()
    dry.mkdir(parents=True, exist_ok=True)
    for name, text in pieces:
        if target(text).exists(): continue
        wave, rate = render(text, target(text), 'anushtubh')
        print(name, round(len(wave) / rate, 2), flush=True)
    print('BHAGA done', flush=True)
