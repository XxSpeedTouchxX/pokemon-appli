#!/usr/bin/env python3
"""
taille_visuels.py (2027-01-01, porteur : « la japonaise est floue ») : taille réelle et finesse des visuels anglais et
japonais selon la source, trois cartes par extension (TCGdex et Scrydex, anglais). Lecture seule.
finesse : part de détail perdue quand l'image est réduite à 245 points de large puis agrandie (0 = image déjà floue).
"""
import io
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen

from PIL import Image, ImageChops, ImageStat

UA = {"User-Agent": "Dropicards/1.0 (+https://dropicards.fr)"}
SDX = "https://images.scrydex.com/pokemon/"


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


# Extensions dont chaque carte a le même nom et le même numéro chez pokemontcg.io / Scrydex (vérifié le 2027-01-01).
SETS = "me06:me6 30th:me55 me05:me5 me04:me4 me03:me3 me02.5:me2pt5 me02:me2 me01:me1 sv10.5w:rsv10pt5 sv10.5b:zsv10pt5 sv10:sv10 sv09:sv9 sv08.5:sv8pt5 sv08:sv8 sv07:sv7 sv06.5:sv6pt5 sv06:sv6 sv05:sv5 sv04.5:sv4pt5 sv04:sv4 sv03.5:sv3pt5 sv03:sv3 sv02:sv2 sv01:sv1 swsh12.5gg:swsh12pt5gg swsh12.5:swsh12pt5 swsh12tg:swsh12tg swsh12:swsh12 swsh11tg:swsh11tg swsh11:swsh11 2022swsh:mcd22 swsh10tg:swsh10tg swsh10:swsh10 swsh9tg:swsh9tg swsh9:swsh9 swsh8:swsh8 cel25:cel25 swsh7:swsh7 swsh6:swsh6 swsh5:swsh5 swsh4.5sv:swsh45sv swsh4.5:swsh45 2021swsh:mcd21 swsh4:swsh4 swsh3.5:swsh35 fut2020:fut20 swsh3:swsh3 swsh2:swsh2 swsh1:swsh1 swshp:swshp sm12:sm12 2019sm:mcd19 sma:sma sm115:sm115 sm11:sm11 sm10:sm10 det1:det1 sm9:sm9 sm8:sm8 2018sm:mcd18 sm7.5:sm75 sm7:sm7 sm6:sm6 sm5:sm5 sm4:sm4 sm3.5:sm35 sm3:sm3 2017sm:mcd17 sm2:sm2 smp:smp sm1:sm1 xy12:xy12 2016xy:mcd16 xy11:xy11 xy10:xy10 g1:g1 xy9:xy9 2015xy:mcd15 xy8:xy8 xy7:xy7 xy6:xy6 dc1:dc1 xy5:xy5 xy4:xy4 xy3:xy3 2014xy:mcd14 xy2:xy2 xy1:xy1 xy0:xy0 bw11:bw11 xyp:xyp bw10:bw10 bw9:bw9 bw8:bw8 bw7:bw7 dv1:dv1 bw6:bw6 2012bw:mcd12 bw5:bw5 bw4:bw4 bw3:bw3 bw2:bw2 2011bw:mcd11 bwp:bwp bw1:bw1 col1:col1 hgss4:hgss4 hgss3:hgss3 hgss2:hgss2 hgssp:hsp hgss1:hgss1 ru1:ru1 pl4:pl4 pl3:pl3 pl2:pl2 pop9:pop9 pl1:pl1 dp7:dp7 pop8:pop8 dp6:dp6 dp5:dp5 pop7:pop7 dp4:dp4 dp3:dp3 pop6:pop6 dp2:dp2 dpp:dpp dp1:dp1 pop5:pop5 ex16:ex16 ex15:ex15 ex14:ex14 pop4:pop4 ex13:ex13 pop3:pop3 tk-ex-p:tk2a tk-ex-m:tk2b ex12:ex12 ex11:ex11 exu:ex10 ex10:ex10 pop2:pop2 ex9:ex9 ex8:ex8 ex7:ex7 pop1:pop1 ex6:ex6 tk-ex-latio:tk1b tk-ex-latia:tk1a ex5:ex5 ex4:ex4 ex3:ex3 np:np ex2:ex2 ex1:ex1 ecard3:ecard3 ecard2:ecard2 bog:bp ecard1:ecard1 neo4:neo4 neo3:neo3 si1:si1 neo2:neo2 neo1:neo1 gym2:gym2 gym1:gym1 base5:base5 base4:base4 base3:base3 basep:basep base2:base2 base1:base1"


def main():
    d = json.load(open("web/data/cards.json"))
    F = {k: i for i, k in enumerate(d["fields"])}
    by = {}
    for c in d["cards"]:
        if str(c[F["img"]] or "").startswith("fr/"):
            by.setdefault(c[F["set"]], []).append(c)
    jobs = []
    for pair in SETS.split():
        s, x = pair.split(":")
        cs = by.get(s) or []
        for k, c in enumerate(cs[i] for i in sorted({0, len(cs) // 2, len(cs) - 1}) if cs):
            n = re.sub(r"(^|\D)0+(?=\d)", r"\1", str(c[F["num"]])).upper()
            jobs.append((s, x, c[F["id"]], "https://assets.tcgdex.net/en/" + c[F["img"]].split("/", 1)[1] + "/high.png", SDX + x + "-" + n + "/large"))

    def both(j):
        a, b = line(j[2], j[3]), line(j[2], j[4])
        return j[0], j[1], j[2], a[2], a[4], b[2], b[4]
    with ThreadPoolExecutor(16) as pool:
        for r in pool.map(both, jobs):
            print("HD", *r)


if __name__ == "__main__":
    sys.exit(main())
