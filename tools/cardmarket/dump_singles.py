#!/usr/bin/env python3
"""
dump_singles.py (2027-01-01) : copie compacte des fichiers publics Cardmarket (cartes et guide des prix) dans le journal du workflow
« Reconnaissance Cardmarket (cartes) », pour régler un rapprochement depuis une session sans accès à Cardmarket. N'écrit rien.
"""
import base64
import json
import lzma
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tcgdex"))
from cmfiles import CmFiles  # noqa: E402

f = CmFiles.download()
K = ("trend", "avg30", "avg7", "trend-holo", "avg30-holo", "avg7-holo", "low")
rows = [[p["idProduct"], p.get("idExpansion"), p.get("idMetacard"), p.get("name"), str(p.get("dateAdded") or "")[:10]] + [(f.guide.get(p["idProduct"]) or {}).get(k) for k in K] for p in f.prod.values()]
b = base64.b64encode(lzma.compress(json.dumps({"day": f.created, "rows": rows}, separators=(",", ":"), ensure_ascii=False).encode(), preset=9)).decode()
print("TAILLE", len(rows), len(b))
for i in range(0, len(b), 8000):
    print("DUMP", i // 8000, b[i:i + 8000])
