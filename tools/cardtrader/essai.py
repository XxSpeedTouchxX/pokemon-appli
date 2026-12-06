#!/usr/bin/env python3
"""Essai CardTrader : 1er prix Near Mint en français (2026-12-06, porteur : « on part sur CardTrader »).

Lit l'API officielle de CardTrader (https://api.cardtrader.com/api/v2, jeton personnel dans le secret GitHub
CT_TOKEN, jamais dans le dépôt) et compare, carte par carte, pour quelques extensions :
  - le 1er prix des offres CardTrader en français, Near Mint ou Mint (ni signée, ni modifiée, ni gradée, à l'unité) ;
  - la cote Dropicards (champ « cm » de web/data/cards.json) ;
  - le plus bas Cardmarket toutes langues (champ « low »).
Les cartes CardTrader sont reliées aux nôtres par leur numéro Cardmarket (card_market_ids ↔ cmid).

Rien n'est affiché dans l'app : le rapport sert à décider (Markdown + CSV).
Usage : CT_TOKEN=… python3 tools/cardtrader/essai.py [--sets 5] [--names "Mega Evolution,151"] [--out DOSSIER]
"""
import argparse, csv, json, os, sys, time, urllib.error, urllib.parse, urllib.request

API = 'https://api.cardtrader.com/api/v2'
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CARDS = os.path.join(ROOT, 'web', 'data', 'cards.json')
NM = ('Near Mint', 'Mint')


class Stop(Exception):
    """Arrêt net : jeton refusé."""


def get(path, token, opener=urllib.request.urlopen, params=None, tries=4):
    url = API + path + ('?' + urllib.parse.urlencode(params) if params else '')
    req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + token, 'Accept': 'application/json',
                                               'User-Agent': 'Dropicards/1.0'})
    for i in range(tries):
        try:
            with opener(req, timeout=90) as r:
                return json.loads(r.read() or b'null')
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                raise Stop('CardTrader refuse le jeton (HTTP %d) : vérifier le secret CT_TOKEN' % e.code)
            if e.code in (429, 503) and i < tries - 1:
                wait = 10
                try:
                    wait = int((e.headers or {}).get('Retry-After') or 10)
                except (TypeError, ValueError):
                    pass
                time.sleep(min(wait, 60)); continue
            if e.code == 404:
                return None
            raise


def lang_of(props):
    for k, v in (props or {}).items():
        if k.endswith('language'):
            return v
    return None


def offer_ok(p):
    """Offre en français, Near Mint ou Mint, à l'unité, ni signée, ni modifiée, ni gradée."""
    pr = p.get('properties_hash') or p.get('properties') or {}
    if lang_of(pr) not in (None, 'fr') or pr.get('condition') not in NM:
        return False
    if pr.get('signed') or pr.get('altered') or p.get('graded') or (p.get('bundle_size') or 1) != 1:
        return False
    return True


def special(p):
    """Version particulière (reverse, 1re édition…) : propriétés booléennes vraies autres que signée/modifiée."""
    pr = p.get('properties_hash') or p.get('properties') or {}
    # Seules ces propriétés changent la carte (tournament_legal, etc. ne comptent pas).
    return sorted(k for k, v in pr.items() if v is True and ('reverse' in k or 'first_edition' in k or 'foil' in k))


RATES = {'EUR': 1.0}   # USD ajouté au lancement (taux de web/data/cards.json)
SEEN = {'currency': {}, 'condition': {}, 'fr_offers': 0}


def price_eur(p):
    """Prix en euros. CardTrader donne le prix « dans la devise du compte » : un compte en dollars est converti."""
    cents, cur = None, None
    for k in ('price', 'seller_price'):
        pc = p.get(k)
        if isinstance(pc, dict) and pc.get('cents') is not None:
            cents, cur = pc.get('cents'), pc.get('currency'); break
    if cents is None and p.get('price_cents') is not None:
        cents, cur = p.get('price_cents'), p.get('price_currency')
    if cents is None and isinstance(p.get('price'), (int, float)):
        cents = round(p['price'] * 100)
    if cents is None:
        k = 'sans prix : ' + ','.join(sorted(p.keys()))[:120]
        SEEN['currency'][k] = SEEN['currency'].get(k, 0) + 1
        return None
    cur = cur or 'EUR'
    SEEN['currency'][cur] = SEEN['currency'].get(cur, 0) + 1
    if cents is None or cur not in RATES:
        return None
    return round(cents / 100 * RATES[cur], 2)


def products_by_blueprint(data):
    """La réponse du marché est un objet {blueprint_id: [offres]} ; une liste est aussi acceptée."""
    out = {}
    if isinstance(data, dict):
        for k, v in data.items():
            for p in v or []:
                out.setdefault(int(p.get('blueprint_id') or k), []).append(p)
    elif isinstance(data, list):
        for p in data:
            out.setdefault(int(p['blueprint_id']), []).append(p)
    return out


def first_nm_fr(offers):
    """(prix normal, nombre d'offres normales, prix d'une version particulière, ses propriétés)."""
    normal, spec = [], []
    for p in offers:
        pr = p.get('properties_hash') or {}
        if lang_of(pr) == 'fr':
            SEEN['fr_offers'] += 1
            c = pr.get('condition') or '?'; SEEN['condition'][c] = SEEN['condition'].get(c, 0) + 1
        if not offer_ok(p):
            continue
        e = price_eur(p)
        if e is None or e <= 0:
            continue
        (spec if special(p) else normal).append((e, special(p)))
    best = min(normal)[0] if normal else None
    sp = min(spec) if spec else None
    return best, len(normal), (sp[0] if sp else None), ('+'.join(sp[1]) if sp else '')


def load_cards():
    c = json.load(open(CARDS, encoding='utf-8'))
    if c.get('usdEur'):
        RATES['USD'] = float(c['usdEur'])
    sets = c.get('sets') or {}
    f = c['fields']; ix = {k: f.index(k) for k in ('id', 'name', 'set', 'num', 'cm', 'low', 'cmid')}
    by_cmid = {}
    for r in c['cards']:
        meta = sets.get(r[ix['set']]) or [''] * 6
        if meta[5] == 'en':   # extension jamais sortie en français : aucune offre française à attendre
            continue
        if r[ix['cmid']]:
            d = {k: r[i] for k, i in ix.items()}; d['date'] = meta[2] or ''
            by_cmid.setdefault(int(r[ix['cmid']]), []).append(d)
    return by_cmid


def run(token, n_sets, names, opener=urllib.request.urlopen, pause=0.15):
    by_cmid = load_cards()
    games = get('/games', token, opener) or []
    games = games.get('array', games) if isinstance(games, dict) else games
    game = next((g for g in games if 'pok' in (g.get('name', '') + g.get('display_name', '')).lower()), None)
    if not game:
        raise Stop('Jeu Pokémon introuvable dans /games')
    exps = [e for e in (get('/expansions', token, opener) or []) if e.get('game_id') == game['id']]
    if names:
        want = [n.strip().lower() for n in names.split(',') if n.strip()]
        exps = [e for e in exps if any(w == e.get('name', '').lower() or w == e.get('code', '').lower() for w in want)]
    # Blueprints de chaque extension : liens vers nos cartes, puis les n extensions les plus chères chez nous.
    scored = []
    for e in exps:
        bps = get('/blueprints/export', token, opener, {'expansion_id': e['id']}) or []
        links = {}
        for b in bps:
            for cm in b.get('card_market_ids') or []:
                if int(cm) in by_cmid:
                    links[int(b['id'])] = by_cmid[int(cm)]
        value = sum((c[0]['cm'] or 0) for c in links.values())
        date = max((c[0]['date'] for c in links.values()), default='')
        scored.append((value, e, links, len(bps), date))
        if pause:
            time.sleep(pause)
    # Moitié : extensions les plus récentes (beaucoup d'offres françaises) ; moitié : les plus chères.
    linked = [s for s in scored if s[2]]
    scored = [s for s in linked if len(s[2]) >= 20] or linked
    recent = sorted(scored, key=lambda s: s[4], reverse=True)[:(n_sets + 1) // 2]
    rich = [s for s in sorted(scored, key=lambda s: -s[0]) if s not in recent][:n_sets - len(recent)]
    chosen = [s[:4] for s in (recent + rich)] if not names else [s[:4] for s in scored[:n_sets]]
    rows, samples = [], {}
    for value, e, links, nbp in chosen:
        data = get('/marketplace/products', token, opener, {'expansion_id': e['id'], 'language': 'fr'})
        offers = products_by_blueprint(data)
        for bid, cards in links.items():
            off = offers.get(bid, [])
            for p in off[:1]:
                samples.setdefault(tuple(sorted((p.get('properties_hash') or {}).keys())), p.get('properties_hash'))
            best, n, sp, spk = first_nm_fr(off)
            for c in cards:
                rows.append({'extension': e.get('name'), 'carte': c['id'], 'nom': c['name'], 'num': c['num'],
                             'ct_fr_nm': best, 'offres': n, 'ct_version_part': sp, 'version_part': spk,
                             'cote_dropicards': c['cm'], 'cm_low_toutes_langues': c['low']})
        if pause:
            time.sleep(pause)
    return game, len(exps), chosen, rows, list(samples.values())[:5]


def report(game, n_exps, chosen, rows, samples):
    with_p = [r for r in rows if r['ct_fr_nm']]
    lines = ['# Essai CardTrader : 1er prix Near Mint en français', '',
             'Jeu CardTrader : %s (id %s) · %d extensions Pokémon chez CardTrader.' % (game.get('display_name') or game.get('name'), game['id'], n_exps),
             'Extensions de l\'essai : ' + ', '.join('%s (%d cartes reliées)' % (e.get('name'), len(l)) for _, e, l, _ in chosen) + '.', '',
             '**Cartes reliées : %d · avec au moins une offre FR Near Mint : %d (%d %%)**' % (
                 len(rows), len(with_p), round(100 * len(with_p) / len(rows)) if rows else 0), '']
    if with_p:
        hi = sum(1 for r in with_p if r['cote_dropicards'] and r['ct_fr_nm'] > r['cote_dropicards'])
        lines += ['Prix FR CardTrader au-dessus de la cote Dropicards : %d cartes sur %d.' % (hi, len(with_p)), '']
    lines += ['Offres en français vues : %d · états : %s · devises : %s.' % (SEEN['fr_offers'], json.dumps(SEEN['condition'], ensure_ascii=False),
              json.dumps(SEEN['currency'])), '']
    lines += ['## Les 40 cartes les plus chères (cote Dropicards)', '',
              '| Carte | Extension | CardTrader FR NM | Offres | Cote Dropicards | Cardmarket plus bas (toutes langues) |',
              '|---|---|---|---|---|---|']
    fm = lambda v: ('%.2f €' % v).replace('.', ',') if v else '—'
    for r in sorted(rows, key=lambda r: -(r['cote_dropicards'] or 0))[:40]:
        lines.append('| %s %s | %s | %s | %d | %s | %s |' % (r['nom'], r['num'], r['extension'], fm(r['ct_fr_nm']), r['offres'],
                                                         fm(r['cote_dropicards']), fm(r['cm_low_toutes_langues'])))
    lines += ['', '## Propriétés des offres vues (pour régler le filtre)', '']
    lines += ['- `%s`' % json.dumps(s, ensure_ascii=False) for s in samples] or ['- aucune']
    return '\n'.join(lines) + '\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sets', type=int, default=5); ap.add_argument('--names', default='')
    ap.add_argument('--out', default='essai-cardtrader')
    a = ap.parse_args()
    token = os.environ.get('CT_TOKEN')
    if not token:
        print('::error::Secret CT_TOKEN manquant'); return 1
    try:
        res = run(token, a.sets, a.names)
    except Stop as e:
        print('::error::' + str(e)); return 1
    os.makedirs(a.out, exist_ok=True)
    md = report(*res)
    open(os.path.join(a.out, 'rapport.md'), 'w', encoding='utf-8').write(md)
    with open(os.path.join(a.out, 'cartes.csv'), 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(res[3][0].keys()) if res[3] else ['carte'], delimiter=';')
        w.writeheader(); w.writerows(res[3])
    print(md)
    return 0


if __name__ == '__main__':
    sys.exit(main())
