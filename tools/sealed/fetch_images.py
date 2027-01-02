#!/usr/bin/env python3
"""
fetch_images.py : télécharge une seule fois le visuel officiel de chaque produit de tools/sealed/products.json
(galerie Pokémon France) et l'enregistre en WebP dans web/img/products/<id>.webp. Lancé par le workflow
« Catalogue scellé » quand la liste des produits change.

Visuel retenu : la vignette de la galerie (16:9), qui montre toujours la boîte. Les images « inline » des
fiches montrent souvent le contenu (cartes promo, dés…) plutôt que le produit : elles ne sont pas utilisées.
Les visuels déjà présents ne sont pas retéléchargés. Une requête toutes les deux secondes.
"""
import io
import json
import sys
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PRODUCTS = Path(__file__).with_name("products.json")
ARCHIVE = Path(__file__).with_name("archive-products.json")
OUT = ROOT / "web" / "img" / "products"
UA = "Mozilla/5.0 (compatible; PKM-App/1.0; +https://github.com/XxSpeedTouchxX/pokemon-appli)"
MAX_SIDE = 800
PAUSE = 2


def candidates(tile):
    """La vignette de la galerie (la boîte du produit)."""
    return [tile]


LAST = {"why": ""}  # raison du dernier échec, écrite dans le journal (2026-11-15 : savoir si le site refuse GitHub)


def download(url):
    req = Request(url, headers={"User-Agent": UA, "Accept": "image/png,image/*"})
    try:
        with urlopen(req, timeout=60) as resp:
            data = resp.read()
            ok = data[:4] == b"\x89PNG" or data[:3] == b"\xff\xd8\xff"
            LAST["why"] = "" if ok else f"réponse {resp.status}, {resp.headers.get('Content-Type', '?')}, pas une image"
            return data if ok else None
    except HTTPError as e:
        LAST["why"] = f"réponse {e.code}"
    except (URLError, TimeoutError) as e:
        LAST["why"] = f"injoignable ({getattr(e, 'reason', e)})"
    return None


def to_169(im):
    """Visuel opaque d'un autre format que 16:9 (images « product-showcase » en 4:3 de Règne Delta, 2026-11-11, porteur :
    « harmonise la taille de tous les items ») : on garde les 85 % du milieu en hauteur et on complète les côtés avec la
    couleur moyenne du bord gauche, pour que la boîte occupe la même place que sur les vignettes 16:9 de la galerie."""
    w, h = im.size
    if h > w:  # booster photographié debout, sans transparence : gardé entier, sans bandes de couleur
        return im
    if im.getchannel("A").getextrema()[0] < 250 or abs(w / h - 16 / 9) < 0.08:
        return im
    ch = round(h * 0.85) if w / h < 16 / 9 else h
    cy = (h - ch) // 2
    tw = max(w, round(ch * 16 / 9))
    edge = im.crop((0, cy, min(6, w), cy + ch)).convert("RGB").resize((1, 1), Image.BOX).getpixel((0, 0))
    out = Image.new("RGBA", (tw, ch), edge + (255,))
    out.paste(im.crop((0, cy, w, cy + ch)), ((tw - w) // 2, 0))
    return out


def to_webp(data, path):
    """Recadre les bords transparents, réduit à 800 px au plus et enregistre en WebP (transparence gardée)."""
    im = Image.open(io.BytesIO(data))
    im = im.convert("RGBA")
    alpha = im.getchannel("A")
    if alpha.getextrema()[0] < 250:
        box = alpha.point(lambda a: 255 if a > 8 else 0).getbbox()
        if box:
            im = im.crop(box)
    im.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    im = to_169(im)
    opaque = im.getchannel("A").getextrema()[0] >= 250
    (im.convert("RGB") if opaque else im).save(path, "WEBP", quality=82, method=6)
    return im.size


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    products = json.loads(PRODUCTS.read_text("utf-8"))["products"]
    if ARCHIVE.exists():  # produits des séries passées (archive.py)
        products += json.loads(ARCHIVE.read_text("utf-8"))["products"]
    done, missing = 0, []
    for p in products:
        if not p.get("img"):
            continue
        path = OUT / (p["id"] + ".webp")
        if path.exists():
            continue
        for url in candidates(p["img"]):
            time.sleep(PAUSE)
            data = download(url)
            if not data:
                continue
            w, h = to_webp(data, path)
            print(f"  {p['id']} : vignette {w} × {h}, {path.stat().st_size // 1024} Ko")
            done += 1
            break
        else:
            missing.append(p["id"])
            print(f"  {p['id']} : aucun visuel ({LAST['why'] or 'adresse vide'})")
    total = sum(f.stat().st_size for f in OUT.glob("*.webp"))
    print(f"{done} visuel(s) ajouté(s) · {len(list(OUT.glob('*.webp')))} au total, {total // 1024} Ko · sans visuel : {missing or 'aucun'}")
    if missing and len(missing) == sum(1 for p in products if p.get("img")):
        sys.exit("Aucun visuel téléchargé : le site bloque peut-être les images.")


if __name__ == "__main__":
    main()
