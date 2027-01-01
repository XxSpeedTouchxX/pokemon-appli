#!/usr/bin/env python3
"""
taille_visuels.py (2027-01-01, porteur : « la japonaise est floue ») : taille réelle et finesse des visuels anglais et
japonais selon la source, une carte par extension. Lecture seule ; planche de contrôle dans tools/visuels/apercu/.
finesse : part de détail perdue quand l'image est réduite à 245 points de large puis agrandie (0 = image déjà floue).
"""
import io
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen

from PIL import Image, ImageChops, ImageStat

UA = {"User-Agent": "Dropicards/1.0 (+https://dropicards.fr)"}
SDX = "https://images.scrydex.com/pokemon/"
OUT = "tools/visuels/apercu/"


def get(url):
    for _ in range(3):
        try:
            with urlopen(Request(url, headers=UA), timeout=40) as r:
                d = r.read()
            return Image.open(io.BytesIO(d)).convert("RGB"), len(d)
        except Exception as e:
            err = str(e)
    return None, err


def fine(im):
    a = im.resize((600, 825), Image.LANCZOS).convert("L")
    b = a.resize((245, 337), Image.LANCZOS).resize((600, 825), Image.BICUBIC)
    return ImageStat.Stat(ImageChops.difference(a, b)).mean[0]


def line(key, url):
    im, n = get(url)
    return (key, url, im.size if im else None, n, round(fine(im), 2) if im else None, im)


def main():
    ja = json.load(open("web/data/img-ja.json"))["p"]
    one = {}
    for cid, v in ja.items():
        one.setdefault(v.rsplit("-", 1)[0], (cid, v))
    jobs = []
    for s, (cid, v) in one.items():
        k = v.rsplit("-", 1)
        for size in ("small", "medium", "large"):
            jobs.append((s + " " + size, SDX + k[0] + "_ja-" + k[1] + "/" + size))
    for path, sd in (("en/sv/sv03.5/199", "sv3pt5-199"), ("en/base/base1/4", "base1-4"), ("en/swsh/swsh7/215", "swsh7-215"),
                     ("en/me/me02/125", "me2-125"), ("en/sm/sm12/236", "sm12-236"), ("en/xy/xy12/11", "xy12-11"), ("en/ex/ex3/100", "ex3-100"), ("en/neo/neo1/9", "neo1-9")):
        jobs += [("EN tcgdex " + path, "https://assets.tcgdex.net/" + path + "/high.png"), ("EN ptcg " + sd, "https://images.pokemontcg.io/" + sd.replace("-", "/") + "_hires.png"),
                 ("EN scrydex " + sd, SDX + sd + "/large")]
    with ThreadPoolExecutor(8) as pool:
        res = list(pool.map(lambda j: line(*j), jobs))
    for r in res:
        print(r[0], r[2], r[3], r[4])
    pick = [r for r in res if r[5] and any(r[0].startswith(x) for x in ("sv2a ", "base1 ", "m6 ", "neo1 ", "swsh12a ", "ecard1 ", "EN "))]
    W, H = 420, 300
    sheet = Image.new("RGB", (W * 6, H * ((len(pick) + 5) // 6)))
    for i, r in enumerate(pick):
        im = r[5].resize((900, 1238), Image.BICUBIC).crop((40, 560, 40 + W, 560 + H))
        sheet.paste(im, ((i % 6) * W, (i // 6) * H))
    sheet.save(OUT + "finesse.webp", "WEBP", quality=90)
    print("PLANCHE", [r[0] for r in pick])


if __name__ == "__main__":
    sys.exit(main())
