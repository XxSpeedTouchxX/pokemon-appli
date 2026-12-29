#!/usr/bin/env python3
"""wiki_probe.py : règles (robots.txt) et accès public (API MediaWiki) de Poképédia et de Bulbapedia, puis exemples de
pages de produits scellés (2026-12-29, photos des anciens produits). Écrit wiki-probe.json, rapport de travail."""
import json
import time
import urllib.parse
from pathlib import Path

import discover as D

WIKIS = {"pokepedia": ("https://www.pokepedia.fr", "/api.php"), "bulbapedia": ("https://bulbapedia.bulbagarden.net", "/w/api.php"),
         "archives": ("https://archives.bulbagarden.net", "/w/api.php")}
D.UA = "DropicardsBot/1.0 (+https://dropicards.fr)"
out = {}


def api(name, **q):
    time.sleep(2)
    base, path = WIKIS[name]
    st, tx = D.get(base + path + "?" + urllib.parse.urlencode({"format": "json", "formatversion": 2, **q}))
    print(name, q, st, len(tx))
    try:
        return json.loads(tx)
    except ValueError:
        return {"status": st, "text": tx[:300]}


for name, (base, _) in WIKIS.items():
    st, tx = D.get(base + "/robots.txt")
    out[name] = {"robots": [st, tx[:6000]], "info": api(name, action="query", meta="siteinfo", siprop="general|rightsinfo")}
SEARCH = {"pokepedia": ["Coffret Dresseur d'élite JCC", "Display booster Noir & Blanc", "Deck à thème"],
          "bulbapedia": ["TCG Series merchandise", "Elite Trainer Box (TCG)"], "archives": ["Elite Trainer Box", "Black White booster", "Theme Deck", "Booster Box"]}
for name, qs in SEARCH.items():
    if out[name]["robots"][0] == 200 and "query" in out[name]["info"]:
        for q in qs:
            r = api(name, action="query", list="search", srsearch=q, srlimit=40, srnamespace="6" if name == "archives" else "0|6")
            out[name][q] = [x["title"] for x in r.get("query", {}).get("search", [])] or r
if "query" in out["bulbapedia"]["info"]:
    for t in ["Elite Trainer Box (TCG)", "Black & White TCG Series merchandise", "Sun & Moon TCG Series merchandise", "Theme Deck (TCG)", "Black & White (TCG)"]:
        out["bulbapedia"]["page:" + t] = api("bulbapedia", action="parse", page=t, prop="wikitext", redirects=1).get("parse", {}).get("wikitext", "")[:15000]
Path(__file__).with_name("wiki-probe.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), "utf-8")
