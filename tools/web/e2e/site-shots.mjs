// Écrans réels de l'app pour la vitrine /decouvrir/ (2026-12-21, porteur : « vraiment l'interface de l'application »).
// iPhone 393 × 852 (×3), mode iPhone (?store=ios), serveur imité, DropiPass actif pour voir l'historique du prix.
// Pikachu-ex (Héros Transcendants n° 276) servi depuis web/img/onb. Sortie : tools/web/e2e/out/site/.
//   E2E_BASE=http://localhost:8765 node e2e/site-shots.mjs
import { readFileSync, mkdirSync } from 'node:fs';
import { launch, BASE as E2E, ROOT } from './helpers.mjs';
const OUT = ROOT + 'tools/web/e2e/out/site/'; mkdirSync(OUT, { recursive: true });
const W = 393, H = 793, DSF = 3, ID = 'me02.5-276'; // 852 − 59 : bande de la barre d'état iOS ajoutée ensuite
const FAKE = 'http://127.0.0.1:59992';
const Q = '&app=1&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const UID = '6f1c2a30-1111-4222-8333-944455550053', EMAIL = 'sacha@exemple.fr';
const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const errors = [];
async function fake(route) {
  const p = new URL(route.request().url()).pathname;
  const send = (s, j) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
  if (p === '/rest/v1/rpc/game_state') return send(200, { unlimited: false, pk: 8500, pa: 1500, pk_earned: 26000, pa_day: '2026-12-21', pa_streak: 6, today: '2026-12-21', grade: 3, unlocked: [25, 4, 7, 1], shop: {}, buddy: 25, premium: { on: true, plan: 'mensuel', status: 'active' } });
  if (p === '/rest/v1/rpc/apple_state') return send(200, { store: null, first: true, products: [] });
  if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Sacha', age_range: '25-35', starter: 25, buddy: 25, news_optin: false, role: 'user', status: 'active' }]);
  if (p.startsWith('/rest/v1/rpc/')) return send(200, null);
  return send(404, {});
}
const browser = await launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, locale: 'fr-FR', isMobile: true, hasTouch: true, permissions: ['camera'] });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|pokemontcg|scrydex|ebay\.(com|fr)|ebayimg/, r => r.abort());
const PIKA = readFileSync(ROOT + 'web/img/onb/me02.5-276.webp');
const DEMO = { 'sv08/238': 'card-pikachu-ex', 'me02.5/272': 'card-mega-meganium-ex', 'sm9/162': 'card-pikachu-zekrom-gx', 'me02.5/288': 'card-favianos-ex', '30th/155': 'card-jirachi-ex' };
await ctx.route(/assets\.tcgdex\.net/, r => {
  const u = r.request().url(); if (/me02\.5\/276/.test(u)) return r.fulfill({ contentType: 'image/webp', body: PIKA });
  const m = u.match(/\/(sv08\/238|me02\.5\/272|sm9\/162|me02\.5\/288|30th\/155)\//);
  return m ? r.fulfill({ contentType: 'image/webp', body: readFileSync(ROOT + 'web/img/' + DEMO[m[1]] + '.webp') }) : r.abort();
});
await ctx.route(FAKE + '/**', fake);
await ctx.addInitScript(() => { try { localStorage.setItem('pkm-grade-force', '3'); localStorage.setItem('pkm-intro-skip', '1'); } catch (e) { /* rien */ } });
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
const go = async start => { await page.goto(E2E + '/?start=' + start + '&debug&store=ios' + Q, { waitUntil: 'load' }); await page.waitForTimeout(2500); };
await page.goto(E2E + '/?start=home&store=ios' + Q, { waitUntil: 'load' }); await page.waitForTimeout(800);
await page.evaluate(([tok, uid, email]) => {
  const k = 'pkm-collection-v1', d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; d.ligueTuto = 'done'; d.dexHelp = 1; localStorage.setItem(k, JSON.stringify(d));
  localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: uid, email: email, role: 'user' }));
}, [TOKEN, UID, EMAIL]);
// 1. Scan : Pikachu-ex reconnu (fiche du scan, prix qui monte jusqu'à la cote).
await go('scan');
await page.evaluate(id => window.__pkm.scanPick(id), ID); await page.waitForTimeout(4500);
await page.screenshot({ path: OUT + 'scan.png' }); console.log('✓ scan.png');
await page.evaluate(() => { const s = document.querySelector('section[aria-label="Résultat du scan"]') || document.scrollingElement; (s.scrollHeight > s.clientHeight ? s : document.scrollingElement).scrollTop = 99999; });
await page.waitForTimeout(800); await page.screenshot({ path: OUT + 'scan-bas.png' }); console.log('✓ scan-bas.png');
// 2. Fiche d'une carte : cote, prix du marché, historique du prix.
await go('home');
await page.evaluate(id => window.__pkm.fiOpen(id), ID); await page.waitForTimeout(2500);
await page.screenshot({ path: OUT + 'fiche.png' }); console.log('✓ fiche.png');
// Historique du prix calé en bas de l'écran (prix du marché au-dessus).
await page.evaluate(() => {
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let t, h; while ((t = tw.nextNode())) if (/Historique du prix/.test(t.nodeValue) && t.parentElement.getBoundingClientRect().height) { h = t.parentElement; break; }
  let box = h; while (box && !(box.getBoundingClientRect().height > 300)) box = box.parentElement;
  const sc = (() => { let e = h; while (e && !(e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; return e; })();
  const r = box.getBoundingClientRect(); sc.scrollTop += r.bottom - innerHeight + 96;
});
await page.waitForTimeout(1200); await page.screenshot({ path: OUT + 'cote.png' }); console.log('✓ cote.png');
// 3. Accueil : valeur et courbe, classeur replié (les cartes d'abord), sans « Comment gagner des points ? ».
await page.evaluate(() => window.__pkm.fiClose && window.__pkm.fiClose());
await go('home');
const CARDS = ['me02.5-276', 'sv08-238', 'base1-4', '30th-c-029', 'me02.5-272', 'sm9-162', 'me02.5-288', '30th-155', 'base1-2', 'base1-15', 'base1-10', 'base1-16', 'base1-58', 'base1-1', 'base1-14'];
await page.evaluate(cards => window.__pkm.setState({ extra: cards }), CARDS);
await page.evaluate(() => window.__pkm.tab('collection')); await page.waitForTimeout(1500);
for (let i = 0; i < 100 && (await page.evaluate(() => window.__pkm.catalog().length)) < 20; i++) await page.waitForTimeout(200);
await page.evaluate(cards => {
  const p = window.__pkm, cat = p.catalog(), ok = cards.filter(id => cat.some(q => q.id === id));
  const days = ['2026-10-04', '2026-10-12', '2026-10-20', '2026-10-28', '2026-11-05', '2026-11-13', '2026-11-21', '2026-11-29', '2026-12-03'];
  p.setState({ ligueTuto: 'done', hkFold: true, hvFold: false, purchases: ok.map((id, i) => ({ id: 'shot-' + i, date: days[i % days.length], where: 'Boutique', total: null, lines: [{ pid: id, qty: 1, lang: 'FR', cond: 'NM' }] })), sales: [], extra: ok, buddy: 25 });
}, CARDS);
await page.waitForTimeout(600);
await page.evaluate(() => { window.__pkm.tab('home'); window.scrollTo(0, 0); }); await page.waitForTimeout(2500);
await page.evaluate(() => { const b = [...document.querySelectorAll('[aria-label^="Comment gagner des points"]')]; b.forEach(e => { (e.closest('section') && e.closest('section').children.length === 1 ? e.closest('section') : e).style.display = 'none'; }); });
await page.waitForTimeout(800); await page.screenshot({ path: OUT + 'accueil.png' }); console.log('✓ accueil.png');
// 4. Jeux : les 3 jeux à PK (Safari éclair, Cartes éclair, Booster PK), en haut de la page.
await page.evaluate(() => { window.__pkm.tab('market'); window.scrollTo(0, 0); }); await page.waitForTimeout(2500);
await page.screenshot({ path: OUT + 'jeux.png' }); console.log('✓ jeux.png');
await page.evaluate(() => window.scrollTo(0, 420)); await page.waitForTimeout(900);
await page.screenshot({ path: OUT + 'jeux-2.png' }); console.log('✓ jeux-2.png');
// 5. PK shop : la boîte mystère seule (chances repliées, bouton « Masquer les chances » retiré de l'image).
await page.evaluate(() => { window.__pkm.setState({ myOdds: false }); window.__pkm.tab('pkshop'); window.scrollTo(0, 0); }); await page.waitForTimeout(2500);
await page.evaluate(() => { [...document.querySelectorAll('button')].filter(b => /chances/.test(b.textContent)).forEach(b => { b.style.display = 'none'; }); });
await page.screenshot({ path: OUT + 'shop.png', fullPage: true }); console.log('✓ shop.png');
await browser.close();
if (errors.length) console.log('Erreurs JavaScript :\n' + errors.join('\n'));
