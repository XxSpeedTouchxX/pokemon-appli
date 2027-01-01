"""Relevé unique des archives publiques de prix, pour l'historique d'avant le 3 octobre 2026 (2027-01-01, porteur : « que
l'historique des prix des cartes suive aussi, depuis la sortie de la carte »).

Sources, chacune lue UNE SEULE FOIS (règles de TCGCSV : ne jamais retélécharger une archive ; tcgcsv.com/docs et /faq :
« publicly accessible at no cost for both personal and commercial projects ») :
  - TCGCSV : prix « market » de TCGplayer (dollars), un jour par semaine depuis le 8 février 2024 ; catégories 3 (cartes
    anglaises) et 85 (cartes japonaises) ; et la liste des cartes (nom, numéro, extension) pour les relier aux nôtres ;
  - Internet Archive : copies du fichier public de prix de Cardmarket (30 décembre 2024, 17 juin 2026, puis presque
    chaque jour depuis le 9 septembre 2026) ;
  - Banque centrale européenne : cours du dollar de chaque jour.
Sortie : tools/history/raw/*.json.xz, gardés dans le dépôt ; build_before.py n'a plus besoin du réseau.

    python3 tools/history/fetch_raw.py tcg | products | cardmarket | cardmarket2 | fx
"""
import csv
import datetime as dt
import io
import json
import lzma
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

RAW = Path(__file__).with_name("raw")
UA = {"User-Agent": "DropicardsHistory/1.0.0"}
CATS = ("3", "85")
START, END = dt.date(2024, 2, 8), dt.date(2026, 12, 31)
CM = "https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json"


def get(url, tries=4, pause=0.2):
    for n in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                data = r.read()
            time.sleep(pause)
            return data
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):
                print(f"{e.code} : {url}")
                return None
            err = e
        except Exception as e:  # coupure du réseau : on réessaie
            err = e
        time.sleep(15 * (n + 1))
    print(f"abandon : {url} ({err})")
    return None


def write(name, obj):
    RAW.mkdir(parents=True, exist_ok=True)
    p = RAW / f"{name}.json.xz"
    p.write_bytes(lzma.compress(json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode(), preset=9))
    print(f"{p.name} : {p.stat().st_size / 1e6:.1f} Mo")


def tcg():
    days, out, d = [], {c: {} for c in CATS}, START
    while d <= END:
        day = d.isoformat()
        d += dt.timedelta(days=7)
        data = get(f"https://tcgcsv.com/archive/tcgplayer/prices-{day}.ppmd.7z", pause=0.5)
        if not data:
            continue
        k, n = len(days), 0
        days.append(day)
        with tempfile.TemporaryDirectory() as tmp:
            f = Path(tmp) / "a.7z"
            f.write_bytes(data)
            subprocess.run(["7z", "x", "-y", f"-o{tmp}/x", str(f)] + [f"{day}/{c}/*" for c in CATS], check=True, stdout=subprocess.DEVNULL)
            for c in CATS:
                for g in (Path(tmp) / "x" / day / c).glob("*/prices"):
                    for r in json.loads(g.read_text("utf-8")).get("results", []):
                        v = r.get("marketPrice")
                        if v:
                            out[c].setdefault(f"{r['productId']}|{r.get('subTypeName') or ''}", []).append([k, round(v * 100)])
                            n += 1
        print(f"{day} : {len(data) / 1e6:.1f} Mo, {n} prix", flush=True)
    for c in CATS:
        write(f"tcg-{c}", {"days": days, "p": out[c]})


def products():
    for c in CATS:
        out = {}
        groups = json.loads(get(f"https://tcgcsv.com/tcgplayer/{c}/groups"))["results"]
        for g in groups:
            data = get(f"https://tcgcsv.com/tcgplayer/{c}/{g['groupId']}/products")
            rows = []
            for p in json.loads(data)["results"] if data else []:
                ext = {e["name"]: e["value"] for e in p.get("extendedData") or []}
                if ext.get("Number"):
                    rows.append([p["productId"], p["name"], ext["Number"], ext.get("Rarity") or ""])
            if rows:
                out[g["groupId"]] = {"name": g["name"], "abbr": g.get("abbreviation") or "", "day": (g.get("publishedOn") or "")[:10], "cards": rows}
        print(f"catégorie {c} : {len(out)} extensions, {sum(len(x['cards']) for x in out.values())} cartes", flush=True)
        write(f"products-{c}", out)


def cardmarket(since="0", until="20261004", step=0, name="cardmarket"):
    q = "https://web.archive.org/cdx/search/cdx?url=" + CM.split("//")[1] + "&output=txt&fl=timestamp,statuscode,digest&limit=1000"
    seen, out, prev = set(), {}, None
    for line in get(q).decode().split("\n"):
        f = line.split()
        if len(f) < 3 or f[1] != "200" or f[2] in seen or not since <= f[0] < until:
            continue
        seen.add(f[2])
        when = dt.date(int(f[0][:4]), int(f[0][4:6]), int(f[0][6:8]))
        if prev and (when - prev).days < step:
            continue
        prev = when
        data = get(f"https://web.archive.org/web/{f[0]}id_/{CM}", pause=4)
        try:
            doc = json.loads(data)
        except Exception:
            print(f"illisible : {f[0]}")
            continue
        day = str(doc.get("createdAt") or "")[:10] or f"{f[0][:4]}-{f[0][4:6]}-{f[0][6:8]}"
        rows = {}
        for r in doc["priceGuides"]:
            v = [r.get(k) for k in ("trend", "avg7", "avg30", "trend-holo", "avg7-holo", "avg30-holo")]
            if any(v):
                rows[r["idProduct"]] = [round(x * 100) if x else 0 for x in v]
        out[day] = rows
        print(f"{day} : {len(rows)} produits", flush=True)
    write(name, out)


def cardmarket2():
    """Un jour par semaine du 4 octobre au 28 décembre 2026 : produits japonais (la cote française est déjà archivée)."""
    cardmarket("20261004", "20261229", 6, "cardmarket-2")


def fx():
    txt = get("https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?startPeriod=2022-11-01&format=csvdata").decode()
    out = {r["TIME_PERIOD"]: float(r["OBS_VALUE"]) for r in csv.DictReader(io.StringIO(txt)) if r.get("OBS_VALUE")}
    print(f"{len(out)} cours du dollar")
    write("fx", out)


if __name__ == "__main__":
    for a in sys.argv[1:]:
        {"tcg": tcg, "products": products, "cardmarket": cardmarket, "cardmarket2": cardmarket2, "fx": fx}[a]()
