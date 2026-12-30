// Écrans réels de l'app pour la vitrine /decouvrir/ (2026-12-21, porteur), suite : pré-gradation (analyse recto et
// verso), Ma ligue (classement, PL, lots), Pokédex (arbre de Salamèche), Ma vitrine et Calendrier JCC.
//   E2E_BASE=http://localhost:8765 node e2e/site-shots2.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { launch, BASE as E2E, ROOT } from './helpers.mjs';
const OUT = ROOT + 'tools/web/e2e/out/site/'; mkdirSync(OUT, { recursive: true });
const W = 393, H = 793, DSF = 3;
const FAKE = 'http://127.0.0.1:59991';
const Q = '&app=1&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const UID = '6f1c2a30-1111-4222-8333-944455550054', EMAIL = 'sacha@exemple.fr';
const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const errors = [];
const PSEUDOS = ['Kaiyo', 'LunaTCG', 'Mathis_38', 'Pokéfan13', 'Jade.cards', 'Nolan', 'Clara_PSA10', 'TheoDresseur', 'Inès', 'BoosterBoy', 'Sacha', 'Lilou'];
const AVAS = [{ skin: 's2', hair: 'long', hc: 'roux', bg: 'holo', poke: 25 }, { skin: 's1', hair: 'pics', hc: 'noir', bg: 'jaune', poke: 6 }, { skin: 's3', hair: 'court', hc: 'brun', bg: 'bleu', poke: 9 },
  { skin: 's1', hair: 'long', hc: 'blond', bg: 'rose', poke: 133 }, { skin: 's2', hair: 'pics', hc: 'bleu', bg: 'vert', poke: 3 }];
const MINE = ['base1-4', 'me02.5-276', 'base1-2', 'sv08-238'];
async function fake(route) {
  const req = route.request(), p = new URL(req.url()).pathname, body = JSON.parse(req.postData() || '{}');
  const send = (s, j) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
  const fn = p.replace('/rest/v1/rpc/', '');
  if (fn === 'game_state') return send(200, { unlimited: false, pk: 8500, pa: 1500, pk_earned: 26000, pa_day: '2026-12-21', pa_streak: 6, today: '2026-12-21', grade: 4,
    unlocked: [1, 2, 4, 5, 7, 25, 133], shop: {}, buddy: 4, premium: { on: true, plan: 'mensuel', status: 'active' } });
  if (fn === 'season_board') return send(200, { unit: 'pl', season: { n: 1, start: '2026-12-01T23:00:00Z', end: '2027-01-30T23:00:00Z' }, players: 1284, ranked: 1284,
    top: PSEUDOS.map((ps, i) => ({ id: 'u-' + i, rank: i + 1, pseudo: ps, grade: Math.max(0, 5 - Math.floor(i / 2)), pl: [4820, 4510, 4130, 3870, 3560, 3320, 3050, 2890, 2640, 2410, 2280, 2050][i], me: ps === 'Sacha', avatar: AVAS[i % AVAS.length] })),
    me: { id: UID, rank: 11, pl: 2280 }, pl_season: 2280, pl_total: 3100, pk_total: 26000, grade: 4 });
  if (fn === 'trade_state') return send(200, { adult: true, age_ok: true, mine: MINE.map((id, i) => ({ ref: id + '|FR|NM|', sid: 900 + i, deal: false })), demand: { 'base1-4': 3, 'me02.5-276': 2 }, supply: {} });
  if (fn === 'trade_matches') return send(200, [{ id: 'u-ond', pseudo: 'Ondine', avatar: AVAS[0], grade: 3, has: 2, wants: 1, has_ids: ['base1-15', 'base1-10'], want_ids: ['base1-4'] },
    { id: 'u-kai', pseudo: 'Kaiyo', avatar: AVAS[1], grade: 5, has: 1, wants: 2, has_ids: ['base1-16'], want_ids: ['me02.5-276', 'base1-2'] }]);
  if (fn === 'quick_msg_state') return send(200, { unread: 0, left: 10, off: false });
  if (fn === 'quick_msg_inbox') return send(200, { off: false, unread: 0, left: 10, trade: true, items: [] });
  if (fn === 'showcase_offers') return send(200, []);
  if (fn === 'apple_state') return send(200, { store: null, first: true, products: [] });
  if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Sacha', age_range: '25-35', starter: 4, buddy: 4, news_optin: false, role: 'user', status: 'active' }]);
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
await ctx.addInitScript(() => { try { localStorage.setItem('pkm-grade-force', '4'); localStorage.setItem('pkm-intro-skip', '1'); localStorage.setItem('pkm-pky-asked', '1'); } catch (e) { /* rien */ } });
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
const go = async start => { await page.goto(E2E + '/?start=' + start + '&debug&store=ios' + Q, { waitUntil: 'load' }); await page.waitForTimeout(2500); };
// Capture haute (page entière, barre du bas masquée) pour faire défiler l'écran sur le site.
const tall = async name => {
  await page.evaluate(() => { const n = document.querySelector('nav[aria-label="Navigation principale"]'); if (n) n.style.visibility = 'hidden'; });
  const full = () => page.evaluate(() => { let m = document.scrollingElement.scrollHeight; document.querySelectorAll('body *').forEach(e => { if (/auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 300) m = Math.max(m, e.scrollHeight + e.getBoundingClientRect().top); }); return Math.min(3200, Math.ceil(m)); });
  const h = await full();
  await page.setViewportSize({ width: W, height: h }); await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(1500);
  const h2 = await full();
  await page.screenshot({ path: OUT + name, clip: { x: 0, y: 0, width: W, height: h2 } }); console.log('✓ ' + name + ' (' + h2 + ')');
  await page.setViewportSize({ width: W, height: H });
  await page.evaluate(() => { const n = document.querySelector('nav[aria-label="Navigation principale"]'); if (n) n.style.visibility = ''; });
};
const snap = async (name, wait = 900) => { await page.waitForTimeout(wait); await page.screenshot({ path: OUT + name }); console.log('✓ ' + name); };
await page.goto(E2E + '/?start=home&store=ios' + Q, { waitUntil: 'load' }); await page.waitForTimeout(800);
await page.evaluate(([tok, uid, email, mine]) => {
  const k = 'pkm-collection-v1', d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; d.ligueTuto = 'done'; d.dexHelp = 1;
  d.purchases = mine.map((id, i) => ({ id: 'vt' + i, date: '2026-11-0' + (i + 1), seq: i, lines: [{ pid: id, qty: 1, lang: 'FR', cond: 'NM' }], total: null, where: 'Boutique', by: 'toi' }));
  d.sales = []; d.seq = 10; d.extra = mine;
  d.vit = { 'base1-4|FR|NM|': { t: true }, 'me02.5-276|FR|NM|': { s: true, p: 950 }, 'base1-2|FR|NM|': { t: true, s: true, p: 120 }, 'sv08-238|FR|NM|': { t: true } };
  d.wants = ['base1-15', 'base1-16', 'base1-10'];
  localStorage.setItem(k, JSON.stringify(d));
  localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: uid, email: email, role: 'user', confirmed: true }));
}, [TOKEN, UID, EMAIL, MINE]);
await go('home');
// 0. Toutes les séries.
await page.evaluate(() => { window.__pkm.tab('collection'); window.scrollTo(0, 0); }); await page.waitForTimeout(3500);
await snap('series.png', 1500);
// 1. Ma ligue : classement de la saison, PL et lots.
await page.evaluate(() => { window.scrollTo(0, 0); window.__pkm.setState({ ligueTuto: 'done' }); window.__pkm.coinGo('lig'); }); await page.waitForTimeout(3000);
await page.evaluate(() => { const ps = document.querySelector('.pkm-pg-pseudo'); if (ps) ps.textContent = 'Sacha'; const st = document.querySelector('.pkm-pg-card .pkm-pg-stats'); const sm = st && st.querySelector('small'); if (sm) sm.remove();
  const b = st && st.querySelector('b'), im = b && b.querySelector('img');
  if (b) b.style.cssText = 'display:inline-flex;align-items:center;gap:8px;font-size:30px;line-height:1';
  if (im) { im.width = 46; im.height = 46; im.style.width = '46px'; im.style.height = '46px'; } });
await snap('ligue.png');
await page.evaluate(() => { const el = document.querySelector('section[aria-label="Classement général"]'); if (el) { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -255); } });
await snap('ligue-2.png', 1500);
await tall('ligue-long.png');
// 2. Ma vitrine.
await page.evaluate(() => window.__pkm.tab('collection')); await page.waitForTimeout(1500);
for (let i = 0; i < 100 && (await page.evaluate(() => window.__pkm.catalog().length)) < 20; i++) await page.waitForTimeout(200);
await page.evaluate(mine => window.__pkm.setState({ extra: mine, purchases: mine.map((id, i) => ({ id: 'vt' + i, date: '2026-11-0' + (i + 1), where: 'Boutique', total: null, lines: [{ pid: id, qty: 1, lang: 'FR', cond: 'NM' }] })), sales: [],
  vit: { 'base1-4|FR|NM|': { t: true }, 'me02.5-276|FR|NM|': { s: true, p: 950 }, 'base1-2|FR|NM|': { t: true, s: true, p: 120 }, 'sv08-238|FR|NM|': { t: true } } }), MINE);
await page.waitForTimeout(800);
await page.evaluate(() => { window.scrollTo(0, 0); window.__pkm.coinGo('vit'); }); await page.waitForTimeout(3000);
await snap('vitrine.png');
console.log('vit', await page.evaluate(() => JSON.stringify([window.__pkm.st().vit, (window.__pkm.st().purchases||[]).length])));
await tall('vitrine-long.png');
// 3. Calendrier JCC.
await page.evaluate(() => { window.scrollTo(0, 0); window.__pkm.coinGo('cal'); }); await page.waitForTimeout(3500);
await snap('calendrier.png', 1500);
// 3 bis. Jeux à PK : les 3 jeux, page entière ; barre du bas seule (fond transparent).
await page.evaluate(() => { window.__pkm.setState({ gameTab: 'pk' }); window.__pkm.tab('market'); window.scrollTo(0, 0); }); await page.waitForTimeout(2500);
await tall('jeux-long.png');
await page.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Navigation principale"]');
  document.documentElement.style.background = 'transparent'; document.body.style.background = 'transparent';
  document.querySelectorAll('body *').forEach(e => { e.dataset.v = e.style.visibility; e.style.visibility = 'hidden'; });
  if (nav) { nav.style.visibility = 'visible'; nav.querySelectorAll('*').forEach(e => { e.style.visibility = 'visible'; }); }
});
await page.waitForTimeout(300); await page.screenshot({ path: OUT + 'nav-jeux.png', omitBackground: true }); console.log('✓ nav-jeux.png');
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2500);
// 4. Pokédex : arbre d'évolution de Salamèche.
await page.evaluate(() => { const p = window.__pkm; p.setState({ gameTab: 'dex' }); p.tab('market'); }); await page.waitForTimeout(1500);
await page.evaluate(() => { const p = window.__pkm; if (p.paChoose) p.paChoose('sala', true); p.setState({ buddy: 4, pkOwn: [1, 2, 4, 5, 7, 25, 133] }); if (p.dexOpen) p.dexOpen(4); }); await page.waitForTimeout(1800);
await snap('pokedex.png');
await page.evaluate(() => { const el = document.querySelector('[aria-label="Route d’évolution"]'); if (el) { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -330); } });
await snap('pokedex-2.png', 1500);
// 5. Pré-gradation : recto puis verso importés, analyse en cours, puis résultat.
const photo = async (kind, file) => {
  const src = kind === 'front' ? 'data:image/webp;base64,' + readFileSync(ROOT + 'web/img/local/fr_base_base1_4.webp').toString('base64')
    : 'data:image/png;base64,' + readFileSync(ROOT + 'tools/web/e2e/dos-carte.png').toString('base64'); // dos de carte Pokémon (logo, Poké Ball)
  const b64 = await page.evaluate(([kind, src]) => new Promise(async ok => {
    const W = 1200, H = 1600, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#2b2e35'); bg.addColorStop(1, '#1a1c21'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const cw = 760, ch = Math.round(cw * 88 / 63), x = (W - cw) / 2, y = (H - ch) / 2, r = cw * 0.045, b = cw * 0.05;
    g.save(); g.translate(W / 2, H / 2); g.rotate(0.008); g.translate(-W / 2, -H / 2);
    g.beginPath(); g.roundRect(x, y, cw, ch, r); g.clip();
    { const img = new Image(); img.src = src; await img.decode(); g.drawImage(img, x, y, cw, ch); }
    g.restore(); ok(c.toDataURL('image/png').split(',')[1]);
  }), [kind, src]);
  writeFileSync(file, Buffer.from(b64, 'base64')); return file;
};
const F_FRONT = await photo('front', OUT + 'pg-front.png'), F_BACK = await photo('back', OUT + 'pg-back.png');
await go('home');
await page.waitForFunction(() => window.__pkm && window.__pkm.pgOpen, null, { timeout: 15000 });
await page.evaluate(() => window.__pkm.pgOpen()); await page.waitForTimeout(1500);
await snap('pregrade-recto.png', 600);
await page.setInputFiles('#pkm-pgd-file', F_FRONT);
await page.waitForFunction(() => window.__pkm.st().pgStep === 'back', null, { timeout: 10000 }).catch(() => {});
await snap('pregrade-verso.png', 1200);
await page.setInputFiles('#pkm-pgd-file', F_BACK);
await page.waitForFunction(() => (window.__pkm.st().pgProg || 0) >= 5, null, { timeout: 15000 }).catch(() => {});
await page.screenshot({ path: OUT + 'pregrade-analyse.png' }); console.log('✓ pregrade-analyse.png');
await page.waitForFunction(() => window.__pkm.st().pgStep === 'result', null, { timeout: 25000 }).catch(() => {});
await snap('pregrade-resultat.png', 3000);
await browser.close();
if (errors.length) console.log('Erreurs JavaScript :\n' + errors.join('\n'));
