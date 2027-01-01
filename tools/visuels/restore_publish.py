"""Range les visuels restaurés (restore.py, toutes les parts) dans web/img/fix et web/data/img-fix.json."""
import json
import shutil
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
src, out, lst = Path(sys.argv[1]), ROOT / "web/img/fix", ROOT / "web/data/img-fix.json"
doc = json.loads(lst.read_text("utf-8"))
new = {}
for f in sorted(src.glob("part-*.json")):
    for cid, m in json.loads(f.read_text("utf-8")).items():
        if m.get("h"):
            new[m["p"]] = m["h"]
if len(new) < 500 and "--force" not in sys.argv:
    sys.exit(f"Seulement {len(new)} visuels : rien n'est publié.")
for p, h in new.items():
    k = p.replace("/", "_")
    for end in (".webp", "-low.webp"):
        shutil.copyfile(src / (k + end), out / (k + end))
doc["p"].update(new)
doc["r"] = sorted(set(doc.get("r", [])) | set(new))      # restaurés d'après le scan anglais (crédit du visuel, tampon)
doc.update(made=date.today().isoformat(), n=len(doc["p"]), p=dict(sorted(doc["p"].items())))
lst.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n", "utf-8")
print(len(new), "visuels restaurés,", len(doc["p"]), "en tout")
