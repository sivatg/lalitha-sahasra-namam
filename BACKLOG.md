# Remaining work

## P0 · Immersive recitation and contextual meaning

Build a focused, full-screen audio experience for Lalitā Sahasranāmam, Durgā Saptaśatī and Saptaślokī Durgā.

- Use original, text-specific Pattachitra artwork as the listening backdrop. Match the visual scene to the hymn, chapter or narrative episode. Keep controls and text legible over the artwork, with a quiet display option for uninterrupted listening.
- Provide reliable play/pause, seeking, previous/next passage, repeat, speed, progress and background playback where supported. Keep the current chapter, verse and listening position visible, and retain them across navigation and app restarts.
- Display the current śloka in the selected script, with optional IAST and phrase highlighting synchronized to the audio. Make script choice and text scale consistent across the player and reader.
- Include an English meaning for each passage beside or beneath its Sanskrit text. Source meanings to a named, reputable translation or commentary, cite the edition and translator, and distinguish literal translation from explanatory notes. Do not present generated prose as an authoritative translation. Where no reviewed meaning is available, label it clearly as unavailable or unreviewed.
- Support offline playback and reading in the installed PWA and Android app. Download or precache a chapter deliberately, show its availability, and make playback state recoverable after an interruption.
- Validate the experience at phone and tablet sizes, in all four scripts, with large text, reduced motion, keyboard and screen-reader controls, offline launch, and a physical-device audio session. Have Sanskrit pronunciation and meanings reviewed by qualified readers before labeling them authoritative.

## P0 · Immersive Android TV app

Deliver a dedicated TV APK for recitation and study from across the room.

- Shape the layout for landscape screens and viewing distance, with large readable śloka text, contextual Pattachitra artwork, restrained information density and a clear audio focus.
- Make every workflow usable with a D-pad and standard TV remote. Provide visible focus, predictable directional movement, large focus targets, Back behavior and no touch-only controls.
- Keep playback controls, chapter and verse selection, script choice, meanings and saved position reachable without leaving the listening experience. Support play/pause, seek, repeat and previous/next passage from the remote.
- Keep typography, artwork and controls fluid across common TV resolutions and overscan areas. Respect TV safe areas and handle audio focus, interruptions, resume and screen sleep appropriately.
- Bundle or deliberately cache the text, artwork and available Śruti audio for offline use. Keep TV behavior in parity with the approved phone experience where the remote permits it.
- Test on an Android TV emulator and physical TV device at 720p and 1080p with D-pad-only navigation, text scaling, audio focus changes and offline launch before release.

## Durgā Saptaśatī audio

- Resume `~/vagdhenu/.venv/bin/python -u scripts/render_devi.py` when long rendering is requested. It resumes from verified dry FLAC passages in `Archive/dry/devi/` and existing chapter masters.
- Render full audio for Saptaśatī chapters 1–13. Chapter 1 currently contains a six mantra excerpt. Its full text is already available in the reader.
- Tune chapter audio with the same Vāgdhenu tanpura underlay, retain dry versions, and check each rendered passage and chapter mix before publishing.
- Run `npm run build:web`, sync Android, deploy the Cloudflare PWA, and verify chapter playback and verse following after each completed chapter.
- Ask a Sanskrit recitation teacher to review pronunciation, sandhi and pacing before presenting the generated chant as an authoritative recitation.

## Editorial review

- Review the full 656 passage text, grouped mantra ranges, transliterations and four script conversions against a chosen printed edition and recitation lineage.
- Confirm whether the bracketed optional half verse at 1.101 should remain omitted, as it is in the current reader.
- Review generated Pattachitra inspired Lalitā and Durgā artwork with an Odisha Pattachitra practitioner if cultural approval is desired.
- Test installed PWA and Android behavior on physical devices, including offline first launch, large text, keyboard use and audio backgrounding.
