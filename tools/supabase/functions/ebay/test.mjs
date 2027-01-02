// Tests de la fonction « ebay » (index.ts) sous Node, sans réseau ni base : un faux eBay en mémoire.
// Jamais le vrai eBay ni le vrai serveur.   node --experimental-strip-types tools/supabase/functions/ebay/test.mjs
import { makeHandler, fromEbay, cleanQuery, searchUrl, affLink, CATEGORY, keep, readRules, numRegex } from './index.ts';

const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
let clock = Date.parse('2026-12-13T18:00:00Z');
const now = () => clock;

// ——— Fonctions pures ———
ok('recherche nettoyée, « pokemon » ajouté', cleanQuery('  Pikachu ex  132/191 ', 'card') === 'Pikachu ex 132/191 pokemon');
ok('« Pokémon » déjà présent : rien ajouté', cleanQuery('ETB Pokémon Règne Delta', 'sealed') === 'ETB Pokémon Règne Delta');
ok('recherche vide ou sans lettre refusée', cleanQuery('', 'card') === '' && cleanQuery(' / - ', 'card') === '');
ok('caractères de filtre eBay retirés ({ } | [ ])', !/[{}|[\]]/.test(cleanQuery('Mew {ex}|[x]', 'card')));
ok('recherche coupée à 100 caractères', cleanQuery('a'.repeat(300), 'card').length <= 108);
const IT = (id, extra) => Object.assign({ itemId: 'v1|' + id + '|0', title: 'Pikachu ex 132/191 FR Étincelles Déferlantes', price: { value: '12.50', currency: 'EUR' },
  image: { imageUrl: 'https://i.ebayimg.com/images/g/abc/s-l225.jpg' }, itemWebUrl: 'https://www.ebay.fr/itm/' + id, condition: 'Occasion',
  itemLocation: { country: 'FR', postalCode: '13***' }, shippingOptions: [{ shippingCost: { value: '1.50', currency: 'EUR' } }],
  seller: { username: 'vendeur_secret', feedbackScore: 1234 } }, extra || {});
const a = fromEbay(IT(1));
ok('annonce : titre, prix, livraison, photo agrandie, lien, état, pays', a && a.price === 12.5 && a.ship === 1.5 && a.img === 'https://i.ebayimg.com/images/g/abc/s-l500.jpg' && a.url === 'https://www.ebay.fr/itm/1' && a.cond === 'Occasion' && a.loc === 'FR');
ok('aucun vendeur ni code postal renvoyé', !/vendeur_secret|1234|13\*\*\*/.test(JSON.stringify(a)));
ok('lien affilié préféré quand eBay le donne', fromEbay(IT(2, { itemAffiliateWebUrl: 'https://www.ebay.fr/itm/2?mkcid=1&campid=5338' })).url.includes('campid=5338'));
ok('lien ou image hors eBay écartés', fromEbay(IT(3, { itemWebUrl: 'https://evil.example/x' })) === null && fromEbay(IT(4, { image: { imageUrl: 'https://evil.example/i.jpg' } })).img === '');
ok('prix absent ou nul écarté', fromEbay(IT(5, { price: null })) === null && fromEbay(IT(6, { price: { value: '0' } })) === null);
ok('campagne réglée mais lien affilié absent chez eBay : paramètres ajoutés, une seule fois', (() => { const u = fromEbay(IT(3), '5338123456').url; return u === 'https://www.ebay.fr/itm/3?mkevt=1&mkcid=1&mkrid=709-53476-19255-0&siteid=71&campid=5338123456&toolid=10001&customid=dropicards' && affLink(u, '5338123456') === u && affLink('https://www.ebay.fr/itm/3?var=7#x', '5338123456').startsWith('https://www.ebay.fr/itm/3?var=7&mkevt=1') && affLink('https://exemple.fr/', '5338123456') === 'https://exemple.fr/'; })());
ok('lien de recherche normal puis affilié', searchUrl('Mew pokemon', '') === 'https://www.ebay.fr/sch/i.html?_nkw=Mew%20pokemon' && /campid=5338123456&/.test(searchUrl('Mew pokemon', '5338123456')));

// ——— Faux eBay ———
const E = { calls: [], tokens: 0, mode: 'ok', expire: false, frEmpty: false, badCat: false };
const fakeFetch = async (url, init) => {
  const u = new URL(url), h = (init && init.headers) || {};
  E.calls.push({ path: u.pathname, q: Object.fromEntries(u.searchParams), h: h });
  const send = (s, j) => new Response(JSON.stringify(j), { status: s, headers: { 'Content-Type': 'application/json' } });
  if (u.pathname === '/identity/v1/oauth2/token') {
    E.tokens++;
    if (E.mode === 'badkeys') return send(401, { error: 'invalid_client' });
    if (h.Authorization !== 'Basic ' + Buffer.from('cid:secret').toString('base64') || !/grant_type=client_credentials/.test(init.body) || !/api_scope/.test(decodeURIComponent(init.body))) return send(400, { error: 'bad' });
    return send(200, { access_token: 'tok' + E.tokens, expires_in: 7200, token_type: 'Application Access Token' });
  }
  if (u.pathname === '/buy/browse/v1/item_summary/search') {
    if (E.expire) { E.expire = false; return send(401, { errors: [{ errorId: 1001 }] }); }
    if (E.mode === 'busy') return send(429, {});
    if (E.badCat && u.searchParams.get('category_ids')) return send(400, { errors: [{ errorId: 12001 }] });
    const fr = /itemLocationCountry:FR/.test(u.searchParams.get('filter'));
    if (fr && E.frEmpty) return send(200, { total: 0, itemSummaries: [] });
    const items = [IT(10), IT(11, { title: 'Pikachu ex 132/191', itemLocation: { country: fr ? 'FR' : 'DE' } })];
    if (E.extra) items.unshift(...E.extra.map((t, i) => IT(90 + i, { title: t })));
    if (h['X-EBAY-C-ENDUSERCTX']) items.forEach(i => { i.itemAffiliateWebUrl = i.itemWebUrl + '?campid=5338123456'; });
    return send(200, { total: 2, itemSummaries: items });
  }
  return send(404, {});
};
const ENV = { EBAY_CLIENT_ID: 'cid', EBAY_CLIENT_SECRET: 'secret' };
const H = makeHandler(k => ENV[k], fakeFetch, now);
const call = async (path, ip) => { const r = await H(new Request('https://api.dropicards.fr/functions/v1' + path, { headers: { 'x-forwarded-for': ip || '1.2.3.4' } })); return { s: r.status, j: await r.json(), cc: r.headers.get('Cache-Control') }; };

let r = await call('/ebay/search?kind=card&q=' + encodeURIComponent('Pikachu ex 132/191'));
const sc = E.calls.find(c => c.path.endsWith('/search'));
ok('recherche : 2 annonces, vendeurs en France, liens normaux sans campagne', r.s === 200 && r.j.ok && r.j.items.length === 2 && r.j.fr === true && r.j.affiliate === false && !/campid/.test(r.j.items[0].url));
ok('appel eBay : EBAY_FR, fr-FR, prix fixe, France, catégorie cartes, 50 lues (12 gardées au plus)', sc.h['X-EBAY-C-MARKETPLACE-ID'] === 'EBAY_FR' && sc.h['Accept-Language'] === 'fr-FR' && sc.q.filter === 'buyingOptions:{FIXED_PRICE},itemLocationCountry:FR' && sc.q.category_ids === CATEGORY.card && sc.q.limit === '50' && sc.q.q === 'Pikachu ex 132/191 pokemon');
ok('sans campagne : pas d’en-tête d’affiliation', !sc.h['X-EBAY-C-ENDUSERCTX']);
ok('réponse sans vendeur', !/vendeur_secret|feedback/.test(JSON.stringify(r.j)));
const before = E.calls.length;
r = await call('/ebay/search?kind=card&q=' + encodeURIComponent('pikachu EX 132/191'));
ok('même recherche (casse différente) : servie par le cache, aucun appel eBay', r.j.cached === true && E.calls.length === before);
ok('jeton gardé entre deux recherches', E.tokens === 1);
clock += 16 * 60e3;
await call('/ebay/search?kind=card&q=Pikachu%20ex%20132/191');
ok('cache de 15 minutes : nouvel appel après', E.calls.length === before + 1 && E.tokens === 1);
clock += 2 * 3600e3;
await call('/ebay/search?kind=card&q=Mew');
ok('jeton expiré (2 h) : nouveau jeton demandé', E.tokens === 2);
E.expire = true;
r = await call('/ebay/search?kind=card&q=Evoli');
ok('jeton refusé par eBay (401) : un nouveau jeton puis la recherche réussit', r.s === 200 && r.j.items.length === 2 && E.tokens === 3);

E.frEmpty = true;
r = await call('/ebay/search?kind=sealed&q=' + encodeURIComponent('ETB Règne Delta'));
const fl = E.calls.slice(-3).map(c => c.q.filter + '|' + (c.q.category_ids || ''));
ok('rien en France : catégorie retirée, puis annonces livrables en France', r.j.items.length === 2 && r.j.fr === false && fl[0] === 'buyingOptions:{FIXED_PRICE},itemLocationCountry:FR|' + CATEGORY.sealed && fl[1] === 'buyingOptions:{FIXED_PRICE},itemLocationCountry:FR|' && fl[2] === 'buyingOptions:{FIXED_PRICE},deliveryCountry:FR|' + CATEGORY.sealed);
E.frEmpty = false; E.badCat = true;
r = await call('/ebay/search?kind=card&q=Lugia');
ok('catégorie refusée (400) : recherche refaite sans catégorie', r.s === 200 && r.j.items.length === 2 && !E.calls[E.calls.length - 1].q.category_ids);
E.badCat = false;

ENV.EBAY_CAMPAIGN_ID = '5338123456';
r = await call('/ebay/search?kind=card&q=Ronflex');
const ac = E.calls[E.calls.length - 1];
ok('campagne réglée : en-tête affiliateCampaignId, liens affiliés, lien « voir plus » affilié', ac.h['X-EBAY-C-ENDUSERCTX'] === 'affiliateCampaignId=5338123456,affiliateReferenceId=dropicards' && r.j.affiliate === true && /campid=5338123456/.test(r.j.items[0].url) && /campid=5338123456/.test(r.j.more));
ENV.EBAY_CAMPAIGN_ID = 'abc<script>';
r = await call('/ebay/search?kind=card&q=Ronflex2');
ok('campagne invalide ignorée', r.j.affiliate === false && !E.calls[E.calls.length - 1].h['X-EBAY-C-ENDUSERCTX']);
delete ENV.EBAY_CAMPAIGN_ID;

r = await call('/ebay/search?kind=card&q=%20');
ok('recherche vide : 400', r.s === 400 && r.j.code === 'bad_query');
E.mode = 'busy';
r = await call('/ebay/search?kind=card&q=Salameche');
ok('eBay limite (429) : 503 avec message clair', r.s === 503 && r.j.code === 'ebay_busy' && /limite/.test(r.j.error));
E.mode = 'ok';
let last = null;
for (let i = 0; i < 45; i++) last = await call('/ebay/search?kind=card&q=Abo' + i, '9.9.9.9');
ok('plus de 40 recherches par minute depuis la même adresse : 429', last.s === 429 && last.j.code === 'too_many');
r = await call('/ebay/search?kind=card&q=Abo0', '8.8.8.8');
ok('une autre adresse n’est pas bloquée', r.s === 200);

const H2 = makeHandler(k => ({ EBAY_CLIENT_ID: 'cid', EBAY_CLIENT_SECRET: 'secret', EBAY_DAILY_MAX: '2' })[k], fakeFetch, now);
const c2 = async q => { const x = await H2(new Request('https://x/functions/v1/ebay/search?q=' + q)); return { s: x.status, j: await x.json() }; };
await c2('Mew'); r = await c2('Mewtwo');
ok('plafond d’appels du jour atteint : 503, rien demandé à eBay', r.s === 503 && /du jour/.test(r.j.error));

const H3 = makeHandler(() => '', fakeFetch, now);
let x = await H3(new Request('https://x/functions/v1/ebay/search?q=Mew'));
ok('sans clés : 503 « clés pas encore réglées »', x.status === 503 && (await x.json()).code === 'no_keys');
x = await H(new Request('https://x/functions/v1/ebay?test=1'));
let st = await x.json();
ok('diagnostic : clés présentes, jeton OK, aucune clé affichée', st.ok && /présentes/.test(st.cles) && /OK/.test(st.jeton) && !/secret|cid/.test(JSON.stringify(st).replace('présentes', '')));
E.mode = 'badkeys';
const H4 = makeHandler(k => ENV[k], fakeFetch, now);
st = await (await H4(new Request('https://x/functions/v1/ebay/etat?test=1'))).json();
ok('diagnostic : clés refusées par eBay dites clairement', st.ok === false && /refuse les clés/.test(st.jeton));
x = await H4(new Request('https://x/functions/v1/ebay/search?q=Mew'));
ok('recherche avec clés refusées : 502 « refuse les clés »', x.status === 502 && /refuse les clés/.test((await x.json()).error));
// Tri des annonces (2026-12-13, porteur : Mew B/RGB qui montrait un Mew-EX N&B et un Mew 120/124).
const R = o => readRules(new URLSearchParams(o));
const mewB = R({ all: 'mew;rgb;b/rgb|bleu|blue', none: 'r/rgb|g/rgb', fr: '1' });
ok('tri : Mew-EX N&B et Mew 120/124 écartés pour le Mew B/RGB', !keep('Pokemon - B&W Shiny Collection - Mew Ex', mewB) && !keep('Carte Pokemon Mew 120/124 Full Art N&B', mewB));
ok('tri : Mew B/RGB et « Mew Rgb Bleu » gardés, Mew G/RGB et rouge écartés', keep('Carte Pokémon 30 ans Mew 30CFR B/RGB 60pv', mewB) && keep('Mew Rgb Bleu 30ans', mewB)
  && !keep('Mew G/RGB 30C : 30 ans Pokémon FR', mewB) && !keep('Pokémon JCC Mew RGB rouge série 30 ans français', mewB));
const ray = R({ num: '138/103', all: 'rayquaza', none: 'celebrations|30 ans', fr: '1' });
ok('tri : bon numéro gardé (zéros de tête compris), autre numéro écarté', keep('Pokémon JCC Méga-Rayquaza EX 138/103 FR Holo', ray) && keep('Mega Rayquaza ex 0138/0103 PCA 10', ray) && !keep('Rayquaza 13/103', ray) && !keep('Rayquaza 138/1030', ray));
ok('tri : autre langue écartée sauf si « FR » aussi', !keep('Mega Rayquaza ex 138/103 JP', ray) && keep('Mega Rayquaza ex 138/103 FR (pas JP)', ray));
const dra = R({ num: '4/102', all: 'dracaufeu|charizard', none: 'celebrations|30 ans|25th', fr: '1' });
ok('tri : réimpressions (Célébrations, 30 ans) écartées pour le Dracaufeu du Set de Base', keep('Dracaufeu 4/102 Set de Base FR', dra) && !keep('Dracaufeu Celebrations 4/102 Holo FR', dra) && !keep('Carte Pokémon Dracaufeu 4/102 30 Ans FR', dra));
const promo = R({ num: '105', all: 'mew', fr: '1' });
ok('tri : promo sans total : « 105 » seul, pas « 105/100 » ni « 1050 »', keep('Carte Pokémon Mew 105 PROMO', promo) && !keep('Mew V SR 105/100', promo) && !keep('Mew 1050', promo));
ok('tri : numéros à lettres (TG05/TG30)', numRegex('TG05/TG30').test('pikachu tg5/tg30 fr') && !numRegex('TG05/TG30').test('pikachu tg15/tg30'));
ok('tri : sans règle, tout est gardé', keep('nimporte quoi', R({})));
E.extra = ['Pikachu VMAX 044/185 FR', 'Pikachu ex 132/191 Japonais'];
x = await H(new Request('https://x/functions/v1/ebay/search?kind=card&q=Pikachu%20ex%20132%2F191&num=132%2F191&all=pikachu&fr=1'));
let tj = await x.json();
ok('recherche avec règles : seules les annonces du bon numéro et en français restent', tj.ok && tj.checked && tj.items.length === 2 && tj.items.every(i => /132\/191/.test(i.title) && !/Japonais/.test(i.title)) && tj.total === 2);
x = await H(new Request('https://x/functions/v1/ebay/search?kind=card&q=Pikachu%20ex%20132%2F191&num=999%2F999&all=pikachu'));
tj = await x.json();
ok('recherche avec règles : rien de sûr → liste vide (pas de fausse carte)', tj.ok && tj.items.length === 0 && tj.total === 0);
E.extra = null;
x = await H(new Request('https://x/functions/v1/ebay/autre'));
ok('chemin inconnu : 404', x.status === 404);

console.log(res.join('\n'));
const bad = res.filter(l => l.startsWith('✗')).length;
console.log('\n' + (res.length - bad) + ' / ' + res.length + ' tests réussis');
process.exit(bad ? 1 : 0);
