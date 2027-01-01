"""jp_sets.py : extensions japonaises de TCGdex avec leur total imprimé (« 742 » dans « 764/742 »), dans le journal du workflow.
Sert à remplir jp-totals.json (numéros des recherches eBay et Vinted en japonais, 2027-01-01)."""
import json
from urllib.request import Request, urlopen

with urlopen(Request("https://api.tcgdex.net/v2/ja/sets", headers={"User-Agent": "PKM-App-index/1.0"}), timeout=60) as r:
    for s in json.load(r):
        n = s.get("cardCount") or {}
        print("SET", s.get("id"), "|", s.get("name"), "|", n.get("official"), "|", n.get("total"))

# Version en ligne de dropicards.fr et prix japonais de Pikachu forêt (contrôle après publication).
for path in ("sw.js", "data/cards-jp.json"):
    with urlopen(Request("https://dropicards.fr/" + path, headers={"User-Agent": "PKM-App-index/1.0"}), timeout=60) as r:
        body = r.read().decode("utf-8")
        at = body.find("pkm-demo-v" if path == "sw.js" else '"me02.5-276"')
        print("LIVE", path, r.headers.get("Cache-Control"), r.headers.get("Last-Modified"), body[at:at + 60] if at >= 0 else "absent")
