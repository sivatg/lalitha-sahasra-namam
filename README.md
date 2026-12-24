# Devī Pārāyaṇa

[Open the PWA](https://devi-parayana.sivakumar-tg.workers.dev/). An offline Capacitor and web reader for Lalitā Sahasranāmam, Durgā Saptaśatī and Saptaślokī Durgā. Positions, settings and bookmarks stay on this device.

## Local web preview

```bash
npm run build:web
python3 -m http.server 8000 --directory www
```

Open `http://localhost:8000`. After the service worker finishes installing, all texts, the opening of Lalitā and Saptaślokī are available offline. Durgā chapter recordings stream until you keep them from the Durgā page (`recordings.js`). Kept recordings survive app updates, and a copy is dropped when its recording is replaced.

## Publish on Cloudflare

Run `npm run build:web` and then `../sandhyavandanam/node_modules/.bin/wrangler deploy`. Only `www/` is deployed to the dedicated `devi-parayana` Worker. The service worker precaches the release under a content hash. The manifest has direct shortcuts to both texts and the seven verses.

## Text and data

- The chant text follows the [Sanskrit Documents stotram](https://sanskritdocuments.org/doc_devii/lalita.html). It contains four Dhyānam verses, 182 numbered ślokas, and the concluding couplet. Paired passages in the study edition retain their existing IDs and name ranges.
- Name-by-name study glosses and word divisions come from the [Swamy Uma study edition](https://swamyuma.github.io/lalitha-sahasra-namam/).
- `npm run extract` regenerates `data/verses.json`.
- `npm run validate` checks all 1,000 name numbers, script integrity, NFC normalization, and aligned word divisions.
- `npm run icons` regenerates the web, home-screen, and Android launcher icons from `icon.svg`.

## Daily use

The look follows [the design language](docs/DESIGN-LANGUAGE.md). Read it before changing a screen or adding a picture.

There is one reading and listening screen (`listen.js`, `listen.css`) for Lalitā, each Durgā chapter and Saptaślokī. Home continues the last passage, the Durgā menu lists chapters and saved mantras, and Names searches the 1,000 names. The ribbons on Home and the Durgā page show each text to scale with a mark at your place. A card opens each new chapter when you read on into it. The Aa menu has script, companion IAST, scale, the part cards, Night or Paper, and offline status.

Toggles on the screen: **Picture**, **Meaning**, **All text** (one continuous scroll), **Hide text** (recite from memory, tap to reveal) and **Save**. Repeat cycles off, passage and, where line timings exist, line. Passages without a recording are read one at a time. Older `#chant`, `#practice` and `#learn` links open this screen.

| Platform | Playback | Input |
|---|---|---|
| Android | Media3 `RecitationService`: background, lock screen, audio focus, pause on headphone removal | Tap, swipe, system Back |
| Android TV | Same APK and service, with a leanback launcher entry | Hidden controls: Center plays, Left/Right change passage, Up/Down show controls. Media keys and Back |
| PWA | `<audio>` with Media Session and screen wake lock. iOS may still suspend background audio | Space, arrows, R, M, Esc |

The paintings change every 45 seconds and are matched to the text or chapter in `ART` and `CHAPTER_ART` in `listen.js`. They are AI-generated study illustrations that no practitioner has reviewed yet.

On a phone, swipe the text to change passage, and drag the handle above it to give the painting or the text more room.

## Durgā text and recitation

The thirteen chapters in `scripts/source/saptashati.txt` use the [recitation edition from Baba Rampuri](https://rampuri.com/durga-saptashati-text/), based on [Sanskrit Wikisource contributors, Mārkaṇḍeya Purāṇa 81–93](https://sa.wikisource.org/wiki/मार्कण्डेयपुराणम्) and the 1894 Nirṇaya Sāgar edition. Text, script adaptations and synthesized Durgā recitations are [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The recitation omits the bracketed optional half at 1.101 and rejoins typeset line breaks. Chapter 5 gives ranges for repeated salutations. There are 656 passages and 700 numbered mantras. The seven core verses are supplied without the prefatory dialogue or viniyoga.

Run `python3 scripts/build_devi.py` to regenerate all four scripts and verify every number and the seven source matches. Run `~/vagdhenu/.venv/bin/python scripts/render_devi.py` to render all chapters or append chapter numbers (0 for Saptaślokī). Completed dry passages stay under `Archive/dry/` for resumption. The renderer uses [Vāgdhenu](https://prathosh.in/vagdhenu/) MLX with sandhi and a 0.08 tanpura. Audio timings derive from the segment lengths. The web build checks each completed chapter against the text digest and cue count. These study renditions have not received teacher review.

The two main paintings draw on [Lalitā’s Dhyānam](https://sanskritdocuments.org/doc_devii/lalitacomplete.html) and Durgā’s lion in the Devī Māhātmya. Tiro font license files ship alongside the fonts.

## Opening recitation

`Archive/dry/opening-verses.mp3` preserves the original dry excerpt of Ślokas 1–5 from [Ram Karan Sharma’s Lalitā Sahasranāma, Part 2](https://mywhatever.com/home/sanskrit/ram-karan-sharma-archive/rks-original-mywhatever-collection/lalita-sahasranama/), recorded June 30, 2009 in San Francisco and published by MyWhatever.com. The app trims the source to 01:17.72–02:31.91 and encodes it as mono MP3. This audio excerpt is licensed under [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/) per the [publisher’s usage agreement](https://mywhatever.com/home/sanskrit/). In `recitation-cues.js` each array marks the two spoken line starts and the passage end, relative to the excerpt. The opening spoken dedication precedes the excerpt, which begins with Śrīmātā.

The distributed adaptation `audio/opening-sruti.mp3` adds Vāgdhenu tanpura under the voice and retains CC BY-NC-SA 3.0. The renderer uses the same Śruti underlay as Sandhyavandanam, with Sa detected at 122.41 Hz and level 0.08. It verifies the decoded duration and peak before replacing the mix. The web and Android builds exclude the dry archive.

To reproduce locally, use `~/vagdhenu/.venv/bin/python scripts/render-sruti.py` with FFmpeg and the shared mixer at `~/.grok/skills/sruti-underlay/scripts/add_sruti.py`. The renderer always starts from the archived source.

## Android

- `npm run cap:sync` packages the shared web assets and synchronizes the Android wrapper.
- `npm run verify:android` builds the debug APK and runs Android unit tests. It requires JDK 21 and the Android SDK.
