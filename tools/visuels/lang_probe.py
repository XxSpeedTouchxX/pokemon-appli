#!/usr/bin/env python3
"""
lang_probe.py : cherche, sans rien publier, les identifiants Scrydex des extensions japonaises (2027-01-01, porteur : visuel
de la carte japonaise quand on choisit le drapeau japonais). Une seule question par identifiant (carte n° 1).
"""
import itertools
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "tcgdex"))
from build_index import image_sig  # noqa: E402

L = ["", "a", "b", "c", "d", "h", "i", "k", "l", "m", "n", "p", "r", "s", "t", "u", "v", "w", "x", "y", "pt5", "hg", "ss"]
ids = set()
for pre, n in [("s", 12), ("swsh", 12), ("xy", 11), ("bw", 9), ("sm", 12), ("cp", 6), ("l", 3), ("hgss", 4), ("dp", 7), ("pt", 4), ("pl", 4), ("pcg", 10), ("adv", 5), ("ex", 16),
               ("e", 5), ("ecard", 5), ("web", 1), ("vs", 1), ("neo", 4), ("gym", 2), ("base", 6), ("sv", 11), ("m", 6), ("dps", 2)]:
    ids |= {f"{pre}{i}{x}" for i, x in itertools.product(range(0 if pre in ("s", "sm") else 1, n + 1), L)}
ids |= set("sc ds ebb ll lp dpt smp2 smp smp1 sp5 sp6 s-p sm-p xy-p bw-p sv-p m-p dp-p l-p sp swshp mc mbg mf 30th m6a cll clf classic bwsc xya xyb bwa bwb hsc ssc l1 dragon shiny sv11w sv11b sv11pt5w".split())


def one(i):
    return i, image_sig(f"sdx:{i}_ja-1"), image_sig(f"sdx:{i}_ja-60")


wait = image_sig("sdx:sv2a_ja-99999")
with ThreadPoolExecutor(8) as pool:
    ok = [(i, a != wait and a is not None, b != wait and b is not None) for i, a, b in pool.map(one, sorted(ids)) if (a and a != wait) or (b and b != wait)]
print("ATTENTE", wait, "essais", len(ids))
print("TROUVES", len(ok), " ".join(f"{i}{'' if a else '(pas 1)'}{'+' if b else ''}" for i, a, b in ok))
