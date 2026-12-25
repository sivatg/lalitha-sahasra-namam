#!/bin/bash
# Renders Durgā Saptaśatī chapters in a normal terminal. Nothing is published.
#   ./scripts/render_chapters.sh          chapters 2 to 13
#   ./scripts/render_chapters.sh 4 5      only these chapters
# Stop with Ctrl-C. Run it again to carry on: finished passages and chapters are reused.
cd "$(dirname "$0")/.." || exit 1
PY="$HOME/vagdhenu/.venv/bin/python"
LOG=Archive/render.log
[ $# -gt 0 ] || set -- 2 3 4 5 6 7 8 9 10 11 12 13
for c in "$@"; do
  case $c in [1-9]|1[0-3]) ;; *) echo "Not a chapter: $c (use 1 to 13)"; exit 1;; esac
done
[ -x "$PY" ] || { echo "Vāgdhenu was not found at $PY"; exit 1; }
command -v ffmpeg >/dev/null || { echo "ffmpeg was not found"; exit 1; }

trap 'echo; echo "Stopped. Run the same command to carry on."; exit 130' INT TERM
caffeinate -i -w $$ &   # keeps the Mac awake until this script ends
busy() { pgrep -f 'python.*(render_devi|render_lalita|offline-audio|rig-sama/batch)\.py' >/dev/null; }
if busy; then
  echo "Another recording job is using the voice engine. Waiting for it to finish."
  while busy; do sleep 20; done
fi
failed=()
for c in "$@"; do
  echo "== Chapter $c, started $(date '+%H:%M')" | tee -a "$LOG"
  "$PY" -u scripts/render_devi.py "$c" 2>&1 | tee -a "$LOG"
  if [ "${PIPESTATUS[0]}" -eq 0 ]; then echo "== Chapter $c ready: audio/devi-$c.mp3" | tee -a "$LOG"
  else failed+=("$c"); echo "== Chapter $c did not finish, going on to the next" | tee -a "$LOG"; fi
done
if [ ${#failed[@]} -gt 0 ]; then echo "Not finished: ${failed[*]}. Run: ./scripts/render_chapters.sh ${failed[*]}"; exit 1; fi
echo "All done: chapters $*"
