// Plein écran sur iPhone (2027-01-01, porteur : « une bande en haut et une bande en bas ») : avec les marges d'un iPhone
// (59 px en haut, 34 px en bas), le fond de l'app touche les bords et aucun bouton n'est sous la barre d'état.
import { launch, BASE as E2E, shot } from './helpers.mjs';
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const TOP = 59, BOT = 34, browser = await launch();
const open = async (url, insets = true) => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.route(/tcgdex\.net|scrydex|pokemontcg|fonts\.g|openfreemap/, r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('pkm-premium-force', '1'); } catch (e) { /* rien */ } });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  if (insets) { const d = await ctx.newCDPSession(page); await d.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: TOP, bottom: BOT, left: 0, right: 0 } }); }
  await page.goto(E2E + url, { waitUntil: 'load' }); await page.waitForTimeout(3800);
  return [ctx, page];
};
// Boutons visibles (au premier plan) dont le haut passe sous la barre d'état ou le bas sous le trait de l'iPhone.
const bad = page => page.evaluate(t => [...document.querySelectorAll('button, a, input')].filter(e => {
  const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight) return false;
  if (r.top >= t - 1 || !(e.textContent.trim() || e.querySelector('svg, img'))) return false;
  const h = document.elementFromPoint(r.left + r.width / 2, Math.max(1, r.top + r.height / 2)); return !!h && e.contains(h);
}).map(e => (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30)), TOP);
const edge = page => page.evaluate(() => { const r = document.querySelector('.pkm-root').getBoundingClientRect(); return [r.top, innerHeight - r.bottom]; });
{
  const [ctx, page] = await open('/?start=home&debug');
  const set = o => page.evaluate(x => window.__pkm.setState(x), o);
  const see = async (name, full) => { await page.waitForTimeout(900); const e = await edge(page), b = await bad(page); ok(name + ' : bord à bord, rien sous l’heure' + (b.length ? ' (' + b.join(', ') + ')' : ''), e[0] === 0 && e[1] === 0 && b.length === 0); await page.screenshot({ path: shot('full-' + full + '.png') }); };
  await see('accueil', 'home');
  const nav = await page.evaluate(() => innerHeight - document.querySelector('nav[aria-label="Navigation principale"]').getBoundingClientRect().bottom);
  ok('barre du bas à ' + nav + ' px du bord, au-dessus du trait', nav >= 20 && nav <= 30);
  await page.locator('button[aria-label="Jeux"]').click(); await see('Jeux', 'games');
  await set({ screen: 'scan' }); await see('scan', 'scan');
  await set({ screen: 'radar' }); await see('Radar', 'radar');
  await set({ screen: 'home' });
  await page.evaluate(() => window.__pkm.fiOpen('sv08-238', {})); await see('fiche d’une carte', 'fi');
  await page.locator('.pkm-fi button[aria-label^="Agrandir"]').first().click(); await see('carte en grand', 'zoom');
  await set({ fiId: null, fiZoom: false }); await page.evaluate(() => window.__pkm.premOpen()); await see('DropiPass', 'prem');
  await ctx.close();
}
{
  const [ctx, page] = await open('/?first=1&debug');
  await page.waitForSelector('section[aria-label^="Bienvenue"]', { timeout: 15000 }); await page.waitForTimeout(3000);
  const s = await page.evaluate(() => { const r = document.querySelector('section[aria-label^="Bienvenue"]').getBoundingClientRect(); return [r.top, innerHeight - r.bottom]; }), b = await bad(page);
  ok('premier écran : bord à bord, rien sous l’heure' + (b.length ? ' (' + b.join(', ') + ')' : ''), s[0] === 0 && s[1] === 0 && !b.length);
  await page.screenshot({ path: shot('full-ob.png') }); await ctx.close();
}
{
  const [ctx, page] = await open('/?start=home&debug', false);
  const g = await page.evaluate(() => { const n = document.querySelector('nav[aria-label="Navigation principale"]').getBoundingClientRect(), h = document.querySelector('.pkm-hh').getBoundingClientRect(); return [innerHeight - n.bottom, h.top]; });
  ok('téléphone sans encoche : rien ne change (barre à ' + g[0] + ' px, en-tête à ' + g[1] + ' px)', g[0] === 8 && g[1] === 0);
  await ctx.close();
}
await browser.close();
res.forEach(l => console.log(l));
console.log(errors.length ? 'ERREURS : ' + errors.join(' | ') : 'aucune erreur');
