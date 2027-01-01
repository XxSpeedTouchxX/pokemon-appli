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
  3. même idMetacard : versions ordinaires entre elles, versions spéciales (Art Rare, Ultra Rare, illustration spéciale, or)
     entre elles, dans l'ordre et seulement si leur nombre est égal ;
  4. écart de prix invraisemblable (suspect) : prix écarté.
Cartes promo : jamais par les attaques (dessins différents d'un pays à l'autre), seulement par le visuel.
2027-01-01 (porteur, « Pikachu forêt en japonais n'a pas de prix ») : second rapprochement par le visuel japonais de la carte
(jp_image.py), puis estimation de tout ce qui reste (estimate.py), affichée « Estimation » dans l'app.

Sortie : web/data/cards-jp.json {"day", "prices": {id carte: [idProduct, tendance, moyenne 30 j, moyenne 7 j, numéro imprimé japonais s'il est connu]},
"est": {"en": {id: prix TCGplayer estimé}, "ja": {id: prix japonais estimé (moyenne 30 jours)}}}.
Usage : python3 tools/cardmarket/jp_prices.py [--report]. Tests : test_jp_prices.py.
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "tcgdex"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import estimate  # noqa: E402
import jp_image  # noqa: E402
from cmfiles import CmFiles  # noqa: E402

NUM = Path(__file__).with_name("jp-numbers.json")
OUT = ROOT / "web" / "data" / "cards-jp.json"
IMG = ROOT / "web" / "data" / "img-ja.json"  # visuels japonais des cartes (tools/visuels/lang_match.mjs)
# Total imprimé des extensions japonaises que TCGdex ne détaille pas (sa liste d'extensions, 2026-12-29 ; 6932 : Aura Seeker).
TOTAL = {
    3289: 60, 3294: 60, 3284: 70, 3279: 96, 3219: 70, 3274: 100, 3384: 76, 3479: 100, 3580: 190, 3751: 70, 4239: 69, 4330: 67,
    4345: 28, 4786: 71, 4059: 60, 4064: 60, 4054: 80, 4049: 96, 4044: 88, 4034: 70, 4039: 70, 4029: 78, 4024: 81, 4014: 59,
    4019: 59, 4009: 80, 4094: 32, 4004: 78, 3994: 54, 3999: 54, 3989: 87, 4213: 53, 4214: 53, 4210: 66, 4208: 52, 4209: 52,
    4204: 69, 4200: 50, 4201: 50, 4194: 59, 4195: 59, 4193: 70, 4185: 51, 4182: 76, 4180: 96, 6602: 103, 6932: 78,
}
PARTNER, OWN = 0.2, 0.6
# Extensions formées seulement de versions spéciales (numéros TG, GG, SV).
GALLERY = {"swsh9tg", "swsh10tg", "swsh11tg", "swsh12tg", "swsh12.5gg", "swsh4.5sv", "sma"}
FULL_ART = {"Ultra Rare", "Magnifique rare"}  # Épée et Bouclier : pleines illustrations numérotées dans l'extension
PROMO = re.compile(r"^(basep|np|dpp|hgssp|bwp|xyp|smp|swshp|svp|mep|pop\d|sve|mee|miscp|bog|sp|\d{4})")  # autres dessins : pas de prix
EXTRA = {"30th-c": [6602]}  # Collection Classique : rangée avec le 30e anniversaire japonais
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


def boundary(products):
    """Premier produit « spécial » d'une extension japonaise (Art Rare, Ultra Rare…) : à partir de lui, les produits sont
    presque tous une nouvelle version d'une carte déjà passée. Produits dans l'ordre des numéros. None : pas de cartes
    spéciales repérées (anciennes extensions)."""
    seen, again = set(), []
    for p in products:
        again.append(p["idMetacard"] in seen)
        seen.add(p["idMetacard"])
    for i, p in enumerate(products):
        nxt = again[i:i + 10]
        if i >= 20 and again[i] and sum(nxt) >= 0.7 * len(nxt):
            while i > 0 and not again[i - 1] and sum(again[max(0, i - 6):i]) >= 3:
                i -= 1
            return products[i]["idProduct"]
    return None


def partners(set_metas, jp_metas):
    """Extensions japonaises d'une extension du catalogue, de la plus proche à la moins proche : une bonne part de l'extension
    japonaise s'y retrouve, ou presque toute l'extension du catalogue vient d'elle (galeries, coffres étincelants)."""
    out = []
    for e, ms in jp_metas.items():
        n = len(ms & set_metas)
        share = max(n / len(ms), n / len(set_metas) if n >= OWN * len(set_metas) else 0) if ms and set_metas else 0
        if share >= PARTNER and n >= 5:
            out.append((share, e))
    return [e for _, e in sorted(out, reverse=True)]


def pair(ours, theirs, old=False):
    """ours : cartes du catalogue d'un même idMetacard, dans l'ordre, [(carte, spéciale ?)] ; theirs : produits japonais, de même.
    Versions ordinaires entre elles, versions spéciales entre elles, seulement si leur nombre est égal.
    old : avant 2003, la carte holo existait aussi sans holo hors du Japon ; la japonaise est la holo (premier numéro)."""
    out = {}
    for kind in (False, True):
        a, b = [c for c, k in ours if k == kind], [p for p, k in theirs if k == kind]
        if old and not kind and len(b) == 1:
            a = a[:1]
        if a and len(a) == len(b):
            out.update(zip(a, b))
    return out


RANK = {"Ultra Rare": 0, "Illustration spéciale rare": 1, "Hyper rare": 2, "Méga Hyper Rare": 2}


def by_rank(ours, theirs, exp):
    """Pokémon-ex qui n'a pas chez nous toutes les versions japonaises (Méga-Rayquaza-ex de Règne Delta) : 3 versions spéciales
    japonaises = pleine illustration, illustration spéciale, or, toujours dans cet ordre. 2 versions : ordre connu seulement
    pour Shiny Treasure ex (5519), pleine illustration puis illustration spéciale."""
    if len(theirs) != 3 and not (len(theirs) == 2 and exp == 5519):
        return {}
    ranks = [RANK.get(k) for _, k in ours]
    if None in ranks or len(set(ranks)) != len(ranks):
        return {}
    return {c: theirs[k] for (c, _), k in zip(ours, ranks) if k < len(theirs)}


def build(files, doc):
    F = {k: i for i, k in enumerate(doc["fields"])}
    jp = {}
    for e in JP:
        prods = [p for p in files.by_exp.get(e, []) if p.get("idMetacard")]
        lim, m = boundary(prods), defaultdict(list)
        for p in prods:
            again = p["idMetacard"] in m
            m[p["idMetacard"]].append((p["idProduct"], p["idProduct"] >= lim if lim else again))
        jp[e] = m
    rarity = {r[0]: r[F["rarity"]] for r in doc["cards"]}
    jp_metas = {e: set(m) for e, m in jp.items()}
    sets = defaultdict(lambda: defaultdict(list))
    for r in doc["cards"]:
        p = files.prod.get(r[F["cmid"]]) if len(r) > F["cmid"] and r[F["cmid"]] else None
        if not p or not p.get("idMetacard"):
            continue
        num, total = str(r[F["num"]]), doc["sets"][r[F["set"]]][3]
        total = int(total) if str(total).isdigit() else doc["sets"][r[F["set"]]][4] if len(doc["sets"][r[F["set"]]]) > 4 else 0
        special = (r[F["set"]][:4] == "swsh" and r[F["rarity"]] in FULL_ART) or r[F["set"]] in GALLERY or (not num.isdigit() and r[F["set"]] == "30th") or (num.isdigit() and bool(total) and int(num) > int(total))
        order = (0, int(num), 0) if num.isdigit() else (1, 0, r[F["cmid"]])
        sets[r[F["set"]]][p["idMetacard"]].append((order, r[0], special))
    out, links = {}, {}
    for sid, metas in sets.items():
        links[sid] = [] if PROMO.match(sid) else EXTRA.get(sid) or partners(set(metas), jp_metas)
        for m, cards in metas.items():
            ours = [(c, k) for _, c, k in sorted(cards)]
            for e in links[sid]:
                if m not in jp[e]:
                    continue
                theirs = jp[e][m]
                if len(ours) == len(theirs) and (len(ours) > 1 or not ours[0][1]) and not (sid[:2] in ("sv", "me") or sid == "30th" or sid[:4] == "swsh"):
                    got = dict(zip((c for c, _ in ours), (p for p, _ in theirs)))  # Ultra Rares numérotées dans l'extension
                else:
                    got = pair(ours, theirs, sid[:3] in ("bas", "gym", "neo"))
                    if sid[:2] in ("sv", "me"):
                        got = {**by_rank([(c, rarity[c]) for c, k in ours if k], [p for p, k in theirs if k], e), **got}
                for c, pid in got.items():
                    out.setdefault(c, pid)
    return out, links


def suspect(west, japan, plain):
    """Écart impossible à expliquer par la langue : versions sans doute différentes, prix écarté."""
    return (west >= 10 and japan < 0.05 * west) or (plain and japan >= 10 and japan > 40 * max(west, 0.05))


def row(files, pid, num=""):
    v = files.prices(pid)
    return [pid, v[0] or 0, v[2] or 0, v[3] or 0] + ([num] if num else []) if v else None


def numbers(files, known):
    """Numéro imprimé de chaque produit japonais : celui de TCGdex (jp-numbers.json) ; pour les produits qu'il ne relie pas, leur
    rang dans l'extension Cardmarket, seulement si ce rang est le numéro d'au moins 95 % des cartes connues (20 au moins)."""
    out = {int(k): v for k, v in known.items()}
    for e in JP:
        prods = [p["idProduct"] for p in files.by_exp.get(e, [])]
        have = [(i, out[p].split("/")) for i, p in enumerate(prods, 1) if p in out]
        totals = {t for _, (_, t) in have}
        if len(have) >= 20 and len(totals) == 1 and sum(i == int(n) for i, (n, _) in have) >= 0.95 * len(have):
            total = totals.pop()
        elif not have and e in TOTAL:
            # Extension dont TCGdex n'a que le total imprimé : le rang est le numéro si les cartes spéciales (hors numérotation)
            # commencent exactement après ce total.
            lim, n = boundary(files.by_exp.get(e, [])), TOTAL[e]
            metas = [p["idMetacard"] for p in files.by_exp.get(e, [])]
            few = n < len(prods) <= 1.15 * n and all(m in metas[:n] for m in metas[n:])  # Noir et Blanc : moins de 10 cartes spéciales
            total = f"{n:03d}" if (lim in prods and prods.index(lim) == n) or len(prods) == n or few else ""
        else:
            total = ""
        if total:
            for i, p in enumerate(prods, 1):
                out.setdefault(p, f"{i:03d}/{total}")
        if "--report" in sys.argv:
            lim = boundary(files.by_exp.get(e, []))
            print("NUM", e, len(prods), "connus", len(have), "au bon rang", sum(i == int(n) for i, (n, _) in have), "total", total or "-",
                  "| prévu", TOTAL.get(e), "| spéciales après", prods.index(lim) if lim in prods else None)
    return out


def main():
    files = CmFiles.download()
    doc = json.loads((ROOT / "web" / "data" / "cards.json").read_text("utf-8"))
    pairs, links = build(files, doc)
    F = {k: i for i, k in enumerate(doc["fields"])}
    west = estimate.western(doc)
    rare = {r[0]: r[F["rarity"]] for r in doc["cards"]}
    tcp = {r[0]: r[F["tcp"]] or 0 for r in doc["cards"]}
    nums = json.loads(NUM.read_text("utf-8"))["num"] if NUM.exists() else {}
    nums = numbers(files, nums)
    img = json.loads(IMG.read_text("utf-8"))["p"] if IMG.exists() else {}
    # Réimpressions des 30 ans et de Célébrations : leur visuel n'est pas celui de la carte d'origine.
    img = {c: v for c, v in img.items() if c.startswith(("30th", "cel25")) or not v.startswith(("m6a-", "s8a-"))}
    seen = jp_image.match(files, doc, img, nums, JP)
    value = lambda pid: max((row(files, pid) or [0, 0])[1:4])
    prices, dropped = {}, []
    for c, pid in sorted(jp_image.merge(pairs, seen, value, west).items()):
        v = row(files, pid, nums.get(pid, ""))
        if not v:
            continue
        top, ref = max(v[1:4]), max(west[c], tcp[c])
        guess = seen.get(c, (0, True))[0] == pid and not seen[c][1]  # rang dans l'extension, sans numéro imprimé connu
        if not c.startswith("base1-") and (suspect(west[c], top, rare[c] in ("Commune", "Peu Commune", "Rare"))
                                           or (guess and top >= 10 and top > 30 * max(ref, 0.05))):
            dropped.append((c, west[c], v))
        else:
            prices[c] = v
    _, est_en, est_ja = estimate.all_estimates(doc, {c: v[2] or v[3] or v[1] for c, v in prices.items()})
    old = json.loads(OUT.read_text("utf-8")) if OUT.exists() else {"prices": {}}
    print(f"{len(pairs)} cartes reliées à leur version japonaise, {len(prices)} avec un prix (avant : {len(old['prices'])}), {sum(len(r) > 4 for r in prices.values())} avec leur numéro japonais ; "
          f"par le visuel {sum(c not in pairs for c in prices)} de plus ; estimées : {len(est_ja)} japonaises, {len(est_en)} anglaises")
    if "--report" in sys.argv:
        print("ECARTES", len(dropped), dropped)
        n = defaultdict(lambda: [0, 0])
        for r in doc["cards"]:
            n[r[F["set"]]][0] += 1
            n[r[F["set"]]][1] += r[0] in prices
        for s, (a, b) in n.items():
            print(f"SET {s} {doc['sets'][s][0]} {b}/{a} {links.get(s)}")
        for r in doc["cards"]:
            w = max([x for x in (r[F["cm"]], r[F["avg30"]], r[F["avg7"]]) if isinstance(x, (int, float))] or [0])
            j = prices.get(r[0])
            if j and max(w, max(j[1:4])) >= 60:
                q = max(j[1:4]) / w if w else 0
                print(f"PRIX {r[0]} {r[1]} | {r[4]} | {w} | {j} | {q:.2f}{' !!' if q > 5 or q < .2 else ''}")
            elif not j and w >= 100:
                m = (files.prod.get(r[F["cmid"]]) or {}).get("idMetacard")
                us = [(x[0], x[F["cmid"]], x[F["cm"]]) for x in doc["cards"] if m and x[F["set"]] == r[F["set"]] and (files.prod.get(x[F["cmid"]]) or {}).get("idMetacard") == m]
                them = [(e, p["idProduct"], (row(files, p["idProduct"]) or [0, 0])[1]) for e in sorted(JP) for p in files.by_exp.get(e, []) if m and p.get("idMetacard") == m]
                print(f"SANS {r[0]} {r[1]} | {r[4]} | {w} | {us} | {them}")
    if len(prices) < 0.8 * len(old["prices"]):
        print("::error::beaucoup moins de prix que la veille : fichier gardé.")
        return 1
    OUT.write_text(json.dumps({"day": files.created, "source": "Cardmarket, versions japonaises", "prices": prices,
                               "est": {"en": est_en, "ja": est_ja}}, separators=(",", ":")), "utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
