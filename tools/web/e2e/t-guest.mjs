// Scanner 3 cartes avant de créer un compte (2026-12-28, stratégie du porteur ; guest.js). Serveur imité, jamais le vrai.
// Nouveau visiteur : premier écran, scan sans compte, 3e carte vue, création du compte avec le total, cartes gardées.
// Une seule carte puis fermeture ; fermeture sans carte ; reprise ; compte déjà connu ; sans serveur ; essai gratuit après.
process.env.E2E_GRADE = '0';
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const FAKE = 'http://127.0.0.1:59995', Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const browser = await launch(), res = [], errors = [], ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
const N = t => String(t || '').replace(/\s+/g, ' ').trim();
const UID = '6f1c2a30-1111-4222-8333-944455556666', EMAIL = 'ondine@exemple.fr';
const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const GO = '.pkm-gs-go', ONB = 'section[aria-label^="Bienvenue"]';
const open = async (q = Q, init = null) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'fr-FR' });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|pokemontcg/, r => r.abort());
  if (!process.env.E2E_NET) await ctx.route(/tcgdex/, r => r.abort());
  await ctx.route(FAKE + '/**', route => {
    const p = new URL(route.request().url()).pathname, send = (status, j) => route.fulfill({ status: status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }, body: JSON.stringify(j) });
    if (route.request().method() === 'OPTIONS') return send(200, {});
    if (p === '/auth/v1/signup') return send(200, { access_token: TOKEN, refresh_token: 'r', expires_in: 3600, user: { id: UID, email: EMAIL, identities: [{}] } });
    if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Ondine', age_range: null, starter: null, news_optin: false, role: 'user', status: 'active' }]);
    return p.startsWith('/rest/v1/rpc/') ? send(200, null) : send(200, {});
  });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?first=1&debug' + q, { waitUntil: 'load' });
  await page.waitForSelector(ONB, { timeout: 15000 }); await page.waitForFunction(() => window.__pkmScan && window.__pkmScan.TCG.status === 'ready'); await page.waitForTimeout(1200);
  return { ctx, page };
};
const see = async (page, id, add) => {
  await page.evaluate(i => window.__pkm.scanPick(i), id); await page.waitForTimeout(3000);
  if (add) await page.evaluate(() => window.__pkm.saveScan()); else await page.evaluate(() => window.__pkmScan.SCAN.resume(window.__pkm, [], 0, ''));
  await page.waitForTimeout(700);
};
const screen = page => page.evaluate(() => window.__pkm.st().screen + '/' + (window.__pkm.st().onb || 0));
const IDS = ['sv08-238', 'me02.5-272', 'sm9-162'];

// 1. Parcours complet.
const full = async () => {
  const { ctx, page } = await open();
  ok('premier écran : « Scanner mes premières cartes », puis « Créer mon compte »', /Scanner mes premières cartes/.test(N(await page.locator(GO).innerText())) && await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Créer mon compte/.test(x.textContent)); return b.getBoundingClientRect().top > document.querySelector('.pkm-gs-go').getBoundingClientRect().top; }));
  ok('bouton visible sans défiler', await page.evaluate(() => document.querySelector('.pkm-gs-go').getBoundingClientRect().bottom < innerHeight - 40));
  await page.screenshot({ path: shot('guest-1-accueil.png') });
  await page.locator(GO).click(); await page.waitForTimeout(900);
  ok('le scan s’ouvre sans compte', (await screen(page)) === 'scan/0');
  ok('une carte à la fois (Multi-scan caché)', !(await page.locator('.pkm-ms-tabs').isVisible()));
  await page.evaluate(i => window.__pkm.scanPick(i), IDS[0]); await page.waitForTimeout(3000);
  await page.screenshot({ path: shot('guest-2-valeur.png') });
  await page.evaluate(() => window.__pkm.saveScan()); await page.waitForTimeout(4500);
  await see(page, IDS[1]);
  ok('2 cartes vues : on continue à scanner', (await screen(page)) === 'scan/0');
  await see(page, IDS[2], true); await page.waitForTimeout(6000);
  const t = N(await page.locator(ONB).innerText());
  ok('3ᵉ carte : création du compte avec le total', (await screen(page)) === 'home/2' && /Tes 3 premières cartes valent [\d\s,]+ €/.test(t) && /garder ta collection/.test(t));
  await page.screenshot({ path: shot('guest-3-compte.png') });
  await page.evaluate(() => window.__pkm.setState({ screen: 'collection', onb: 0 })); await page.waitForTimeout(500);
  ok('le reste de l’app demande toujours un compte', /\/2$/.test(await screen(page)));
  await page.locator('.pkm-onb-back').click(); await page.waitForTimeout(700);
  ok('retour au premier écran : plus de scan sans compte', (await page.locator(GO).count()) === 0);
  await page.locator('button:has-text("Créer mon compte")').click(); await page.waitForTimeout(600);
  await page.fill('input[name=email]', EMAIL); await page.fill('input[name=nickname]', 'Ondine'); await page.fill('input[name=password]', 'motdepasse8'); await page.check('input[name=age13]');
  await page.locator('.pkm-acc-go').click(); await page.waitForTimeout(1500);
  ok('compte créé : page du profil', /\/3$/.test(await screen(page)));
  ok('les 2 cartes ajoutées sont gardées', (await page.evaluate(() => window.__pkm.st().purchases.length)) === 2);
  await ctx.close();
};
// 2. Une carte puis fermeture ; reprise ; fermeture sans carte.
const early = async () => {
  const { ctx, page } = await open();
  await page.locator(GO).click(); await page.waitForTimeout(700);
  await page.locator('button[aria-label="Fermer le scan"]').click(); await page.waitForTimeout(700);
  ok('fermé sans carte : retour au premier écran', /\/1$/.test(await screen(page)) && (await page.locator(GO).count()) === 1);
  await page.locator(GO).click(); await page.waitForTimeout(700); await see(page, IDS[0]);
  await page.locator('button[aria-label="Fermer le scan"]').click(); await page.waitForTimeout(700);
  ok('fermé après 1 carte : « Ta première carte vaut … »', /Ta première carte vaut [\d\s,]+ €/.test(N(await page.locator(ONB).innerText())));
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(3000);
  ok('app rouverte : toujours le compte ou le premier écran', /\/[12]$/.test(await screen(page)));
  await page.evaluate(() => window.__pkm.setState({ onb: 1 })); await page.waitForTimeout(600);
  ok('« Continuer à scanner » proposé', /Continuer à scanner/.test(N(await page.locator(GO).innerText())));
  await page.locator('button:has-text("Créer mon compte")').click(); await page.waitForTimeout(500);
  await page.locator('button:has-text("J’ai déjà un compte")').click(); await page.waitForTimeout(400);
  ok('« J’ai déjà un compte » : page de connexion normale', /Connecte-toi/.test(N(await page.locator(ONB).innerText())));
  await ctx.close();
};
// Essai gratuit (app iPhone, trial.js) : rien avant le compte, proposé à la première carte scannée ensuite.
const trial = async () => {
  const { ctx, page } = await open(Q + '&store=ios', () => {
    window.__pkmIapFake = { configure: async () => {}, addListener: () => ({ remove() {} }), getUnfinishedTransactions: async () => ({ transactions: [] }),
      getProducts: async o => ({ products: o.productIdentifiers.map(id => ({ identifier: id, priceString: '69,99 €', price: 69.99, currencyCode: 'EUR', introEligibility: 2,
        introductoryPrice: /dropipass/.test(id) ? { paymentMode: 0, numberOfPeriods: 1, subscriptionPeriod: { numberOfUnits: 2, unit: 1 } } : null })) }) };
  });
  const ask = () => page.evaluate(() => !!window.__pkm.st().trAsk);
  await page.locator(GO).click(); await page.waitForTimeout(700);
  let early = false;
  for (const id of IDS) { await see(page, id); early = early || await ask(); }
  await page.waitForTimeout(1500);
  ok('essai gratuit : pas proposé avant le compte', !early && !(await ask()) && /\/2$/.test(await screen(page)));
  await page.fill('input[name=email]', EMAIL); await page.fill('input[name=nickname]', 'Ondine'); await page.fill('input[name=password]', 'motdepasse8'); await page.check('input[name=age13]');
  await page.locator('.pkm-acc-go').click(); await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__pkm.setState({ onb: 0, tuto: 'done' }); window.__pkm.openScan(); }); await page.waitForTimeout(900);
  await see(page, 'me02.5-288'); await page.waitForTimeout(1500);
  ok('essai gratuit : proposé à la 1re carte scannée après le compte', await ask());
  await ctx.close();
};
// 3. Sans serveur : rien ne change. Petit écran : les deux boutons tiennent.
const other = async () => {
  const { ctx, page } = await open('');
  ok('sans serveur : premier écran inchangé', (await page.locator(GO).count()) === 0);
  await ctx.close();
  const b = await open(); await b.page.setViewportSize({ width: 320, height: 568 }); await b.page.waitForTimeout(400);
  ok('petit écran : pas de débordement', await b.page.evaluate(() => { const r = document.querySelector('.pkm-gs-go').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
  await b.ctx.close();
};
for (const r of await Promise.allSettled([full(), early(), other(), trial()])) if (r.status === 'rejected') errors.push(String(r.reason && r.reason.message));
await browser.close();
console.log(res.join('\n')); if (errors.length) console.log('Erreurs : ' + errors.join(' | '));
process.exit(errors.length || res.some(r => r[0] === '✗') ? 1 : 0);
