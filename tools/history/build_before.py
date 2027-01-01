"""Prix d'avant l'archive Dropicards (commencée le 3 octobre 2026), par langue : web/data/hist0/<extension>.json
(2027-01-01, porteur : « que l'historique des prix suive aussi, depuis la création et la sortie de la carte »).

Relevés d'origine : tools/history/raw (fetch_raw.py), lus une seule fois. Trois courbes par carte, chacune dans l'unité de
la cote de sa langue (catalog.js, fiche.js) :
  e  anglais   : prix TCGplayer converti au cours du dollar du jour (TCGCSV, depuis le 8 février 2024) ; de novembre 2022 à
                 janvier 2024, médiane mensuelle des ventes TCGplayer relevées par TCGdex, remise au niveau de ce prix ;
  f  français  : tendance Cardmarket. Vrais prix le 30 décembre 2024, le 17 juin 2026 et chaque jour depuis le 9 septembre
                 2026 (copies d'Internet Archive) ; entre ces dates, mouvement de la version américaine, recalé sur elles ;
  j  japonais  : même calcul avec le produit japonais de Cardmarket et les prix TCGplayer des cartes japonaises.
Rien avant la sortie de la carte en France, rien d'inventé quand aucune source ne connaît la carte.

Fichier : {"d": [dates], "f"|"e"|"j": {carte: [rang de la première date, centimes | null, …]}}.
append_lang.py y ajoute ensuite chaque jour les cotes anglaise et japonaise.

    python3 tools/history/build_before.py [--check]
"""
import bisect
import collections
import datetime as dt
import json
import lzma
import math
import re
import statistics as st
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW, OUT, DATA = Path(__file__).with_name("raw"), ROOT / "web/data/hist0", ROOT / "web/data"
ARCHIVE = "2026-10-03"  # premier jour de web/data/hist


def raw(name):
    p = RAW / f"{name}.json.xz"
    return json.loads(lzma.decompress(p.read_bytes())) if p.exists() else {}


def norm(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\s-\s[a-z0-9]+/[a-z0-9-]+.*$", "", s)        # « Pikachu ex - 238/191 »
    s = re.sub(r"[\(\[].*?[\)\]]", " ", s).replace("delta species", " ")
    return re.sub(r"[^a-z0-9]+", "", s)


def num(s):
    """« 004/102 » → « 4 », « TG05/TG30 » → « tg5 »."""
    m = re.match(r"([a-z]*)0*([0-9]+)([a-z]*)$", str(s or "").split("/")[0].strip().lower().replace("-", ""))
    return m.group(1) + m.group(2) + m.group(3) if m else str(s or "").split("/")[0].strip().lower()


class Fx:
    def __init__(self, table):
        self.days = sorted(table)
        self.v = table

    def __call__(self, day):
        i = bisect.bisect_right(self.days, day) - 1
        return 1 / self.v[self.days[max(i, 0)]]


def variants(tcg, pid):
    out = {}
    for sub in ("Normal", "Holofoil", "Reverse Holofoil", "1st Edition", "1st Edition Holofoil", "1st Edition Normal", "Unlimited", "Unlimited Holofoil", "Unlimited Normal"):
        a = tcg["p"].get(f"{pid}|{sub}")
        if a:
            out[sub] = a
    return out


def series(tcg, a, fx):
    """{jour: centimes d'euro} d'un tirage TCGplayer."""
    return {tcg["days"][k]: v * fx(tcg["days"][k]) for k, v in a}


def pick(tcg, pids, ref, fx, first=False):
    """Tirage dont le dernier prix est le plus proche du prix de référence (en euros), sinon le plus suivi."""
    best = None
    for pid in pids:
        for sub, a in variants(tcg, pid).items():
            if sub.startswith("1st") != first and (first or ref is None):
                continue
            s = series(tcg, a, fx)
            last = s[max(s)] / 100
            gap = abs(math.log(last / ref)) if ref else (0 if sub != "Reverse Holofoil" else 5) + 1 / len(s)
            if best is None or gap < best[0]:
                best = (gap, s)
    return best


def en_index(products):
    """Cartes américaines par nom et par numéro, avec leur groupe."""
    by = collections.defaultdict(list)
    for g, x in products.items():
        for pid, name, n, _ in x["cards"]:
            by[(norm(name), num(n))].append((g, pid, name))
    return by


def match_en(cards, F, by, products):
    """{carte: [produits]} : même nom et même numéro, dans le ou les groupes qui couvrent le mieux l'extension."""
    sets = collections.defaultdict(list)
    for r in cards:
        sets[r[F["set"]]].append(r)
    out = {}
    for sid, rows in sets.items():
        votes, cand = collections.Counter(), {}
        for r in rows:
            c = by.get((norm(r[F["en"]] or r[F["name"]]), num(r[F["num"]])), [])
            cand[r[F["id"]]] = c
            votes.update({g for g, _, _ in c})
        good = {g for g, n in votes.items() if n >= max(3, 0.25 * len(rows)) or n >= 0.5 * len(products[g]["cards"])}
        if sid == "base1":  # cote du premier tirage
            good = {g for g in good if "hadowless" in products[g]["name"]} or good
        elif sid not in ("base1",):
            good = {g for g in good if "hadowless" not in products[g]["name"]}
        top = max((votes[g] for g in good), default=0)
        for cid, c in cand.items():
            c = [x for x in c if x[0] in good and votes[x[0]] >= 0.3 * top]
            if c:
                plain = [x for x in c if "(" not in x[2]] or c
                out[cid] = [p for _, p, _ in plain]
    return out


def at(s, days, day, slack=21):
    """Valeur d'une courbe {jour: v} au jour donné : le point le plus proche, à moins de slack jours."""
    i = bisect.bisect_left(days, day)
    c = [days[k] for k in (i - 1, i) if 0 <= k < len(days)]
    if not c:
        return None
    d = min(c, key=lambda x: abs(dt.date.fromisoformat(x) - dt.date.fromisoformat(day)))
    return s[d] if abs((dt.date.fromisoformat(d) - dt.date.fromisoformat(day)).days) <= slack else None


def o(day):
    return dt.date.fromisoformat(day).toordinal()


def anchored(shape, anchors):
    """Mouvement de shape recalé sur les vrais prix : rapport interpolé (en proportion) d'un vrai prix au suivant."""
    days = sorted(shape)
    R = [(o(d), math.log(v / x)) for d, v in sorted(anchors.items()) for x in [at(shape, days, d)] if x]
    if not R:
        return {}
    out = {}
    for d in days:
        t = o(d)
        if t <= R[0][0]:
            r = R[0][1]
        elif t >= R[-1][0]:
            r = R[-1][1]
        else:
            k = bisect.bisect_right([x[0] for x in R], t)
            (t0, r0), (t1, r1) = R[k - 1], R[k]
            r = r0 + (r1 - r0) * (t - t0) / (t1 - t0)
        out[d] = shape[d] * math.exp(r)
    return out


def main(check=False):
    doc = json.loads((DATA / "cards.json").read_text("utf-8"))
    F, sets = {k: i for i, k in enumerate(doc["fields"])}, doc["sets"]
    jp = json.loads((DATA / "cards-jp.json").read_text("utf-8"))["prices"]
    jn = json.loads((DATA / "img-ja.json").read_text("utf-8"))["n"]
    fx, tcg, tjp = Fx(raw("fx")), raw("tcg-3"), raw("tcg-85")
    prod, pjp, cm, old = raw("products-3"), raw("products-85"), raw("cardmarket"), raw("ventes-2022")
    cm.update(raw("cardmarket-2"))
    hist = {}
    cards = doc["cards"]
    en = match_en(cards, F, en_index(prod), prod)
    # Cartes japonaises : nom anglais et numéro complet (« 132/106 »).
    jby = collections.defaultdict(list)
    for g, x in pjp.items():
        for pid, name, n, _ in x["cards"]:
            t = str(n).split("/")
            jby[(norm(name), num(n), num(t[1]) if len(t) > 1 else "")].append(pid)
    stat, by_set = collections.Counter(), collections.defaultdict(lambda: {"f": {}, "e": {}, "j": {}})
    guide_days = sorted(cm)
    for r in cards:
        cid, sid = r[F["id"]], r[F["set"]]
        start = max(sets.get(sid, ["", "", ""])[2] or "", "2022-11-01")
        out = by_set[sid]
        # Anglais
        tcp = r[F["tcp"]]
        if tcp is None and sid == "base1":
            tcp = None
        p = pick(tcg, en.get(cid, []), tcp, fx)
        shape, E = {}, {}
        if p:
            shape = p[1]
            # Un écart de plus du double avec le prix américain du catalogue : mauvais tirage, pas de courbe anglaise.
            if tcp and p[0] < math.log(2):
                E = dict(shape)
            elif tcp and p[0] > math.log(4):
                shape = {}
            ol = old.get(cid, {})
            if shape and ol:
                days = sorted(shape)
                for fin in sorted(ol, key=lambda k: -len(ol[k])):
                    m = {k + "-15": v[0] * fx(k + "-15") for k, v in ol[fin].items()}
                    q = [m[d] / x for d in m if d >= "2024-02-08" for x in [at(shape, days, d)] if x]
                    if len(q) >= 3 and shape[days[0]] >= 300 and sorted(q)[len(q) * 3 // 4] / sorted(q)[len(q) // 4] < 1.6:
                        k = st.median(q)
                        ext = {d: v / k for d, v in m.items() if d < "2024-02-08"}
                        # Médiane de trois mois : une vente à part ne fait pas de pic.
                        D = sorted(ext)
                        ext = {d: st.median([ext[x] for x in D[max(0, i - 1):i + 2]]) for i, d in enumerate(D)}
                        shape = {**ext, **shape}
                        if E:
                            E = {**ext, **E}
                        stat["2022"] += 1
                        break
        if E:
            out["e"][cid] = E
            stat["e"] += 1

        # Français et japonais : vrais prix Cardmarket, et mouvement TCGplayer entre eux.
        def european(idp, now, shape, until):
            g = {d: cm[d].get(str(idp)) for d in guide_days if d < until and cm[d].get(str(idp))}
            if not g:
                return {}
            # Groupe de prix (normal ou holo) : celui qui continue vers la cote d'aujourd'hui.
            last = g[max(g)]
            k = 0
            if now and last[3] and (not last[0] or abs(math.log(last[3] / now)) < abs(math.log(last[0] / now))):
                k = 3
            real = {d: next((x for x in v[k:k + 2] + [v[k + 2]] if x), 0) for d, v in g.items()}
            real = {d: v for d, v in real.items() if v}
            mid = {d: st.median([x for x in g[d][k:k + 3] if x]) for d in real}
            res = anchored(shape, mid) if shape else {}
            first = min((d for d in real if d >= "2026-07-01"), default="9")
            return {**{d: v for d, v in res.items() if d < min(first, until)}, **real}

        h = hist.get(sid) if sid in hist else hist.setdefault(sid, (json.loads((DATA / "hist" / f"{sid}.json").read_text("utf-8")) if (DATA / "hist" / f"{sid}.json").exists() else {"days": [], "c": {}}))
        arr = h["c"].get(cid) or []
        now = next((v for v in arr if v), None)
        if r[F["cmid"]]:
            f = european(r[F["cmid"]], now or (r[F["cm"]] or 0) * 100, shape, ARCHIVE)
            if f:
                out["f"][cid] = f
                stat["f"] += 1
                stat["f courbe"] += bool(shape)
        j = jp.get(cid)
        if j:
            n = jn.get(cid) or (j[4] if len(j) > 4 else "")
            t = str(n).split("/")
            pids = jby.get((norm(r[F["en"]] or r[F["name"]]), num(n), num(t[1]) if len(t) > 1 else ""), []) if n else []
            p = pick(tjp, pids, j[1] or j[3] or j[2] or None, fx)
            s = p[1] if p and p[0] < math.log(6) else {}
            f = european(j[0], (j[1] or 0) * 100, s, "2026-12-29")
            f["2026-12-29"] = round((j[1] or j[3] or j[2] or 0) * 100) or None
            f = {d: v for d, v in f.items() if v}
            if len(f) > 1:
                out["j"][cid] = f
                stat["j"] += 1
                stat["j courbe"] += bool(s)
        for lg in "fej":
            s = out[lg].get(cid)
            if s:
                s = {d: round(v) for d, v in s.items() if d >= start and round(v) > 0}
                if s:
                    out[lg][cid] = s
                else:
                    del out[lg][cid]
    print(dict(stat), "sur", len(cards))
    if check:
        return by_set
    OUT.mkdir(parents=True, exist_ok=True)
    size = 0
    # Une date sur deux semaines pour les relevés TCGplayer (fichiers légers), toutes les autres gardées.
    even = set(tcg["days"][::2]) | {tcg["days"][-1]}
    drop = set(tcg["days"]) - even - set(guide_days)
    for sid, x in by_set.items():
        days = sorted({d for lg in "fej" for s in x[lg].values() for d in s} - drop)
        if not days:
            continue
        pos = {d: i for i, d in enumerate(days)}
        res = {"d": days}
        for lg in "fej":
            res[lg] = {}
            for cid, s in x[lg].items():
                s = {pos[d]: v for d, v in s.items() if d in pos}
                if s:
                    a, b = min(s), max(s)
                    res[lg][cid] = [a] + [s.get(i) for i in range(a, b + 1)]
        safe = "".join(ch if ch.isalnum() or ch in "-_." else "_" for ch in sid)
        t = json.dumps(res, separators=(",", ":"))
        size += len(t)
        (OUT / f"{safe}.json").write_text(t, "utf-8")
    print(f"{len(by_set)} extensions, {size / 1e6:.1f} Mo")


if __name__ == "__main__":
    main("--check" in sys.argv)
