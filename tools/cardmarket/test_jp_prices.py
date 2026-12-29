"""Tests du rapprochement des versions japonaises (sans réseau)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import jp_prices as J  # noqa: E402

FIELDS = ["id", "name", "set", "num", "cmid", "cm", "avg30", "avg7", "rarity"]


def world(ours, theirs, chinese=()):
    """ours : [(id, num, cmid, meta)] ; theirs : [(cmid, meta)] dans l'extension japonaise 5328."""
    prods = [{"idProduct": c, "idMetacard": m, "idExpansion": 1, "name": "x"} for _, _, c, m in ours]
    prods += [{"idProduct": c, "idMetacard": m, "idExpansion": 5328, "name": "x"} for c, m in theirs]
    prods += [{"idProduct": c, "idMetacard": m, "idExpansion": 6099, "name": "x"} for c, m in chinese]
    files = J.CmFiles(prods, [{"idProduct": c, "trend": c / 10, "avg30": 1, "avg7": 2} for c, _ in theirs])
    doc = {"fields": FIELDS, "sets": {"s": ["S", "", "", "", 100]}, "cards": [[i, "n", "s", n, c, 1, 1, 1, ""] for i, n, c, _ in ours]}
    return files, doc


FILL = [(f"s-{n:03}", f"{n:03}", 900 + n, 900 + n) for n in range(1, 9)]
FILL_JP = [(800 + n, 900 + n) for n in range(1, 9)]


class Pairing(unittest.TestCase):
    def go(self, ours, theirs, **k):
        return J.build(*world(FILL + ours, FILL_JP + theirs, **k))[0]

    def test_same_count_in_order(self):
        got = self.go([("a", "050", 1, 7), ("b", "183", 2, 7), ("c", "199", 3, 7)], [(11, 7), (12, 7), (13, 7)])
        self.assertEqual((got["a"], got["b"], got["c"]), (11, 12, 13))

    def test_old_holo_first(self):
        self.assertEqual(J.pair([("h", False), ("n", False)], [(5, False)], old=True), {"h": 5})
        self.assertEqual(J.pair([("h", False), ("n", False)], [(5, False)]), {})

    def test_boundary(self):
        L = [{"idProduct": i, "idMetacard": i} for i in range(1, 31)] + [{"idProduct": 30 + i, "idMetacard": i} for i in range(1, 15)]
        self.assertEqual(J.boundary(L), 31)
        self.assertIsNone(J.boundary(L[:30]))

    def test_by_rank(self):
        ours = [("sir", "Illustration spéciale rare"), ("gold", "Méga Hyper Rare")]
        self.assertEqual(J.by_rank(ours, [1, 2, 3], 6636), {"sir": 2, "gold": 3})
        self.assertEqual(J.by_rank(ours, [1, 2], 5928), {})

    def test_suspect(self):
        self.assertTrue(J.suspect(200, 1, False))
        self.assertFalse(J.suspect(34, 3400, False))
        self.assertTrue(J.suspect(0.7, 300, True))

    def test_missing_version_keeps_only_the_plain_one(self):
        got = self.go([("a", "050", 1, 7), ("b", "183", 2, 7), ("c", "199", 3, 7)], [(11, 7), (12, 7)])
        self.assertEqual(got["a"], 11)
        self.assertNotIn("b", got)
        self.assertNotIn("c", got)

    def test_special_card_never_gets_the_plain_price(self):
        self.assertNotIn("c", self.go([("c", "199", 3, 7)], [(11, 7)]))
        self.assertEqual(self.go([("c", "199", 3, 7)], [(11, 7), (12, 7)])["c"], 12)

    def test_chinese_version_ignored(self):
        self.assertNotIn("a", self.go([("a", "050", 1, 7)], [], chinese=[(21, 7)]))

    def test_unrelated_set_has_no_partner(self):
        got = J.build(*world([("a", "050", 1, 7)], [(11, 7)] + [(100 + n, 500 + n) for n in range(50)]))[0]
        self.assertEqual(got, {})

    def test_numbers(self):
        files, _ = world([], [(100 + i, i) for i in range(1, 31)])
        known = {str(100 + i): f"{i:03d}/020" for i in range(1, 26)}
        self.assertEqual(J.numbers(files, known)[130], "030/020")
        self.assertNotIn(130, J.numbers(files, {**known, "101": "009/020", "102": "010/020"}))
        self.assertEqual(J.row(files, 101, "001/020")[4], "001/020")

    def test_row(self):
        files, _ = world([], [(110, 7)])
        self.assertEqual(J.row(files, 110), [110, 11.0, 1, 2])
        self.assertIsNone(J.row(files, 5))


if __name__ == "__main__":
    unittest.main()
