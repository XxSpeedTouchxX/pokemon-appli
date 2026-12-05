// Captures d'écran de la fiche App Store (2026-12-05, porteur). Fabrique 7 images de 1290 × 2796 (iPhone 6,9 pouces,
// format demandé par App Store Connect) depuis l'app en mode iPhone (?store=ios), avec une collection de démonstration
// faite de cartes dont les visuels sont sur dropicards.fr (Set de Base, cartes de démo). App Store et serveur imités :
// rien n'est acheté. Sortie : docs/51-captures-app-store/.
//   PNG sans transparence ensuite (ffmpeg -pix_fmt rgb24). E2E_BASE=http://localhost:8771 CHROMIUM=/opt/pw-browsers/chromium node e2e/store-shots.mjs
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { launch, BASE as E2E, ROOT, withDemoCards } from './helpers.mjs';
const DIR = ROOT + 'docs/51-captures-app-store/'; mkdirSync(DIR, { recursive: true });
const W = 430, H = 932, DSF = 3;
const FAKE = 'http://127.0.0.1:59994';
const Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const UID = '6f1c2a30-1111-4222-8333-944455550051', EMAIL = 'sacha@exemple.fr';
const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const errors = [];
async function fake(route) {
  const p = new URL(route.request().url()).pathname;
  const send = (s, j) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
  if (p === '/rest/v1/rpc/game_state') return send(200, { unlimited: false, pk: 2450, pa: 380, pk_earned: 6200, pa_day: '2026-12-05', pa_streak: 4, today: '2026-12-05', grade: 3, unlocked: [25, 4, 7, 1, 133, 39], shop: {}, buddy: 25, premium: { on: false, plan: null, status: 'none' } });
  if (p === '/rest/v1/rpc/apple_state') return send(200, { store: null, first: true, products: [] });
  if (p === '/rest/v1/rpc/pa_shop_state') return send(200, { first: true, bought: 0, packs: [] });
  if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Sacha', age_range: '25-35', starter: 25, buddy: 25, news_optin: false, role: 'admin', status: 'active' }]);
  if (p.startsWith('/rest/v1/rpc/')) return send(200, null);
  return send(404, {});
}
const FAKE_PLUGIN = () => {
  const P = { annuel: 69.99, semestriel: 39.99, trimestriel: 24.99, mensuel: 9.99, 500: 4.99, 1500: 9.99, 3000: 14.99, 5000: 19.99 };
  window.__pkmIapFake = {
    configure: async () => {}, getUnfinishedTransactions: async () => ({ transactions: [] }), addListener: () => ({ remove() {} }),
    getProducts: async o => ({ products: o.productIdentifiers.map(id => { const v = P[id.split('.').pop()]; return { identifier: id, price: v, priceString: v.toFixed(2).replace('.', ',') + ' €', currencyCode: 'EUR' }; }) })
  };
};
// Fausse caméra : le Dracaufeu du Set de Base, cadré comme dans t-scan.mjs.
const CAM = ROOT + 'tools/web/e2e/out/store-cam.mjpeg';
{
  const b = await launch(), p = await b.newPage();
  const jpg = await p.evaluate(async ([src, W0]) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = 720; c.height = 1280;
    const g = c.getContext('2d'); g.fillStyle = '#5A4A3A'; g.fillRect(0, 0, 720, 1280);
    const w = W0, h = w * img.naturalHeight / img.naturalWidth; g.drawImage(img, (720 - w) / 2, (1280 - h) / 2 - 85, w, h);
    return c.toDataURL('image/jpeg', 0.93).split(',')[1];
  }, ['data:image/webp;base64,' + readFileSync(ROOT + 'web/img/local/' + (process.env.SCANCARD || 'fr_base_base1_4') + '.webp').toString('base64'), Number(process.env.SCANW || 360)]);
  writeFileSync(CAM, Buffer.concat(Array.from({ length: 10 }, () => Buffer.from(jpg, 'base64'))));
  await b.close();
}
process.env.E2E_GRADE = '3';
const browser = await launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + CAM] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, locale: 'fr-FR', permissions: ['camera', 'geolocation'], geolocation: { latitude: 49.2583, longitude: 4.0317 }, isMobile: true, hasTouch: true });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|pokemontcg/, r => r.abort());
await withDemoCards(ctx);
await ctx.route(FAKE + '/**', fake);
await ctx.addInitScript(FAKE_PLUGIN);
await ctx.addInitScript(() => { try { localStorage.setItem('pkm-grade-force', '3'); localStorage.setItem('pkm-intro-skip', '1'); } catch (e) { /* rien */ } });
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
const go = async start => { await page.goto(E2E + '/?start=' + start + '&debug&store=ios' + Q, { waitUntil: 'load' }); await page.waitForTimeout(2500); };
await page.goto(E2E + '/?start=home&store=ios' + Q, { waitUntil: 'load' }); await page.waitForTimeout(800);
await page.evaluate(([tok, uid, email]) => {
  const k = 'pkm-collection-v1', d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; d.ligueTuto = 1; localStorage.setItem(k, JSON.stringify(d));
  localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: uid, email: email, role: 'admin' }));
}, [TOKEN, UID, EMAIL]);
await go('home');
// Collection de démonstration (achats étalés sur 2 mois pour la courbe de la valeur). Catalogue complet attendu.
const CARDS = ['base1-4', 'base1-2', 'base1-15', 'base1-10', 'base1-58', 'base1-16', 'base1-1', 'base1-14', 'base1-7', 'base1-5', 'base1-8', 'base1-12', 'sv08-238', 'me02.5-272', 'sm9-162', 'me02.5-288', '30th-155', 'base1-3'];
await page.evaluate(cards => window.__pkm.setState({ extra: cards }), CARDS);
await page.evaluate(() => window.__pkm.tab('series')); await page.waitForTimeout(1500);
for (let i = 0; i < 100 && (await page.evaluate(() => window.__pkm.catalog().length)) < 20; i++) await page.waitForTimeout(200);
const got = await page.evaluate(cards => {
  const p = window.__pkm, cat = p.catalog(), ok = cards.filter(id => cat.some(q => q.id === id));
  const days = ['2026-10-04', '2026-10-12', '2026-10-20', '2026-10-28', '2026-11-05', '2026-11-13', '2026-11-21', '2026-11-29', '2026-12-03'];
  const purchases = ok.map((id, i) => ({ id: 'shot-' + i, date: days[i % days.length], where: 'Boutique', total: null, lines: [{ pid: id, qty: 1, lang: 'FR', cond: i % 4 ? 'NM' : 'MT' }] }));
  p.setState({ purchases: purchases, sales: [], extra: ok, pk: 2450, pa: 380, buddy: 25 });
  return { n: cat.length, ok: ok };
}, CARDS);
console.log('catalogue', got.n, 'cartes ajoutées', got.ok.length, '/', CARDS.length);
await page.waitForTimeout(800);
const snap = async name => { await page.waitForTimeout(900); await page.screenshot({ path: DIR + name, fullPage: false }); console.log('✓ ' + name); };
// 1. Accueil.
await page.evaluate(() => window.__pkm.tab('home')); await page.waitForTimeout(1500); await page.evaluate(() => window.scrollTo(0, 0));
await snap('1-accueil.png');
// 2. Collection : Mon classeur.
await page.evaluate(() => { const t = [...document.querySelectorAll('section[aria-label="Mon classeur"] *')].find(e => e.children.length === 0 && /^Valeur de mes cartes$/.test(e.textContent.trim())); if (t) { t.scrollIntoView({ block: 'start' }); window.scrollBy(0, -250); } });
await snap('2-collection.png');
// 4. Radar des boutiques (ouvert au grade Maître Pokémon ou avec le DropiPass) : balayage autour de Reims (5 km).
await page.evaluate(() => localStorage.setItem('pkm-grade-force', '4'));
await page.goto(E2E + '/?debug&store=ios' + Q + '#radar', { waitUntil: 'load' });
await page.waitForSelector('button:has-text("Scanner ma zone")', { timeout: 20000 }); await page.waitForTimeout(2500);
await page.click('button:has-text("Scanner ma zone")');
await page.waitForTimeout(1500);
for (let i = 0; i < 150 && /Scan en cours/.test(await page.locator('#pkm-radar-sheet').innerText()); i++) await page.waitForTimeout(200);
await page.waitForTimeout(1200);
await snap('4-radar-boutiques.png');
await page.evaluate(() => localStorage.setItem('pkm-grade-force', '3'));
// 5. PK shop avec la boîte mystère.
await go('home');
await page.evaluate(() => { window.__pkm.setState({ fiId: null }); window.__pkm.tab('pkshop'); }); await page.waitForTimeout(1500);
const box = page.locator('section[aria-label="Boîte mystère"]');
await box.scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -170));
await snap('5-pk-shop-boite-mystere.png');
// 6. DropiPass et ses prix.
await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
await page.locator('button[aria-label="Découvrir le DropiPass"]').click(); await page.waitForTimeout(1500);
const plans = page.locator('section[aria-label="DropiPass"] .pkm-prem-plans');
await plans.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
await page.evaluate(() => { const el = document.querySelector('section[aria-label="DropiPass"] .pkm-prem-plans'); el.scrollIntoView({ block: 'center' }); });
await snap('6-dropipass-prix.png');
// 7. Recharger mes PA.
await page.locator('section[aria-label="DropiPass"] .pkm-prem-back').click(); await page.waitForTimeout(700);
await page.evaluate(() => window.__pkm.setState({ paClaim: false, points: 'pa' })); await page.waitForTimeout(700);
await page.locator('section[aria-label="Mes PA"] button.pkm-pa-recharge').click(); await page.waitForTimeout(1500);
await snap('7-recharger-pa.png');
// 3. Scan d'une carte (fausse caméra : Dracaufeu), fiche ouverte une fois le prix arrivé.
await page.evaluate(() => window.__pkm.setState({ paStore: false, points: '' }));
await go('scan');
const pick = page.locator('section[aria-label="C’est laquelle ?"] button:has-text("Le plus probable")');
for (let i = 0; i < 250 && !(await page.locator('section[aria-label="Résultat du scan"]').count()) && !(await pick.count()); i++) await page.waitForTimeout(100);
if (!(await page.locator('section[aria-label="Résultat du scan"]').count()) && await pick.count()) { await pick.first().click(); for (let i = 0; i < 60 && !(await page.locator('section[aria-label="Résultat du scan"]').count()); i++) await page.waitForTimeout(100); }
await page.waitForTimeout(3200);
await snap('3-scan-carte.png');
await browser.close();
if (errors.length) console.log('Erreurs JavaScript :\n' + errors.join('\n'));
