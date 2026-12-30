// Essai gratuit du DropiPass dans l'app iPhone (2026-12-28, stratégie du porteur ; trial.js, iap.js). App Store et serveur
// imités : jamais le vrai serveur, ni Apple. Offre de 14 jours, puis de 7 jours, joueur qui n'y a plus droit, aucune offre ;
// proposition après la valeur des 3 premières cartes scannées (une fois) ; fenêtre « Accès verrouillé » ; achat ; essai en
// cours, arrêté, aucun rappel dans l'app avant le paiement ; variation de la semaine ; site inchangé.
process.env.E2E_GRADE = '0';
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const FAKE = 'http://127.0.0.1:59996', Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const N = t => String(t || '').replace(/\s+/g, ' ').trim();
const UID = '6f1c2a30-1111-4222-8333-944455556666', EMAIL = 'ondine@exemple.fr';
const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const DAY = 86400000, NOW = Date.parse('2026-12-28T12:00:00+01:00');
const NONE = { on: false, plan: null, status: 'none', until: null, cancel: false, customer: false };
const PLUGIN = intro => {
  const L = window.__iapLog = [], E = { annuel: 69.99, semestriel: 39.99, trimestriel: 24.99, mensuel: 9.99, 500: 4.99, 1500: 9.99, 3000: 14.99, 5000: 19.99 };
  window.__pkmIapFake = {
    configure: async () => {}, finishTransaction: async () => {}, addListener: () => ({ remove() {} }), getUnfinishedTransactions: async () => ({ transactions: [] }), manageSubscriptions: async () => { L.push(['manage']); },
    getProducts: async o => { L.push(['products']); return { products: o.productIdentifiers.map(id => {
      const v = E[id.split('.').pop()], sub = /dropipass/.test(id);
      return { identifier: id, priceString: v.toFixed(2).replace('.', ',') + (intro && intro.usd ? ' $US' : ' €'), price: v, currencyCode: intro && intro.usd ? 'USD' : 'EUR',
        introductoryPrice: sub && intro ? { identifier: 'intro', type: 'introductory', price: 0, priceString: '0,00 €', currencyCode: 'EUR', paymentMode: 0, numberOfPeriods: 1, subscriptionPeriod: intro.period } : null,
        introEligibility: sub && intro ? intro.ok : 0 };
    }) }; },
    purchaseProduct: async o => { L.push(['buy', o.productIdentifier]); return { transactionId: '2000000101', productIdentifier: o.productIdentifier }; }
  };
};
const W2 = { numberOfUnits: 2, unit: 1 }, D7 = { numberOfUnits: 7, unit: 0 };
const open = async ({ intro = null, premium = NONE, start = 'market', store = '&store=ios', now = NOW, mem = null, since = '2026-12-29' }) => {
  const S = { premium: premium };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|pokemontcg/, r => r.abort());
  if (!process.env.E2E_NET) await ctx.route(/tcgdex/, r => r.abort());
  await ctx.route(FAKE + '/**', route => {
    const p = new URL(route.request().url()).pathname, send = (status, j) => route.fulfill({ status: status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
    if (p === '/rest/v1/rpc/game_state') return send(200, { unlimited: false, admin_until: null, next_draw: null, shop_draw: {}, pk: 300, pa: 120, pk_earned: 300, pa_day: '2026-12-28', pa_streak: 1, pa_gain: null, today: '2026-12-28', grade: 0, booster_last: null, coin_last: null, shared: false, unlocked: [], shop: {}, buddy: 25, premium: S.premium });
    if (p === '/rest/v1/rpc/apple_state') return send(200, { store: S.premium.on ? 'apple' : null, first: true, products: [] });
    if (p === '/functions/v1/apple/verify') { S.premium = { on: true, plan: 'quarter', status: 'trialing', until: new Date(now + 14 * DAY).toISOString(), cancel: false, customer: false }; return send(200, { ok: true, kind: 'sub', premium: true, plan: 'year' }); }
    if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Ondine', age_range: '25-35', starter: 7, news_optin: false, role: 'user', status: 'active' }]);
    if (p === '/auth/v1/token') return send(200, { access_token: TOKEN, refresh_token: 'r', expires_in: 3600, user: { id: UID, email: EMAIL } });
    return p.startsWith('/rest/v1/rpc/') ? send(200, null) : send(404, {});
  });
  await ctx.addInitScript(PLUGIN, intro);
  await ctx.addInitScript(([tok, uid, email, t, m]) => {
    // Horloge décalée (elle avance normalement).
    const D = Date, off = t - D.now(); class FD extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } } window.Date = FD;
    if (sessionStorage.getItem('tr-init')) return; sessionStorage.setItem('tr-init', '1');
    localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 86400e3, uid: uid, email: email, role: 'user' }));
    if (m) localStorage.setItem('pkm-trial-v1', JSON.stringify(m));
  }, [TOKEN, UID, EMAIL, now, mem]);
  const page = await ctx.newPage(); page.setDefaultTimeout(6000); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=' + start + '&debug' + store + Q, { waitUntil: 'load' }); await page.waitForTimeout(900);
  await page.evaluate(([d0, m]) => { window.__pkm.setState({ since: d0 }); const k = 'pkm-collection-v1', d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; d.since = d0; localStorage.setItem(k, JSON.stringify(d)); if (!m) localStorage.removeItem('pkm-trial-v1'); }, [since, mem]); // date d'installation choisie ; annonce peut-être déjà passée au premier chargement
  await page.goto(E2E + '/?start=' + start + '&debug' + store + Q, { waitUntil: 'load' }); await page.waitForTimeout(2200);
  return { ctx, page, S };
};
const SH = 'section[aria-label="DropiPass"]', ASK = 'section[aria-label="Essai gratuit du DropiPass"]', HOME = 'section[aria-label="Mon essai du DropiPass"]';
const offer = async page => { await page.evaluate(() => window.__pkm.premOpen()); await page.waitForTimeout(900); return page.locator(SH); };
const size = l => l.evaluate(e => parseFloat(getComputedStyle(e).fontSize));

// Parcours indépendants, trois à la fois.
const jobs = [];
// 0. Compte Apple américain ou TestFlight : une seule monnaie dans toute l'offre (capture du porteur, 2026-12-30).
jobs.push(async () => {
  const { ctx, page } = await open({ intro: { period: W2, ok: 2, usd: true } });
  const t = N(await (await offer(page)).innerText());
  ok('prix en dollars : « 0 $US aujourd’hui, puis 24,99 $US… », aucun euro', /0 \$US aujourd’hui, puis 24,99 \$US tous les 3 mois/.test(t) && !/€/.test(t));
  await ctx.close();
});
// 1. Fêtes : 14 jours.
jobs.push(async () => {
  const { ctx, page } = await open({ intro: { period: W2, ok: 2 } });
  const sh = await offer(page), t = N(await sh.innerText());
  await page.screenshot({ path: shot('trial-1-offre-14.png') });
  ok('14 jours : un seul gros bouton « Essayer 14 jours gratuits »', (await sh.locator('.pkm-prem-cta').count()) === 1 && N(await sh.locator('.pkm-prem-cta').innerText()) === 'Essayer 14 jours gratuits');
  ok('0 € aujourd’hui, prix et date du premier paiement (11 janvier 2027)', /0 € aujourd’hui, puis 24,99 € tous les 3 mois à partir du 11 janvier 2027\./.test(t));
  ok('étapes : ni rappel ni arrêt à prévoir, premier paiement le 11 janvier', !/rappel|e-mail|Le 9 janvier|si tu arrêtes/i.test(N(await sh.locator('.pkm-tr-steps').innerText())) && /Le 11 janvier Premier paiement : 24,99 €\./.test(t) && !/rappel/i.test(t));
  ok('conditions : comment arrêter reste écrit une fois, en bas', (t.match(/arrête/g) || []).length === 1 && /au moins 24 heures avant sa fin dans Réglages/.test(t));
  ok('trimestriel en avant avec 8,33 € par mois, mensuel juste dessous, autres formules repliées', /Trimestriel soit 8,33 € par mois 24,99 € pour 3 mois Mensuel sans engagement 9,99 € par mois Voir les autres formules/.test(t) && (await sh.locator('.pkm-tr-plan').count()) === 2);
  ok('montant débité = prix le plus visible (règle d’Apple)', (await size(sh.locator('.pkm-tr-plan-xl .pkm-tr-plan-r b'))) >= 28 && (await size(sh.locator('.pkm-tr-pay'))) <= 15 && (await size(sh.locator('.pkm-tr-plan-xl .pkm-tr-plan-l small'))) <= 14);
  ok('offre de fêtes jusqu’au 6 janvier, une fois par identifiant Apple, renouvellement automatique', /14 jours au lieu de 7, jusqu’au 6 janvier/.test(t) && /une seule fois par identifiant Apple/.test(t) && /commence automatiquement/.test(t));
  ok('2XP PK : titre du porteur, « à partir de ton premier paiement »', /Double XP PK offert dès le premier mois/.test(t) && /à partir de ton premier paiement/.test(t));
  ok('bouton visible sans défiler', await sh.locator('.pkm-prem-cta').evaluate(e => e.getBoundingClientRect().bottom < innerHeight));
  await page.screenshot({ path: shot('trial-1-offre-14.png') });
  await sh.locator('.pkm-tr-plan').nth(1).click(); await page.waitForTimeout(300);
  ok('mensuel choisi : date et prix suivent', /puis 9,99 € par mois à partir du 11 janvier 2027/.test(N(await sh.innerText())));
  await sh.locator('.pkm-tr-more').click(); await page.waitForTimeout(300);
  ok('« Voir les autres formules » : 4 formules', (await sh.locator('.pkm-tr-plan').count()) === 4);
  await sh.locator('.pkm-tr-plan').nth(3).click(); await page.waitForTimeout(300);
  ok('annuel toujours proposé dans les autres formules', /puis 69,99 € par an à partir du 11 janvier 2027/.test(N(await sh.innerText())));
  await sh.locator('.pkm-tr-plan').nth(0).click(); await sh.locator('.pkm-prem-cta').click(); await page.waitForTimeout(1500);
  const u = N(await sh.innerText());
  ok('achat : formule trimestrielle demandée à Apple', (await page.evaluate(() => window.__iapLog.filter(l => l[0] === 'buy').map(l => l[1]).join())) === 'fr.dropicards.app.dropipass.trimestriel');
  ok('essai commencé : date de fin, premier paiement, gérer', /Essai gratuit jusqu’au 11 janvier/.test(u) && /Premier paiement le 11 janvier 2027 : 24,99 € tous les 3 mois\./.test(u) && !/Pour ne rien payer/.test(u) && /Gérer mon abonnement/.test(u) && !/Essayer/.test(u));
  await sh.locator('.pkm-prem-mine').scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('trial-5-en-cours.png') });
  await ctx.close();
});
// 2. À partir du 7 janvier : 7 jours, sans mention des fêtes.
jobs.push(async () => {
  const { ctx, page } = await open({ intro: { period: D7, ok: 2 }, now: Date.parse('2027-01-08T12:00:00+01:00') });
  const t = N(await (await offer(page)).innerText());
  ok('7 jours : bouton et date (15 janvier 2027), pas d’offre de fêtes', /Essayer 7 jours gratuits/.test(t) && /à partir du 15 janvier 2027/.test(t) && !/fêtes/.test(t) && !/14 jours/.test(t));
  await page.screenshot({ path: shot('trial-2-offre-7.png') });
  await ctx.close();
});
// 3. Déjà utilisé, aucune offre, site : écran habituel.
for (const [l, o] of [['essai déjà utilisé', { intro: { period: W2, ok: 1 } }], ['aucune offre chez Apple', {}], ['site', { intro: { period: W2, ok: 2 }, store: '' }]]) jobs.push(async () => {
  const { ctx, page } = await open(o);
  const sh = await offer(page), n = await sh.count(), t = n ? N(await sh.innerText()) : '';
  ok(l + ' : aucune mention d’essai, écran habituel', !/gratuit/i.test(t) && (l === 'site' || /Prendre le DropiPass · 69,99 € par an/.test(t)));
  await ctx.close();
});
// 4. Après la valeur des 3 premières cartes scannées.
jobs.push(async () => {
  const { ctx, page } = await open({ intro: { period: W2, ok: 2 }, start: 'home' });
  await page.evaluate(() => window.__pkm.openScan()); await page.waitForTimeout(900);
  const see = async (id, add) => {
    await page.evaluate(i => window.__pkm.scanPick(i), id); await page.waitForTimeout(3200);
    if (add) await page.evaluate(() => window.__pkm.saveScan()); else await page.evaluate(() => window.__pkmScan.SCAN.resume(window.__pkm, [], 0, ''));
    await page.waitForTimeout(900);
  };
  const ids = await page.evaluate(() => ['sv08-238', 'me02.5-272', 'sm9-162', 'me02.5-288'].filter(i => window.__pkmScan.TCG.item(i)));
  await see(ids[0]); await see(ids[1]);
  ok('2 cartes vues : rien n’est proposé', (await page.locator(ASK).count()) === 0);
  await see(ids[2], true); await page.waitForTimeout(6000);
  const t = N(await page.locator(ASK).innerText().catch(() => ''));
  ok('3ᵉ carte : « ' + t + ' »', /Tes 3 premières cartes valent [\d ,]+ €/.test(t) && /Essayer 14 jours gratuits/.test(t) && /puis 24,99 € tous les 3 mois à partir du 11 janvier/.test(t) && /Continuer à scanner/.test(t));
  await page.screenshot({ path: shot('trial-3-apres-scan.png') });
  await page.locator(ASK + ' .pkm-prem-cta').click(); await page.waitForTimeout(900);
  ok('bouton → écran de l’offre', (await page.locator(SH).isVisible()) && (await page.locator(ASK).count()) === 0);
  await page.evaluate(() => window.__pkm.premClose()); await page.waitForTimeout(900);
  await see(ids[3]);
  ok('proposé une seule fois', (await page.locator(ASK).count()) === 0);
  await page.evaluate(() => { for (let i = 0; i < 10; i++) window.__pkm.scanCount(); window.__pkm.setState({ scanBonus: 0, screen: 'home', stack: [] }); }); await page.waitForTimeout(500);
  await page.evaluate(() => window.__pkm.openScan()); await page.waitForTimeout(800);
  ok('scans épuisés : bouton « Essayer 14 jours gratuits »', /Essayer 14 jours gratuits/.test(N(await page.locator('section[aria-label="Accès verrouillé"]').innerText())));
  await page.screenshot({ path: shot('trial-4-verrou.png') });
  await ctx.close();
});
// 4 bis. Annonce à l'ouverture pour les joueurs déjà inscrits (validée par le porteur le 2026-12-28), jamais pour les nouveaux
// ni pendant les 7 jours d'après les fêtes.
for (const [l, since, intro, want] of [['nouveau joueur', '2026-12-29', W2, false], ['offre de 7 jours', '2026-11-10', D7, false], ['aucune offre chez Apple', '2026-11-10', null, false], ['joueur déjà inscrit', '2026-11-10', W2, true]]) jobs.push(async () => {
  const { ctx, page } = await open({ intro: intro && { period: intro, ok: 2 }, start: 'home', since: since });
  for (let i = 0; i < (want ? 12 : 3) && !(await page.locator(ASK).count()); i++) { await page.evaluate(() => window.__pkm.setState({})); await page.waitForTimeout(1200); }
  const n = await page.locator(ASK).count(), t = n ? N(await page.locator(ASK).innerText()) : '';
  ok(l + (want ? ' : annonce des 14 jours, « Plus tard »' : ' : rien ne s’ouvre'), want ? /14 jours de DropiPass gratuits/.test(t) && /Plus tard/.test(t) && !/valent/.test(t) : n === 0);
  if (want) { await page.screenshot({ path: shot('trial-8-annonce.png') }); await page.locator(ASK + ' .pkm-pas-cancel').click(); await page.reload(); await page.waitForTimeout(4500); ok('annonce : une seule fois', (await page.locator(ASK).count()) === 0); }
  await ctx.close();
});
// 5. Accueil pendant l'essai.
const trial = (days, cancel) => ({ on: true, plan: 'year', status: 'trialing', until: new Date(NOW + days * DAY).toISOString(), cancel: !!cancel, customer: false });
jobs.push(async () => {
  const { ctx, page } = await open({ premium: trial(1.9), start: 'home' });
  ok('2 jours avant : aucun rappel dans l’app', !/essai gratuit se termine|Premier paiement/i.test(N(await page.locator('body').innerText())) && (await page.locator('.pkm-tr-home-pay').count()) === 0);
  await page.screenshot({ path: shot('trial-7-sans-rappel.png') });
  const u = N(await (await offer(page)).innerText());
  ok('2 jours avant : date et prix toujours lisibles sur l’écran du DropiPass', /Premier paiement le/.test(u) && /69,99 €/.test(u));
  await ctx.close();
});
jobs.push(async () => {
  const { ctx, page } = await open({ premium: trial(1.9, true), start: 'home' });
  const t = N(await page.locator(HOME).innerText().catch(() => ''));
  ok('essai arrêté : aucun rappel de paiement', !/paiement/i.test(t));
  const u = N(await (await offer(page)).innerText());
  ok('essai arrêté : « rien ne sera débité »', /rien ne sera débité/.test(u) && !/Premier paiement le/.test(u));
  await ctx.close();
});
jobs.push(async () => {
  const { ctx, page } = await open({ premium: trial(8), start: 'home' });
  await page.evaluate(() => window.__trWeek(12.4)); await page.waitForTimeout(300);
  ok('semaine en hausse : « Ta collection a pris 12,40 € cette semaine »', /Ta collection a pris 12,40 € cette semaine/.test(N(await page.locator(HOME).innerText())));
  await page.screenshot({ path: shot('trial-6-semaine.png') });
  await page.evaluate(() => window.__trWeek(-8)); await page.waitForTimeout(300);
  ok('semaine en baisse : dit la vérité', /Ta collection a perdu 8 € cette semaine/.test(N(await page.locator(HOME).innerText())));
  await page.evaluate(() => window.__trWeek(0.4)); await page.waitForTimeout(300);
  ok('moins de 1 € : rien', (await page.locator(HOME).count()) === 0);
  await page.evaluate(() => window.__trWeek(12.4)); await page.waitForTimeout(300);
  await page.locator('.pkm-tr-home-x').click(); await page.waitForTimeout(400);
  ok('masqué au toucher', (await page.locator(HOME).count()) === 0);
  await ctx.close();
});
const work = async () => { for (let j; (j = jobs.shift());) { try { await j(); } catch (e) { ok('parcours interrompu : ' + String(e.stack || e).split('\n').filter(l => /Error|waiting|t-trial/.test(l)).join(' '), false); } } };
await Promise.all([work(), work(), work()]);
ok('aucune erreur JavaScript' + (errors.length ? ' : ' + errors[0] : ''), !errors.length);
console.log(res.join('\n')); await browser.close();
