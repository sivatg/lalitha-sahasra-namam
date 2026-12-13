# Remaining work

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
