# Śrī Lalitā Sahasranāmam — Chant & Study Sanctuary

Offline-first PWA and Capacitor Android app featuring the Dhyānam invocation and all 1,000 Nāmas across 179 Ślokas in Devanagari, IAST, Tamil, and Telugu with aligned Sandhi-split inspection, word-by-word meanings, and a 108-bead Japa Mala counter.

## Local Web Server
```bash
python3 -m http.server 8000
```
Open `http://localhost:8000` in Safari, Chrome, or Edge.

## Data & Assets
- `npm run extract` (`python3 scripts/extract_verses.py`) — builds `data/verses.json` from `scripts/source/swamyuma-index.html` and the Dhyānam verse with NFC normalization and multi-script Sandhi alignment.
- `npm run validate` (`python3 scripts/validate_verses.py`) — validates NFC normalization, script purity, Tamil superscript ordering, contiguous Nāmas `1..1000`, and Sandhi segment parity across all 4 scripts.
- `npm run icons` (`python3 scripts/generate_icons.py`) — generates `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, and `apple-touch-icon.png` from the Sri Chakra vector design (`icon.svg`).

## Capacitor Android
- `npm run cap:sync` — builds `www/` with runtime web assets and syncs the `android/` project.
- `npm run verify:android` — runs `./gradlew assembleDebug testDebugUnitTest` (requires JDK 21 and Android SDK `local.properties`).
