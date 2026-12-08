# Śrī Lalitā Sahasranāmam

An offline-capable PWA and Capacitor Android app for chanting the stotram, practicing line by line, and studying the 1,000 nāmas in Devanagari, IAST, Tamil, and Telugu. Reading positions, bookmarks, and display settings stay on the device. The bundled opening recitation is available offline. External recordings and lessons require an internet connection.

## Local web preview

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`. After the service worker finishes installing, the text and practice tools are available offline.

## Deploy the PWA to Vercel

Import the repository with the app directory as the project root. `vercel.json` selects the Other framework preset, runs `npm run build:web`, and serves the static `www/` output. The web build uses only Node’s standard library and requires no environment variables. Android builds use the separate Capacitor workflow below.

## Text and data

- The chant text follows the [Sanskrit Documents stotram](https://sanskritdocuments.org/doc_devii/lalita.html). It contains four Dhyānam verses, 182 numbered ślokas, and the concluding couplet. Paired passages in the study edition retain their existing IDs and name ranges.
- Name-by-name study glosses and word divisions come from the [Swamy Uma study edition](https://swamyuma.github.io/lalitha-sahasra-namam/).
- `npm run extract` regenerates `data/verses.json`.
- `npm run validate` checks all 1,000 name numbers, script integrity, NFC normalization, and aligned word divisions.
- `npm run icons` regenerates the web, home-screen, and Android launcher icons from `icon.svg`.

## Opening recitation

`audio/opening-verses.mp3` excerpts Ślokas 1–5 from [Ram Karan Sharma’s Lalitā Sahasranāma, Part 2](https://mywhatever.com/home/sanskrit/ram-karan-sharma-archive/rks-original-mywhatever-collection/lalita-sahasranama/), recorded June 30, 2009 in San Francisco and published by MyWhatever.com. The app trims the source to 01:17.72–02:31.91 and encodes it as mono MP3. This audio excerpt is licensed under [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/) per the [publisher’s usage agreement](https://mywhatever.com/home/sanskrit/). In `recitation-cues.js` each array marks the two spoken line starts and the passage end, relative to the excerpt. The opening spoken dedication precedes the excerpt, which begins with Śrīmātā.

## Android

- `npm run cap:sync` packages the shared web assets and synchronizes the Android wrapper.
- `npm run verify:android` builds the debug APK and runs Android unit tests. It requires JDK 21 and the Android SDK.

## YouTube verse timings

The Listening Room follows the video clock when the current recording has timed verses. Each recording has its own cue map. Use **Verse timings** to import a JSON file or mark verse starts directly with the player. The app saves maps on the device and can export them for review.

The JSON format has a `videoId` and an ascending list of `[seconds, verseId]` cues. A `null` verse ID stops following during introductions, commentary, or at the end. A starting cue needs a later cue to establish the end of its interval. Example format with illustrative times:

```json
{
  "videoId": "FShZ6fCUcyw",
  "cues": [[60.2, "S1"], [67.8, "S2"], [75.1, null]]
}
```

The app ships without verified YouTube verse timings. The timestamps in the example only demonstrate the file format.

## Listening room artwork

The original square cover, [sripura-cover.webp](./sripura-cover.webp), depicts Śrīpura as a jewel pavilion among kadamba trees and lotus waters. The imagery comes from [Ślokas 22–23 of the stotram](https://sanskritdocuments.org/doc_devii/lalita.html). The visual research included the [Lalbhai Dalpatbhai Museum’s Chamba Tripurasundarī painting](https://ldmuseum.co.in/shaktirupa.php), a [Mewari folio of a palace in a lotus lake](https://www.bonhams.com/auction/23200/lot/100/folio-16-from-the-mewari-sakunavali-book-of-omensa-white-palace-in-a-lotus-lake-udaipur-circa-1720/), and recorded editions by the [Bombay Sisters](https://music.apple.com/in/album/lalitha-sahasranamam/1781376387) and [M.S. Sheela](https://theavdigital.in/products/lalitha-sahasranamam-by-m-s-sheela-sanskrit-music-s-y-krishnaswami).

<details>
<summary>Built-in ImageGen prompt</summary>

> Create an original square fine-art devotional album cover for Śrī Lalitā Sahasranāmam, inspired by ślokas 22–23. Visualize Śrīpura: a luminous jewel pavilion recalling Cintāmaṇi Gṛha, within a grove of recognizable kadamba trees with small spherical golden flower clusters, across the still nectar ocean filled with scarlet and pink lotus blossoms and deep jade leaves. Composition: a monumental, beautifully detailed gold-and-carnelian pillared Indian pavilion on a stepped island at the center, seen from a slightly elevated three-quarter viewpoint. A whole luminous vermilion sun frames its roof; concentric ornamental wave lines and banks of real lotus blossoms form flowing pathways across the ink-dark water. Layered pine-green and teal grove framing, deep aubergine at the edges, hand-applied gold leaf highlights and ruby accents. Render with the care of a museum-quality Indian painted folio, finely painted opaque gouache and burnished gold on paper, combined with a bold, modern record-cover silhouette and dramatic contrast. The composition should read from thumbnail size and enrich at full size. Keep the jewel pavilion and sun wholly within the central 55 percent of the canvas for responsive crops, with no empty area required for type. Make it richly detailed but poised and devotional, no people or deity figures, no oil lamp, no pseudo-yantra or textual symbols, no lettering, no border text, no logo, no watermark. An original interpretation, do not imitate or reproduce any existing cover or historical artwork.

</details>
