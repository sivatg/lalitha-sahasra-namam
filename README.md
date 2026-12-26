# Devī Pārāyaṇa

[Open the PWA](https://devi-parayana.sivakumar-tg.workers.dev/). An offline Capacitor and web reader for Lalitā Sahasranāmam, Durgā Saptaśatī and Saptaślokī Durgā. Positions, settings and bookmarks stay on this device.

## Local web preview

```bash
npm run build:web
python3 -m http.server 8000 --directory www
```

Open `http://localhost:8000`. After the service worker finishes installing, all texts and Saptaślokī are available offline. The Lalitā and Durgā chapter recordings stream until you keep them, from the listening screen and the Durgā page (`recordings.js`). Kept recordings survive app updates, and a copy is dropped when its recording is replaced.

## Publish on Cloudflare

Run `npm run build:web` and then `../sandhyavandanam/node_modules/.bin/wrangler deploy`. Only `www/` is deployed to the dedicated `devi-parayana` Worker. The service worker precaches the release under a content hash. The manifest has direct shortcuts to both texts and the seven verses.

## Text and data

- The chant text follows the [Sanskrit Documents stotram](https://sanskritdocuments.org/doc_devii/lalita.html). It contains four Dhyānam verses, 182 numbered ślokas, and the concluding couplet. Paired passages in the study edition retain their existing IDs and name ranges.
- The meaning of each name is R. Ananthakrishna Sastry’s, from the English translation of Bhāskararāya’s *Saubhāgyabhāskara* ([2nd edition, 1925](https://archive.org/details/pli.kerala.rare.25882)). The text comes through [Uma Nagaswamy’s study edition](https://swamyuma.github.io/lalitha-sahasra-namam/), which cuts some headings short or puts them under the wrong name. `scripts/source/sastry-1925.json` holds the corrections, made against the scan. Keep Sastry’s wording. Only the spelling of Sanskrit words is changed.
- The study edition’s own unsigned sentences and verse summaries are not used. Its word divisions and word notes are, with credit.
- Sastry translates only the first Dhyānam verse. The other three have no English, and the screen says so. Never fill a gap with generated prose.
- The 13 Durgā chapters have F. Eden Pargiter’s English, from his [*Mārkaṇḍeya Purāṇa*](https://archive.org/details/cu31924022991974) (1904). `scripts/match_pargiter.py` cuts his prose at the points listed in `scripts/source/pargiter-1904/`, without rewording it, and writes `data/devi-en.json`. The corrections made to the text are listed there too. The seven Saptaślokī verses take their English from the same chapters. A Sanskrit reader has not yet checked which words go with which mantra.
- `npm run extract` regenerates `data/verses.json`.
- `npm run validate` checks all 1,000 name numbers, script integrity, NFC normalization, and aligned word divisions.
- `npm run icons` regenerates the web, home-screen, and Android launcher icons from `icon.svg`.

## Daily use

The look follows [the design language](docs/DESIGN-LANGUAGE.md). Read it before changing a screen or adding a picture.

There is one reading and listening screen (`listen.js`, `listen.css`) for Lalitā, each Durgā chapter and Saptaślokī. Home keeps the two texts recited in one sitting, Lalitā and Saptaślokī, apart from Saptaśatī, which is read chapter by chapter. Each recorded passage shows the time it starts at in the recording. A verse is sized to fit its room, and a long word is divided only between syllables (`fit` and `divide` in `listen.js`). Home continues the last passage, the Durgā menu lists chapters and saved mantras, and Names searches the 1,000 names. The ribbons on Home and the Durgā page show each text to scale with a mark at your place. A card opens each new chapter when you read on into it. The Aa menu has script, companion IAST, scale, the part cards, Night or Paper, and offline status.

**Pūjāgṛha** (`shrine` in the code; the name is explained in [docs/research/pujagrha.md](docs/research/pujagrha.md)) shows the same recitation in a stone pavilion in a temple tank at night. The card on Home rings the bell and opens the doors on the text you are chanting. You light the lamp to begin. Then one clay lamp is lit on the water for each of the thousand names, or for each of the 700 mantras, up to your place, and together they form a lotus. Buttons ring the bell, offer flowers, and close with the ārati at any point. Continue on Home opens the text without it. Dragging looks around. `shrine/scene.src.js` is the scene, made with three.js, and `node scripts/build_shrine.mjs` bundles it into `shrine.js`. `shrine-view.js` ties it to the text. Without WebGL 2 the option is hidden and the paintings remain. After a new render, run `~/vagdhenu/.venv/bin/python scripts/voice_light.py` so the lamps brighten with the voice. Lamps inside a recorded verse are spaced by the length of each name, not by marked timings.

In Lalitā an arch shows the way through the thousand names, with the śloka, its names and, once the whole hymn is recorded, the minutes left. Tap it to go to another place. The arch and numbering follow Sandhyavandanam's Viṣṇu Sahasranāma.

Lalitā can be chanted straight to the names, or with the Pūrva Bhāga before them and the Uttara Bhāga after. The app asks once, and the choice can be changed in the arch sheet or in Aa. Sources: [docs/research/purva-uttara-bhaga.md](docs/research/purva-uttara-bhaga.md).

A text closes with `finish.js`: the ārati, a prayer for anything missed, today's lamp and the temple doors. Its order and sources are in [docs/research/finishing.md](docs/research/finishing.md).

Toggles on the screen: **Pūjāgṛha**, **Picture**, **Meaning**, **All text** (one continuous scroll), **Hide text** (recite from memory, tap to reveal) and **Save**. Repeat cycles off, passage and, where line timings exist, line. Passages without a recording are read one at a time, with a tanpura to chant with (`tanpura.js`, made on the device, pitch in the Aa menu). Older `#chant`, `#practice` and `#learn` links open this screen.

| Platform | Playback | Input |
|---|---|---|
| Android | Media3 `RecitationService`: background, lock screen, audio focus, pause on headphone removal | Tap, swipe, system Back |
| Android TV | Same APK and service, with a leanback launcher entry | Hidden controls: Center plays, Left/Right change passage, Up/Down show controls. Media keys and Back. OK on a search field opens the keyboard. Left opens the menu and Right returns to the same row. Far down a list, Back first goes to the top |
| PWA | `<audio>` with Media Session and screen wake lock. iOS may still suspend background audio | Space, arrows, R, M, Esc |

The paintings change every 45 seconds and are matched to the text or chapter in `ART` and `CHAPTER_ART` in `listen.js`. They are AI-generated study illustrations that no practitioner has reviewed yet.

On a phone, swipe the text to change passage, and drag the handle above it to give the painting or the text more room.

## Days, reminder and welcome

- `practice.js` keeps the log of days in the browser or app only. A day is lit after three minutes of recitation, at the end of a text, or by hand.
- The reminder starts at 6:00 PM on the device's clock. The phone app rings a notification (`ReminderReceiver.java`), within a few minutes of the time, and skips a day already chanted. The web app gets a push from `worker.js`: one Durable Object for each device holds the push address, time, time zone and last day chanted, and deletes them when the reminder is turned off. The signing key is the Cloudflare secret `PUSH_KEY`. If it is replaced, every reader has to turn the reminder on again. Where push is missing, such as Safari on iPhone before the app is on the Home Screen, the app offers a daily calendar event. While the web or TV app is open without a push, it rings a bell itself.
- `welcome.js` is the first visit. `bell.js` makes the bells. `scripts/render_bell.py` makes the notification sound.

## Publishing

Every release has an entry in `data/whats-new.json`, written for readers. Commit, then run `./scripts/release.sh`. It checks, builds, pushes and deploys, and stops if there is no new entry. `./scripts/publish_recordings.sh` writes its own entry. Open web apps load the new version by themselves (`updates.js`), but never during a recitation.

## Durgā text and recitation

The thirteen chapters in `scripts/source/saptashati.txt` use the [recitation edition from Baba Rampuri](https://rampuri.com/durga-saptashati-text/), based on [Sanskrit Wikisource contributors, Mārkaṇḍeya Purāṇa 81–93](https://sa.wikisource.org/wiki/मार्कण्डेयपुराणम्) and the 1894 Nirṇaya Sāgar edition. Text, script adaptations and synthesized Durgā recitations are [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The recitation omits the bracketed optional half at 1.101 and rejoins typeset line breaks. Chapter 5 gives ranges for repeated salutations. There are 656 passages and 700 numbered mantras. The seven core verses are supplied without the prefatory dialogue or viniyoga.

Run `~/vagdhenu/.venv/bin/python scripts/line_cues.py` after a render to light each line as it is sung.

Run `python3 scripts/build_devi.py` to regenerate all four scripts and verify every number and the seven source matches. Run `~/vagdhenu/.venv/bin/python scripts/render_devi.py` to render all chapters or append chapter numbers (0 for Saptaślokī). For a long unattended run, use `./scripts/render_chapters.sh` (chapters 2–13, or the numbers you give). It waits for other recording jobs, keeps the Mac awake and can be stopped and resumed. Completed dry passages stay under `Archive/dry/` for resumption. The renderer uses [Vāgdhenu](https://prathosh.in/vagdhenu/) MLX with sandhi, as the voice alone. Audio timings derive from the segment lengths. The web build checks each completed chapter against the text digest and cue count. These study renditions have not received teacher review.

The two main paintings draw on [Lalitā’s Dhyānam](https://sanskritdocuments.org/doc_devii/lalitacomplete.html) and Durgā’s lion in the Devī Māhātmya. The fonts are Arima, Anek, Noto Serif Tamil and Tiro, each under the SIL Open Font License; the license files ship alongside them.

## Lalitā recitation

`audio/lalita.mp3` holds the whole text, from the Dhyānam to the concluding couplet, in about 32 minutes. It is synthesized with [Vāgdhenu](https://prathosh.in/vagdhenu/) MLX as the voice alone; the app plays the tanpura beside it (`tanpura.js`), at the recording's Sa and the volume chosen in Aa. It is a study rendition and no teacher has reviewed it.

Run `~/vagdhenu/.venv/bin/python -u scripts/render_lalita.py` to render the whole text. It reuses the dry passages in `Archive/dry/lalita/`, so it can be stopped and run again. The result goes to `Archive/review/` with its line timings, and `--use` moves both into the app. `--check` shows how many pieces are ready, and `--ready` makes a recording of those. `./scripts/publish_recordings.sh` does all of this for Lalitā and the Durgā chapters up to the number in `scripts/durga-up-to.txt`, then commits, pushes and deploys.

`audio/purva.mp3` and `audio/uttara.mp3` are sung by `scripts/render_bhaga.py` and put together, with `bhaga-cues.js`, by `scripts/assemble_bhaga.py`.

## Android

- `npm run cap:sync` packages the shared web assets and synchronizes the Android wrapper.
- `npm run verify:android` builds the debug APK and runs Android unit tests. It requires JDK 21 and the Android SDK.
