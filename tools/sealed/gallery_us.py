#!/usr/bin/env python3
"""
gallery_us.py : visuels officiels des anciens produits scellés (2026-12-29, porteur : « rajoute les photos là où il n'y
en a pas »). La galerie française ne garde presque rien d'avant 2025 ; la galerie américaine de Pokémon, si. Lancé dans
GitHub Actions (sealed-archive.yml) ; écrit gallery-us.json (année, nom, fiche, visuel) et une planche de contrôle par
année dans tools/sealed/gallery-us/. Une page par année, une requête toutes les 2 secondes, arrêt si le site bloque.
"""
import html
import io
import json
import re
import sys
import time
from pathlib import Path

import discover as D
import fetch_images as F
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
URL = D.BASE + "/us/pokemon-tcg/product-gallery"


def main():
    out, sheets = [], HERE / "gallery-us"
    sheets.mkdir(exist_ok=True)
    site = D.Polite()
    for y in range(2010, 2027):
        status, text = site.page(f"{URL}/{y}")
        page = D.Page()
        page.feed(text)
        rows = []
        for href, card in page.cards.items():
            m = re.match(r"^(?:https://www\.pokemon\.com)?/us/pokemon-tcg/product-gallery/([a-z0-9-]+)/?$", href)
            if not m or m.group(1).isdigit() or not card["imgs"]:
                continue
            src, alt = card["imgs"][0]
            name = " ".join(card["text"]) or re.sub(r"<[^>]+>", "", html.unescape(alt))
            rows.append({"y": y, "slug": m.group(1), "name": re.sub(r"\s+", " ", name)[:160], "img": D.absolute(src)})
        print(f"{y} : {status} · {len(text)} car. · {len(rows)} vignette(s)")
        out += rows
        if "--sheets" in sys.argv and rows:
            cols = 6
            sheet = Image.new("RGB", (cols * 200, ((len(rows) - 1) // cols + 1) * 130), "white")
            pen = ImageDraw.Draw(sheet)
            for i, r in enumerate(rows):
                time.sleep(1)
                data = F.download(r["img"])
                x, yy = i % cols * 200, i // cols * 130
                r["ok"] = bool(data)
                if data:
                    im = Image.open(io.BytesIO(data)).convert("RGBA")
                    r["size"] = im.size
                    im.thumbnail((196, 110))
                    sheet.paste(im, (x, yy), im)
                else:
                    print("  ", r["img"], F.LAST["why"])
                pen.text((x + 2, yy + 113), f"{i} {r['slug'][:30]}", fill="black")
            sheet.save(sheets / f"{y}.webp", "WEBP", quality=70)
    (HERE / "gallery-us.json").write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in out) + "\n]\n", "utf-8")


if __name__ == "__main__":
    main()
