#!/usr/bin/env python3
"""Validate data/verses.json for NFC normalization, multi-script integrity, and Sandhi parity."""

from __future__ import annotations

import json
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "data" / "verses.json"
SCRIPTS = ("dev", "iast", "tam", "tel")

RE_DEV = re.compile(r"[\u0900-\u097F]")
RE_TAM = re.compile(r"[\u0B80-\u0BFF]")
RE_TEL = re.compile(r"[\u0C00-\u0C7F]")
RE_LATIN = re.compile(r"[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]")
RE_BROKEN_TAM_SUP = re.compile(r"[²³⁴][\u0BBE-\u0BCD]")


def check_nfc_tree(node: Any, path: str, errors: list[str]) -> int:
    count = 0
    if isinstance(node, str):
        count += 1
        if node != unicodedata.normalize("NFC", node):
            errors.append(f"Non-NFC string at {path}: {node!r}")
    elif isinstance(node, list):
        for i, item in enumerate(node):
            count += check_nfc_tree(item, f"{path}[{i}]", errors)
    elif isinstance(node, dict):
        for k, v in node.items():
            count += 1
            if k != unicodedata.normalize("NFC", k):
                errors.append(f"Non-NFC key at {path}.{k!r}")
            count += check_nfc_tree(v, f"{path}.{k}", errors)
    return count


def validate_script_text(text: Any, script: str, loc: str, errors: list[str]) -> None:
    if not isinstance(text, str) or not text.strip():
        errors.append(f"Empty or non-string {script} text at {loc}")
        return

    letters = text.replace("।", "").replace("॥", "")
    if script == "dev":
        if not RE_DEV.search(text):
            errors.append(f"Missing Devanagari characters at {loc}: {text!r}")
        if RE_TAM.search(text) or RE_TEL.search(text):
            errors.append(f"Foreign Indic script in dev at {loc}: {text!r}")
    elif script == "iast":
        if not RE_LATIN.search(text):
            errors.append(f"Missing Latin/IAST characters at {loc}: {text!r}")
        if RE_DEV.search(letters) or RE_TAM.search(text) or RE_TEL.search(text):
            errors.append(f"Indic codepoint leaked into IAST at {loc}: {text!r}")
    elif script == "tam":
        if not RE_TAM.search(text):
            errors.append(f"Missing Tamil characters at {loc}: {text!r}")
        if RE_DEV.search(letters) or RE_TEL.search(text):
            errors.append(f"Foreign Indic script in tam at {loc}: {text!r}")
        if RE_BROKEN_TAM_SUP.search(text):
            errors.append(f"Broken Tamil superscript ordering before vowel/pulli at {loc}: {text!r}")
    elif script == "tel":
        if not RE_TEL.search(text):
            errors.append(f"Missing Telugu characters at {loc}: {text!r}")
        if RE_DEV.search(letters) or RE_TAM.search(text):
            errors.append(f"Foreign Indic script in tel at {loc}: {text!r}")


def main() -> int:
    if not DATA_PATH.exists():
        print(f"ERROR: Missing dataset file {DATA_PATH}", file=sys.stderr)
        return 1

    dataset = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    errors: list[str] = []

    meta = dataset.get("meta")
    verses = dataset.get("verses")
    if not isinstance(meta, dict) or not isinstance(verses, list):
        print("ERROR: Top-level meta/verses structure invalid", file=sys.stderr)
        return 1

    if meta.get("normalization") != "NFC":
        errors.append(f"meta.normalization must be 'NFC', got {meta.get('normalization')!r}")
    if tuple(meta.get("scripts", [])) != SCRIPTS:
        errors.append(f"meta.scripts mismatch: {meta.get('scripts')!r}")
    if meta.get("totalVerses") != len(verses) or len(verses) != 183:
        errors.append(f"Expected 183 passages, got meta={meta.get('totalVerses')}, len={len(verses)}")
    if meta.get("dhyanamCount") != 4:
        errors.append(f"Expected dhyanamCount=4, got {meta.get('dhyanamCount')}")
    if meta.get("namaVerseCount") != 179:
        errors.append(f"Expected namaVerseCount=179, got {meta.get('namaVerseCount')}")
    if meta.get("totalNamas") != 1000:
        errors.append(f"Expected totalNamas=1000, got {meta.get('totalNamas')}")

    nfc_strings_checked = check_nfc_tree(dataset, "$", errors)

    seen_ids: set[str] = set()
    seen_nama_nums: list[int] = []
    sandhi_groups_checked = 0
    sandhi_segments_checked = 0
    word_chips_checked = 0

    for idx, verse in enumerate(verses):
        vid = verse.get("id")
        vloc = f"verses[{idx}]({vid})"
        if not isinstance(vid, str) or not vid.strip():
            errors.append(f"Missing verse id at index {idx}")
        elif vid in seen_ids:
            errors.append(f"Duplicate verse id: {vid}")
        else:
            seen_ids.add(vid)

        for field in ("label", "meaning", "sloka"):
            val = verse.get(field)
            # Sastry translates only the first Dhyānam verse; the others say so on screen.
            if field == "meaning" and vid in ("D2", "D3", "D4") and val == "":
                continue
            if not isinstance(val, str) or not val.strip():
                errors.append(f"Empty {field} at {vloc}")

        scripts_obj = verse.get("scripts", {})
        for s in SCRIPTS:
            validate_script_text(scripts_obj.get(s), s, f"{vloc}.scripts.{s}", errors)

        sandhi_obj = verse.get("sandhi", {})
        sandhi_disp = verse.get("sandhiDisplay", {})
        group_counts = [len(sandhi_obj.get(s, [])) for s in SCRIPTS]
        if len(set(group_counts)) != 1 or group_counts[0] < 1:
            errors.append(f"Sandhi group count mismatch at {vloc}: {group_counts}")
        else:
            n_groups = group_counts[0]
            sandhi_groups_checked += n_groups
            for g in range(n_groups):
                seg_counts = [len(sandhi_obj[s][g]) for s in SCRIPTS]
                if len(set(seg_counts)) != 1 or seg_counts[0] < 1:
                    errors.append(f"Sandhi segment count mismatch at {vloc}.sandhi[{g}]: {seg_counts}")
                    continue
                sandhi_segments_checked += seg_counts[0]
                for seg_i in range(seg_counts[0]):
                    for s in SCRIPTS:
                        validate_script_text(
                            sandhi_obj[s][g][seg_i],
                            s,
                            f"{vloc}.sandhi.{s}[{g}][{seg_i}]",
                            errors,
                        )

        for s in SCRIPTS:
            expected_disp = " • ".join(" - ".join(grp) for grp in sandhi_obj.get(s, []))
            if sandhi_disp.get(s) != expected_disp:
                errors.append(f"sandhiDisplay mismatch at {vloc}.{s}")

        namas_list = verse.get("namas", [])
        if not isinstance(namas_list, list) or not namas_list:
            errors.append(f"Empty namas array at {vloc}")
            continue

        cat = verse.get("category")
        if cat == "namas" and len(namas_list) != len(sandhi_obj.get("dev", [])):
            errors.append(
                f"Verse nama count ({len(namas_list)}) != sandhi group count ({len(sandhi_obj.get('dev', []))}) at {vloc}"
            )

        for n_idx, nm in enumerate(namas_list):
            nloc = f"{vloc}.namas[{n_idx}]"
            if cat == "namas":
                num = nm.get("n")
                if not isinstance(num, int) or not (1 <= num <= 1000):
                    errors.append(f"Invalid nama number at {nloc}: {num!r}")
                else:
                    seen_nama_nums.append(num)

            nm_scripts = nm.get("scripts", {})
            nm_sandhi = nm.get("sandhi", {})
            for s in SCRIPTS:
                validate_script_text(nm_scripts.get(s), s, f"{nloc}.scripts.{s}", errors)

            nm_seg_counts = [len(nm_sandhi.get(s, [])) for s in SCRIPTS]
            if len(set(nm_seg_counts)) != 1 or nm_seg_counts[0] < 1:
                errors.append(f"Nama sandhi segment count mismatch at {nloc}: {nm_seg_counts}")
            else:
                for seg_i in range(nm_seg_counts[0]):
                    for s in SCRIPTS:
                        validate_script_text(
                            nm_sandhi[s][seg_i],
                            s,
                            f"{nloc}.sandhi.{s}[{seg_i}]",
                            errors,
                        )
                if cat == "namas":
                    for s in SCRIPTS:
                        if nm_sandhi[s] != sandhi_obj[s][n_idx]:
                            errors.append(f"Nama sandhi != verse sandhi group at {nloc}.{s}")

            if cat == "namas" and (not isinstance(nm.get("gloss"), str) or not nm["gloss"].strip()):
                errors.append(f"Empty nama gloss at {nloc}")

            words = nm.get("words", [])
            if not isinstance(words, list) or not words:
                errors.append(f"Empty words at {nloc}")
            else:
                for w_idx, w in enumerate(words):
                    word_chips_checked += 1
                    wloc = f"{nloc}.words[{w_idx}]"
                    for s in SCRIPTS:
                        validate_script_text(w.get(s), s, f"{wloc}.{s}", errors)
                    if cat == "namas" and (not isinstance(w.get("gloss"), str) or not w["gloss"].strip()):
                        errors.append(f"Empty word gloss at {wloc}")

    expected_nums = list(range(1, 1001))
    if seen_nama_nums != expected_nums:
        missing = sorted(set(expected_nums) - set(seen_nama_nums))
        dups = len(seen_nama_nums) - len(set(seen_nama_nums))
        errors.append(
            f"Nāma sequence 1..1000 mismatch: count={len(seen_nama_nums)}, "
            f"dups={dups}, missing={missing[:10]}"
        )

    if errors:
        print(f"VALIDATION FAILED with {len(errors)} error(s):", file=sys.stderr)
        for err in errors[:30]:
            print(f"  - {err}", file=sys.stderr)
        return 1

    size_kb = DATA_PATH.stat().st_size / 1024
    print("VALIDATION PASSED")
    print(f"  Dataset: {DATA_PATH} ({size_kb:.1f} KB)")
    print(f"  Verses: {len(verses)} (4 Dhyānam + 179 stotram passages), Nāmas: {len(seen_nama_nums)} (contiguous 1..1000)")
    print(f"  NFC strings verified: {nfc_strings_checked}")
    print(f"  Sandhi groups verified: {sandhi_groups_checked} ({sandhi_segments_checked} multi-script segments)")
    print(f"  Word-by-word chips verified: {word_chips_checked}")
    print("  Script purity & Tamil superscript ordering checks: 0 errors")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
