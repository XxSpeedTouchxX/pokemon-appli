"""Prix TCGplayer d'avant l'archive, depuis la copie locale du dépôt public « Rarebox Price History » (2027-01-01).

TCGCSV a refusé le téléchargement de ses archives (403) : pas de contournement. Rarebox publie les mêmes prix, une fiche par
extension, et autorise leur usage dans une app avec un lien (README : « If you use this history in a chart, app, or report,
we'd appreciate a link »). Crédit : « Historical prices from Rarebox Price History, built from TCGplayer data via TCGCSV ».

    python3 tools/history/from_rarebox.py <dossier du dépôt rarebox-price-history>   → raw/tcg-3.json.xz, raw/tcg-85.json.xz

Chaque courbe est ramenée à un jour par semaine depuis le 8 février 2024 (dernier prix connu, 45 jours au plus).
"""
import datetime as dt
import json
import lzma
import sys
from pathlib import Path

RAW = Path(__file__).with_name("raw")
START, END = dt.date(2024, 2, 8), dt.date(2026, 12, 31)
E0 = dt.date(1970, 1, 1)


def main(src):
    days = [START + dt.timedelta(days=7 * i) for i in range((END - START).days // 7 + 1)]
    ed = [(d - E0).days for d in days]
    for game, cat in (("pokemon", "3"), ("pokemon-ja", "85")):
        out, n = {}, 0
        for m in sorted((Path(src) / "maps/products" / game).glob("*.json")):
            f = Path(src) / "data" / game / m.name
            if not f.exists():
                continue
            cards = json.loads(f.read_text("utf-8"))["cards"]
            for pid, (num, rank) in json.loads(m.read_text("utf-8")).items():
                # Plusieurs produits pour un numéro : la courbe publiée est celle du premier.
                for var, pts in (cards.get(num) or {}).items() if rank == 0 else ():
                    if "reverse" in var:
                        continue
                    a, i, cur = [], 0, None
                    for k, e in enumerate(ed):
                        while i < len(pts) and pts[i][0] <= e + 3:
                            cur = pts[i]
                            i += 1
                        if cur and e - cur[0] <= 45 and cur[1] > 0:
                            a.append([k, round(cur[1] * 100)])
                    if a:
                        out[f"{pid}|{var}"] = a
                        n += len(a)
        b = lzma.compress(json.dumps({"days": [d.isoformat() for d in days], "p": out}, separators=(",", ":")).encode(), preset=9)
        (RAW / f"tcg-{cat}.json.xz").write_bytes(b)
        print(f"{game} : {len(out)} courbes, {n} prix, {len(b) / 1e6:.1f} Mo")


if __name__ == "__main__":
    main(sys.argv[1])
