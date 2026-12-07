#!/usr/bin/env python3
"""Extract and normalize Śrī Lalitā Sahasranāmam verses into data/verses.json."""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
SOURCE_HTML = ROOT / "scripts" / "source" / "swamyuma-index.html"
OUTPUT_JSON = ROOT / "data" / "verses.json"

SLOKA_OVERRIDES = {
    58: "59–60",
    62: "64–65",
    91: "94–95",
    134: "138–139",
    156: "161",
    172: "177",
    177: "182a",
    178: "182b",
}

TEL_VOWELS = {
    "अ": "అ", "आ": "ఆ", "इ": "ఇ", "ई": "ఈ",
    "उ": "ఉ", "ऊ": "ఊ", "ऋ": "ఋ", "ॠ": "ౠ",
    "ऌ": "ఌ", "ॡ": "ౡ", "ए": "ఏ", "ऐ": "ఐ",
    "ओ": "ఓ", "औ": "ఔ",
}

TEL_MATRAS = {
    "ा": "ా", "ि": "ి", "ी": "ీ",
    "ु": "ు", "ू": "ూ", "ृ": "ృ", "ॄ": "ౄ",
    "े": "ే", "ै": "ై", "ो": "ో", "ौ": "ౌ",
    "्": "్",
}

TEL_CONSONANTS = {
    "क": "క", "ख": "ఖ", "ग": "గ", "घ": "ఘ", "ङ": "ఙ",
    "च": "చ", "छ": "ఛ", "ज": "జ", "झ": "ఝ", "ञ": "ఞ",
    "ट": "ట", "ठ": "ఠ", "ड": "డ", "ढ": "ఢ", "ण": "ణ",
    "त": "త", "थ": "థ", "द": "ద", "ध": "ధ", "न": "న",
    "प": "ప", "फ": "ఫ", "ब": "బ", "भ": "భ", "म": "మ",
    "य": "య", "र": "ర", "ल": "ల", "ळ": "ళ", "व": "వ",
    "श": "శ", "ष": "ష", "स": "స", "ह": "హ",
}

TEL_SIGNS = {
    "ं": "ం",
    "ः": "ః",
    "ँ": "ఁ",
    "ऽ": "ఽ",
    "ॐ": "ఓం",
}

TAM_VOWELS = {
    "अ": "அ", "आ": "ஆ", "इ": "இ", "ई": "ஈ",
    "उ": "உ", "ऊ": "ஊ", "ऋ": "ரு", "ॠ": "ரூ",
    "ऌ": "லு", "ॡ": "லூ", "ए": "ஏ", "ऐ": "ஐ",
    "ओ": "ஓ", "औ": "ஔ",
}

TAM_MATRAS = {
    "ा": "ா", "ि": "ி", "ी": "ீ",
    "ु": "ு", "ू": "ூ",
    "े": "ே", "ै": "ை", "ो": "ோ", "ौ": "ௌ",
    "्": "்",
}

TAM_CONSONANTS = {
    "क": ("க", ""), "ख": ("க", "²"), "ग": ("க", "³"), "घ": ("க", "⁴"), "ङ": ("ங", ""),
    "च": ("ச", ""), "छ": ("ச", "²"), "ज": ("ஜ", ""), "झ": ("ஜ", "²"), "ञ": ("ஞ", ""),
    "ट": ("ட", ""), "ठ": ("ட", "²"), "ड": ("ட", "³"), "ढ": ("ட", "⁴"), "ण": ("ண", ""),
    "त": ("த", ""), "थ": ("த", "²"), "द": ("த", "³"), "ध": ("த", "⁴"), "न": ("ந", ""),
    "प": ("ப", ""), "फ": ("ப", "²"), "ब": ("ப", "³"), "भ": ("ப", "⁴"), "म": ("ம", ""),
    "य": ("ய", ""), "र": ("ர", ""), "ल": ("ல", ""), "ळ": ("ள", ""), "व": ("வ", ""),
    "श": ("ஶ", ""), "ष": ("ஷ", ""), "स": ("ஸ", ""), "ह": ("ஹ", ""),
}

TAM_SIGNS = {
    "ं": "ம்",
    "ः": "ஃ",
    "ँ": "ம்",
    "ऽ": "ʼ",
    "ॐ": "ஓம்",
}

IAST_VOWELS = {
    "अ": "a", "आ": "ā", "इ": "i", "ई": "ī",
    "उ": "u", "ऊ": "ū", "ऋ": "ṛ", "ॠ": "ṝ",
    "ऌ": "ḷ", "ॡ": "ḹ", "ए": "e", "ऐ": "ai",
    "ओ": "o", "औ": "au",
}

IAST_MATRAS = {
    "ा": "ā", "ि": "i", "ी": "ī",
    "ु": "u", "ू": "ū", "ृ": "ṛ", "ॄ": "ṝ",
    "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
}

IAST_CONSONANTS = {
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "ṅ",
    "च": "c", "छ": "ch", "ज": "j", "झ": "jh", "ञ": "ñ",
    "ट": "ṭ", "ठ": "ṭh", "ड": "ḍ", "ढ": "ḍh", "ण": "ṇ",
    "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
    "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
    "य": "y", "र": "r", "ल": "l", "ळ": "ḷ", "व": "v",
    "श": "ś", "ष": "ṣ", "स": "s", "ह": "h",
}

IAST_SIGNS = {
    "ं": "ṃ",
    "ः": "ḥ",
    "ँ": "ṃ",
    "ऽ": "'",
    "ॐ": "oṃ",
}


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text).strip()


def dev_to_tel(text: str) -> str:
    out: list[str] = []
    for ch in nfc(text):
        if ch in TEL_VOWELS:
            out.append(TEL_VOWELS[ch])
        elif ch in TEL_MATRAS:
            out.append(TEL_MATRAS[ch])
        elif ch in TEL_CONSONANTS:
            out.append(TEL_CONSONANTS[ch])
        elif ch in TEL_SIGNS:
            out.append(TEL_SIGNS[ch])
        elif ch in ("।", "॥"):
            continue
        else:
            out.append(ch)
    return nfc("".join(out))


def dev_to_tam(text: str) -> str:
    s = nfc(text)
    out: list[str] = []
    i = 0
    n = len(s)
    while i < n:
        if s.startswith("श्री", i):
            out.append("ஸ்ரீ")
            i += 4
            continue

        ch = s[i]
        if ch in TAM_CONSONANTS:
            base, sup = TAM_CONSONANTS[ch]
            nxt = s[i + 1] if i + 1 < n else ""
            if nxt in TAM_MATRAS:
                # Superscript must follow matra or pulli to preserve Tamil Unicode shaping.
                out.append(base + TAM_MATRAS[nxt] + sup)
                i += 2
            elif nxt == "ृ":
                out.append(base + "்" + sup + "ரு")
                i += 2
            elif nxt == "ॄ":
                out.append(base + "்" + sup + "ரூ")
                i += 2
            else:
                out.append(base + sup)
                i += 1
        elif ch in TAM_VOWELS:
            out.append(TAM_VOWELS[ch])
            i += 1
        elif ch in TAM_SIGNS:
            out.append(TAM_SIGNS[ch])
            i += 1
        elif ch in ("।", "॥"):
            i += 1
        else:
            out.append(ch)
            i += 1
    return nfc("".join(out))


def dev_to_iast(text: str) -> str:
    s = nfc(text)
    out: list[str] = []
    i = 0
    n = len(s)
    while i < n:
        ch = s[i]
        if ch in IAST_CONSONANTS:
            cons = IAST_CONSONANTS[ch]
            nxt = s[i + 1] if i + 1 < n else ""
            if nxt == "्":
                out.append(cons)
                i += 2
            elif nxt in IAST_MATRAS:
                out.append(cons + IAST_MATRAS[nxt])
                i += 2
            else:
                out.append(cons + "a")
                i += 1
        elif ch in IAST_VOWELS:
            out.append(IAST_VOWELS[ch])
            i += 1
        elif ch in IAST_SIGNS:
            out.append(IAST_SIGNS[ch])
            i += 1
        elif ch in ("।", "॥"):
            i += 1
        else:
            out.append(ch)
            i += 1
    return nfc("".join(out))


def normalize_tree(obj: Any) -> Any:
    if isinstance(obj, str):
        return unicodedata.normalize("NFC", obj)
    if isinstance(obj, list):
        return [normalize_tree(x) for x in obj]
    if isinstance(obj, dict):
        return {unicodedata.normalize("NFC", k): normalize_tree(v) for k, v in obj.items()}
    return obj


def build_sandhi_display(sandhi: dict[str, list[list[str]]]) -> dict[str, str]:
    return {
        script: nfc(" • ".join(" - ".join(grp) for grp in groups))
        for script, groups in sandhi.items()
    }


def detect_half_split(raw_verse_text: str, nama_count: int) -> int | None:
    if "।" not in raw_verse_text or nama_count < 2:
        return None
    before_danda = raw_verse_text.split("।", 1)[0].strip()
    tokens = [t for t in before_danda.split() if t and not re.fullmatch(r"[।॥०-९]+", t)]
    k = len(tokens)
    if 0 < k < nama_count:
        return k
    return None


def join_verse_lines(items: list[str], split_idx: int | None, sep_mid: str = "", end_mark: str = "") -> str:
    if split_idx is not None:
        first = " ".join(items[:split_idx])
        second = " ".join(items[split_idx:])
        return nfc(f"{first}{sep_mid}\n{second}{end_mark}")
    return nfc(" ".join(items) + end_mark)


def clean_gloss(gloss: str) -> str:
    g = re.sub(r"\s+", " ", gloss).strip().rstrip(".")
    if not g:
        return ""
    if g.startswith("THE "):
        g = "The " + g[4:]
    return g[0].upper() + g[1:] if g[0].islower() else g


def build_dhyanam_verse() -> dict[str, Any]:
    dev_line1 = "सिन्दूरारुणविग्रहां त्रिनयनां माणिक्यमौलिस्फुरत्"
    dev_line2 = "तारानायकशेखरां स्मितमुखीमापीनवक्षोरुहाम्"
    iast_line1 = "sindūrāruṇavigrahāṃ trinayanāṃ māṇikyamaulisphurat"
    iast_line2 = "tārānāyakaśekharāṃ smitamukhīmāpīnavakṣoruhām"

    dev_text = nfc(f"{dev_line1}\n{dev_line2} ।")
    iast_text = nfc(f"{iast_line1}\n{iast_line2}")
    tam_text = nfc(f"{dev_to_tam(dev_line1)}\n{dev_to_tam(dev_line2)}")
    tel_text = nfc(f"{dev_to_tel(dev_line1)}\n{dev_to_tel(dev_line2)}")

    dev_groups = [
        ["सिन्दूर", "अरुण", "विग्रहाम्"],
        ["त्रिनयनाम्"],
        ["माणिक्य", "मौलि", "स्फुरत्"],
        ["तारानायक", "शेखराम्"],
        ["स्मित", "मुखीम्"],
        ["आपीन", "वक्षोरुहाम्"],
    ]
    iast_groups = [
        ["sindūra", "aruṇa", "vigrahām"],
        ["trinayanām"],
        ["māṇikya", "mauli", "sphurat"],
        ["tārānāyaka", "śekharām"],
        ["smita", "mukhīm"],
        ["āpīna", "vakṣoruhām"],
    ]
    tam_groups = [[dev_to_tam(seg) for seg in grp] for grp in dev_groups]
    tel_groups = [[dev_to_tel(seg) for seg in grp] for grp in dev_groups]

    sandhi = {
        "dev": dev_groups,
        "iast": iast_groups,
        "tam": tam_groups,
        "tel": tel_groups,
    }

    words_raw = [
        ("सिन्दूर-अरुण", "sindūra-aruṇa", "Crimson like vermilion dawn"),
        ("विग्रहाम्", "vigrahām", "Sacred embodied form"),
        ("त्रिनयनाम्", "trinayanām", "Three-eyed (Sun, Moon, Fire)"),
        ("माणिक्य-मौलि", "māṇikya-mauli", "Ruby-studded crown"),
        ("तारानायक-शेखराम्", "tārānāyaka-śekharām", "Adorned with the crescent moon as crest"),
        ("स्मित-मुखीम्", "smita-mukhīm", "Serene smiling countenance"),
        ("आपीन-वक्षोरुहाम्", "āpīna-vakṣoruhām", "Full-bosomed Mother overflowing with grace"),
    ]
    words = [
        {
            "dev": nfc(d),
            "iast": nfc(ia),
            "tam": dev_to_tam(d),
            "tel": dev_to_tel(d),
            "gloss": nfc(gl),
        }
        for d, ia, gl in words_raw
    ]

    meaning = (
        "I meditate upon the Divine Mother whose form glows with the crimson radiance of vermilion, "
        "who has three eyes, a ruby-studded crown adorned with the crescent moon, and a gentle, compassionate smile."
    )

    return {
        "id": "D1",
        "category": "dhyanam",
        "sloka": "Dhyānam 1",
        "namaRange": None,
        "label": "Dhyānam • Verse 1",
        "scripts": {
            "dev": dev_text,
            "iast": iast_text,
            "tam": tam_text,
            "tel": tel_text,
        },
        "sandhi": sandhi,
        "sandhiDisplay": build_sandhi_display(sandhi),
        "meaning": meaning,
        "namas": [
            {
                "n": None,
                "scripts": {
                    "dev": dev_text,
                    "iast": iast_text,
                    "tam": tam_text,
                    "tel": tel_text,
                },
                "sandhi": {
                    "dev": [seg for grp in dev_groups for seg in grp],
                    "iast": [seg for grp in iast_groups for seg in grp],
                    "tam": [seg for grp in tam_groups for seg in grp],
                    "tel": [seg for grp in tel_groups for seg in grp],
                },
                "gloss": "Meditation upon Śrī Lalitā Tripurasundarī",
                "meaning": meaning,
                "words": words,
            }
        ],
    }


def extract() -> dict[str, Any]:
    html_text = SOURCE_HTML.read_text(encoding="utf-8")
    match = re.search(r"^const DATA = (\{.*\});$", html_text, re.MULTILINE)
    if not match:
        raise RuntimeError(f"Could not locate `const DATA = ...;` in {SOURCE_HTML}")

    raw_data = json.loads(match.group(1))
    raw_namas = raw_data["namas"]
    raw_verses = raw_data["verses"]

    namas_by_v: dict[int, list[dict[str, Any]]] = {i: [] for i in range(len(raw_verses))}
    for nm in raw_namas:
        namas_by_v[nm["v"]].append(nm)

    verses_out: list[dict[str, Any]] = [build_dhyanam_verse()]

    for v_idx, v in enumerate(raw_verses):
        v_namas = sorted(namas_by_v[v_idx], key=lambda x: x["n"])
        sloka_str = SLOKA_OVERRIDES.get(v_idx, str(v["n"]))
        sloka_noun = "Ślokas" if "–" in sloka_str else "Śloka"
        label = f"Nāmas {v['from']}–{v['to']} • {sloka_noun} {sloka_str}"

        split_idx = detect_half_split(v.get("text", ""), len(v_namas))

        dev_items: list[str] = []
        iast_items: list[str] = []
        tam_items: list[str] = []
        tel_items: list[str] = []

        sandhi_dev: list[list[str]] = []
        sandhi_iast: list[list[str]] = []
        sandhi_tam: list[list[str]] = []
        sandhi_tel: list[list[str]] = []

        namas_out: list[dict[str, Any]] = []
        gloss_previews: list[str] = []

        for nm in v_namas:
            nm_dev = nfc(nm["dev"])
            nm_iast = nfc(nm["iast"])
            nm_tam = dev_to_tam(nm_dev)
            nm_tel = dev_to_tel(nm_dev)

            dev_items.append(nm_dev)
            iast_items.append(nm_iast)
            tam_items.append(nm_tam)
            tel_items.append(nm_tel)

            pada_dev = [nfc(p["dev"]) for p in nm["pada"]]
            pada_iast = [nfc(p["iast"]) for p in nm["pada"]]
            pada_tam = [dev_to_tam(seg) for seg in pada_dev]
            pada_tel = [dev_to_tel(seg) for seg in pada_dev]

            sandhi_dev.append(pada_dev)
            sandhi_iast.append(pada_iast)
            sandhi_tam.append(pada_tam)
            sandhi_tel.append(pada_tel)

            pada_iast_map = {nfc(p["dev"]): nfc(p["iast"]) for p in nm["pada"]}
            words_out: list[dict[str, str]] = []
            for w in nm["wbw"]["words"]:
                w_dev = nfc(w["dev"])
                w_iast = pada_iast_map.get(w_dev) or dev_to_iast(w_dev)
                words_out.append({
                    "dev": w_dev,
                    "iast": nfc(w_iast),
                    "tam": dev_to_tam(w_dev),
                    "tel": dev_to_tel(w_dev),
                    "gloss": nfc(w["gloss"]),
                })

            cleaned_gloss = clean_gloss(nm["gloss"])
            gloss_previews.append(cleaned_gloss)

            namas_out.append({
                "n": int(nm["n"]),
                "scripts": {
                    "dev": nm_dev,
                    "iast": nm_iast,
                    "tam": nm_tam,
                    "tel": nm_tel,
                },
                "sandhi": {
                    "dev": pada_dev,
                    "iast": pada_iast,
                    "tam": pada_tam,
                    "tel": pada_tel,
                },
                "gloss": cleaned_gloss,
                "meaning": nfc(nm["wbw"]["meaning"]),
                "words": words_out,
            })

        verse_sandhi = {
            "dev": sandhi_dev,
            "iast": sandhi_iast,
            "tam": sandhi_tam,
            "tel": sandhi_tel,
        }

        combined_meaning = v.get("combined")
        verse_meaning = nfc(combined_meaning) if combined_meaning else nfc(" • ".join(gloss_previews))

        verses_out.append({
            "id": f"S{v_idx + 1}",
            "category": "namas",
            "sloka": sloka_str,
            "namaRange": [int(v["from"]), int(v["to"])],
            "label": nfc(label),
            "scripts": {
                "dev": join_verse_lines(dev_items, split_idx, sep_mid=" ।", end_mark=" ॥"),
                "iast": join_verse_lines(iast_items, split_idx, sep_mid=" |", end_mark=""),
                "tam": join_verse_lines(tam_items, split_idx),
                "tel": join_verse_lines(tel_items, split_idx),
            },
            "sandhi": verse_sandhi,
            "sandhiDisplay": build_sandhi_display(verse_sandhi),
            "meaning": verse_meaning,
            "namas": namas_out,
        })

    dataset = {
        "meta": {
            "title": "Śrī Lalitā Sahasranāmam",
            "version": "1.0.0",
            "source": "https://swamyuma.github.io/lalitha-sahasra-namam/ + local Dhyānam",
            "totalVerses": len(verses_out),
            "dhyanamCount": 1,
            "namaVerseCount": len(verses_out) - 1,
            "totalNamas": len(raw_namas),
            "scripts": ["dev", "iast", "tam", "tel"],
            "normalization": "NFC",
        },
        "verses": verses_out,
    }
    return normalize_tree(dataset)


def main() -> None:
    dataset = extract()
    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(
        json.dumps(dataset, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    size_kb = OUTPUT_JSON.stat().st_size / 1024
    print(
        f"Extracted {dataset['meta']['totalVerses']} verses "
        f"({dataset['meta']['dhyanamCount']} Dhyānam + {dataset['meta']['namaVerseCount']} Ślokas, "
        f"{dataset['meta']['totalNamas']} Nāmas) -> {OUTPUT_JSON} ({size_kb:.1f} KB)"
    )


if __name__ == "__main__":
    main()
