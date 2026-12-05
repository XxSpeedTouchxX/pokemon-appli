// Devise des prix d'Apple dans l'app iPhone (2026-12-05, porteur : TestFlight affichait « 59,99 $US » à côté de « soit
// 5,83 € par mois » et « 49,89 € d'économie »). Les lignes « soit … par mois », « … d'économie » et le % de réduction
// sont calculés sur les prix d'Apple, dans leur devise, au format de l'appareil ; sans devise (ou prix pas encore
// chargés), elles sont masquées. Jamais d'euros à côté d'une autre monnaie. App Store et serveur imités.
process.env.E2E_GRADE = '0';
const { launch, BASE: E2E } = await import('./helpers.mjs');
const FAKE = 'http://127.0.0.1:59995';
const Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const N = t => String(t || '').replace(/[\s  ]+/g, ' ').trim();
const KEY = 'pkm-collection-v1';
const UID = '6f1c2a30-1111-4222-8333-944455556667', EMAIL = 'ondine2@exemple.fr';
const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
async function fake(route) {
  const p = new URL(route.request().url()).pathname;
  const send = (status, j) => route.fulfill({ status: status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
  if (p === '/rest/v1/rpc/game_state') return send(200, { unlimited: false, pk: 300, pa: 100, pk_earned: 300, pa_day: '2026-12-05', pa_streak: 1, today: '2026-12-05', grade: 0, unlocked: [], shop: {}, buddy: 25, premium: { on: false, plan: null, status: 'none' } });
  if (p === '/rest/v1/rpc/apple_state') return send(200, { store: null, first: true, products: [] });
  if (p === '/rest/v1/rpc/pa_shop_state') return send(200, { first: true, bought: 0, packs: [] });
  if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Ondine', age_range: '25-35', starter: 7, news_optin: false, role: 'admin', status: 'active' }]);
  if (p.startsWith('/rest/v1/rpc/')) return send(200, null);
  return send(404, {});
}
// Faux module d'achat : prix en dollars (ou sans devise), comme TestFlight sur un compte Sandbox américain.
const FAKE_PLUGIN = mode => {
  const USD = { 'fr.dropicards.app.dropipass.annuel': 59.99, 'fr.dropicards.app.dropipass.semestriel': 34.99, 'fr.dropicards.app.dropipass.trimestriel': 19.99, 'fr.dropicards.app.dropipass.mensuel': 7.99,
    'fr.dropicards.app.pa.500': 4.99, 'fr.dropicards.app.pa.1500': 9.99, 'fr.dropicards.app.pa.3000': 14.99, 'fr.dropicards.app.pa.5000': 19.99 };
  const fr = v => v.toFixed(2).replace('.', ',') + ' $US';
  window.__pkmIapFake = {
    configure: async () => {}, getUnfinishedTransactions: async () => ({ transactions: [] }), addListener: () => ({ remove() {} }),
    getProducts: async o => ({ products: o.productIdentifiers.map(id => Object.assign({ identifier: id, priceString: fr(USD[id]), price: USD[id] }, mode === 'nocur' ? {} : { currencyCode: 'USD' })) })
  };
};
const run = async (mode, locale) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: locale });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
  await ctx.route(FAKE + '/**', fake);
  await ctx.addInitScript(FAKE_PLUGIN, mode);
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=market&store=ios' + Q, { waitUntil: 'load' }); await page.waitForTimeout(600);
  await page.evaluate(([k, tok, uid, email]) => {
    const d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; localStorage.setItem(k, JSON.stringify(d));
    localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: uid, email: email, role: 'admin' }));
  }, [KEY, TOKEN, UID, EMAIL]);
  await page.goto(E2E + '/?start=market&debug&store=ios' + Q, { waitUntil: 'load' }); await page.waitForTimeout(1500);
  await page.click('nav button[aria-label="PK shop"]'); await page.waitForTimeout(700);
  await page.locator('button[aria-label="Découvrir le DropiPass"]').click(); await page.waitForTimeout(900);
  const sh = page.locator('section[aria-label="DropiPass"]');
  const plans = N(await sh.locator('.pkm-prem-plans').innerText()), cta = N(await sh.locator('.pkm-prem-plans + .pkm-prem-cta').innerText());
  await sh.locator('.pkm-prem-back').click(); await page.waitForTimeout(600);
  await page.evaluate(() => window.__pkm.setState({ paClaim: false, points: 'pa' })); await page.waitForTimeout(600);
  await page.locator('section[aria-label="Mes PA"] button.pkm-pa-recharge').click(); await page.waitForTimeout(700);
  const sec = page.locator('section[aria-label="Recharger mes PA"]');
  const packs = N(await sec.locator('.pkm-pas-grid').innerText()), aria = await sec.locator('.pkm-pas-pack').evaluateAll(b => b.map(x => x.getAttribute('aria-label')).join(' | '));
  await sec.locator('.pkm-pas-pack').first().click(); await page.waitForTimeout(400);
  const ask = N(await page.locator('section[aria-label="Ton achat de PA"]').innerText());
  await ctx.close();
  return { plans, cta, packs, aria, ask };
};

const a = await run('usd', 'fr-FR');
ok('dollars, téléphone en français : prix d’Apple « 59,99 $US »', /59,99 \$US/.test(a.plans) && /7,99 \$US/.test(a.plans));
ok('annuel : « soit 5,00 $US par mois » et « 35,89 $US d’économie »', /soit 5,00 \$US par mois/.test(a.plans) && /35,89 \$US d’économie/.test(a.plans));
ok('semestriel « soit 5,83 $US par mois », trimestriel « soit 6,66 $US par mois »', /soit 5,83 \$US par mois/.test(a.plans) && /soit 6,66 \$US par mois/.test(a.plans));
ok('réductions recalculées : −37 %, −27 %, −17 %', /Meilleure offre · −37 %/.test(a.plans) && /−27 %/.test(a.plans) && /−17 %/.test(a.plans) && !/−42 %/.test(a.plans));
ok('aucun « € » dans les formules ni le bouton', !/€/.test(a.plans) && !/€/.test(a.cta) && /59,99 \$US par an/.test(a.cta));
ok('packs de PA en dollars, textes d’accessibilité compris, sans « € »', /4,99 \$US/.test(a.packs) && !/€/.test(a.packs) && /500 PA pour 4,99 \$US/.test(a.aria) && !/€/.test(a.aria));
ok('récapitulatif d’achat de PA en dollars, sans « € »', /4,99 \$US/.test(a.ask) && !/€/.test(a.ask));

const b = await run('usd', 'en-US');
ok('téléphone en anglais : « soit $5.00 par mois », « $35.89 d’économie »', /soit \$5\.00 par mois/.test(b.plans) && /\$35\.89 d’économie/.test(b.plans) && !/€/.test(b.plans));

const c = await run('nocur', 'fr-FR');
ok('devise absente : lignes « soit … par mois », « … d’économie » et % masqués', !/soit .* par mois/.test(c.plans) && !/économie/.test(c.plans) && !/%/.test(c.plans) && /Meilleure offre/.test(c.plans));
ok('devise absente : jamais d’euros à côté du prix d’Apple', !/€/.test(c.plans) && /sans engagement/.test(c.plans));

ok('aucune erreur JavaScript', errors.length === 0);
await browser.close();
console.log(res.join('\n'));
if (errors.length) console.log(errors.join('\n'));
if (res.some(r => r.startsWith('✗'))) process.exit(1);
