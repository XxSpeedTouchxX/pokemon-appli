"""Réunit les résultats de ed1_scan.py (un dossier par langue) dans web/data/ed1.json et web/img/ed1/."""
import json
import re
import shutil
import statistics
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
src, dst = Path(sys.argv[1]), ROOT / "web/img/ed1"
dst.mkdir(parents=True, exist_ok=True)
doc = {"v": int(time.time()) // 60, "rows": {}, "med": {}, "price": {}, "fr": {}, "en": {}, "ja": {}}
if len(sys.argv) > 2 and sys.argv[2]:   # passage limité à quelques extensions : le reste est gardé
    doc = {**json.loads((ROOT / "web/data/ed1.json").read_text("utf-8")), "v": doc["v"]}
for f in src.glob("**/*.json"):
    if f.stem in ("fr", "en", "ja"):
        for k, v in json.loads(f.read_text("utf-8")).items():
            doc[k].update(v)
assert len(doc["fr"]) > 400 and len(doc["en"]) > 700 and len(doc["ja"]) > 3000, {k: len(doc[k]) for k in ("fr", "en", "ja")}
for f in src.glob("**/*.webp"):
    shutil.copy(f, dst / f.name)
by = {}
for i, (a, b) in doc["price"].items():
    if a > 0 and b > 0:
        by.setdefault(i.rsplit("-", 1)[0], []).append(a / b)
doc["med"] = {s: round(min(3, max(1, statistics.median(v))), 2) for s, v in by.items()}
for f in src.glob("**/ed1-tampon-ja*.png"):   # ja : petit « 1 » d'EX à XY ; jae : celui des séries e-Card
    import cv2
    import numpy as np
    e = f.stem.endswith("jae"); t = cv2.imread(str(f), cv2.IMREAD_GRAYSCALE); doc["te" if e else "tj"] = [t.shape[1], t.shape[0]]
    t = cv2.resize(t, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC); o = np.zeros((*t.shape, 4), np.uint8); o[..., :3] = (26, 26, 28); o[..., 3] = t
    cv2.imwrite(str(dst / ("tampon-jae.png" if e else "tampon-ja.png")), o)
(ROOT / "web/data/ed1.json").write_text(json.dumps(doc, separators=(",", ":")), "utf-8")
print({k: len(doc[k]) for k in ("fr", "en", "ja", "price")}, doc["med"])
