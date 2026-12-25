"""Build data/bhaga.json, the Pūrva Bhāga and Uttara Bhāga of the Lalitā Sahasranāma, and a page to read them on.

scripts/source/bhaga.txt holds the text. Where it comes from: docs/research/purva-uttara-bhaga.md"""
import html, json, re
from pathlib import Path
from extract_verses import reading_scripts, normalize_tree

root = Path(__file__).resolve().parents[1]
VOWELS, SIGNS = 'अआइईउऊऋॠऌएऐओऔ', 'ािीुूृॄॢेैोौ'

def syllables(line):
    """Every anuṣṭubh half has sixteen. A line with more or fewer has lost or gained a letter."""
    return sum(c in VOWELS or ('क' <= c <= 'ह' and line[i + 1:i + 2] != '्') for i, c in enumerate(line))

rows, last = [], {'P': 0, 'U': 0}
for block in (root/'scripts/source/bhaga.txt').read_text().split('\n\n')[1:]:
    head, *lines = block.strip().split('\n')
    name, span, page = [part.strip() for part in head.split('|')]
    part, number = name.split(' ')
    dev, english = '\n'.join(lines[:-1]), lines[-1]
    assert not re.search('[^\u0900-\u097f \n]', dev), name
    for line in lines[:-1]:
        if 'उवाच' not in line: assert syllables(line) == 16, (name, line, syllables(line))
    bounds = [int(n) for n in number.split('–')]
    assert bounds[0] in (last[part], last[part] + 1), name
    last[part] = bounds[-1]
    title = ('Pūrva Bhāga ' if part == 'P' else 'Phalaśruti ') + number
    rows.append(dict(id=part + number.split('–')[0] if part == 'P' else f'U{sum(r["category"] == "uttara" for r in rows) + 1}',
        category='purva' if part == 'P' else 'uttara', sloka=number, label=title, scripts=reading_scripts(dev), english=dict(n=span, text=english, page=page)))
assert last == {'P': 50, 'U': 87}, last
assert len({row['id'] for row in rows}) == len(rows)
rows = normalize_tree(rows)
(root/'data/bhaga.json').write_text(json.dumps(rows, ensure_ascii=False, separators=(',', ':')) + '\n')

def section(category, title, note):
    out, shown = [f'<h2 id="{category}">{title}</h2><p class="note">{note}</p>'], None
    for row in rows:
        if row['category'] != category: continue
        e = row['english']
        out.append(f'<section><h3>{row["sloka"]}</h3><p class="sa" lang="ta">{html.escape(row["scripts"]["tam"])}</p><p class="sa dev" lang="sa">{html.escape(row["scripts"]["dev"])}</p>'
            + (f'<p>{html.escape(e["text"])}</p><small>Sastry 1925, {e["page"]}' + (f' · verses {e["n"]} together' if e['n'] != row['sloka'] else '') + '</small>' if e['text'] != shown else '<small>The English above covers this verse too.</small>') + '</section>')
        shown = e['text']
    return ''.join(out)

(root/'docs/review/purva-uttara-bhaga.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Pūrva and Uttara Bhāga</title>'
    '<style>body{font:17px/1.6 Georgia,serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#2a1a10;background:#fdf8ee}h1,h2{color:#7a2a18}section{border-top:1px solid #dcc9a8;padding:.8rem 0}h3{margin:0;color:#9a6a20;font-size:1rem}.sa{white-space:pre-line;font-size:1.2rem;margin:.3rem 0}.dev{color:#5b4636;font-size:1.05rem}p{margin:.4rem 0}small,.note{color:#6b5a48}</style>'
    '<h1>Lalitā Sahasranāma: Pūrva Bhāga and Uttara Bhāga</h1><p>English: R. Ananthakrishna Sastry, 1925. Sources and choices are in docs/research/purva-uttara-bhaga.md.</p>'
    + section('purva', 'Pūrva Bhāga', 'Fifty verses, before the Dhyānam. Agastya asks for the names, and Hayagrīva tells how they came to be.')
    + section('uttara', 'Uttara Bhāga (Phalaśruti)', 'Eighty-six and a half verses, after the thousand names.') + '</html>')
print(len([r for r in rows if r['category'] == 'purva']), 'passages before the names,', len([r for r in rows if r['category'] == 'uttara']), 'after')
