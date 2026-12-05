// Écrans bruts des visuels App Store (2026-12-05, porteur) : l'app en mode iPhone, sous la barre d'état (posée ensuite
// par store-visuals.mjs). Données de démonstration, serveur et App Store imités : rien n'est envoyé ni acheté.
// Sortie : tools/store/screens/*.png (393 × 798 points, × 3).
//   E2E_BASE=http://localhost:8771 CHROMIUM=/opt/pw-browsers/chromium node e2e/store-screens.mjs
import { readFileSync, mkdirSync } from 'node:fs';
import { launch, BASE as E2E, ROOT, withDemoCards } from './helpers.mjs';
const OUT = ROOT + 'tools/store/screens/'; mkdirSync(OUT, { recursive: true });
const W = 393, H = 798, DSF = 3;
const FAKE = 'http://127.0.0.1:59993';
const Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const UID = '6f1c2a30-1111-4222-8333-944455550052', EMAIL = 'sacha@exemple.fr';
const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const errors = [];
const PSEUDOS = ['Kaiyo', 'LunaTCG', 'Mathis_38', 'Pokéfan13', 'Jade.cards', 'Nolan', 'Clara_PSA10', 'TheoDresseur', 'Inès', 'BoosterBoy', 'Sacha', 'Lilou'];
const AVAS = [{ skin: 's2', hair: 'long', hc: 'roux', bg: 'holo', poke: 25 }, { skin: 's1', hair: 'pics', hc: 'noir', bg: 'jaune', poke: 6 }, { skin: 's3', hair: 'court', hc: 'brun', bg: 'bleu', poke: 9 },
  { skin: 's1', hair: 'long', hc: 'blond', bg: 'rose', poke: 133 }, { skin: 's2', hair: 'pics', hc: 'bleu', bg: 'vert', poke: 3 }];
async function fake(route) {
  const req = route.request(), p = new URL(req.url()).pathname;
  const send = (s, j) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
  if (p === '/rest/v1/rpc/game_state') return send(200, { unlimited: false, pk: 8500, pa: 1500, pk_earned: 100000, pa_day: '2026-12-05', pa_streak: 6, today: '2026-12-05', grade: 5,
    unlocked: Array.from({ length: 110 }, (_, i) => i + 1).concat([10033, 10034, 10035, 10036, 10090]), shop: {}, buddy: 25, premium: { on: false, plan: null, status: 'none' }, booster_last: null, coin_last: null });
  if (p === '/rest/v1/rpc/season_board') return send(200, { unit: 'pl', season: { n: 1, start: '2026-12-01T23:00:00Z', end: '2027-01-30T23:00:00Z' }, players: 1284, ranked: 1284,
    top: PSEUDOS.map((ps, i) => ({ id: 'u-' + i, rank: i + 1, pseudo: ps, grade: Math.max(0, 5 - Math.floor(i / 2)), pl: [4820, 4510, 4130, 3870, 3560, 3320, 3050, 2890, 2640, 2410, 2280, 2050][i], me: ps === 'Sacha', avatar: AVAS[i % AVAS.length] })),
    me: { id: UID, rank: 11, pl: 2280 }, pl_season: 2280, pl_total: 3100, pk_total: 100000, grade: 5 });
  if (p === '/rest/v1/rpc/apple_state') return send(200, { store: null, first: true, products: [] });
  if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Sacha', age_range: '25-35', starter: 4, buddy: 25, news_optin: false, role: 'user', status: 'active' }]);
  if (p.startsWith('/rest/v1/rpc/')) return send(200, null);
  return send(404, {});
}
const browser = await launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, locale: 'fr-FR', isMobile: true, hasTouch: true, permissions: ['camera', 'geolocation'], geolocation: { latitude: 45.1885, longitude: 5.7245 } });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|pokemontcg/, r => r.abort());
// Lugia (réimpression cristal du 30ᵉ anniversaire) : visuel local du premier écran à la place de Scrydex (bloqué ici).
const LUGIA = readFileSync(ROOT + 'web/img/onb/30th-c-029.webp');
await ctx.route(/scrydex|images\.pokemontcg/, r => /me55c|149/.test(r.request().url()) ? r.fulfill({ contentType: 'image/webp', body: LUGIA }) : r.abort());
await withDemoCards(ctx);
await ctx.route(FAKE + '/**', fake);
await ctx.addInitScript(() => { try { if (!localStorage.getItem('pkm-grade-force')) localStorage.setItem('pkm-grade-force', '6'); localStorage.setItem('pkm-intro-skip', '1'); } catch (e) { /* rien */ } });
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
const go = async start => { await page.goto(E2E + '/?start=' + start + '&debug&store=ios' + Q, { waitUntil: 'load' }); await page.waitForTimeout(2500); };
const snap = async (name, wait = 900) => { await page.waitForTimeout(wait); await page.screenshot({ path: OUT + name }); console.log('✓ ' + name); };
await page.goto(E2E + '/?start=home&store=ios' + Q, { waitUntil: 'load' }); await page.waitForTimeout(800);
await page.evaluate(([tok, uid, email]) => {
  const k = 'pkm-collection-v1', d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; d.ligueTuto = 'done'; d.dexHelp = 1; localStorage.setItem(k, JSON.stringify(d));
  localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: uid, email: email, role: 'user' }));
}, [TOKEN, UID, EMAIL]);
await go('home');
// Collection de démonstration : cartes dont le visuel est sur dropicards.fr (ou servi plus haut).
const CARDS = ['sv08-238', '30th-c-029', 'base1-4', 'me02.5-272', 'sm9-162', 'me02.5-288', '30th-155', 'base1-2', 'base1-15', 'base1-10', 'base1-16', 'base1-58', 'base1-1', 'base1-14'];
await page.evaluate(cards => window.__pkm.setState({ extra: cards }), CARDS);
await page.evaluate(() => window.__pkm.tab('collection')); await page.waitForTimeout(1500);
for (let i = 0; i < 100 && (await page.evaluate(() => window.__pkm.catalog().length)) < 20; i++) await page.waitForTimeout(200);
await page.evaluate(cards => {
  const p = window.__pkm, cat = p.catalog(), ok = cards.filter(id => cat.some(q => q.id === id));
  const days = ['2026-10-04', '2026-10-12', '2026-10-20', '2026-10-28', '2026-11-05', '2026-11-13', '2026-11-21', '2026-11-29', '2026-12-03'];
  p.setState({ ligueTuto: 'done', hkFold: true, purchases: ok.map((id, i) => ({ id: 'shot-' + i, date: days[i % days.length], where: 'Boutique', total: null, lines: [{ pid: id, qty: 1, lang: 'FR', cond: 'NM' }] })), sales: [], extra: ok, buddy: 25, hvFold: true });
}, CARDS);
await page.waitForTimeout(600);
// 1. Accueil : valeur (courbe pliée) et Mon classeur.
await page.evaluate(() => { window.__pkm.tab('home'); window.scrollTo(0, 0); }); await page.waitForTimeout(1500);
await snap('1-accueil.png', 1200);
// Barre du bas seule, sur fond transparent (posée sur la capture du porteur, photo 1).
await page.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Navigation principale"]');
  document.documentElement.style.background = 'transparent'; document.body.style.background = 'transparent';
  document.querySelectorAll('body *').forEach(e => { e.style.visibility = 'hidden'; });
  if (nav) { nav.style.visibility = 'visible'; nav.querySelectorAll('*').forEach(e => { e.style.visibility = 'visible'; }); }
});
await page.waitForTimeout(300);
await page.screenshot({ path: OUT + '1-nav.png', omitBackground: true }); console.log('✓ 1-nav.png');
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2000);
// 2. Toutes les séries.
await page.evaluate(() => { window.__pkm.tab('collection'); window.scrollTo(0, 0); }); await page.waitForTimeout(3000);
await snap('2-series.png', 1500);
// 5. Jeux à PK.
await page.evaluate(() => { window.__pkm.setState({ gameTab: 'pk' }); window.__pkm.tab('market'); window.scrollTo(0, 0); }); await page.waitForTimeout(1500);
await snap('5-jeux.png');
// 6. Pokédex : arbre d'évolution de Salamèche.
await page.evaluate(() => { const p = window.__pkm; p.paChoose('sala', true); p.setState({ buddy: 6, pkOwn: [1, 4, 5, 6, 7, 25], ligueTuto: 'done' }); p.dexOpen(4); }); await page.waitForTimeout(1500);
await page.evaluate(() => { const el = document.querySelector('[aria-label="Route d’évolution"]'); if (el) { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -330); } });
await snap('6-pokedex.png', 1500);
// 7. Ma ligue : classement.
await page.evaluate(() => { window.scrollTo(0, 0); if (window.__pkm.coinGo) window.__pkm.coinGo('ligue'); else window.__pkm.tab('coin'); }); await page.waitForTimeout(2500);
await page.evaluate(() => { const el = document.querySelector('section[aria-label="Classement général"]'); if (el) { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -255); } });
await snap('7-ligue.png', 1500);
// 8. Information sur les grades : grade Maître Pokémon en haut, les autres grades dessous.
await page.evaluate(() => localStorage.setItem('pkm-grade-force', '6'));
await go('home');
await page.evaluate(() => { window.scrollTo(0, 0); window.__pkm.push('tiers'); }); await page.waitForTimeout(1500);
await page.evaluate(() => window.scrollTo(0, 0));
await snap('8-grades.png', 1200);
await page.evaluate(() => localStorage.setItem('pkm-grade-force', '6'));
// 3. Scan : Lugia (réimpression cristal) reconnu, seulement la valeur en or.
await go('scan');
await page.evaluate(() => window.__pkm.scanPick('30th-c-029')); await page.waitForTimeout(3600);
await page.evaluate(() => {
  const box = document.querySelector('.pkm-scan-valbox'); if (!box) return;
  [...box.querySelectorAll('*')].forEach(e => { const t = (e.textContent || '').trim(); if (!e.querySelector('*') && /Valeur Cardmarket|Near Mint|de la cote/.test(t) && !e.classList.contains('pkm-scan-val')) e.style.display = 'none'; });
});
await snap('3-scan.png', 400);
// 4 bis. Fiche d'une boutique du Radar (Grenoble), pour la poser sous la photo du Radar.
await page.goto(E2E + '/?debug&store=ios' + Q + '#radar', { waitUntil: 'load' });
await page.waitForSelector('button:has-text("Scanner ma zone")', { timeout: 20000 }); await page.waitForTimeout(2500);
await page.click('button:has-text("Scanner ma zone")'); await page.waitForTimeout(1500);
for (let i = 0; i < 150 && /Scan en cours/.test(await page.locator('#pkm-radar-sheet').innerText()); i++) await page.waitForTimeout(200);
const shops = page.locator('#pkm-radar-sheet button[aria-label*="indice"]:has(img[src^="img/brands/"])');
const pref = page.locator('#pkm-radar-sheet button[aria-label*="indice"]:has(img[src*="cultura"]), #pkm-radar-sheet button[aria-label*="indice"]:has(img[src*="fnac"])');
await ((await pref.count()) ? pref.first() : shops.first()).click(); await page.waitForTimeout(1200);
const sec = page.locator('#pkm-radar-sheet section').first(), acts = page.locator('[aria-label="Actions de la boutique"]');
const a = await sec.boundingBox(), c = await acts.boundingBox();
await page.screenshot({ path: OUT + '4-fiche-boutique.png', clip: { x: a.x, y: a.y, width: a.width, height: c.y + c.height + 14 - a.y } });
console.log('✓ 4-fiche-boutique.png');
await browser.close();
if (errors.length) console.log('Erreurs JavaScript :\n' + errors.join('\n'));
