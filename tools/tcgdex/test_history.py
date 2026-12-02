"""Tests de l'archive quotidienne des cotes (history.py)."""
import unittest

import history as H


def doc(cards, fields=("id", "set", "cm", "avg30", "avg7")):
    return {"fields": list(fields), "cards": [list(c) for c in cards]}


class TestHistory(unittest.TestCase):
    def test_plus_haut_x_1_25_comme_l_app(self):
        c = H.cotes(doc([("a", "s1", 10, 12, 30), ("b", "s1", 5, None, None), ("c", "s1", None, None, None)]))
        self.assertEqual(c["a"], ("s1", 3750))
        self.assertEqual(c["b"], ("s1", 625))
        self.assertEqual(c["c"], ("s1", None))

    def test_deux_valeurs_la_plus_haute(self):
        self.assertEqual(H.med(10, None, 20), 25)

    def test_cote_recopiee_ignoree(self):
        c = H.cotes(doc([("a", "s1", 5550, 5000, 5100), ("b", "s1", 5550, 5000, 5100), ("d", "s2", 5550, 5000, 5100)]))
        self.assertIsNone(c["a"][1])
        self.assertIsNone(c["b"][1])
        self.assertEqual(c["d"][1], 693750)

    def test_ancien_format_sans_moyenne_7_jours(self):
        c = H.cotes(doc([("a", "s1", 8, 10)], fields=("id", "set", "cm", "avg30")))
        self.assertEqual(c["a"], ("s1", 1250))

    def test_jours_ajoutes_et_remplaces(self):
        days, by_set = [], {}
        H.put(days, by_set, "2026-10-02", {"a": ("s", 100)})
        H.put(days, by_set, "2026-10-01", {"a": ("s", 90), "b": ("s", 50)})
        self.assertEqual(days, ["2026-10-01", "2026-10-02"])
        self.assertEqual(by_set["s"]["a"], [90, 100])
        self.assertEqual(by_set["s"]["b"], [50, None])
        H.put(days, by_set, "2026-10-02", {"a": ("s", 110)})
        self.assertEqual(by_set["s"]["a"], [90, 110])
        H.put(days, by_set, "2026-10-03", {"c": ("s", 7)})
        self.assertEqual(by_set["s"]["a"], [90, 110, None])
        self.assertEqual(by_set["s"]["c"], [None, None, 7])

    def test_set_de_base_repart_du_premier_tirage(self):
        from history import RESET, reset
        days = ["2026-11-18", "2026-11-19", RESET["base1"], "2026-11-21"]
        by_set = {"base1": {"base1-4": [39230, 39230, 269824, 270000]}, "base2": {"base2-4": [100, 100, 100, 100]}}
        reset(days, by_set)
        self.assertEqual(by_set["base1"]["base1-4"], [None, None, 269824, 270000])
        self.assertEqual(by_set["base2"]["base2-4"], [100, 100, 100, 100])


if __name__ == "__main__":
    unittest.main()
