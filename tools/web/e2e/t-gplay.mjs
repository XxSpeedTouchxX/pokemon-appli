// Achats Google Play dans l'app Android (2026-12-31, porteur : « que tout soit similaire à ce qui se passe sur Apple, mais
// sur Android » ; iap.js, fonction « google », 071_paiements_google.sql, docs/60). Google Play (module natif) et le serveur
// sont imités. Parcours d'un joueur NON admin : essai gratuit de 14 jours (offre de Google), DropiPass, recharge de PA,
// paiement en attente, achat déjà payé repris, serveur injoignable, abonnement pris sur iPhone ; Radar, PK shop et
// historique ouverts comme sur iPhone ; ancienne app Android (sans « GP/1 ») inchangée : aucune offre.
process.env.E2E_GRADE = '0';
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const FAKE = 'http://127.0.0.1:59995', Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 DropicardsApp/Android';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const N = t => String(t || '').replace(/[\s  ]+/g, ' ').trim();
const UID = '6f1c2a30-1111-4222-8333-944455556666', EMAIL = 'ondine@exemple.fr', P = 'fr.dropicards.app.';
const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const S = { pa: 120, prem: null, store: null, first: true, verify: [], other: 0, down: false }, TX = {};
async function fake(route) {
  const req = route.request(), p = new URL(req.url()).pathname;
  const send = (status, j) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
  if (p === '/rest/v1/rpc/game_state') return send(200, { unlimited: false, admin_until: null, next_draw: '2027-01-01T19:00:00Z', shop_draw: {}, pk: 300, pa: S.pa, pk_earned: 300, pa_day: '2026-12-31', pa_streak: 1, pa_gain: null, today: '2026-12-31', grade: 0,
    booster_last: null, coin_last: null, shared: false, unlocked: [], shop: {}, buddy: 25, premium: S.prem ? { on: true, plan: 'quarter', status: S.prem, until: '2027-12-14T10:00:00Z', cancel: false, customer: false } : { on: false, plan: null, status: 'none', until: null, cancel: false, customer: false } });
  if (p === '/rest/v1/rpc/apple_state') return send(200, { store: S.store, product: null, env: 'Sandbox', first: S.first, products: [] });
  if (p === '/rest/v1/rpc/pa_shop_state') return send(200, { first: S.first, bought: 0, packs: [] });
  if (p.startsWith('/functions/v1/stripe/') || p.startsWith('/functions/v1/apple/')) { S.other++; return send(500, { error: 'jamais ici' }); }
  if (p === '/functions/v1/google/verify') {
    const b = JSON.parse(req.postData() || '{}'); S.verify.push(b);
    if (S.down) return send(503, { error: 'Les achats Google Play ne sont pas encore configurés sur le serveur.' });
    const t = TX[b.token];
    if (!t || (b.kind === 'sub') !== /dropipass/.test(t.pid)) return send(404, { error: 'Google ne connaît pas cet achat.' });
    if (b.kind === 'sub') { S.prem = 'trialing'; S.store = 'google'; return send(200, { ok: true, kind: 'sub', premium: true, plan: 'quarter', trial: true }); }
    if (t.done) return send(200, { ok: true, kind: 'pa', pa_given: 0, already: true });
    const n = Number(t.pid.split('.').pop()) * (S.first ? 2 : 1); S.pa += n; S.first = false; t.done = true;
    return send(200, { ok: true, kind: 'pa', pa_given: n, first: true });
  }
  if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Ondine', age_range: '25-35', starter: 7, news_optin: false, role: 'user', status: 'active' }]);
  if (p === '/auth/v1/token') return send(200, { access_token: TOKEN, refresh_token: 'r', expires_in: 3600, user: { id: UID, email: EMAIL } });
  if (p.startsWith('/rest/v1/rpc/')) return send(200, null);
  return send(404, {});
}
// Faux module natif, réponses calquées sur @capgo/native-purchases 8.11.2 pour Android (une ligne par offre).
const PLUGIN = () => {
  const L = window.__iapLog = [], A = 'fr.dropicards.app.', open = () => JSON.parse(sessionStorage.getItem('g-open') || '[]');
  const SUB = { annuel: 69.99, semestriel: 39.99, trimestriel: 24.99, mensuel: 9.99 }, PA = { 500: 4.99, 1500: 9.99, 3000: 14.99, 5000: 19.99 };
  const money = v => ({ price: v, priceString: v.toFixed(2).replace('.', ',') + ' €', currencyCode: 'EUR' });
  window.__pkmIapFake = {
    configure: async o => { L.push(['configure', o]); },
    getProducts: async o => {
      L.push(['products', o.productType, o.productIdentifiers.length]);
      if (o.productType === 'inapp') return { products: o.productIdentifiers.map(id => ({ identifier: id, ...money(PA[id.split('.').pop()]) })) };
      return { products: o.productIdentifiers.flatMap(id => {
        const k = id.split('.').pop(), base = { planIdentifier: id, identifier: k, ...money(SUB[k]), introEligibility: 0 };
        const rows = [{ ...base, offerToken: 'base-' + k, offerId: null, introductoryPrice: null }];
        if (!window.__noTrial) rows.push({ ...base, offerToken: 'essai-' + k, offerId: 'essai', introductoryPrice: { price: 0, paymentMode: 0, numberOfPeriods: 1, subscriptionPeriod: { numberOfUnits: 2, unit: 1 } } });
        return rows;
      }) };
    },
    purchaseProduct: async o => {
      L.push(['buy', o]);
      const m = window.__mode; window.__mode = '';
      if (m === 'annulé') throw Object.assign(new Error('Purchase is not purchased'), { code: 'USER_CANCELED' });
      if (m === 'attente') throw Object.assign(new Error('Purchase is pending'), { code: 'PURCHASE_PENDING' });
      if (m === 'déjà') throw Object.assign(new Error('Purchase is not purchased'), { code: 'ITEM_ALREADY_OWNED' });
      const id = 'jeton.google-essai_' + Date.now() + '.' + L.length;
      await window.__know(id, o.productIdentifier);
      return { transactionId: id, purchaseToken: id, productIdentifier: o.productIdentifier, purchaseState: '1' };
    },
    finishTransaction: async o => { L.push(['finish', o]); },
    getUnfinishedTransactions: async () => ({ transactions: open() }),
    restorePurchases: async () => { L.push(['restore']); },
    getPurchases: async () => { L.push(['purchases']); return { purchases: open() }; },
    manageSubscriptions: async () => { L.push(['manage']); },
    addListener: (ev, f) => { window.__tx = f; return { remove() {} }; }
  };
};
const open = async (ua, before) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', userAgent: ua });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
  await ctx.route(FAKE + '/**', fake);
  await ctx.exposeFunction('__know', (id, pid) => { TX[id] = { pid }; });
  await ctx.addInitScript(PLUGIN); if (before) await ctx.addInitScript(before);
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=market' + Q, { waitUntil: 'load' }); await page.waitForTimeout(600);
  await page.evaluate(([tok, uid, email]) => {
    const k = 'pkm-collection-v1', d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; localStorage.setItem(k, JSON.stringify(d));
    localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid, email, role: 'user' }));
  }, [TOKEN, UID, EMAIL]);
  await page.goto(E2E + '/?start=market&debug' + Q, { waitUntil: 'load' }); await page.waitForTimeout(1800);
  return page;
};
const cls = p => p.evaluate(() => document.documentElement.className);

// ——— Ancienne app Android (version 12, sans « GP/1 ») : rien ne change ———
const old = await open(UA);
ok('app Android d’avant : aucune offre (pkm-store), Google jamais interrogé', /pkm-store(\s|$)/.test(await cls(old)) && !(await old.evaluate(() => window.__iapLog.length)) && !(await old.evaluate(() => { window.__pkm.premOpen(); return window.__pkm.st().premOpen; })));
await old.context().close();

// ——— Nouvelle app Android ———
const page = await open(UA + ' GP/1');
const st = k => page.evaluate(k2 => window.__pkm.st()[k2], k), log = () => page.evaluate(() => window.__iapLog.slice()), err = k => st(k);
ok('app Android avec achats : offres visibles, ni classe iPhone, ni « Bientôt disponible »', !/pkm-store|pkm-nobuy/.test(await cls(page)));
const L0 = await log();
ok('produits demandés à Google en deux fois (4 abonnements, 4 recharges), rien de clos sans le serveur', L0.some(l => l[1] === 'subs' && l[2] === 4) && L0.some(l => l[1] === 'inapp' && l[2] === 4) && L0.some(l => l[0] === 'configure' && l[1].autoFinishTransactions === false));
await page.evaluate(() => window.__pkm.setState({ trAsk: false }));
await page.click('nav button[aria-label="PK shop"]'); await page.waitForTimeout(700);
ok('PK shop, Radar, pré-gradation, historique, vitrine : « Réservé au DropiPass » comme sur iPhone, plus de « bientôt disponible dans cette version »', (await page.locator('section.pkm-shop-item').count()) === 3 && /Réservé au DropiPass/i.test(await page.evaluate(() => document.body.innerText)) && !/dans cette version|Pré-gradation bientôt/i.test(await page.evaluate(() => { const seen = new Set(); return JSON.stringify(window.__pkm.renderVals(), (k, v) => { if (v && typeof v === 'object') { if (seen.has(v)) return; seen.add(v); } return v; }); })));
await page.evaluate(() => window.__pkm.premOpen()); await page.waitForTimeout(900);
const sh = page.locator('section[aria-label="DropiPass"]'), txt = N(await sh.innerText());
ok('essai gratuit de Google : « Essayer 14 jours gratuits », 24,99 € ensuite', /Essayer 14 jours gratuits/.test(txt) && /24,99 €/.test(txt));
ok('mots de Google Play, jamais Apple, App Store ni Stripe', /compte Google/.test(txt) && /Play Store › ta photo › Paiements et abonnements/.test(txt) && !/Apple|App Store|Stripe|Réglages › ton nom/.test(txt));
await shot(page, 'gplay-essai');
await sh.locator('button:has-text("Essayer 14 jours gratuits")').first().click(); await page.waitForTimeout(1500);
const b1 = (await log()).find(l => l[0] === 'buy');
ok('achat : formule trimestrielle, offre d’essai, compte Dropicards', b1 && b1[1].productIdentifier === P + 'dropipass.trimestriel' && b1[1].planIdentifier === 'trimestriel' && b1[1].offerToken === 'essai-trimestriel' && b1[1].appAccountToken === UID && b1[1].autoAcknowledgePurchases === false);
ok('serveur « google » appelé avec le jeton, l’app ne clôt rien elle-même', S.verify.length === 1 && S.verify[0].kind === 'sub' && /^jeton/.test(S.verify[0].token) && !(await log()).some(l => l[0] === 'finish'));
ok('DropiPass ouvert, « Ton essai gratuit commence »', /essai gratuit commence/.test(await st('toast') || '') && await page.evaluate(() => window.__pkm.premOn()));
await sh.locator('button:has-text("Gérer mon abonnement")').first().click(); await page.waitForTimeout(300);
ok('« Gérer mon abonnement » : page de Google Play', (await log()).some(l => l[0] === 'manage'));
S.store = 'apple'; await page.evaluate(() => window.__pkm.iapSync()); await page.waitForTimeout(400);
await sh.locator('button:has-text("Comment gérer mon abonnement")').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(200);
ok('abonnement pris sur iPhone : dit où le gérer', /gère-le sur ton iPhone/.test(N(await st('toast')))); S.store = 'google';

// ——— Recharges ———
await page.evaluate(() => { window.__pkm.setState({ premOpen: false, paClaim: false, points: 'pa' }); }); await page.waitForTimeout(600);
await page.locator('section[aria-label="Mes PA"] button.pkm-pa-recharge').click(); await page.waitForTimeout(600);
const sec = page.locator('section[aria-label="Recharger mes PA"]'), dlg = page.locator('section[aria-label="Ton achat de PA"]');
await sec.locator('.pkm-pas-pack').first().click(); await page.waitForTimeout(400);
const ask = N(await dlg.innerText());
ok('recharge : 4,99 €, compte Google, une seule case', /4,99 €/.test(ask) && /compte Google/.test(ask) && !/Apple|Stripe/.test(ask) && (await dlg.locator('input[type=checkbox]').count()) === 1);
await dlg.locator('input[name="pa-adult"]').check();
const pay = async mode => { await page.evaluate(m => { window.__mode = m; }, mode || ''); await page.evaluate(() => window.__pkm.iapBuy('pa', 'pa_500')); await page.waitForTimeout(900); };
await pay('annulé'); ok('annulé (code de Google) : rien débité, rien envoyé', /Achat annulé/.test(await st('toast')) && S.verify.length === 1);
await pay('attente'); ok('paiement en attente : dit clairement', /en attente chez Google Play/.test(await err('paErr')));
await page.evaluate(() => window.__tx({ transactionId: 'jeton.en.attente.google.123', productIdentifier: 'fr.dropicards.app.pa.500', purchaseState: '2' })); await page.waitForTimeout(300);
ok('signal de paiement en attente : pas envoyé au serveur', S.verify.length === 1);
S.down = true; await pay();
const lost = S.verify[S.verify.length - 1].token;
ok('serveur injoignable : message, PA pas encore ajoutés', /pas encore configurés/.test(await err('paErr')) && S.pa === 120);
S.down = false; await page.evaluate(t => sessionStorage.setItem('g-open', JSON.stringify([{ transactionId: t, productIdentifier: 'fr.dropicards.app.pa.500', purchaseState: '1' }])), lost);
await pay('déjà'); await page.waitForTimeout(600);
ok('« déjà acheté » chez Google : achat repris, 1re recharge doublée (+1 000 PA)', S.pa === 1120 && /\+1 000 PA/.test(N(await st('toast'))) && S.verify[S.verify.length - 1].kind === 'pa');
await page.evaluate(() => sessionStorage.removeItem('g-open'));
await page.evaluate(() => window.__pkm.setState({ paAdult: true })); await pay();
ok('achat normal : +500 PA', S.pa === 1620);
await page.evaluate(() => window.__pkm.iapRestore()); await page.waitForTimeout(600);
ok('« Restaurer » sans achat : « sur ce compte Google »', /sur ce compte Google/.test(await st('toast')));
await page.context().close();

// ——— Joueur sans droit à l'essai : prix normal, formule de base ———
Object.assign(S, { prem: null, store: null });
const p2 = await open(UA + ' GP/1', () => { window.__noTrial = true; });
await p2.evaluate(() => window.__pkm.premOpen()); await p2.waitForTimeout(900);
const s2 = p2.locator('section[aria-label="DropiPass"]'), t2 = N(await s2.innerText());
ok('sans essai : 69,99 / 39,99 / 24,99 / 9,99 €, « Prendre le DropiPass »', /69,99 €.*39,99 €.*24,99 €.*9,99 €/.test(t2) && /Prendre le DropiPass · 69,99 €/.test(t2) && !/gratuits/.test(t2) && !/Apple|App Store|Stripe/.test(t2));
await shot(p2, 'gplay-offre');
await s2.locator('.pkm-prem-plans + .pkm-prem-cta').click(); await p2.waitForTimeout(1200);
ok('… achat avec la formule de base', (await p2.evaluate(() => window.__iapLog.slice())).some(l => l[0] === 'buy' && l[1].offerToken === 'base-annuel' && l[1].planIdentifier === 'annuel'));
await p2.context().close();
ok('ni Stripe ni Apple appelés', S.other === 0);
ok('aucune erreur JavaScript (' + errors.length + ')', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log(errors.join('\n'));
await browser.close();
process.exit(res.some(r => r.startsWith('✗')) ? 1 : 0);
