#!/usr/bin/env python3
"""Tests de nm_fr.py, sans réseau : Cardmarket est imité (jamais la vraie API)."""
import io, json, os, sys, tempfile, unittest, urllib.error, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nm_fr

DOC_KEYS = {'app_token': 'bfaD9xOU0SXBhtBP', 'app_secret': 'pChvrpp6AEOEwxBIIUBOvWcRG3X9xL4Y',
            'access_token': 'lBY1xptUJ7ZJSK01x4fNwzw8kAe5b10Q', 'access_secret': 'hc1wJAOX02pGGJK2uAv1ZOiwS7I9Tpoe'}


class Resp(io.BytesIO):
    def __init__(self, body, status=200):
        super().__init__(body); self.status = status
    def __enter__(self): return self
    def __exit__(self, *a): return False


def art(price, cond='NM', lang=2, **kw):
    a = {'price': price, 'condition': cond, 'language': {'idLanguage': lang}}; a.update(kw); return a


class T(unittest.TestCase):
    def test_signature_documentation(self):
        # Exemples de la documentation officielle (API:Auth_OAuthHeader).
        h = nm_fr.oauth_header('GET', 'https://api.cardmarket.com/ws/v1.1/account', {}, DOC_KEYS, '53eb1f44909d6', 1407917892)
        self.assertIn('oauth_signature="163qUUcPtGFLxUzqeCIChErTbKU="', h)
        h = nm_fr.oauth_header('GET', 'https://www.mkmapi.eu/ws/v1.1/account', {}, DOC_KEYS, '53eb1f44909d6', 1407917892)
        self.assertIn('oauth_signature="DLGHHYV9OsbB/ARf73psEYaNWkI="', h)
        self.assertTrue(h.startswith('OAuth realm="https://www.mkmapi.eu/ws/v1.1/account"'))

    def test_premier_prix(self):
        arts = [art(515), art(450), art(500, 'MT'), art(300, 'EX'), art(200, lang=1), art(100, isSigned=True),
                art(120, isAltered=True), art(130, isReverseHolo=True), art('x')]
        self.assertEqual(nm_fr.first_nm_fr(arts), (450.0, 3))
        self.assertEqual(nm_fr.first_nm_fr([art(300, 'EX')]), (None, 0))

    def test_requete_et_refus(self):
        seen = {}
        def ok(req, timeout=30):
            seen['url'] = req.full_url; seen['auth'] = req.headers['Authorization']
            return Resp(json.dumps({'article': [art(450), art(470)]}).encode())
        arts = nm_fr.get_articles(918982, DOC_KEYS, ok)
        self.assertEqual(len(arts), 2)
        q = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(seen['url']).query))
        self.assertEqual((q['idLanguage'], q['minCondition'], q['maxResults']), ('2', 'NM', '100'))
        self.assertIn('realm="' + nm_fr.API + '/output.json/articles/918982"', seen['auth'])
        def deny(req, timeout=30):
            raise urllib.error.HTTPError(req.full_url, 401, 'no', {}, None)
        with self.assertRaises(nm_fr.Stop):
            nm_fr.get_articles(1, DOC_KEYS, deny)
        self.assertEqual(nm_fr.get_articles(1, DOC_KEYS, lambda r, timeout=30: Resp(b'', 204)), [])

    def test_plan_et_sortie(self):
        cards = {'fields': ['id', 'name', 'cmid', 'cm'], 'cards': [['a', 'A', 11, 500], ['b', 'B', 12, 1], ['c', 'C', 0, 900], ['d', 'D', 14, 50], ['e', 'E', 15, 5]]}
        p = nm_fr.plan(cards, 2, 7)
        self.assertEqual(p[0], ('a', 11)); self.assertEqual(len(p), 2); self.assertNotIn(('c', 0), p)
        with tempfile.TemporaryDirectory() as d:
            cf, of = os.path.join(d, 'cards.json'), os.path.join(d, 'out.json')
            json.dump(cards, open(cf, 'w')); json.dump({'prices': {'zz': [9.0, 1, '2026-12-01']}}, open(of, 'w'))
            nm_fr.CARDS, nm_fr.OUT = cf, of
            def fake(req, timeout=30):
                cid = req.full_url.split('/articles/')[1].split('?')[0]
                return Resp(json.dumps({'article': [art(450 if cid == '11' else 3)]}).encode())
            self.assertEqual(nm_fr.run(DOC_KEYS, 10, fake, '2026-12-06', pause=0), 0)
            out = json.load(open(of))['prices']
            self.assertEqual(out['a'], [450.0, 1, '2026-12-06'])
            self.assertEqual(out['zz'], [9.0, 1, '2026-12-01'])  # ancien prix gardé
            self.assertNotIn('c', out)


if __name__ == '__main__':
    unittest.main(verbosity=1)
