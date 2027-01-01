"""Chaque jour, après history.py : ajoute les cotes anglaise (TCGplayer) et japonaise (Cardmarket) du jour aux courbes de
web/data/hist0 (build_before.py). Pour garder des fichiers légers, au-delà de 35 jours il ne reste qu'une date sur quatorze
depuis le 1er janvier 2027 ; les dates d'avant ne bougent pas."""
import datetime as dt
import json
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "web/data"
FIRST, KEEP, STEP = dt.date(2027, 1, 1), 35, 14


def num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0


def add(doc, day, values):
    """doc d'une extension, jour, {"e"|"j": {carte: centimes}} → doc avec ce jour (ajouté ou remplacé)."""
    days = doc["d"]
    if days and day < days[-1]:
        return doc
    if not days or days[-1] != day:
        days.append(day)
    k = len(days) - 1
    for lg, vals in values.items():
        rows = doc.setdefault(lg, {})
        for cid, v in vals.items():
            a = rows.setdefault(cid, [k])
            a.extend([None] * (k - a[0] - (len(a) - 1)))
            if a[0] + len(a) - 2 == k:
                a[-1] = v
            else:
                a.append(v)
    limit = dt.date.fromisoformat(day) - dt.timedelta(days=KEEP)
    out = [i for i, d in enumerate(days) for x in [dt.date.fromisoformat(d)] if FIRST <= x < limit and (x - FIRST).days % STEP]
    for i in reversed(out):
        del days[i]
        for lg in "fej":
            for a in doc.get(lg, {}).values():
                if i < a[0]:
                    a[0] -= 1
                elif i < a[0] + len(a) - 1:
                    del a[i - a[0] + 1]
    return doc


def main():
    cards = json.loads((DATA / "cards.json").read_text("utf-8"))
    F = {k: i for i, k in enumerate(cards["fields"])}
    jp = json.loads((DATA / "cards-jp.json").read_text("utf-8"))["prices"]
    day, by = cards["generated"][:10], {}
    for r in cards["cards"]:
        cid, x = r[F["id"]], by.setdefault(r[F["set"]], {"e": {}, "j": {}})
        if num(r[F["tcp"]]):
            x["e"][cid] = round(r[F["tcp"]] * 100)
        j = jp.get(cid)
        v = next((v for v in (j[1], j[3], j[2]) if num(v)), 0) if j else 0
        if v:
            x["j"][cid] = round(v * 100)
    if not (DATA / "hist0").exists():
        print("web/data/hist0 pas encore construit (build_before.py) : rien à ajouter")
        return
    for sid, values in by.items():
        f = DATA / "hist0" / ("".join(ch if ch.isalnum() or ch in "-_." else "_" for ch in sid) + ".json")
        doc = json.loads(f.read_text("utf-8")) if f.exists() else {"d": [], "f": {}, "e": {}, "j": {}}
        f.write_text(json.dumps(add(doc, day, values), separators=(",", ":")), "utf-8")
    print(f"Cotes anglaises et japonaises du {day} : {len(by)} extensions")


if __name__ == "__main__":
    sys.exit(main())
