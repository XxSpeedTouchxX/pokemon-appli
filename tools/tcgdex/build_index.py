#!/usr/bin/env python3
"""
build_index.py : transforme la copie locale TCGdex (sortie de sync_tcgdex.py) en un catalogue
compact que la démo web charge en une fois : web/data/cards.json.

Aucune dépendance externe (Python 3.9+).

    python tools/tcgdex/build_index.py --src data/tcgdex --en data/tcgdex-en \
        --alt de=data/tcgdex-de --alt it=data/tcgdex-it --alt es=data/tcgdex-es --out web/data/cards.json
    python tools/tcgdex/build_index.py --src data/tcgdex --en data/tcgdex-en --list-en-only

Sources :
    --src  copie française complète (sync_tcgdex.py --lang fr)
    --en   copie anglaise, facultative (sync_tcgdex.py --lang en). Elle sert à :
           - ajouter les extensions sans version française dans TCGdex (cartes en anglais) ;
           - compléter les visuels absents en français ;
           - --list-en-only liste ces extensions, pour en télécharger le détail.
    --alt  autres versions (langue=dossier), facultatives : visuels de repli, après l'anglais.
           Même dessin officiel, texte dans une autre langue.
    --ptcg copie du dépôt PokemonTCG/pokemon-tcg-data, facultative : scans anglais (ptcg.py).

Ordre des visuels : scan TCGdex dans la langue de la carte ; sinon TCGdex anglais, allemand, italien,
espagnol ; sinon, en dernier recours, pokemontcg.io (service dont l'arrêt est prévu le 1er mars 2027).
Les correspondances pokemontcg.io validées sont gardées dans tools/tcgdex/ptcg_images.json : le jour où
le dépôt ne répond pas, ce fichier sert ; le jour où les images ne répondent plus, elles sont écartées.

Repli d'un visuel absent : même carte dans l'autre langue (même identifiant, ou même extension et même
numéro), sinon dans l'extension parente (« swsh9tg » TG01 → « swsh9 » TG01, « swsh12.5gg » GG01 →
« swsh12.5 » GG01, « swsh4.5sv » SV001 → « swsh4.5 » SV001).

Contenu de cards.json :
    sets      { set_id: [nom, série, date de sortie, logo, nombre officiel de cartes, langue des cartes] }
    fields    noms des colonnes de chaque carte
    cards     [[id, nom, set_id, numéro, rareté, image, cm, low, avg30, tcp, maj, avg7, avg1, langue, cmh, cmv, q, cmf,
                cmid, en], ...]
              cm    = tendance Cardmarket (€)      low = plus bas Cardmarket (€, prix demandé)
              avg30 = moyenne Cardmarket 30 jours  tcp = TCGplayer « market » (ventes), converti en €
              maj   = date de mise à jour des prix Cardmarket
              avg7, avg1 = moyennes Cardmarket 7 jours et 1 jour (tendance de la collection sur l'accueil)
              cm, low et les moyennes viennent d'un même groupe de prix Cardmarket (variante, voir cmv).
              langue = « en » pour une carte ajoutée à une extension française depuis la version anglaise
              (TCGdex, sinon pokemontcg.io : complete.py), vide sinon.
              cmh   = tendance de l'autre groupe de prix : reverse (carte qui a une version reverse), normale
                      (carte holo seulement, cote tirée du groupe holo), ou holo ; null s'il manque
              cmv   = groupe de prix de cm : « n » (champs normaux) ou « h » (champs « -holo ») ; null sans cm
              cmf   = 1 si les prix Cardmarket viennent des fichiers publics de Cardmarket (carte que TCGdex ne relie
                      pas à Cardmarket, cmfiles.py), 0 sinon
              q     = 1 si la cote est douteuse (plus bas < 5 % de la tendance, moyenne 1 jour et tendance à plus
                      de 3 fois d'écart, carte holo seulement cotée sans le groupe holo), 0 sinon
              cmid  = produit Cardmarket de la carte (idProduct, 2026-11-11) : celui de TCGdex, ou celui trouvé dans
                      les fichiers publics ; null s'il est inconnu ou douteux (même produit relié par TCGdex à plusieurs
                      cartes de l'extension, sans meilleur rapprochement). Lien direct de la fiche vers Cardmarket.
              en    = nom anglais de la carte (TCGdex), vide s'il est le même que le nom affiché ou inconnu
                      (2026-11-11 : recherche des ventes réussies eBay de la bonne carte)
              c30   = 1 si la cote retenue est la moyenne 30 jours (cote « à confirmer » trop haute, 2026-11-13)
              ed1   = 1 si la cote est celle du premier tirage (Édition 1 et sans ombre) : fiche « V2 » de Cardmarket du
                      Set de Base (2026-11-20, FIRST_PRINT) ; cmh est alors la tendance du tirage illimité, tcp vide
    img       préfixe commun des adresses d'images (CDN TCGdex) : image = img + chemin.
              Le chemin commence par la langue du visuel (fr/… ou en/…) ; « ptcg:set/numéro » pour
              pokemontcg.io.
    usdEur    taux appliqué aux prix TCGplayer (BCE du jour, sinon taux de secours)
    stats     contrôle : cartes, visuels dans la langue de la carte, visuels de repli par langue, sans visuel ;
              couverture des prix : cartes avec une cote Cardmarket (cardsCm), avec un prix (cardsPriced), cote
              tirée du groupe holo (cardsHolo), cote douteuse (cardsDoubt), extensions sans aucune cote Cardmarket
              (setsNoCm : {extension: cartes}), dont celles sorties depuis moins de 90 jours (setsPriceSoon :
              « cote à venir »)

Garde-fous (2026-10-11) : comparé au catalogue publié la veille (--out), l'index n'est pas écrit si les cartes
baissent de plus de 2 %, si une extension disparaît, si les cotes Cardmarket baissent de plus de 5 %, ou si les
compléments anglais et visuels de repli chutent (cardsEn, imgAlt : avertissement à −10 %, échec à −25 % ; imgNone :
avertissement à +10 %, échec à +25 %). --force accepte un changement vérifié à la main.
    rarities  nombre de cartes par rareté (contrôle)
"""
import argparse
import json
import math
import re
import sys
import time
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

from ptcg import PTCG_IMG, SDX_IMG, PtcgData, compact_image, fold, norm_number, sdx_image, sdx_probe_path  # visuels anglais de dernier recours (pokemontcg.io)
from complete import en_extra, numbering_confirmed, ptcg_extra, ptcg_prices  # cartes manquantes en français (version anglaise, pokemontcg.io)
import cmfiles  # prix Cardmarket des cartes que TCGdex ne relie pas (fichiers publics Cardmarket, 2026-10-18)

PTCG_CACHE = Path(__file__).with_name("ptcg_images.json")

ASSETS = "https://assets.tcgdex.net/"
ECB = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml"
FALLBACK_USD_EUR = 0.86  # taux de secours si la BCE ne répond pas
SKIP_SERIES = {"tcgp"}  # Pokémon TCG Pocket : cartes numériques, hors collection physique
FIELDS = ["id", "name", "set", "num", "rarity", "img", "cm", "low", "avg30", "tcp", "upd", "avg7", "avg1", "lang", "cmh", "cmv", "q", "cmf",
          "cmid", "en", "c30", "ed1", "est"]  # est : 2027-01-01, prix estimé d'une carte sans prix Cardmarket (tools/cardmarket/estimate.py)
# Premier tirage (2026-11-20, porteur : « refais une passe sur tous les prix de la première édition… Dracaufeu première
# édition est beaucoup plus haut en prix ») : les visuels du Set de Base portent tous le tampon « Édition 1 » depuis le
# 2026-11-20 ; la cote suit. Cardmarket a ajouté le 24 mai 2022 une fiche « V2 » par carte (tirage sans ombre et
# Édition 1, toutes langues) à côté de la fiche d'origine (tirage illimité). {extension TCGdex: jour d'ajout des fiches}.
FIRST_PRINT = {"base1": "2022-05-24"}
# Cote « à confirmer » plus de 3 fois au-dessus du prix TCGplayer : cote = moyenne 30 jours de Cardmarket (c30 = 1).
C30_RATIO = 3.0
Q_MIN_TREND = 1.0  # en dessous de 1 €, l'écart entre plus bas et tendance ne dit rien : pas de « cote douteuse »
SOON_DAYS = 90  # extension récente sans cote Cardmarket : « cote à venir »
# Prix TCGplayer (tcp) : plus dans la cote depuis le 2026-10-18 (porteur), seulement un repère. Les tirages illimités
# passent avant la 1re édition (2026-11-01) : le repère d'une carte WotC est celui de la carte courante.
TCP_VARIANTS = ["normal", "holofoil", "reverse-holofoil", "unlimited-holofoil", "unlimited", "1st-edition-holofoil", "1st-edition"]
# Repère d'une carte holo seulement : holo illimitée, jamais la 1re édition ni la reverse.
TCP_HOLO_REF = ["holofoil", "unlimited-holofoil"]
GROUP_GAP = 2.0  # deux groupes de prix Cardmarket à plus de 2 fois d'écart : le repère TCGplayer départage
# Cartes « ex » de l'époque EX (2003-2007 : Dracolosse ex δ, Rayquaza ex δ…), 2026-11-13 (porteur : « le Dracolosse
# d'Île des Dragons est à 27 € alors que les ventes réussies eBay sont vers 400 € »). Elles n'existent jamais en reverse :
# chez Cardmarket, la carte est dans le groupe normal ; le groupe « -holo » ne contient que des annonces mal rangées
# (Dracolosse ex δ : 31,89 € contre 184,72 € pour le groupe normal). Les 117 autres « ex » de l'époque, que TCGdex ne
# dit pas « holo seulement », étaient déjà cotés sur le groupe normal. Groupe normal sous 1 € : vide, groupe holo gardé.
EX_ERA_SET = re.compile(r"^(ex\d+|exu|pop\d+|np|tk-ex-)")
EX_CARD = re.compile(r"(?<![\w-])ex(?![\w-])")  # « Dracolosse ex δ », pas « Dracaufeu-ex » (Écarlate et Violet)
EX_MIN_NORMAL = 1.0
CM_LINKS = json.loads(Path(__file__).with_name("cm-links.json").read_text("utf-8"))  # {carte: produit Cardmarket}
EX_SWITCHED = []  # cartes « ex » de l'époque EX passées au groupe normal, pour le relevé du jour


def ex_era_ex(card):
    """Carte « ex » de l'époque EX (jamais en reverse) : son prix Cardmarket est le groupe normal."""
    cid = str(card.get("id") or "")
    sid = str((card.get("set") or {}).get("id") or (cid.rsplit("-", 1)[0] if "-" in cid else ""))
    return bool(EX_ERA_SET.match(sid)) and bool(EX_CARD.search(str(card.get("name") or "")))
# Raretés des cartes en anglais, dites comme dans le catalogue français.
RARITY_FR = {
    "common": "Commune", "uncommon": "Peu Commune", "rare": "Rare", "rare holo": "Rare Holo", "holo rare": "Holo Rare",
    "promo": "Promo", "none": "Sans Rareté", "ultra rare": "Ultra Rare", "rare ultra": "Ultra Rare", "double rare": "Double rare",
    "illustration rare": "Illustration rare", "special illustration rare": "Illustration spéciale rare",
    "hyper rare": "Hyper rare", "mega hyper rare": "Méga Hyper Rare", "shiny rare": "Shiny rare",
    "shiny ultra rare": "Chromatique ultra rare", "radiant rare": "Radieux Rare", "legend": "LÉGENDE", "rare prime": "Rare Prime",
    "classic collection": "Collection Classique", "black white rare": "Rare Noir Blanc", "crown": "Couronne",
    "rare holo v": "Holo Rare V", "rare holo vmax": "Holo Rare VMAX", "rare holo vstar": "Holo Rare VSTAR",
    "rare holo lv.x": "Rare Holo LV.X", "rare secret": "Rare Secrète", "secret rare": "Rare Secrète",
}


def usd_eur():
    """Taux USD → EUR publié par la BCE (1 / cours EUR-USD). Retourne (taux, date, source)."""
    try:
        req = Request(ECB, headers={"User-Agent": "PKM-App-index/1.0"})
        with urlopen(req, timeout=20) as resp:
            root = ET.fromstring(resp.read())
        for el in root.iter():
            if el.get("currency") == "USD":
                day = next((e.get("time") for e in root.iter() if e.get("time")), None)
                return round(1 / float(el.get("rate")), 5), day, "BCE"
    except Exception as e:  # noqa: BLE001
        print(f"BCE indisponible ({e}) : taux de secours {FALLBACK_USD_EUR}")
    return FALLBACK_USD_EUR, None, "secours"


def num(v):
    return round(float(v), 2) if isinstance(v, (int, float)) and v > 0 else None


def first(d, *keys):
    for k in keys:
        x = num(d.get(k))
        if x is not None:
            return x
    return None


def doubtful(trend, low, avg1):
    """Cote douteuse : plus bas sous 5 % de la tendance, ou moyenne 1 jour à plus de 3 fois d'écart de la tendance."""
    if trend is None or trend < Q_MIN_TREND:
        return False
    return (low is not None and low < 0.05 * trend) or (avg1 is not None and (avg1 > 3 * trend or 3 * avg1 < trend))


def sold_price(tp, rate):
    """Prix TCGplayer affiché (en €) : « Market Price » du tirage principal, calculé sur de vraies ventes. Sans lui, None : le
    « mid » n'est que le prix demandé par les vendeurs (2027-01-01, porteur : Charizard Skyridge ecard3-146, une seule
    annonce à 10 000 $), et le prix d'un autre tirage (reverse…) n'est pas celui de la carte."""
    for v in TCP_VARIANTS + [k for k in tp if k not in TCP_VARIANTS]:
        row = tp.get(v)
        if isinstance(row, dict) and first(row, "marketPrice", "midPrice") is not None:
            usd = num(row.get("marketPrice"))
            return round(usd * rate, 2) if usd else None
    return None


def holo_ref(tp, rate):
    """Prix TCGplayer (en €) de la holo illimitée, repère pour choisir le groupe de prix Cardmarket ; None sinon."""
    for v in TCP_HOLO_REF:
        row = tp.get(v)
        if isinstance(row, dict):
            usd = first(row, "marketPrice", "midPrice")
            if usd is not None and usd > 0:
                return usd * rate
    return None


def prices(card, rate):
    """(cm, low, avg30, tcp, maj, avg7, avg1, cmh, cmv, q) d'une carte TCGdex.
    Cardmarket donne deux groupes de prix : champs normaux (trend, low…) et champs « -holo » (trend-holo…).
    - Carte holo seulement (variants : ni normale ni reverse ; ex. Rayquaza ☆ ex8-107) : le groupe holo est le
      sien, le groupe normal est un autre produit mal rangé : cote tirée du groupe holo.
      Sauf (2026-11-01, Dracaufeu du Set de Base absent de « Les plus chères ») quand les deux groupes s'écartent de
      plus de 2 fois et que le prix TCGplayer de la holo illimitée est nettement plus proche du groupe normal :
      Dracaufeu base1-4, groupe holo 123,63 €, groupe normal 497,57 €, TCGplayer 854,50 € → groupe normal. Le prix
      TCGplayer ne sert qu'à choisir le groupe Cardmarket : la cote reste 100 % Cardmarket.
    - Carte « ex » de l'époque EX (2026-11-13), avant tout repère TCGplayer : groupe normal, la carte n'existant pas en
      reverse (Dracolosse ex δ ex15-91 : groupe normal 184,72 €, groupe holo 31,89 € ; Mew ex ex12-88 : TCGplayer à 1,25 $).
    - Carte avec une version reverse : « -holo » est le prix de la reverse ; cote du groupe normal, reverse à part (cmh).
    - Sinon : groupe normal s'il a une tendance, sinon groupe holo."""
    pr = card.get("pricing") or {}
    cm = pr.get("cardmarket") or {}
    tp = pr.get("tcgplayer") or {}
    tcp = sold_price(tp, rate)
    upd = str(cm.get("updated") or "")[:10] or None
    variants = card.get("variants") or {}
    has_n, has_h = num(cm.get("trend")) is not None, num(cm.get("trend-holo")) is not None
    holo_only = bool(variants.get("holo")) and not variants.get("normal") and not variants.get("reverse")
    if holo_only:
        sfx = "-holo" if has_h else ""
        ref = holo_ref(tp, rate)
        if has_n and has_h and ex_era_ex(card):
            # Avant l'arbitrage TCGplayer (2026-11-13, calcul du jour : Mew ex ex12-88 gardait 52,87 € à cause d'un prix
            # TCGplayer de 1,25 $) : la carte n'existant pas en reverse, son groupe « -holo » n'est jamais le sien.
            # Sans écart minimal entre les deux groupes (2026-11-13, 2ᵉ passage : Drattak ex 33,63 € en holo, 63,31 € en
            # normal, gardé sur le holo à cause d'un écart sous 2 fois) ; seul garde-fou : groupe normal d'au moins 1 €.
            tn, th = num(cm.get("trend")), num(cm.get("trend-holo"))
            if tn >= EX_MIN_NORMAL:
                sfx = ""
                EX_SWITCHED.append(f"{card.get('id')} {th}→{tn}")
        elif has_n and has_h and ref:
            tn, th = num(cm.get("trend")), num(cm.get("trend-holo"))
            if max(tn, th) >= GROUP_GAP * min(tn, th) and abs(math.log(tn / ref)) < abs(math.log(th / ref)):
                sfx = ""
    else:
        sfx = "" if has_n or not has_h else "-holo"
    trend, low, avg30, avg7, avg1 = (num(cm.get(k + sfx)) for k in ("trend", "low", "avg30", "avg7", "avg1"))
    cmh = num(cm.get("trend" + ("" if sfx else "-holo")))
    cmv = None if trend is None else ("h" if sfx else "n")
    # Carte holo seulement sans groupe « -holo » : le groupe normal est alors son prix (vieilles holos), pas un doute.
    q = 1 if doubtful(trend, low, avg1) else 0
    return (trend, low, avg30, tcp, upd, avg7, avg1, cmh, cmv, q)


def row(cid, name, sid, local, rarity, img, p, lang="", cmid=None, en=None):
    """Ligne du catalogue dans l'ordre de FIELDS ; p : prix au format de prices() ; cmid : produit Cardmarket ;
    en : nom anglais (gardé seulement s'il diffère du nom affiché)."""
    return [cid, name, sid, local, rarity, img, *p[:7], lang, *p[7:], 0, cmid, en if en and en != name else "", 0, 0, None]


def ptcg_row_prices(card, rate):
    """Prix pokemontcg.io (complete.ptcg_prices) complétés au format de prices() : un seul groupe de prix."""
    p = ptcg_prices(card, rate)
    return (*p, None, None if p[0] is None else "n", 1 if doubtful(p[0], p[1], p[6]) else 0)


def short_img(url):
    if not url:
        return ""
    return url[len(ASSETS):] if url.startswith(ASSETS) else url


def load(path):
    try:
        return json.loads(path.read_text("utf-8")) if path.exists() and path.stat().st_size > 0 else None
    except ValueError:
        return None


def safe_name(value):  # même règle que sync_tcgdex.py
    return str(value).replace("/", "_").replace("\\", "_").replace(" ", "_")


def read_sets(root):
    """Détail des extensions d'une copie TCGdex, sans TCG Pocket : { set_id: détail }."""
    out = {}
    if not root or not (root / "sets").is_dir():
        return out
    for sf in sorted((root / "sets").glob("*.json")):
        s = load(sf)
        if s and (s.get("serie") or {}).get("id") not in SKIP_SERIES:
            out[s["id"]] = s
    return out


def norm_local(n):
    """Numéro comparable d'une langue à l'autre : SV001 = SV1, TG01 = TG1, 001 = 1."""
    return re.sub(r"(^|\D)0+(?=\d)", r"\1", str(n)).upper()


def parent_set(sid):
    """Extension parente d'une sous-extension (galerie de dresseurs, galerie, coffre) : swsh9tg → swsh9."""
    m = re.match(r"^(.+?)(tg|gg|sv)$", sid)
    return m.group(1) if m else None


class Fallback:
    """Visuels et logos d'une autre langue, cherchés par identifiant puis par (extension, numéro)."""

    def __init__(self, lang, sets):
        self.lang, self.sets, self.by_id, self.by_local, self.names = lang, sets, {}, {}, {}
        for sid, s in sets.items():
            for b in s.get("cards") or []:
                self.names[b["id"]] = b.get("name")
                if b.get("image"):
                    self.by_id[b["id"]] = b["image"]
                    self.by_local[(sid, norm_local(b.get("localId", "")))] = b["image"]

    def image(self, cid, sid, local):
        key = norm_local(local)
        return (self.by_id.get(cid) or self.by_local.get((sid, key))
                or (parent_set(sid) and self.by_local.get((parent_set(sid), key))))

    def logo(self, sid):
        for k in (sid, parent_set(sid)):
            if k and (self.sets.get(k) or {}).get("logo"):
                return self.sets[k]["logo"]
        return None


def art_key(c):
    """Signature de l'illustration d'une carte (2026-11-01, « il y a encore des cartes sans visuel ») : même nom,
    même illustrateur, mêmes PV et mêmes attaques, talents ou effet. Deux cartes qui la partagent sont la même
    carte réimprimée (kits du dresseur, McDonald's, promos tamponnées…), donc le même dessin. None si la carte
    n'en dit pas assez (pas d'illustrateur, Énergie de base…)."""
    artist, name = fold(c.get("illustrator")), fold(c.get("name"))
    if not artist or not name:
        return None
    attacks = tuple(fold(a.get("name")) for a in c.get("attacks") or [] if isinstance(a, dict))
    abilities = tuple(fold(a.get("name")) for a in c.get("abilities") or [] if isinstance(a, dict))
    effect = fold(c.get("effect"))
    if not (attacks or abilities or effect):
        return None
    return (name, artist, str(c.get("hp") or ""), attacks, abilities, effect)


def reprint_images(known, pending):
    """Visuels des cartes encore sans visuel, pris sur une réimpression du même dessin.
    known : [(clé, image, id)] des cartes illustrées, dans l'ordre de préférence ; pending : [(clé, id)].
    Renvoie {id sans visuel: (image, id de la carte d'origine)}."""
    first = {}
    for key, img, cid in known:
        if key and img:
            first.setdefault(key, (img, cid))
    return {cid: first[key] for key, cid in pending if key and key in first and first[key][1] != cid}


# Énergies de base : nom (français ou anglais, plié par fold) → type (2026-11-15).
ENERGY_TYPES = {"plante": "grass", "grass": "grass", "feu": "fire", "fire": "fire", "eau": "water", "water": "water",
                "electrique": "lightning", "electrik": "lightning", "lightning": "lightning", "psy": "psychic",
                "psychic": "psychic", "combat": "fighting", "fighting": "fighting", "obscurite": "darkness",
                "darkness": "darkness", "metal": "metal", "fee": "fairy", "fairy": "fairy"}
# Kits du dresseur rattachés à leur époque (série TCGdex) : leurs Énergies de base sont celles de l'époque.
KIT_ERA = {"ex": "ex", "dp": "dp", "hs": "hgss", "bw": "bw", "xy": "xy", "sm": "sm"}


def basic_energy(name):
    """Type d'une Énergie de base d'après son nom (« Énergie Eau », « Basic Water Energy »…), sinon None."""
    m = re.fullmatch(r"(?:basic )?(\w+) energy|energie (\w+)(?: de base)?", fold(name))
    return ENERGY_TYPES.get(m.group(1) or m.group(2)) if m else None


def era_of(sid, serie_id):
    """Époque d'une extension : sa série TCGdex, ou celle d'un kit du dresseur (tk-hs-r → hgss)."""
    m = re.match(r"^tk-([a-z]+)-", sid or "")
    return KIT_ERA.get(m.group(1), serie_id) if m else serie_id


def loose_key(c, era):
    """Signature plus large du dessin (2026-11-15, porteur : « refais une passe sur tous les visuels manquants »), pour
    les réimpressions qu'art_key ne relie pas (noms d'attaques non traduits, effet absent des kits du dresseur) :
    - Pokémon : numéros de Pokédex, illustrateur, PV et dégâts des attaques (les mêmes dans toutes les langues) ;
    - Dresseur : nom et illustrateur ;
    - Énergie de base : type et époque.
    None si la carte n'en dit pas assez."""
    energy = basic_energy(c.get("name"))
    if energy:
        return ("energy", energy, era or "")
    cat, artist = fold(c.get("category")), fold(c.get("illustrator"))
    if not artist:
        return None
    if cat == "pokemon" and c.get("dexId") and c.get("hp"):
        dmg = tuple(str(a.get("damage") or "") for a in c.get("attacks") or [] if isinstance(a, dict))
        return ("pokemon", tuple(sorted(c["dexId"])), artist, str(c["hp"]), dmg)
    if cat in ("trainer", "dresseur"):
        return ("trainer", fold(c.get("name")), artist)
    return None


def loose_images(known, pending):
    """Visuels des cartes encore sans visuel par la signature large (loose_key). known : [(clé, image, id, extension,
    jour)] des cartes illustrées ; pending : [(clé, id, extension, jour)]. La même extension passe d'abord, puis la date
    de sortie la plus proche (une réimpression suit de près l'originale). Les Énergies de base ne sont reprises que
    pour les kits du dresseur (une même époque a parfois plusieurs dessins d'Énergie : Écarlate et Violet).
    Renvoie {id sans visuel: (image, id de la carte d'origine)}."""
    by_key = {}
    for key, img, cid, sid, day in known:
        if key and img:
            by_key.setdefault(key, []).append((img, cid, sid, day))
    out = {}
    for key, cid, sid, day in pending:
        cands = [x for x in by_key.get(key) or [] if x[1] != cid] if key else []
        if not cands or (key[0] == "energy" and not str(sid).startswith("tk-")):
            continue
        dist = lambda x: (x[2] != sid, abs(day_num(x[3]) - day_num(day)), x[1])
        img, origin = min(cands, key=dist)[:2]
        out[cid] = (img, origin)
    return out


def day_num(day):
    """Jour (AAAA-MM-JJ) en nombre, pour comparer des dates de sortie ; très loin si la date manque."""
    try:
        return date.fromisoformat(str(day)[:10]).toordinal()
    except ValueError:
        return 10 ** 7


def image_url(path):
    """Adresse d'un visuel « ptcg: » (pokemontcg.io) ou « sdx: » (Scrydex, hébergeur des nouveaux visuels de pokemontcg.io)."""
    return SDX_IMG + path[len("sdx:"):] + "/small" if path.startswith("sdx:") else PTCG_IMG + path[len("ptcg:"):] + ".png"


def probe_image(path, quiet=False):
    url = image_url(path)
    try:
        with urlopen(Request(url, method="HEAD", headers={"User-Agent": "PKM-App-index/1.0"}), timeout=20) as resp:
            if resp.status == 200 and (resp.headers.get("Content-Type") or "").startswith("image/"):
                return True
            if not quiet:
                print(f"pokemontcg.io : {url} → {resp.status} {resp.headers.get('Content-Type')}")
    except Exception as e:  # noqa: BLE001
        if not quiet:
            print(f"pokemontcg.io ne répond pas pour {url} ({e}).")
    return False


def image_sig(path):
    """Signature de l'image servie à une adresse (2026-11-15) : None si pas d'image, sinon (adresse finale si
    redirection, ETag, taille, date de modification). L'adresse demandée n'en fait pas partie : deux numéros qui
    servent la même image d'attente ont la même signature."""
    url = image_url(path)
    try:
        with urlopen(Request(url, method="HEAD", headers={"User-Agent": "PKM-App-index/1.0"}), timeout=20) as resp:
            if resp.status == 200 and (resp.headers.get("Content-Type") or "").startswith("image/"):
                h = resp.headers
                return ("" if resp.geturl() == url else resp.geturl(), h.get("ETag") or "", h.get("Content-Length") or "",
                        h.get("Last-Modified") or "")
    except Exception:  # noqa: BLE001
        pass
    return None


def sdx_lookup(paths, sig=None, workers=8):
    """Chemins « sdx: » (ptcg.sdx_probe_path) auxquels Scrydex répond par une vraie image de carte (2026-11-15).
    Scrydex sert une image d'attente pour un numéro inconnu : par extension, deux numéros impossibles donnent sa
    signature (image_sig) ; une carte n'est gardée que si son image en diffère. Si les deux numéros impossibles ne
    donnent pas la même signature (rien pour reconnaître l'image d'attente), l'extension est laissée de côté.
    Trois cartes témoins d'abord ; toutes les cartes seulement si l'une d'elles a une vraie image.
    Renvoie l'ensemble des chemins gardés et un résumé par extension."""
    from concurrent.futures import ThreadPoolExecutor
    sig = sig or image_sig
    by_set = {}
    for p in sorted(set(paths)):
        by_set.setdefault(p[len("sdx:"):].rsplit("-", 1)[0], []).append(p)
    ok, report = set(), []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for ext, group in sorted(by_set.items()):
            fake = list(pool.map(sig, [f"sdx:{ext}-99999", f"sdx:{ext}-99998"]))
            if fake[0] != fake[1] or (fake[0] and not any(fake[0][1:3])):
                report.append(f"{ext} image d'attente non reconnaissable ({fake[0]} / {fake[1]}), ignorée")
                continue
            real = lambda got: got is not None and got != fake[0]
            witnesses = list(dict.fromkeys([group[0], group[len(group) // 2], group[-1]]))
            if not any(real(g) for g in pool.map(sig, witnesses)):
                report.append(f"{ext} 0/{len(group)}")
                continue
            found = [p for p, g in zip(group, pool.map(sig, group)) if real(g)]
            ok.update(found)
            report.append(f"{ext} {len(found)}/{len(group)} (attente : {fake[0]})")
    return ok, report

def ptcg_alive(paths, tries=3, pause=30):
    """L'hébergeur d'images de pokemontcg.io répond-il encore (vraie image, pas une page d'erreur) ?
    Vrai dès qu'une image répond ; faux après `tries` essais sur des images différentes, espacés de `pause` s."""
    paths = sorted(set(paths))
    if not paths:
        return True
    picks = []
    for p in (paths[0], paths[len(paths) // 2], paths[-1]) + tuple(paths):
        if p not in picks:
            picks.append(p)
    picks = (picks * tries)[:tries]
    for k, path in enumerate(picks):
        if k:
            time.sleep(pause)
        if probe_image(path):
            return True
    return False


def coverage(cards, sets, today=None):
    """Couverture des prix par extension (E, 2026-10-11) : extensions sans aucune cote Cardmarket, et parmi elles
    celles sorties depuis moins de SOON_DAYS jours (« cote à venir »). Aucune cote n'est inventée."""
    f = {k: i for i, k in enumerate(FIELDS)}
    total, with_cm = {}, {}
    for c in cards:
        total[c[f["set"]]] = total.get(c[f["set"]], 0) + 1
        with_cm[c[f["set"]]] = with_cm.get(c[f["set"]], 0) + (c[f["cm"]] is not None)
    no_cm = {sid: n for sid, n in total.items() if not with_cm[sid]}
    limit = ((today or datetime.now(timezone.utc).date()) - timedelta(SOON_DAYS)).isoformat()
    soon = sorted(sid for sid in no_cm if (sets.get(sid) or ["", "", ""])[2] >= limit)
    return {"cardsCm": sum(with_cm.values()),
            "cardsPriced": sum(1 for c in cards if c[f["cm"]] is not None or c[f["tcp"]] is not None),
            "cardsHolo": sum(1 for c in cards if c[f["cmv"]] == "h"),
            "cardsDoubt": sum(1 for c in cards if c[f["q"]]),
            "setsNoCm": dict(sorted(no_cm.items(), key=lambda kv: (-kv[1], kv[0]))), "setsPriceSoon": soon}


VERIFY_RATIO = 3
PREV_DAYS = 7  # prix des fichiers Cardmarket de la veille gardés au plus 7 jours (fill_cardmarket)


def fill_cardmarket(cards, sets, en_names, cm_ids, files, prev=None, en_fetch=cmfiles.en_names, links_table=None):
    """Cartes sans aucun prix Cardmarket dans TCGdex : prix des fichiers publics de Cardmarket (cmfiles.py), cmf = 1.
    Le rapprochement porte sur toutes les cartes de l'extension (noms anglais, ordre TCGdex) ; seules les cartes sans
    prix reçoivent celui du produit trouvé. Sans fichiers Cardmarket ce jour-là, les prix de la veille sont repris.
    Écrit aussi le produit Cardmarket de chaque carte (cmid) et son nom anglais s'il manquait (en).
    Retourne (cartes complétées, rapport par extension)."""
    f = {k: i for i, k in enumerate(FIELDS)}
    no_cm = lambda c: all(c[f[k]] is None for k in ("cm", "avg30", "avg7"))
    by_set = {}
    for c in cards:
        by_set.setdefault(c[f["set"]], []).append(c)
    # Extensions TCGdex rangées par Cardmarket dans une même extension (30ᵉ Anniversaire et sa Collection Classique,
    # Destinées Occultes et son Coffre Étincelant) : rapprochées ensemble, dans l'ordre des extensions puis des numéros,
    # pour que les 31 Pikachu ou les 2 Lugia retrouvent autant de produits.
    groups = {}
    for sid in sorted(by_set):
        key = tuple(cmfiles.EXPANSIONS[sid]) if sid in cmfiles.EXPANSIONS else cmfiles.PARENT.get(sid, sid)
        groups.setdefault(key, []).append(sid)
    n, report, shared_fixed = 0, [], []
    for sids in groups.values():
        sids = sorted(sids, key=lambda x: x in cmfiles.PARENT)  # extension parente d'abord (sm115 avant sma)
        sid = "+".join(sids)
        rows = [c for s in sids for c in sorted(by_set[s], key=lambda c: natural(c[f["num"]]))]
        # 30ᵉ Anniversaire (table EXPANSIONS) : toujours rapproché, même quand TCGdex donne un prix, car TCGdex y relie des
        # réimpressions au mauvais produit (Palkia LV.X de la Collection Classique au Palkia du set principal, 2026-11-08).
        fixed_set = sids[0] in cmfiles.EXPANSIONS
        # Produit relié par TCGdex à plusieurs cartes de l'extension (2026-11-11 : 263 cartes de 20 € et plus que l'app
        # ne cotait pas, « cote à confirmer » ; Dracaufeu d'Expedition 6, 39 et 40 à 554 €, Groudon illustration rare de
        # Règne Delta au prix du Groudon commun) : liens douteux, ces cartes sont rapprochées par leur nom comme celles
        # sans prix ; une carte qui retrouve son produit garde le prix de TCGdex.
        links = Counter(cm_ids[c[f["id"]]] for c in rows if c[f["id"]] in cm_ids)
        shared = {c[f["id"]] for c in rows if links.get(cm_ids.get(c[f["id"]]), 0) > 1}
        for c in rows:
            if c[f["id"]] in shared:
                c[f["cmid"]] = None  # pas de lien direct vers un produit douteux (rétabli s'il est retrouvé par le nom)
        if not files or not (fixed_set or shared or any(no_cm(c) for c in rows)):
            continue
        english = lambda c: (sets.get(c[f["set"]]) or [""] * 6)[5] == "en"
        names = {c[f["id"]]: en_names.get(c[f["id"]]) or (c[f["name"]] if english(c) or c[f["lang"]] == "en" else None) for c in rows}
        known = [cm_ids[c[f["id"]]] for c in rows if c[f["id"]] in cm_ids]
        if not known and sids[0] not in cmfiles.EXPANSIONS and sum(1 for v in names.values() if v) < len(rows) / 2:
            continue  # ni carte reliée, ni table, ni noms anglais : rien à rapprocher
        for s in sids:
            mine = [c[f["id"]] for c in by_set[s]]
            if sum(1 for k in mine if names.get(k)) < len(mine) / 2:
                names.update({k: v for k, v in en_fetch(s).items() if k in names and v})
        for c in rows:  # nom anglais chargé pour le rapprochement : gardé pour la recherche eBay de la carte
            en = names.get(c[f["id"]])
            if en and not c[f["en"]] and en != c[f["name"]]:
                c[f["en"]] = en
        exps = files.expansions_for(sids[0], known, [names.get(c[f["id"]]) for c in rows])
        if not exps:
            continue
        trusted = {} if fixed_set else {c[f["id"]]: cm_ids[c[f["id"]]] for c in rows
                                        if c[f["id"]] in cm_ids and c[f["id"]] not in shared}
        found = files.match([(c[f["id"]], names.get(c[f["id"]])) for c in rows], exps, trusted)
        got = 0
        for c in rows:
            cid = c[f["id"]]
            wrong = (fixed_set or cid in shared) and cid in cm_ids and cid in found and cm_ids[cid] != found[cid]
            if cid in found and (no_cm(c) or wrong or cid in shared):
                c[f["cmid"]] = found[cid]  # produit Cardmarket connu, même sans prix ce jour-là
            p = files.prices(found[cid]) if (no_cm(c) or wrong) and cid in found else None
            if not p:
                continue
            trend, low, avg30, avg7, avg1, other, grp = p
            c[f["cm"]], c[f["low"]], c[f["avg30"]], c[f["avg7"]], c[f["avg1"]] = trend, low, avg30, avg7, avg1
            c[f["cmh"]], c[f["cmv"]], c[f["upd"]], c[f["cmf"]] = other, grp, files.created, 1
            c[f["q"]] = 1 if doubtful(trend, low, avg1) else 0
            got += 1
            if cid in shared:
                shared_fixed.append(cid)
        n += got
        report.append(f"{sid} {got}/{sum(1 for c in rows if no_cm(c) or c[f['cmf']] == 1 or c[f['id']] in shared)}")
    if shared_fixed:
        report.append(f"liens TCGdex partagés corrigés {len(shared_fixed)} : " + ", ".join(shared_fixed[:30])
                      + (" …" if len(shared_fixed) > 30 else ""))
    # Cartes reliées à la main (2027-01-01, porteur : « corrige-moi toutes les cartes qui n'ont pas de prix ») : promos DP et
    # NB, Zarbi, M-Pokémon-EX, kits XY, versions « a »… relevé vérifié par les attaques (cm-links.json) ; prend la place d'un
    # lien TCGdex partagé entre plusieurs cartes.
    if files:
        got = 0
        for c in cards:
            idp = (CM_LINKS if links_table is None else links_table).get(c[f["id"]])
            if idp not in files.prod or (c[f["cmid"]] == idp and not no_cm(c)):
                continue
            c[f["cmid"]] = idp
            p = files.prices(idp)
            if p:
                c[f["cm"]], c[f["low"]], c[f["avg30"]], c[f["avg7"]], c[f["avg1"]], c[f["cmh"]], c[f["cmv"]] = p
                c[f["upd"]], c[f["cmf"]], c[f["q"]] = files.created, 1, 1 if doubtful(p[0], p[1], p[4]) else 0
                got += 1
        n += got
        if got:
            report.append(f"reliées à la main {got}")
    # Vérification des cotes TCGdex (2026-11-01, porteur : « Rayquaza ☆ coûte très cher et n'est qu'à 500 € ») :
    # Cardmarket affichait 6 985 € de tendance, TCGdex 505 €. Chaque carte reliée par TCGdex est comparée aux fichiers
    # publics de Cardmarket : produit au nom d'une autre carte (relink) ou cote du même groupe écartée de plus de
    # VERIFY_RATIO fois → prix des fichiers Cardmarket (cmf = 1). La cote reste 100 % Cardmarket.
    if files:
        fixed = []
        for c in cards:
            cid = c[f["id"]]
            if c[f["cmf"]] == 1 or cid not in cm_ids or no_cm(c):
                continue
            english = (sets.get(c[f["set"]]) or [""] * 6)[5] == "en" or c[f["lang"]] == "en"
            en = en_names.get(cid) or c[f["en"]] or (c[f["name"]] if english else None)
            idp = files.relink(cm_ids[cid], en)
            if idp is None:
                continue
            # Autre produit : ses prix au choix habituel (groupe normal s'il a une tendance) ; le groupe holo choisi pour
            # le produit de TCGdex n'a plus de sens (Rayquaza ☆ : 6 985,88 € en normal, 3 312,82 € en holo).
            moved = idp != cm_ids[cid]
            if moved:
                c[f["cmid"]] = idp
            full = files.prices(idp) if moved else None
            grp = full[6] if full else (c[f["cmv"]] or "n")
            p = full[:5] if full else (None if moved else files.group(idp, grp))
            if not p:
                continue
            # Écart jugé sur la cote de l'app (médiane de la tendance et des moyennes 7 et 30 jours), pas sur la tendance
            # seule, trop instable (Lugia de Neo Genesis : tendance 348 → 1 329 €, médiane 461 → 914 €).
            mid = lambda v: sorted(x for x in v if x)[len([x for x in v if x]) // 2] if any(v) else None
            ours = mid([c[f["cm"]], c[f["avg30"]], c[f["avg7"]]])
            theirs = mid([p[0], p[2], p[3]])
            if idp == cm_ids[cid] and not (ours and theirs and max(ours, theirs) >= 5 and max(ours, theirs) > VERIFY_RATIO * min(ours, theirs)):
                continue
            c[f["cm"]], c[f["low"]], c[f["avg30"]], c[f["avg7"]], c[f["avg1"]] = p
            c[f["cmv"]], c[f["upd"]], c[f["cmf"]] = grp, files.created, 1
            c[f["q"]] = 1 if doubtful(p[0], p[1], p[4]) else 0
            fixed.append(f"{cid} {ours}→{p[0]}" + (" (autre produit)" if idp != cm_ids[cid] else ""))
        n += len(fixed)
        if fixed:
            report.append(f"cotes TCGdex corrigées {len(fixed)} : " + ", ".join(fixed[:30]) + (" …" if len(fixed) > 30 else ""))
    # Repli : prix des fichiers Cardmarket de la veille pour les cartes restées sans prix.
    if prev and prev.get("cards") and "cmf" in (prev.get("fields") or []):
        pf = {k: i for i, k in enumerate(prev["fields"])}
        # Pas plus de PREV_DAYS jours : le Palkia de la Collection Classique gardait ainsi le prix d'un autre Palkia,
        # repris jour après jour depuis le 17 octobre (2026-11-08).
        today = (files.created if files else None) or date.today().isoformat()
        fresh = lambda u: bool(u) and (date.fromisoformat(today[:10]) - date.fromisoformat(str(u)[:10])).days <= PREV_DAYS
        old = {c[pf["id"]]: c for c in prev["cards"] if c[pf["cmf"]] == 1 and fresh(c[pf["upd"]])}
        kept = 0
        for c in cards:
            o = old.get(c[f["id"]])
            if o and (no_cm(c) or (not files and c[f["id"]] in cm_ids)):
                for k in ("cm", "low", "avg30", "avg7", "avg1", "cmh", "cmv", "upd", "q", "cmf", "cmid"):
                    if k in pf:
                        c[f[k]] = o[pf[k]]
                kept += 1
        if kept:
            report.append(f"repris de la veille {kept}")
            n += kept
    return n, report


def first_edition(cards, files, prev=None):
    """Cote du premier tirage pour les extensions de FIRST_PRINT (Set de Base) : prix de la fiche « V2 » de Cardmarket
    (Édition 1 et sans ombre), ed1 = 1. La tendance du tirage illimité passe dans cmh (affichée à côté dans la fiche),
    le prix TCGplayer (tirage illimité, aucun prix « 1st edition » pour ce set chez TCGdex) est retiré pour ne pas
    déclencher les contrôles « à confirmer ». Sans fichiers Cardmarket ce jour-là : valeurs de la veille (PREV_DAYS au
    plus). La cote reste 100 % Cardmarket. Renvoie la liste « id illimité→premier tirage » pour le journal du calcul."""
    f = {k: i for i, k in enumerate(FIELDS)}
    rows = [c for c in cards if c[f["set"]] in FIRST_PRINT]
    out, kept = [], 0
    old = {}
    if not files and prev and "ed1" in (prev.get("fields") or []):
        pf = {k: i for i, k in enumerate(prev["fields"])}
        today = date.today()
        old = {c[pf["id"]]: c for c in prev["cards"] if c[pf["ed1"]] == 1 and c[pf["upd"]]
               and (today - date.fromisoformat(str(c[pf["upd"]])[:10])).days <= PREV_DAYS}
    for c in rows:
        if not files:
            o = old.get(c[f["id"]])
            if o:
                for k in ("cm", "low", "avg30", "avg7", "avg1", "cmh", "cmv", "upd", "q", "cmf", "cmid", "tcp", "ed1"):
                    if k in pf:
                        c[f[k]] = o[pf[k]]
                kept += 1
            continue
        idp = files.first_print(c[f["cmid"]], FIRST_PRINT[c[f["set"]]]) if c[f["cmid"]] else None
        p = files.prices(idp) if idp else None
        if not p:
            continue
        trend, low, avg30, avg7, avg1 = p[:5]
        unlimited = c[f["cm"]]
        c[f["cm"]], c[f["low"]], c[f["avg30"]], c[f["avg7"]], c[f["avg1"]] = trend, low, avg30, avg7, avg1
        c[f["cmh"]], c[f["cmv"]], c[f["upd"]], c[f["cmf"]], c[f["cmid"]] = unlimited, "n", files.created, 1, idp
        c[f["tcp"]], c[f["ed1"]] = None, 1
        c[f["q"]] = 1 if doubtful(trend, low, avg1) else 0
        out.append(f"{c[f['id']]} {unlimited}→{trend}")
    if kept:
        out.append(f"repris de la veille {kept}")
    return out


def cap_doubtful(cards):
    """Cote « à confirmer » trop haute (2026-11-13, « go » du porteur) : quand la cote d'une carte est douteuse (q = 1) et
    plus de C30_RATIO fois au-dessus de son prix TCGplayer, l'app prend la moyenne 30 jours de Cardmarket (c30 = 1), si
    elle est plus basse. Ex. : Dracaufeu ex ex6-105, tendance 1 866,64 € tirée par quelques ventes très chères (une vente
    du jour à 5 100 €), moyenne 30 jours 862,77 €, TCGplayer 452,41 €. La cote reste 100 % Cardmarket ; TCGplayer ne sert
    qu'à repérer l'écart. Renvoie la liste « id ancienne→nouvelle » pour le journal du calcul."""
    f = {k: i for i, k in enumerate(FIELDS)}
    out = []
    for c in cards:
        c[f["c30"]] = 0
        v = sorted(x for x in (c[f["cm"]], c[f["avg7"]], c[f["avg30"]]) if x)
        cote = (v[len(v) // 2] if len(v) % 2 else (v[len(v) // 2 - 1] + v[len(v) // 2]) / 2) if v else None
        a30, tcp = c[f["avg30"]], c[f["tcp"]]
        if c[f["q"]] == 1 and cote and a30 and tcp and cote > C30_RATIO * tcp and a30 < cote:
            c[f["c30"]] = 1
            out.append(f"{c[f['id']]} {round(cote, 2)}→{a30}")
    return out


def fill_estimates(cards, sets):
    """Carte sans prix Cardmarket (ou au prix partagé avec d'autres, que l'app ne compte pas) : prix estimé (est), d'après
    TCGplayer ou les cartes de la même extension et de la même rareté (tools/cardmarket/estimate.py). Affiché
    « Estimation » dans l'app. Renvoie le nombre de cartes estimées."""
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "cardmarket"))
    import estimate
    f = {k: i for i, k in enumerate(FIELDS)}
    same = {}
    for c in cards:
        c[f["est"]] = None
        if c[f["cm"]] and c[f["cm"]] >= 20:  # même règle que l'app (TCG.dup, catalog.js)
            same.setdefault((c[f["set"]], c[f["cm"]], c[f["avg30"]], c[f["avg7"]]), []).append(c[f["id"]])
    shared = {i for ids in same.values() if len(ids) > 1 for i in ids}
    fr, _, _ = estimate.all_estimates({"fields": FIELDS, "sets": sets, "cards": cards}, {}, skip=shared)
    for c in cards:
        c[f["est"]] = fr.get(c[f["id"]])
    return len(fr)


def price_audit(cards):
    """Relevé des cotes à vérifier (2026-11-13, porteur : « regarde chaque carte pour qu'il n'y ait pas de loupés »),
    écrit dans le journal du calcul : carte de 20 € et plus dont les deux groupes de prix Cardmarket s'écartent de 3 fois
    ou plus, ou dont la cote s'écarte de 4 fois ou plus du prix TCGplayer. Rien n'est changé : c'est une liste de travail,
    triée par montant."""
    f = {k: i for i, k in enumerate(FIELDS)}
    out = []
    for c in cards:
        v = sorted(x for x in (c[f["cm"]], c[f["avg7"]], c[f["avg30"]]) if x)
        cote = c[f["avg30"]] if c[f["c30"]] == 1 else (v[len(v) // 2] if v else None)
        if not cote:
            continue
        other, tcp = c[f["cmh"]], c[f["tcp"]]
        why = []
        if other and max(cote, other) >= 20 and max(cote, other) >= 3 * min(cote, other):
            why.append(f"autre groupe {other}")
        if tcp and max(cote, tcp) >= 20 and max(cote, tcp) >= 4 * min(cote, tcp):
            why.append(f"TCGplayer {tcp}")
        if why:
            out.append((max([cote] + [x for x in (other, tcp) if x]), f"{c[f['id']]} {c[f['name']]} : cote {cote} ({c[f['cmv']] or '-'}"
                        + (", fichiers Cardmarket" if c[f["cmf"]] == 1 else "") + "), " + ", ".join(why)))
    return [t for _, t in sorted(out, key=lambda x: -x[0])]


def compare_catalog(prev, doc):
    """Anomalies du nouveau catalogue face à celui de la veille : (erreurs, avertissements)."""
    errors, warnings = [], []
    if not prev or not prev.get("cards"):
        return errors, warnings
    pf = {k: i for i, k in enumerate(prev["fields"])}
    nf = {k: i for i, k in enumerate(doc["fields"])}
    n0, n1 = len(prev["cards"]), len(doc["cards"])
    if n1 < n0 * 0.98:
        errors.append(f"{n1} cartes contre {n0} la veille (moins de 98 %)")
    gone = sorted(set(prev.get("sets") or {}) - set(doc.get("sets") or {}))
    if gone:
        errors.append(f"extensions disparues depuis la veille : {', '.join(gone)}")
    cm0 = sum(1 for c in prev["cards"] if c[pf["cm"]] is not None)
    cm1 = sum(1 for c in doc["cards"] if c[nf["cm"]] is not None)
    if cm1 < cm0 * 0.95:
        errors.append(f"{cm1} cartes avec une cote Cardmarket contre {cm0} la veille (moins de 95 %)")
    s0, s1 = prev.get("stats") or {}, doc.get("stats") or {}

    def drop(label, a, b):
        if a and b < a * 0.75:
            errors.append(f"{label} : {b} contre {a} la veille (−{1 - b / a:.0%})")
        elif a and b < a * 0.9:
            warnings.append(f"{label} : {b} contre {a} la veille (−{1 - b / a:.0%})")

    drop("cartes en anglais (cardsEn)", s0.get("cardsEn", 0), s1.get("cardsEn", 0))
    drop("visuels de repli (imgAlt)", sum((s0.get("imgAlt") or {}).values()), sum((s1.get("imgAlt") or {}).values()))
    a, b = s0.get("imgNone", 0), s1.get("imgNone", 0)
    # Extension apparue depuis la veille (2026-11-11, me06 : 141 cartes annoncées par TCGdex sans leurs images) :
    # ses cartes sans visuel ne sont pas une perte ; elles sont signalées à part et ne bloquent pas l'index.
    new_sets = set(doc.get("sets") or {}) - set(prev.get("sets") or {})
    if new_sets:
        fresh = sum(1 for c in doc["cards"] if c[nf["set"]] in new_sets and not c[nf["img"]])
        warnings.append(f"nouvelles extensions : {', '.join(sorted(new_sets))} ({fresh} cartes encore sans visuel)")
        b -= fresh
    detail = ""
    if b > a * 1.1 + 20:
        # Diagnostic (2026-11-11) : quelles cartes illustrées la veille n'ont plus de visuel, et d'où venait-il ?
        old = {c[pf["id"]]: c[pf["img"]] for c in prev["cards"] if c[pf["img"]]}
        lost = [(c[nf["set"]], c[nf["id"]], old[c[nf["id"]]]) for c in doc["cards"] if not c[nf["img"]] and c[nf["id"]] in old]
        by_set, by_src = {}, {}
        for sid, _, img in lost:
            by_set[sid] = by_set.get(sid, 0) + 1
            src = "ptcg" if str(img).startswith(("ptcg:", "sdx:")) else ("tcgdex:" + str(img).split("/")[0])
            by_src[src] = by_src.get(src, 0) + 1
        detail = (f" · {len(lost)} visuels perdus depuis la veille ; par extension : "
                  + ", ".join(f"{k} {v}" for k, v in sorted(by_set.items(), key=lambda kv: -kv[1])[:20])
                  + " ; par source de la veille : " + ", ".join(f"{k} {v}" for k, v in sorted(by_src.items(), key=lambda kv: -kv[1]))
                  + " ; exemples : " + ", ".join(f"{cid}={img}" for _, cid, img in lost[:8])
                  + f" · repli du jour {json.dumps(s1.get('imgAlt') or {})} contre {json.dumps(s0.get('imgAlt') or {})}")
    if b > a * 1.25 + 50:
        errors.append(f"cartes sans visuel (imgNone) : {b} contre {a} la veille{detail}")
    elif b > a * 1.1 + 20:
        warnings.append(f"cartes sans visuel (imgNone) : {b} contre {a} la veille{detail}")
    return errors, warnings


def natural(n):
    """Clé de tri des numéros : 2 < 10 < 100, puis les numéros à lettres (TG01, SV001…)."""
    return tuple((0, int(t)) if t.isdigit() else (1, t) for t in re.findall(r"\d+|\D+", str(n)))


FR_PRINTED = Path(__file__).with_name("fr-printed.json")


def apply_fr_printed(cards, sets, table=None):
    """Cartes vraiment imprimées en français que TCGdex ne donne qu'en anglais (2027-01-02, porteur) : nom français, langue
    de la carte et de l'extension, scan français s'il existe. Table sourcée à la main (fr-printed.json) ; le prix ne change pas.
    À appeler après les prix, rapprochés par les noms anglais. Renvoie le nombre de cartes passées en français."""
    F = {k: i for i, k in enumerate(FIELDS)}
    groups = (table if table is not None else load(FR_PRINTED) or {}).get("groups") or []
    names, imgs, done = {}, {}, 0
    for g in groups:
        names.update(g.get("cards") or {})
        imgs.update(g.get("img") or {})
        for sid, name in (g.get("sets") or {}).items():
            if sid in sets and sets[sid][5] == "en":
                sets[sid][0], sets[sid][5] = name, "fr"
    for c in cards:
        cid = c[F["id"]]
        if cid in names:
            old, new = c[F["name"]], names[cid]
            # Le jour où TCGdex donne la carte en français, son nom est gardé.
            if c[F["lang"]] == "en" or not c[F["en"]] and old != new:
                if old != new:
                    c[F["en"]] = c[F["en"]] or old
                c[F["name"]], c[F["lang"]] = new, ""
                done += 1
        if cid in imgs and not str(c[F["img"]]).startswith("fr/"):
            c[F["img"]] = imgs[cid]
    return done


def main():
    p = argparse.ArgumentParser(description="Construit web/data/cards.json à partir de la copie TCGdex.")
    p.add_argument("--src", default="data/tcgdex", help="copie française")
    p.add_argument("--en", default=None, help="copie anglaise (facultative)")
    p.add_argument("--alt", action="append", default=[], metavar="LANGUE=DOSSIER", help="autre version, pour les visuels de repli")
    p.add_argument("--ptcg", default=None, help="copie de PokemonTCG/pokemon-tcg-data (facultative)")
    p.add_argument("--no-probe", action="store_true", help="ne pas vérifier que les images pokemontcg.io répondent (tests)")
    p.add_argument("--out", default="web/data/cards.json")
    p.add_argument("--list-en-only", action="store_true", help="affiche les extensions absentes du catalogue français, puis s'arrête")
    p.add_argument("--list-en-extra", action="store_true", help="affiche les extensions françaises dont la version anglaise a des cartes en plus, puis s'arrête")
    p.add_argument("--min-cards", type=int, default=1000, help="échec si moins de cartes (protège contre un index vide)")
    p.add_argument("--previous", default=None, help="catalogue de la veille à comparer (par défaut : --out avant écriture)")
    p.add_argument("--force", action="store_true", help="écrit l'index malgré une baisse face à la veille (vérifiée à la main)")
    p.add_argument("--cardmarket", action="store_true", help="complète les cartes sans prix Cardmarket avec les fichiers publics de Cardmarket (réseau)")
    args = p.parse_args()
    src, out = Path(args.src), Path(args.out)
    en = Path(args.en) if args.en else None

    fr_sets, en_sets = read_sets(src), read_sets(en)
    en_only = [sid for sid in en_sets if sid not in fr_sets]
    if args.list_en_only:
        print("\n".join(en_only))
        return
    if args.list_en_extra:
        print("\n".join(sid for sid in fr_sets if en_extra(fr_sets[sid], en_sets.get(sid))))
        return

    t0 = time.time()
    rate, rate_day, rate_src = usd_eur()
    fr_series = {s["id"]: s.get("name") for s in (load(src / "series.json") or []) if s.get("id")}
    # Visuels de repli : l'anglais d'abord, puis les autres versions dans l'ordre donné.
    fallbacks = [Fallback("en", en_sets)] if en_sets else []
    for spec in args.alt:
        lang, _, folder = spec.partition("=")
        alt = read_sets(Path(folder))
        if alt:
            fallbacks.append(Fallback(lang, alt))
    own = Fallback("fr", fr_sets)
    en_fb = fallbacks[0] if fallbacks and fallbacks[0].lang == "en" else None
    ptcg = PtcgData(args.ptcg) if args.ptcg else None
    cache = (load(PTCG_CACHE) or {}) if not ptcg else {}
    if args.ptcg and not ptcg:
        print(f"pokemontcg.io : aucune donnée dans {args.ptcg} ; correspondances reprises de {PTCG_CACHE.name} ({len(cache)}).")
    ptcg_found, ptcg_report = {}, []

    sets, cards, rarities, cm_ids = {}, [], {}, {}
    art_known, art_pending = [], []  # (signature du dessin, ligne) des cartes illustrées / sans visuel
    loose_rows = []  # (signature large du dessin, ligne) de toutes les cartes (loose_key, 2026-11-15)
    stats = {"cards": 0, "cardsEn": 0, "cardsEnExtra": 0, "cardsPtcg": 0, "imgOwn": 0, "imgAlt": {}, "imgNone": 0, "noDetail": 0}
    # Extensions pokemontcg.io visées par plusieurs extensions TCGdex (Zarbi d'EX Forces Cachées) : pas de complément.
    ptcg_of = {sid: ptcg.map_set(sid, (en_sets.get(sid) or {}).get("name"), s.get("releaseDate")) for sid, s in fr_sets.items()} if ptcg else {}
    ptcg_count = {}
    for ps in ptcg_of.values():
        if ps:
            ptcg_count[ps] = ptcg_count.get(ps, 0) + 1
    ptcg_shared = {ps for ps, k in ptcg_count.items() if k > 1}

    def ptcg_for_set(sid, s, lang, rows):
        """Visuels pokemontcg.io des cartes encore sans visuel d'une extension. Les correspondances non vérifiables
        (même numéro, rien d'autre à comparer) ne sont prises que si la numérotation de l'extension est confirmée."""
        if not any(r["img"] is None for r in rows):
            return {}
        if not ptcg:
            return {r["cid"]: cache[r["cid"]] for r in rows if r["img"] is None and r["cid"] in cache}
        en_name = s.get("name") if lang == "en" else (en_sets.get(sid) or {}).get("name")
        ps = ptcg.map_set(sid, en_name, s.get("releaseDate"))
        if not ps:
            return {}
        good = bad = 0
        found = {}
        for r in rows:
            card, state = ptcg.match(ps, r["local"], r["en"], r["dex"], r["artist"])
            same_num = state is not None or card is not None
            if state is True and card is not None and norm_number(card.get("number")) == norm_number(r["local"]):
                good += 1
            elif same_num and state is not None:
                bad += 1
            if r["img"] is None and card is not None:
                found[r["cid"]] = (card, state)
        sure = good + bad >= 3 and good / (good + bad) >= 0.9
        out = {}
        for cid, (card, state) in found.items():
            path = compact_image(card.get("images"))
            if path and (state is True or (state is None and sure)):
                out[cid] = path
        missing = sum(1 for r in rows if r["img"] is None)
        ptcg_report.append(f"{sid}→{ps} {len(out)}/{missing} (numérotation {good}/{good + bad})")
        return out

    def add_set(sid, s, lang, root):
        serie = s.get("serie") or {}
        logo = s.get("logo") or (own.logo(sid) if lang == "fr" else None)
        for fb in fallbacks:
            logo = logo or fb.logo(sid)
        official = (s.get("cardCount") or {}).get("official") or ""
        name = re.sub(r"(?<=[a-zà-ÿ])(?=\d)", " ", s.get("name") or sid)  # « Classique30ᵉ » → « Classique 30ᵉ »
        sets[sid] = [name, fr_series.get(serie.get("id")) or serie.get("name") or "",
                     s.get("releaseDate") or "", short_img(logo), official, lang]
        era = era_of(sid, serie.get("id"))
        rows = []
        for b in s.get("cards") or []:
            cid = b["id"]
            c = load(root / "cards" / sid / (safe_name(cid) + ".json"))
            if c is None:
                stats["noDetail"] += 1
                c = b
            local = c.get("localId") or b.get("localId") or ""
            name = c.get("name") or b.get("name") or ""
            # Visuel TCGdex : celui de la carte, sinon celui d'une autre version (même dessin officiel).
            img, img_lang = c.get("image") or b.get("image"), lang
            for fb in ([] if img else fallbacks):
                if fb.lang != lang:
                    img = fb.image(cid, sid, local)
                    if img:
                        img_lang = fb.lang
                        break
            rows.append({"cid": cid, "c": c, "local": local, "name": name, "img": img, "img_lang": img_lang,
                         "en": name if lang == "en" else (en_fb.names.get(cid) if en_fb else None),
                         "dex": c.get("dexId") or [], "artist": c.get("illustrator")})
        last_resort = ptcg_for_set(sid, s, lang, rows)
        ptcg_found.update(last_resort)
        for r in rows:
            c, cid, img = r["c"], r["cid"], r["img"]
            # Visuels Scrydex imposés (ptcg.sdx_image) : Règne Delta tant que TCGdex n'a pas ses scans, Mew RGB des 30 ans.
            forced = sdx_image(cid, sid, r["local"], img or last_resort.get(cid))
            if forced:
                img = forced
                ptcg_found[cid] = forced
                stats["imgAlt"]["pokemontcg.io"] = stats["imgAlt"].get("pokemontcg.io", 0) + 1
            elif img and r["img_lang"] == lang:
                stats["imgOwn"] += 1
            elif img:
                stats["imgAlt"][r["img_lang"]] = stats["imgAlt"].get(r["img_lang"], 0) + 1
            elif cid in last_resort:
                img = last_resort[cid]
                stats["imgAlt"]["pokemontcg.io"] = stats["imgAlt"].get("pokemontcg.io", 0) + 1
            else:
                stats["imgNone"] += 1
            rarity = c.get("rarity") or ""
            if lang == "en":
                rarity = RARITY_FR.get(rarity.lower(), rarity)
                stats["cardsEn"] += 1
            rarities[rarity] = rarities.get(rarity, 0) + 1
            idp = ((c.get("pricing") or {}).get("cardmarket") or {}).get("idProduct")
            if idp:
                cm_ids[cid] = idp
            cards.append(row(cid, r["name"], sid, str(r["local"]), rarity, short_img(img), prices(c, rate), cmid=idp or None, en=r["en"]))
            (art_known if cards[-1][5] else art_pending).append((art_key(c), cards[-1]))
            loose_rows.append((loose_key(c, era), cards[-1]))
        if lang == "fr":
            complete_set(sid, s, rows, era)

    def extra_image(sid, cid, local, name, c):
        """Visuel d'une carte ajoutée depuis la version anglaise et que l'anglais n'illustre pas (2026-11-15, porteur :
        « Special Delivery Bidoof n'a pas de visuel ») : autre version de TCGdex, puis pokemontcg.io (même numéro et
        même nom anglais). Renvoie (chemin, source) ou (None, None)."""
        for fb in fallbacks:
            if fb.lang != "en":
                img = fb.image(cid, sid, local)
                if img:
                    return img, fb.lang
        forced = sdx_image(cid, sid, local, None)
        if forced:
            return forced, "pokemontcg.io"
        if not ptcg:
            return (cache[cid], "pokemontcg.io") if cid in cache else (None, None)
        ps = ptcg_of.get(sid)
        if ps:
            card, state = ptcg.match(ps, local, name, c.get("dexId") or [], c.get("illustrator"))
            path = compact_image(card.get("images")) if card is not None and state is True else None
            if path:
                return path, "pokemontcg.io"
        return None, None

    def complete_set(sid, s, rows, era):
        """Cartes manquantes en français : version anglaise de TCGdex, puis pokemontcg.io (complete.py)."""
        have_n, have_ids = {norm_number(r["local"]) for r in rows}, {r["cid"] for r in rows}
        for b in en_extra(s, en_sets.get(sid)):
            c = (load(en / "cards" / sid / (safe_name(b["id"]) + ".json")) if en else None) or b
            rarity = c.get("rarity") or ""
            rarity = RARITY_FR.get(rarity.lower(), rarity)
            rarities[rarity] = rarities.get(rarity, 0) + 1
            idp = ((c.get("pricing") or {}).get("cardmarket") or {}).get("idProduct")
            if idp:
                cm_ids[b["id"]] = idp
            cid, local, name = b["id"], str(b.get("localId") or ""), c.get("name") or b.get("name") or ""
            img = c.get("image") or b.get("image")
            if img:
                stats["imgOwn"] += 1
            else:
                img, origin = extra_image(sid, cid, local, name, c)
                if img:
                    stats["imgAlt"][origin] = stats["imgAlt"].get(origin, 0) + 1
                    if origin == "pokemontcg.io":
                        ptcg_found[cid] = img
                else:
                    stats["imgNone"] += 1
            cards.append(row(cid, name, sid, local, rarity, short_img(img), prices(c, rate), "en", cmid=idp or None))
            (art_known if cards[-1][5] else art_pending).append((art_key(c), cards[-1]))
            loose_rows.append((loose_key(c, era), cards[-1]))
            have_n.add(norm_number(b.get("localId", "")))
            have_ids.add(b["id"])
            stats["cardsEnExtra"] += 1
        ps = ptcg_of.get(sid)
        # Numérotation confirmée d'abord (mêmes cartes aux mêmes numéros), sinon aucun ajout.
        if ptcg and ps and ps not in ptcg_shared and not numbering_confirmed(lambda *a: ptcg.match(ps, *a), rows):
            ps = None
        for x in ptcg_extra(sid, ps, ptcg.cards.get(ps) if ptcg and ps else None, have_n, have_ids, ptcg_shared):
            rarity = RARITY_FR.get(x["rarity"].lower(), x["rarity"])
            rarities[rarity] = rarities.get(rarity, 0) + 1
            cards.append(row(x["id"], x["name"], sid, x["local"], rarity, x["img"], ptcg_row_prices(x["card"], rate), "en"))
            stats["cardsPtcg"] += 1

    for sid, s in fr_sets.items():
        add_set(sid, s, "fr", src)
    for sid in en_only:
        add_set(sid, en_sets[sid], "en", en)
    # Dernier repli : visuel d'une réimpression du même dessin (art_key), version française d'abord.
    img_from = {}
    found = reprint_images([(k, r[5], r[0]) for k, r in art_known], [(k, r[0]) for k, r in art_pending])
    for k, r in art_pending:
        if r[0] in found:
            r[5], img_from[r[0]] = found[r[0]]
            stats["imgNone"] -= 1
            stats["imgAlt"]["reprint"] = stats["imgAlt"].get("reprint", 0) + 1
    # Puis la carte elle-même chez Scrydex (hébergeur des visuels de pokemontcg.io), pour les extensions que le dépôt
    # pokemontcg.io ne publie pas en entier (ptcg.SDX_PROBE, 2026-11-15).
    if not args.no_probe:
        asked = {sdx_probe_path(r[2], r[3]): r for r in cards if not r[5] and sdx_probe_path(r[2], r[3])}
        if asked:
            hits, report = sdx_lookup(asked)
            for path in hits:
                r = asked[path]
                r[5] = ptcg_found[r[0]] = path
                stats["imgNone"] -= 1
                stats["imgAlt"]["pokemontcg.io"] = stats["imgAlt"].get("pokemontcg.io", 0) + 1
            print(f"Scrydex (cartes absentes du dépôt pokemontcg.io) : {len(hits)}/{len(asked)} · " + " · ".join(report))
    # Enfin, signature large du dessin (loose_key) : kits du dresseur, McDonald's, promos réimprimées.
    day = lambda r: sets.get(r[2], ["", "", ""])[2]
    found = loose_images([(k, r[5], r[0], r[2], day(r)) for k, r in loose_rows if r[5]],
                         [(k, r[0], r[2], day(r)) for k, r in loose_rows if not r[5]])
    for k, r in loose_rows:
        if r[0] in found and not r[5]:
            r[5], img_from[r[0]] = found[r[0]]
            stats["imgNone"] -= 1
            stats["imgAlt"]["reprint"] = stats["imgAlt"].get("reprint", 0) + 1
    print(f"Réimpressions du même dessin, signature large : {len(found)} visuels repris"
          + (" (" + ", ".join(f"{k}←{v[1]}" for k, v in sorted(found.items())[:40]) + ("…" if len(found) > 40 else "") + ")" if found else ""))
    # Dernières cartes sans image : scans copiés sur dropicards.fr (2027-01-02, point K2, tools/visuels/card_scans.py).
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "visuels"))
    from card_scans import apply_local, apply_reprints  # noqa: E402
    n_hand = apply_reprints(cards, img_from)
    stats["imgNone"] -= n_hand
    stats["imgAlt"]["reprint"] = stats["imgAlt"].get("reprint", 0) + n_hand
    n_local = apply_local(cards)
    stats["imgNone"] -= n_local
    stats["imgAlt"]["local"] = n_local
    print(f"Scans copiés sur dropicards.fr : {n_local} cartes complétées")
    stats["cards"] = len(cards)
    if args.cardmarket:
        try:
            files = cmfiles.CmFiles.download()
        except Exception as e:  # noqa: BLE001
            print(f"Fichiers publics Cardmarket indisponibles ({e}) : prix de la veille repris.")
            files = None
        n_cm, report = fill_cardmarket(cards, sets, dict(en_fb.names) if en_fb else {}, cm_ids, files,
                                       load(Path(args.previous) if args.previous else out))
        stats["cardsCmFiles"] = n_cm
        print(f"Cardmarket (fichiers publics) : {n_cm} cartes complétées · " + " · ".join(report))
    if args.cardmarket:
        firsts = first_edition(cards, files, load(Path(args.previous) if args.previous else out))
        print(f"Premier tirage (Édition 1 et sans ombre, fiches « V2 » de Cardmarket) : {len(firsts)} cartes · " + ", ".join(firsts))
    if EX_SWITCHED:
        print(f"Cartes « ex » de l'époque EX cotées sur le groupe normal ({len(EX_SWITCHED)}) : " + ", ".join(EX_SWITCHED))
    capped = cap_doubtful(cards)
    print(f"Cotes à confirmer plus de {C30_RATIO:g} fois au-dessus de TCGplayer, signalées (c30) ({len(capped)}) : "
          + ", ".join(capped))
    print(f"Cartes sans prix Cardmarket, prix estimé : {fill_estimates(cards, sets)}")
    print(f"Cartes imprimées en français, données en anglais par TCGdex : {apply_fr_printed(cards, sets)}")
    audit = price_audit(cards)
    print(f"Cotes à vérifier ({len(audit)}, 20 € et plus : groupes Cardmarket à 3 fois d'écart ou plus, ou TCGplayer à 4 fois) :")
    for line in audit[:150]:
        print("  " + line)
    stats.update(coverage(cards, sets))
    if ptcg_report:
        print("pokemontcg.io, par extension :", " · ".join(ptcg_report))
    # Correspondances validées : gardées pour les jours où le dépôt pokemontcg.io ne répond pas.
    if ptcg and ptcg_found:
        PTCG_CACHE.write_text(json.dumps(dict(sorted(ptcg_found.items())), ensure_ascii=False, indent=0) + "\n", "utf-8")
    # Si l'hébergeur d'images ne répond plus, ces visuels sont retirés (les cartes redeviennent « à venir »).
    if ptcg_found and not args.no_probe and not ptcg_alive(ptcg_found.values()):
        print(f"Images pokemontcg.io indisponibles : {len(ptcg_found)} visuels retirés.")
        for c in cards:
            if c[5].startswith(("ptcg:", "sdx:")):
                c[5] = ""
        stats["imgNone"] += stats["imgAlt"].pop("pokemontcg.io", 0)

    if len(cards) < args.min_cards:
        sys.exit(f"Seulement {len(cards)} cartes : index non écrit (minimum {args.min_cards}).")

    # Extensions les plus récentes d'abord ; dans une extension, numéros dans l'ordre (tri stable).
    cards.sort(key=lambda c: natural(c[3]))
    cards.sort(key=lambda c: (sets[c[2]][2], c[2]), reverse=True)

    doc = {
        "v": 2,
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "TCGdex (api.tcgdex.net) : catalogue français, complété par les autres versions",
        "img": ASSETS,
        "usdEur": rate, "usdEurDate": rate_day, "usdEurSource": rate_src,
        "sets": sets,
        "fields": FIELDS,
        "stats": stats,
        "rarities": dict(sorted(rarities.items(), key=lambda kv: -kv[1])),
        # Cartes illustrées par une réimpression du même dessin : {id: id de la carte d'origine} (2026-11-01).
        "imgFrom": dict(sorted(img_from.items())),
        "cards": cards,
    }
    errors, warnings = compare_catalog(load(Path(args.previous) if args.previous else out), doc)
    for w in warnings:
        print(f"::warning::Catalogue TCGdex : {w}")
    if errors:
        for e in errors:
            print(f"::error::Catalogue TCGdex : {e}")
        if not args.force:
            sys.exit(f"Index non écrit : {len(errors)} anomalie(s) face au catalogue de la veille (--force après vérification).")
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".tmp")
    # Une carte par ligne : le fichier reste lisible et l'historique git (archive des prix) reste léger.
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    head = {k: v for k, v in doc.items() if k != "cards"}
    text = dump(head)[:-1] + ',\n"cards":[\n' + ",\n".join(dump(c) for c in cards) + "\n]}\n"
    tmp.write_text(text, "utf-8")
    tmp.replace(out)

    print(f"{len(cards)} cartes dans {len(sets)} extensions, dont {stats['cardsEn']} cartes en anglais "
          f"({len(en_only)} extensions sans version française dans TCGdex) ; {stats['cardsPriced']} avec un prix, "
          f"{stats['cardsCm']} avec une cote Cardmarket ({stats['cardsHolo']} tirées du groupe holo, {stats['cardsDoubt']} douteuses).")
    if stats["setsNoCm"]:
        print("Extensions sans cote Cardmarket :", ", ".join(f"{k} ({v})" for k, v in stats["setsNoCm"].items()),
              f"· cote à venir : {', '.join(stats['setsPriceSoon']) or 'aucune'}")
    print(f"Cartes ajoutées aux extensions françaises : {stats['cardsEnExtra']} de TCGdex en anglais, "
          f"{stats['cardsPtcg']} de pokemontcg.io.")
    print(f"Visuels : {stats['imgOwn']} dans la langue de la carte, repli {json.dumps(stats['imgAlt'])}, "
          f"{stats['imgNone']} sans visuel. {stats['noDetail']} cartes sans détail.")
    missing = {}
    for c in cards:
        if not c[5]:
            missing[c[2]] = missing.get(c[2], 0) + 1
    if missing:
        print("Sans visuel :", ", ".join(f"{k} ({v})" for k, v in sorted(missing.items(), key=lambda kv: -kv[1])[:25]))
        print("Cartes encore sans visuel :", ", ".join(f"{c[0]} {c[1]}" for c in cards if not c[5]))
    if en_only:
        print("Extensions en anglais :", ", ".join(f"{sid} ({en_sets[sid].get('name')})" for sid in en_only))
    print(f"Taux USD→EUR : {rate} ({rate_src}{' du ' + rate_day if rate_day else ''}).")
    print(f"Écrit : {out} ({out.stat().st_size / 1e6:.1f} Mo) en {time.time() - t0:.0f} s")
    print("Raretés :", json.dumps(doc["rarities"], ensure_ascii=False))


if __name__ == "__main__":
    main()
