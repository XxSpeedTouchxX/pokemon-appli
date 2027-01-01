"""
estimate.py : estimation du prix des cartes qui n'ont de prix nulle part (2027-01-01, porteur : « corrige-moi toutes les cartes qui
n'ont pas de prix dans toutes les langues »). Toujours affichée « Estimation » dans l'app, jamais comme un vrai prix.

Principe : rapport médian entre deux marchés, mesuré chaque jour sur les cartes qui ont les deux prix, par époque et par tranche de
prix (une carte à 2 € et une carte à 500 € n'ont pas le même écart). Ex. : carte sans prix japonais = prix français × rapport
japonais / français des cartes de la même époque et de la même tranche.
"""
import math
import re
import statistics
from collections import defaultdict

MIN_GROUP = 12
# Même carte, autre extension : promo sans fiche Cardmarket → la carte d'extension dont elle reprend le dessin ou les attaques.
LIKE = {"dpp-DP45": "pl3-143", "dpp-DP46": "pl3-145", "dpp-DP47": "pl3-146", "bwp-BW77": "bwp-BW54"}


def era(sid):
    sid = re.sub(r"^(tk|20\d\d)-?", "", sid)
    m = re.match(r"ecard|base|gym|neo|hgss|col|swsh|sm|sv|me|xy|bw|dp|pl|ex|np|g\d|dc|det|cel|30th|pop|ru", sid)
    return m.group(0) if m else "autre"


def band(v):
    return max(-2, min(5, math.floor(math.log(max(v, 0.01), 4))))


class Ratio:
    """Rapport cible / source, médiane par (époque, tranche), sinon par tranche, sinon toutes les cartes."""

    def __init__(self, rows):
        """rows : [(extension, prix source, prix cible)], deux prix positifs."""
        self.g = defaultdict(list)
        for sid, a, b in rows:
            r = math.log(b / a)
            for k in ((era(sid), band(a)), (None, band(a)), (None, None)):
                self.g[k].append(r)
        self.med = {k: statistics.median(v) for k, v in self.g.items() if len(v) >= MIN_GROUP or k == (None, None)}

    def __call__(self, sid, a):
        for k in ((era(sid), band(a)), (None, band(a)), (None, None)):
            if k in self.med:
                return a * math.exp(self.med[k])
        return None


def nice(v):
    return round(max(v, 0.02), 2)


def western(doc):
    """Prix Cardmarket de départ de la cote, par carte : le plus haut des trois, moyenne 30 jours pour une cote c30."""
    f = {k: i for i, k in enumerate(doc["fields"])}
    num = lambda x: x if isinstance(x, (int, float)) and x > 0 else 0
    return {c[0]: num(c[f["avg30"]]) if f.get("c30") is not None and c[f["c30"]] == 1 and num(c[f["avg30"]])
            else max(num(c[f[k]]) for k in ("cm", "avg30", "avg7")) for c in doc["cards"]}


def all_estimates(doc, japan, skip=()):
    """(fr, en, ja) : {carte: prix de départ estimé, en euros} pour chaque carte sans prix dans la langue. fr et ja : avant les 25 %
    de la cote ; en : prix TCGplayer estimé. japan : {carte: prix japonais}. skip : cartes dont le prix français ne compte pas."""
    f = {k: i for i, k in enumerate(doc["fields"])}
    west = {c: (0 if c in skip else v) for c, v in western(doc).items()}
    sets = {c[0]: c[f["set"]] for c in doc["cards"]}
    rare = {c[0]: c[f["rarity"]] for c in doc["cards"]}
    tcp = {c[0]: c[f["tcp"]] for c in doc["cards"] if c[f["tcp"]] and c[f["tcp"]] > 0}
    ed1 = {c[0] for c in doc["cards"] if "ed1" in f and c[f["ed1"]] == 1}  # premier tirage : pas le même marché
    both = [c for c in tcp if west[c]]
    back, there = Ratio([(sets[c], tcp[c], west[c]) for c in both]), Ratio([(sets[c], west[c], tcp[c]) for c in both])
    groups = defaultdict(list)
    for c, v in west.items():
        if v:
            for k in ((sets[c], rare[c]), (sets[c], None), (None, rare[c])):
                groups[k].append(v)
    fr = {}
    for c, v in west.items():
        if v:
            continue
        like = west.get(LIKE.get(c, ""))
        if like:
            v = like
        elif c in tcp:
            v = back(sets[c], tcp[c])
        else:
            v = next((statistics.median(groups[k]) for k in ((sets[c], rare[c]), (sets[c], None), (None, rare[c]))
                      if len(groups.get(k, ())) >= 3), 0.1)
        fr[c] = nice(v)
    full = {**west, **fr}
    en = {c: nice(there(sets[c], full[c])) for c in full if c not in tcp}
    if not japan:
        return fr, en, {}
    to_jp = Ratio([(sets[c], west[c], japan[c]) for c in japan if west.get(c) and c not in ed1])
    ja = {c: nice(to_jp(sets[c], full[c])) for c in full if not japan.get(c)}
    return fr, en, ja
