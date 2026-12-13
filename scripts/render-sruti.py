"""Run with ~/vagdhenu/.venv/bin/python scripts/render-sruti.py."""
from pathlib import Path
import subprocess
import sys
import tempfile
import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path.home() / '.grok/skills/sruti-underlay/scripts'))
import add_sruti as mixer

root = Path(__file__).resolve().parents[1]
source = root / 'Archive/dry/opening-verses.mp3'
voice, sr, _ = mixer.load_mono(source)
sa = mixer.detect_sa(voice, sr)
mix = mixer.mix(voice, mixer.synthesize_tanpura(len(voice), sr, sa), .08)
with tempfile.TemporaryDirectory(dir=root / 'audio') as tmp:
    wav = Path(tmp) / 'mix.wav'
    mp3 = wav.with_suffix('.mp3')
    sf.write(wav, mix * .95, sr, subtype='FLOAT')
    subprocess.run(['ffmpeg','-v','error','-i',str(wav),'-b:a','128k',str(mp3)],check=True)
    decoded, rate, _ = mixer.load_mono(mp3)
    peak = np.max(np.abs(decoded))
    if rate != sr or decoded.shape != voice.shape or not 0 < peak < 1:
        raise ValueError('Invalid render')
    print(f'Sa {sa:.2f} Hz, {len(decoded)} samples at {rate} Hz, peak {peak:.4f}')
    mp3.replace(root / 'audio/opening-sruti.mp3')
