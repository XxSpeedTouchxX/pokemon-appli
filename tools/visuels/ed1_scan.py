"""Tampon « Édition 1 » de chaque carte, dans chaque langue (2027-01-01, porteur : « cocher, décocher le tampon sur chaque
carte, selon chaque langue, et qu'il apparaisse directement sur le visuel »).

Un visuel a le tampon, ou ne l'a pas, selon le tirage que la source a scanné. Ce script regarde chaque visuel affiché par
l'app et note : le tampon y est-il, et où. S'il y est, le coin de carte sans tampon est reconstitué (texture voisine) et rangé
dans une planche par extension ; l'app le pose par-dessus quand « Édition 1 » est décoché. S'il n'y est pas, l'app pose le tampon.

  français et anglais : Set de Base, Jungle, Fossile, Team Rocket, Gym (anglais seulement), Neo 1 à 4 ;
  japonais : d'e-Card à XY (petit « 1 » en bas à gauche ; e-Card : en bas à droite, juste avant le logo de l'extension) ; les séries d'avant n'ont pas eu d'Édition 1 au Japon.

Usage (GitHub Actions, « Tampon Édition 1 ») : python3 tools/visuels/ed1_scan.py --lang fr|en|ja --out dossier [--sets neo1,base1] [--sample 8]
Écrit <lang>.json ({id: [tampon 0/1, x, y, case]}) , <lang>-<extension>.webp et des planches de contrôle sheet-*.jpg.
"""
import argparse
import hashlib
import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from restore import CDN, H, ROOT, W, bgr, get  # noqa: E402

WOTC = ["base1", "base2", "base3", "base5", "gym1", "gym2", "neo1", "neo2", "neo3", "neo4"]
CELL = (64, 48)          # case d'une planche (points, pour une carte de 600 × 825)
T = cv2.imread(str(Path(__file__).with_name("ed1-tampon.png")), cv2.IMREAD_GRAYSCALE)


NO_ED = {f"ecard1-{n}" for n in range(158, 166)} | {f"ecard2-{n}" for n in range(142, 148)} | {"ecard3-142", "ecard3-143", "ecard3-144"}   # Énergies : jamais d'Édition 1 au Japon


def jobs(lang):
    d = json.loads((ROOT / "web/data/cards.json").read_text("utf-8")); F = {f: i for i, f in enumerate(d["fields"])}
    e = json.loads((ROOT / "web/data/img-en.json").read_text("utf-8")); j = json.loads((ROOT / "web/data/img-ja.json").read_text("utf-8"))["p"]
    fx = json.loads((ROOT / "web/data/img-fix.json").read_text("utf-8")); lc = json.loads((ROOT / "web/data/img-local.json").read_text("utf-8"))["p"]
    no, alt, rs, out = set(e.get("no", [])), e.get("alt", {}), set(fx.get("r", [])), []
    for r in d["cards"]:
        cid, sid, p = r[F["id"]], r[F["set"]], str(r[F["img"]])
        if lang == "ja":
            s = sid.rstrip("0123456789.")
            if cid in j and cid not in NO_ED and s in ("ecard", "ex", "dp", "pl", "hgss", "col", "bw", "xy", "dv", "g", "dc") and j[cid].split("-")[0].rstrip("0123456789abcdefghijklmnopqrstuvwxyz") == "":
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


# Petit « 1 EDITION » japonais : modèle pris sur un scan net (X et Y), fond uni.
JREF, JBOX = ["https://images.scrydex.com/pokemon/xy6_ja-5/large", "https://images.scrydex.com/pokemon/xy5_ja-6/large"], (31, 776, 28, 25)
SEEN, FAINT = .8, .62


def dark(img):
    """Ce qui est plus sombre que le fond juste autour (le tampon est noir, quelle que soit la couleur de la carte)."""
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    return cv2.subtract(cv2.morphologyEx(g, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8)), g)


def jref():
    """Modèle japonais : médiane du petit « 1 » de quelques cartes, recalées sur la première."""
    c = [j for j in jobs("ja") if j[1] in ("xy5", "xy6", "xy9", "bw6", "bw9")][::9][:60]
    with ThreadPoolExecutor(8) as ex:
        L = [dark(bgr(i)) for i in ex.map(lambda j: get(j[2]), c) if i is not None]
    x, y, w, h = JBOX
    base = np.median([d[y - 6:y + h + 6, x - 6:x + w + 6] for d in L], axis=0).astype(np.uint8)
    for _ in range(3):
        t, al = base[6:-6, 6:-6], []
        for d in L:
            m = cv2.matchTemplate(d[y - 12:y + h + 12, x - 12:x + w + 12], t, cv2.TM_CCOEFF_NORMED); _, v, _, (a, b) = cv2.minMaxLoc(m)
            a += x - 12; b += y - 12
            if v > .6 and a >= 6 and b + h + 6 <= H:
                al.append(d[b - 6:b + h + 6, a - 6:a + w + 6])
        base = np.median(al, axis=0).astype(np.uint8)
    t = base[6:-6, 6:-6].astype(np.float32)
    print("modèle japonais :", len(al), "cartes")
    return np.clip((t - 22) * 255 / max(1, np.percentile(t, 98) - 22), 0, 255).astype(np.uint8)


def bright(img):
    """L'inverse : tampon gris sur les cartes Obscurité, presque noires."""
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    return cv2.subtract(g, cv2.morphologyEx(g, cv2.MORPH_OPEN, np.ones((15, 15), np.uint8)))


def eref(t0):
    """Modèle des séries e-Card, plus grand et au mot « EDITION » plus net : médiane de cartes trouvées avec le modèle japonais."""
    c = [j for j in jobs("ja") if j[1].startswith("ecard")][::4]
    with ThreadPoolExecutor(8) as ex:
        L = [dark(bgr(i)) for i in ex.map(lambda j: get(j[2]), c) if i is not None]
    F = [(d, find(d, "jae0", t0)) for d in L]; F = [(d, f) for d, f in F if f[0] > .64]
    cut = lambda d, x, y: d[y - 6:y + 40, x - 8:x + 44]
    base = np.median([cut(d, f[1], f[2]) for d, f in F], axis=0).astype(np.uint8)
    for _ in range(4):
        t, al = base[4:-4, 4:-4], []
        for d, f in F:
            x0, y0 = f[1] - 8 - 5, f[2] - 6 - 5; z = d[y0:y0 + 56, x0:x0 + 62]
            _, v, _, (a, b) = cv2.minMaxLoc(cv2.matchTemplate(z, t, cv2.TM_CCOEFF_NORMED)); q = d[y0 + b - 4:y0 + b + 42, x0 + a - 4:x0 + a + 48]
            if v > .6 and q.shape == base.shape:
                al.append(q)
        base = np.median(al, axis=0).astype(np.uint8)
    t = base.astype(np.float32); t = np.clip((t - 16) * 255 / max(1, np.percentile(t, 97) - 16), 0, 255).astype(np.uint8)
    _, lb, st, _ = cv2.connectedComponentsWithStats((t > 70).astype(np.uint8)); mid = {int(v) for v in np.unique(lb[8:38, 12:36])} - {0}   # sans le logo voisin ni le numéro
    m = np.isin(lb, [v for v in mid if st[v][4] >= 3]); ys, xs = np.where(m); t = t[ys.min() - 1:ys.max() + 2, xs.min() - 1:xs.max() + 2]
    print("modèle e-Card :", len(al), "cartes", t.shape)
    return t


def find(d, lang, t0, at=None, r=10):
    """(score, x, y, échelle) du tampon ; x, y : coin haut gauche du modèle (points, carte de 600 × 825). at : près d'un point."""
    best = (-1, 0, 0, 1)
    zones = [(22, 744, 92, H)] if lang == "ja" else [(455, 680, 548, 765)] if lang[:3] == "jae" else [(0, 380, 190, 800), (440, 0, W, 90)]
    if at:
        zones = [(max(0, at[0] - r), max(0, at[1] - r), at[0] + 60 + r, min(H, at[1] + 48 + r))]
    for x0, y0, x1, y1 in zones:
        for k in ((.76, .88, 1, 1.13, 1.27, 1.42) if lang == "ja" else (1, 1.07, 1.14, 1.21, 1.28, 1.36) if lang == "jae0" else (.92, .96, 1, 1.04, 1.08) if lang == "jae" else (.8, .86, .93, 1, 1.07)):
            t = cv2.resize(t0, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
            z = d[y0:y1, x0:x1]
            if z.shape[0] < t.shape[0] or z.shape[1] < t.shape[1]:
                continue
            _, v, _, (x, y) = cv2.minMaxLoc(cv2.matchTemplate(z, t, cv2.TM_CCOEFF_NORMED))
            if v > best[0]:
                best = (float(v), x + x0, y + y0, k)
    return best


def patch(img, x, y, k, t0, ja=False, ec=False):
    """Case de 64 × 48 points sans le tampon : texture voisine, avec le grain du papier."""
    px, py = int(np.clip(x - 6, 0, W - CELL[0])), int(np.clip(y - 3, 0, H - CELL[1]))
    t = cv2.resize(t0, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    m = np.zeros((H, W), np.uint8); hh, ww = min(t.shape[0], H - y), min(t.shape[1], W - x); m[y:y + hh, x:x + ww] = t[:hh, :ww]
    mask = cv2.dilate((m > 40).astype(np.uint8), np.ones((5, 5), np.uint8))
    if ja:   # petit tampon pâle et lettres fines : toute sa zone est refaite
        if ec:
            mask = cv2.dilate((m > 40).astype(np.uint8), np.ones((3, 3), np.uint8))
        b = m * 0; b[y:y + hh, x:x + ww] = (cv2.dilate((t[:hh, :ww] > 60).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0); ys, xs = np.where(b > 0); b[ys.min():ys.max() + 1, xs.min():xs.max() + 1] = 1; mask = b
    X0, Y0, X1, Y1 = max(0, px - 24), max(0, py - 24), min(W, px + CELL[0] + 24), min(H, py + CELL[1] + 24)
    a, mk = img[Y0:Y1, X0:X1].copy(), mask[Y0:Y1, X0:X1]
    f = cv2.inpaint(cv2.GaussianBlur(a, (0, 0), 1.2), mk, 5, cv2.INPAINT_TELEA).astype(np.float32)
    if ja:   # ligne par ligne, de la couleur de gauche à celle de droite : le bord de la carte reste droit
        ys, xs = np.where(mk > 0); l, q = xs.min(), xs.max() + 1; b = cv2.GaussianBlur(a, (0, 0), .9).astype(np.float32)
        A, B = np.median(b[:, max(0, l - 5):l], axis=1), np.median(b[:, q:q + 5], axis=1); u = np.linspace(0, 1, q - l)[None, :, None]
        if ec:   # e-Card : le logo de l'extension touche presque le tampon, seule la gauche est du fond
            B = A
        f = b; f[ys.min():ys.max() + 1, l:q] = (A[:, None] * (1 - u) + B[:, None] * u)[ys.min():ys.max() + 1]
    f = np.where(mk[..., None] > 0, cv2.GaussianBlur(f, (0, 0), .8 if ja else 1.6), f)
    ring = (cv2.dilate(mk, np.ones((11, 11), np.uint8)) > 0) & (mk == 0)
    hi = a.astype(np.float32) - cv2.GaussianBlur(a.astype(np.float32), (0, 0), 1.2)
    sd = min(7., float(hi[ring].std())) if ring.any() else 2.
    rng = np.random.default_rng(x * 1000 + y); n = cv2.GaussianBlur(rng.normal(0, 1, a.shape[:2]).astype(np.float32), (0, 0), .7); n *= (.55 if ja else 1) * sd / max(1e-3, n.std())
    w = cv2.GaussianBlur(mk.astype(np.float32), (0, 0), .8)[..., None]
    o = np.clip(a * (1 - w) + (f + n[..., None]) * w, 0, 255).astype(np.uint8)
    return o[py - Y0:py - Y0 + CELL[1], px - X0:px - X0 + CELL[0]], px, py


def prices(ids):
    """Prix TCGplayer avec et sans tampon (fiches anglaises de TCGdex), en dollars : seul leur rapport sert."""
    def one(i):
        for _ in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request("https://api.tcgdex.net/v2/en/cards/" + i, headers={"User-Agent": "catalogue"}), timeout=20) as r:
                    t = ((json.load(r).get("pricing") or {}).get("tcgplayer")) or {}
                g = lambda ks: next((t[k]["marketPrice"] for k in ks if isinstance(t.get(k), dict) and t[k].get("marketPrice")), 0)
                return i, g(("1st-edition-holofoil", "1st-edition")), g(("unlimited-holofoil", "unlimited", "holofoil", "normal"))
            except Exception:
                pass
        return i, 0, 0
    with ThreadPoolExecutor(8) as ex:
        return {i: [round(a, 2), round(b, 2)] for i, a, b in ex.map(one, ids) if a or b}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--lang", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--sets", default=""); ap.add_argument("--sample", type=int, default=0)
    ap.add_argument("--voir", action="store_true")   # planches de cartes entières, pour repérer un tampon à l'œil
    a = ap.parse_args(); out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    L = [j for j in jobs(a.lang) if not a.sets or j[1] in a.sets.split(",")]
    en = dict((j[0], j[2]) for j in jobs("en")) if a.lang == "fr" else {}
    if a.sample:
        by = {}
        for j in sorted(L, key=lambda j: hashlib.sha1(j[0].encode()).hexdigest()):
            by.setdefault(j[1], []).append(j)
        L = [j for v in by.values() for j in v[:a.sample]]
    if a.voir:
        L = L[::max(1, len(L) // 18)][:18]; ims = [(j, get(j[2])) for j in L]; ims = [(j, cv2.resize(bgr(i), (W, H))) for j, i in ims if i is not None]
        for z in range(0, len(ims), 6):
            g = [cv2.putText(i.copy(), j[0], (200, 40), 0, 1, (0, 0, 255), 2) for j, i in ims[z:z + 6]]; g += [np.zeros_like(g[0])] * (6 - len(g))
            cv2.imwrite(str(out / f"sheet-voir-{z // 6}.jpg"), np.vstack([np.hstack(g[:3]), np.hstack(g[3:])]), [cv2.IMWRITE_JPEG_QUALITY, 78])
        return
    t0 = T
    if a.lang == "ja":
        t0 = jref(); cv2.imwrite(str(out / "ed1-tampon-ja.png"), t0); te = eref(t0); cv2.imwrite(str(out / "ed1-tampon-jae.png"), te)

    def load(u):
        im = cv2.imread(u, cv2.IMREAD_UNCHANGED) if u.startswith("/") else get(u)
        return None if im is None else bgr(im)

    def one(j):
        im = load(j[2])
        if im is None:
            return j, None, (0, 0, 0, 1), None
        d = dark(im); e = None
        if j[1].startswith("ecard"):
            return j, im, max(find(d, "jae", te), find(bright(im), "jae", te)), e
        f = find(d, a.lang, t0)
        # Français sans tampon : même place que sur la carte anglaise (les visuels restaurés sont calés dessus).
        if a.lang == "fr" and f[0] < SEEN and j[0] in en:
            ei = load(en[j[0]])
            e = find(dark(ei), "en", t0) if ei is not None else None
            if e and e[0] >= SEEN:
                g = find(d, "fr", t0, (e[1], e[2]), 14)
                f = g if g[0] >= FAINT else (0, e[1], e[2], e[3])
        return j, im, f, e
    got = []
    with ThreadPoolExecutor(6) as ex:
        for j, im, f, e in ex.map(one, L):
            print("ABSENT " + j[0] if im is None else f"S:{j[0]} {f[0]:.2f} {f[1]} {f[2]} {f[3]}")
            if im is not None:
                got.append((j, im, f, e))
    # Place habituelle par extension, pour les cartes dont le tampon n'est ni vu ni donné par la carte anglaise (japonais).
    lim = .6 if a.lang == "ja" else SEEN
    use = {}
    for j, im, f, e in got:
        if f[0] >= (.75 if j[1].startswith("ecard") else lim):
            use.setdefault(j[1], []).append(f[1:])
    # e-Card sans tampon : sa place se lit sur le logo de l'extension (les cartes Dresseur l'ont plus haut et plus à gauche).
    logo, LX = {}, te.shape[1] + 2 if a.lang == "ja" else 0
    for s in use:
        if s.startswith("ecard"):
            c = [dark(im)[f[2] + 2:f[2] + 32, f[1] + LX:f[1] + LX + 30] for j, im, f, e in got if j[1] == s and f[0] >= .75]
            logo[s] = np.median([x for x in c if x.shape == (30, 30)], axis=0).astype(np.uint8)
    rows, cells, crops, n = {}, {}, [], dict(avec=0, sans=0, inconnu=0)
    for j, im, f, e in got:
        cid, sid = j[0], j[1]; on = f[0] >= (FAINT if e and e[0] >= SEEN else .75 if sid.startswith("ecard") else lim); v, x, y, k = f
        if not on and not (e and e[0] >= SEEN):
            u = use.get(sid, [])
            if a.lang == "ja" and len(u) >= 3:
                mx, my = (int(np.median([q[i] for q in u])) for i in (0, 1)); g = find(dark(im), "ja", t0, (mx, my), 5)
                if sid in logo:
                    _, q, _, (lx, ly) = cv2.minMaxLoc(cv2.matchTemplate(dark(im)[680:770, 490:580], logo[sid], cv2.TM_CCOEFF_NORMED))
                    if q < .5:
                        n["inconnu"] += 1; print("LOGO " + cid, round(q, 2)); continue
                    mx, my = lx + 490 - LX, ly + 680 - 2; g = max(find(dark(im), "jae", te, (mx, my), 5), find(bright(im), "jae", te, (mx, my), 5))
                    if g[0] < .42 and im[my:my + 30, mx - 30:mx].mean() < 75:   # carte noire illisible : pas de case
                        n["inconnu"] += 1; print("NOIR " + cid, round(g[0], 2)); continue
                if g[0] >= (.42 if sid in logo else .5):
                    on, (v, x, y, k) = True, g   # tampon pâle sur fond sombre
                else:
                    v, x, y, k = 0, mx, my, round(float(np.median([q[2] for q in u])), 2)
            else:
                n["inconnu"] += 1; continue
        n["avec" if on else "sans"] += 1; tt = te if sid.startswith("ecard") else t0
        if on:
            p, px, py = patch(im, x, y, k, tt, a.lang == "ja", sid.startswith("ecard")); c = cells.setdefault(sid, []); rows[cid] = [1, x, y, k, len(c), px, py]; c.append(p)
            show = im.copy(); show[py:py + CELL[1], px:px + CELL[0]] = p
        else:
            rows[cid] = [0, x, y, k]; show = im.copy()
            t = cv2.resize(tt, None, fx=k, fy=k, interpolation=cv2.INTER_AREA).astype(np.float32)[..., None] / 255
            hh, ww = min(t.shape[0], H - y), min(t.shape[1], W - x); t = t[:hh, :ww]
            show[y:y + hh, x:x + ww] = (show[y:y + hh, x:x + ww] * (1 - t) + np.array([26, 26, 28]) * t).astype(np.uint8)
        X, Y = int(np.clip(x - 30, 0, W - 120)), int(np.clip(y - 20, 0, H - 84))
        c = np.hstack([im[Y:Y + 84, X:X + 120], show[Y:Y + 84, X:X + 120]]); c = cv2.resize(c, None, fx=1.3, fy=1.3)
        cv2.putText(c, f"{cid} {v:.2f} {'-' if on else '+'}", (3, 11), 0, .38, (0, 0, 255), 1, cv2.LINE_AA); crops.append(c)
    R = {}
    for sid, c in cells.items():
        r = (len(c) + 9) // 10; g = np.zeros((r * CELL[1], 10 * CELL[0], 3), np.uint8)
        for i, p in enumerate(c):
            g[i // 10 * CELL[1]:(i // 10 + 1) * CELL[1], i % 10 * CELL[0]:(i % 10 + 1) * CELL[0]] = p
        cv2.imwrite(str(out / f"{a.lang}-{sid}.webp"), g, [cv2.IMWRITE_WEBP_QUALITY, 86]); R[f"{a.lang}-{sid}"] = r
    doc = {a.lang: rows, "rows": R}
    if a.lang == "en":
        doc["price"] = prices([j[0] for j, *_ in got])
    (out / f"{a.lang}.json").write_text(json.dumps(doc, separators=(",", ":")), "utf-8")
    print("bilan", a.lang, n)
    k = max(1, len(crops) // 400)
    crops = crops[::k] if a.sample == 0 else crops
    for i in range(0, len(crops), 80):
        g = crops[i:i + 80]; g += [np.zeros_like(crops[0])] * (-len(g) % 8)
        cv2.imwrite(str(out / f"sheet-{a.lang}-{i // 80}.jpg"), np.vstack([np.hstack(g[z:z + 8]) for z in range(0, len(g), 8)]), [cv2.IMWRITE_JPEG_QUALITY, 74])


if __name__ == "__main__":
    main()
