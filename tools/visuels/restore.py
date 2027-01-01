"""Vieux visuels français remis en beauté (2027-01-01, porteur : « le Lugia de Neo Genesis : la carte anglaise et la
japonaise sont très belles, la française est coupée et a des couleurs très fades »).

Sur les séries d'avant Noir & Blanc, TCGdex a pour le français des photos de cartes, recadrées trop serré et ternes, et
pour l'anglais de vrais scans. Le dessin, le cadre et les couleurs d'une carte sont les mêmes dans les deux langues, seul le
texte change. Ce module :

1. pose la carte française exactement sur le scan anglais (points communs du dessin, deux passes) ;
2. rend au français les couleurs du scan (fond de chaque zone ramené à celui du scan, contraste du texte rétabli) ;
3. complète le bord coupé avec celui du scan, et reprend le dessin du scan (holo net, sans reflet de lampe) ;
4. garde tout le texte français, le numéro et le tampon « Édition 1 » de la carte française.

Un visuel déjà bon (bord entier, couleurs proches du scan) n'est pas touché ; une carte mal alignée est laissée telle quelle.

Usage (GitHub Actions, workflow « Vieux visuels français ») :
    python3 tools/visuels/restore.py --part 0/8 --out dossier [--sample 12] [--only neo1-9,base1-4]
Écrit <clé>.webp (600 px), <clé>-low.webp (245 px), part-0.json (liste et mesures) et sheet-0-*.jpg (avant, après, scan).
"""
import argparse
import hashlib
import json
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
W, H, LOW = 600, 825, 245
SERIES = {"base", "gym", "neo", "lc", "ecard", "ex", "pop", "dp", "pl", "hgss", "col"}
CDN = "https://assets.tcgdex.net/"
UA = {"User-Agent": "Dropicards/1.0 (+https://dropicards.fr)"}
# Fenêtre du dessin (parts de la carte), sans aucun texte : (Pokémon, Dresseur). Énergie : couleurs et bord seulement.
_B, _X, _D = (.105, .125, .895, .512), (.075, .125, .925, .475), (.075, .135, .925, .46)
_E = (.12, .155, .93, .475)
ART = {"base": (_B, (.115, .245, .885, .53)), "neo": (_B, (.115, .245, .885, .53)), "gym": (_B, (.115, .245, .885, .53)),
       "ex": (_X, (.09, .18, .91, .47)), "ecard": (_E, _E), "dp": (_D, None), "pl": (_D, None), "pop": (_D, (.09, .18, .91, .46))}


def get(url):
    for k in range(4):
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read()
            return cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_UNCHANGED)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
        except Exception:  # réseau : nouvel essai
            pass
        time.sleep(1.5 * (k + 1))
    return None


def bgr(img):
    if img.ndim == 2:
        img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
    return cv2.resize(img[..., :3], (W, H), interpolation=cv2.INTER_AREA) if img.shape[:2] != (H, W) else img[..., :3].copy()


def _points(m):
    g = cv2.createCLAHE(3, (8, 8)).apply(cv2.cvtColor(m, cv2.COLOR_BGR2GRAY))
    return cv2.SIFT_create(6000, contrastThreshold=.02).detectAndCompute(g, None)


def _fit(P, Q, tol):
    M, i = cv2.findHomography(np.float32(P), np.float32(Q), cv2.USAC_MAGSAC, tol, maxIters=20000, confidence=.9999)
    return M, (i.ravel() > 0 if i is not None else np.zeros(len(P), bool))


def align(fr, en):
    """Homographie français → anglais et nombre de points d'accord (2ᵉ passe : seulement des points déjà proches)."""
    b, db = _points(en)
    M, n = np.eye(3), 0
    for step in range(3):
        src = fr if step == 0 else cv2.warpPerspective(fr, M, (W, H), borderMode=cv2.BORDER_REPLICATE)
        a, da = _points(src)
        if da is None or db is None:
            return None, 0
        P, Q = [], []
        if step == 0:
            for pair in cv2.BFMatcher().knnMatch(da, db, k=2):
                if len(pair) == 2 and pair[0].distance < .78 * pair[1].distance:
                    P.append(a[pair[0].queryIdx].pt); Q.append(b[pair[0].trainIdx].pt)
        else:
            pa, pb = np.float32([k.pt for k in a]), np.float32([k.pt for k in b])
            near = np.linalg.norm(pa[:, None] - pb[None], axis=2) < (14 if step == 1 else 6)
            dist = np.sqrt(np.maximum(0, (da ** 2).sum(1)[:, None] + (db ** 2).sum(1)[None] - 2 * da @ db.T))
            dist[~near] = 1e9
            j = dist.argmin(1); ok = dist[np.arange(len(a)), j] < 260
            P, Q = pa[ok], pb[j[ok]]
        if len(P) < 20:
            return None, 0
        N, keep = _fit(P, Q, 4 if step == 0 else 2)
        if N is None or keep.sum() < 20:
            return None, 0
        M, n = (N if step == 0 else N @ M), int(keep.sum())
    return M / M[2, 2], n


def _edges(m, k):
    g = cv2.GaussianBlur(cv2.cvtColor(m, cv2.COLOR_BGR2GRAY), (0, 0), 1.2).astype(np.float32)
    e = np.sqrt(np.hypot(cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)))
    return cv2.GaussianBlur(e, (0, 0), k)


def refine(fr, en, M):
    """Recalage fin sur les contours de toute la carte (cadre, filets, symboles), pas seulement sur le dessin.
    Renvoie (M, accord du bas de la carte), l'accord servant à écarter une carte mal posée."""
    def score(T):
        w = cv2.warpPerspective(fr, T, (W, H), borderMode=cv2.BORDER_REPLICATE)
        return min(same(w, en, 25, 440, W - 25, 560), same(w, en, 25, 560, W - 25, 690), same(w, en, 25, 690, W - 25, H - 12)), w
    best, _ = score(M)
    for k in (5, 2.5):
        try:
            _, T = cv2.findTransformECC(_edges(en, k), _edges(fr, k), np.linalg.inv(M).astype(np.float32), cv2.MOTION_HOMOGRAPHY,
                                        (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 60, 1e-5), None, 1)
        except cv2.error:
            break
        N = np.linalg.inv(T.astype(np.float64)); N /= N[2, 2]; v, _ = score(N)
        if v > best:
            M, best = N, v
    return M, best


def lab(m):
    return cv2.cvtColor(m.astype(np.float32) / 255, cv2.COLOR_BGR2Lab)


def ground(m):
    """Couleur de fond de chaque zone, sans le texte (médiane large)."""
    s = cv2.resize(m, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    s = cv2.GaussianBlur(cv2.medianBlur(s, 11), (0, 0), 3)
    return lab(cv2.resize(s, (W, H), interpolation=cv2.INTER_CUBIC))


def same(f, e, x0, y0, x1, y1):
    """Ressemblance des contours (-1 à 1) d'une bande : haute pour un même dessin, basse pour deux textes."""
    def g(m):
        c = cv2.cvtColor(m, cv2.COLOR_BGR2GRAY)[y0:y1, x0:x1].astype(np.float32)
        gx, gy = cv2.Sobel(c, cv2.CV_32F, 1, 0), cv2.Sobel(c, cv2.CV_32F, 0, 1)
        k = cv2.GaussianBlur(np.hypot(gx, gy), (0, 0), 1.5); k = np.sqrt(k); return k - k.mean()
    a, b = g(f), g(e)
    return float((a * b).sum() / max(1e-6, np.sqrt((a * a).sum() * (b * b).sum())))


def restore(fr, en, serie, kind="Pokemon"):
    """(image, mesures) ; image None si la carte est laissée telle quelle (mesures['why'])."""
    M, n = align(fr, en)
    q = {"n": n}
    if n < 60:
        return None, dict(q, why="alignement")
    M, q["low"] = refine(fr, en, M); q["low"] = round(q["low"], 2)
    c = cv2.perspectiveTransform(np.float32([[[0, 0], [W, 0], [W, H], [0, H]]]), M)[0]
    d = c - np.float32([[0, 0], [W, 0], [W, H], [0, H]])
    q["move"] = round(float(np.abs(d).max()), 1)
    if q["move"] > 90:
        return None, dict(q, why="alignement douteux")
    f = cv2.warpPerspective(fr, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
    r, src = int(W * .05), np.zeros((H, W), np.uint8)
    cv2.rectangle(src, (5, r), (W - 6, H - r), 255, -1); cv2.rectangle(src, (r, 5), (W - r, H - 6), 255, -1)
    for x, y in ((r, r), (W - r, r), (r, H - r), (W - r, H - r)):
        cv2.circle(src, (x, y), r - 5, 255, -1)
    cov = cv2.warpPerspective(src, M, (W, H))
    F, mF, mE = lab(f), ground(f), ground(en)
    q["de"] = round(float(np.median(np.linalg.norm(mF - mE, axis=2))), 1)     # écart de couleur avec le scan
    q["cut"] = round(float(max(0, c[0, 1], c[1, 1], H - c[2, 1], H - c[3, 1], c[0, 0], c[3, 0], W - c[1, 0], W - c[2, 0])), 1)
    if q["de"] < 6 and q["cut"] < 7:
        return None, dict(q, why="déjà bon")
    # Photo française déjà plus contrastée et aussi colorée que le scan anglais : elle est gardée (sauf bord coupé).
    G, z = lab(en), cov > 0
    deep = lambda m: float(np.percentile(m[..., 0][z], 97) - np.percentile(m[..., 0][z], 3))
    tint = lambda m: float(np.linalg.norm(m[..., 1:], axis=2)[z].mean())
    q["vif"] = [round(deep(F) / max(1, deep(G)), 2), round(tint(F) / max(1, tint(G)), 2)]
    if q["vif"][0] >= .97 and q["vif"][1] >= .92 and q["cut"] < 7:
        return None, dict(q, why="déjà plus vif")
    out = F - mF
    dark = np.maximum(mF[..., :1] - np.percentile(F[..., 0], 1), 12)          # noir du texte de la photo → noir du scan
    out[..., :1] *= np.clip((mE[..., :1] - 6) / dark, .8, 1.5)
    res = np.clip(cv2.cvtColor((out + mE).astype(np.float32), cv2.COLOR_Lab2BGR), 0, 1) * 255
    a = cv2.GaussianBlur(cv2.erode(cov, np.ones((9, 9))), (0, 0), 3).astype(np.float32)[..., None] / 255
    res = res * a + en * (1 - a)
    res = cv2.fastNlMeansDenoisingColored(res.astype(np.uint8), None, 3, 6, 3, 9).astype(np.float32)   # grain de la photo
    box = {"Pokemon": 0, "Trainer": 1}.get(kind)
    box = ART[serie][box] if box is not None and serie in ART else None
    if box:
        x0, y0, x1, y1 = (int(v) for v in (box[0] * W, box[1] * H, box[2] * W, box[3] * H))
        cuts = np.linspace(y0, y1, 7).astype(int)
        m = float(np.mean([same(f, en, x0, cuts[i], x1, cuts[i + 1]) for i in range(6)]))
        q["same"] = round(m, 2)
        if m >= (.4 if serie == "ecard" else .5):                                                           # sinon holo différent d'une langue à l'autre : celui du français
            mk = np.zeros((H, W), np.float32); mk[y0:y1, x0:x1] = 1
            mk = cv2.GaussianBlur(mk, (0, 0), 1.5)[..., None]
            res = en * mk + res * (1 - mk)
            q["art"] = 1
    return res.astype(np.uint8), q


def kinds():
    """Cartes Dresseur et Énergie (catégorie TCGdex) : leur fenêtre de dessin n'est pas celle d'un Pokémon."""
    out = {}
    for k in ("Trainer", "Energy"):
        req = urllib.request.Request("https://api.tcgdex.net/v2/en/cards?category=eq:" + k, headers=UA)
        for c in json.loads(urllib.request.urlopen(req, timeout=60).read()):
            out[c["id"]] = k
    if len(out) < 1500:
        raise SystemExit(f"Catégories incomplètes : {len(out)} cartes")
    return out


def rounded(m, w):
    h = round(w * H / W)
    m = cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA) if w != W else m
    big = np.zeros((h * 4, w * 4), np.uint8); r = int(w * 4 * .045)
    cv2.rectangle(big, (r, 0), (w * 4 - r, h * 4), 255, -1); cv2.rectangle(big, (0, r), (w * 4, h * 4 - r), 255, -1)
    for x, y in ((r, r), (w * 4 - r - 1, r), (r, h * 4 - r - 1), (w * 4 - r - 1, h * 4 - r - 1)):
        cv2.circle(big, (x, y), r, 255, -1)
    return np.dstack([m, cv2.resize(big, (w, h), interpolation=cv2.INTER_AREA)])


def jobs(only=None):
    d = json.loads((ROOT / "web/data/cards.json").read_text("utf-8")); F = {f: i for i, f in enumerate(d["fields"])}
    e = json.loads((ROOT / "web/data/img-en.json").read_text("utf-8")); no, alt = set(e.get("no", [])), e.get("alt", {})
    out = []
    for r in d["cards"]:
        cid, p = r[F["id"]], str(r[F["img"]])
        if not p.startswith("fr/") or p.split("/")[1] not in SERIES or (only and cid not in only):
            continue
        q = alt.get(cid) or ("" if cid in no else "en/" + p[3:])
        if q.startswith("en/"):
            out.append((cid, p, q))
    return out


# Une part du catalogue : voir le workflow.
def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--part", default="0/1"); ap.add_argument("--out", required=True)
    ap.add_argument("--sample", type=int, default=0); ap.add_argument("--only", default="")
    a = ap.parse_args(); k, n = (int(v) for v in a.part.split("/"))
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    L = jobs(set(a.only.split(",")) if a.only else None)
    L = sorted(L, key=lambda j: hashlib.sha1(j[0].encode()).hexdigest())[k::n]
    L = L[:a.sample] if a.sample else L
    done, rows, kind = {}, [], kinds()

    def one(j):
        cid, p, q = j; key = p.replace("/", "_")
        local = ROOT / "web/img/local" / (key + ".webp")                     # Set de Base : copie avec le tampon « Édition 1 »
        fr = cv2.imread(str(local), cv2.IMREAD_UNCHANGED) if local.exists() else get(CDN + p + "/high.png")
        return j, key, fr, get(CDN + q + "/high.png")
    with ThreadPoolExecutor(6) as ex:
        for i in range(0, len(L), 24):
            for (cid, p, q), key, fr, en in ex.map(one, L[i:i + 24]):
                if fr is None or en is None:
                    done[cid] = {"why": "visuel absent"}; continue
                fr, en = bgr(fr), bgr(en); res, m = restore(fr, en, p.split("/")[1], kind.get(cid, "Pokemon"))
                done[cid] = dict(m, p=p, k=kind.get(cid, "Pokemon")[0])
                if res is not None:
                    f = out / (key + ".webp")
                    cv2.imwrite(str(f), rounded(res, W), [cv2.IMWRITE_WEBP_QUALITY, 62])
                    cv2.imwrite(str(out / (key + "-low.webp")), rounded(res, LOW), [cv2.IMWRITE_WEBP_QUALITY, 62])
                    done[cid]["h"] = hashlib.sha1(f.read_bytes()).hexdigest()[:8]
                    s = np.hstack([fr, res, en]); s = cv2.resize(s, None, fx=.42, fy=.42, interpolation=cv2.INTER_AREA)
                    t = cid + " " + str({x: y for x, y in m.items()})
                    cv2.putText(s, t[:120], (6, 14), 0, .4, (0, 0, 255), 1, cv2.LINE_AA); rows.append(s)
    (out / f"part-{k}.json").write_text(json.dumps(done, ensure_ascii=False))
    for i in range(0, min(len(rows), 60), 12):
        g = rows[i:i + 12]; g += [np.zeros_like(rows[0])] * (-len(g) % 3)
        cv2.imwrite(str(out / f"sheet-{k}-{i // 12}.jpg"), np.vstack([np.hstack(g[z:z + 3]) for z in range(0, len(g), 3)]), [cv2.IMWRITE_JPEG_QUALITY, 66])
    why = {}
    for v in done.values():
        why[v.get("why", "restauré")] = why.get(v.get("why", "restauré"), 0) + 1
    size = sum(f.stat().st_size for f in out.glob("*.webp"))
    print(f"part {k}/{n} : {len(L)} cartes, {why}, {size // 1024} Ko, Dresseur {sum(v.get('k') == 'T' for v in done.values())}")


if __name__ == "__main__":
    main()
