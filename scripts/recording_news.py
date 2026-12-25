"""Adds an entry to data/whats-new.json for the recordings that are new since the last commit. Used by publish_recordings.sh.
NOTE="..." in the environment adds a line of its own, for a repair the numbers cannot show."""
import json, os, re, subprocess
from datetime import datetime
from pathlib import Path

root = Path(__file__).resolve().parents[1]
committed = lambda path: subprocess.run(['git', 'show', 'HEAD:' + path], cwd=root, capture_output=True, text=True).stdout
last = lambda text: max(map(int, re.findall(r'^  S(\d+)', text, re.M)), default=0)

have = {int(p.stem[5:]) for p in (root / 'audio').glob('devi-*.mp3')}
have = {n for n in have if n <= int((root / 'scripts/durga-up-to.txt').read_text())}
had = {int(n) for n in re.findall(r'audio/devi-(\d+)\.mp3', subprocess.run(['git', 'ls-tree', '-r', '--name-only', 'HEAD', 'audio/'], cwd=root, capture_output=True, text=True).stdout)}
chapters = sorted(have - had)
rows = json.loads((root / 'data/verses.json').read_text())['verses']
number = {row['id']: re.findall(r'\d+', row['sloka'])[-1] for row in rows if row['id'].startswith('S')}
cues = (root / 'recitation-cues.js').read_text()
before, now = last(committed('recitation-cues.js')), last(cues)

items, title = [], ''
if now > before:
    whole = len(re.findall(r'^  [SD]\d+', cues, re.M)) == len(rows)
    items.append('The whole of Lalitā Sahasranāmam can now be heard, from Dhyānam to the end.' if whole else f'Lalitā can now be heard up to Śloka {number["S" + str(now)]}.')
    title = 'All of Lalitā to hear' if whole else 'More of Lalitā to hear'
if chapters:
    names = ' and '.join(filter(None, [', '.join(map(str, chapters[:-1])), str(chapters[-1])]))
    items.insert(0, f'Durgā chapter{"s" if chapters[1:] else ""} {names} can now be heard in full.')
    title = title if title.startswith('All') else f'Durgā chapter{"s" if chapters[1:] else ""} {names} to hear'
if os.environ.get('NOTE'):
    items.append(os.environ['NOTE'])
    title = title or 'Clearer recordings'
if items:
    file = root / 'data/whats-new.json'
    today = datetime.now()
    file.write_text(json.dumps([dict(id=today.strftime('%Y-%m-%d-%H%M'), date=today.strftime('%Y-%m-%d'), title=title, items=items)] + json.loads(file.read_text()), ensure_ascii=False, indent=1) + '\n')
print(title or 'No new recordings')
