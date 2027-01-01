import datetime as dt
import unittest

import append_lang as A
import build_before as B


class T(unittest.TestCase):
    def test_add(self):
        d = {"d": ["2026-12-29"], "f": {}, "e": {"a": [0, 5]}, "j": {}}
        A.add(d, "2027-01-01", {"e": {"a": 6, "b": 9}, "j": {}})
        self.assertEqual(d["e"], {"a": [0, 5, 6], "b": [1, 9]})
        A.add(d, "2027-01-01", {"e": {"a": 7}, "j": {}})
        self.assertEqual(d["e"]["a"], [0, 5, 7])

    def test_thin(self):
        d = {"d": ["2026-12-29"], "f": {"a": [0, 3]}, "e": {"a": [0, 5]}, "j": {}}
        t = dt.date(2027, 1, 1)
        for i in range(80):
            A.add(d, (t + dt.timedelta(i)).isoformat(), {"e": {"a": 100 + i, **({"b": i + 1} if i >= 20 else {})}, "j": {}})
        self.assertEqual(d["d"][0], "2026-12-29")
        self.assertEqual(d["d"][1:5], ["2027-01-01", "2027-01-15", "2027-01-29", "2027-02-12"])
        val = {x: dict(zip(d["d"][a[0]:], a[1:])) for x, a in d["e"].items()}
        for i in (0, 14, 28, 42, 60, 79):
            self.assertEqual(val["a"][(t + dt.timedelta(i)).isoformat()], 100 + i)
        self.assertEqual(val["b"]["2027-01-29"], 29)
        self.assertEqual(len(d["d"]), len(d["e"]["a"]) - 1)

    def test_anchored(self):
        s = {"2024-12-01": 10, "2025-06-01": 20, "2025-12-01": 30}
        r = B.anchored(s, {"2024-12-01": 5, "2025-12-01": 30})
        self.assertAlmostEqual(r["2024-12-01"], 5)
        self.assertAlmostEqual(r["2025-12-01"], 30)
        self.assertTrue(13 < r["2025-06-01"] < 15)

    def test_names(self):
        self.assertEqual(B.norm("Pikachu ex - 238/191"), B.norm("Pikachu-ex"))
        self.assertEqual(B.num("004/102"), "4")
        self.assertEqual(B.num("TG05/TG30"), "tg5")


if __name__ == "__main__":
    unittest.main()
