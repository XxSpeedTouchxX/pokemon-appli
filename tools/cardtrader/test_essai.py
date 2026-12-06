#!/usr/bin/env python3
"""Tests de essai.py, sans réseau : CardTrader est imité (jamais la vraie API)."""
import io, json, os, sys, tempfile, unittest, urllib.error, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import essai


class Resp(io.BytesIO):
    def __enter__(self): return self
    def __exit__(self, *a): return False


def off(bid, cents, cond='Near Mint', lang='fr', **kw):
    p = {'blueprint_id': bid, 'price': {'cents': cents, 'currency': 'EUR'}, 'bundle_size': 1, 'graded': False,
         'properties_hash': {'condition': cond, 'pokemon_language': lang, 'signed': False, 'altered': False}}
    p['properties_hash'].update(kw.pop('props', {})); p.update(kw); return p


class T(unittest.TestCase):
    def test_filtre(self):
        offers = [off(1, 51500), off(1, 45000), off(1, 50000, 'Mint'), off(1, 30000, 'Slightly Played'),
                  off(1, 20000, lang='en'), off(1, 10000, props={'signed': True}), off(1, 12000, graded=True),
                  off(1, 9000, bundle_size=4), off(1, 40000, props={'first_edition': True})]
        self.assertEqual(essai.first_nm_fr(offers), (450.0, 3, 400.0, 'first_edition'))
        self.assertEqual(essai.first_nm_fr([off(1, 100, 'Played')]), (None, 0, None, ''))
        self.assertEqual(essai.first_nm_fr([off(1, 700, props={'tournament_legal': True, 'pokemon_reverse': False})])[0], 7.0)
        self.assertEqual(essai.first_nm_fr([off(1, 700, props={'pokemon_reverse': True})])[2:], (7.0, 'pokemon_reverse'))
        usd = off(1, 100); usd['price']['currency'] = 'USD'
        self.assertEqual(essai.first_nm_fr([usd])[0], None)
        flat = off(1, 0); del flat['price']; flat.update(price_cents=1234, price_currency='EUR')
        self.assertEqual(essai.first_nm_fr([flat])[0], 12.34)
        nop = off(1, 0); del nop['price']
        self.assertEqual(essai.first_nm_fr([nop])[0], None)

    def test_run(self):
        cards = {'fields': ['id', 'name', 'set', 'num', 'cm', 'low', 'cmid'],
                 'cards': [['me02-138', 'Méga-Rayquaza-ex', 'me02', '138', 225, 170, 900], ['x-1', 'Autre', 'x', '1', 1, 1, 901]]}
        seen = []
        def fake(req, timeout=90):
            u = urllib.parse.urlsplit(req.full_url); q = dict(urllib.parse.parse_qsl(u.query)); seen.append((u.path, q))
            self.assertEqual(req.headers['Authorization'], 'Bearer T')
            body = {'/api/v2/games': [{'id': 9, 'name': 'Magic'}, {'id': 5, 'name': 'Pokemon', 'display_name': 'Pokémon'}],
                    '/api/v2/expansions': [{'id': 77, 'game_id': 5, 'name': 'Phantasmal Flames'}, {'id': 1, 'game_id': 9, 'name': 'X'}],
                    '/api/v2/blueprints/export': [{'id': 555, 'card_market_ids': [900]}, {'id': 556, 'card_market_ids': [12]}],
                    '/api/v2/marketplace/products': {'555': [off(555, 45000), off(555, 47000)]}}[u.path]
            return Resp(json.dumps(body).encode())
        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, 'c.json'); json.dump(cards, open(f, 'w')); essai.CARDS = f
            game, n, chosen, rows, samples = essai.run('T', 5, '', fake, pause=0)
        self.assertEqual((game['id'], n, len(chosen)), (5, 1, 1))
        self.assertEqual(rows[0]['ct_fr_nm'], 450.0); self.assertEqual(rows[0]['offres'], 2)
        self.assertIn(('/api/v2/marketplace/products', {'expansion_id': '77', 'language': 'fr'}), seen)
        md = essai.report(game, n, chosen, rows, samples)
        self.assertIn('450,00 €', md); self.assertNotIn('Bearer', md)

    def test_refus(self):
        def deny(req, timeout=90):
            raise urllib.error.HTTPError(req.full_url, 401, 'no', {}, None)
        with self.assertRaises(essai.Stop):
            essai.get('/games', 'T', deny)


if __name__ == '__main__':
    unittest.main(verbosity=1)
