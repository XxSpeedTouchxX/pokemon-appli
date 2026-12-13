// Tests de la fonction « ebay » (index.ts) sous Node, sans réseau ni base : un faux eBay en mémoire.
// Jamais le vrai eBay ni le vrai serveur.   node --experimental-strip-types tools/supabase/functions/ebay/test.mjs
import { makeHandler, fromEbay, cleanQuery, searchUrl, CATEGORY } from './index.ts';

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
ok('appel eBay : EBAY_FR, fr-FR, prix fixe, France, catégorie cartes, 12 au plus', sc.h['X-EBAY-C-MARKETPLACE-ID'] === 'EBAY_FR' && sc.h['Accept-Language'] === 'fr-FR' && sc.q.filter === 'buyingOptions:{FIXED_PRICE},itemLocationCountry:FR' && sc.q.category_ids === CATEGORY.card && sc.q.limit === '12' && sc.q.q === 'Pikachu ex 132/191 pokemon');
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
x = await H(new Request('https://x/functions/v1/ebay/autre'));
ok('chemin inconnu : 404', x.status === 404);

console.log(res.join('\n'));
const bad = res.filter(l => l.startsWith('✗')).length;
console.log('\n' + (res.length - bad) + ' / ' + res.length + ' tests réussis');
process.exit(bad ? 1 : 0);
