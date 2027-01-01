#!/usr/bin/env python3
"""
lang_probe.py : mesure, sans rien publier, des visuels anglais et japonais disponibles pour les cartes de l'app
(2027-01-01, porteur : « lorsque je choisis le drapeau japonais, la carte change de visuel »).
Écrit un résumé dans le journal du job. Usage : python3 tools/visuels/lang_probe.py
"""
import json
import re
import sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "tcgdex"))
from cmfiles import get_json  # noqa: E402
from build_index import image_sig  # noqa: E402


def fetch(path):
    for _ in range(3):
        try:
            return get_json("https://api.tcgdex.net/v2/" + path)
        except Exception:  # noqa: BLE001
            pass
    return None


def sets_of(lang):
    lst = fetch(lang + "/sets") or []
    with ThreadPoolExecutor(8) as pool:
        return [s for s in pool.map(lambda s: fetch(f"{lang}/sets/{s['id']}"), lst) if s]


def main():
    cards = json.loads((ROOT / "web/data/cards.json").read_text("utf-8"))["cards"]
    en = {c["id"]: c.get("image") for s in sets_of("en") for c in s.get("cards") or []}
    got = Counter()
    miss = Counter()
    for c in cards:
        k = "ok" if en.get(c[0]) else "sans image" if c[0] in en else "carte absente"
        got[k] += 1
        if k != "ok":
            miss[c[2]] += 1
    print("ANGLAIS", len(cards), dict(got))
    print("  manquent par extension", miss.most_common(40))
    ja = sets_of("ja")
    num = json.loads((ROOT / "tools/cardmarket/jp-numbers.json").read_text("utf-8"))
    print("JAPONAIS extensions", len(ja))
    for s in ja:
        cs = s.get("cards") or []
        print("  ", s["id"], s.get("name"), (s.get("cardCount") or {}).get("official"), "cartes", len(cs), "images", sum(1 for c in cs if c.get("image")), "numéros", s["id"] in num["sets"])
    one = next((c for s in ja for c in s.get("cards") or [] if c.get("image")), None)
    print("exemple", one)
    for p in ["sv2a_ja-201", "sv2a_ja-1", "sv2a_ja-99999", "sv8_ja-132", "s12a_ja-205", "s8b_ja-1", "sm12a_ja-1", "sm8b_ja-1", "xy1a_ja-1", "cp6_ja-1", "bw1a_ja-1", "m1L_ja-1", "m1l_ja-1", "m2_ja-1", "m2a_ja-1", "m5_ja-1", "base1_ja-1", "pmcg1_ja-1", "neo1_ja-1"]:
        print("  scrydex", p, image_sig("sdx:" + p))


if __name__ == "__main__":
    main()
