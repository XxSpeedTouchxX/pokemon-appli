// Achats Apple dans l'app iPhone (2026-12-04, porteur : « passer tous les paiements sur Apple », option A ; iap.js,
// fonction « apple », 048_paiements_apple.sql). L'App Store (module natif) et le serveur sont imités : jamais le vrai
// serveur, ni Apple, ni Stripe. Parcours : app iPhone (?store=ios), compte admin connecté (achats réservés aux admins
// tant que NOBUY_ON est vrai) ; prix lus chez Apple ; DropiPass annuel acheté → transaction envoyée au serveur, close
// seulement après sa réponse ; « Gérer mon abonnement » → page d'Apple ; recharge de PA (une seule case, 18 ans) ;
// achat annulé ; serveur injoignable (transaction laissée ouverte) puis reprise au lancement suivant ; « Restaurer mes
// achats » ; abonnement pris sur le site ; jamais d'appel à Stripe.
process.env.E2E_GRADE = '0';
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const FAKE = 'http://127.0.0.1:59996';
const Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const N = t => String(t || '').replace(/[\s  ]+/g, ' ').trim();
const KEY = 'pkm-collection-v1';
const UID = '6f1c2a30-1111-4222-8333-944455556666', EMAIL = 'ondine@exemple.fr';
const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const S = { role: 'admin', pa: 120, premium: false, store: null, first: true, verify: [], stripe: 0, down: false };
async function fake(route) {
  const req = route.request(), url = new URL(req.url()), p = url.pathname;
  const send = (status, j) => route.fulfill({ status: status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
  const auth = req.headers().authorization || '';
  if (p === '/rest/v1/rpc/game_state') {
    return send(200, { unlimited: false, admin_until: null, next_draw: '2026-12-01T19:00:00Z', shop_draw: {}, pk: 300, pa: S.pa, pk_earned: 300, pa_day: '2026-12-04', pa_streak: 1,
      pa_gain: null, today: '2026-12-04', grade: 0, booster_last: null, coin_last: null, shared: false, unlocked: [], shop: {}, buddy: 25,
      premium: S.premium ? { on: true, plan: 'year', status: 'active', until: '2027-12-04T10:00:00Z', cancel: false, customer: false } : { on: false, plan: null, status: 'none', until: null, cancel: false, customer: false } });
  }
  if (p === '/rest/v1/rpc/apple_state') return send(200, { store: S.store, product: S.store === 'apple' ? 'fr.dropicards.app.dropipass.annuel' : null, env: 'Sandbox', first: S.first, products: [] });
  if (p === '/rest/v1/rpc/pa_shop_state') return send(200, { first: S.first, bought: 0, packs: [] });
  if (p.startsWith('/functions/v1/stripe/')) { S.stripe++; return send(500, { error: 'Stripe ne doit pas être appelé dans l’app iPhone' }); }
  if (p === '/functions/v1/apple/verify') {
    const body = req.postData() ? JSON.parse(req.postData()) : {};
    S.verify.push({ auth: auth, id: body.transactionId });
    if (S.down) return send(503, { error: 'Les achats Apple ne sont pas encore configurés sur le serveur.' });
    const t = TX[body.transactionId];
    if (!t) return send(404, { error: 'Apple ne connaît pas cet achat.' });
    if (/dropipass/.test(t)) { S.premium = true; S.store = 'apple'; return send(200, { ok: true, kind: 'sub', premium: true, plan: 'year' }); }
    if (t.done) return send(200, { ok: true, kind: 'pa', pa_given: 0, already: true });
    const pa = Number(t.split('.').pop()) * (S.first ? 2 : 1); S.pa += pa; S.first = false; TX[body.transactionId] = Object.assign(new String(t), { done: true });
    return send(200, { ok: true, kind: 'pa', pa_given: pa, first: pa > 0 });
  }
  if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Ondine', age_range: '25-35', starter: 7, news_optin: false, role: S.role, status: 'active' }]);
  if (p === '/auth/v1/token') return send(200, { access_token: TOKEN, refresh_token: 'r', expires_in: 3600, user: { id: UID, email: EMAIL } });
  if (p.startsWith('/rest/v1/rpc/')) return send(200, null);
  return send(404, {});
}
const TX = {}; // numéro de transaction → produit (ce qu'Apple connaît)
// Faux module natif (@capgo/native-purchases) : l'app ne s'en sert que si navigator.webdriver est vrai.
const FAKE_PLUGIN = () => {
  const L = window.__iapLog = [];
  let n = Number(sessionStorage.getItem('iap-n') || 2000000100);
  const PRICES = { 'fr.dropicards.app.dropipass.annuel': '69,99 €', 'fr.dropicards.app.dropipass.semestriel': '39,99 €', 'fr.dropicards.app.dropipass.trimestriel': '24,99 €', 'fr.dropicards.app.dropipass.mensuel': '9,99 €',
    'fr.dropicards.app.pa.500': '5,49 €', 'fr.dropicards.app.pa.1500': '9,99 €', 'fr.dropicards.app.pa.3000': '14,99 €', 'fr.dropicards.app.pa.5000': '19,99 €' };
  window.__pkmIapFake = {
    configure: async o => { L.push(['configure', o]); },
    getProducts: async o => { L.push(['products', o.productIdentifiers.length]); return { products: o.productIdentifiers.map(id => ({ identifier: id, priceString: PRICES[id], price: Number(PRICES[id].replace(/[^\d,]/g, '').replace(',', '.')), currencyCode: 'EUR' })) }; },
    purchaseProduct: async o => {
      L.push(['buy', o]);
      if (window.__iapCancel) throw new Error('User cancelled');
      const id = String(++n); sessionStorage.setItem('iap-n', String(n));
      await window.__iapKnow(id, o.productIdentifier);
      return { transactionId: id, productIdentifier: o.productIdentifier, appAccountToken: o.appAccountToken };
    },
    finishTransaction: async o => { L.push(['finish', o.transactionId]); },
    getUnfinishedTransactions: async () => { L.push(['unfinished']); return { transactions: JSON.parse(sessionStorage.getItem('iap-open') || '[]') }; },
    restorePurchases: async () => { L.push(['restore']); },
    getPurchases: async () => { L.push(['purchases']); return { purchases: JSON.parse(sessionStorage.getItem('iap-owned') || '[]') }; },
    manageSubscriptions: async () => { L.push(['manage']); },
    addListener: (ev) => { L.push(['listen', ev]); return { remove() {} }; }
  };
};
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'fr-FR' });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
await ctx.route(FAKE + '/**', fake);
await ctx.exposeFunction('__iapKnow', (id, pid) => { TX[id] = pid; });
await ctx.addInitScript(FAKE_PLUGIN);
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
const st = k => page.evaluate(k2 => window.__pkm.st()[k2], k);
const log = () => page.evaluate(() => window.__iapLog.slice());
await page.goto(E2E + '/?start=market&store=ios' + Q, { waitUntil: 'load' }); await page.waitForTimeout(800);
await page.evaluate(([k, tok, uid, email]) => {
  const d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; localStorage.setItem(k, JSON.stringify(d));
  localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: uid, email: email, role: 'admin' }));
}, [KEY, TOKEN, UID, EMAIL]);
await page.goto(E2E + '/?start=market&debug&store=ios' + Q, { waitUntil: 'load' }); await page.waitForTimeout(1800);
const L0 = await log();
ok('lancement : transactions closes à la main (autoFinishTransactions: false), achats en suspens relus, renouvellements écoutés',
  L0.some(l => l[0] === 'configure' && l[1].autoFinishTransactions === false) && L0.some(l => l[0] === 'unfinished') && L0.some(l => l[0] === 'listen' && l[1] === 'transactionUpdated'));
ok('app iPhone : classe pkm-store-ios, pas pkm-store (les offres restent visibles)', await page.evaluate(() => document.documentElement.classList.contains('pkm-store-ios') && !document.documentElement.classList.contains('pkm-store')));

// ——— DropiPass ———
await page.click('nav button[aria-label="PK shop"]'); await page.waitForTimeout(800);
await page.locator('button[aria-label="Découvrir le DropiPass"]').click(); await page.waitForTimeout(900);
const sh = page.locator('section[aria-label="DropiPass"]');
const plans = N(await sh.locator('.pkm-prem-plans').innerText());
ok('prix d’Apple affichés : 69,99 / 39,99 / 24,99 / 9,99 €', /69,99 €/.test(plans) && /39,99 €/.test(plans) && /24,99 €/.test(plans) && /9,99 €/.test(plans) && (await log()).some(l => l[0] === 'products' && l[1] === 8));
const txt = N(await sh.innerText());
ok('Apple : « identifiant Apple », jamais Stripe', /identifiant Apple/.test(txt) && !/Stripe/.test(txt));
ok('renouvellement automatique et arrêt 24 h avant la fin (règles d’Apple)', /se renouvelle automatiquement chaque année/.test(txt) && /24 heures avant la fin/.test(txt) && /Réglages › ton nom › Abonnements/.test(txt));
ok('« Restaurer mes achats », CGV, Conditions d’utilisation, Politique de confidentialité', (await sh.locator('.pkm-prem-restore').count()) === 1 && /Conditions d’utilisation/.test(txt) && /Politique de confidentialité/.test(txt) && /Conditions générales de vente/.test(txt));
const cta = sh.locator('.pkm-prem-plans + .pkm-prem-cta');
ok('annuel : « soit 5,83 € par mois », « 49,89 € d’économie », « −42 % » (prix d’Apple)', /soit 5,83 € par mois/.test(plans) && /49,89 € d’économie/.test(plans) && /Meilleure offre · −42 %/.test(plans) && /soit 6,67 € par mois/.test(plans) && /19,95 € d’économie/.test(plans));
ok('bouton « Prendre le DropiPass · 69,99 € par an »', N(await cta.innerText()) === 'Prendre le DropiPass · 69,99 € par an');
await shot(page, 'iap-offre');
await cta.click(); await page.waitForTimeout(1500);
const L1 = await log(), buy = L1.find(l => l[0] === 'buy');
ok('achat : produit annuel, compte Dropicards en appAccountToken', buy && buy[1].productIdentifier === 'fr.dropicards.app.dropipass.annuel' && buy[1].appAccountToken === UID && buy[1].productType === 'subs');
const vi = S.verify.length - 1, fi = L1.findIndex(l => l[0] === 'finish');
ok('transaction envoyée au serveur avec le jeton du joueur, puis close (après la réponse)', S.verify[vi] && S.verify[vi].auth === 'Bearer ' + TOKEN && TX[S.verify[vi].id] === 'fr.dropicards.app.dropipass.annuel' && L1[fi] && L1[fi][1] === S.verify[vi].id);
await page.waitForTimeout(800);
ok('DropiPass ouvert : « Bienvenue dans le DropiPass ! »', /Bienvenue dans le DropiPass/.test(await st('toast') || '') && await page.evaluate(() => window.__pkm.premOn()));
const manage = sh.locator('.pkm-prem-mine + .pkm-prem-cta');
ok('« Gérer mon abonnement »', N(await manage.innerText().catch(() => '')) === 'Gérer mon abonnement');
await manage.click(); await page.waitForTimeout(400);
ok('« Gérer mon abonnement » ouvre la page des abonnements d’Apple', (await log()).some(l => l[0] === 'manage'));

// ——— Recharger mes PA ———
await sh.locator('.pkm-prem-back').click(); await page.waitForTimeout(700);
await page.evaluate(() => window.__pkm.setState({ paClaim: false, points: 'pa' })); await page.waitForTimeout(700);
await page.locator('section[aria-label="Mes PA"] button.pkm-pa-recharge').click(); await page.waitForTimeout(700);
const sec = page.locator('section[aria-label="Recharger mes PA"]');
ok('packs : prix d’Apple (500 PA à 5,49 €)', /5,49 €/.test(N(await sec.locator('.pkm-pas-pack').first().innerText())));
await sec.locator('.pkm-pas-pack').first().click(); await page.waitForTimeout(400);
const dlg = page.locator('section[aria-label="Ton achat de PA"]');
ok('récapitulatif : 5,49 €, une seule case (18 ans), pas de renonciation (affaire d’Apple)', /Total TTC 5,49 €/.test(N(await dlg.innerText())) && (await dlg.locator('input[name="pa-adult"]').count()) === 1 && (await dlg.locator('input[name="pa-waive"]').count()) === 0);
const pay = dlg.locator('.pkm-pas-pay');
await pay.click(); await page.waitForTimeout(300);
const nb = (await log()).filter(l => l[0] === 'buy').length;
ok('sans la case : rien n’est acheté, « Coche la case »', nb === 1 && /Coche la case/.test(await dlg.locator('.pkm-prem-err').innerText().catch(() => '')));
await dlg.locator('input[name="pa-adult"]').check(); await page.waitForTimeout(150);
ok('case cochée : « Acheter · 5,49 € » allumé', (await pay.getAttribute('class')).includes('pkm-pas-pay-on') && N(await pay.innerText()) === 'Acheter · 5,49 €');
await pay.click(); await page.waitForTimeout(1800);
const L2 = await log(), b2 = L2.filter(l => l[0] === 'buy').pop();
ok('achat : produit pa.500, consommable', b2[1].productIdentifier === 'fr.dropicards.app.pa.500' && b2[1].isConsumable === true && b2[1].productType === 'inapp');
ok('1re recharge doublée par le serveur : « +1 000 PA ajoutés à ton solde ! », solde relu (1 120 PA)', /\+1 000 PA ajoutés/.test(N(await st('toast'))) && Number(await st('pa')) === 1120);
ok('transaction close après le serveur', L2.filter(l => l[0] === 'finish').length === 2);

// ——— Achat annulé ———
await sec.locator('.pkm-pas-pack').nth(1).click(); await page.waitForTimeout(400);
await dlg.locator('input[name="pa-adult"]').check();
await page.evaluate(() => { window.__iapCancel = true; });
const v0 = S.verify.length;
await dlg.locator('.pkm-pas-pay').click(); await page.waitForTimeout(800);
ok('achat annulé : « Achat annulé : rien n’a été débité. », rien envoyé au serveur', /Achat annulé/.test(await st('toast') || '') && S.verify.length === v0);
await page.evaluate(() => { window.__iapCancel = false; });

// ——— Serveur injoignable : transaction laissée ouverte, reprise au lancement suivant ———
S.down = true;
await dlg.locator('.pkm-pas-pay').click(); await page.waitForTimeout(1500);
const L3 = await log(), b3 = L3.filter(l => l[0] === 'buy').pop();
const tx3 = (await page.evaluate(() => sessionStorage.getItem('iap-n')));
ok('serveur injoignable : message affiché, transaction NON close', /pas encore configurés/.test(await dlg.locator('.pkm-prem-err').innerText().catch(() => '')) && !L3.some(l => l[0] === 'finish' && l[1] === tx3) && b3[1].productIdentifier === 'fr.dropicards.app.pa.1500');
S.down = false;
await page.evaluate(([id, pid]) => sessionStorage.setItem('iap-open', JSON.stringify([{ transactionId: id, productIdentifier: pid }])), [tx3, 'fr.dropicards.app.pa.1500']);
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2500);
const L4 = await log();
ok('lancement suivant : achat en suspens vérifié puis clos, « +1 500 PA » (1re recharge déjà utilisée)', S.verify.some(v => v.id === tx3) && L4.some(l => l[0] === 'finish' && l[1] === tx3) && Number(await st('pa')) === 2620);
await page.evaluate(() => sessionStorage.removeItem('iap-open'));

// ——— Restaurer mes achats ———
const sub = Object.keys(TX).find(k => /dropipass/.test(TX[k]));
await page.evaluate(id => sessionStorage.setItem('iap-owned', JSON.stringify([{ transactionId: id, productIdentifier: 'fr.dropicards.app.dropipass.annuel' }])), sub);
S.premium = false;
await page.click('nav button[aria-label="PK shop"]'); await page.waitForTimeout(800);
await page.locator('button[aria-label="Découvrir le DropiPass"]').click(); await page.waitForTimeout(900);
await sh.locator('.pkm-prem-restore').click(); await page.waitForTimeout(1800);
const L5 = await log();
ok('« Restaurer mes achats » : achats de l’identifiant Apple renvoyés au serveur, « DropiPass restauré ! »', L5.some(l => l[0] === 'restore') && L5.some(l => l[0] === 'purchases') && /DropiPass restauré/.test(await st('toast') || '') && S.premium);

// ——— Abonnement pris sur le site ———
S.store = 'stripe';
await page.evaluate(() => window.__pkm.iapSync()); await page.waitForTimeout(600);
const nm = (await log()).filter(l => l[0] === 'manage').length;
const man2 = sh.locator('.pkm-prem-mine + .pkm-prem-cta');
ok('abonnement pris sur le site : « tu le gères depuis le site », pas de lien de paiement', /tu le gères depuis le site/.test(N(await sh.locator('.pkm-prem-mine').innerText())) && N(await man2.innerText()) === 'Abonnement pris sur le site');
await man2.click(); await page.waitForTimeout(300);
ok('… et pas de page d’Apple ouverte', (await log()).filter(l => l[0] === 'manage').length === nm);
ok('Stripe jamais appelé dans l’app iPhone', S.stripe === 0);

// ——— Tickets de retour dans l'app iPhone, « Bientôt disponible » (2026-12-28, porteur) ———
await page.locator('section[aria-label="DropiPass"] .pkm-prem-back').click().catch(() => {}); await page.waitForTimeout(600);
await page.click('nav button[aria-label="PK shop"]'); await page.waitForTimeout(800);
const tkSec = page.locator('section[aria-label="Tickets du tirage au sort"]');
ok('iPhone : les 3 tickets affichés, chacun « Bientôt disponible »', (await tkSec.locator('.pkm-shop-tk:visible').count()) === 3 && (await tkSec.locator('.pkm-shop-tk-soon:visible').count()) === 3 && /bientôt disponible/i.test(await tkSec.innerText()));
await tkSec.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'e2e/out/iap-tickets.png' });
await page.evaluate(() => { const a = window.__pkm; a.setState({ pk: 99999 }); }); await page.waitForTimeout(200);
const pkB = await st('pk'), tkB = JSON.stringify(await st('tickets') || {});
for (const [i, n] of ['Bronze', 'Argent', 'Or'].entries()) {
  await tkSec.locator('.pkm-shop-tk').nth(i).click(); await page.waitForTimeout(700);
  const d = page.locator('section[role="dialog"][aria-label="Ticket ' + n + '"]');
  ok('iPhone : fiche du ticket ' + n + ' : « Bientôt disponible », aucun achat', /bientôt disponible/i.test(await d.innerText()) && (await d.locator('.pkm-tks-buy').count()) === 0);
  if (i === 0) { await d.locator('.pkm-lotwait-soon').scrollIntoViewIfNeeded(); await page.screenshot({ path: 'e2e/out/iap-ticket-fiche.png' }); }
  await page.evaluate(() => window.__pkm.renderVals().pks.sheet.close()); await page.waitForTimeout(700);
}
await page.evaluate(() => ['ticket-bronze', 'ticket-argent', 'ticket-or'].forEach(id => window.__pkm.shopBuy(id, 'x'))); await page.waitForTimeout(200);
ok('iPhone : aucun PK dépensé, aucun ticket acheté', (await st('pk')) === pkB && JSON.stringify(await st('tickets') || {}) === tkB);
await page.evaluate(() => window.__pkm.legalOpen('pk')); await page.waitForTimeout(500);
const lpk = await page.locator('section[aria-label="Informations légales"]').innerText().catch(() => '');
ok('iPhone : règles avec les tickets (« Bientôt ») et « Google et Apple ne sont ni organisateurs »', /Ticket Bronze/.test(lpk) && /Bientôt/.test(lpk) && /ni organisateurs, ni partenaires/.test(await page.evaluate(() => JSON.stringify(window.__pkm.renderVals().legal))));
await page.evaluate(() => window.__pkm.setState({ legal: '' })); await page.waitForTimeout(300);

// ——— Compte NON admin dans l'app iPhone (2026-12-11, refus d'Apple 2.1(b) : le testeur ne trouvait pas les achats) ———
// Achats Apple ouverts à tous les comptes connectés ; le site reste fermé aux non-admins (Stripe, NOBUY_ON).
Object.assign(S, { role: 'user', premium: false, store: null, first: true });
const ctxU = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR' });
await ctxU.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
await ctxU.route(FAKE + '/**', fake);
await ctxU.exposeFunction('__iapKnow', (id, pid) => { TX[id] = pid; });
await ctxU.addInitScript(FAKE_PLUGIN);
const pu = await ctxU.newPage(); pu.on('pageerror', e => errors.push(e.message));
await pu.goto(E2E + '/?start=market&store=ios' + Q, { waitUntil: 'load' }); await pu.waitForTimeout(800);
await pu.evaluate(([k, tok, uid, email]) => {
  const d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; localStorage.setItem(k, JSON.stringify(d));
  localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: uid, email: email, role: 'user' }));
}, [KEY, TOKEN, UID, EMAIL]);
await pu.goto(E2E + '/?start=market&debug&store=ios' + Q, { waitUntil: 'load' }); await pu.waitForTimeout(1800);
ok('non admin, iPhone : compte connecté (rôle user), achats ouverts (buyLocked faux, pas de classe pkm-nobuy)',
  S.role === 'user' && await pu.evaluate(() => !window.__pkm.buyLocked() && !document.documentElement.classList.contains('pkm-nobuy') && !document.documentElement.classList.contains('pkm-nobuy-pa')));
await pu.evaluate(() => window.__pkm.push('profile')); await pu.waitForTimeout(900);
const banU = pu.locator('button.pkm-prem-banner[aria-label="Découvrir le DropiPass"]:visible');
ok('non admin, iPhone : bannière DropiPass visible dans Mon profil', (await banU.count()) >= 1);
await banU.first().click(); await pu.waitForTimeout(900);
const shU = pu.locator('section[aria-label="DropiPass"]');
const plU = N(await shU.locator('.pkm-prem-plans').innerText().catch(() => ''));
ok('non admin, iPhone : offre DropiPass ouverte avec les prix d’Apple et « Prendre le DropiPass »', await pu.evaluate(() => !!window.__pkm.st().premOpen) && /69,99 €/.test(plU) && /Prendre le DropiPass/.test(N(await shU.locator('.pkm-prem-plans + .pkm-prem-cta').innerText().catch(() => ''))) && !/arrive très bientôt/.test(N(await pu.evaluate(() => window.__pkm.st().toast || ''))));
await shU.locator('.pkm-prem-plans + .pkm-prem-cta').click(); await pu.waitForTimeout(1500);
ok('non admin, iPhone : achat du DropiPass envoyé à Apple puis vérifié par le serveur', (await pu.evaluate(() => window.__iapLog.slice())).some(l => l[0] === 'buy' && l[1].productIdentifier === 'fr.dropicards.app.dropipass.annuel') && S.premium);
await shU.locator('.pkm-prem-back').click().catch(() => {}); await pu.waitForTimeout(700);
await pu.evaluate(() => window.__pkm.setState({ paClaim: false, points: 'pa' })); await pu.waitForTimeout(700);
const reU = pu.locator('section[aria-label="Mes PA"] button.pkm-pa-recharge');
ok('non admin, iPhone : Mes PA › bouton « Recharger mes PA » visible', (await reU.count()) === 1 && await reU.isVisible());
await reU.click(); await pu.waitForTimeout(700);
const secU = pu.locator('section[aria-label="Recharger mes PA"]');
ok('non admin, iPhone : « Recharger mes PA » ouvert, 4 packs aux prix d’Apple', (await secU.locator('.pkm-pas-pack').count()) === 4 && /5,49 €/.test(N(await secU.locator('.pkm-pas-pack').first().innerText())));
await shot(pu, 'iap-non-admin-pa');
// iPad : même plateforme « ios » pour Capacitor, donc même code (storeIap).
const pad = await ctxU.newPage();
await pad.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' }; });
await pad.goto(E2E + '/?start=market&debug' + Q, { waitUntil: 'load' }); await pad.waitForTimeout(1800);
ok('iPad (Capacitor, plateforme « ios ») : app iPhone reconnue, achats ouverts au non-admin', await pad.evaluate(() => document.documentElement.classList.contains('pkm-store-ios') && !window.__pkm.buyLocked()));
await pad.close();
// Site, même compte non admin : toujours fermé (Stripe réservé aux admins).
const pw = await ctxU.newPage();
await pw.evaluate(() => sessionStorage.clear()).catch(() => {});
await pw.goto(E2E + '/?start=market&debug' + Q, { waitUntil: 'load' }); await pw.waitForTimeout(1800);
ok('site, non admin : achats toujours fermés (buyLocked vrai, « Recharger mes PA » caché)', await pw.evaluate(() => sessionStorage.getItem('pkm-store') === null && window.__pkm.buyLocked() && document.documentElement.classList.contains('pkm-nobuy-pa')));
await ctxU.close();
Object.assign(S, { role: 'admin' });

// ——— Site (sans ?store=ios) : Stripe, jamais Apple ———
const page2 = await ctx.newPage();
await page2.goto(E2E + '/?start=market&debug' + Q, { waitUntil: 'load' }); await page2.waitForTimeout(1500);
await page2.click('nav button[aria-label="PK shop"]'); await page2.waitForTimeout(800);
ok('site : tickets toujours là, sans « Bientôt disponible »', (await page2.locator('section[aria-label="Tickets du tirage au sort"]').count()) === 1 && (await page2.locator('.pkm-shop-tk-soon').count()) === 0);
ok('site : pas de classe pkm-store-ios, pas de « Restaurer mes achats »', await page2.evaluate(() => !document.documentElement.classList.contains('pkm-store-ios')) && (await page2.locator('.pkm-prem-restore').count()) === 0);

ok('aucune erreur JavaScript (' + errors.length + ')', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log(errors.join('\n'));
await browser.close();
process.exit(res.some(r => r.startsWith('✗')) ? 1 : 0);
