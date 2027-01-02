"""Tests des prix et des garde-fous de build_index.py. Lancer : python3 -m unittest discover -s tools/tcgdex -p 'test_*.py'"""
import json
import unittest
from datetime import date
from unittest import mock

import build_index
from build_index import (FIELDS, art_key, basic_energy, compare_catalog, coverage, era_of, loose_images, loose_key, prices,
                         ptcg_alive, ptcg_row_prices, reprint_images, row, sdx_lookup)


def card(cm=None, tcp=None, variants=None):
    c = {"pricing": {"cardmarket": cm or {}, "tcgplayer": tcp or {}}}
    if variants is not None:
        c["variants"] = variants
    return c


def variants(normal=False, holo=False, reverse=False):
    return {"normal": normal, "holo": holo, "reverse": reverse, "firstEdition": False, "wPromo": False}


# Rayquaza ☆ (ex8-107), réponse réelle de l'API TCGdex du 2026-10-11 : carte holo seulement.
RAYQUAZA = {"updated": "2026-10-10T22:54:32.732Z", "unit": "EUR", "idProduct": 276425, "avg": 22.76, "low": 0.8,
            "trend": 32.35, "avg1": 15, "avg7": 26.5, "avg30": 19.82, "avg-holo": 118.8, "low-holo": 10,
            "trend-holo": 135.39, "avg1-holo": 220, "avg7-holo": 146.29, "avg30-holo": 95.21}


class Prices(unittest.TestCase):
    def test_normal_variant(self):
        cm = {"trend": 12.5, "low": 9, "avg30": 11, "avg7": 12, "avg1": 13.1, "updated": "2026-10-04T00:00:00",
              "trend-holo": 40, "avg30-holo": 38, "avg7-holo": 39, "avg1-holo": 41}
        self.assertEqual(prices(card(cm), 0.9), (12.5, 9, 11, None, "2026-10-04", 12, 13.1, 40, "n", 0))

    def test_holo_variant(self):
        # Pas de tendance normale : tendance et moyennes de la variante holo, jamais un mélange des deux.
        cm = {"avg30": 2, "trend-holo": 40, "low-holo": 30, "avg30-holo": 38, "avg7-holo": 39, "avg1-holo": 41}
        self.assertEqual(prices(card(cm), 0.9), (40, 30, 38, None, None, 39, 41, None, "h", 0))

    def test_holo_only_card(self):
        # Bug signalé par le porteur : Rayquaza ☆ affichait 32 € (groupe normal) au lieu de 135 € (groupe holo).
        p = prices(card(RAYQUAZA, variants=variants(holo=True)), 0.9)
        self.assertEqual(p, (135.39, 10, 95.21, None, "2026-10-10", 146.29, 220, 32.35, "h", 0))

    def test_holo_only_group_checked_with_tcgplayer(self):
        # 2026-11-01 (porteur : Dracaufeu du Set de Base absent de « Les plus chères ») : groupes à plus de 2 fois
        # d'écart, la holo illimitée TCGplayer (854,50 €) désigne le groupe normal (497,57 €), pas le groupe holo.
        cm = {"trend": 497.57, "low": 150, "avg30": 480, "avg7": 505, "avg1": 520,
              "trend-holo": 123.63, "low-holo": 60, "avg30-holo": 202.71, "avg7-holo": 129.55, "avg1-holo": 207.4}
        tcp = {"holofoil": {"marketPrice": 949.44}, "1st-edition-holofoil": {"marketPrice": 12000}}
        p = prices(card(cm, tcp, variants(holo=True)), 0.9)
        self.assertEqual((p[0], p[2], p[5], p[7], p[8]), (497.57, 480, 505, 123.63, "n"))
        self.assertEqual(p[3], 854.5)  # repère : tirage illimité avant la 1re édition
        # Repère plus proche du groupe holo (Rayquaza ☆) : groupe holo gardé.
        self.assertEqual(prices(card(RAYQUAZA, {"holofoil": {"marketPrice": 150}}, variants(holo=True)), 0.9)[8], "h")
        # Groupes à moins de 2 fois d'écart : la règle du 2026-10-11 s'applique (groupe holo).
        near = dict(cm, trend=200)
        self.assertEqual(prices(card(near, tcp, variants(holo=True)), 0.9)[8], "h")
        # Seulement un prix 1re édition chez TCGplayer : pas de repère, groupe holo.
        self.assertEqual(prices(card(cm, {"1st-edition-holofoil": {"marketPrice": 12000}}, variants(holo=True)), 0.9)[8], "h")

    def test_ex_era_ex_card_uses_normal_group(self):
        # 2026-11-13 (porteur : « Dracolosse d'Île des Dragons à 27 € sur Dropicards, vers 400 € en ventes réussies ») :
        # une carte « ex » de l'époque EX n'existe pas en reverse, sa cote est le groupe normal de Cardmarket.
        cm = {"trend": 184.72, "low": 120, "avg30": 170, "avg7": 190, "avg1": 200,
              "trend-holo": 31.89, "avg30-holo": 22.23, "avg7-holo": 27.25, "avg1-holo": 9.99}
        c = dict(card(cm, variants=variants(holo=True)), id="ex15-91", name="Dracolosse ex δ", set={"id": "ex15"})
        p = prices(c, 0.9)
        self.assertEqual((p[0], p[2], p[5], p[7], p[8]), (184.72, 170, 190, 31.89, "n"))
        self.assertIn("ex15-91 31.89→184.72", build_index.EX_SWITCHED)
        # Écart de moins de 2 fois entre les groupes (Drattak ex ex16-96 : 63,31 € en normal, 33,63 € en holo) : normal aussi.
        self.assertEqual(prices(dict(c, id="ex16-96", name="Drattak ex", set={"id": "ex16"},
                                     pricing={"cardmarket": dict(cm, trend=63.31, **{"trend-holo": 33.63})}), 0.9)[:1], (63.31,))
        # Groupe normal vide (sous 1 €) : groupe holo gardé.
        self.assertEqual(prices(dict(c, pricing={"cardmarket": dict(cm, trend=0.74)}), 0.9)[8], "h")
        # « -ex » d'Écarlate et Violet, ou carte holo d'une autre époque : règle d'origine (groupe holo).
        self.assertEqual(prices(dict(c, id="sv03.5-199", name="Dracaufeu-ex", set={"id": "sv03.5"}), 0.9)[8], "h")
        self.assertEqual(prices(dict(c, id="ex15-5", name="Milobellus δ"), 0.9)[8], "h")
        # Même avec un repère TCGplayer (Mew ex ex12-88 : 1,25 $ chez TCGplayer), la règle de l'époque EX passe avant.
        self.assertEqual(prices(dict(c, pricing={"cardmarket": cm, "tcgplayer": {"holofoil": {"marketPrice": 1.25}}}), 0.9)[8], "n")
        # Une holo d'une autre époque garde l'arbitrage TCGplayer (règle du 2026-11-01).
        self.assertEqual(prices(dict(c, id="ex15-5", name="Milobellus δ", pricing={"cardmarket": cm, "tcgplayer": {"holofoil": {"marketPrice": 30}}}), 0.9)[8], "h")

    def test_cap_doubtful(self):
        # 2026-11-13 (« go » du porteur) : cote à confirmer plus de 3 fois au-dessus de TCGplayer → moyenne 30 jours.
        f = {k: i for i, k in enumerate(FIELDS)}
        dra = row("ex6-105", "Dracaufeu ex", "ex6", "105", "", "", (1866.64, 600, 862.77, 452.41, "2026-11-13", 2128.33, 5099.99, None, "n", 1))
        sure = row("a-1", "Sûre", "a", "1", "", "", (1866.64, 600, 862.77, 452.41, "2026-11-13", 2128.33, 1900, None, "n", 0))
        near = row("b-2", "Proche", "b", "2", "", "", (300, 10, 250, 120, "2026-11-13", 280, 900, None, "n", 1))
        low30 = row("c-3", "Moyenne plus haute", "c", "3", "", "", (100, 1, 400, 20, "2026-11-13", 90, 900, None, "n", 1))
        out = build_index.cap_doubtful([dra, sure, near, low30])
        self.assertEqual(out, ["ex6-105 1866.64→862.77"])
        self.assertEqual([r[f["c30"]] for r in (dra, sure, near, low30)], [1, 0, 0, 0])
        # Relevé : cote finale comptée (862,77 € à moins de 4 fois de TCGplayer : plus listée ; 1 866,64 € l'était).
        self.assertEqual(build_index.price_audit([dra]), [])

    def test_price_audit(self):
        f = {k: i for i, k in enumerate(FIELDS)}
        ok = row("a-1", "Carte sûre", "a", "1", "", "", (50, 40, 50, 55, "2026-11-13", 50, 50, 60, "n", 0))
        grp = row("ex7-99", "Rocket's Mewtwo ex", "ex7", "99", "", "", (2012, None, 130, None, "2026-11-13", 140, None, 20.5, "n", 0))
        tcp = row("b-2", "Celebi", "b", "2", "", "", (970, 500, 960, 8573, "2026-11-13", 980, 900, None, "n", 0))
        cheap = row("c-3", "Petite", "c", "3", "", "", (2, 1, 2, 9, "2026-11-13", 2, 2, 0.3, "n", 0))
        out = build_index.price_audit([ok, grp, tcp, cheap])
        self.assertEqual(len(out), 2)
        self.assertTrue(out[0].startswith("b-2 Celebi : cote 970") and "TCGplayer 8573" in out[0])
        self.assertTrue(out[1].startswith("ex7-99") and "autre groupe 20.5" in out[1])

    def test_holo_only_without_holo_bucket(self):
        # Carte holo seulement mais seul le groupe normal est coté (vieilles holos) : c'est son prix, pas un doute
        # (2026-10-11 : marquées douteuses avant, 2 858 cartes « cote à confirmer » sans raison).
        cm = {"trend": 20, "low": 15, "avg1": 21}
        self.assertEqual(prices(card(cm, variants=variants(holo=True)), 0.9)[6:], (21, None, "n", 0))

    def test_reverse_card(self):
        # Carte avec une reverse : « -holo » est la reverse ; cote du groupe normal, reverse exposée à part.
        cm = {"trend": 0.3, "low": 0.02, "avg1": 0.25, "trend-holo": 1.2, "low-holo": 0.5}
        p = prices(card(cm, variants=variants(normal=True, reverse=True)), 0.9)
        self.assertEqual((p[0], p[1], p[7], p[8], p[9]), (0.3, 0.02, 1.2, "n", 0))  # sous 1 € : jamais douteuse

    def test_doubtful(self):
        self.assertEqual(prices(card({"trend": 20, "low": 0.5}), 0.9)[9], 1)  # plus bas < 5 % de la tendance
        self.assertEqual(prices(card({"trend": 20, "low": 5, "avg1": 70}), 0.9)[9], 1)  # moyenne 1 j > 3 × tendance
        self.assertEqual(prices(card({"trend": 20, "low": 5, "avg1": 6}), 0.9)[9], 1)  # moyenne 1 j < tendance / 3
        self.assertEqual(prices(card({"trend": 20, "low": 5, "avg1": 25}), 0.9)[9], 0)

    def test_missing_and_tcgplayer(self):
        tcp = {"holofoil": {"marketPrice": 10}}
        self.assertEqual(prices(card({}, tcp), 0.9), (None, None, None, 9.0, None, None, None, None, None, 0))
        self.assertEqual(prices(card({"trend": 0, "avg7": -1}), 0.9)[0::5], (None, None))

    def test_ask_price_never_used(self):
        # « mid » = prix demandé (Charizard Skyridge, une annonce à 10 000 $) : pas de prix TCGplayer, même si la reverse se vend
        self.assertIsNone(prices(card({"trend": 20}, {"holofoil": {"midPrice": 10000}}), 0.9)[3])
        self.assertIsNone(prices(card({"trend": 20}, {"holofoil": {"midPrice": 10000}, "reverse-holofoil": {"marketPrice": 50}}), 0.9)[3])
        self.assertEqual(prices(card({"trend": 20}, {"holofoil": {"midPrice": 99, "marketPrice": 10}}), 0.9)[3], 9.0)

    def test_row_order(self):
        r = row("ex8-107", "Rayquaza ☆", "ex8", "107", "Rare", "fr/ex/ex8/107", prices(card(RAYQUAZA, variants=variants(holo=True)), 0.9))
        f = {k: i for i, k in enumerate(FIELDS)}
        self.assertEqual(len(r), len(FIELDS))
        self.assertEqual((r[f["cm"]], r[f["lang"]], r[f["cmh"]], r[f["cmv"]], r[f["q"]]), (135.39, "", 32.35, "h", 0))
        self.assertEqual(FIELDS[:14], ["id", "name", "set", "num", "rarity", "img", "cm", "low", "avg30", "tcp", "upd", "avg7", "avg1", "lang"])

    def test_ptcg_prices(self):
        c = {"cardmarket": {"prices": {"trendPrice": 12.5, "lowPrice": 9}}}
        self.assertEqual(ptcg_row_prices(c, 0.9)[7:], (None, "n", 0))
        self.assertEqual(ptcg_row_prices({}, 0.9)[7:], (None, None, 0))


def doc(cards, sets=None, stats=None):
    f = {k: i for i, k in enumerate(FIELDS)}
    rows = []
    for i, (sid, cm) in enumerate(cards):
        r = [None] * len(FIELDS)
        r[f["id"]], r[f["set"]], r[f["cm"]], r[f["img"]] = f"{sid}-{i}", sid, cm, ""
        rows.append(r)
    return {"fields": FIELDS, "sets": sets or {sid: [sid, "", "2020-01-01"] for sid, _ in cards}, "stats": stats or {}, "cards": rows}


class Compare(unittest.TestCase):
    def setUp(self):
        self.prev = doc([("a", 1.0)] * 60 + [("b", 2.0)] * 40, stats={"cardsEn": 100, "imgAlt": {"en": 80, "pokemontcg.io": 20}, "imgNone": 100})

    def test_same(self):
        self.assertEqual(compare_catalog(self.prev, self.prev), ([], []))
        self.assertEqual(compare_catalog(None, self.prev), ([], []))

    def test_cards_drop(self):
        errors, _ = compare_catalog(self.prev, doc([("a", 1.0)] * 57 + [("b", 2.0)] * 40, stats=self.prev["stats"]))
        self.assertTrue(any("97 cartes contre 100" in e for e in errors))
        self.assertEqual(compare_catalog(self.prev, doc([("a", 1.0)] * 58 + [("b", 2.0)] * 40, stats=self.prev["stats"]))[0], [])

    def test_set_disappeared(self):
        errors, _ = compare_catalog(self.prev, doc([("a", 1.0)] * 100, stats=self.prev["stats"]))
        self.assertTrue(any("disparues" in e and "b" in e for e in errors))

    def test_prices_drop(self):
        errors, _ = compare_catalog(self.prev, doc([("a", 1.0)] * 60 + [("b", None)] * 40, stats=self.prev["stats"]))
        self.assertTrue(any("cote Cardmarket" in e for e in errors))

    def test_english_stats(self):
        new = doc([("a", 1.0)] * 60 + [("b", 2.0)] * 40, stats={"cardsEn": 85, "imgAlt": {"en": 80}, "imgNone": 120})
        errors, warnings = compare_catalog(self.prev, new)
        self.assertEqual(errors, [])
        self.assertEqual(len(warnings), 2)  # cardsEn −15 %, imgAlt −20 %
        # Images pokemontcg.io retirées (hébergeur muet) : imgAlt −40 %, imgNone +100.
        new["stats"] = {"cardsEn": 100, "imgAlt": {"en": 60}, "imgNone": 200}
        errors, _ = compare_catalog(self.prev, new)
        self.assertEqual(len(errors), 2)

    def test_new_set_without_images(self):
        # 2026-11-11 : me06 annoncée par TCGdex avec 141 cartes sans image ; pas une perte de visuels.
        new = doc([("a", 1.0)] * 60 + [("b", 2.0)] * 40 + [("me06", None)] * 141, stats={**self.prev["stats"], "imgNone": 241})
        errors, warnings = compare_catalog(self.prev, new)
        self.assertEqual(errors, [])
        self.assertTrue(any("nouvelles extensions : me06 (141 cartes encore sans visuel)" in w for w in warnings))
        # Mais des visuels perdus dans les extensions déjà connues restent une erreur.
        new["stats"]["imgNone"] = 241 + 100
        self.assertTrue(any("imgNone" in e for e in compare_catalog(self.prev, new)[0]))


class Coverage(unittest.TestCase):
    def test_sets_without_cardmarket(self):
        d = doc([("30th", None)] * 3 + [("gym1", None)] * 2 + [("sv01", 1.0), ("sv01", None)])
        d["sets"] = {"30th": ["30ᵉ", "", "2026-09-16"], "gym1": ["Gym", "", "2000-08-14"], "sv01": ["EV", "", "2023-03-31"]}
        c = coverage(d["cards"], d["sets"], date(2026, 10, 11))
        self.assertEqual(c["setsNoCm"], {"30th": 3, "gym1": 2})
        self.assertEqual(c["setsPriceSoon"], ["30th"])  # sortie il y a moins de 90 jours : « cote à venir »
        self.assertEqual((c["cardsCm"], c["cardsPriced"]), (1, 1))


class Probe(unittest.TestCase):
    def test_three_images_before_giving_up(self):
        seen = []
        with mock.patch.object(build_index, "probe_image", lambda p: seen.append(p) or False), \
                mock.patch.object(build_index.time, "sleep") as sleep:
            self.assertFalse(ptcg_alive(["ptcg:a/1", "ptcg:b/2", "ptcg:c/3", "ptcg:d/4"]))
        self.assertEqual(len(set(seen)), 3)
        self.assertEqual(sleep.call_count, 2)

    def test_one_answer_is_enough(self):
        answers = iter([False, True])
        with mock.patch.object(build_index, "probe_image", lambda p: next(answers)), mock.patch.object(build_index.time, "sleep"):
            self.assertTrue(ptcg_alive(["ptcg:a/1", "ptcg:b/2"]))


class RealCatalogue(unittest.TestCase):
    def test_published_catalogue_compares_with_itself(self):
        from pathlib import Path
        src = Path(__file__).resolve().parents[2] / "web" / "data" / "cards.json"
        d = json.loads(src.read_text("utf-8"))
        self.assertEqual(compare_catalog(d, d), ([], []))



class Reprints(unittest.TestCase):
    """Visuel d'une réimpression du même dessin (2026-11-01, porteur : « il y a encore des cartes sans visuel »)."""
    RAICHU = {"name": "Raichu", "illustrator": "Kagemaru Himeno", "hp": 90,
              "attacks": [{"name": "Poing Éclair"}, {"name": "Tonnerre"}]}

    def test_key(self):
        self.assertEqual(art_key(self.RAICHU), ("raichu", "kagemaru himeno", "90", ("poing eclair", "tonnerre"), (), ""))
        self.assertIsNone(art_key({"name": "Énergie Feu de base"}))  # ni illustrateur ni texte : pas de signature
        self.assertIsNone(art_key({"name": "Raichu", "illustrator": "X"}))  # rien d'autre à comparer
        trainer = {"name": "Potion", "illustrator": "Ryo Ueda", "effect": "Soignez 30 dégâts."}
        self.assertEqual(art_key(trainer)[5], "soignez 30 degats")

    def test_match(self):
        k = art_key(self.RAICHU)
        other = art_key(dict(self.RAICHU, hp=100))  # autres PV : autre carte, pas de visuel
        known = [(k, "fr/hgss/hgss1/22", "hgss1-22"), (k, "fr/hgss/hgss2/5", "hgss2-5"), (None, "fr/x/y/1", "y-1")]
        got = reprint_images(known, [(k, "tk-hs-r-12"), (other, "tk-hs-r-13"), (None, "tk-hs-r-14")])
        self.assertEqual(got, {"tk-hs-r-12": ("fr/hgss/hgss1/22", "hgss1-22")})  # la première illustrée gagne


class LooseReprints(unittest.TestCase):
    """Signature large du dessin (2026-11-15, porteur : « refais une passe sur tous les visuels manquants »)."""
    # McDonald's 2023 n° 1 : la 2ᵉ attaque n'est pas traduite en français chez TCGdex, art_key ne la relie pas.
    MCD = {"name": "Poussacha", "category": "Pokémon", "illustrator": "Saya Tsuruta", "dexId": [906], "hp": 70,
           "attacks": [{"name": "Griffe", "damage": 10}, {"damage": 20}]}
    SV1 = {"name": "Poussacha", "category": "Pokémon", "illustrator": "Saya Tsuruta", "dexId": [906], "hp": 70,
           "attacks": [{"name": "Griffe", "damage": 10}, {"name": "Feuillage", "damage": 20}]}

    def test_basic_energy_and_era(self):
        self.assertEqual(basic_energy("Énergie Électrique"), "lightning")
        self.assertEqual(basic_energy("Basic Water Energy"), "water")
        self.assertEqual(basic_energy("Énergie Plante de base"), "grass")
        self.assertIsNone(basic_energy("Double Énergie Turbo"))
        self.assertEqual(era_of("tk-hs-r", "tk"), "hgss")
        self.assertEqual(era_of("sv01", "sv"), "sv")

    def test_keys(self):
        self.assertNotEqual(art_key(self.MCD), art_key(self.SV1))
        self.assertEqual(loose_key(self.MCD, "mc"), loose_key(self.SV1, "sv"))
        self.assertNotEqual(loose_key(dict(self.MCD, hp=80), "mc"), loose_key(self.SV1, "sv"))
        self.assertIsNone(loose_key(dict(self.MCD, illustrator=""), "mc"))
        milk = {"name": "Lait Meumeu", "category": "Dresseur", "illustrator": "Noriko Hotta"}
        self.assertEqual(loose_key(milk, "hgss"), ("trainer", "lait meumeu", "noriko hotta"))
        self.assertEqual(loose_key({"name": "Lightning Energy", "category": "Energy"}, "sm"), ("energy", "lightning", "sm"))

    def test_match(self):
        k = loose_key(self.SV1, "sv")
        known = [(k, "fr/sv/sv01/013", "sv01-013", "sv01", "2023-03-31"), (k, "fr/sv/svp/050", "svp-050", "svp", "2023-09-01"),
                 (("energy", "lightning", "sm"), "fr/sm/sm1/165", "sm1-165", "sm1", "2017-02-03"),
                 (("energy", "lightning", "sm"), "fr/tk/tk-sm-r/2", "tk-sm-r-2", "tk-sm-r", "2017-04-21"),
                 (("energy", "grass", "sv"), "ptcg:sve/1", "sve-001", "sve", "2023-03-31")]
        pending = [(k, "2023sv-1", "2023sv", "2023-08-01"),  # date la plus proche : la promo de septembre
                   (("energy", "lightning", "sm"), "tk-sm-r-1", "tk-sm-r", "2017-04-21"),  # même kit d'abord
                   (("energy", "grass", "sv"), "sve-017", "sve", "2025-01-01"),  # Énergies hors kits : jamais
                   (None, "x-1", "x", "2020-01-01")]
        self.assertEqual(loose_images(known, pending), {"2023sv-1": ("fr/sv/svp/050", "svp-050"),
                                                        "tk-sm-r-1": ("fr/tk/tk-sm-r/2", "tk-sm-r-2")})


class Scrydex(unittest.TestCase):
    def test_lookup(self):
        # Scrydex sert une image d'attente (même signature) pour tout numéro inconnu (catalogue du 2026-11-15).
        wait = ("", '"w"', "1000", "Mon, 01 Jan 2024 00:00:00 GMT")
        real = {"sdx:mep-1": ("", '"a"', "51000", ""), "sdx:mep-5": ("", "", "52000", ""), "sdx:svp-176": ("", '"c"', "50000", "")}
        asked = []

        def sig(p):
            asked.append(p)
            if p.startswith("sdx:mee-"):
                return None  # extension absente : rien du tout
            if p.startswith("sdx:mcd23-"):
                return ("", '"' + p + '"', "1000", "")  # attente changeante : impossible de la reconnaître
            return real.get(p, wait)
        paths = ["sdx:mep-1", "sdx:mep-3", "sdx:mep-5", "sdx:svp-176", "sdx:mcd23-1", "sdx:mee-1", "sdx:mee-2"]
        ok, report = sdx_lookup(paths, sig=sig, workers=2)
        self.assertEqual(ok, {"sdx:mep-1", "sdx:mep-5", "sdx:svp-176"})  # mep-3 = image d'attente : écartée
        self.assertTrue(any(r.startswith("mcd23 image d'attente non reconnaissable") for r in report))
        self.assertIn("mee 0/2", report)
        self.assertTrue(any(r.startswith("mep 2/3") for r in report))
        self.assertNotIn("sdx:mcd23-1", asked)



class FrPrinted(unittest.TestCase):
    """Cartes imprimées en français que TCGdex ne donne qu'en anglais (fr-printed.json)."""

    P = (4.0, 1.0, 4.0, 5.0, "2027-01-01", 4.0, 4.0, None, None, 0)

    def rows(self):
        mk = lambda cid, name, sid, img, lang="": build_index.row(cid, name, sid, cid.rsplit("-", 1)[1], "", img, self.P, lang)
        return ([mk("mfb-1", "Bulbasaur", "mfb", ""), mk("mep-093", "Pikachu", "mep", "sdx:mep-93", "en"),
                 mk("ecard3-146", "Charizard", "ecard3", "en/ecard/ecard3/146"), mk("svp-179", "Xerneas-ex", "svp", "en/sv/svp/179")],
                {"mfb": ["My First Battle", "", "", "", 48, "en"], "mep": ["Promo", "", "", "", "", "fr"],
                 "ecard3": ["Skyridge", "", "", "", 144, "en"], "svp": ["Promo", "", "", "", "", "fr"]})

    def test_names_language_and_image(self):
        F = {k: i for i, k in enumerate(build_index.FIELDS)}
        cards, sets = self.rows()
        before = [c[F["cm"]] for c in cards]
        self.assertEqual(build_index.apply_fr_printed(cards, sets), 2)
        self.assertEqual((cards[0][F["name"]], cards[0][F["en"]]), ("Bulbizarre", "Bulbasaur"))
        self.assertEqual(sets["mfb"][0::5], ["Mon premier combat", "fr"])
        self.assertEqual(cards[1][F["lang"]], "")
        self.assertEqual(cards[3][F["img"]], "fr/sv/svp/179")
        # Skyridge n'a jamais été imprimée en français : rien d'inventé, aucun prix modifié.
        self.assertEqual((cards[2][F["name"]], sets["ecard3"][5]), ("Charizard", "en"))
        self.assertEqual([c[F["cm"]] for c in cards], before)
        self.assertEqual(build_index.apply_fr_printed(cards, sets), 0)

    def test_every_group_has_a_source(self):
        for g in build_index.load(build_index.FR_PRINTED)["groups"]:
            self.assertTrue(g["why"] and g["source"].startswith("https://"))


if __name__ == "__main__":
    unittest.main()
