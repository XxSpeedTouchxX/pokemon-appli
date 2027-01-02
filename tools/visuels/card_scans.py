#!/usr/bin/env python3
"""Visuels des dernières cartes sans image (2027-01-02, porteur, point K2 : « très important »).

TCGdex, pokemontcg.io et Scrydex n'ont pas ces cartes. Leur scan vient de CardDex (carddex.dev, crédité « Data by
CardDex » dans les mentions de l'app) ; il est copié dans web/img/local/ en deux tailles et inscrit dans
web/data/img-local.json sous le chemin « en/dc/<carte> ». Le calcul quotidien (tcgdex/build_index.py) donne ce chemin
aux cartes qui n'ont toujours pas de visuel ailleurs : un vrai scan TCGdex passe donc toujours avant.

Usage : python tools/visuels/card_scans.py [--all]   (sans --all : seulement les cartes pas encore copiées)
"""
import hashlib
import io
import json
import pathlib
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from mirror_set import LIST, OUT, ROOT, fetch, name_of

TABLE = pathlib.Path(__file__).with_name("card-scans.json")
IMAGES = "https://images.carddex.dev/cards/"


def path_of(cid):
    return "en/dc/" + cid


def save(raw, path):
    """Le scan aux deux tailles de l'app (600 × 825 et 245 × 337), ou None si l'image n'a pas la forme d'une carte."""
    from PIL import Image
    im = Image.open(io.BytesIO(raw)).convert("RGBA")
    if im.width < 240 or not 0.66 < im.width / im.height < 0.78:
        return None
    out = []
    for size, end in (((600, 825), ""), ((245, 337), "-low")):
        b = io.BytesIO()
        im.resize(size, Image.LANCZOS).save(b, "WEBP", quality=86, method=6)
        (OUT / (name_of(path) + end + ".webp")).write_bytes(b.getvalue())
        out.append(b.getvalue())
    return hashlib.md5(b"".join(out)).hexdigest()[:8]


def apply_local(cards, f_id=0, f_img=5, listed=None):
    """Donne leur copie locale aux cartes sans visuel. Renvoie le nombre de cartes complétées."""
    if listed is None:
        listed = json.loads(LIST.read_text("utf-8")).get("p", {}) if LIST.exists() else {}
    n = 0
    for c in cards:
        if not c[f_img] and path_of(c[f_id]) in listed:
            c[f_img] = path_of(c[f_id])
            n += 1
    return n


def apply_reprints(cards, img_from, f_id=0, f_img=5, table=None):
    """Visuel de la carte d'origine pour les réimpressions de la table, et sa provenance (imgFrom)."""
    if table is None:
        table = json.loads(TABLE.read_text("utf-8"))["reprints"]
    imgs = {c[f_id]: c[f_img] for c in cards if c[f_id] in table.values()}
    n = 0
    for c in cards:
        src = table.get(c[f_id])
        if src and not c[f_img] and imgs.get(src):
            c[f_img], img_from[c[f_id]] = imgs[src], src
            n += 1
    return n


def main(argv):
    doc = json.loads(LIST.read_text("utf-8"))
    for cid, tries in json.loads(TABLE.read_text("utf-8"))["scans"].items():
        path = path_of(cid)
        if path in doc["p"] and "--all" not in argv:
            continue
        for t in tries:
            raw = fetch(IMAGES + t + ".webp", tries=4)
            v = save(raw, path) if raw else None
            print("COPIE" if v else "MANQUE", cid, t, len(raw or b"") // 1024, "Ko", flush=True)
            if v:
                doc["p"][path] = v
                break
            time.sleep(0.5)
    doc["p"] = dict(sorted(doc["p"].items()))
    doc["n"] = len(doc["p"])
    LIST.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n", "utf-8")
    for name in ("cards.json", "cards-base.json"):
        # Ligne par ligne (une carte par ligne) : le fichier garde sa mise en forme.
        p, n = ROOT / "web/data" / name, 0
        fields = json.loads(p.read_text("utf-8"))["fields"]
        lines = p.read_text("utf-8").split("\n")
        for k, line in enumerate(lines):
            if line.startswith('["'):
                body = line.rstrip(",")
                try:
                    row = json.loads(body)
                except ValueError:
                    continue
                if len(row) == len(fields) and apply_local([row], fields.index("id"), fields.index("img"), doc["p"]):
                    lines[k] = json.dumps(row, ensure_ascii=False, separators=(",", ":")) + line[len(body):]
                    n += 1
        if n:
            p.write_text("\n".join(lines), "utf-8")
        print(name, n, "cartes complétées")


if __name__ == "__main__":
    main(sys.argv[1:])
