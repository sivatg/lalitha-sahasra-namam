"""Resumable Vāgdhenu render. Only the verified Śruti masters go into audio/."""
import json, sys, subprocess, tempfile, hashlib
from pathlib import Path
import numpy as np
import soundfile as sf

root = Path(__file__).resolve().parents[1]
vg = Path.home()/'vagdhenu'
sys.path[:0] = [str(vg/'src'),str(Path.home()/'.grok/skills/sruti-underlay/scripts')]
from vagdhenu_mlx import Renderer, detect_meter_key, renderer as engine
import add_sruti as mixer

chapters = json.loads((root/'data/devi.json').read_text())
archive = root/'Archive/dry'
renderer = None
# Every recording has this Sa. Measured from the pitch of all the voices together (docs/research/tuning.md). Reading it
# from one passage can be off by a whole note, where the passage lingers on Ri or Ni.
SA = 171.5

def whole_lines(voice, text):
    """Vāgdhenu keeps an opening s/ś/h only on line 1 and a final t/k only on the last line. Keep both on every line."""
    lines = engine.split_padas(text)
    def stitch(segs, gaps, fric=False, halant=False):
        assert len(segs) == len(lines)
        out = []
        for line, y, gap in zip(lines, segs, gaps):
            first = (engine.PT.align_slp1(line) or ' ')[0]
            out += [engine.gate(y, fric=first in 'Szsh', halant=len(gap) > int(voice.gap*engine.SR)), gap]
        return np.concatenate(out[:-1])
    return stitch

def render(text, target, meter=None, seed=60):
    global renderer
    if not target.exists():
        if renderer is None:
            renderer = Renderer(str(vg/'models/mlx'))
        meter = meter or detect_meter_key(text) or ('anushtubh' if len(text)<90 else 'vasantatilaka')
        renderer._stitch = whole_lines(renderer, text)
        rate, wave = renderer.render_one(text,meter,seed=seed,no_sandhi=False)
        if not np.isfinite(wave).all() or np.std(wave)<.012 or len(wave)<rate*.45:
            raise ValueError(target)
        temp = target.with_suffix('.part.flac')
        sf.write(temp,wave,rate)
        temp.replace(target)
    return sf.read(target,dtype='float32')

def master(chapter, rows):
    dest = root/'audio'/f'devi-{chapter}.mp3'
    key = dest.with_suffix('.json')
    digest = hashlib.sha256(json.dumps(rows,ensure_ascii=False).encode()).hexdigest()
    if key.exists() and dest.exists() and (made := json.loads(key.read_text()))['digest']==digest and made.get('voice'):
        return
    segments, cues = [], [0]
    for idx,row in enumerate(rows):
        text = row['scripts']['dev']
        name = hashlib.sha256(text.encode()).hexdigest()[:20]
        src = archive/'devi'/f'{name}.flac'
        for j,short in enumerate(chapters[0]):
            if text == short['scripts']['dev'] and (archive/'sapta'/f'{j+1}.wav').exists():
                src = archive/'sapta'/f'{j+1}.wav'
        wave, sr = render(text, src)
        if segments and sr!=rate: raise ValueError('sample rate mismatch')
        rate = sr
        wave = wave * min(.94 / max(.001,np.abs(wave).max()), .135 / max(.001,np.std(wave)))
        segments.extend([wave,np.zeros(int(rate*.38),np.float32)])
        cues.append(cues[-1]+len(wave)+len(segments[-1]))
        print(chapter,row['n'],len(wave)/sr,src.name,flush=True)
    voice = np.concatenate(segments)
    mixed = mixer.mix(voice, 0, 0)  # the voice alone: the app plays the tanpura beside it, at this Sa and at the volume chosen there
    with tempfile.TemporaryDirectory(dir=root/'audio') as tmp:
        wav = Path(tmp)/'master.wav'
        mp3 = wav.with_suffix('.mp3')
        sf.write(wav,mixed*.91,rate,subtype='FLOAT')
        subprocess.run(['ffmpeg','-loglevel','error','-i',str(wav),'-ar','48000','-b:a','96k',str(mp3)],check=True)
        check, sample = sf.read(mp3)
        print('check',sample,rate,len(check),len(voice),np.max(np.abs(check)),flush=True)
        if sample!=48000 or len(check)*rate!=len(voice)*sample or not 0<np.max(np.abs(check))<1 or mp3.stat().st_size>24*1024**2:
            raise ValueError('encode verification failed')
        mp3.replace(dest)
        metadata=dict(voice=True,sa=SA,cues=[round(c/rate,5) for c in cues],digest=digest)
        (Path(tmp)/'cues.json').write_text(json.dumps(metadata))
        (Path(tmp)/'cues.json').replace(key)
    print('MASTER',chapter,SA,cues[-1]/rate,flush=True)

(archive/'devi').mkdir(parents=True,exist_ok=True)
if __name__ == '__main__':
    if sys.argv[1:2] == ['--excerpt']:
        i, length = map(int, sys.argv[2:])
        if not 0 < length < len(chapters[i]) or (root/'audio'/f'devi-{i}.json').exists():
            raise ValueError('Excerpt must be shorter than the chapter and cannot overwrite a master')
        master(i,chapters[i][:length])
    else:
        for i in (map(int,sys.argv[1:]) if len(sys.argv)>1 else range(14)):
            master(i,chapters[i])
