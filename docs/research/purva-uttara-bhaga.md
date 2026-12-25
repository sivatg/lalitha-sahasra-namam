# Pūrva Bhāga and Uttara Bhāga of the Lalitā Sahasranāma

The hymn is a dialogue of Hayagrīva and Agastya in the Brahmāṇḍa Purāṇa. The Pūrva Bhāga (50 verses) tells how the names came to be. The Uttara Bhāga, or Phalaśruti (86½ verses), tells the fruits of chanting them.

Read it: [purva-uttara-bhaga.html](../review/purva-uttara-bhaga.html). Text: `scripts/source/bhaga.txt`. Build: `cd scripts && python3 build_bhaga.py`.

## Sources

| Source | Used for |
|---|---|
| R. Ananthakrishna Sastry, *Lalitā Sahasranāma with Bhāskararāya's Commentary*, 1925, through swamyuma.github.io/lalitha-sahasra-namam | All the English, both parts. Sanskrit of the Phalaśruti, verses 1–83 (its scan ends there) |
| [Sanskrit Wikisource, with the Saubhāgyabhāskara commentary](https://sa.wikisource.org/) | The base Sanskrit text, both parts |
| D. S. Sarma, *Sri Lalitā-Sahasranāma*, 2nd ed., Madras 1961, [scanned text at Ambuda](https://ambuda.org/proofing/llitaashsrnaamaavlih-saanuvaadaa/) | Comparison of both parts. Its English is not used |

Sanskrit Documents has the whole text too, but refuses automated reading, so it was not compared.

Every line was compared by program, and every line has the sixteen syllables of its metre. The machine-read copies have many misprints, and those are not listed. No one who knows the text has read it through yet.

## Where the editions differ

| Verse | Chosen | Other reading |
|---|---|---|
| Pūrva 43 | paṭhate sakṛt, "even once" (1961, and Sastry's English) | paṭhate 'sakṛt, "repeatedly" (Wikisource) |
| Pūrva 47 | without a third line (1961, Sastry) | Wikisource adds *ājñāpayāmāsa tadā lokānugrahahetave* |
| Pūrva 50 | hetus te (1961, Sastry) | hetutve (Wikisource) |
| Phala 1 | ity etan nāmasāhasram (1925, 1961) | ity evaṃ (Wikisource) |
| Phala 7 | ya evaṃ paṭhate (Wikisource, 1961) | ya etat paṭhate (1925) |
| Phala 22 | dīrgham āyuś ca (Wikisource, 1961) | dīrghāyuṣyaṃ ca (1925) |
| Phala 32 | dadyād eva (Wikisource) | dadāty eva (1925, 1961) |
| Phala 41 | pakṣam ekam (Wikisource) | pakṣamātram (1925, 1961) |
| Phala 47 | vidyāviduṣas (Wikisource, 1961) | vidyāviṣaye (1925) |
| Phala 50 | vidyate (Wikisource) | dṛśyate (1925, 1961) |
| Phala 76 | viralo … pāṭhakaḥ (Wikisource) | viralā … pāṭhakāḥ (1925) |

Smaller differences follow Wikisource and are not in the table: *tu* for *ca* (Phala 9, 83), *sauvarṇa* for *suvarṇa* (10), *nakulīśvarī* for *nakuleśvarī* (38), *jāpinaḥ* for *jāpinā* (38), *prāpnuyād* for *cāpnuyād* (64).

The numbering of the Phalaśruti follows the 1925 book. The 1961 edition counts the same lines as 81 verses. Passages here follow the sense, so some have three lines and some share a verse number.

The English is Sastry's. Only plain scanning slips were mended, and his notes were separated from his translation.

## Questions for a vādhiyār

1. Are these readings the ones chanted in our tradition, above all at Pūrva 43 and Phala 32, 41, 50?
2. Phalaśruti 81–84 says the hymn is not to be given to those without Śrīvidyā. Is it right to show this part to everyone?
3. Some verses promise power over a king, a desired woman or an enemy (Phala 28–39, 41–42). They stand in every edition compared. Should the app show them as they are, or with a note?
4. Is the Nyāsa to be added between the Pūrva Bhāga and the Dhyānam? The app does not have it.
