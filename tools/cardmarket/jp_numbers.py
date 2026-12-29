#!/usr/bin/env python3
"""
jp_numbers.py : numéro imprimé des cartes japonaises (2026-12-29, porteur : recherche eBay et Vinted « nom, numéro/numéro de la
série, Japanese »). Une carte japonaise n'a pas le numéro de la française (Dracaufeu-ex 151 : 199/165 → 201/165).

Source : TCGdex japonais, qui donne le numéro et le produit Cardmarket de chaque carte. Une extension déjà lue n'est pas relue.
Sortie : tools/cardmarket/jp-numbers.json {"sets": {extension: total imprimé}, "num": {idProduct: "201/165"}}, lu par jp_prices.py.
Avant 2001, les cartes japonaises n'ont pas de numéro : rien. Usage : python3 tools/cardmarket/jp_numbers.py
"""
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "tcgdex"))
from cmfiles import get_json  # noqa: E402

API = "https://api.tcgdex.net/v2/ja/"
OUT = Path(__file__).with_name("jp-numbers.json")
SKIP = re.compile(r"^(CS|PMCG|WCS|SVL|SVK|MBG|MC$)|-P$")  # chinois mal rangés, cartes sans numéro, decks, promos


def fetch(path, tries=3):
    for i in range(tries):
        try:
            return get_json(API + path)
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                print("échec", path, e)
    return None


def main():
    doc = json.loads(OUT.read_text("utf-8")) if OUT.exists() else {"sets": {}, "num": {}}
    sets = [s for s in fetch("sets") or [] if s["id"] not in doc["sets"] and not SKIP.search(s["id"])]
    with ThreadPoolExecutor(8) as pool:
        for s, full in zip(sets, pool.map(lambda s: fetch("sets/" + s["id"]), sets)):
            total = ((full or {}).get("cardCount") or {}).get("official") or 0
            if not full or not total:
                continue
            cards = list(pool.map(lambda c: fetch("cards/" + c["id"]), full.get("cards") or []))
            n = 0
            for c in cards:
                pid = (((c or {}).get("pricing") or {}).get("cardmarket") or {}).get("idProduct")
                if pid and str(c.get("localId", "")).isdigit():
                    doc["num"][str(pid)] = f"{int(c['localId']):03d}/{total:03d}"
                    n += 1
            if n and None not in cards:
                doc["sets"][s["id"]] = total
            print(s["id"], total, n, "/", len(cards))
    OUT.write_text(json.dumps(doc, separators=(",", ":"), sort_keys=True), "utf-8")
    print(len(doc["sets"]), "extensions,", len(doc["num"]), "numéros")


if __name__ == "__main__":
    main()
