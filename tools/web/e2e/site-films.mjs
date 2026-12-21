// Petits films de l'app pour la vitrine /decouvrir/ (2026-12-21, porteur) : radar (scan de ma zone à 15 km),
// calendrier JCC (frise sur un an puis zoom sur Règne Delta), Ma ligue (gains de PL, rang qui monte, cœur enflammé).
// Horloge de la page arrêtée (page.clock) : chaque image avance le temps de 1/30 s (minuteries, requestAnimationFrame et
// animations CSS), puis une capture nette (×2) est prise ; site-films-encode.py monte les images à 30 i/s.
//   E2E_BASE=http://localhost:8765 node e2e/site-films.mjs [radar|cal|ligue|probe]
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
async function fake(route) {
  const req = route.request(), p = new URL(req.url()).pathname;
  const send = (s, j) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
  const fn = p.replace('/rest/v1/rpc/', '');
  if (fn === 'game_state') return send(200, { unlimited: false, pk: 8500, pa: 1500, pk_earned: 26000, pa_day: '2026-12-21', pa_streak: 6, today: '2026-12-21', grade: 4,
    unlocked: [1, 2, 4, 5, 7, 25, 133], shop: {}, buddy: 4, premium: { on: true, plan: 'mensuel', status: 'active' } });
  if (fn === 'season_board') return send(200, { unit: 'pl', season: { n: 1, start: '2026-12-01T23:00:00Z', end: '2027-01-30T23:00:00Z' }, players: 1284, ranked: 1284,
    top: PSEUDOS.map((ps, i) => ({ id: 'u-' + i, rank: i + 1, pseudo: ps, grade: Math.max(0, 5 - Math.floor(i / 2)), pl: [4820, 4510, 4130, 3870, 3560, 3320, 3050, 2890, 2640, 2410, 2280, 2050][i], me: false, avatar: AVAS[i % AVAS.length] })),
    me: { id: UID, rank: ME_RANK, pl: ME_PL }, pl_season: ME_PL, pl_total: 3100, pk_total: 26000, grade: 4 });
  if (fn === 'trade_state') return send(200, { adult: true, age_ok: true, mine: [], demand: {}, supply: {} });
  if (fn === 'quick_msg_state') return send(200, { unread: 0, left: 10, off: false });
  if (fn === 'apple_state') return send(200, { store: null, first: true, products: [] });
  if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Sacha', age_range: '25-35', starter: 4, buddy: 4, news_optin: false, role: 'user', status: 'active' }]);
  if (p.startsWith('/rest/v1/rpc/')) return send(200, null);
  return send(404, {});
}
const browser = await launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
// Grenoble, place Victor-Hugo : cohérent avec la capture des boutiques (Fnac Grenoble Victor Hugo).
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, locale: 'fr-FR', isMobile: true, hasTouch: true,
  permissions: ['geolocation'], geolocation: { latitude: 45.1885, longitude: 5.7245, accuracy: 30 } });
await ctx.route(/fonts\.(googleapis|gstatic)|pokemontcg|scrydex|ebay\.(com|fr)|ebayimg/, r => r.abort());
await ctx.route(FAKE + '/**', fake);
await ctx.addInitScript(() => {
  // Animations CSS avancées à la main, image par image.
  window.__stepAnims = ms => document.getAnimations().forEach(a => { try {
    if (a.playState === 'finished' || a.playState === 'idle') return;
    const t = a.currentTime || 0; a.pause(); const end = a.effect && a.effect.getComputedTiming().endTime;
    if (isFinite(end) && t + ms >= end) a.finish(); else a.currentTime = t + ms;
  } catch (e) { /* rien */ } });
});
await ctx.addInitScript(() => { try { localStorage.setItem('pkm-grade-force', '4'); localStorage.setItem('pkm-intro-skip', '1'); localStorage.setItem('pkm-pky-asked', '1'); } catch (e) { /* rien */ } });
const page = await ctx.newPage(); page.on('pageerror', e => console.log('ERR', e.message));
await page.clock.install();
const FPS = 30, STEP = 1000 / FPS;
let dir = null, nf = 0;
const frames = async n => { for (let i = 0; i < n; i++) {
  await page.evaluate(ms => window.__stepAnims(ms), STEP); await page.clock.runFor(STEP);
  await page.screenshot({ path: dir + String(nf++).padStart(5, '0') + '.jpg', type: 'jpeg', quality: 90 });
} };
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

if (ONLY === 'probe') {
  await go('home'); await page.evaluate(() => { window.scrollTo(0, 0); window.__pkm.coinGo('lig'); }); await wait(3000);
  const h = await page.evaluate(() => { const e = [...document.querySelectorAll('*')].find(x => x.childElementCount === 0 && x.textContent.trim() === '#24'); if (!e) return 'none'; const out = []; let c = e; for (let i = 0; i < 7 && c; i++) { out.push(c.tagName + '.' + c.className + ' :: ' + c.innerText.replace(/\n/g, ' | ').slice(0, 160)); c = c.parentElement; } const card = e.parentElement.parentElement.parentElement; out.push(card.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').slice(0, 5000)); return out.join('\n'); });
  console.log(h.slice(0, 6000));
}
// Doigt dessiné à l'endroit touché, pour que le visiteur voie le geste.
const tapAt = async (x, y) => {
  await page.evaluate(([x, y]) => {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;z-index:99999;left:' + (x - 22) + 'px;top:' + (y - 22) + 'px;width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.45);border:2px solid #fff;box-shadow:0 0 0 6px rgba(255,214,10,.35);pointer-events:none;transform:scale(.6);opacity:0;transition:transform .25s ease-out,opacity .25s';
    document.body.appendChild(d); requestAnimationFrame(() => { d.style.transform = 'scale(1)'; d.style.opacity = '1'; });
    setTimeout(() => { d.style.transform = 'scale(1.5)'; d.style.opacity = '0'; }, 420); setTimeout(() => d.remove(), 900);
  }, [x, y]);
  await frames(11); await page.touchscreen.tap(x, y);
};
const tapEl = async loc => { const b = await loc.boundingBox(); await tapAt(b.x + b.width / 2, b.y + b.height / 2); };

if (ONLY === 'all' || ONLY === 'radar') {
  await go('radar', 7000);
  await film('radar', async () => {
    await frames(30);
    await tapEl(page.getByRole('button', { name: '15 km', exact: true })); await frames(36);
    await tapEl(page.getByRole('button', { name: 'Scanner ma zone' })); await frames(290);
  });
}
if (ONLY === 'all' || ONLY === 'cal') {
  await go('home'); await page.evaluate(() => { window.scrollTo(0, 0); window.__pkm.coinGo('cal'); }); await wait(4000);
  // Départ un an avant (décembre 2025, au bord gauche), puis la frise glisse jusqu'à Règne Delta, centré.
  const info = await page.evaluate(() => {
    const w = document.querySelector('.pkm-cal-strip'), m = [...document.querySelectorAll('.pkm-cal-m')], i = m.findIndex(x => x.classList.contains('pkm-cal-m-now'));
    const start = m[i - 12], rd = [...document.querySelectorAll('[aria-label]')].find(x => /^Règne Delta/.test(x.getAttribute('aria-label') || ''));
    const wr = w.getBoundingClientRect(), r = rd.getBoundingClientRect();
    const x0 = start.getBoundingClientRect().left - wr.left + w.scrollLeft - 8, x1 = r.left - wr.left + w.scrollLeft + r.width / 2 - w.clientWidth / 2;
    w.style.scrollBehavior = 'auto'; w.scrollLeft = x0;
    return { label: start.innerText.replace(/\n/g, ' ').slice(0, 40), x0, x1 };
  });
  console.log(JSON.stringify(info)); await wait(1500);
  await film('cal', async () => {
    await frames(30);
    await page.evaluate(({ x0, x1 }) => { new Promise(ok => {
      const w = document.querySelector('.pkm-cal-strip'), T = 6500, t0 = performance.now();
      const f = t => { const k = Math.min(1, (t - t0) / T), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; w.scrollLeft = x0 + (x1 - x0) * e; if (k < 1) requestAnimationFrame(f); else ok(); };
      requestAnimationFrame(f);
    }); }, info);
    await frames(225);
    await tapEl(page.locator('[aria-label^="Règne Delta"]').first()); await frames(130);
  });
}
if (ONLY === 'all' || ONLY === 'ligue') {
  await go('home'); await page.evaluate(() => { window.scrollTo(0, 0); window.__pkm.coinGo('lig'); }); await wait(3500);
  const FEU = 'data:image/svg+xml;base64,' + readFileSync(ROOT + 'web/decouvrir/assets/img/pl-feu.svg').toString('base64');
  await page.evaluate(() => { const p = document.querySelector('.pkm-pg-pseudo'); if (p) p.textContent = 'Sacha'; });
  await film('ligue', async () => {
    await frames(30);
    await page.evaluate(FEU => { new Promise(ok => {
      const card = document.querySelector('.pkm-pg-card'), rankB = card.querySelector('.pkm-pg-rank b'), plB = card.querySelector('.pkm-pg-stats b'), prize = card.querySelector('.pkm-pg-prize');
      const plImg = plB.querySelector('img'), num = n => n.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');
      const setPl = v => { plB.lastChild.textContent = num(v); };
      card.style.position = 'relative'; card.style.transition = 'box-shadow .5s, outline-color .5s';
      // Rang : classement des 12 premiers (PL), puis 1 place pour 30 PL en dessous.
      const TOP = [4820, 4510, 4130, 3870, 3560, 3320, 3050, 2890, 2640, 2410, 2280, 2050];
      const rankOf = pl => { const i = TOP.findIndex(v => pl > v); return i >= 0 ? i + 1 : 13 + Math.max(0, Math.round((2050 - pl) / 40)); };
      const gains = [[120, 'Mission réussie · Suivre Dropicards sur TikTok'], [150, 'Mission réussie · 5 jours d’affilée'], [200, 'Parrainer un ami · Léo a rempli les conditions'],
        [240, 'Mission réussie · Partage validé'], [200, 'Parrainer un ami · Inès a rempli les conditions'], [160, 'Mission réussie · Suivre Dropicards sur Instagram']];
      let pl = 1580, rank = 24, zone = false, i = 0;
      const css = document.createElement('style'); css.textContent = '@keyframes plUp{0%{opacity:0;transform:translate(-50%,10px) scale(.7)}15%{opacity:1;transform:translate(-50%,0) scale(1.08)}25%{transform:translate(-50%,0) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-34px)}}'
        + '@keyframes rkBump{0%{transform:scale(1)}40%{transform:scale(1.35)}100%{transform:scale(1)}}@keyframes zoneIn{0%{opacity:0;transform:scale(.4)}60%{opacity:1;transform:scale(1.15)}100%{transform:scale(1)}}';
      document.head.appendChild(css);
      const pop = (g, label) => {
        const d = document.createElement('div');
        d.style.cssText = 'position:absolute;left:50%;top:56%;z-index:5;text-align:center;pointer-events:none;animation:plUp 1.55s ease-out forwards;white-space:nowrap';
        d.innerHTML = '<div style="font:800 30px/1 Plus Jakarta Sans,sans-serif;color:#3EE07A;text-shadow:0 2px 10px rgba(0,0,0,.6)">+' + g + ' PL</div><div style="margin-top:6px;font:700 11.5px/1.2 Plus Jakarta Sans,sans-serif;color:#fff;background:rgba(10,12,24,.82);padding:5px 9px;border-radius:999px;border:1px solid rgba(62,224,122,.6)">' + label + '</div>';
        card.appendChild(d); setTimeout(() => d.remove(), 1600);
      };
      const tween = (from, to, ms, fn) => new Promise(r => { const t0 = performance.now(); const f = t => { const k = Math.min(1, (t - t0) / ms); fn(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
      const enterZone = () => {
        zone = true;
        card.style.outline = '2px solid #3EE07A'; card.style.outlineOffset = '-2px'; card.style.boxShadow = '0 0 0 4px rgba(62,224,122,.18), 0 0 28px rgba(62,224,122,.45)';
        const tag = document.createElement('span'); tag.textContent = 'En zone de lots';
        tag.style.cssText = 'display:inline-block;margin:2px 0;padding:2px 8px;border-radius:999px;background:rgba(62,224,122,.18);color:#3EE07A;font:800 10.5px/1.5 Plus Jakarta Sans,sans-serif;animation:zoneIn .5s ease-out';
        card.querySelector('.pkm-pg-rank small').after(tag);
        plImg.src = FEU; plImg.width = 34; plImg.height = 34; plImg.style.width = '34px'; plImg.style.height = '34px'; plImg.style.animation = 'zoneIn .6s ease-out';
        prize.textContent = 'Dans le top 10 : un lot t’attend si tu y restes'; prize.style.color = '#3EE07A';
      };
      const step = async () => {
        if (i >= gains.length) return ok();
        const [g, label] = gains[i++]; pop(g, label);
        const to = pl + g, r1 = rankOf(to);
        await Promise.all([tween(pl, to, 900, v => setPl(v)), tween(rank, r1, 900, v => { if (rankB.textContent !== '#' + v) { rankB.textContent = '#' + v; } })]);
        pl = to; rank = r1; rankB.style.animation = 'none'; void rankB.offsetWidth; rankB.style.animation = 'rkBump .45s ease-out';
        if (!zone) prize.textContent = rank <= 10 ? prize.textContent : 'Encore ' + (rank - 10) + ' place' + (rank - 10 > 1 ? 's' : '') + ' pour le top 10 : gagne des PL avec les défis';
        if (!zone && rank <= 10) enterZone();
        setTimeout(step, 700);
      };
      step();
    }); }, FEU);
    await frames(380);
  });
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
if (ONLY === 'radarprobe') {
  await go('radar', 6000); await page.screenshot({ path: OUT + 'radar-0.png' });
  console.log(await page.evaluate(() => [...document.querySelectorAll('button')].map(b => b.innerText.replace(/\n/g, ' ').trim()).filter(Boolean).join(' / ')));
}
await browser.close();
