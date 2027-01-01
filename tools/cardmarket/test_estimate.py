"""Tests de estimate.py et jp_image.py (2027-01-01) : python3 tools/cardmarket/test_estimate.py"""
import json
import sys
import unittest
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[1] / "tcgdex")]
import estimate as E  # noqa: E402
import jp_image as I  # noqa: E402
from cmfiles import CmFiles  # noqa: E402

FIELDS = ["id", "name", "set", "rarity", "cm", "avg30", "avg7", "tcp", "c30", "ed1", "cmid", "en"]


def doc(rows):
    return {"fields": FIELDS, "cards": [[i, i, s, r, cm, None, None, tcp, 0, 0, pid, i] for i, s, r, cm, tcp, pid in rows]}


class Estimate(unittest.TestCase):
    def setUp(self):
        self.doc = doc([(f"sv1-{n}", "sv1", "Commune", 2.0, 4.0, n) for n in range(1, 21)]
                       + [("sv1-90", "sv1", "Commune", None, 4.0, None), ("sv1-91", "sv1", "Commune", None, None, None),
                          ("sv1-92", "sv1", "Commune", 2.0, None, None)])

    def test_every_card_gets_a_price(self):
        japan = {f"sv1-{n}": 3.0 for n in range(1, 21)}
        fr, en, ja = E.all_estimates(self.doc, japan)
        self.assertEqual(fr, {"sv1-90": 2.0, "sv1-91": 2.0})  # d'après TCGplayer, puis d'après la même rareté
        self.assertEqual(en, {"sv1-91": 4.0, "sv1-92": 4.0})
        self.assertEqual(ja, {"sv1-90": 3.0, "sv1-91": 3.0, "sv1-92": 3.0})

    def test_shared_price_is_not_trusted(self):
        self.assertIn("sv1-1", E.all_estimates(self.doc, {}, skip={"sv1-1"})[0])

    def test_era(self):
        self.assertEqual([E.era(x) for x in ("swsh12.5", "sv03.5", "sm115", "tk-xy-w", "2021swsh", "me02.5", "bog")],
                         ["swsh", "sv", "sm", "xy", "swsh", "me", "autre"])


class Image(unittest.TestCase):
    def world(self):
        prods = [dict(idProduct=500 + n, idExpansion=7, idMetacard=n, name=f"Card{n} [A]") for n in range(1, 21)]
        prods += [dict(idProduct=521, idExpansion=7, idMetacard=3, name="Card3 [A]")]  # même carte, n° 21
        prods += [dict(idProduct=n, idExpansion=1, idMetacard=n, name=f"Card{n} [A]") for n in range(1, 21)]
        files = CmFiles(prods, [dict(idProduct=p["idProduct"], trend=p["idProduct"]) for p in prods])
        return files, doc([(f"s-{n}", "s", "Commune", 1.0, 1.0, n) for n in range(1, 21)])

    def test_rank_and_printed_number(self):
        files, d = self.world()
        img = {f"s-{n}": f"jx-{n}" for n in range(1, 21)}
        got = I.match(files, d, img, {}, {7})
        self.assertEqual(got["s-5"], (505, False))
        self.assertEqual(got["s-3"], (503, False))  # deux fiches du même nom : celle du bon rang
        self.assertEqual(I.match(files, d, {**img, "s-3": "jx-21"}, {521: "021/020"}, {7})["s-3"], (521, True))

    def test_merge(self):
        price = {1: 10.0, 2: 100.0, 3: 11.0}.get
        self.assertEqual(I.merge({"a": 1}, {"a": (2, False), "b": (3, False)}, price, {"a": 90}), {"a": 2, "b": 3})
        self.assertEqual(I.merge({"a": 1}, {"a": (2, False)}, price, {"a": 9}), {"a": 1})  # l'ancien est plus vraisemblable
        self.assertEqual(I.merge({"a": 1}, {"a": (2, True)}, price, {"a": 9}), {"a": 2})  # numéro imprimé : toujours


class Published(unittest.TestCase):
    def test_no_card_without_price(self):
        """Le catalogue publié : un prix ou une estimation pour chaque carte, dans les trois langues."""
        data = Path(__file__).resolve().parents[2] / "web" / "data"
        d, j = (json.loads((data / n).read_text("utf-8")) for n in ("cards.json", "cards-jp.json"))
        f = {k: i for i, k in enumerate(d["fields"])}
        self.assertEqual([c[0] for c in d["cards"] if not any(c[f[k]] for k in ("cm", "avg30", "avg7", "est"))], [])
        self.assertEqual([c[0] for c in d["cards"] if not c[f["tcp"]] and c[0] not in j["est"]["en"]], [])
        self.assertEqual([c[0] for c in d["cards"] if c[0] not in j["prices"] and c[0] not in j["est"]["ja"]], [])


if __name__ == "__main__":
    unittest.main()
