#!/usr/bin/env python3
"""
gallery_us.py : visuels officiels des anciens produits scellés (2026-12-29, porteur : « rajoute les photos là où il n'y
en a pas »). La galerie française ne garde presque rien d'avant 2025 ; la galerie américaine de Pokémon, si, année par
année. Le site refuse les lectures répétées : au plus PER_RUN pages par jour (workflow « Archives du scellé »), arrêt à la
première page refusée, rien n'est forcé ; une année lue n'est plus redemandée. Écrit gallery-us.json : années lues
(« years ») et vignettes (année, nom, fiche, visuel). archive.py relie ensuite chaque vignette à ses produits.
"""
import html
import json
import re
import time
from pathlib import Path

import discover as D

OUT = Path(__file__).resolve().with_name("gallery-us.json")
URL = D.BASE + "/us/pokemon-tcg/product-gallery"
YEARS = [2019, 2022, 2016, 2021, 2020, 2017, 2018, 2015, 2023, 2024, 2025]
PER_RUN = 2


def tiles(text, year):
    page = D.Page()
    page.feed(text)
    for href, card in page.cards.items():
        m = re.match(r"^(?:https://www\.pokemon\.com)?/us/pokemon-tcg/product-gallery/([a-z0-9-]+)/?$", href)
        if not m or m.group(1).isdigit() or not card["imgs"]:
            continue
        src, alt = card["imgs"][0]
        name = " ".join(card["text"]) or re.sub(r"<[^>]+>", "", html.unescape(alt))
        yield {"y": year, "slug": m.group(1), "name": re.sub(r"\s+", " ", name)[:200], "img": D.absolute(src)}


def main():
    doc = json.loads(OUT.read_text("utf-8")) if OUT.exists() else {"years": [], "tiles": []}
    todo = [y for y in YEARS if y not in doc["years"]][:PER_RUN]
    for i, y in enumerate(todo):
        time.sleep(20 if i else 0)
        status, text = D.get(f"{URL}/{y}")
        rows = list(tiles(text, y)) if status == 200 and not D.blocked(text) else []
        print(f"{y} : {status} · {len(text)} car. · {len(rows)} vignette(s)")
        if not rows:
            print("Page refusée ou vide : on s'arrête, nouvel essai demain.")
            break
        doc["years"].append(y)
        doc["tiles"] += rows
    left = [y for y in YEARS if y not in doc["years"]]
    print("Années restantes :", left or "aucune")
    OUT.write_text(json.dumps({"years": doc["years"]})[:-1] + ',\n"tiles": [\n' + ",\n".join(json.dumps(r, ensure_ascii=False) for r in doc["tiles"]) + "\n]}\n", "utf-8")


if __name__ == "__main__":
    main()
