#!/usr/bin/env python3
"""recon_jp.py : essai des prix japonais (2026-12-29, « go » du porteur). Lancé dans GitHub Actions, n'écrit rien.
Lit les fichiers publics Cardmarket (cartes, scellé, prix) : extensions qu'aucune carte du catalogue n'utilise, leur nom d'après
leurs produits scellés, et versions des mêmes cartes (idMetacard) dans ces extensions."""
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "tcgdex"))
from cmfiles import CM, get_json  # noqa: E402

singles = get_json(CM + "productList/products_singles_6.json")["products"]
sealed = get_json(CM + "productList/products_nonsingles_6.json")["products"]
guide = {g["idProduct"]: g for g in get_json(CM + "priceGuide/price_guide_6.json")["priceGuides"]}
doc = json.loads((ROOT / "web" / "data" / "cards.json").read_text("utf-8"))
F = {k: i for i, k in enumerate(doc["fields"])}
P = {p["idProduct"]: p for p in singles}
print("exemple", singles[0], singles[-1], len(singles))
names = defaultdict(list)
for p in sealed:
    names[p.get("idExpansion")].append(p["name"])
label = lambda e: min((n for n in names[e] if "ooster" in n), key=len, default=(names[e] or ["?"])[0])
west, set_exp = set(), defaultdict(Counter)
for r in doc["cards"]:
    c = r[F["cmid"]] if len(r) > F["cmid"] else 0
    if c in P:
        west.add(P[c]["idExpansion"])
        set_exp[r[F["set"]]][P[c]["idExpansion"]] += 1
known_meta = {P[r[F["cmid"]]]["idMetacard"] for r in doc["cards"] if len(r) > F["cmid"] and r[F["cmid"]] in P}
by = defaultdict(list)
for p in singles:
    by[p["idExpansion"]].append(p)
print("\n== extensions sans carte du catalogue")
for e in sorted(set(by) - west, key=lambda e: min(p["dateAdded"] for p in by[e])):
    L = by[e]
    print(e, len(L), min(p["dateAdded"] for p in L)[:10], "prix", sum(1 for p in L if (guide.get(p["idProduct"]) or {}).get("trend")),
          "meta connues", sum(1 for p in L if p["idMetacard"] in known_meta), "|", label(e), "|", L[0]["name"][:40])
meta = defaultdict(list)
for p in singles:
    meta[p["idMetacard"]].append(p)
for cid in ("sv03.5-199", "sv03.5-006", "sv08-238", "me02.5-276", "30th-150", "base1-4", "swsh7-215", "sv10.5w-001"):
    r = next((r for r in doc["cards"] if r[0] == cid), None)
    if not r or r[F["cmid"]] not in P:
        print("\n", cid, "non reliée"); continue
    o = P[r[F["cmid"]]]
    print("\n==", cid, r[1], r[4], o)
    for p in sorted(meta[o["idMetacard"]], key=lambda p: (p["idExpansion"], p["idProduct"])):
        g = guide.get(p["idProduct"]) or {}
        print("  ", p["idProduct"], p["idExpansion"], "W" if p["idExpansion"] in west else "-", p["dateAdded"][:10], g.get("trend"), g.get("avg30"), "|", label(p["idExpansion"]), "|", p["name"])
