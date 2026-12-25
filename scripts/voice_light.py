"""Measures how loud the voice is through each recording, so that the shrine's lamps can follow it.

Run python3 scripts/voice_light.py after a render. Needs ffmpeg. Writes data/voice-light.json: ten values a second, 0 to 255."""
import array, base64, json, subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
RATE, STEP = 4000, 400
out = {}
for file in sorted((root/'audio').glob('*.mp3')):
    if file.stem.startswith('devi-') and not file.with_suffix('.json').exists(): continue  # still being rendered
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(file), '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'], check=True, capture_output=True).stdout
    wave = array.array('h', raw)
    loud = [(sum(x * x for x in wave[i:i + STEP]) / STEP) ** .5 for i in range(0, len(wave), STEP)]
    ranked = sorted(loud)
    low, high = ranked[len(ranked) // 20], ranked[len(ranked) * 19 // 20]  # the tanpura between lines, and the full voice
    out[file.stem] = base64.b64encode(bytes(int(255 * min(1, max(0, (x - low) / (high - low)))) for x in loud)).decode()
    print(f'{file.stem}: {len(loud) / 10:.1f} s')
(root/'data/voice-light.json').write_text(json.dumps(out))
