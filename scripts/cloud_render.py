"""Render Durgā passages on a free cloud GPU, then bring them back.

  ~/vagdhenu/.venv/bin/python scripts/cloud_render.py notebook          writes Archive/durga-colab.ipynb
  ~/vagdhenu/.venv/bin/python scripts/cloud_render.py import FILE.zip   checks and files the passages

Same voice weights and settings as render_devi.py. Passages keep the names render_devi.py looks for,
so afterwards it only has to add the tanpura. The notebook sends nothing but the public Sanskrit text."""
import hashlib, io, json, re, sys, zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
dry = root/'Archive/dry/devi'
name = lambda text: hashlib.sha256(text.encode()).hexdigest()[:20]

def passages():
    chapters = json.loads((root/'data/devi.json').read_text())
    # The Mac is likely to be on the first chapters already, so the cloud starts from chapter 4.
    for c in [*range(4, 14), 3, 2]:
        for row in chapters[c]:
            yield c, row['n'], row['scripts']['dev']

SETUP = '''#@title 1. Set up (about 5 to 10 minutes)
import subprocess
gpus = subprocess.run(['nvidia-smi', '-L'], capture_output=True, text=True).stdout.strip()
assert gpus, 'No GPU. Choose Runtime > Change runtime type > T4 GPU, then run this again.'
print(gpus)
def sh(command):
    print('>', command[:110]); subprocess.run(['bash', '-c', 'set -eo pipefail; ' + command], check=True)
sh('mkdir -p /content/work && cd /content/work && pip -q install uv && ([ -d vagdhenu ] || git clone -q https://github.com/prathoshap/vagdhenu.git)')
sh('cd /content/work/vagdhenu && git checkout -q 8bd7733dd1aba6352235fe83eb3dfac322a343eb')
sh('cd /content/work/vagdhenu && ([ -d BigVGAN ] || git clone -q --depth 1 https://github.com/NVIDIA/BigVGAN.git) && ([ -d .venv ] || uv venv -q --python 3.10 .venv)')
# PyTorch 2.8.0 as in the engine's public demo. The 2.4.1 in its setup script no longer resolves.
sh('cd /content/work/vagdhenu && uv pip install -q --python .venv/bin/python -r requirements.txt scipy "setuptools<81" torch==2.8.0 torchaudio==2.8.0')
FETCH = """
from huggingface_hub import hf_hub_download
for f in ['voice_steer_ema_2026-06-17.pt', 'voc_bigvgan_EMA_2026-06-11.pth', 'vocab.txt']:
    hf_hub_download('prathoshap/vagdhenu', f, revision='0b8b7474c1899471b3d2b6a3ee919ab6c9373ebc', local_dir='models')
"""
open('/content/work/fetch.py', 'w').write(FETCH)
sh('cd /content/work/vagdhenu && .venv/bin/python ../fetch.py')
print('Ready')'''

WORKER = '''import json, os, sys, time
sys.path[:0] = ['/content/work/vagdhenu/src', '/content/work/vagdhenu/BigVGAN']
import numpy as np, soundfile as sf
from render_core import Renderer
part, parts = int(sys.argv[1]), int(sys.argv[2])
jobs = json.load(open('/content/work/passages.json'))[part::parts]
out = '/content/work/out'
M = '/content/work/vagdhenu/models/'
renderer = Renderer(M + 'voice_steer_ema_2026-06-17.pt', M + 'voc_bigvgan_EMA_2026-06-11.pth',
                    '/content/work/vagdhenu/src/reference_bank/bank.json', vocab_file=M + 'vocab.txt')
begun, made = time.time(), 0
for i, job in enumerate(jobs, 1):
    target = f"{out}/{job['name']}.flac"
    if os.path.exists(target): continue
    try:
        rate, wave = renderer.render_one(job['text'], job['meter'], seed=60, no_sandhi=False)
        if not np.isfinite(wave).all() or np.std(wave) < .012 or len(wave) < rate * .45: raise ValueError('bad audio')
        sf.write(target + '.part', wave, rate, format='FLAC'); os.replace(target + '.part', target)
        made += 1
        left = (time.time() - begun) / made * (len(jobs) - i) / 60
        print(f"GPU {part}: {i}/{len(jobs)} chapter {job['chapter']} mantra {job['n']}, about {left:.0f} min left", flush=True)
    except Exception as problem:
        print('FAILED chapter', job['chapter'], 'mantra', job['n'], repr(problem), flush=True)
'''

RUN = '''#@title 2. Render (keep this tab open; run it again to carry on)
import json, os, subprocess, threading
os.makedirs('/content/work/out', exist_ok=True)
PASSAGES = json.loads(r"""@@PASSAGES@@""")
json.dump(PASSAGES, open('/content/work/passages.json', 'w'), ensure_ascii=False)
open('/content/work/worker.py', 'w').write(@@WORKER@@)
count = len(subprocess.run(['nvidia-smi', '-L'], capture_output=True, text=True).stdout.strip().splitlines())
def follow(process):
    for line in process.stdout:
        if line.startswith(('GPU', 'FAILED', 'Traceback')) or 'Error' in line: print(line, end='')
running = []
for i in range(count):
    p = subprocess.Popen(['/content/work/vagdhenu/.venv/bin/python', '-u', '/content/work/worker.py', str(i), str(count)],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env={**os.environ, 'CUDA_VISIBLE_DEVICES': str(i), 'MPLBACKEND': 'agg'})
    t = threading.Thread(target=follow, args=(p,)); t.start(); running.append((p, t))
try:
    for p, t in running: p.wait(); t.join()
finally:
    for p, _ in running: p.terminate()
made = [f for f in os.listdir('/content/work/out') if f.endswith('.flac')]
print(len(made), 'of', len(PASSAGES), 'passages ready')'''

SAVE = '''#@title 3. Download the finished passages (works part-way too)
import os, zipfile
from google.colab import files
with zipfile.ZipFile('/content/durga-passages.zip', 'w') as z:
    for f in sorted(os.listdir('/content/work/out')):
        if f.endswith('.flac'): z.write('/content/work/out/' + f, f)
files.download('/content/durga-passages.zip')'''

def notebook():
    sys.path.insert(0, str(Path.home()/'vagdhenu/src'))
    from chant_text import detect_meter_key
    jobs, seen = [], set()
    for chapter, n, text in passages():
        if name(text) in seen or (dry/f'{name(text)}.flac').exists(): continue
        seen.add(name(text))
        meter = detect_meter_key(text) or ('anushtubh' if len(text) < 90 else 'vasantatilaka')  # as in render_devi.py
        jobs.append(dict(chapter=chapter, n=n, name=name(text), meter=meter, text=text))
    run = RUN.replace('@@WORKER@@', repr(WORKER)).replace('@@PASSAGES@@', json.dumps(jobs, ensure_ascii=False))
    code = lambda text: dict(cell_type='code', metadata={}, execution_count=None, outputs=[], source=text.splitlines(True))
    intro = ('# Durgā Saptaśatī passages\n\nChoose **Runtime > Change runtime type > T4 GPU**, then **Runtime > Run all**. '
             'Your browser downloads `durga-passages.zip` at the end.')
    book = dict(nbformat=4, nbformat_minor=0, cells=[dict(cell_type='markdown', metadata={}, source=[intro]),
                code(SETUP), code(run), code(SAVE)],
                metadata=dict(accelerator='GPU', colab=dict(gpuType='T4', provenance=[]),
                              kernelspec=dict(name='python3', display_name='Python 3')))
    target = root/'Archive/durga-colab.ipynb'
    target.write_text(json.dumps(book, ensure_ascii=False, indent=1))
    print(len(jobs), 'passages in', target)

def bring_back(archive):
    import numpy as np, soundfile as sf
    wanted = {name(text): (c, n, text) for c, n, text in passages()}
    added = kept = 0
    problems = []
    with zipfile.ZipFile(archive) as z:
        for item in z.infolist():
            found = re.fullmatch(r'([0-9a-f]{20})\.flac', item.filename)
            if not found or found[1] not in wanted or item.file_size > 20_000_000:
                problems.append(f'not expected: {item.filename[:60]}'); continue
            target = dry/item.filename
            if target.exists(): kept += 1; continue
            chapter, n, text = wanted[found[1]]
            data = z.read(item)
            try:
                wave, rate = sf.read(io.BytesIO(data), dtype='float32')
                syllables = len(re.findall('[अ-औक-ह]', text)) - text.count('्')
                pace = len(wave) / rate / max(1, syllables)
                if rate != 24000 or wave.ndim != 1 or not np.isfinite(wave).all() or np.std(wave) < .012 or not .15 < pace < .6:
                    raise ValueError(f'rate {rate}, {pace:.2f} s per syllable')
            except Exception as problem:
                problems.append(f'chapter {chapter} mantra {n}: {problem}'); continue
            part = target.with_suffix('.cloud')
            part.write_bytes(data); part.replace(target); added += 1
    print(f'{added} added, {kept} already here')
    for problem in problems: print('Skipped', problem)
    missing = {}
    for c, n, text in passages():
        if not (dry/f'{name(text)}.flac').exists(): missing[c] = missing.get(c, 0) + 1
    ready = [c for c in range(2, 14) if c not in missing]
    print('Still to render:', ', '.join(f'chapter {c} ({k})' for c, k in sorted(missing.items())) or 'nothing')
    if ready: print('Add the tanpura with:\n  ~/vagdhenu/.venv/bin/python -u scripts/render_devi.py', *ready)

if sys.argv[1:] == ['notebook']: notebook()
elif len(sys.argv) == 3 and sys.argv[1] == 'import': bring_back(sys.argv[2])
else: sys.exit(__doc__)
