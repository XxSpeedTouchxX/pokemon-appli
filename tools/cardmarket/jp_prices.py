#!/usr/bin/env python3
"""
jp_prices.py : prix des versions japonaises (2026-12-29, porteur : « un menu déroulant avec les 3 drapeaux, et en fonction de
ce que l'utilisateur choisit le prix de la carte change »).

Source : fichiers publics Cardmarket (liste des cartes et guide des prix, publiés chaque jour), déjà utilisés pour la cote.
Cardmarket range les cartes japonaises dans des extensions à part et donne à toutes les éditions d'une même carte (mêmes
attaques) le même numéro « idMetacard ».

Rapprochement (dans le doute, aucun prix) :
  1. extensions japonaises : liste JP ci-dessous, relevée et vérifiée à la main (ni chinoises, ni thaïes, ni coréennes) ;
  2. extension(s) japonaise(s) d'une extension du catalogue : celles dont au moins PARTNER des cartes s'y retrouvent ;
  3. même idMetacard : autant de versions des deux côtés → appariées dans l'ordre (ordinaire, Ultra Rare, illustration
     spéciale, or) ; sinon les versions ordinaires (première de chaque carte) entre elles et les versions spéciales entre
     elles, seulement si leur nombre est égal.

Sortie : web/data/cards-jp.json {"day", "prices": {id carte: [idProduct, tendance, moyenne 30 j, moyenne 7 j]}}.
Usage : python3 tools/cardmarket/jp_prices.py [--report]. Tests : test_jp_prices.py.
"""
import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "tcgdex"))
from cmfiles import CmFiles  # noqa: E402

OUT = ROOT / "web" / "data" / "cards-jp.json"
PARTNER = 0.3
# Extensions japonaises de Cardmarket (relevé du 2026-12-29, recon_jp.py). Ajouter ici chaque nouvelle extension japonaise.
JP = {
    # Expansion Pack à Darkness, and to Light ; VS ; e-Card
    4169, 4463, 4464, 4465, 4466, 4467, 4506, 4507, 4508, 4509, 4168, 5021, 5022, 5023, 5024, 5025,
    # ADV à Offense and Defense of the Furthest Ends
    5877, 5873, 5872, 5869, 5864, 5714, 5712, 5713, 5711, 5709, 5710, 5703, 5700, 5693,
    # Diamant et Perle, Platine, HeartGold SoulSilver
    4318, 4317, 4313, 4308, 4309, 4304, 4305, 4302, 4297, 4289, 4286, 4280, 4273, 4272, 4265, 4262, 4261,
    # Noir et Blanc
    4213, 4214, 4210, 4208, 4209, 4204, 4200, 4201, 4194, 4195, 4193, 4185, 4186, 4182, 4180,
    # XY
    4059, 4064, 4054, 4049, 4044, 4034, 4039, 4029, 4024, 4014, 4019, 4009, 4094, 4004, 3994, 3999, 3989,
    # Soleil et Lune
    3966, 3971, 3951, 3956, 3936, 3941, 3931, 3921, 3926, 3906, 3911, 3896, 3891, 3886, 3881, 3876, 3871, 3866, 3861, 3856,
    3851, 3846, 3841, 3836, 3831, 3821, 3816, 3811, 3806, 3801, 3776,
    # Épée et Bouclier
    3289, 3294, 3284, 3279, 3219, 3274, 3384, 3479, 3580, 3712, 3697, 3751, 4171, 4172, 4329, 4330, 4239, 4360, 4345, 4346,
    4390, 4440, 4441, 4973, 4974, 5048, 4786, 5094, 5127, 5156, 5198,
    # Écarlate et Violet
    5216, 5217, 5257, 5314, 5315, 5328, 5409, 5432, 5478, 5479, 5519, 5573, 5574, 5636, 5690, 5757, 5782, 5846, 5901, 5928,
    5996, 6037, 6092, 6130, 6131,
    # Méga-Évolution, 30e anniversaire
    6189, 6190, 6291, 6380, 6427, 6494, 6556, 6636, 6602, 6932,
}


def split(ids_in_order):
    """Première version (ordinaire) et suivantes (spéciales)."""
    return ids_in_order[:1], ids_in_order[1:]


def partners(set_metas, jp_metas):
    """Extensions japonaises d'une extension du catalogue, de la plus proche à la moins proche."""
    out = []
    for e, ms in jp_metas.items():
        share = len(ms & set_metas) / len(ms) if ms else 0
        if share >= PARTNER and len(ms & set_metas) >= 5:
            out.append((share, e))
    return [e for _, e in sorted(out, reverse=True)]


def pair(ours, theirs, special):
    """ours : cartes du catalogue d'un même idMetacard, dans l'ordre des numéros ; theirs : produits japonais dans l'ordre ;
    special(id) : carte hors numérotation (secrète). Renvoie {carte: produit}."""
    if len(ours) == len(theirs) and (len(ours) > 1 or not special(ours[0])):
        return dict(zip(ours, theirs))
    base, spec = [c for c in ours if not special(c)], [c for c in ours if special(c)]
    jb, js = split(theirs)
    out = {}
    if len(base) == 1:
        out[base[0]] = jb[0]
    if spec and len(spec) == len(js):
        out.update(zip(spec, js))
    return out


def build(files, doc):
    F = {k: i for i, k in enumerate(doc["fields"])}
    jp = defaultdict(lambda: defaultdict(list))
    for e in JP:
        for p in files.by_exp.get(e, []):
            if p.get("idMetacard"):
                jp[e][p["idMetacard"]].append(p["idProduct"])
    jp_metas = {e: set(m) for e, m in jp.items()}
    sets = defaultdict(lambda: defaultdict(list))
    secret = {}
    for r in doc["cards"]:
        p = files.prod.get(r[F["cmid"]]) if len(r) > F["cmid"] and r[F["cmid"]] else None
        if not p or not p.get("idMetacard"):
            continue
        num, total = str(r[F["num"]]), doc["sets"][r[F["set"]]][3]
        secret[r[0]] = bool(num.isdigit() and str(total).isdigit() and int(total) and int(num) > int(total))
        sets[r[F["set"]]][p["idMetacard"]].append((num.zfill(6), r[0]))
    out, links = {}, {}
    for sid, metas in sets.items():
        links[sid] = partners(set(metas), jp_metas)
        for m, cards in metas.items():
            ours = [c for _, c in sorted(cards)]
            for e in links[sid]:
                if m in jp[e]:
                    got = pair(ours, jp[e][m], lambda c: secret[c])
                    if got:
                        for c, pid in got.items():
                            out.setdefault(c, pid)
                        break
    return out, links


def row(files, pid):
    v = files.prices(pid)
    return [pid, v[0] or 0, v[2] or 0, v[3] or 0] if v else None


def main():
    files = CmFiles.download()
    doc = json.loads((ROOT / "web" / "data" / "cards.json").read_text("utf-8"))
    pairs, links = build(files, doc)
    prices = {c: r for c, r in ((c, row(files, pid)) for c, pid in sorted(pairs.items())) if r}
    old = json.loads(OUT.read_text("utf-8")) if OUT.exists() else {"prices": {}}
    print(f"{len(pairs)} cartes reliées à leur version japonaise, {len(prices)} avec un prix (avant : {len(old['prices'])})")
    if "--report" in sys.argv:
        F = {k: i for i, k in enumerate(doc["fields"])}
        name = lambda e: next((p["name"][:18] for p in files.by_exp.get(e, [])), "?")
        n = defaultdict(lambda: [0, 0])
        for r in doc["cards"]:
            n[r[F["set"]]][0] += 1
            n[r[F["set"]]][1] += r[0] in prices
        for s, (a, b) in n.items():
            print(f"SET {s} {doc['sets'][s][0]} {b}/{a} {links.get(s)}")
        for r in doc["cards"]:
            w = max([x for x in (r[F["cm"]], r[F["avg30"]], r[F["avg7"]]) if isinstance(x, (int, float))] or [0])
            j = prices.get(r[0])
            if j and max(w, max(j[1:])) >= 60:
                q = max(j[1:]) / w if w else 0
                print(f"PRIX {r[0]} {r[1]} | {r[4]} | {w} | {j} | {q:.2f}{' !!' if q > 5 or q < .2 else ''}")
            elif not j and w >= 100:
                print(f"SANS {r[0]} {r[1]} | {r[4]} | {w}")
    if len(prices) < 0.8 * len(old["prices"]):
        print("::error::beaucoup moins de prix que la veille : fichier gardé.")
        return 1
    OUT.write_text(json.dumps({"day": files.created, "source": "Cardmarket, versions japonaises", "prices": prices}, separators=(",", ":")), "utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
