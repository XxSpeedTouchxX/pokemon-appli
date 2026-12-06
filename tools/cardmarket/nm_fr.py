#!/usr/bin/env python3
"""Premier prix Near Mint en français, par l'API officielle de Cardmarket (2026-12-06, porteur : accord de Cardmarket
pour l'API ; « prends les données du français en NM »).

Pour chaque carte reliée à Cardmarket (champ « cmid » de web/data/cards.json), demande les offres en français
(idLanguage=2), en Near Mint ou mieux (minCondition=NM), sans carte signée ni modifiée, et garde la moins chère :
c'est le « De … » de la page de la carte sur Cardmarket filtrée en français et Near Mint, le chiffre que montre PokéItem.

Les cartes les plus chères sont relues chaque jour ; les autres à tour de rôle, dans la limite de requêtes du jour
(CM_DAILY_MAX, 4 500 par défaut). Les prix déjà connus et non relus sont gardés avec leur date.

Clés (jamais dans le dépôt) : variables d'environnement CM_APP_TOKEN, CM_APP_SECRET, CM_ACCESS_TOKEN,
CM_ACCESS_SECRET (secrets GitHub du même nom).

Sortie : web/data/cards-nmfr.json
  {"generated": "...", "source": "...", "prices": {"<id carte>": [prix, nombre d'offres, "AAAA-MM-JJ"], ...}}
  prix = null : aucune offre en français Near Mint ce jour-là.
"""
import base64, hashlib, hmac, json, os, secrets, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timezone

API = os.environ.get('CM_API', 'https://apiv2.cardmarket.com/ws/v2.0')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CARDS = os.path.join(ROOT, 'web', 'data', 'cards.json')
OUT = os.path.join(ROOT, 'web', 'data', 'cards-nmfr.json')
FR, NM = 2, 'NM'


def enc(s):
    return urllib.parse.quote(str(s), safe='~-._')


def oauth_header(method, url, query, keys, nonce=None, ts=None):
    """En-tête OAuth 1.0 (HMAC-SHA1) de Cardmarket : realm = adresse sans paramètres ; paramètres de la requête signés."""
    oauth = {
        'oauth_consumer_key': keys['app_token'], 'oauth_token': keys['access_token'],
        'oauth_nonce': nonce or secrets.token_hex(8), 'oauth_timestamp': str(ts or int(time.time())),
        'oauth_signature_method': 'HMAC-SHA1', 'oauth_version': '1.0',
    }
    params = dict(oauth); params.update({k: str(v) for k, v in (query or {}).items()})
    pstr = '&'.join(enc(k) + '=' + enc(params[k]) for k in sorted(params, key=enc))
    base = method.upper() + '&' + enc(url) + '&' + enc(pstr)
    key = enc(keys['app_secret']) + '&' + enc(keys['access_secret'])
    sig = base64.b64encode(hmac.new(key.encode(), base.encode(), hashlib.sha1).digest()).decode()
    oauth['oauth_signature'] = sig
    return 'OAuth realm="' + url + '", ' + ', '.join(k + '="' + oauth[k] + '"' for k in
        ['oauth_consumer_key', 'oauth_token', 'oauth_nonce', 'oauth_timestamp', 'oauth_signature_method', 'oauth_version', 'oauth_signature'])


class Stop(Exception):
    """Arrêt net : clés refusées ou limite de requêtes atteinte."""


def get_articles(cmid, keys, opener=urllib.request.urlopen):
    url = API + '/output.json/articles/' + str(int(cmid))
    query = {'idLanguage': FR, 'minCondition': NM, 'isSigned': 'false', 'isAltered': 'false', 'start': 0, 'maxResults': 100}
    req = urllib.request.Request(url + '?' + urllib.parse.urlencode(query), headers={
        'Authorization': oauth_header('GET', url, query, keys), 'Accept': 'application/json', 'User-Agent': 'Dropicards/1.0'})
    try:
        with opener(req, timeout=30) as r:
            if r.status == 204:
                return []
            body = r.read()
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            raise Stop('Cardmarket refuse les clés (HTTP %d) : vérifier les 4 secrets CM_*' % e.code)
        if e.code == 429:
            raise Stop('Limite de requêtes de Cardmarket atteinte (HTTP 429)')
        if e.code in (204, 404):
            return []
        raise
    if not body:
        return []
    data = json.loads(body)
    arts = data.get('article') or []
    return arts if isinstance(arts, list) else [arts]


def first_nm_fr(arts):
    """Offre la moins chère en français, Near Mint ou Mint, ni signée, ni modifiée, ni reverse : (prix, nombre d'offres)."""
    ok = []
    for a in arts:
        lang = (a.get('language') or {}).get('idLanguage')
        if lang not in (None, FR) or a.get('isSigned') or a.get('isAltered') or a.get('isReverseHolo') or a.get('isFirstEd'):
            continue
        if a.get('condition') not in ('MT', 'NM'):
            continue
        try:
            ok.append(float(a.get('price')))
        except (TypeError, ValueError):
            pass
    ok = [p for p in ok if p > 0]
    return (round(min(ok), 2), len(ok)) if ok else (None, 0)


def plan(cards, budget, day_index):
    """Cartes à relire : les plus chères chaque jour (moitié du budget), le reste à tour de rôle."""
    f = cards['fields']; i_id, i_cmid, i_cm = f.index('id'), f.index('cmid'), f.index('cm')
    rows = [r for r in cards['cards'] if r[i_cmid]]
    rows.sort(key=lambda r: -(r[i_cm] or 0))
    top = rows[:budget // 2]
    rest = rows[budget // 2:]
    n = budget - len(top)
    if rest and n > 0:
        start = (day_index * n) % len(rest)
        rest = (rest[start:] + rest[:start])[:n]
    else:
        rest = []
    return [(r[i_id], r[i_cmid]) for r in top + rest]


def run(keys, budget, opener=urllib.request.urlopen, today=None, pause=0.05):
    cards = json.load(open(CARDS, encoding='utf-8'))
    old = {}
    if os.path.exists(OUT):
        try:
            old = json.load(open(OUT, encoding='utf-8')).get('prices', {})
        except ValueError:
            old = {}
    today = today or datetime.now(timezone.utc).strftime('%Y-%m-%d')
    day_index = datetime.strptime(today, '%Y-%m-%d').toordinal()
    todo = plan(cards, budget, day_index)
    prices, done, found, err = dict(old), 0, 0, None
    for cid, cmid in todo:
        try:
            p, n = first_nm_fr(get_articles(cmid, keys, opener))
        except Stop as e:
            err = str(e); break
        except Exception as e:  # une carte en échec n'arrête pas les autres
            print('carte %s : %s' % (cid, e), file=sys.stderr); continue
        prices[cid] = [p, n, today]; done += 1; found += p is not None
        if pause:
            time.sleep(pause)
    out = {'generated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
           'source': 'API Cardmarket · offres en français, Near Mint ou mieux, la moins chère', 'prices': prices}
    if done:
        json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('Cartes relues : %d / %d · avec une offre FR Near Mint : %d · prix connus : %d' % (done, len(todo), found, len(prices)))
    if err:
        print('::error::' + err)
        return 1 if not done else 0
    return 0


def keys_from_env():
    names = ['CM_APP_TOKEN', 'CM_APP_SECRET', 'CM_ACCESS_TOKEN', 'CM_ACCESS_SECRET']
    miss = [n for n in names if not os.environ.get(n)]
    if miss:
        print('::error::Secrets manquants : ' + ', '.join(miss)); sys.exit(1)
    return {'app_token': os.environ['CM_APP_TOKEN'], 'app_secret': os.environ['CM_APP_SECRET'],
            'access_token': os.environ['CM_ACCESS_TOKEN'], 'access_secret': os.environ['CM_ACCESS_SECRET']}


if __name__ == '__main__':
    sys.exit(run(keys_from_env(), int(os.environ.get('CM_DAILY_MAX', '4500'))))
