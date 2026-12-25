#!/bin/bash
# Publishes the committed app: checks, builds, pushes and deploys. It stops if the newest entry in data/whats-new.json is
# already live, so every release tells readers what changed. Open apps then refresh by themselves (updates.js).
set -euo pipefail
cd "$(dirname "$0")/.."
LIVE=https://devi-parayana.sivakumar-tg.workers.dev
[ "$(git branch --show-current)" = main ] || { echo "Not on main"; exit 1; }
npm run -s validate | tail -1
npm run -s build:web
[ -z "$(git status --porcelain | grep -vE 'Archive/dry/|audio/devi-')" ] || { echo "Commit or set aside these first:"; git status --short | grep -v 'Archive/dry/'; exit 1; }
id() { python3 -c 'import json,sys; print(json.load(sys.stdin)[0]["id"])' 2>/dev/null || true; }
new=$(id < data/whats-new.json); old=$( (curl -sS "$LIVE/data/whats-new.json" || echo offline) | id)
[ -n "$new" ] && [ "$new" != "$old" ] || { echo "Add an entry to data/whats-new.json: $old is already live"; exit 1; }
git push -q origin main
../sandhyavandanam/node_modules/.bin/wrangler deploy | grep -E "Current Version|workers.dev"
echo "Live: $(curl -fsS "$LIVE/data/whats-new.json" | id)"
