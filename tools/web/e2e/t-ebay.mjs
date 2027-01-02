// Annonces eBay de la fiche (2026-12-13, ebay.js). Le serveur est imité (page.route) : jamais le vrai serveur ni eBay.
// Bloc « Annonces eBay » séparé du « Prix du marché », cote inchangée, liens vers eBay (affiliés si le serveur le dit),
// aucun vendeur, rien gardé sur l'appareil ; fonction pas installée = bloc caché ; erreur = « Réessayer ».
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const FAKE = 'http://127.0.0.1:59992';
const Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const N = t => String(t).replace(/[\s  ]+/g, ' ').trim();
const KEY = 'pkm-collection-v1', UID = 'u-eb', EMAIL = 'dresseur@exemple.fr';
const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const IT = (i, extra) => Object.assign({ id: 'v1|' + i + '|0', title: 'Annonce eBay n° ' + i, price: 10 + i, cur: 'EUR', ship: i === 1 ? 0 : 2.5,
  img: 'https://i.ebayimg.com/images/g/' + i + '/s-l500.jpg', url: 'https://www.ebay.fr/itm/' + i, cond: 'Occasion', loc: 'FR' }, extra || {});
const S = { mode: 'ok', calls: [], aff: false };
async function fake(route) {
  const req = route.request(), url = new URL(req.url()), p = url.pathname;
  const send = (status, j) => route.fulfill({ status: status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
  if (p === '/functions/v1/ebay/search') {
    S.calls.push({ q: url.searchParams.get('q'), kind: url.searchParams.get('kind'), apikey: req.headers()['apikey'], num: url.searchParams.get('num'), all: url.searchParams.get('all'), none: url.searchParams.get('none'), fr: url.searchParams.get('fr') });
    if (S.mode === 'missing') return send(404, { error: 'not found' });
    if (S.mode === 'nokeys') return send(503, { ok: false, code: 'no_keys', error: 'Les clés eBay ne sont pas encore réglées sur le serveur.' });
    if (S.mode === 'error') return send(502, { ok: false, code: 'ebay_error', error: 'eBay ne répond pas normalement (code 500).' });
    if (S.mode === 'empty') return send(200, { ok: true, items: [], fr: false, affiliate: false, more: 'https://www.ebay.fr/sch/i.html?_nkw=x' });
    const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => IT(i, S.aff ? { url: 'https://www.ebay.fr/itm/' + i + '?campid=5338123456' } : {}));
    return send(200, { ok: true, items: items, fr: true, affiliate: S.aff, more: 'https://www.ebay.fr/sch/i.html?_nkw=' + encodeURIComponent(url.searchParams.get('q')) + (S.aff ? '&campid=5338123456' : '') });
  }
  if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Sacha', age_range: '25-35', starter: 25, news_optin: false, role: 'user', status: 'active' }]);
  return send(404, {});
}
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|ebayimg/, r => r.abort());
await ctx.route(FAKE + '/**', fake);
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?debug' + Q, { waitUntil: 'load' }); await page.waitForTimeout(800);
await page.evaluate(([k, tok, uid, email]) => {
  const d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; localStorage.setItem(k, JSON.stringify(d));
  localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: uid, email: email, role: 'user' }));
}, [KEY, TOKEN, UID, EMAIL]);
await page.goto(E2E + '/?debug' + Q, { waitUntil: 'load' });
await page.waitForFunction(() => window.__pkm && window.__pkmEb, null, { timeout: 15000 });
await page.waitForTimeout(2500);

const ID = 'ex8-107';
// Depuis le 2026-12-18 (porteur) : annonces repliées sous la ligne eBay du prix du marché, flèche comme Vinted.
const openFiche = async () => { await page.evaluate(() => window.__pkm.fiClose()); await page.waitForTimeout(200); await page.evaluate(id => window.__pkm.fiOpen(id), ID); await page.waitForTimeout(1500); };
const open = async () => { await openFiche(); await page.waitForTimeout(1200); const b = fi.locator('button.pkm-fm-tog-eb'); if (await b.count()) { await b.click(); await page.waitForTimeout(400); } };
const fi = page.locator('section.pkm-fi'), box = fi.locator('section.pkm-ebl');
const coteTxt = async () => N((await fi.locator('section.pkm-fm .pkm-fm-row').allInnerTexts()).join(' | '));

// 1. Fonction pas installée sur le serveur : bloc caché, prix du marché intact.
S.mode = 'missing';
await open();
const mkt0 = await coteTxt();
ok('fonction absente : demande envoyée dès l’ouverture de la fiche avec la clé publique, bloc caché', S.calls.length === 1 && S.calls[0].apikey === 'test' && (await box.count()) === 0 && (await fi.locator('button.pkm-fm-tog-eb').count()) === 0 && /Dropicards/.test(mkt0));

// 2. Annonces en place.
S.mode = 'ok'; S.calls = [];
await page.evaluate(() => window.__pkmEb.memo.clear());
await open();
await page.waitForSelector('section.pkm-ebl .pkm-ebl-card', { timeout: 8000 });
const t = N(await box.innerText());
ok('recherche = nom imprimé + numéro, type carte', S.calls.length === 1 && S.calls[0].kind === 'card' && /\d+\/\d+/.test(S.calls[0].q));
ok('règles de tri envoyées : numéro imprimé, nom du Pokémon, français, réimpressions écartées', S.calls[0].num && S.calls[0].q.includes(S.calls[0].num) && S.calls[0].all.length > 2 && S.calls[0].fr === '1' && /celebrations/.test(S.calls[0].none));
ok('bloc « Annonces eBay » ouvert par la flèche : titre, « 8 annonces », vendeurs en France, prix demandés', /Annonces en cours 8 annonces/.test(t) && (await box.locator('.pkm-ebl-card').count()) === 8 && /Vendeurs en France · prix demandés/.test(t));
ok('annonce : titre, prix, livraison gratuite ou payante', /Annonce eBay n° 1 11 € Livraison gratuite/.test(t) && /12 € \+ 2,50 € de livraison/.test(t));
const a1 = box.locator('.pkm-ebl-card').first();
ok('annonce : lien eBay, nouvelle page, rel sponsored', (await a1.getAttribute('href')) === 'https://www.ebay.fr/itm/1' && (await a1.getAttribute('target')) === '_blank' && /sponsored/.test(await a1.getAttribute('rel')));
ok('« Voir toutes les annonces sur eBay » vers ebay.fr', /^https:\/\/www\.ebay\.fr\/sch\//.test(await box.locator('a.pkm-ebl-more').getAttribute('href')));
ok('mention : jamais comptés dans la cote ; pas de mention d’affiliation sans campagne', /jamais comptés dans la cote/.test(t) && !/Liens affiliés/.test(t));
ok('annonces juste sous la ligne eBay du prix du marché, flèche « Masquer les annonces eBay » (2026-12-18)', (await coteTxt()) === mkt0 && await page.evaluate(() => { const r = document.querySelector('section.pkm-fm a.pkm-fm-eb'), d = r && r.nextElementSibling; const b = d && d.querySelector('button.pkm-fm-tog-eb'); return !!(d && d.querySelector('section.pkm-ebl') && b && /Masquer les annonces eBay/.test(b.textContent) && b.getAttribute('aria-expanded') === 'true'); }));
await openFiche(); await page.waitForTimeout(600);
ok('fiche rouverte : annonces repliées, flèche « Voir les annonces eBay (8) »', (await box.count()) === 0 && /Voir les annonces eBay \(8\)/.test(N(await fi.locator('button.pkm-fm-tog-eb').innerText())));
await fi.locator('button.pkm-fm-tog-eb').click(); await page.waitForTimeout(400);
ok('rien d’eBay gardé sur l’appareil', await page.evaluate(() => !Object.keys(localStorage).some(k => /Annonce eBay|ebay\.fr\/itm/.test(localStorage.getItem(k) || ''))));
await page.screenshot({ path: shot('ebay-1.png') });
await box.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
await page.screenshot({ path: shot('ebay-2.png') });

// 2 bis. Règles selon la carte (2026-12-13, porteur : Mew B/RGB du 30ᵉ). Calculées par l'app, sans appel.
const specs = await page.evaluate(() => {
  const g = id => window.__pkmEb.item(id);
  const out = {};
  for (const id of ['30th-B', '30th-c-001', 'me06-138', 'base1-4', 'mep-105']) { const p = g(id); out[id] = p ? window.__pkmEb.spec(p, false) : null; }
  out.dsp = window.__pkmEb.spec({ real: true, type: 'sealed', code: 'DSP', name: 'Display Règne Delta (36 boosters)', setName: 'Règne Delta' }, true);
  return out;
});
const sp = specs['30th-B'], cl = specs['30th-c-001'], rq = specs['me06-138'], b4 = specs['base1-4'];
ok('Mew B/RGB : recherche « Mew RGB 30 ans », « rgb » et la couleur bleue exigés, rouge et vert écartés',
  sp && /RGB 30 ans/.test(sp.q) && sp.all.some(g => g.includes('rgb')) && sp.all.some(g => g.includes('bleu')) && sp.none.includes('r/rgb') && sp.none.includes('g/rgb') && !sp.num);
ok('réimpression des 30 ans : « 30 ans » exigé ; Dracaufeu du Set de Base : réimpressions écartées',
  cl && cl.all.some(g => g.includes('30 ans')) && /4\/102/.test(cl.num) && b4 && b4.num === '4/102' && b4.none.includes('30 ans') && b4.none.includes('celebrations') && b4.all[0].includes('dracaufeu'));
ok('promo récente (Mew MEP 105, vendue dans un coffret des 30 ans) : « 30 ans » permis, numéro « 105 »', specs['mep-105'] && specs['mep-105'].num === '105' && !specs['mep-105'].none.includes('30 ans'));
const ds = specs.dsp;
ok('display : « display » et l’extension exigés, demi-display, lot, kit et boîte vide écartés',
  ds && ds.q === 'Display Règne Delta' && ds.all.some(g => g.includes('display')) && ds.all.some(g => g.includes('regne delta')) && ['demi', 'lot', 'kit', 'vide', '1x booster'].every(w => ds.none.includes(w)));
ok('Méga-Rayquaza-ex 138/103 : nom « rayquaza », numéro exigé', rq && rq.num === '138/103' && rq.all[0].includes('rayquaza'));

// 3. Fiche rouverte : mémoire de la session, pas de nouvel appel.
await open();
ok('fiche rouverte : annonces gardées en mémoire, aucun nouvel appel', S.calls.length === 1 && (await box.locator('.pkm-ebl-card').count()) === 8);

// 4. Campagne d'affiliation réglée sur le serveur.
S.aff = true;
await page.evaluate(() => window.__pkmEb.memo.clear());
await open(); await page.waitForSelector('section.pkm-ebl .pkm-ebl-card', { timeout: 8000 });
await box.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('ebay-affiliation.png') });
ok('affiliation : mention « Publicité » au-dessus de la première annonce', await page.evaluate(() => { const a = document.querySelector('section.pkm-ebl .pkm-ebl-aff'), c = document.querySelector('section.pkm-ebl .pkm-ebl-card'); return !!(a && c && /^Publicité/.test(a.textContent.trim()) && a.getBoundingClientRect().bottom <= c.getBoundingClientRect().top); }));
{
  const l = await page.evaluate(() => { const E = window.__pkmEb, app = { setState() {} }, p = E.item('me02.5-276') || E.item('sv03.5-025'); E.view(app, p, false, true, 'en'); return p && p.id; });
  await page.waitForTimeout(600);
  const v = await page.evaluate(id => { const E = window.__pkmEb, x = E.view({ setState() {} }, E.item(id), false, true, 'en'); return { u: x.moreUrl, aff: x.aff }; }, l);
  ok('carte anglaise : « Voir toutes les annonces » affilié aussi', v.aff && /English/.test(decodeURIComponent(v.u)) && /&campid=5338123456$/.test(v.u));
}
ok('affiliation : liens affiliés et mention « Liens affiliés »', /campid=/.test(await box.locator('.pkm-ebl-card').first().getAttribute('href')) && /Liens affiliés/.test(N(await box.innerText())));
S.aff = false;

// 5. Aucune annonce, puis erreur avec « Réessayer », puis clés pas encore réglées.
S.mode = 'empty';
await page.evaluate(() => window.__pkmEb.memo.clear());
await open();
ok('aucune annonce : message clair et lien vers eBay', /Aucune annonce eBay correspondant exactement à cette carte/.test(N(await box.innerText())) && (await box.locator('a.pkm-ebl-more').count()) === 1);
S.mode = 'error';
await page.evaluate(() => window.__pkmEb.memo.clear());
await open();
ok('erreur eBay : message et « Réessayer »', /eBay ne répond pas normalement/.test(N(await box.innerText())) && (await box.locator('button.pkm-ebl-retry').count()) === 1);
S.mode = 'ok';
await box.locator('button.pkm-ebl-retry').click();
await page.waitForSelector('section.pkm-ebl .pkm-ebl-card', { timeout: 8000 });
ok('« Réessayer » recharge les annonces', (await box.locator('.pkm-ebl-card').count()) === 8);
S.mode = 'nokeys';
await page.evaluate(() => window.__pkmEb.memo.clear());
await open();
ok('clés pas encore réglées : bloc caché', (await box.count()) === 0);

// 6. Écran du scan (2026-12-17, porteur) : annonces eBay sous « Pas la bonne carte ? », avant l'ajout.
S.mode = 'ok';
await page.evaluate(() => { window.__pkmEb.memo.clear(); window.__pkm.fiClose(); });
await page.evaluate(() => window.__pkm.tab ? null : null);
await page.goto(E2E + '/?debug&start=scan' + Q, { waitUntil: 'load' }); await page.waitForFunction(() => window.__pkm && window.__pkmEb, null, { timeout: 15000 }); await page.waitForTimeout(1500);
S.calls = [];
await page.evaluate(id => window.__pkm.scanPick(id), ID);
const sr = page.locator('section[aria-label="Résultat du scan"]');
await page.waitForSelector('section[aria-label="Résultat du scan"] section.pkm-ebl .pkm-ebl-card', { timeout: 10000 }).catch(() => {});
const sbox = sr.locator('section.pkm-ebl');
ok('scan : bloc « Annonces eBay » avec 8 annonces, sous « Pas la bonne carte ? »', (await sbox.locator('.pkm-ebl-card').count()) === 8 && S.calls.length === 1 && S.calls[0].kind === 'card'
  && await page.evaluate(() => { const b = document.querySelector('section[aria-label="Résultat du scan"] section.pkm-ebl'); const w = [...document.querySelectorAll('section[aria-label="Résultat du scan"] button')].find(x => /Pas la bonne carte/.test(x.textContent)); return !!(b && w && (w.compareDocumentPosition(b) & 4)); }));
await sbox.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
await page.screenshot({ path: shot('ebay-scan.png') });

ok('aucune erreur JavaScript', errors.length === 0);
if (errors.length) console.log(errors.join('\n'));
// Annonces de la carte anglaise ou japonaise (2026-12-29, porteur : même interface que le français).
S.mode = 'ok';
await page.goto(E2E + '/?debug' + Q, { waitUntil: 'load' }); await page.waitForFunction(() => window.__pkm && window.__pkmEb, null, { timeout: 15000 }); await page.waitForTimeout(2500);
await page.evaluate(() => window.__pkm.fiOpen('sv03.5-199')); await page.waitForTimeout(1200);
for (const [label, num, word, no] of [['Anglais', '199/165', 'english', 'japanese'], ['Japonais', '201/165', 'japanese', 'english']]) {
  const fm = page.locator('section.pkm-fi section.pkm-fm'); await fm.getByRole('radio', { name: label }).click(); await page.waitForTimeout(1500);
  const c = S.calls[S.calls.length - 1], t = fm.locator('.pkm-fm-tog-eb'); await t.click(); await page.waitForTimeout(400);
  const n = await fm.locator('#pkm-fm-ebl a.pkm-ebl-card').count(), more = await fm.locator('#pkm-fm-ebl a.pkm-ebl-more').getAttribute('href');
  ok(label + ' : ' + n + ' annonces eBay, « ' + c.q + ' », numéro ' + c.num + ', mot de la langue exigé', n === 8 && c.q === 'Charizard ex ' + num && c.num === num && c.all.split(';').some(g => g.split('|').includes(word)) && c.none.split('|').includes(no) && !c.fr);
  ok(label + ' : « Voir toutes » avec la langue', decodeURIComponent(more).endsWith('Charizard ex ' + num + ' ' + word[0].toUpperCase() + word.slice(1)));
}
await page.screenshot({ path: shot('ebay-ja.png') });
console.log(res.join('\n'));
await browser.close();
const bad = res.filter(l => l.startsWith('✗')).length;
console.log('\n' + (res.length - bad) + ' / ' + res.length + ' tests réussis');
process.exit(bad ? 1 : 0);
