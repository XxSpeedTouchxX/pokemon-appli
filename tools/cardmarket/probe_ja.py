#!/usr/bin/env python3
"""probe_ja.py : le numéro imprimé des cartes japonaises existe-t-il dans TCGdex japonais ? Lancé dans GitHub Actions, n'écrit rien."""
import json
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "tcgdex"))
from cmfiles import CM, get_json  # noqa: E402
A = "https://api.tcgdex.net/v2/ja/"
sets = get_json(A + "sets")
print(len(sets), "extensions")
for s in sets:
    print("S", s["id"], s["name"], s.get("cardCount"))
for sid, num in (("SV2a", "201"), ("SV2a", "006"), ("M6", "084"), ("S12a", "001"), ("SM8b", "001"), ("neo1", "001")):
    try:
        c = get_json(A + f"sets/{sid}/{num}")
        print("C", sid, num, c.get("name"), c.get("localId"), c.get("rarity"), c.get("set", {}).get("cardCount"), json.dumps(c.get("pricing"))[:400], c.get("image"))
    except Exception as e:  # noqa: BLE001
        print("C", sid, num, e)
prods = [p for p in get_json(CM + "productList/products_singles_6.json")["products"]]
for e in (5328, 6636, 5198, 6602, 4169, 3866, 5519, 4239):
    L = [p for p in prods if p["idExpansion"] == e]
    L.sort(key=lambda p: p["idProduct"])
    print("E", e, len(L), [(i + 1, p["idProduct"], p["name"][:14]) for i, p in enumerate(L)][:12], [(i + 1, p["idProduct"], p["name"][:14]) for i, p in enumerate(L)][-45:])
