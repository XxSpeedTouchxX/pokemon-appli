// Petits films de l'app pour la vitrine /decouvrir/ (2026-12-21, porteur) : radar (scan de ma zone à 15 km),
// calendrier JCC (frise sur un an puis zoom sur Règne Delta), Ma ligue (gains de PL, rang qui monte, cœur enflammé).
// Horloge de la page arrêtée (page.clock) : chaque image avance le temps de 1/30 s (minuteries, requestAnimationFrame et
// animations CSS), puis une capture nette (×2) est prise ; site-films-encode.py monte les images à 30 i/s.
//   E2E_BASE=http://localhost:8765 node e2e/site-films.mjs [radar|cal|ligue|classeur|jeux|shop|dex|evo|…|probe]
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { launch, BASE as E2E, ROOT } from './helpers.mjs';
const OUT = ROOT + 'tools/web/e2e/out/films/'; mkdirSync(OUT, { recursive: true });
const ONLY = process.argv[2] || 'all';
const W = 393, H = 793, DSF = 2;
const FAKE = 'http://127.0.0.1:59991';
const Q = '&app=1&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const UID = '6f1c2a30-1111-4222-8333-944455550054', EMAIL = 'sacha@exemple.fr';
const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const PSEUDOS = ['Kaiyo', 'LunaTCG', 'Mathis_38', 'Pokéfan13', 'Jade.cards', 'Nolan', 'Clara_PSA10', 'TheoDresseur', 'Inès', 'BoosterBoy', 'Lilou', 'Enzo'];
const AVAS = [{ skin: 's2', hair: 'long', hc: 'roux', bg: 'holo', poke: 25 }, { skin: 's1', hair: 'pics', hc: 'noir', bg: 'jaune', poke: 6 }, { skin: 's3', hair: 'court', hc: 'brun', bg: 'bleu', poke: 9 },
  { skin: 's1', hair: 'long', hc: 'blond', bg: 'rose', poke: 133 }, { skin: 's2', hair: 'pics', hc: 'bleu', bg: 'vert', poke: 3 }];
const ME_RANK = 24, ME_PL = 1580;
// Réglages propres à chaque film (grade, DropiPass, Pokémon débloqués).
let GAME = {};
const TODAY = new Date().toISOString().slice(0, 10); // PA du jour déjà récupérés : ni pastille ni clignotement en haut
// Giveaway du PK shop (2026-12-31, porteur) : vrai écran de l'app (giveaway.js), premier tirage possible, aucun gagnant inventé.
let GIVE = { on: false };
const GIVE_ON = { on: true, test: false, pass: true, res: null, mine: null, winners: [], cur: { id: 'g1', draw_at: '2027-01-17T20:30:00Z', closed: false, in: false, n: 0, lot: 'Booster Règne Delta', img: 'img/shop-booster-regne-delta.webp' } };
// Annonces eBay d'exemple pour le Pikachu forêt (aucun vrai vendeur) : le film montre le vrai bloc de la fiche.
const EBAY = [[759, 'Pikachu ex 276/217 Héros Transcendants FR', 0, 'Non gradée'], [775, 'Carte Pokémon Pikachu ex 276/217 ME2.5 Near Mint', 4.5, 'Non gradée'], [784, 'Pikachu-ex 276/217 illustration spéciale rare', 0, 'Non gradée'],
  [795, 'Pikachu ex forêt 276/217 Héros Transcendants neuve', 5.9, 'Non gradée'], [809, 'Pikachu ex 276/217 SIR français sous toploader', 0, 'Non gradée'], [829, 'Pokémon Pikachu ex 276/217 Méga-Évolution FR', 4.5, 'Non gradée']]
  .map(([price, title, ship, cond], i) => ({ id: 'ex-' + i, title, price, cur: 'EUR', url: '#', img: E2E + '/img/onb/me02.5-276.webp', ship, cond }));
async function fake(route) {
  const req = route.request(), p = new URL(req.url()).pathname;
  const send = (s, j) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
  const fn = p.replace('/rest/v1/rpc/', '');
  if (fn === 'game_state') return send(200, { unlimited: false, pk: 8500, pa: 1500, pk_earned: 26000, pa_day: TODAY, pa_streak: 6, today: TODAY, grade: 4,
    unlocked: [1, 2, 4, 5, 7, 25, 133], shop: {}, buddy: 4, premium: { on: true, plan: 'mensuel', status: 'active' }, ...GAME });
  if (fn === 'open_booster') { GAME = { ...GAME, pk: 8600, pk_earned: 26100, booster_last: new Date().toISOString() }; return send(200, { pk: 8600, won: 100, base: 100, boost: false, jackpot: false, run: 1, day: TODAY, pk_earned: 26100 }); }
  if (fn === 'unlock_pokemon') GAME = { ...GAME, pa: 1300, unlocked: (GAME.unlocked || []).concat(6), buddy: 6 };
  if (fn === 'unlock_pokemon') return send(200, { pa: 1300, price: 200 });
  if (fn === 'season_board') return send(200, { unit: 'pl', season: { n: 1, start: '2026-12-01T23:00:00Z', end: '2027-01-30T23:00:00Z' }, players: 1284, ranked: 1284,
    top: PSEUDOS.map((ps, i) => ({ id: 'u-' + i, rank: i + 1, pseudo: ps, grade: Math.max(0, 5 - Math.floor(i / 2)), pl: [3240, 3060, 2910, 2760, 2640, 2560, 2470, 2390, 2310, 2240, 2180, 2120][i], me: false, avatar: AVAS[i % AVAS.length] })),
    me: { id: UID, rank: ME_RANK, pl: ME_PL }, pl_season: ME_PL, pl_total: 3100, pk_total: 26000, grade: 4 });
  if (fn === 'trade_state') return send(200, { adult: true, age_ok: true, mine: [], demand: {}, supply: {} });
  if (fn === 'quick_msg_state') return send(200, { unread: 0, left: 10, off: false });
  if (fn === 'apple_state') return send(200, { store: null, first: true, products: [] });
  if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Sacha', age_range: '25-35', starter: 4, buddy: 4, news_optin: false, role: 'user', status: 'active' }]);
  if (fn === 'giveaway_state') return send(200, GIVE);
  if (fn === 'giveaway_join') { GIVE = { ...GIVE, cur: { ...GIVE.cur, in: true } }; return send(200, GIVE); }
  if (p.startsWith('/rest/v1/rpc/')) return send(200, null);
  if (p === '/functions/v1/ebay/search') return send(200, { ok: true, items: EBAY, affiliate: false, more: '', fr: true });
  return send(404, {});
}
const CAM = process.env.CAM_Y4M || '/tmp/cam/cam.y4m'; // caméra imitée : la carte posée sur une table (fichier y4m)
const browser = await launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + CAM] });
// Grenoble, place Victor-Hugo : cohérent avec la capture des boutiques (Fnac Grenoble Victor Hugo).
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, locale: 'fr-FR', isMobile: true, hasTouch: true,
  permissions: ['geolocation', 'camera'], geolocation: { latitude: 45.1885, longitude: 5.7245, accuracy: 30 } });
await ctx.route(/fonts\.(googleapis|gstatic)|pokemontcg|scrydex|ebay\.(com|fr)|ebayimg/, r => /scrydex.*mc_ja-764/.test(r.request().url()) ? r.continue() : r.abort());
await ctx.route(FAKE + '/**', fake);
// Pikachu forêt (me02.5-276) à 784 € sur le site (2026-12-31, porteur) : cote et historique ramenés à ce prix dans les films
// seulement, les données de l'app ne changent pas.
// Film « fiche » (2027-01-01, porteur) : 764 € en français, 662 € en anglais, cote de l'app en japonais. Film « scan » à 764 € aussi (même jour, porteur).
const PIKA_EUR = ['fiche', 'scan'].includes(ONLY) ? 764 : 784, PIKA_EN = 662, pikaRow = JSON.parse(readFileSync(ROOT + 'web/data/cards.json', 'utf8').match(/\["me02\.5-276",[^\]]*\]/)[0]);
const PIKA_K = PIKA_EUR / pikaRow[6];
await ctx.route(/\/data\/cards-base\.json/, r => r.fulfill({ status: 404, body: '' })); // l'app lit alors cards.json
await ctx.route(/\/data\/cards\.json/, r => {
  const t = readFileSync(ROOT + 'web' + new URL(r.request().url()).pathname, 'utf8');
  r.fulfill({ contentType: 'application/json', body: t.replace(/\["me02\.5-276",[^\]]*\]/, m => JSON.stringify(JSON.parse(m).map((v, i) => i === 9 && ONLY === 'fiche' ? PIKA_EN : [18, 20, 21].includes(i) ? v : i > 5 && typeof v === 'number' ? Math.round(v * PIKA_K * 100) / 100 : v))) });
});
await ctx.route(/\/data\/hist\/me02\.5\.json/, r => {
  const h = JSON.parse(readFileSync(ROOT + 'web/data/hist/me02.5.json', 'utf8')), k = PIKA_EUR * 100 / h.c['me02.5-276'].at(-1);
  h.c['me02.5-276'] = h.c['me02.5-276'].map(v => typeof v === 'number' ? Math.round(v * k) : v); r.fulfill({ contentType: 'application/json', body: JSON.stringify(h) });
});
// Pikachu-ex de Héros Transcendants (n° 276) et cartes de démo servis en local (CDN de TCGdex inutile).
// Sans son relevé des ventes eBay, qui remplacerait les 784 € (2026-12-31).
await ctx.route(/\/data\/ebay-sold\.json/, r => { const e = JSON.parse(readFileSync(ROOT + 'web/data/ebay-sold.json', 'utf8')); delete e.cards['me02.5-276']; r.fulfill({ contentType: 'application/json', body: JSON.stringify(e) }); });
await ctx.route(/\/app\.js(\?|$)/, r => r.fulfill({ contentType: 'text/javascript', body: readFileSync(ROOT + 'web/app.js', 'utf8').replace(/"me02\.5-276":\[[^\]]*\],?/, '') })); // cote mise par le build
const PIKA = readFileSync(ROOT + 'web/img/onb/me02.5-276.webp');
const DEMO = { 'sv08/238': 'card-pikachu-ex', 'me02.5/272': 'card-mega-meganium-ex', 'sm9/162': 'card-pikachu-zekrom-gx', 'me02.5/288': 'card-favianos-ex', '30th/155': 'card-jirachi-ex' };
await ctx.route(/assets\.tcgdex\.net/, r => {
  const u = r.request().url(); if (/me02\.5\/276/.test(u) && !/\/en\//.test(u)) return r.fulfill({ contentType: 'image/webp', body: PIKA });
  const m = u.match(/\/(sv08\/238|me02\.5\/272|sm9\/162|me02\.5\/288|30th\/155)\//);
  return m ? r.fulfill({ contentType: 'image/webp', body: readFileSync(ROOT + 'web/img/' + DEMO[m[1]] + '.webp') }) : r.continue();
});
await ctx.addInitScript(() => {
  // Animations CSS avancées à la main, image par image.
  window.__stepAnims = ms => document.getAnimations().forEach(a => { try {
    if (a.playState === 'finished' || a.playState === 'idle') return;
    const t = a.currentTime || 0; a.pause(); const end = a.effect && a.effect.getComputedTiming().endTime;
    if (isFinite(end) && t + ms >= end) a.finish(); else a.currentTime = t + ms;
  } catch (e) { /* rien */ } });
});
// Caméra imitée par un canvas : une carte (window.__camSrc) posée sur une table, qui bouge à peine. Image changée en
// cours de film (recto puis verso de la pré-gradation).
await ctx.addInitScript(() => {
  window.__camSrc = null; window.__camH = 0.62; window.__camY = 0.5;
  const md = navigator.mediaDevices; if (!md) return;
  md.getUserMedia = async () => {
    const c = document.createElement('canvas'); c.width = 720; c.height = 1280; const g = c.getContext('2d');
    let img = null, src = null, t = 0;
    const draw = () => {
      if (window.__camSrc !== src) { src = window.__camSrc; img = null; if (src) { const i = new Image(); i.onload = () => { img = i; }; i.src = src; } }
      t++;
      const bg = g.createLinearGradient(0, 0, 720, 1280); bg.addColorStop(0, '#4a3c30'); bg.addColorStop(1, '#2a221b'); g.fillStyle = bg; g.fillRect(0, 0, 720, 1280);
      g.globalAlpha = .08; for (let x = 0; x < 720; x += 9) { g.fillStyle = x % 18 ? '#000' : '#fff'; g.fillRect(x, 0, 3, 1280); } g.globalAlpha = 1;
      if (img) {
        const h = 1280 * window.__camH, w = h * 63 / 88, dx = Math.sin(t / 23) * 4, dy = Math.cos(t / 29) * 3, x = (720 - w) / 2 + dx, y = 1280 * window.__camY - h / 2 + dy;
        g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 28; g.shadowOffsetY = 12; g.beginPath(); g.roundRect(x, y, w, h, w * .045); g.fillStyle = '#111'; g.fill(); g.restore();
        g.save(); g.beginPath(); g.roundRect(x, y, w, h, w * .045); g.clip(); g.drawImage(img, x, y, w, h); g.restore();
      }
      requestAnimationFrame(draw);
    };
    draw(); return c.captureStream(30);
  };
  md.enumerateDevices = async () => [{ kind: 'videoinput', deviceId: 'cam', label: 'Caméra arrière', groupId: 'g' }];
});
await ctx.addInitScript(() => { try { localStorage.setItem('pkm-grade-force', '4'); localStorage.setItem('pkm-intro-skip', '1'); localStorage.setItem('pkm-pky-asked', '1'); } catch (e) { /* rien */ } });
const page = await ctx.newPage(); page.on('pageerror', e => console.log('ERR', e.message));
await page.clock.install();
const FPS = 30, STEP = 1000 / FPS;
let dir = null, nf = 0, SPEED = 1; // SPEED > 1 : le temps de la page avance plus vite que le film
const frames = async n => { for (let i = 0; i < n; i++) {
  await page.evaluate(ms => window.__stepAnims(ms), STEP * SPEED); await page.clock.runFor(STEP * SPEED);
  await page.screenshot({ path: dir + String(nf++).padStart(5, '0') + '.jpg', type: 'jpeg', quality: 90 });
} };
const skip = async n => { for (let i = 0; i < n; i++) { await page.evaluate(ms => window.__stepAnims(ms), STEP); await page.clock.runFor(STEP); } };
const shot = () => page.screenshot({ path: dir + String(nf++).padStart(5, '0') + '.jpg', type: 'jpeg', quality: 90 });
const film = async (name, fn) => {
  dir = OUT + name + '/'; nf = 0; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  await page.clock.pauseAt(Date.now() + 2000);
  await fn();
  writeFileSync(dir + 'times.txt', Array.from({ length: nf }, (_, i) => String(i).padStart(5, '0') + '.jpg ' + (i / FPS).toFixed(4)).join('\n') + '\n');
  await page.clock.resume(); console.log('✓ ' + name + ' : ' + nf + ' images');
};
const wait = ms => page.waitForTimeout(ms);
await page.goto(E2E + '/?start=home&store=ios' + Q, { waitUntil: 'load' }); await wait(800);
await page.evaluate(([tok, uid, email]) => {
  const k = 'pkm-collection-v1', d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; d.ligueTuto = 'done'; d.dexHelp = 1;
  d.purchases = []; d.sales = []; d.seq = 10;
  localStorage.setItem(k, JSON.stringify(d));
  localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: uid, email: email, role: 'user', confirmed: true }));
}, [TOKEN, UID, EMAIL]);
const go = async (start, ms = 2500) => { await page.goto(E2E + '/?start=' + start + '&debug&store=ios' + Q, { waitUntil: 'load' }); await wait(ms); };
const hideNav = () => page.evaluate(() => { const n = document.querySelector('nav[aria-label="Navigation principale"]'); if (n) n.style.visibility = 'hidden'; });

// En-tête calme (2026-12-30, porteur : « ne plus faire clignoter les 1500 PA en haut avec la notif ») : ni pastille, ni
// animation des soldes pendant le film.
const calmHead = () => page.evaluate(() => { const st = document.createElement('style');
  st.textContent = '[aria-label*="PA"] , [aria-label*="PA"] *, header *, .pkm-pa-chip, .pkm-pa-chip *{animation:none!important;transition:none!important}'; document.head.appendChild(st); });
// Barre du bas en image fixe, une image par onglet (films qui changent de page) : navPin(clé) la prend, navShow(clé) l'affiche.
const navPics = {};
const navTake = async key => {
  const b = await page.locator('nav[aria-label="Navigation principale"]').boundingBox();
  await page.evaluate(() => { const st = document.createElement('style'); st.id = '__iso'; st.textContent = 'body *{visibility:hidden!important}nav[aria-label="Navigation principale"],nav[aria-label="Navigation principale"] *{visibility:visible!important}html,body{background:transparent!important}'; document.head.appendChild(st); });
  await page.waitForTimeout(400);
  navPics[key] = { y: b.y, src: 'data:image/png;base64,' + (await page.screenshot({ clip: { x: 0, y: b.y - 30, width: W, height: H - b.y + 30 }, omitBackground: true })).toString('base64') };
  await page.evaluate(() => document.getElementById('__iso').remove()); await page.waitForTimeout(300);
};
const navShow = key => page.evaluate(({ y, src }) => {
  let im = document.getElementById('__nav');
  if (!im) { const st = document.createElement('style'); st.textContent = 'nav[aria-label="Navigation principale"]{opacity:0!important}'; document.head.appendChild(st);
    im = document.createElement('img'); im.id = '__nav'; im.style.cssText = 'position:fixed;left:0;top:' + (y - 30) + 'px;width:100vw;z-index:2147483647;pointer-events:none'; document.body.appendChild(im); }
  im.src = src;
}, navPics[key]);
const navOff = off => page.evaluate(o => { const im = document.getElementById('__nav'); if (im) im.style.display = o ? 'none' : ''; }, off);
// Défilement doux de la page de l'app (conteneur interne) : « to » = pixels, ou élément à amener à « top » px du haut.
const glide = (o) => page.evaluate(o => {
  const els = [...document.querySelectorAll('body *')].filter(e => e.scrollHeight > e.clientHeight + 100 && e.clientHeight > 300 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.getBoundingClientRect().width > 200);
  const sc = (o.in && document.querySelector(o.in)) || els.sort((a, b) => b.clientHeight - a.clientHeight)[0] || document.scrollingElement, from = sc.scrollTop;
  let to = o.to;
  if (o.sel) { const el = document.querySelectorAll(o.sel)[o.nth || 0]; if (!el) return 'introuvable'; to = from + el.getBoundingClientRect().top - o.top; }
  to = Math.max(0, Math.min(to, sc.scrollHeight - sc.clientHeight)); const t0 = performance.now(); sc.style.scrollBehavior = 'auto';
  const f = t => { const k = Math.min(1, (t - t0) / o.ms), e = o.lin ? k : k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; sc.scrollTop = from + (to - from) * e; if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f);
  return sc.className + ' ' + from + ' → ' + to;
}, o);
const pinNav = async () => {
  { const n = page.locator('nav[aria-label="Navigation principale"]'); const b = await n.boundingBox(); const iso = await page.evaluate(() => { const st = document.createElement('style'); st.textContent = 'body *{visibility:hidden!important}nav[aria-label="Navigation principale"],nav[aria-label="Navigation principale"] *{visibility:visible!important}html,body{background:transparent!important}'; document.head.appendChild(st); st.id = '__iso'; });
    await wait(300); const png = (await page.screenshot({ clip: { x: 0, y: b.y - 30, width: W, height: H - b.y + 30 }, omitBackground: true })).toString('base64');
    await page.evaluate(() => document.getElementById('__iso').remove()); await wait(300);
    await page.evaluate(([png, y]) => { const st = document.createElement('style'); st.textContent = 'nav[aria-label="Navigation principale"]{visibility:hidden!important}'; document.head.appendChild(st);
      const im = document.createElement('img'); im.src = 'data:image/png;base64,' + png; im.style.cssText = 'position:fixed;left:0;top:' + (y - 30) + 'px;width:100vw;z-index:2147483647;pointer-events:none'; document.body.appendChild(im); }, [png, b.y]); }
};
if (ONLY === 'probe') {
  await go('home'); await page.evaluate(() => { window.scrollTo(0, 0); window.__pkm.coinGo('lig'); }); await wait(3000);
  const h = await page.evaluate(() => { const e = [...document.querySelectorAll('*')].find(x => x.childElementCount === 0 && x.textContent.trim() === '#24'); if (!e) return 'none'; const out = []; let c = e; for (let i = 0; i < 7 && c; i++) { out.push(c.tagName + '.' + c.className + ' :: ' + c.innerText.replace(/\n/g, ' | ').slice(0, 160)); c = c.parentElement; } const card = e.parentElement.parentElement.parentElement; out.push(card.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').slice(0, 5000)); return out.join('\n'); });
  console.log(h.slice(0, 6000));
}
// Doigt dessiné à l'endroit touché, pour que le visiteur voie le geste.
const tapAt = async (x, y) => {
  await frames(11); await page.touchscreen.tap(x, y);
};
// Appui bien visible : le bouton s'allume et s'enfonce, puis l'app reçoit le toucher (2026-12-30, porteur).
const pressEl = async sel => {
  await page.evaluate(sel => { const e = document.querySelector(sel); e.animate([{ transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(255,214,10,0)', filter: 'brightness(1)' },
    { transform: 'scale(1.05)', boxShadow: '0 0 0 7px rgba(255,214,10,.45), 0 0 34px rgba(255,214,10,.8)', filter: 'brightness(1.5)', offset: .45 },
    { transform: 'scale(.93)', boxShadow: '0 0 0 3px rgba(255,214,10,.8), 0 0 18px rgba(255,214,10,.9)', filter: 'brightness(1.8)', offset: .8 },
    { transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(255,214,10,0)', filter: 'brightness(1)' }], { duration: 900, easing: 'ease-in-out' }); }, sel);
  await frames(24); const b = await page.locator(sel).first().boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
};
const tapEl = async loc => { const b = await loc.boundingBox(); await tapAt(b.x + b.width / 2, b.y + b.height / 2); };

if (ONLY === 'all' || ONLY === 'radar') {
  await go('radar', 7000);
  await film('radar', async () => {
    // 9 s en tout : 5 km, « Scanner ma zone », radar accéléré (×1,6).
    await frames(12);
    await tapEl(page.getByRole('button', { name: '5 km', exact: true })); await frames(14);
    await tapEl(page.getByRole('button', { name: 'Scanner ma zone' }));
    SPEED = 1.6; await frames(212); SPEED = 1;
  });
}
if (ONLY === 'all' || ONLY === 'cal') {
  await go('home'); await page.evaluate(() => { window.scrollTo(0, 0); });
  // Quelques cartes et un ETB de Règne Delta déjà dans le classeur : les deux anneaux de l'extension se remplissent.
  await page.evaluate(() => { const ids = ['me06-138', 'me06-141', 'me06-135', 'me06-114', 'me06-111', 'me06-001', 'me06-002', 'me06-003', 'me06-004', 'me06-005', 'me06-006', 'me06-010', 'me06-012', 'me06-015', 'me06-020', 'me06-030', 'm1']; const p = window.__pkm;
    const st = p.st(); p.setState({ extra: (st.extra || []).concat(ids.slice(0, -1)), purchases: (st.purchases || []).concat(ids.map((id, i) => ({ id: 'shot-' + i, date: '2026-11-13', where: 'Boutique', total: null, lines: [{ pid: id, qty: 1, lang: 'FR', cond: 'NM' }] }))) }); });
  await wait(1500); await page.evaluate(() => window.__pkm.coinGo('cal')); await wait(4000);
  // Départ un an avant (décembre 2025, au bord gauche), puis la frise glisse jusqu'à Règne Delta, centré.
  const info = await page.evaluate(() => {
    const w = document.querySelector('.pkm-cal-strip'), m = [...document.querySelectorAll('.pkm-cal-m')], i = m.findIndex(x => x.classList.contains('pkm-cal-m-now'));
    const start = m[i - 12], rd = [...document.querySelectorAll('[aria-label]')].find(x => /^Règne Delta/.test(x.getAttribute('aria-label') || ''));
    const wr = w.getBoundingClientRect(), r = rd.getBoundingClientRect();
    const x0 = start.getBoundingClientRect().left - wr.left + w.scrollLeft - 8, x1 = r.left - wr.left + w.scrollLeft + r.width / 2 - w.clientWidth / 2;
    w.style.scrollBehavior = 'auto'; w.scrollLeft = x0;
    return { label: start.innerText.replace(/\n/g, ' ').slice(0, 40), x0, x1 };
  });
  console.log(JSON.stringify(info));
  // Barre du bas toujours visible pendant le zoom (elle disparaissait puis revenait : « la barre saute »).
  await pinNav(); // barre du bas en image fixe (la vraie saute pendant les animations)
  await wait(1500);
  await film('cal', async () => {
    await frames(30);
    await page.evaluate(({ x0, x1 }) => { new Promise(ok => {
      const w = document.querySelector('.pkm-cal-strip'), T = 4600, t0 = performance.now();
      const f = t => { const k = Math.min(1, (t - t0) / T), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; w.scrollLeft = x0 + (x1 - x0) * e; if (k < 1) requestAnimationFrame(f); else ok(); };
      requestAnimationFrame(f);
    }); }, info);
    await frames(165);
    await tapEl(page.locator('[aria-label^="Règne Delta"]').first()); await frames(90);
    // Page de l'extension (2026-12-30, porteur) : les deux anneaux (cartes, items scellés) bien en vue, puis les 3 cartes
    // les plus chères (tri par prix).
    await page.evaluate(() => window.__pkm.setState({ setSort: 'cote' })); await frames(75);
    await page.evaluate(() => { const i = [...document.querySelectorAll('img')].filter(x => /me06\/|sdx|me6|Rayquaza/i.test(x.src + x.alt) && x.getBoundingClientRect().height > 90 && x.getBoundingClientRect().height < 260 && !/logo/i.test(x.src)); console.log(i.length); const c = i.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0]; if (c) c.id = '__c1'; });
    console.log(await glide({ sel: '#__c1', top: 190, ms: 3200 })); await frames(200);
  });
}
if (ONLY === 'all' || ONLY === 'ligue') {
  await go('home'); await page.evaluate(() => { window.scrollTo(0, 0); window.__pkm.setState({ ligueTuto: 'done' }); window.__pkm.coinGo('lig'); }); await wait(3500);
  const FEU = 'data:image/svg+xml;base64,' + readFileSync(ROOT + 'web/decouvrir/assets/img/pl-feu.svg').toString('base64');
  // Écran plus petit (330 px) : tout paraît plus gros une fois dans le téléphone de la vitrine.
  await page.setViewportSize({ width: 360, height: 727 }); await wait(1500);
  await page.evaluate(() => { const p = document.querySelector('.pkm-pg-pseudo'); if (p) p.textContent = 'Sacha';
    const st = document.querySelector('.pkm-pg-card .pkm-pg-stats'); const sm = st && st.querySelector('small'); if (sm) sm.remove();
    const b = st && st.querySelector('b'), im = b && b.querySelector('img');
    if (b) { b.style.cssText = 'display:inline-flex;align-items:center;gap:8px;font-size:30px;line-height:1'; }
    if (im) { im.width = 46; im.height = 46; im.style.width = '46px'; im.style.height = '46px'; }
    const hs = document.createElement('style'); hs.textContent = 'nav[aria-label="Navigation principale"]{display:none!important}'; document.head.appendChild(hs); });
  await calmHead();
  await wait(600);
  await film('ligue', async () => {
    await frames(30);
    await page.evaluate(FEU => { new Promise(ok => {
      const card = document.querySelector('.pkm-pg-card'), rankB = card.querySelector('.pkm-pg-rank b'), plB = card.querySelector('.pkm-pg-stats b'), prize = card.querySelector('.pkm-pg-prize');
      const plImg = plB.querySelector('img'), num = n => n.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');
      const setPl = v => { plB.lastChild.textContent = num(v); };
      card.style.position = 'relative'; card.style.transition = 'box-shadow .5s, outline-color .5s';
      // Rang : classement des 12 premiers (PL), puis 1 place pour 30 PL en dessous.
      const TOP = [3240, 3060, 2910, 2760, 2640, 2560, 2470, 2390, 2310, 2240, 2180, 2120];
      const rankOf = pl => { const i = TOP.findIndex(v => pl > v); return i >= 0 ? i + 1 : 13 + Math.max(0, Math.round((2120 - pl) / 49)); };
      const gains = [[120, 'Mission réussie · Suivre Dropicards sur TikTok'], [100, 'Mission réussie · Suivre Dropicards sur Instagram'], [150, 'Mission réussie · 5 jours d’affilée'], [200, 'Parrainer un ami · Léo a rempli les conditions'],
        [240, 'Mission réussie · Partage validé'], [200, 'Parrainer un ami · Inès a rempli les conditions'], [400, 'Parrainer un ami · Léo a pris le DropiPass']];
      let pl = 1580, rank = 24, zone = false, i = 0;
      const css = document.createElement('style'); css.textContent = '@keyframes plUp{0%{opacity:0;transform:translate(-50%,10px) scale(.7)}15%{opacity:1;transform:translate(-50%,0) scale(1.08)}25%{transform:translate(-50%,0) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-34px)}}'
        + '@keyframes rkBump{0%{transform:scale(1)}40%{transform:scale(1.35)}100%{transform:scale(1)}}@keyframes zoneIn{0%{opacity:0;transform:scale(.4)}60%{opacity:1;transform:scale(1.15)}100%{transform:scale(1)}}';
      document.head.appendChild(css);
      const pop = (g, label) => {
        const d = document.createElement('div');
        d.style.cssText = 'position:fixed;left:50%;top:' + Math.round(card.getBoundingClientRect().top - 78) + 'px;z-index:9999;text-align:center;background:rgba(10,12,24,.94);border:1px solid rgba(62,224,122,.55);border-radius:18px;padding:8px 14px 9px;box-shadow:0 8px 24px rgba(0,0,0,.5);pointer-events:none;animation:plUp 1.55s ease-out forwards;white-space:nowrap';
        d.innerHTML = '<div style="font:800 30px/1 Plus Jakarta Sans,sans-serif;color:#3EE07A;text-shadow:0 2px 10px rgba(0,0,0,.6)">+' + g + ' PL</div><div style="margin-top:5px;font:700 11.5px/1.2 Plus Jakarta Sans,sans-serif;color:#fff">' + label + '</div>';
        document.body.appendChild(d); setTimeout(() => d.remove(), 1600);
      };
      const tween = (from, to, ms, fn) => new Promise(r => { const t0 = performance.now(); const f = t => { const k = Math.min(1, (t - t0) / ms); fn(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
      const enterZone = () => {
        zone = true;
        card.style.outline = '2.5px solid #3FE0CF'; card.style.outlineOffset = '-2px'; card.style.boxShadow = '0 0 0 4px rgba(63,224,207,.2), 0 0 30px rgba(63,224,207,.5)';
        // Éclats roses enflammés autour de la carte (écho au cœur en feu).
        const R = card.getBoundingClientRect();
        for (let k = 0; k < 26; k++) {
          const sp = document.createElement('i'), a = Math.random() * Math.PI * 2, dist = 60 + Math.random() * 110, sz = 5 + Math.random() * 8;
          const cx = R.left + R.width * (0.15 + Math.random() * 0.7), cy = R.top + R.height * (0.2 + Math.random() * 0.6);
          const col = ['#FF4FA3', '#FF7AC0', '#FF9F43', '#FFD60A', '#FF3D7F'][k % 5];
          sp.style.cssText = 'position:fixed;z-index:9998;pointer-events:none;left:' + cx + 'px;top:' + cy + 'px;width:' + sz + 'px;height:' + sz + 'px;border-radius:50% 50% 50% 0;background:' + col + ';box-shadow:0 0 10px ' + col + ';';
          document.body.appendChild(sp);
          sp.animate([{ transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1 }, { transform: 'translate(' + Math.cos(a) * dist + 'px,' + (Math.sin(a) * dist - 30) + 'px) scale(.2) rotate(' + (200 + Math.random() * 300) + 'deg)', opacity: 0 }], { duration: 1100 + Math.random() * 700, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
        }
        const tag = document.createElement('span'); tag.textContent = 'Zone des récompenses';
        tag.style.cssText = 'position:absolute;left:50%;top:-13px;translate:-50% 0;z-index:6;padding:3px 12px;border-radius:999px;background:#0E2A2C;border:1.5px solid #3FE0CF;color:#3FE0CF;font:800 12px/1.5 Plus Jakarta Sans,sans-serif;white-space:nowrap;animation:zoneIn .5s ease-out';
        card.appendChild(tag); card.style.overflow = 'visible';
        plImg.src = FEU; plImg.width = 60; plImg.height = 60; plImg.style.width = '60px'; plImg.style.height = '60px'; plImg.style.animation = 'zoneIn .6s ease-out';
        prize.textContent = 'Dans le top 5 : un lot t’attend si tu y restes'; prize.style.color = '#3FE0CF';
      };
      const step = async () => {
        if (i >= gains.length) return ok();
        const [g, label] = gains[i++]; pop(g, label);
        const to = pl + g, r1 = rankOf(to);
        await Promise.all([tween(pl, to, 900, v => setPl(v)), tween(rank, r1, 900, v => { if (rankB.textContent !== '#' + v) { rankB.textContent = '#' + v; } })]);
        pl = to; rank = r1; rankB.style.animation = 'none'; void rankB.offsetWidth; rankB.style.animation = 'rkBump .45s ease-out';
        if (!zone) prize.textContent = rank <= 5 ? prize.textContent : 'Encore ' + (rank - 5) + ' place' + (rank - 5 > 1 ? 's' : '') + ' pour le top 5 : gagne des PL avec les défis';
        if (!zone && rank <= 5) enterZone();
        setTimeout(step, 700);
      };
      step();
    }); }, FEU);
    await frames(440);
  });
  await page.setViewportSize({ width: W, height: H });
}
if (ONLY === 'scanprobe') {
  await go('scan', 1500); await page.screenshot({ path: OUT + 'scan-0.png' });
  await page.clock.runFor(2500); await page.screenshot({ path: OUT + 'scan-1.png' });
  for (let i = 0; i < 6; i++) { await page.clock.runFor(1000); await page.screenshot({ path: OUT + 'scan-a' + i + '.png' }); }
  for (let i = 0; i < 0; i++) { await page.clock.runFor(800); await page.screenshot({ path: OUT + 'scan-p' + i + '.png' }); }
}
const PIKA_URL = 'data:image/webp;base64,' + PIKA.toString('base64');
const BACK_URL = 'data:image/png;base64,' + readFileSync(ROOT + 'tools/web/e2e/dos-carte.png').toString('base64');
const DRACO_URL = 'data:image/webp;base64,' + readFileSync(ROOT + 'web/img/local/fr_base_base1_4.webp').toString('base64');
if (ONLY === 'all' || ONLY === 'scan') {
  // 7 s : la caméra lit Pikachu-ex (Héros Transcendants), puis la fiche et le prix qui monte jusqu'à la cote.
  // La carte arrive devant l'appareil photo après 0,5 s ; la reconnaissance de l'app ouvre la fiche toute seule.
  await go('home'); await page.evaluate(() => { window.__camSrc = null; window.__camH = 0.46; window.__camY = 0.437; });
  await page.evaluate(() => window.__pkm.openScan()); await wait(2500);
  // La reconnaissance est quasi immédiate : la fiche est retenue jusqu'à 1,9 s pour qu'on voie la carte dans le cadre.
  await page.evaluate(() => { const p = window.__pkm, base = p.scanPick.bind(p); window.__scanHeld = null; p.scanPick = id => { if (window.__scanHold) { window.__scanHeld = id; p.setState({ scanPhase: 'live', scanCands: [], scanMsg: 'Lu : Pikachu-ex · 276/217' }); } else base(id); }; window.__scanBase = base; window.__scanHold = true; });
  await film('scan', async () => {
    await frames(8);
    await page.evaluate(u => { window.__camSrc = u; }, PIKA_URL);
    await frames(50);
    const got = await page.evaluate(() => { window.__scanHold = false; const id = window.__scanHeld || 'me02.5-276'; window.__scanBase(id); return !!window.__scanHeld; });
    console.log('scan : reconnue par l\'app = ' + got);
    await frames(2);
    await page.evaluate(() => { const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let t; while ((t = tw.nextNode())) if (t.nodeValue.trim() === 'Choisie dans les propositions') t.nodeValue = 'Reconnue par l’appareil photo'; });
    await frames(150);
  });
}
if (ONLY === 'all' || ONLY === 'cote') {
  // 12 s : fiche d'une carte, historique du prix : 1S, 1M, COMPLET, puis 3 appuis sur la courbe.
  await go('home'); await page.evaluate(id => window.__pkm.fiOpen(id), 'me02.5-276'); await wait(3500);
  await page.evaluate(() => {
    const box = document.querySelector('.pkm-fh-box'); let sc = box; while (sc && !(sc.scrollHeight > sc.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
    const r = box.getBoundingClientRect(); (sc || document.scrollingElement).scrollTop += r.top - 250;
  }); await wait(1500);
  const per = n => page.locator('button', { hasText: new RegExp('^' + n + '$') }).first();
  const boxB = async () => page.locator('.pkm-fh-box').boundingBox();
  await film('cote', async () => {
    await frames(30);
    await tapEl(per('1S')); await frames(45);
    await tapEl(per('1M')); await frames(45);
    await tapEl(per('COMPLET')); await frames(45);
    for (const k of [0.3, 0.62, 0.9]) { const b = await boxB(); await tapAt(b.x + b.width * k, b.y + b.height * 0.5); await frames(36); }
    await frames(21);
  });
}
if (ONLY === 'all' || ONLY === 'fiche') {
  // Fiche du Pikachu forêt (2026-12-31, porteur) : 784 €, les 4 prix (Dropicards, Cardmarket, eBay, Vinted), arrêt, appui
  // bien visible sur « Voir les annonces eBay », puis quelques annonces qui défilent.
  // Sans les fonds par langue (?lgfond=0 ; 2027-01-01, porteur) ; la carte tourne toujours.
  await page.goto(E2E + '/?start=home&debug&store=ios&lgfond=0' + Q, { waitUntil: 'load' }); await wait(2500); await page.evaluate(id => window.__pkm.fiOpen(id), 'me02.5-276'); await wait(4000);
  await page.evaluate(() => { const b = document.querySelector('.pkm-fm-tog-eb'); let e = b; while (e && !(e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; e.id = '__fi';
    const h = [...e.querySelectorAll('*')].find(x => x.childElementCount === 0 && /^Prix du marché$/.test(x.textContent.trim())); if (h) h.id = '__pm'; });
  await film('fiche', async () => {
    // Trois langues (2027-01-01, porteur) : français, appui sur le drapeau anglais, la carte tourne, 2 s ; puis le japonais,
    // 2 s ; retour au français, puis la fiche descend.
    await frames(50);
    for (const l of ['Anglais', 'Japonais', 'Français']) { await pressEl('.pkm-fm-fl[aria-label*="' + l + '"]'); await wait(1200); await frames(l === 'Français' ? 56 : 44 + 60); }
    console.log(await glide({ in: '#__fi', sel: '#__pm', top: 110, ms: 2400 })); await frames(72 + 60);
    await pressEl('.pkm-fm-tog-eb'); await frames(40);
    console.log(await glide({ in: '#__fi', sel: '.pkm-fm-tog-eb', top: 90, ms: 1500 })); await frames(45 + 30);
    // Les annonces glissent vers la gauche, comme au doigt, puis reviennent.
    const slide = (k, ms) => page.evaluate(({ k, ms }) => { const e = document.querySelector('.pkm-ebl-row'); e.style.scrollSnapType = 'none'; const a = e.scrollLeft, z = (e.scrollWidth - e.clientWidth) * k, t0 = performance.now();
      const f = t => { const q = Math.min(1, (t - t0) / ms), v = q < .5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2; e.scrollLeft = a + (z - a) * v; if (q < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }, { k, ms });
    await slide(.5, 1500); await frames(45 + 24); await slide(1, 1500); await frames(45 + 60);
  });
}
if (ONLY === 'all' || ONLY === 'giveaway') {
  // Giveaway du PK shop (2026-12-31, porteur) : la carte, « Je participe », la confirmation, puis le reste du PK shop.
  GIVE = GIVE_ON;
  await go('home'); await page.evaluate(() => { window.__pkm.tab('pkshop'); }); await wait(3500);
  await page.evaluate(() => window.__pkm.gwLoad()); await wait(2500); await calmHead(); await pinNav();
  await film('giveaway', async () => {
    await frames(75);
    await page.evaluate(() => { const b = [...document.querySelectorAll('section.pkm-gw button')].find(x => /Je participe/.test(x.textContent)); b.id = '__join'; });
    await pressEl('#__join'); await wait(300); await frames(110);
    const ok = page.locator('.pkm-gw-pop button').last(); console.log('fenêtre :', await ok.count(), await ok.innerText().catch(() => ''));
    // Compteur de participants laissé de côté : aucun chiffre inventé.
    await page.evaluate(() => { const w = document.createTreeWalker(document.querySelector('section.pkm-gw'), NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) if (/dresseurs? participe/.test(t.nodeValue)) t.nodeValue = 'Aucun PK à dépenser'; });
    await tapEl(ok); await frames(60);
    // Puis les achats directs, jusqu'à « Item rare ».
    const h = await page.evaluate(() => { const t = [...document.querySelectorAll('main *, section *')].filter(e => e.childElementCount === 0 && /^Item rare$/.test(e.textContent.trim()) && e.getBoundingClientRect().height > 0).pop(); let c = t; while (c && c.getBoundingClientRect().height < 130) c = c.parentElement; if (c) c.id = '__rare'; return c ? c.getBoundingClientRect().height : 0; });
    console.log(h, await glide({ sel: '#__rare', top: 727 - h - 40, ms: 7500 })); await frames(225 + 50);
  });
  GIVE = { on: false };
}
if (ONLY === 'all' || ONLY === 'home') {
  // Accueil avec le classeur : Pikachu (compagnon) qui bouge, téléphone immobile ; boucle de 6 s.
  await go('home');
  const CARDS = ['me02.5-276', 'sv08-238', 'base1-4', '30th-c-029', 'me02.5-272', 'sm9-162', 'me02.5-288', '30th-155', 'base1-2', 'base1-15', 'base1-10', 'base1-16', 'base1-58', 'base1-1', 'base1-14'];
  await page.evaluate(cards => window.__pkm.setState({ extra: cards }), CARDS);
  await page.evaluate(() => window.__pkm.tab('collection')); await wait(1500);
  for (let i = 0; i < 100 && (await page.evaluate(() => window.__pkm.catalog().length)) < 20; i++) await wait(200);
  await page.evaluate(cards => {
    const p = window.__pkm, cat = p.catalog(), ok = cards.filter(id => cat.some(q => q.id === id));
    const days = ['2026-10-04', '2026-10-12', '2026-10-20', '2026-10-28', '2026-11-05', '2026-11-13', '2026-11-21', '2026-11-29', '2026-12-03'];
    p.setState({ hkFold: true, hvFold: false, purchases: ok.map((id, i) => ({ id: 'shot-' + i, date: days[i % days.length], where: 'Boutique', total: null, lines: [{ pid: id, qty: 1, lang: 'FR', cond: 'NM' }] })), sales: [], extra: ok, buddy: 25 });
  }, CARDS);
  await wait(600); await page.evaluate(() => { window.__pkm.tab('home'); window.scrollTo(0, 0); }); await wait(3000);
  await page.evaluate(() => { [...document.querySelectorAll('[aria-label^="Comment gagner des points"]')].forEach(e => { (e.closest('section') && e.closest('section').children.length === 1 ? e.closest('section') : e).style.display = 'none'; }); });
  await wait(800);
  await pinNav(); // la barre du bas sautait pendant le film (2026-12-30, porteur)
  await film('home', async () => { SPEED = 0.5; await frames(240); SPEED = 1; });
}
if (ONLY === 'all' || ONLY === 'classeur') {
  // Mon classeur (2026-12-30, porteur) : petite flèche → le classeur s'ouvre avec ses places (grade Collectionneur),
  // « Mes cartes » puis « Mes produits scellés » avec leur valeur.
  GAME = { grade: 3, premium: { on: false } };
  await go('home'); await page.evaluate(() => localStorage.setItem('pkm-grade-force', '3')); await go('home');
  const CARDS = ['me02.5-276', 'sv08-238', 'base1-4', '30th-c-029', 'me02.5-272', 'sm9-162', 'me02.5-288', '30th-155', 'base1-2', 'base1-15', 'base1-10', 'base1-16', 'base1-58', 'base1-1', 'base1-14'];
  await page.evaluate(() => window.__pkm.tab('collection')); await wait(1500);
  for (let i = 0; i < 100 && (await page.evaluate(() => window.__pkm.catalog().length)) < 20; i++) await wait(200);
  await page.evaluate(cards => window.__pkm.setState({ extra: cards }), CARDS); await wait(1500);
  console.log(await page.evaluate(cards => {
    const p = window.__pkm, cat = p.catalog(), ok = cards.filter(id => cat.some(q => q.id === id));
    const list = ['p1', 'p5', 'm2', 'sp-mega-charizard-x-ex-ultra-premium-collection', 'sp-me2pt5-elite-trainer-box', 'm1', 'sp-mega-venusaur-ex-premium-collection', 'sp-mega-greninja-ex-premium-collection', 'sp-collector-chest'];
    const days = ['2026-10-04', '2026-10-12', '2026-10-20', '2026-10-28', '2026-11-05', '2026-11-13', '2026-11-21', '2026-11-29', '2026-12-03'];
    p.setState({ hkFold: true, hvFold: true, hkTab: 'cards', purchases: ok.concat(list).map((id, i) => ({ id: 'shot-' + i, date: days[i % days.length], where: 'Boutique', total: null, lines: [{ pid: id, qty: 1, lang: 'FR', cond: 'NM' }] })), sales: [], extra: ok.concat(list.filter(x => /^sp-/.test(x))), buddy: 25 });
    return JSON.stringify({ cartes: ok.length, scelle: list });
  }, CARDS));
  await wait(600); await page.evaluate(() => { window.__pkm.tab('home'); window.scrollTo(0, 0); }); await wait(3500);
  await calmHead(); await pinNav();
  const foldB = page.locator('button.pkm-fold-btn').last();
  await film('classeur', async () => {
    await frames(26);
    await tapEl(foldB); await frames(20);
    console.log(await glide({ sel: '.pkm-bdc-row', top: 170, ms: 900 })); await frames(62);
    // Chaque onglet : sa valeur d'abord, puis un léger défilement pour voir les 9 cartes, puis la vitrine entière.
    const see = async (name, hold) => { await tapEl(page.getByRole('tab', { name })); await frames(48); await glide({ sel: '.pkm-hk-head', top: 100, ms: 900 }); await frames(27 + hold); };
    const up = async () => { await glide({ sel: '.pkm-bdc-row', top: 170, ms: 700 }); await frames(28); };
    await see(/Mes cartes/, 45); await up(); await see(/Mes produits scellés/, 75);
  });
  await page.evaluate(() => localStorage.setItem('pkm-grade-force', '4')); GAME = {};
}
if (ONLY === 'all' || ONLY === 'jeux') {
  // Jeux à PK (2026-12-30, porteur) : ouverture d'un Booster PK, les PK gagnés rejoignent le solde, puis la page descend
  // doucement jusqu'au Safari éclair et aux Cartes éclair.
  GAME = { premium: { on: false } };
  await go('home'); await page.evaluate(() => { const p = window.__pkm; p.setState({ gameTab: 'pk' }); p.tab('market'); }); await wait(3500);
  await pinNav();
  await film('jeux', async () => {
    await frames(30);
    await tapEl(page.getByRole('button', { name: 'Ouvrir mon booster' })); await wait(300); await frames(200);
    console.log(await glide({ to: 99999, ms: 9000 })); await frames(270 + 55);
  });
  GAME = {};
}
if (ONLY === 'all' || ONLY === 'shop') {
  // PK shop (2026-12-30, porteur) : le film commence directement sur le PK shop ; la page descend peu à peu, à la même
  // vitesse qu'avant, et s'arrête à « Item rare ».
  await go('home'); await page.evaluate(() => { window.__pkm.tab('pkshop'); }); await wait(3500); await calmHead(); await pinNav();
  await film('shop', async () => {
    await frames(45);
    const info = await page.evaluate(() => { const t = [...document.querySelectorAll('main *, section *')].filter(e => e.childElementCount === 0 && /^Item rare$/.test(e.textContent.trim()) && e.getBoundingClientRect().height > 0).pop(); let c = t; while (c && c.getBoundingClientRect().height < 130) c = c.parentElement; if (c) c.id = '__rare'; const m = document.querySelector('.pkm-my-sec'); return { rare: !!c, h: c && c.getBoundingClientRect(), my: m && m.getBoundingClientRect().top }; });
    console.log(JSON.stringify(info));
    console.log(await glide({ sel: '#__rare', top: 727 - info.h.height - 40, ms: 9500 })); await frames(285 + 60);
  });
}
if (ONLY === 'all' || ONLY === 'evo') {
  // Évolution (2026-12-30, porteur) : directement l'arbre de Pokévolution, Reptincel évolue en Dracaufeu, puis l'accueil
  // pendant 2 s : Dracaufeu est devenu le compagnon.
  GAME = { buddy: 5, pa: 1500, unlocked: [1, 4, 5, 7, 25] };
  await go('home');
  // Quelques cartes dans le classeur : l'accueil de la fin montre une vraie valeur et sa courbe.
  const CARDS = ['me02.5-276', 'sv08-238', 'base1-4', '30th-c-029', 'me02.5-272', 'sm9-162', 'me02.5-288', '30th-155', 'base1-2'];
  await page.evaluate(() => window.__pkm.tab('collection')); await wait(1500);
  await page.evaluate(cards => window.__pkm.setState({ extra: cards }), CARDS); await wait(1500);
  await page.evaluate(cards => { const p = window.__pkm, cat = p.catalog(), ok = cards.filter(id => cat.some(q => q.id === id)), days = ['2026-12-01', '2026-12-04', '2026-12-08', '2026-12-12', '2026-12-16', '2026-12-20', '2026-12-23', '2026-12-26', '2026-12-28'];
    p.setState({ hkFold: true, hvFold: false, purchases: ok.map((id, i) => ({ id: 'shot-' + i, date: days[i], where: 'Boutique', total: null, lines: [{ pid: id, qty: 1, lang: 'FR', cond: 'NM' }] })), sales: [], extra: ok }); }, CARDS);
  const own = { buddy: 5, dexTips: 2, dexSel: 5, pkOwn: [1, 4, 5, 7, 25], pa: 1500 };
  await page.evaluate(o => { const p = window.__pkm; p.paChoose && p.paChoose('sala', true); p.setState(o); p.tab('home'); window.scrollTo(0, 0); }, own); await wait(2500); await navTake('home');
  await page.evaluate(o => { const p = window.__pkm; p.setState(Object.assign({ gameTab: 'dex' }, o)); p.tab('market'); }, own); await wait(2500); await calmHead(); await navTake('jeux'); await navShow('jeux');
  await page.evaluate(() => window.__pkm.setState({ dexSel: 5 }));
  console.log(await glide({ sel: '.pkm-dex-node', top: 330, ms: 10 })); await wait(1200);
  await film('evo', async () => {
    await frames(40);
    await tapEl(page.locator('.pkm-dex-node[aria-label^="Dracaufeu"]').first()); await frames(36);
    await glide({ to: 0, ms: 900 }); await frames(38);
    await tapEl(page.locator('.pkm-dex-k-a')); await wait(400);
    let seen = 0, off = 0;
    for (let i = 0; i < 400 && off < 28; i++) { const on = await page.locator('.pkm-evo-fx').count(); if (on) seen = 1; if (seen && !on) off++; await navOff(on > 0); await frames(1); }
    const b = await page.locator('nav[aria-label="Navigation principale"] button[aria-label="Accueil"]').boundingBox();
    await tapAt(b.x + b.width / 2, b.y + b.height / 2); await navShow('home'); await frames(95);
  });
  GAME = {};
}
if (ONLY === 'all' || ONLY === 'pg') {
  // Pré-gradation de A à Z : photo du recto (Dracaufeu), du verso, analyse, notes PSA, PCA, CCC et rentabilité.
  await go('home'); await page.evaluate(u => { window.__camSrc = u; window.__camH = 0.6; }, DRACO_URL);
  await page.waitForFunction(() => window.__pkm && window.__pkm.pgOpen, null, { timeout: 15000 });
  await page.evaluate(() => window.__pkm.pgOpen()); await wait(3000);
  await film('pg', async () => {
    await frames(30);
    await tapEl(page.locator('[aria-label^="Prendre la photo du recto"]')); await frames(40);
    await page.evaluate(u => { window.__camSrc = u; }, BACK_URL); await frames(20);
    const v = page.locator('[aria-label^="Prendre la photo du verso"]');
    await v.waitFor({ timeout: 5000 }).catch(() => {});
    if (await v.count()) await tapEl(v);
    // Fin de l'analyse : la fenêtre « C'est laquelle ? » est réglée hors film (Dracaufeu du Set de Base), puis le résultat.
    for (let i = 0; i < 400; i++) { await skip(1); if (i > 60 && (await page.evaluate(() => window.__pkm.st().pgStep)) === 'result') break; await shot(); }
    await skip(25);
    const pick = page.locator('button, [role="button"]', { hasText: /Set de Base/ }).first();
    if (await pick.count()) { const b = await pick.boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await skip(45); } else console.log('pg : proposition introuvable');
    await frames(45);
    // Résultat : défilement doux jusqu'aux 3 entreprises et à la rentabilité.
    await page.evaluate(() => { const els = [...document.querySelectorAll('body *')].filter(e => e.scrollHeight > e.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(e).overflowY)); const sc = els.sort((a, b) => b.clientHeight - a.clientHeight)[0] || document.scrollingElement;
      const to = sc.scrollHeight - sc.clientHeight, T = 24000, t0 = performance.now(), from = sc.scrollTop;
      const f = t => { const k = Math.min(1, (t - t0) / T), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; sc.scrollTop = from + (to - from) * e; if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await frames(750);
  });
}
if (ONLY === 'all' || ONLY === 'dex') {
  // Pokédex (2026-12-30, porteur) : 2 s sur l'appareil, appui bien visible sur « Tous les Pokémon », puis la liste défile
  // rapidement jusqu'en bas pour montrer tout ce que les PA débloquent.
  GAME = { buddy: 4, pa: 1500, unlocked: [1, 2, 4, 5, 7, 25, 133] };
  await go('home');
  await page.evaluate(() => { const p = window.__pkm; if (p.paChoose) p.paChoose('sala', true); p.setState({ gameTab: 'dex', buddy: 4, dexSel: 4, dexTips: 2, pkOwn: [1, 2, 4, 5, 7, 25, 133] }); p.tab('market'); window.scrollTo(0, 0); }); await wait(3000);
  await calmHead(); await navTake('jeux'); await navShow('jeux');
  await film('dex', async () => {
    await frames(60);
    await pressEl('.pkm-dex-all'); await navOff(true); await frames(40);
    await page.evaluate(() => { document.querySelectorAll('.pkm-dexl-grid img').forEach(i => { i.loading = 'eager'; }); }); await wait(1500);
    await page.evaluate(() => { let e = document.querySelector('.pkm-dexl-grid'); while (e && !(e.scrollHeight > e.clientHeight + 100 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; e.id = '__dexl'; });
    console.log(await glide({ in: '#__dexl', to: 999999, ms: 9000 })); await frames(270 + 50);
  });
  GAME = {};
}
if (ONLY === 'series') {
  // Capture haute de « Toutes les séries » (sans la barre du bas) pour faire défiler l'écran sur le site.
  await page.clock.resume();
  await go('home'); await page.evaluate(() => { window.__pkm.tab('collection'); window.scrollTo(0, 0); }); await wait(4000);
  await hideNav();
  const full = () => page.evaluate(() => { let m = document.scrollingElement.scrollHeight; document.querySelectorAll('body *').forEach(e => { if (/auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 300) m = Math.max(m, e.scrollHeight + e.getBoundingClientRect().top); }); return Math.min(4200, Math.ceil(m)); });
  let h = await full();
  await page.setViewportSize({ width: W, height: h }); await wait(3000); h = await full(); await page.setViewportSize({ width: W, height: h }); await wait(2500);
  await page.screenshot({ path: OUT + 'series-long.png', clip: { x: 0, y: 0, width: W, height: h } }); console.log('✓ series-long.png (' + h + ')');
}
if (ONLY === 'partenaires') {
  // Capture haute de « La vitrine de nos partenaires » (sans la barre du bas), avec les vrais partenaires de partners.json.
  await go('home'); await page.evaluate(() => { window.scrollTo(0, 0); window.__pkm.coinGo('vit'); }); await wait(3500);
  await page.setViewportSize({ width: W, height: 1500 }); await wait(2500); await hideNav();
  await page.screenshot({ path: OUT + 'partenaires.png' }); console.log(await page.evaluate(() => document.body.innerText.slice(0, 1500)));
}
if (ONLY === 'radarprobe') {
  await go('radar', 6000); await page.screenshot({ path: OUT + 'radar-0.png' });
  console.log(await page.evaluate(() => [...document.querySelectorAll('button')].map(b => b.innerText.replace(/\n/g, ' ').trim()).filter(Boolean).join(' / ')));
}
await browser.close();
