"""python3 -m unittest discover -s tools/sealed -p "test_*.py" (sans réseau)"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from carddex_packs import assign, own_packs  # noqa: E402

U = "https://images.carddex.dev/packs/xy1/{}.webp?v=2"


class Packs(unittest.TestCase):
    def test_only_their_own_photos(self):
        doc = {"data": [{"label": "B", "image_url": U.format("b"), "position": 1, "image_source": "carddex"},
                        {"label": "C", "image_url": U.format("c"), "position": 2, "image_source": "cardmarket"},
                        {"label": "X", "image_url": "https://exemple.com/x.webp", "position": 3, "image_source": "carddex"},
                        {"label": "A", "image_url": U.format("a"), "position": 0, "image_source": "carddex"}]}
        self.assertEqual([p["label"] for p in own_packs(doc)], ["A", "B"])

    def test_same_set_only_and_normal_booster_first(self):
        ps = [{"id": "3", "name": "Mini-booster XY (3 cartes)", "type": "BST", "set": "xy1"},
              {"id": "1", "name": "Booster XY", "type": "BST", "set": "xy1"},
              {"id": "2", "name": "Display XY", "type": "DSP", "set": "xy1"},
              {"id": "4", "name": "Booster Étincelles", "type": "BST", "set": "xy2"}]
        got = assign(ps, {"xy1": [{"label": "A", "url": "a"}, {"label": "B", "url": "b"}]})
        self.assertEqual({k: v["label"] for k, v in got.items()}, {"1": "A", "3": "B"})


if __name__ == "__main__":
    unittest.main()
