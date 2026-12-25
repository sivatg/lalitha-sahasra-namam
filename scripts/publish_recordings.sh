#!/bin/bash
# Publishes the Lalitā ślokas ready so far, and complete Durgā chapters up to the number in durga-up-to.txt.
# It commits, pushes and deploys. Rendering can go on meanwhile. Any failed check stops it before the push.
set -euo pipefail
cd "$(dirname "$0")/.."
PY="$HOME/vagdhenu/.venv/bin/python"
[ "$(git branch --show-current)" = main ] || { echo "Not on main"; exit 1; }
[ -z "$(git diff --cached --name-only)" ] || { echo "Something is already staged"; exit 1; }
# The whole folder is deployed, so unfinished work must be set aside first.
[ -z "$(git status --porcelain | grep -vE 'Archive/dry/|audio/|data/tracks.json')" ] || { echo "Commit or set aside these first:"; git status --short | grep -vE 'Archive/dry/|audio/|data/tracks.json'; exit 1; }
"$PY" scripts/render_lalita.py --ready | tail -1
"$PY" scripts/render_lalita.py --use
"$PY" scripts/line_cues.py
python3 scripts/voice_light.py
python3 scripts/recording_news.py
npm run -s validate | tail -1
npm run -s build:web
find Archive/dry/devi Archive/dry/lalita -name '*.flac' ! -name '*.part.flac' -print0 | xargs -0 git add
for i in $(seq 0 "$(cat scripts/durga-up-to.txt)"); do for f in audio/devi-$i.mp3 audio/devi-$i.json audio/devi-$i.lines.json; do [ ! -f $f ] || git add $f; done; done
git add audio/lalita.mp3 data/voice-light.json data/whats-new.json recitation-cues.js
[ ! -f data/tracks.json ] || git check-ignore -q data/tracks.json || git add data/tracks.json
if git diff --cached --quiet; then echo "Nothing new to publish"; exit 0; fi
last=$(grep -oE '^  [SD][0-9]+' recitation-cues.js | tail -1 | tr -d ' ')
chapters=$(git ls-files 'audio/devi-*.mp3' | grep -oE '[0-9]+\.mp3' | sed 's/\.mp3//' | sort -n | grep -v '^0$' | paste -sd, -)
git commit -q -m "Publish recordings: Lalitā to $last, Durgā chapters $chapters

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
git push -q origin main
../sandhyavandanam/node_modules/.bin/wrangler deploy | tail -3
