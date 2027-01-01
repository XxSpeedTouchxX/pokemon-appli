"""Tampon « Édition 1 » de chaque carte, dans chaque langue (2027-01-01, porteur : « cocher, décocher le tampon sur chaque
carte, selon chaque langue, et qu'il apparaisse directement sur le visuel »).

Un visuel a le tampon, ou ne l'a pas, selon le tirage que la source a scanné. Ce script regarde chaque visuel affiché par
l'app et note : le tampon y est-il, et où. S'il y est, le coin de carte sans tampon est reconstitué (texture voisine) et rangé
dans une planche par extension ; l'app le pose par-dessus quand « Édition 1 » est décoché. S'il n'y est pas, l'app pose le tampon.

  français et anglais : Set de Base, Jungle, Fossile, Team Rocket, Gym (anglais seulement), Neo 1 à 4 ;
  japonais : d'e-Card à XY (petit « 1 » en bas à gauche) ; les séries d'avant n'ont pas eu d'Édition 1 au Japon.

Usage (GitHub Actions, « Tampon Édition 1 ») : python3 tools/visuels/ed1_scan.py --lang fr|en|ja --out dossier [--sets neo1,base1] [--sample 8]
Écrit <lang>.json ({id: [tampon 0/1, x, y, case]}) , <lang>-<extension>.webp et des planches de contrôle sheet-*.jpg.
"""
import argparse
import hashlib
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from restore import CDN, H, ROOT, W, bgr, get  # noqa: E402

WOTC = ["base1", "base2", "base3", "base5", "gym1", "gym2", "neo1", "neo2", "neo3", "neo4"]
CELL = (64, 48)          # case d'une planche (points, pour une carte de 600 × 825)
T = cv2.imread(str(Path(__file__).with_name("ed1-tampon.png")), cv2.IMREAD_GRAYSCALE)


def jobs(lang):
    d = json.loads((ROOT / "web/data/cards.json").read_text("utf-8")); F = {f: i for i, f in enumerate(d["fields"])}
    e = json.loads((ROOT / "web/data/img-en.json").read_text("utf-8")); j = json.loads((ROOT / "web/data/img-ja.json").read_text("utf-8"))["p"]
    fx = json.loads((ROOT / "web/data/img-fix.json").read_text("utf-8")); lc = json.loads((ROOT / "web/data/img-local.json").read_text("utf-8"))["p"]
    no, alt, rs, out = set(e.get("no", [])), e.get("alt", {}), set(fx.get("r", [])), []
    for r in d["cards"]:
        cid, sid, p = r[F["id"]], r[F["set"]], str(r[F["img"]])
        if lang == "ja":
            s = sid.rstrip("0123456789.")
            if cid in j and s in ("ecard", "ex", "dp", "pl", "hgss", "col", "bw", "xy", "dv", "g", "dc") and j[cid].split("-")[0].rstrip("0123456789abcdefghijklmnopqrstuvwxyz") == "":
                a, b = j[cid].rsplit("-", 1)
                if a.startswith(("ecard", "adv", "pcg", "dp", "pt", "l", "bw", "xy", "cp")) and not a.endswith("p"):
                    out.append((cid, sid, f"https://images.scrydex.com/pokemon/{a}_ja-{b}/large"))
        elif sid in WOTC:
            k = p.replace("/", "_") + ".webp"
            if lang == "fr" and p.startswith("fr/"):
                out.append((cid, sid, str(ROOT / "web/img/fix" / k) if p in rs or (p in fx["p"] and p not in lc) else str(ROOT / "web/img/local" / k) if p in lc else CDN + p + "/high.png"))
            if lang == "en":
                q = alt.get(cid) or (p if p.startswith("en/") else "" if cid in no or not p.startswith("fr/") else "en/" + p[3:])
                if q.startswith("en/"):
                    out.append((cid, sid, CDN + q + "/high.png"))
    return out


def find(img, lang):
    """(score, x, y, échelle) du tampon ; x, y : coin haut gauche du gabarit (points, carte de 600 × 825)."""
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    best = (-1, 0, 0, 1)
    x1, y0, y1 = (110, 380, 815) if lang != "ja" else (90, 690, 815)
    zone = g[y0:y1, 0:x1]
    for k in ((.86, .93, 1, 1.07) if lang != "ja" else (.34, .4, .46, .52)):
        t = 255 - cv2.resize(T, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        m = cv2.matchTemplate(zone, t, cv2.TM_CCOEFF_NORMED)
        _, v, _, (x, y) = cv2.minMaxLoc(m)
        if v > best[0]:
            best = (float(v), x, y + y0, k)
    return best


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--lang", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--sets", default=""); ap.add_argument("--sample", type=int, default=0)
    a = ap.parse_args(); out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    L = [j for j in jobs(a.lang) if not a.sets or j[1] in a.sets.split(",")]
    if a.sample:
        by = {}
        for j in sorted(L, key=lambda j: hashlib.sha1(j[0].encode()).hexdigest()):
            by.setdefault(j[1], []).append(j)
        L = [j for v in by.values() for j in v[:a.sample]]

    def one(j):
        im = cv2.imread(j[2], cv2.IMREAD_UNCHANGED) if j[2].startswith("/") else get(j[2])
        return j, None if im is None else bgr(im)
    crops = []
    with ThreadPoolExecutor(8) as ex:
        for (cid, sid, u), im in ex.map(one, L):
            if im is None:
                print("ABSENT", cid, u); continue
            v, x, y, k = find(im, a.lang)
            print(f"S:{cid} {v:.2f} {x} {y} {k}")
            c = im[max(0, y - 30):y + 60, 0:130] if a.lang != "ja" else im[735:825, 0:130]
            c = cv2.resize(c, (260, 180)); cv2.putText(c, f"{cid} {v:.2f}", (4, 14), 0, .45, (0, 0, 255), 1, cv2.LINE_AA); crops.append(c)
    for i in range(0, len(crops), 80):
        g = crops[i:i + 80]; g += [np.zeros_like(crops[0])] * (-len(g) % 10)
        cv2.imwrite(str(out / f"sheet-{a.lang}-{i // 80}.jpg"), np.vstack([np.hstack(g[z:z + 10]) for z in range(0, len(g), 10)]), [cv2.IMWRITE_JPEG_QUALITY, 72])


if __name__ == "__main__":
    main()
