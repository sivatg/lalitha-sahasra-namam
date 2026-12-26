# Remaining work

## P1 · Simple start and the painted folio (published 25 December 2026)

- Done: Home with one question, a chanting screen with four worded controls, Tamil buttons and guide, and a new look. Reasons: `docs/research/painted-folio.md`.
- Published before a Tamil reader had checked the words (decided 25 December 2026). Reviewed by Claude against Android’s own Tamil the same day: 31 words corrected. Still to do: a Tamil reader checks `docs/tamil-labels.md`.
- Hand a phone to an older reader, say nothing, and see whether chanting starts. Ask which screen the first one stopped on.
- Try focus from the sofa on the Shield, and a real Android phone and iPhone.
- Not built: an option to hide the small numbers in Tamil (க², க³). Tamil for the days sheet, the sources page and the picture captions.

## P1 · Phone and TV experience

- Done 25 December 2026: two outside reviews of every screen (50 findings), each checked against the code. The confirmed ones are fixed.
- Kept on purpose: controls step back while chanting, Night is the default look, the TV bell starts switched on, the Pūrva and Uttara Bhāga switch applies at once, and Saptaślokī stays apart from the 13 chapters.
- Not built: marking the meaning of the name being sung, choosing one line to repeat with the remote, a Go to sheet with a preview for Durgā chapters, and Telugu and Kannada wording for the menus.
- Try with the real remote: All text, the ten-second steps on the time bar, and “Your remote” in the welcome.

## P1 · Days, reminder, welcome and updates

- Done 25 December 2026: log of days, 6 PM reminder, temple-door welcome with bells, one-tap script button, What's new, automatic refresh.
- Try the calendar reminder and the bells on a real iPhone and Android phone. The Android notification has only been tested on an emulator.
- Done 25 December 2026: web push for the PWA. Received in Chrome on a Mac. Try it on an iPhone (from the Home Screen) and an Android phone.

## P0 · Durgā Saptaśatī audio (paused)

- Published: chapters 1–4 and Saptaślokī. Chapters 5–13: the owner starts them by hand (decided 25 December 2026) with `./scripts/render_chapters.sh 5 6 7 8 9 10 11 12 13`. When they are ready, raise `scripts/durga-up-to.txt` and run `./scripts/publish_recordings.sh`. Finished passages in `Archive/dry/devi/` are reused.
- Dhyānam 1 was sung again on 26 December 2026, with breaths and with *saumyāṃ* put back (docs/research/dhyanam-1.md). Dhyānam 2, 3 and 4 were heard and accepted on 25 December 2026. Dhyānam 4 was sung again on 26 December 2026 for a lost syllable in *saśaracāpa*. The whole recording has now been compared with the text from machine transcripts (agy): no line loses its opening word, and ślokas 123, 140 and 142 were sung again for a blurred word. One doubt is left: in śloka 22 *śṛṅga* is written *śaṅga*, but so are most of eight other takes, and none was written correctly by both models, so it stays as it is until someone listens. Nobody has judged the sound by ear.
- Done 25 December 2026: the whole Lalitā recitation, with the Pūrva Bhāga and Uttara Bhāga. No recitation teacher has reviewed any recording. Dhyānam 2 and 4, whose metres the engine has no model for, are final for now (decided 25 December 2026). The final “k” of Durgā 1.48 is soft, but it is there.
- Recordings are published as they finish, without a listening step (decided 25 December 2026). `audio/lalita.mp3` is 22.9 MB, close to Cloudflare’s 25 MiB limit for one file.
- Keep the dry passages, and check each rendered passage and chapter mix before publishing.
- Done 24 December 2026: chapter recordings are no longer precached. They stream, and each one can be kept on the device from the Durgā page. Chapter 1 alone is 9.7 MB. “Keep all recordings” appears once two chapters exist.
- Run `npm run build:web`, sync Android, deploy the Cloudflare PWA, and verify chapter playback and verse following after each completed chapter.
- Ask a Sanskrit recitation teacher to review pronunciation, sandhi and pacing before presenting the generated chant as an authoritative recitation.

## P0 · Immersive recitation and contextual meaning

Depends on: nothing. Player work can proceed while audio renders.

Build a focused, full-screen audio experience for Lalitā Sahasranāmam, Durgā Saptaśatī and Durgā Saptaślokī.

Status: first version built (see "Daily use" in the README). Still open:

- Done 24 December 2026: every Lalitā meaning is now Sastry’s 1925 wording, credited on screen. 950 of the 1,000 headings were found in the scan and compared. The other 50 could not be located in its machine-read text, so each was read on the page image. 48 matched and two were corrected: 3 (“lion-throne”) and 271 (“Īśvarī. Ruler”).
- Dhyānam verses 2–4 need English from a named translator.
- All 13 Durgā chapters show F. Eden Pargiter’s 1904 English (24 December 2026). A Sanskrit reader still needs to check the matching: start from `docs/review/durga-english.html`. The seven Saptaślokī verses take theirs from the same chapters. Newer translations (Jagadīśvarānanda, Coburn) need the publisher’s permission.
- Confirm Sastry’s copyright position outside the United States. The 1925 book is old enough to be public domain there. India counts 60 years from the translator’s death, and the date was not found.
- Physical-device audio session on a phone and on iOS Safari, including lock screen, calls and headphones. TalkBack and VoiceOver pass.
- Practitioner review of the paintings, including whether Suratha, Samādhi, Viṣṇu and the gods should wear the sacred thread. None does now. If one is added it goes on the left shoulder (see `docs/DESIGN-LANGUAGE.md`).

- Use original, text-specific Pattachitra artwork as the listening backdrop. Match the visual scene to the hymn, chapter or narrative episode. Keep controls and text legible over the artwork, with a quiet display option for uninterrupted listening.
- Provide reliable play/pause, seeking, previous/next passage, repeat, speed, progress and background playback where supported. Keep the current chapter, verse and listening position visible, and retain them across navigation and app restarts.
- Display the current śloka in the selected script, with optional IAST and phrase highlighting synchronized to the audio. Make script choice and text scale consistent across the player and reader.
- Include an English meaning for each passage beside or beneath its Sanskrit text. Source meanings to a named, reputable translation or commentary, cite the edition and translator, and distinguish literal translation from explanatory notes. Do not present generated prose as an authoritative translation. Where no reviewed meaning is available, label it clearly as unavailable or unreviewed.
- Support offline playback and reading in the installed PWA and Android app. Keeping a chapter and showing its availability is built for the PWA, and Android bundles its recordings. Still open: check recovery after an interruption on a physical device.
- Checked 25 December 2026: the longest words of all four scripts at the largest text size (320 px phone and landscape phone), reduced motion, and keyboard use. Still to validate: tablet sizes, screen-reader controls, Android offline launch, and a physical-device audio session. Have Sanskrit pronunciation and meanings reviewed by qualified readers before labeling them authoritative.

## P1 · Editorial review

Runs alongside rendering and does not block it: passage audio is cached by text, so a correction re-renders only the changed passages. Complete before calling any text or chant authoritative.

- Review the full 656 passage text, grouped mantra ranges, transliterations and four script conversions against a chosen printed edition and recitation lineage.
- Confirm whether the bracketed optional half verse at 1.101 should remain omitted, as it is in the current reader.
- Review generated Pattachitra inspired Lalitā and Durgā artwork with an Odisha Pattachitra practitioner if cultural approval is desired.
- Test installed PWA and Android behavior on physical devices, including offline first launch, large text, keyboard use and audio backgrounding.

## P1 · Varalakṣmī Vratham pūjā vidhanam

Target: ready before the vratham, expected around August 2027 (confirm against a panchāṅgam). Start tradition research and vādhiyār outreach early, since review is likely to take the longest.

Create a complete, priest-guided Varalakṣmī Vratham experience that feels like following an experienced vādhiyār through an in-person pūjā. Research and document the chosen textual and regional tradition before building the flow. Existing references show that the saṅkalpa explicitly includes place and that the sequence commonly moves through saṅkalpa, kalaśa pūjā and invocation, while detailed procedures vary by edition and community ([Śubhakāla pūjā vidhi](https://shubhakala.com/festivals/varalakshmi-vratam/vidhi/en/), [OHTCC pūjā library](https://www.ohtccwa.org/pooja_library/varalakshmi_vrata_puja_en), [Vaachaspathi procedure PDF](https://www.vaachaspathi.com/puja/Varalakshmi_Vratham_Eng.pdf)).

- For Tamil, Telugu and Kannada Smārta homes, teaching first-timers while they do the pūjā. Customs and the full feature list: [docs/research/varalakshmi-traditions-and-features.md](docs/research/varalakshmi-traditions-and-features.md).
- Offer location entry or device-location lookup with clear consent. Use the selected place, local date and time zone in a transparent saṅkalpa preview. Let the devotee correct the place-name and review every generated field before beginning. Do not silently invent gotra, family details, calendar elements or regional forms.
- Let the devotee select a named tradition or priest-approved edition. Clearly label regional variants and make the chosen source traceable to a text or reviewer. Keep an adaptable path for household pūjā and an expert-led path that preserves the full sequence.
- Guide the rite in the order a vādhiyār would lead it, with preparation and materials first, then each action, mantra, offering and transition at the moment it is needed. Give concise spoken and written cues for what the devotee does, says and prepares next. Include pause, repeat, previous and resume controls so the devotee can perform each action hands-on.
- Present Sanskrit in the selected script, optional transliteration, and a faithful English meaning beside each mantra. Cite the text and translator or subject the rendering to qualified review. Mark uncertain or tradition-specific language instead of presenting it as universal.
- Keep the interface calm and legible beside the pūjā altar. Use large type, minimal taps, voice-friendly pacing, persistent progress and an always-available materials list. Support screen awake during the rite, interruptions and local/offline use. Avoid gamification, timers that rush the devotee, and decorative UI that competes with the altar.
- Have the complete procedure, saṅkalpa templates, pronunciation, translation and regional variants reviewed by experienced Varalakṣmī Vratham vādhiyārs. Test a full end-to-end pūjā with practitioners on phone and TV before release.

## P2 · Immersive Android TV app

Depends on: the P0 recitation player, so TV reuses it.

Status: ships in the same APK as the phone app. Checked on an Android 14 TV emulator at 1080p and 720p, with remote keys only, through Home, Durgā, Names, search, settings, the sources page and the reading screen (25 December 2026). Still open: a physical TV, and whether a separate TV-only APK is still wanted.

Shrine (25 December 2026): built for the PWA and TV, checked in Chrome on this Mac at phone, desktop and TV sizes. Not checked on a real phone or on the Shield, where smoothness is the open question. The pavilion, its lamps and the order of offering need a practitioner's review.

Deliver a dedicated TV APK for recitation and study from across the room.

- Shape the layout for landscape screens and viewing distance, with large readable śloka text, contextual Pattachitra artwork, restrained information density and a clear audio focus.
- Make every workflow usable with a D-pad and standard TV remote. Provide visible focus, predictable directional movement, large focus targets, Back behavior and no touch-only controls.
- Keep playback controls, chapter and verse selection, script choice, meanings and saved position reachable without leaving the listening experience. Support play/pause, seek, repeat and previous/next passage from the remote.
- Keep typography, artwork and controls fluid across common TV resolutions and overscan areas. Respect TV safe areas and handle audio focus, interruptions, resume and screen sleep appropriately.
- Bundle or deliberately cache the text, artwork and available Śruti audio for offline use. Keep TV behavior in parity with the approved phone experience where the remote permits it.
- Test on an Android TV emulator and physical TV device at 720p and 1080p with D-pad-only navigation, text scaling, audio focus changes and offline launch before release.
- Ask a vādhiyār about the closing of a recitation: the prayer, the number of ārati rounds, and whether the phalaśruti should be added before it. See `docs/research/finishing.md`.
