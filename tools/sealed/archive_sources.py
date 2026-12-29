#!/usr/bin/env python3
"""
archive_sources.py : sources des produits scellés d'avant Écarlate et Violet (2026-12-29, porteur : « rajoute tous les
items scellés de toutes les extensions de chaque série avant Écarlate et Violet »). Lancé dans GitHub Actions
(sealed-archive.yml), à la main ou quand ce fichier change ; écrit un seul rapport de travail, archive-sources.json :
  cm      : catalogue public Cardmarket du scellé (id, nom, catégorie, extension, ajouté le, tendance, plus bas) ;
  gallery : vignettes de la galerie officielle Pokémon France, année par année (nom, adresse de la fiche, visuel) ;
  pages   : pages officielles des extensions sur tcg.pokemon.com (« Produits à l'affiche »).
Une requête toutes les 2 secondes ; une page refusée est notée et laissée.
"""
import json
import re
import time
from pathlib import Path

import discover as D
import expansions as E

OUT = Path(__file__).with_name("archive-sources.json")
SLUGS = ["crown-zenith", "silver-tempest", "lost-origin", "pokemon-go", "astral-radiance", "brilliant-stars", "fusion-strike",
         "celebrations", "evolving-skies", "chilling-reign", "battle-styles", "shining-fates", "vivid-voltage", "champions-path",
         "darkness-ablaze", "rebel-clash", "sword-shield", "cosmic-eclipse", "hidden-fates", "unified-minds", "unbroken-bonds",
         "team-up", "lost-thunder", "dragon-majesty", "celestial-storm", "forbidden-light", "ultra-prism", "crimson-invasion",
         "shining-legends", "burning-shadows", "guardians-rising", "sun-moon", "evolutions", "generations"]


def gallery():
    out = []
    for y in range(2011, 2025):
        url = f"{D.GALLERY}/{y}"
        status, text = D.get(url)
        page = D.Page()
        page.feed(text)
        n = 0
        for href, card in page.cards.items():
            m = re.match(r"^(?:https://www\.pokemon\.com)?(/fr/jcc-pokemon/galerie-produits/([a-z0-9-]+))/?$", href)
            if not m or m.group(2).isdigit() or not card["imgs"]:
                continue
            src, alt = card["imgs"][0]
            out.append({"y": y, "slug": m.group(2), "name": D.strip_brand(re.sub(r"<[^>]+>", "", alt)) or " ".join(card["text"])[:120], "text": " ".join(card["text"])[:160], "img": D.absolute(src)})
            n += 1
        print(f"{url} : {status} · {len(text)} car. · {n} vignette(s)")
        time.sleep(2)
    return out


def pages():
    out = {}
    for slug in SLUGS:
        for lang in ("fr-fr", "en-us"):
            time.sleep(2)
            status, page = E.get(f"https://tcg.pokemon.com/{lang}/expansions/{slug}/")
            found = E.parse(page) if status == 200 else []
            print(f"{lang} {slug} : {status} · {len(page)} car. · {len(found)} produit(s)")
            if found:
                out[slug] = {"lang": lang, "products": found}
                break
    return out


def cardmarket():
    rows = []
    for p in D.load_cardmarket():
        rows.append([p["idProduct"], p["name"], p.get("categoryName"), p.get("idExpansion"), (p.get("dateAdded") or "")[:10], p["trend"], p["low"]])
    return rows


if __name__ == "__main__":
    doc = {"generated": time.strftime("%Y-%m-%d"), "cm": cardmarket(), "gallery": gallery(), "pages": pages()}
    print({k: len(v) for k, v in doc.items() if k != "generated"})
    OUT.write_text(json.dumps(doc, ensure_ascii=False).replace("], [", "],\n[").replace("}, {", "},\n{") + "\n", "utf-8")
