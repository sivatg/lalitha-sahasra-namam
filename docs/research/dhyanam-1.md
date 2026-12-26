# The first Dhyānam verse, sindūrāruṇavigrahāṃ

Checked on 25 December 2026 against scanned pages, by eye. The machine-read text of these scans confuses ब and व.

| Printed book | Line 1 to line 2 | Line 3, last word |
|---|---|---|
| Swami Tapasyananda (ed.), *Śrī Lalitā Sahasranāma*, Sri Ramakrishna Math, Madras, 5th impression, ISBN 81-7120-104-0, [p. 47](https://archive.org/details/SriLalitaSahasranamaRamakrishnaMission) | स्फुरत् / तारा, and in roman "mauli-sphurat- / tārānāyaka-" | **बिभ्रतीं**, "bibhratīm" |
| *Śrīlalitāsahasranāmastotram*, Gita Press, Gorakhpur, [p. 8](https://archive.org/details/lalita-sahasranama-strota-gita-press-gorakhpur_202507) | स्फुर- / त्तारा | **बिभ्रतीं** |
| Swami Vimalananda, *Lalitā Sahasranāma* with English translation, [p. 8](https://archive.org/details/LalitaSahasranamaWithEnglishTranslationSw.Vimalananda) | स्फुरत् / तारा | **बिभ्रतीं** |
| W. L. S. Pansikar (ed.), with *Saubhāgyabhāskara*, Nirnaya Sagar Press, Bombay, 1935, [p. 18](https://archive.org/details/Sri_lalita_sahasra_nama_with_saubhagyabhaskara_and_bhaskaravilasaKavyam) | स्फुर- / त्तारा | विभ्रतीं, but the next line also has अम्विका for अम्बिका, so this page does not separate ब from व |

**Decision.** *bibhratīm*, "holding", and a hyphen where the compound runs on, both as the Ramakrishna Math edition prints them. The earlier *vibhratīm* came from sanskritdocuments.org.

The compound is one word: Bhāskararāya's commentary on the 1935 page explains it as the moon shining on the ruby crown.

**Dissenting.** D. S. Sarma, Madras, 1961 ([scan](https://archive.org/details/in.ernet.dli.2015.313558)) appears to print विभ्रतीं; the scan is poor.

## The recording

Sung again on 25 December 2026 and chosen by ear over the old take. Same voice, metre model and seed (60). Lines 1 and 2 are sung as one line, "…स्फुरत्तारानायक…", so the t is held for about 0.2 s with no pause; the old take had 0.76 s of silence there. The hyphen in the text is for the eye only: `scripts/render_lalita.py` joins the lines before singing.

- New take: `Archive/dry/lalita/f94c12adf2ab069adc16.flac`
- Old take, kept: `Archive/dry/lalita/d61ed999441338624985.flac`

## Found afterwards, 25 December 2026

Both takes leave out **saumyāṃ**, the first word of line 4: the voice starts at *ratnaghaṭastha*. An outside review (agy) found it in a machine transcript of the recording, and the sound confirms it: there is no "s" at the start of that line. Of the 77 lines in the Lalitā recording that open with s, ś or ṣ, this is the only clear miss; Dhyānam 3 line 4 and śloka 118 (S115) open weakly and are to be heard.

A listener also found that the verse does not breathe where it should. Lines 1 and 2 were sent to the voice as one piece of 38 syllables, and the voice rests only between pieces. The new recording rests after *trinayanāṃ* (the caesura after 12 syllables) and briefly at the end of the printed line, after *sphurat*. Pieces, seeds and rests are in `BREATHS` in `scripts/render_lalita.py`.

- Newest take: `Archive/dry/lalita/42cb9614c3dc6487acd0.flac`

**How it was checked.** agy does not hear sound: it is given an automatic transcript. Five takes of line 4 were transcribed without saying which was which. Only two had a clear m in *parāmambikām*, and the spectra show the longest nasal in the same two; one of those (seed 65) is used. The transcript of the finished verse matches the text in every syllable. A second model wrote श for ष in *caṣakaṃ*, which a transcript cannot settle. No teacher has listened.
