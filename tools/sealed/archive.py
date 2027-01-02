#!/usr/bin/env python3
"""
archive.py : produits scellés des extensions sorties avant Écarlate et Violet → tools/sealed/archive-products.json
(2026-12-29, demande du porteur : « rajoute tous les items scellés de ces séries »).

Entrée : tools/sealed/archive-sources.json (liste publique des produits de Cardmarket, archive_sources.py) et
web/data/cards.json (extensions françaises, noms français des Pokémon). Sortie relue par build_sealed.py, qui y met
la cote du jour. Rien n'est inventé : pas de photo quand il n'y a pas de visuel officiel, noms des decks à thème
gardés tels que Cardmarket les écrit, produits de série incertaine sans série.

Écartés : pièces, cartons vides, cartes en vrac, produits japonais, chinois, coréens ou d'Asie du Sud-Est, magasins
américains (Dollar Tree, General Mills), versions américaines quand la version européenne existe.

Usage : python3 tools/sealed/archive.py
"""
import json
import re
import unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = HERE / "archive-products.json"

# Extension Cardmarket → extension de l'app.
EXPANSIONS = {
    1523: "base1", 1525: "base2", 1526: "base3", 1527: "base4", 1528: "base5", 1529: "gym1", 1530: "gym2",
    1531: "neo1", 1532: "neo2", 1533: "neo3", 1534: "neo4", 1633: "si1", 1535: "lc", 1536: "ecard1", 1537: "ecard2", 1538: "ecard3",
    1539: "ex1", 1540: "ex2", 1541: "ex3", 1542: "ex4", 1543: "ex5", 1544: "ex6", 1545: "ex7", 1546: "ex8", 1547: "ex9",
    1548: "ex10", 1549: "ex11", 1550: "ex12", 1551: "ex13", 1552: "ex14", 1553: "ex15", 1554: "ex16",
    1555: "dp1", 1556: "dp2", 1557: "dp3", 1558: "dp4", 1559: "dp5", 1560: "dp6", 1561: "dp7",
    1562: "pl1", 1563: "pl2", 1564: "pl3", 1565: "pl4", 1566: "hgss1", 1567: "hgss2", 1568: "hgss3", 1569: "hgss4", 1570: "col1",
    1571: "bw1", 1572: "bw2", 1573: "bw3", 1574: "bw4", 1575: "bw5", 1576: "bw6", 1577: "bw7", 1578: "bw8", 1579: "bw9",
    1580: "bw10", 1581: "bw11", 1636: "dv1",
    1637: "xy0", 1582: "xy1", 1583: "xy2", 1584: "xy3", 1521: "xy4", 1585: "xy5", 1648: "dc1", 1649: "xy6", 1660: "xy7",
    1678: "xy8", 1687: "xy9", 1693: "g1", 1706: "xy10", 1716: "xy11", 1742: "xy12",
    1745: "sm1", 1800: "sm2", 1824: "sm3", 1842: "sm3.5", 1843: "sm4", 2065: "sm5", 2075: "sm6", 2320: "sm7", 2351: "sm7.5",
    2370: "sm8", 2407: "sm9", 2438: "det1", 2437: "sm10", 2487: "sm11", 2514: "sm115", 2644: "sm12",
    2921: "swsh1", 3143: "swsh2", 3199: "swsh3", 3419: "swsh3.5", 3484: "swsh4", 3630: "swsh4.5", 3675: "swsh5", 4174: "swsh6",
    4328: "swsh7", 4347: "cel25", 4382: "swsh8", 4434: "swsh9", 4979: "swsh10", 5051: "swsh10.5", 5093: "swsh11", 5142: "swsh12",
    5201: "swsh12.5",
    1613: "pop1", 1614: "pop2", 1615: "pop3", 1616: "pop4", 1617: "pop5", 1618: "pop6", 1619: "pop7", 1620: "pop8", 1621: "pop9",
    # Écarlate et Violet et petites extensions restées vides (2026-12-29, porteur : « complète toutes les extensions à 0 »).
    5223: "sv01", 5318: "sv02", 5385: "sv03", 5402: "sv03.5", 5444: "sv04", 5546: "sv04.5", 5589: "sv05", 5691: "sv06",
    5760: "sv06.5", 5802: "sv07", 5879: "sv08", 5944: "sv08.5", 6006: "sv09", 6096: "sv10", 6134: "sv10.5b", 6135: "sv10.5w",
    5526: "mfb", 4505: "ex5.5", 1634: "ru1", 5430: "2023sv", 5978: "2024sv",
    2361: "2018sm", 3354: "2019sm", 3738: "2021swsh", 5135: "2022swsh",
}
# Extensions de Cardmarket sans extension dans l'app : série seulement.
SERIES_ONLY = {2070: "Soleil et Lune",
               3389: "Épée et Bouclier", 5138: "Épée et Bouclier", 5798: "Épée et Bouclier", 5335: "Écarlate et Violet",
               5405: "Écarlate et Violet", 5796: "Écarlate et Violet", 6200: "Épée et Bouclier", 6199: "Épée et Bouclier"}
# Kits du dresseur (deux decks chacun) : extension Cardmarket → extension de l'app et nom.
KITS = {1626: ("tk-ex-latia", "EX · Latias et Latios"), 1627: ("tk-ex-m", "EX 2 · Posipi et Négapi"), 1628: ("tk-dp-l", "Diamant & Perle · Lucario et Manaphy"),
        1629: ("tk-hs-g", "HeartGold SoulSilver · Léviator et Raichu"), 1630: ("tk-bw-e", "Noir & Blanc · Minotaupe et Zoroark"),
        1631: ("tk-xy-n", "XY · Nymphali et Bruyverne"), 1632: ("tk-xy-b", "XY · Scalproie et Grodoudou"), 1683: ("tk-xy-latia", "XY · Latias et Latios"),
        1707: ("tk-xy-p", "XY · Pikachu Catcheur et Suicune"), 1758: ("tk-sm-l", "Soleil et Lune · Lougaroc et Raichu d’Alola")}
WORLDS = {5241: "Écarlate et Violet", 5992: "Écarlate et Violet", 6194: "Écarlate et Violet", 1753: "EX", 1754: "EX", 1755: "EX", 1756: "EX", 2027: "Diamant & Perle", 2028: "Platine", 2026: "HeartGold SoulSilver",
          2395: "Noir & Blanc", 2749: "Noir & Blanc", 2744: "Noir & Blanc", 2754: "Noir & Blanc", 2029: "XY", 2394: "XY",
          2393: "Soleil et Lune", 2396: "Soleil et Lune", 2739: "Soleil et Lune", 6203: "Épée et Bouclier"}
GENERIC = 1645  # « Pokémon Products » : coffrets, boîtes et decks vendus sans extension précise

DP, HG, BW, SM, SW = "Diamant & Perle", "HeartGold SoulSilver", "Noir & Blanc", "Soleil et Lune", "Épée et Bouclier"
CALL = "L'appel des Légendes"
# Série des produits « sans extension » que leur nom ne suffit pas à dater (bornes d'identifiants comprises).
SERIES = [
    ("XY", [(286831, 286846), (286958, 286970), 286982, 286983, 286984, 286986, 286987, 286989, 286990, 286991, 286993,
            (286995, 287000), 287008, 287014, 287015, 287059, 287066, 287067, 287072, 287075, (288906, 289581), (293297, 294702),
            (294703, 294707), (295129, 295133), 295135, 295136, 295677, 296836, 296838, (299103, 299108), 311265,
            (361812, 361813), 371777, 371778, 469034, 523045, 523050, 574298, 584746, 676963, 677504, 679536, 653776, 679972, 679975,
            701656, 701657, 721854, 861525, (867611, 867613), 605072, (367773, 367775),
            (585993, 585999), (586009, 586011), 586316, 586317, 586318, (586329, 586335), (586358, 586359), 586378, 586385,
            (586394, 586395), 586400, (586422, 586424), 716234, 716235]),
    (BW, [(286847, 286867), 286972, 286973, 286980, 286981, 286985, 286992, 286994, (287004, 287007), (287009, 287013), 287016,
          287069, 287070, 287071, 287073, 287074, 287076, 287095, 716084]),
    ("EX", [(286868, 286883), 287057, 287058, 287090, 287091, 287093]),
    (DP, [(286884, 286905), (287001, 287003), 287055, 287056, 567080]),
    ("Platine", [(286906, 286913), 286975, 287082, 287083, 287086, 287087]),
    (HG, [(286914, 286919), 286974, 286976, 286977, (287062, 287065), 287077, 287078, 287084, 287085]),
    (CALL, [286978, 286979]),
    (SM, [294708, 294709, 295128, 295134, 295542, 295543, 295678, (296837, 296837), (296839, 296841), (297721, 299102), (299109, 311202),
          (314375, 361761), (361817, 361819), (362929, 362933), (367077, 367772), (368281, 370310), 370609, 370815, 371779,
          371780, 371781, (372218, 399609), 426091, (449223, 449228), (453393, 453398), 412294, 523035, 523085, 530897, 560416, 564410,
          (569131, 569132), 569801, 573762, (574024, 574305), 579732, 585892, 586013, 586187, 586188, 586319, 683028, 683029,
          720408, 738984, 824218, 873084]),
    (SW, [(412299, 412324), 427116, (433954, 433989), 453368, 453378, 453383, 453388, (465959, 465979), 465999, 466004, 466014, 466189,
          466194, 466199, 466204, 466209, 492799, 492794, 494519, 496265, 496270, 496275, 496285, (505900, 505920), 522985,
          (522995, 523010), 523075, 523115, (523135, 523145), (540586, 540596), (546806, 547846), 565743, 565744, 565748, 565749,
          565750, 569720, 569721, 569722, (571387, 571387), (572149, 572151), 573187, 573188, 573189, 574438, (574441, 574442),
          575002, 577721, (584308, 584315), 585726, 585727, 585728, (588160, 588167), (604985, 604989), 605849, 605980, 606294, 606320,
          (606658, 606659), (606661, 606665), (606786, 606788), 606792, 608111, 609084, 609457, (611225, 611226), 611311, 612035,
          (650942, 650946), 650566, 653285, 654792, 654793, 664856, 665995, 668997, 669138, (669417, 669849), 670805,
          (670806, 670809), 671813, 671862, 672616, 673492, 674575, (675845, 675941), 677270, 691019, 691021, 691029, 691260,
          698561, 722922, 756286, 757830, 761359, 747245]),
]
SPECIAL_SET = {287096: "bw2"}
# Produits de Cardmarket à ne pas reprendre dans les séries récentes : éditions japonaises, accessoires, lots de magasin,
# ou produits déjà au catalogue avec leur visuel officiel (products.json, sans prix relié).
DROP_IDS = {740323, 708470, 740476, 749457, 776349, 814296, 810625, 877297, 882851,
            719696, 719697, 719699, 719700, 798945, 798946, 798947, 798948, 834800}
DROP_GENERIC = {916477, 902395, 550936, 750062, 522575, 551000, 552031, 552099, 552394, 552399, 552404, 557100, 561404,
                564427, 565093, 565947, 565952, 566288, 566290, 566291, 566292, 566483, 566492, 570260, 571386, 580605, 586709,
                650460, 657079, 681145, 687412, 687414, 687415, 687416, 687417, 722923, 523830, 526330, 526335, 534127, 327210,
                698588, 776417, 849758, 849775, 571392, 574739} | set(range(573763, 573770)) | set(range(575117, 575127)) \
    | set(range(365457, 365471))
DROP = re.compile(r"\bcoins?\b|\bempty\b|dollar tree|\bUS version\b|north american|\brandom\b|full set|charizard promos|"
                  r"gold dialga|klappblister|bonus pack|demo game|WCD \d+ display|entei & suicune alt art|illustrated booklet|50 cards|jumbo|playmat set|sealed case", re.I)

OWNERS = {"Team Rocket's": "de la Team Rocket", "Cynthia's": "de Cynthia", "Iono's": "de Mashynn", "Hop's": "de Nabil",
          "Marnie's": "de Rosemary", "Steven's": "de Pierre Rochard", "Larry's": "d’Okuba", "Erika's": "d’Erika", "Lillie's": "de Lilie"}
TYPE_WORDS = [  # (type, modèle anglais du nom, nom français) : le premier qui correspond l'emporte.
    ("ETB", r"^(.+) Elite Trainer Box$", "Coffret Dresseur d’élite {set}{x}"),
    ("ETB", r"^Elite Trainer Box Plus:? ?(.*)$", "Coffret Dresseur d’élite Plus {set}{x}"),
    ("ETB", r"^Elite Trainer Box(?: [\[(]?(.*?)[\])]?)?$", "Coffret Dresseur d’élite {set}{x}"),
    ("DSP", r"^Booster Box \(18 Boosters\)$", "Demi-display {set} (18 boosters)"),
    ("DSP", r"^Booster Box$", "Display {set}{n36}"),
    ("DSP", r"^Enhanced Booster Box$", "Display amélioré {set}"),
    ("BDL", r"^Booster Bundle Display$", "Display de lots de boosters {set}"),
    ("BDL", r"^Booster Bundle(?: Version (\d))?$", "Lot de boosters {set}{v}"),
    ("DCK", r"^Build & Battle Box Display$", "Display de Boîtiers Stratégies et Combats {set}"),
    ("BST", r"^Sleeved Booster$", "Booster sous pochette {set}"),
    ("BST", r"^(?:Sampling|Fun) Pack \((\d) Cards\)$", "Mini-booster {set} ({0} cartes)"),
    ("BST", r"^Booster \((\d+) Cards\)$", "Booster {set} ({0} cartes)"),
    ("BST", r"^Booster$", "Booster {set}"),
    ("DCK", r"^Build & Battle Stadium(?: Box)?$", "Stade Stratégies et Combats {set}"),
    ("DCK", r"^Build & Battle Box$", "Boîtier Stratégies et Combats {set}"),
    ("DCK", r"^Prerelease Pack$", "Kit d’avant-première {set}"),
    ("DCK", r"^(.+?) Theme Deck$", "Deck à thème {set} « {deck} »"),
]
# Fins de noms anglaises → françaises (coffrets, boîtes, blisters) ; {p} : ce qui précède, traduit.
TAILS = [
    ("CFT", r"^(.*?) ?Tech Sticker Collection Display$", "Display de collections avec autocollants {set}{x}"),
    ("CFT", r"^(.*?) ?Tech Sticker Collection$", "Collection avec autocollants {set}{x}"),
    ("CFT", r"^(.*?) ?Binder Collection$", "Collection classeur {set}{x}"),
    ("CFT", r"^(.*?) ?Premium Poster Collection$", "Collection Premium avec poster {set}{x}"),
    ("CFT", r"^(.*?) ?Poster Collection$", "Collection poster {set}{x}"),
    ("CFT", r"^(.*?) ?Surprise Box$", "Boîte surprise {set}{x}"),
    ("CFT", r"^(.*?) ?Special Illustration Collection$", "Collection illustration spéciale {set}{x}"),
    ("CFT", r"^(.*?) ?Illustration Collection$", "Collection illustration {set}{x}"),
    ("CFT", r"^(.*?) ?Super-Premium Collection$", "Collection Super Premium {set}{x}"),
    ("CFT", r"^(.*?) ?(?:Pokémon )?(?:TCG: )?(Holiday Calendar \d{4})$", "{x}"),
    ("DCK", r"^Deluxe Battle Deck: (.*)$", "Deck Combat Deluxe {x}"),
    ("DCK", r"^(.*) Rival Battle Deck$", "Deck Combat de Rival {x}"),
    ("DCK", r"^(.*?) Battle Deck Display$", "Display de Decks Combat {x}"),
    ("DCK", r"^My First Battle: (.*)$", "Mon Premier Combat {x}"),
    ("DCK", r"^Poké Card Creator Pack$", "Poké Card Creator Pack"),
    ("DCK", r"^Pokémon Trading Card Game Classic$", "JCC Pokémon Classique"),
    ("CFT", r"^Paldea Adventures Chest$", "Coffre Aventures à Paldea"),
    ("CFT", r"^(?:Pokémon Rumble: )?Game Box$", "Coffret du jeu Pokémon Rumble"),
    ("CFT", r"^(?:Scarlet & Violet Products: )?(2025 Stacking Tin: .*)$", "{x}"),
    ("TIN", r"^2025 Stacking Tin Display$", "Display de boîtes empilables 2025"),
    ("TIN", r"^(?:Pokémon TCG )?(2023 Collector Chest)$", "Coffre du collectionneur 2023"),
    ("CFT", r"^BREAK Evolution Box: (.*)$", "Coffret Évolution TURBO {x}"),
    ("CFT", r"^Mythical (?:Pokémon )?Collection: (.*)$", "Collection Pokémon fabuleux {set}{x}"),
    ("CFT", r"^Red & Blue Collections: (.*?) Collection$", "Collection Rouge et Bleu {set}{x}"),
    ("ETB", r"^(?:Sword & Shield )?Elite Trainer Box Plus: (.*)$", "Coffret Dresseur d’élite Plus Épée et Bouclier · {x}"),
    ("DCK", r"^2-Player Starter Set$", "Kit de démarrage 2 joueurs {set}"),
    ("DCK", r"^2-Player CD-ROM Starter Set$", "Kit de démarrage 2 joueurs avec CD-ROM {set}"),
    ("DCK", r"^Battle Academy ?(\d*)$", "Académie de Combat {x}"),
    ("DCK", r"^Trainer's Toolkit (\d+)$", "Boîte à outils du Dresseur {x}"),
    ("BST", r"^First Partner Pack EU Version \((.*)\)$", "Pack Premier Partenaire {x}"),
    ("BST", r"^Trick or Trade( \d{4})? BOOster$", "Booster Trick or Trade {x}"),
    ("BDL", r"^Trick or Trade( \d{4})? BOOster Bundle(?: \((\d+) Packs\))?$", "Lot de boosters Trick or Trade {x}"),
    ("CFT", r"^Player's Pack: (.*) Pack$", "Pack du joueur {x}"),
    ("CFT", r"^(?:Pokémon )?(?:TCG: )?((?:Holiday|Advent Countdown) Calendar)$", "{x}"),
    ("CFT", r"^(.*?) ?Premium Figure Collection(?:: )?(.*)$", "Collection Premium avec figurine {set}{x}"),
    ("BLI", r"^(.*?) ?1-Pack Blister(.*)$", "Blister 1 booster {set}{x}"),
    ("BLI", r"^(.*?) ?2-(?:Mini )?Pack Blister(.*)$", "Blister 2 boosters {set}{x}"),
    ("BLI", r"^(.*?) ?3-Pack Blister(.*)$", "Blister 3 boosters {set}{x}"),
    ("BLI", r"^(.*?) ?4-Pack Blister(.*)$", "Blister 4 boosters {set}{x}"),
    ("BLI", r"^(.*?) ?(?:XY )?Premium Checklane Blister(.*)$", "Blister Premium {set}{x}"),
    ("BLI", r"^(.*?) ?Stage 1 Blister(.*)$", "Blister évolution {set}{x}"),
    ("BLI", r"^(.*?) ?Blister(.*)$", "Blister {set}{x}"),
    ("TIN", r"^(.*?) ?Mini Tin Display$", "Display de mini-boîtes {set}{x}"),
    ("TIN", r"^(.*?) ?Mini Tins: 8-Tin Display Box$", "Display de 8 mini-boîtes {set}{x}"),
    ("TIN", r"^(.*?) ?Tin Display$", "Display de Pokébox {set}{x}"),
    ("TIN", r"^(?:(.*?) )?Mini Tins: (.*?) Tin$", "Mini-boîte {set}{x}"),
    ("TIN", r"^(.*?) Mini Tin$", "Mini-boîte {set}{x}"),
    ("TIN", r"^(.*?) ?Mini Tin 5-Pack (?:Box|Bundle)$", "Lot de 5 mini-boîtes {set}{x}"),
    ("TIN", r"^(.*?) Big Tin$", "Grande Pokébox {set}{x}"),
    ("TIN", r"^(.*?) ?Collector(?:'s|’s)? (?:Chest|Bundle)$", "Coffre du collectionneur {set}{x}"),
    ("TIN", r"^(?:Generic )?(.*? Ball) Tin$", "Boîte {ball}{set}"),
    ("TIN", r"^(.*?) ?(?:Elite Trainer )?Deck Shield(?: Tin)?$", "Boîte protège-cartes {set}{x}"),
    ("TIN", r"^(.*?) ?Stacking Tin$", "Boîte empilable {set}{x}"),
    ("TIN", r"^(.*?) Tin(?: (\(.*\)))?$", "Pokébox {set}{x}"),
    ("UPC", r"^(.*?) ?Ultra-Premium Collection:? ?(.*)$", "Collection Ultra-Premium {set}{x}"),
    ("CFT", r"^(.*?) ?Super Premium Collection(?: Box)?:? ?(.*)$", "Collection Super Premium {set}{x}"),
    ("DCK", r"^(.*?) (?:VMAX|VSTAR) League Battle Deck$", None),
    ("DCK", r"^(.*?) League Battle Deck$", "Deck Combat de Ligue {x}"),
    ("DCK", r"^League Battle Decks: (.*)$", "Deck Combat de Ligue {x}"),
    ("DCK", r"^V Battle Deck(?:: |—)(.*)$", "Deck Combat-V {set}{x}"),
    ("DCK", r"^(.*?) Battle Deck$", "Deck Combat {set}{x}"),
    ("DCK", r"^V Starter Decks: (.*?) Starter Deck$", "Deck de démarrage {x}"),
    ("DCK", r"^Battle Arena Decks: (?:.*: )?(.*?)(?: Deck)?$", "Deck Arène de Combat {x}"),
    ("DCK", r"^Legendary Battle Deck: (.*)$", "Deck de Combat Légendaire {x}"),
    ("DCK", r"^Let(?:'|’)s Play, (.*?) Theme Deck$", "Deck « Let’s Play » {x}"),
    ("DCK", r"^.*Trainer Kit(?: \d)?:? ?(.*?)$", "Kit du dresseur {ser}{x}"),
    ("CFT", r"^(.*?) ?Premium Figure Collection$", "Collection Premium avec figurine {set}{x}"),
    ("CFT", r"^(.*?) ?Premium Playmat Collection:? ?(.*)$", "Collection Premium avec tapis de jeu {set}{x}"),
    ("CFT", r"^(.*?) ?Premium Tournament Collection(?: Box)?( Bundle| Display)?$", "Collection Tournoi Premium {set}{x}"),
    ("CFT", r"^(.*?) ?Premium Treasures? Collection$", "Collection Premium Trésors {set}{x}"),
    ("CFT", r"^(.*?) ?Premium Collections?(?:: |—| )?(.*)$", "Collection Premium {set}{x}"),
    ("CFT", r"^(.*?) ?Special Pin Collection$", "Collection spéciale avec pin’s {set}{x}"),
    ("CFT", r"^(.*?) ?Special Collections?(?:—| )?(.*)$", "Collection spéciale {set}{x}"),
    ("CFT", r"^(.*?) ?Pin Collection Display$", "Display de collections avec pin’s {set}{x}"),
    ("CFT", r"^(.*?) ?Pin Collection(?:—| )?(.*)$", "Collection avec pin’s {set}{x}"),
    ("CFT", r"^(.*?) ?Figure Collection$", "Collection avec figurine {set}{x}"),
    ("CFT", r"^(.*?) ?Poke Ball Collection$", "Collection Poké Ball {set}{x}"),
    ("CFT", r"^(.*?) ?Sidekicks? Collection$", "Collection Acolyte {set}{x}"),
    ("CFT", r"^(.*?) ?Knock Out Collection: (.*)$", "Collection K.O. {x}"),
    ("CFT", r"^(.*?) ?Mad Party Collection$", "Collection Fête Folle {set}{x}"),
    ("CFT", r"^(.*?) ?Gym Collection$", "Collection Arène {set}{x}"),
    ("CFT", r"^(.*?) ?Challenge Box$", "Coffret Défi {set}{x}"),
    ("CFT", r"^(.*?) ?Battle Box$", "Coffret de combat {set}{x}"),
    ("CFT", r"^(?:HGSS Poster Pack: )?(.*?) ?Poster Pack$", "Pack poster {set}{x}"),
    ("CFT", r"^(.*?) ?Poster Box$", "Coffret poster {set}{x}"),
    ("CFT", r"^(.*?) ?Showcase$", "Présentoir {set}{x}"),
    ("CFT", r"^(.*?) ?Collection(?:—| |: )?(.*)$", "Collection {set}{x}"),
    ("CFT", r"^(.*?) ?Box( \(.*\))?$", "Coffret {set}{x}"),
]
WORDS = [  # mots anglais restants → français
    ("Shiny Mega", "Méga-~ chromatique"), ("Primal", "Primo-~"), ("Mega", "Méga-~"), ("Shiny", "~ chromatique"),
    ("Alolan", "~ d’Alola"), ("Paldean", "~ de Paldea"), ("Tera", "~ Téracristal"), ("Galarian", "~ de Galar"), ("Hisuian", "~ de Hisui"),
    ("Single Strike", "~ Mono-Coup"), ("Rapid Strike", "~ Multi-Coups"), ("Origin Forme", "~ Forme Originelle"),
    ("Ice Rider", "~ Cavalier du Froid"), ("Shadow Rider", "~ Cavalier d’Effroi"),
    ("Dawn Wings", "~ Ailes de l’Aurore"), ("Dusk Mane", "~ Crinière du Couchant"), ("Radiant", "~ Radieux"), ("Dark", "~ obscur"), ("Plasma", "~ Plasma"),
]
RANGES = {"Legends of Kalos": "Légendes de Kalos", "Legends of Hoenn": "Légendes de Hoenn", "EX Power Trio": "Trio Puissance EX"}  # noms officiels
# Seuls visuels officiels français encore en ligne pour ces produits (galerie Pokémon France, 2014 et 2015) :
# fin de l'adresse → produits Cardmarket.
TILES = "https://www.pokemon.com/static-assets/content-assets/cms2-fr-fr/img/trading-card-game/"
IMAGES = {"_tiles/xy-ex-power-trio-tin-169-fr.jpg": (286836, 286837, 286838), "_tiles/krookodileex-box-169-fr.jpg": (286997,),
          "_tiles/mega-charizard-box-169-fr.jpg": (286996,), "_tiles/sylveon_box_169_fr.jpg": (287072,),
          "_tiles/spring-tins-2014-169-fr.jpg": (286831, 286832),
          "series/incrementals/legends-of-hoenn-tin/hoenn-legends-tins-169-fr.jpg": (286839, 286840)}
IMG_OF = {pid: TILES + path for path, pids in IMAGES.items() for pid in pids}
# Vignettes de la galerie reliées à la main (2027-01-02) : gallery-links.json.
LINKS = Path(__file__).with_name("gallery-links.json")
if LINKS.exists():
    IMG_OF.update({pid: url for url, t in json.loads(LINKS.read_text("utf-8"))["tiles"].items() for pid in t["cm"]})
SEASONS = {"Fall": "automne", "Spring": "printemps", "Holiday": "fêtes"}
REGIONS = {"Kanto": "Kanto", "Johto": "Johto", "Hoenn": "Hoenn", "Sinnoh": "Sinnoh", "Unova": "Unys", "Kalos": "Kalos", "Alola": "Alola", "Galar": "Galar"}
PHRASES = {
    **{en + " Starters": "Starters d" + ("’" if fr[0] in "AHU" and fr != "Hoenn" else "e ") + fr for en, fr in REGIONS.items()},
    "Ballonlea": "Corrifey", "Hammerlocke": "Kickenham", "Hulbury": "Skifford", "Motostoke": "Motorby", "Turffield": "Greenbury",
    "Circhester": "Ludester", "Stow-on-Side": "Old Chister", "Unova": "Unys", "Red": "Rouge", "Blue": "Bleu", "Green": "Vert",
    "Mega Powers": "Mega Powers", "International": "version internationale", "Bundle": "lot", "Black": "Noir", "White Victini": "Blanc Victini",
    "LUJF": "Phyllali, Noctali, Voltali et Pyroli", "SEGV": "Nymphali, Mentali, Givrali et Aquali",
    "2022 Darkness": "Ténèbres 2022", "2022 Fighting": "Combat 2022", "2022 Fire": "Feu 2022", "2022 Grass": "Plante 2022",
    "2022 Lightning": "Électrique 2022", "2022 Water": "Eau 2022", "2022 Fire, Fighting & Darkness Stacking": "empilables Feu, Combat et Ténèbres 2022",
    "Mewtwo Promo Version": "promo Mewtwo", "2021 Eevee": "Évoli 2021", "Dragon-Type": "type Dragon",
    **{f"Holiday Calendar {y}": f"Calendrier des fêtes {y}" for y in (2023, 2024, 2025)},
    "2025 Stacking Tin: Treasures of Ruin": "Boîte empilable 2025 · Trésors du Fléau", "2025 Stacking Tin: Paradox Pokémon": "Boîte empilable 2025 · Pokémon Paradoxe",
    "2025 Stacking Tin: Ogerpon": "Boîte empilable 2025 · Ogerpon", "2024 Psychic": "Psy 2024", "2024 Dragon": "Dragon 2024", "2024 Metal": "Métal 2024",
    "2024 Psychic & Dragon & Metal Stacking": "empilables Psy, Dragon et Métal 2024", "Team Rocket": "Team Rocket", "Iono": "Mashynn",
    "Lillie": "Lilie", "Steven": "Pierre Rochard", "Trainer's": "Dresseur",
    **{f"Unova {en}": f"Unys · {fr}" for en, fr in {"Alomomola": "Mamanbo", "Chandelure": "Lugulabre", "Eelektross": "Ohmassacre", "Garbodor": "Miasmax",
       "Krookodile": "Crocorible", "Lilligant": "Fragilady", "Mienshao": "Shaofouine", "Volcarona": "Pyrax", "Victini": "Victini"}.items()},
    "Tera Brawlers": "Tera Brawlers", "Tera Team": "Tera Team", "Dark Powers ex": "Dark Powers ex", "Unova Heavy Hitters": "Unova Heavy Hitters",
    "Sea": "Mer", "Sky": "Ciel",
    "Legendary Beasts": "Bêtes légendaires", "Legendary Birds": "Oiseaux légendaires", "Collector's Album": "Album de collection",
    "Swords of Justice": "Lames de la Justice", "Genie Trio": "Trio des génies", "Galarian Birds": "Oiseaux de Galar",
    "Team Magma": "Team Magma", "Team Aqua": "Team Aqua", "Team Instinct": "Équipe Intuition", "Team Mystic": "Équipe Sagesse",
    "Team Valor": "Équipe Bravoure", "Dragon": "Dragons", "Holiday Calendar": "Calendrier des fêtes",
    "Advent Countdown Calendar": "Calendrier de l’Avent",
}
BALLS = {"Poké Ball": "Poké Ball", "Great Ball": "Super Ball", "Ultra Ball": "Hyper Ball", "Quick Ball": "Rapide Ball", "Luxury Ball": "Luxe Ball",
         "Premier Ball": "Honor Ball", "Dive Ball": "Scuba Ball", "Dusk Ball": "Sombre Ball", "Level Ball": "Niveau Ball",
         "Love Ball": "Love Ball", "Repeat Ball": "Bis Ball", "Lure Ball": "Appât Ball", "Moon Ball": "Lune Ball"}
ORDER = ["DSP", "ETB", "UPC", "BDL", "BST", "TIN", "CFT", "DCK", "BLI"]


def slug(text):
    t = unicodedata.normalize("NFD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")


def species_map(doc):
    """Noms français des Pokémon d'après les cartes (« en » vide : même nom dans les deux langues)."""
    f = {k: i for i, k in enumerate(doc["fields"])}
    names, votes = {}, {}
    clean = lambda s: re.sub(r"[- ](?:ex|EX|GX|V|VMAX|VSTAR|LV\.X)$", "", str(s)).strip()
    for r in doc["cards"]:
        fr, en = clean(r[f["name"]]), clean(r[f["en"]] or r[f["name"]])
        if r[f["lang"]] == "EN" or not re.fullmatch(r"[A-Z][\w'’.:♀♂é-]*(?: [A-Z][\w'’.]*)?", en):
            continue
        votes.setdefault(en, {}).setdefault(fr, 0)
        votes[en][fr] += 1
    for en, v in votes.items():
        names[en] = max(v.items(), key=lambda x: x[1])[0]
    names.update({"Farfetch'd": "Canarticho", "Sirfetch'd": "Palarticho", "Urshifu": "Shifours", "Obstagoon": "Ixon", "Cyrus": "Hélio"})
    return names


def make_translator(names):
    keys = sorted(names, key=len, reverse=True)

    def one(part):
        """Un sujet : « Mega Charizard X EX », « Galarian Slowbro V »."""
        part = part.strip(" :—-")
        if part in PHRASES:
            return PHRASES[part]
        wrap = "~"
        for en, fr in OWNERS.items():
            if part.startswith(en + " "):
                part, wrap = part[len(en) + 1:], "~ " + fr
        for en, fr in WORDS:
            if part.startswith(en + " "):
                part, wrap = part[len(en) + 1:], wrap.replace("~", fr)
        for k in keys:
            if part == k or part.startswith(k + " ") or part.startswith(k + "-"):
                rest = part[len(k):].strip(" -")
                suffix = re.match(r"^(EX|ex|GX|VMAX|VSTAR|V-UNION|V|LV\.X|BREAK|X EX|Y EX|X|Y)\b ?(.*)$", rest)
                tail = ""
                if suffix:
                    s, rest = suffix.group(1), suffix.group(2)
                    tail = " " + s if s in ("X", "Y", "LV.X") else (" TURBO" if s == "BREAK" else " X-EX" if s == "X EX" else " Y-EX" if s == "Y EX" else "-" + s)
                return wrap.replace("~", names[k] + tail) + (" " + rest if rest else "")
        for k in keys:  # « Excellent Emboar » : le nom du Pokémon seul est traduit
            if len(k) > 3 and re.search(r"\b" + re.escape(k) + r"\b", part):
                part = re.sub(r"\b" + re.escape(k) + r"\b", names[k], part)
                break
        return wrap.replace("~", part)

    def tr(text):
        text = text.strip(" :—-")
        if not text:
            return ""
        text = re.sub(r"\s+", " ", text)
        if text in PHRASES:
            return PHRASES[text]
        text = re.sub(r"\bM ?(?=[A-Z][a-z]+(?: [XY])?(?: EX| &|$))", "Mega ", text) if not text.startswith("Mega") else text
        text = re.sub(r"\b(Fall|Spring|Holiday) (\d{4})\b", lambda m: SEASONS[m.group(1)] + " " + m.group(2), text)
        text = text.replace("Sword & Shield", "Épée et Bouclier").replace("(EU Version)", "").strip()
        if text in ("EU Version", "XY"):
            return ""
        text = re.sub(r"(?<!\bV) (?:Pack|Box|XY)$", "", text)
        fig = re.match(r"^(.*) Figure$", text)
        if fig:
            return tr(fig.group(1)) + " (avec figurine)"
        text = re.sub(r" Collections?$", "", text)
        pin = re.match(r"^(.*?) ?(?:Collector's )?Pins?(?: Collection)?$", text)
        if pin:
            inner = tr(pin.group(1))
            return inner + " (avec pin’s)" if inner else "avec pin’s"
        grp = re.match(r"^(.*) Tins?: (.*)$", text)  # « Kalos Power Tins: Greninja » : le nom de la gamme entre parenthèses
        if grp:
            g = re.sub(r"^(\d{4}) (Fall|Spring|Holiday) Collector's$", lambda m: SEASONS[m.group(2)] + " " + m.group(1), grp.group(1))
            return tr(grp.group(2)) + " (" + RANGES.get(g, g) + ")"
        text = text.replace("Lance's Charizard V", "Dracaufeu-V de Peter")
        out = re.split(r"(, | & | and | vs\.? |: | \+ )", text)
        sep = {" & ": " et ", " and ": " et ", ": ": " · ", " vs. ": " contre ", " vs ": " contre "}
        res = "".join(sep.get(x, x) if i % 2 else one(x) for i, x in enumerate(out))
        return res.replace("(EU Version)", "").replace("(International)", "(version internationale)").strip()
    return tr


def series_of(pid):
    for serie, spans in SERIES:
        for s in spans:
            if s == pid or (isinstance(s, tuple) and s[0] <= pid <= s[1]):
                return serie
    return ""


def product_name(en, set_en, set_fr, serie, tr, first):
    """(type, nom français) d'un produit, ou None si son nom n'est pas compris."""
    t = en.replace("“", '"').replace("”", '"').replace('"', "").replace("’", "'").replace("Pokémon Products: ", "").replace("Scarlet & Violet Products: ", "").replace("Black Bolt & White Flare: Unova ", "Unova ")
    t = re.sub(r"\s+", " ", t).strip()
    if set_en:
        t = re.sub(r"^" + re.escape(set_en) + r"(?::|—| |$)\s*", "", t).strip()
        t = re.sub(r"^Tins: ", "", t).replace(set_en + " ", "") or set_en
    of = set_fr or ""
    for code, rx, fr in TYPE_WORDS:
        m = re.match(rx, t)
        if m and (set_fr or code in ("ETB",)):
            g = (m.group(1) or "") if m.groups() else ""
            x = tr(g) if code == "ETB" else ""
            return code, tidy(fr.format(g, set=of, x=" · " + x if x else "", deck=g, n36=" (36 boosters)", v=f" (version {g})" if g else ""))
    for code, rx, fr in TAILS:
        m = re.match(rx, t)
        if not m or fr is None:
            continue
        g = [x or "" for x in m.groups()]
        if "{ball}" in fr:
            return code, tidy(fr.format(ball=BALLS.get(g[0], g[0]) + " ", set=of, x=""))
        if "Trick or Trade {x}" in fr:
            return code, tidy(fr.format(x=g[0].strip() + (f" ({g[1]} boosters)" if len(g) > 1 and g[1] else "")))
        parts = [tr(x.strip(" ()")) for x in g]
        x = " · ".join(p for p in parts if p)
        if "Mini-boîte" in fr and len(parts) == 2 and parts[0]:
            x = parts[1] + " (" + g[0] + ")"
        return code, tidy(fr.format(set=of, ser="", x=(" · " if of else "") + x if x else ""))
    return None


def tidy(name):
    name = re.sub(r"\s+", " ", name).strip(" ·")
    name = re.sub(r"\bpin’s pin’s\b", "pin’s", name)
    return name.replace("( ", "(").replace(" )", ")")


def words(name):
    """Mots d'un nom anglais, au singulier, sans marque ni série : de quoi comparer galerie officielle et Cardmarket."""
    t = unicodedata.normalize("NFD", str(name).replace("\u2014", "-").replace("\u2013", "-").replace("\u2019", "'")).encode("ascii", "ignore").decode().lower().replace("'s", "")
    t = re.sub(r"\bm(?=(?:metagross|rayquaza|charizard|blastoise|blaziken|swampert|diancie|gyarados|salamence|tyranitar|garchomp|beedrill|mawile|camerupt|sharpedo|aerodactyl)\b)", "mega ", t)
    t = re.sub(r"^.*?pokemon (?:tcg|trading card game)\s*:?", "", t)
    t = re.sub(r"\b(?:xy|sun & moon|sword & shield|scarlet & violet|black & white)\s*(?:-|:)+\s*", " ", t)
    out = re.findall(r"[a-z0-9]+", t)
    return frozenset(w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w for w in out if w not in ("and", "or", "the", "of", "pokemon", "tcg", "vs"))


TYPE_TAIL = re.compile(r"((?:(?:Ultra-|Super-|Super )?Premium|Special|Pin|Figure|Challenge|Battle|Theme|Poké Ball|League|Mini|V) )*(?:Collections?|Box(?:es)?|Tins?|Decks?|Blisters?)$")


def tile_names(name):
    """Noms des produits montrés par une vignette : « Xerneas or Yveltal Collection » en montre deux."""
    out = [name] + re.split(r"\s+(?:\||/)\s+", name)
    split = lambda t: [x.strip() for x in re.split(r",? or |,? and |\s*/\s*|, | \| ", t) if x.strip()]
    body = re.sub(r"^.*?Pokémon TCG:\s*", "", name).strip()
    m = TYPE_TAIL.search(body)
    if m and "\u2014" not in body and len(split(body[:m.start()])) > 1:
        out += [x + " " + m.group(0) for x in split(body[:m.start()])]
    if "\u2014" in body:
        head, tail = body.rsplit("\u2014", 1)
        if TYPE_TAIL.search(head) and len(split(tail)) > 1:
            out += [head + " " + x for x in split(tail)]
        t = TYPE_TAIL.search(tail)
        if t and len(split(tail[:t.start()])) > 1:
            out += [head + "\u2014" + x + " " + t.group(0) for x in split(tail[:t.start()])]
    return out


# Vignette de la gamme qui montre un autre produit (vérifié à l'œil le 2026-12-29) : la boîte de Raichu-GX seule pour les trois
# collections Destinées Occultes, les Pokébox GX pour les anciennes Pokébox EX. Ces produits gardent le dessin.
WRONG_PHOTO = {560793, 570350, 367773, 367774, 367775}


def gallery_images(rows):
    """Visuel officiel de chaque produit : une vignette est prise si ses mots sont exactement ceux du nom Cardmarket, entier
    ou sans sa variante (« Kalos Power Tins: Greninja Tin » → « Kalos Power Tin »). Dans le doute, pas de photo."""
    path = HERE / "gallery-us.json"
    if not path.exists():
        return 0
    by = {}
    for t in json.loads(path.read_text("utf-8"))["tiles"]:
        for name in tile_names(t["name"]):
            by.setdefault(words(name), t["img"])
    n = 0
    for r in rows:
        if r.get("img"):
            n += 1
            continue
        if WRONG_PHOTO & set(r["cm"]):
            continue
        en = r["en"].replace("\u2019", "'")
        forms = [en, re.sub(r"\s*[\[(].*?[\])]", "", en)]
        head = en.split(": ", 1)[0]
        if head != en and re.search(r"\b(?:tins?|collections?|box|decks)$", head, re.I):
            forms.append(head)  # gamme entière sur la vignette ; jamais le nom de l'extension seul ni un autre kit
        for f in forms:
            w = words(f)
            if len(w) >= 2 and w in by:
                r["img"] = by[w]
                n += 1
                break
    return n


def main():
    src = json.loads((HERE / "archive-sources.json").read_text("utf-8"))
    doc = json.loads((ROOT / "web" / "data" / "cards.json").read_text("utf-8"))
    curated = {i for p in json.loads((HERE / "products.json").read_text("utf-8"))["products"] for i in p.get("cm", [])}
    tr = make_translator(species_map(doc))
    sets, rows, unknown, seen = doc["sets"], [], [], {}
    # Nom anglais de chaque extension : celui de son booster.
    set_en = {}
    for pid, name, cat, ex, *_ in src["cm"]:
        m = re.match(r"^(.*?) Booster$", name)
        if ex in EXPANSIONS and m and (ex not in set_en or len(m.group(1)) < len(set_en[ex])) and "Sleeved" not in name:
            set_en[ex] = m.group(1).replace("’", "'")
    for pid, name, cat, ex, *_ in src["cm"]:
        if pid in curated or pid in DROP_IDS or "Coin" in cat or DROP.search(name):
            continue
        set_id, serie = "", ""
        if ex in EXPANSIONS:
            set_id = EXPANSIONS[ex]
        elif ex in KITS:
            set_id = KITS[ex][0]
        elif ex in SERIES_ONLY:
            serie = SERIES_ONLY[ex]
        elif ex in WORLDS:
            serie = WORLDS[ex]
        elif ex == GENERIC and pid not in DROP_GENERIC:
            set_id, serie = SPECIAL_SET.get(pid, ""), series_of(pid)
        else:
            continue
        if set_id and set_id not in sets:
            unknown.append((pid, name, "extension absente " + set_id))
            continue
        info = sets.get(set_id)
        if ex in KITS:
            got = ("DCK", "Kit du dresseur " + KITS[ex][1])
        elif ex in WORLDS:
            m = re.match(r"^WCD (\d{4}): (.*?)(?: Deck)?$", name.replace('"', ""))
            got = ("DCK", f"Deck des Championnats du monde {m.group(1)} · {m.group(2)}") if m else None
        else:
            got = product_name(name, set_en.get(ex, "") if set_id else "", info[0] if info else "", serie, tr, set_id)
        if not got:
            unknown.append((pid, name, "nom non compris"))
            continue
        code, fr = got
        key = (set_id, serie, fr)
        if key in seen:  # deux versions du même nom : la cote est la médiane des versions, comme pour les autres produits
            seen[key]["cm"].append(pid)
            continue
        date = info[2] if info else ""
        row = {"id": "cm-" + str(pid), "name": fr, "type": code, "set": set_id, "serie": info[1] if info else serie,
               "release": date, "year": int(date[:4]) if date else 0, "cm": [pid], "en": name}
        if pid in IMG_OF:
            row["img"] = IMG_OF[pid]
        seen[key] = row
        rows.append(row)
    set_order = {k: v[2] for k, v in sets.items()}
    rows.sort(key=lambda r: (r["set"] == "", set_order.get(r["set"], ""), r["set"], r["serie"], ORDER.index(r["type"]), r["name"].startswith("Demi"), r["name"]))
    photos = gallery_images(rows)
    head = {"about": "Produits scellés d’avant Écarlate et Violet, produits par tools/sealed/archive.py (ne pas modifier à la main)."}
    OUT.write_text(json.dumps(head, ensure_ascii=False)[:-1] + ',\n"products": [\n'
                   + ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n]}\n", "utf-8")
    print(f"{photos} produits avec un visuel officiel")
    print(f"{len(rows)} produits, {len(unknown)} écartés faute d'être compris")
    for u in unknown:
        print("  ", *u)


if __name__ == "__main__":
    main()
