"""
jp_image.py : produit japonais de Cardmarket d'une carte d'après son visuel japonais (2027-01-01, porteur : « Pikachu forêt en
japonais n'a pas de prix, corrige-moi toutes les cartes qui n'ont pas de prix »).

web/data/img-ja.json (tools/visuels/lang_match.mjs) donne pour 17 629 cartes le visuel japonais du même dessin : extension
japonaise et numéro (« mc-764 » = Start Deck 100, n° 764). Il reste à trouver le produit Cardmarket de ce numéro :
  1. extension Cardmarket : EXP (promos et decks, relevé à la main), sinon celle où se retrouvent le plus de nos cartes ;
  2. candidats : même « idMetacard » que la carte occidentale, sinon même nom anglais ;
  3. numéro imprimé connu (jp-numbers.json) égal à celui du visuel ; sinon rang du produit dans l'extension, recalé sur les
     cartes voisines qui n'ont qu'un candidat. Dans le doute, rien.
"""
import statistics
from collections import Counter, defaultdict

from cmfiles import base_name, fold

EXP = {"swshp": 3214, "mc": 6381, "smp": 3324, "bwp": 4218, "svp": 5212, "dpp": 4322, "pcgp": 4341, "advp": 4350, "lp": 4274,
       "mp": 6230, "sm1p": 3961, "sm4p": 3916, "sm2p": 3946, "cp5": 4069, "cp1": 4124, "cp2": 4114, "cp4": 4074, "sm5p": 3901,
       "pcg10": 4314, "mbg": 6259}
SKIP = {"xyp"}  # promos XY : aucune extension Cardmarket sûre


def match(files, doc, img, nums, jp):
    """img : {carte: « extension-numéro »} ; nums : {produit: « 001/070 »} ; renvoie {carte: (produit, sûr ?)}."""
    F = {k: i for i, k in enumerate(doc["fields"])}
    cards = {c[0]: c for c in doc["cards"]}
    meta = defaultdict(set)
    for p in files.prod.values():
        if p.get("idMetacard"):
            meta[p["idMetacard"]].add(p["idExpansion"])
    votes, items = defaultdict(Counter), defaultdict(list)
    for cid, v in img.items():
        sid, _, n = v.rpartition("-")
        if cid not in cards or not n.isdigit() or sid in SKIP:
            continue
        c = cards[cid]
        m = (files.prod.get(c[F["cmid"]]) or {}).get("idMetacard")
        items[sid].append((cid, int(n), m, fold(c[F["en"]] or c[F["name"]])))
        for e in meta.get(m, ()) if m else ():
            if e in jp:
                votes[sid][e] += 1
    out = {}
    for sid, rows in items.items():
        exp = EXP.get(sid)
        if not exp:
            top = votes[sid].most_common(1)
            exp = top[0][0] if top and top[0][1] >= 0.5 * len(rows) else None
        prods = files.by_exp.get(exp) or []
        if not prods:
            continue
        rank = {p["idProduct"]: i for i, p in enumerate(prods, 1)}
        by_meta, by_name = defaultdict(list), defaultdict(list)
        for p in prods:
            by_meta[p.get("idMetacard")].append(p["idProduct"])
            by_name[base_name(p["name"])].append(p["idProduct"])
        cand = {cid: by_meta[m] if m and m in by_meta else by_name.get(name, []) for cid, _, m, name in rows}
        known = lambda p: int(nums[p].split("/")[0]) if p in nums and nums[p].split("/")[0].isdigit() else None
        anchors = [(n, rank[cand[cid][0]] - n) for cid, n, _, _ in rows if len(cand[cid]) == 1]
        for cid, n, m, _ in rows:
            ids = cand[cid]
            exact = [p for p in ids if known(p) == n]
            if len(exact) == 1:
                out[cid] = (exact[0], True)
                continue
            ids = [p for p in ids if known(p) is None]  # un produit d'un autre numéro n'est pas le bon
            if not ids or not anchors:
                continue
            near = sorted(anchors, key=lambda a: abs(a[0] - n))[:7]
            off = statistics.median(a[1] for a in near)
            tight = sum(abs(a[1] - off) <= 1 for a in near) / len(near)
            gap = sorted((abs(rank[p] - n - off), p) for p in ids)
            alone = len(ids) == 1 and len(cand[cid]) == 1 and (gap[0][0] <= 12 or (m and m in by_meta))
            if alone or (tight >= 0.6 and gap[0][0] <= 2 and (len(gap) == 1 or gap[1][0] > gap[0][0])):
                out[cid] = (gap[0][1], False)
    return out


def merge(pairs, seen, value, west):
    """Rapprochement par les attaques (pairs) et par le visuel (seen). Désaccord : numéro imprimé exact d'abord ; prix proches (2 fois au
    plus) : produit gardé ; sinon le prix le plus proche de celui de la carte occidentale."""
    out = dict(pairs)
    far = lambda v, w: max(v, w) / max(min(v, w), 0.01)
    for cid, (pid, sure) in seen.items():
        old = out.get(cid)
        if old == pid or not value(pid):
            continue
        if old is None or not value(old):
            out[cid] = pid
            continue
        a, b, w = value(old), value(pid), west.get(cid) or 0
        if sure or (far(a, b) > 2 and w and far(b, w) < far(a, w)):
            out[cid] = pid
    return out
