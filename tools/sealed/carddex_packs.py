#!/usr/bin/env python3
"""
carddex_packs.py : photo des boosters que la galerie officielle Pokémon ne montre pas (2027-01-02, porteur, point K1 :
« il nous faut le visuel de tous les produits scellés de l'application »).

Source : CardDex (https://carddex.dev), API publique sans clé, GET /v1/sets/{extension}/packs. Seules les photos
« image_source: carddex » (prises par CardDex) sont gardées : leurs conditions permettent de les enregistrer, de les
redimensionner et de les afficher, même dans une app payante, avec la mention « Données : CardDex » et un lien (elle est dans
Réglages › Sources et licences, tools/web/legal.js : ne pas la retirer). Leurs photos « cardmarket » ne sont pas réutilisables.

Chaque booster de l'app sans photo reçoit un booster de la même extension : le premier modèle pour le booster normal,
les suivants pour les autres formats (5 ou 6 cartes, sous pochette, mini-booster), dont la pochette porte les mêmes dessins.
Les photos déjà présentes ne sont jamais remplacées. Trace de chaque photo : tools/sealed/carddex-packs.json.

Usage : python3 tools/sealed/carddex_packs.py   (workflow « Photos des boosters »)
"""
import json
import re
import sys
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from fetch_images import OUT, UA, to_webp

HERE = Path(__file__).parent
API = "https://api.carddex.dev/v1/sets/{}/packs"
IMAGE = re.compile(r"^https://images\.carddex\.dev/packs/[\w./%-]+\.(webp|png|jpe?g)(\?v=\d+)?$", re.I)
TRACE = HERE / "carddex-packs.json"
PAUSE = 2.2  # 30 lectures par minute au plus sans clé
# Boosters sans extension dans l'app : extension de CardDex.
NO_SET = {"cm-669556": "trick-or-trade-2022", "cm-719775": "trick-or-trade-2023", "cm-775963": "trick-or-trade-2024"}


def read(url, accept):
    with urlopen(Request(url, headers={"User-Agent": UA, "Accept": accept}), timeout=60) as resp:
        return resp.read()


def own_packs(doc):
    """Modèles photographiés par CardDex lui-même, dans leur ordre."""
    rows = [p for p in doc.get("data") or [] if p.get("image_source") == "carddex" and IMAGE.match(p.get("image_url") or "")]
    return [{"label": p.get("label") or "", "url": p["image_url"]} for p in sorted(rows, key=lambda p: p.get("position") or 0)]


def rank(p):
    """Ordre des formats d'une extension : le booster normal d'abord."""
    n = p["name"].lower()
    return 3 if n.startswith("mini") else 2 if "pochette" in n else 1 if "cartes)" in n else 0


def assign(products, packs):
    """{id du produit: modèle} : un modèle différent par format quand l'extension en a plusieurs."""
    by_set, out = {}, {}
    for p in products:
        s = p.get("set") or NO_SET.get(p["id"])
        if p["type"] == "BST" and s and packs.get(s):
            by_set.setdefault(s, []).append(p)
    for s, ps in by_set.items():
        for i, p in enumerate(sorted(ps, key=lambda p: (rank(p), p["id"]))):
            out[p["id"]] = dict(packs[s][i % len(packs[s])], set=s)
    return out


def main():
    products = [p for f in ("products.json", "archive-products.json")
                for p in json.loads((HERE / f).read_text("utf-8"))["products"]]
    boosters = [p for p in products if p["type"] == "BST"]
    missing = {p["id"] for p in boosters if not (OUT / (p["id"] + ".webp")).exists()}
    trace = json.loads(TRACE.read_text("utf-8")) if TRACE.exists() else {}
    packs, refused = {}, 0
    for s in sorted({p.get("set") or NO_SET.get(p["id"]) or "" for p in boosters if p["id"] in missing} - {""}):
        time.sleep(PAUSE)
        try:
            packs[s] = own_packs(json.loads(read(API.format(s), "application/json")))
        except (HTTPError, URLError, TimeoutError, ValueError) as e:
            print(f"  {s} : {e}")
            refused += 1
    done, cache = 0, {}
    for pid, pack in assign(boosters, packs).items():
        if pid not in missing:
            continue
        try:
            if pack["url"] not in cache:
                time.sleep(1)
                cache[pack["url"]] = read(pack["url"], "image/webp,image/*")
            to_webp(cache[pack["url"]], OUT / (pid + ".webp"))
        except (HTTPError, URLError, TimeoutError, OSError) as e:
            print(f"  {pid} : {e}")
            continue
        trace[pid] = pack
        done += 1
    TRACE.write_text(json.dumps(trace, ensure_ascii=False, indent=1, sort_keys=True) + "\n", "utf-8")
    left = [p["id"] + " " + p["name"] for p in boosters if not (OUT / (p["id"] + ".webp")).exists()]
    print(f"{done} photo(s) de booster ajoutée(s), {sum(map(len, packs.values()))} modèles lus · encore sans photo : {left or 'aucun'}")
    if packs == {} and refused:
        sys.exit("CardDex ne répond pas.")


if __name__ == "__main__":
    main()
