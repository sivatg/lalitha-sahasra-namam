#!/usr/bin/env python3
"""Extract and normalize Śrī Lalitā Sahasranāmam verses into data/verses.json."""

from __future__ import annotations

import difflib
import json
import re
import unicodedata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
SOURCE_HTML = ROOT / "scripts" / "source" / "swamyuma-index.html"
OUTPUT_JSON = ROOT / "data" / "verses.json"
STOTRAM_TEXT = ROOT / "scripts" / "source" / "lalita-stotram.txt"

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
    "ु": "ు", "ू": "ూ", "ृ": "ృ", "ॄ": "ౄ", "ॢ": "ౢ",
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
    "ु": "u", "ू": "ū", "ृ": "ṛ", "ॄ": "ṝ", "ॢ": "ḷ",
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
            elif nxt == "ॢ":
                out.append(base + "்" + sup + "லு")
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


def reading_scripts(dev: str) -> dict[str, str]:
    """Transliterate the joined recitation text, keeping line and verse boundaries."""
    def transliterate(convert, single: str, double: str) -> str:
        lines = []
        for line in dev.splitlines():
            mark = double if line.endswith("॥") else single if line.endswith("।") else ""
            lines.append(convert(line.rstrip("।॥ ")) + mark)
        return "\n".join(lines)

    return {
        "dev": dev,
        "iast": transliterate(dev_to_iast, " |", " ‖"),
        "tam": transliterate(dev_to_tam, " ।", " ॥"),
        "tel": transliterate(dev_to_tel, " ।", " ॥"),
    }


def load_stotram() -> list[str]:
    lines = [
        nfc(line) for line in STOTRAM_TEXT.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.startswith("#")
    ]
    if len(lines) != 366 or any(
        not line.endswith("।" if idx % 2 == 0 else "॥") for idx, line in enumerate(lines)
    ):
        raise ValueError("Expected 183 pairs of stotram lines with alternating punctuation")
    return ["\n".join(lines[i:i + 2]) for i in range(0, len(lines), 2)]


SASTRY = {int(n): text for n, text in json.loads(
    (ROOT / "scripts" / "source" / "sastry-1925.json").read_text(encoding="utf-8"))["names"].items()}

# Hyphens lost at line ends in the study edition.
HYPHENS = [
    (r"\b(twenty|thirty|sixty)(?=(?:four|six|eight)\b)", r"\1-"),
    (r"\b(treasure)(?=house)", r"\1-"), (r"\b(life)(?=giving)", r"\1-"), (r"\b(self)(?=interest|illuminated)", r"\1-"),
    (r"\b(three|two|four|five|six|fawn|large|lotus)(?=faced|eyed)", r"\1-"), (r"\b(blood)(?=coloured)", r"\1-"),
    (r"\b(creeper)(?=like)", r"\1-"), (r"\b(thousand)(?=petalled)", r"\1-"), (r"\b(all)(?=pervading|bewildering)", r"\1-"),
    (r"\b(high|pure)(?=minded)", r"\1-"), (r"\b(tender)(?=limbed)", r"\1-"), (r"\b(triple)(?=formed)", r"\1-"),
    (r"\b(non)(?=existence)", r"\1-"), (r"\b(first)(?=born)", r"\1-"), (r"\b(handsome)(?=faced)", r"\1-"),
]


# Misprints of the study edition in the list of names, corrected after the śloka itself, as the edition prints it in the
# recitation; the 1925 book by R. Ananthakrishna Sastry has the same for most. number: (printed, right).
NAMES = {
    26: ("कर्पूरवीटिकामोदसमाकर्षद्दिगन्तरा", "कर्पूरवीटिकामोदसमाकर्षिदिगन्तरा"),
    181: ("मृत्युमधनी", "मृत्युमथनी"),
    205: ("सर्बयन्त्रात्मिका", "सर्वयन्त्रात्मिका"),
    220: ("महेश्वर्या", "महैश्वर्या"),
    318: ("राक्षसन्नी", "राक्षसघ्नी"),
    398: ("व्यक्ता", "अव्यक्ता"),
    404: ("भक्ताहार्दतमोभेदभानुमद्भानुसंततिः", "भक्तहार्दतमोभेदभानुमद्भानुसंततिः"),
    475: ("विशुद्धचक्रनिलया", "विशुद्धिचक्रनिलया"),
    511: ("बन्दिन्यादिसमन्विता", "बन्धिन्यादिसमन्विता"),
    533: ("सर्वोदनप्रीतचित्ता", "सर्वौदनप्रीतचित्ता"),
    639: ("वरदा", "अवरदा"),
    757: ("क्षाराक्षरात्मिका", "क्षराक्षरात्मिका"),
    817: ("सत्यत्रता", "सत्यव्रता"),
    864: ("फनत्कनकताटङ्का", "कनत्कनकताटङ्का"),
    887: ("विप्रप्रिय", "विप्रप्रिया"),
    964: ("बन्धककुसुमप्रख्या", "बन्धूककुसुमप्रख्या"),
    981: ("ज्ञातृज्ञेयस्वरूपिणी", "ज्ञानज्ञेयस्वरूपिणी"),
}
# The parts and word notes of those names, where they followed the misprint. number: {printed: (right, note or None to keep it)}.
PARTS = {
    26: {"आकर्षत्": ("आकर्षि", "drawing, attracting (from आ + कृष् \"to draw\")")},
    404: {"आहार्द": ("हार्द", None)},
    511: {"बन्दिनी": ("बन्धिनी", None)},
    639: {"वर": ("अवर", "the unholy, by the commentary's division")},
    981: {"ज्ञातृ": ("ज्ञान", "knowledge (from ज्ञा \"to know\")")},
}


def correct_name(nm: dict[str, Any]) -> None:
    """Correct one name in place. Stops if the source no longer has the misprint."""
    number = int(nm["n"])
    if number not in NAMES:
        return
    printed, right = NAMES[number]
    if nfc(nm["dev"]) != printed:
        raise ValueError(f"Name {number}: expected {printed}, found {nm['dev']}")
    nm["dev"], nm["iast"] = right, dev_to_iast(right)
    for old, (new, note) in PARTS.get(number, {}).items():
        padas = [p for p in nm["pada"] if nfc(p["dev"]) == old]
        words = [w for w in nm["wbw"]["words"] if nfc(w["dev"]) == old]
        if len(padas) != 1 or len(words) != 1:
            raise ValueError(f"Name {number}: {old} is not there once")
        padas[0].update(dev=new, iast=dev_to_iast(new))
        words[0]["dev"] = new
        if note:
            words[0]["gloss"] = note


def clean_gloss(number: int, gloss: str, name: str) -> str:
    """Sastry's heading for a name, without the transliteration printed after it."""
    if number in SASTRY:
        return nfc(SASTRY[number])
    g = re.sub(r"\s+", " ", gloss).strip().rstrip(".")
    g = g.replace("lionthrone'", "lion throne")  # misprint in the source, name 3
    plain = lambda text: re.sub("[^a-z]", "", unicodedata.normalize("NFKD", text.lower()))
    tail = re.search(r"[.\s]*\(([^()]+)\)?$", g)
    if tail and tail.start() and difflib.SequenceMatcher(None, plain(tail.group(1)), plain(name)).ratio() > .7:
        g = g[:tail.start()]
    for lost, found in HYPHENS:
        g = re.sub(lost, found, g, flags=re.I)
    if not g:
        return ""
    if g.startswith("THE "):
        g = "The " + g[4:]
    return g[0].upper() + g[1:] if g[0].islower() else g


# Dhyānam text from the Sanskrit Documents stotram edition.
# English is Sastry's (1925). The book translates only the first verse, so the others have none.
# Dhyānam 1, bibhratīm and the hyphen where the compound runs on to the next line: Swami Tapasyananda (ed.), Śrī Lalitā
# Sahasranāma, Sri Ramakrishna Math, Madras, 5th impression, p. 47. See docs/research/dhyanam-1.md.
DHYANAM = [
    (
        """सिन्दूरारुणविग्रहां त्रिनयनां माणिक्यमौलिस्फुरत्-
तारानायकशेखरां स्मितमुखीमापीनवक्षोरुहाम् ।
पाणिभ्यामलिपूर्णरत्नचषकं रक्तोत्पलं बिभ्रतीं
सौम्यां रत्नघटस्थरक्तचरणां ध्यायेत्परामम्बिकाम् ॥""",
        "One should meditate upon the supreme Mother, as reddish like the Sindūra powder, three-eyed, with the moon as her crest jewel shining above her crown of gems, with a smiling countenance and large breasts. In her two hands she bears a red lotus flower, and a gem-bedecked vessel above which bees hum. She is of a pleasant countenance and her red feet rest on a vase decked with precious stones.",
        ['सिन्दूरारुण', 'त्रिनयनाम्', 'माणिक्यमौलि', 'रक्तोत्पलम्', 'परामम्बिकाम्'],
    ),
    (
        """अरुणां करुणातरङ्गिताक्षीं
धृतपाशाङ्कुशपुष्पबाणचापाम् ।
अणिमादिभिरावृतां मयूखैः
अहमित्येव विभावये भवानीम् ॥""",
        "",
        ['करुणा', 'पाश', 'अङ्कुश', 'पुष्पबाण', 'भवानीम्'],
    ),
    (
        """ध्यायेत्पद्मासनस्थां विकसितवदनां पद्मपत्रायताक्षीं
हेमाभां पीतवस्त्रां करकलितलसद्धेमपद्मां वराङ्गीम् ।
सर्वालङ्कारयुक्तां सततमभयदां भक्तनम्रां भवानीं
श्रीविद्यां शान्तमूर्तिं सकलसुरनुतां सर्वसम्पत्प्रदात्रीम् ॥""",
        "",
        ['पद्मासन', 'हेमाभाम्', 'अभयदाम्', 'शान्तमूर्तिम्'],
    ),
    (
        """सकुङ्कुमविलेपनामलिकचुम्बिकस्तूरिकां
समन्दहसितेक्षणां सशरचापपाशाङ्कुशाम् ।
अशेषजनमोहिनीमरुणमाल्यभूषाम्बरां
जपाकुसुमभासुरां जपविधौ स्मरेदम्बिकाम् ॥""",
        "",
        ['कुङ्कुम', 'मन्दहसित', 'अरुणमाल्य', 'जपाकुसुम'],
    ),
]


def build_dhyanam_verses() -> list[dict[str, Any]]:
    verses = []
    for number, (dev, meaning, vocabulary) in enumerate(DHYANAM, 1):
        scripts = reading_scripts(dev)
        words = [
            {"dev": word, "iast": dev_to_iast(word), "tam": dev_to_tam(word),
             "tel": dev_to_tel(word)}
            for word in vocabulary
        ]
        sandhi = {script: [[word[script]] for word in words] for script in scripts}
        verses.append({
            "id": f"D{number}",
            "category": "dhyanam",
            "sloka": f"Dhyānam {number}",
            "namaRange": None,
            "label": f"Dhyānam • Verse {number}",
            "scripts": scripts,
            "sandhi": sandhi,
            "sandhiDisplay": build_sandhi_display(sandhi),
            "meaning": meaning,
            "namas": [{
                "n": None,
                "scripts": scripts,
                "sandhi": {script: [word[script] for word in words] for script in scripts},
                "gloss": "",
                "words": words,
            }],
        })
    return verses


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

    verses_out: list[dict[str, Any]] = build_dhyanam_verses()
    stotram = load_stotram()

    for v_idx, v in enumerate(raw_verses):
        v_namas = sorted(namas_by_v[v_idx], key=lambda x: x["n"])
        sloka_str = SLOKA_OVERRIDES.get(v_idx, str(v["n"]))
        numbers = [int(number) for number in re.findall(r"\d+", sloka_str)]
        first, last = numbers[0], numbers[-1]
        if sloka_str == "182b":
            first = last = 183
        recitation = "\n".join(stotram[first - 1:last])
        sloka_noun = "Ślokas" if "–" in sloka_str else "Śloka"
        label = f"Nāmas {v['from']}–{v['to']} • {sloka_noun} {sloka_str}"

        sandhi_dev: list[list[str]] = []
        sandhi_iast: list[list[str]] = []
        sandhi_tam: list[list[str]] = []
        sandhi_tel: list[list[str]] = []

        namas_out: list[dict[str, Any]] = []
        gloss_previews: list[str] = []

        for nm in v_namas:
            correct_name(nm)
            nm_dev = nfc(nm["dev"])
            nm_iast = nfc(nm["iast"])
            nm_tam = dev_to_tam(nm_dev)
            nm_tel = dev_to_tel(nm_dev)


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

            cleaned_gloss = clean_gloss(int(nm["n"]), nm["gloss"], nm_iast)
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
                "words": words_out,
            })

        verse_sandhi = {
            "dev": sandhi_dev,
            "iast": sandhi_iast,
            "tam": sandhi_tam,
            "tel": sandhi_tel,
        }

        # The study edition's own verse summaries are left out: they are unsigned, and two sit under the wrong verse.
        verse_meaning = nfc(" • ".join(gloss_previews))

        verses_out.append({
            "id": f"S{v_idx + 1}",
            "category": "namas",
            "sloka": sloka_str,
            "namaRange": [int(v["from"]), int(v["to"])],
            "label": nfc(label),
            "scripts": reading_scripts(recitation),
            "sandhi": verse_sandhi,
            "sandhiDisplay": build_sandhi_display(verse_sandhi),
            "meaning": verse_meaning,
            "namas": namas_out,
        })

    dataset = {
        "meta": {
            "title": "Śrī Lalitā Sahasranāmam",
            "version": "1.1.0",
            "source": "https://sanskritdocuments.org/doc_devii/lalita.html + https://swamyuma.github.io/lalitha-sahasra-namam/",
            "translation": "R. Ananthakrishna Sastry, Lalitā Sahasranāma with Bhāskararāya's Commentary, 2nd ed., 1925",
            "totalVerses": len(verses_out),
            "dhyanamCount": len(DHYANAM),
            "namaVerseCount": len(verses_out) - len(DHYANAM),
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
