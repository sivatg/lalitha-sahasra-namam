"""Convert the CC BY-SA 4.0 recitation edition to four scripts and check all mantra numbers."""
import json
import re
from pathlib import Path
from extract_verses import reading_scripts, normalize_tree

root = Path(__file__).resolve().parents[1]
source = root / 'scripts/source'
chapters = [[] for _ in range(13)]
refs = ['1.55–56','4.17','11.10','11.12','11.24','11.29','11.39']
def passage(number, text):
    # Rejoin line-end hyphenation. Omit the unnumbered optional half in 1.101.
    text = re.sub(r'\([^)]*\) ', '', text.replace('- ', '')).replace(' । ', ' ।\n')
    assert not re.search('[^\u0900-\u097f \n]', text), text
    return dict(n=number, scripts=reading_scripts(text))

for line in (source/'saptashati.txt').read_text().splitlines():
    key, text = line.split(' ', 1)
    chapter, number = key.split('.')
    chapters[int(chapter)-1].append(passage(number, text))
for chapter, count in zip(chapters, [104,69,44,42,129,24,27,63,41,32,55,41,29], strict=True):
    numbers = []
    for row in chapter:
        bounds = list(map(int,row['n'].split('-')))
        numbers.extend(range(bounds[0],bounds[-1]+1))
    assert numbers == list(range(1,count+1))
sapta = [passage(str(i+1), t) for i,t in enumerate((source/'sapta.txt').read_text().splitlines())]
assert len(sapta) == 7
for row, ref in zip(sapta,refs):
    row['ref'] = ref
    ch, n = ref.split('.')
    group = chapters[int(ch)-1]
    text = ' '.join(v['scripts']['dev'] for v in group if v['n'] in n.split('–'))
    clean = lambda s: re.sub('[।॥\\s]', '', s)
    assert clean(row['scripts']['dev']) in clean(text), ref
(root/'data/devi.json').write_text(json.dumps(normalize_tree([sapta]+chapters),ensure_ascii=False,separators=(',',':')))
