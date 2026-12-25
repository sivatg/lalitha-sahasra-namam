"""Matches F. E. Pargiter's prose translation (1904) to the mantras of the Saptaśatī.

    python3 scripts/match_pargiter.py

Reads scripts/source/pargiter-1904/NN.txt, his text for one chapter with the few corrections listed in NN.json.
NN.json gives, for each group of mantras, only the words at which its English begins. The text is cut there, so
nothing can be added, dropped or reworded. Mantras share a group when his sentence crosses them.
Writes a page per chapter in docs/review for reading it against the Sanskrit. Chapters marked "approved" in NN.json
also go into data/devi-en.json, which the app shows. Line breaks inside a hymn are Pargiter's and are kept.
The seven verses of the Saptaślokī come from these chapters, so their English is taken from there. Where a verse is
only part of its mantras, saptashloki.json gives the sentence of his that covers it."""
import html, json, re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
chapters = json.loads((root/'data/devi.json').read_text())
out = {}


def span(n, numbers):
    """The first and last row a group covers. A row of the text can itself be numbered "14-16"."""
    first, last = (n, n) if n in numbers else n.split('-')
    return numbers.index(first), numbers.index(last)


for plan_file in sorted((root/'scripts/source/pargiter-1904').glob('[0-9]*.json')):
    chapter = int(plan_file.stem)
    plan = json.loads(plan_file.read_text())
    text = re.sub(r'\s*\n\s*\n\s*', ' ', plan_file.with_suffix('.txt').read_text()).strip()
    numbers = [row['n'] for row in chapters[chapter]]
    starts, at, covered = [], 0, []
    for group in plan['groups']:
        a, b = span(group['n'], numbers)
        covered += numbers[a:b + 1]
        found = text.find(group['from'], at)
        assert found >= 0, f"{chapter}.{group['n']}: not found after the previous group: {group['from']}"
        starts.append(found); at = found + 1
    assert covered == numbers, f'chapter {chapter}: mantras missing or out of order'
    assert starts[0] == 0
    out[chapter] = [dict(n=group['n'], text=text[a:b].strip(), **({'note': group['note']} if 'note' in group else {}))
                    for group, a, b in zip(plan['groups'], starts, starts[1:] + [len(text)])]
    joined = ''.join(item['text'] for item in out[chapter])
    assert ''.join(joined.split()) == ''.join(text.split()), f'chapter {chapter}: text changed'
    print(f'chapter {chapter}: {len(numbers)} mantras in {len(out[chapter])} groups, longest {max(len(i["text"].split()) for i in out[chapter])} words')

short = json.loads((root/'scripts/source/pargiter-1904/saptashloki.json').read_text())
letters = lambda text: re.sub(r'[।॥\s]', '', text)
seven = []
for row in chapters[0]:
    chapter, mantras = row['ref'].split('.')
    chapter, mantras = int(chapter), mantras.replace('–', '-')
    group = next(group for group in out[chapter] if group['n'] == mantras)
    a, b = span(mantras, [r['n'] for r in chapters[chapter]])
    whole = letters(''.join(r['scripts']['dev'] for r in chapters[chapter][a:b + 1]))
    verse, text = letters(row['scripts']['dev']), short['excerpts'].get(row['n'], group['text'])
    assert verse in whole and text in group['text'], f"Saptaślokī {row['n']}"
    assert (verse == whole) == (row['n'] not in short['excerpts']), f"Saptaślokī {row['n']}: excerpt needed or not needed"
    seven.append({**group, 'n': row['n'], 'text': text})
print(f'Saptaślokī: {len(seven)} verses')

approved = {chapter: groups for chapter, groups in out.items()
            if json.loads((root/f'scripts/source/pargiter-1904/{chapter:02}.json').read_text())['approved']}
if short['approved']: approved = {0: seven, **approved}
(root/'data/devi-en.json').write_text(json.dumps(approved, ensure_ascii=False, indent=1))


def page(chapter, groups, source, status, name=None):
    """A side-by-side page for reading the draft against the Sanskrit."""
    name = name or f'Durgā Saptaśatī, chapter {chapter}'
    rows, numbers = {row['n']: row for row in chapters[chapter]}, [row['n'] for row in chapters[chapter]]
    e, parts = html.escape, []
    for group in groups:
        first, (a, b) = group['n'].split('-')[0], span(group['n'], numbers)
        mantras = [rows[n]['scripts'] for n in numbers[a:b + 1]]
        speaker = group['text'].endswith('spoke:') and ' class="speaker"' or ''
        parts.append(f'<section id="m{first}"{speaker}><h2>{chapter or "Verse "}{"." if chapter else ""}{group["n"].replace("-", "–")}{"" if chapter else "<br>" + rows[first]["ref"]}</h2><div class="sa">' + ''.join(
            f'<p lang="sa">{e(m["dev"]).replace(chr(10), "<br>")}</p><p class="iast" lang="sa-Latn">{e(m["iast"]).replace(chr(10), "<br>")}</p>' for m in mantras) +
            f'</div><div class="en"><p>{e(group["text"]).replace(chr(10), "<br>")}</p>' + (f'<p class="note">{e(group["note"])}</p>' if 'note' in group else '') + '</div></section>')
    return f"""<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{f'Durgā chapter {chapter}' if chapter else name}, in English</title><style>
@font-face{{font-family:Deva;src:url(../../fonts/{DEVA})}}
body{{margin:0;background:#F5EEDF;color:#1B1712;font:17px/1.6 Georgia,serif}}
main{{max-width:1040px;margin:auto;padding:40px 24px 80px}}h1{{font-weight:400;font-size:2rem;line-height:1.2;margin:0 0 8px}}
header p{{max-width:44rem;color:#6B5F51;margin:0 0 28px}}section{{display:grid;grid-template-columns:4.5rem 1fr 1fr;gap:20px;padding:18px 0;border-top:1px solid rgba(107,83,45,.24)}}
h2{{font:600 14px/1.9 system-ui,sans-serif;color:#8A4A0C;margin:0}}p{{margin:0}}.sa p[lang=sa]{{font-family:Deva,serif;font-size:1.15rem;line-height:1.7}}
.iast{{color:#6B5F51;font-size:.92rem;margin-bottom:12px!important}}.speaker .en{{font-style:italic}}.note{{font:14px/1.5 system-ui,sans-serif;color:#6B5F51;margin-top:8px}}
@media(max-width:700px){{section{{grid-template-columns:1fr;gap:6px}}}}</style>
<main><header><h1>{name} in English</h1><p>{status} {e(source)}. The wording is Pargiter’s, with misprints corrected and Sanskrit names respelled. Notes mark the places where his Sanskrit differs from the app’s. Mantras are grouped where his sentence runs across them.</p></header>
{''.join(parts)}</main></html>"""


DEVA = next(p.name for p in sorted((root/'fonts').iterdir()) if 'evanagari' in p.name)
(root/'docs/review').mkdir(exist_ok=True)
for chapter, groups in out.items():
    source = json.loads((root/f'scripts/source/pargiter-1904/{chapter:02}.json').read_text())['source']
    (root/f'docs/review/durga-{chapter}-english.html').write_text(page(chapter, groups, source, 'In the app.' if chapter in approved else 'Draft, not in the app yet.'))
in_app = 'In the app.' if short['approved'] else 'Draft, not in the app yet.'
(root/'docs/review/saptashloki-english.html').write_text(page(0, seven, short['source'], in_app, 'Saptaślokī Durgā'))

(root/'docs/review/durga-english.html').write_text("""<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Durgā Saptaśatī in English</title><style>body{margin:0;background:#F5EEDF;color:#1B1712;font:18px/1.6 Georgia,serif}main{max-width:40rem;margin:auto;padding:40px 24px}
h1{font-weight:400;line-height:1.2}a{display:block;padding:10px 0;color:#8A4A0C;border-top:1px solid rgba(107,83,45,.24)}</style>
<main><h1>Durgā Saptaśatī in English</h1><p>F. Eden Pargiter’s translation of 1904, matched to the mantras. No Sanskrit reader has checked the matching.</p>""" +
    f'<a href="saptashloki-english.html">Saptaślokī: {"in the app" if short["approved"] else "draft"}, {len(seven)} verses, notes on wording: {sum("note" in g for g in seven)}</a>' + ''.join(
    f'<a href="durga-{chapter}-english.html">Chapter {chapter}: {"in the app" if chapter in approved else "draft"}, {len(chapters[chapter])} passages, notes on wording: {sum("note" in g for g in groups)}</a>'
    for chapter, groups in out.items()) + '</main></html>')
