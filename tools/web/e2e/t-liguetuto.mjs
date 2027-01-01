// Explication de « Ma ligue » sur iPhone plein écran (2027-01-02, porteur) : étape 2, toute la carte du joueur (logo des PL
// compris) sous la bulle et au-dessus de la barre du bas, sans la saison ni les onglets ; aucune bulle sous la barre d'état.
import { launch, BASE as E2E, shot } from './helpers.mjs';
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const browser = await launch();
for (const [w, h, top, bot] of [[393, 852, 59, 34], [375, 667, 20, 0]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.route(/tcgdex\.net|scrydex|pokemontcg|fonts\.g|openfreemap/, r => r.abort());
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  const d = await ctx.newCDPSession(page); await d.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: top, bottom: bot, left: 0, right: 0 } });
  await page.goto(E2E + '/?start=progress&debug', { waitUntil: 'load' }); await page.waitForTimeout(2500);
  // Classement imité : carte complète (place, PL, phrase du top 5).
  await page.evaluate(() => { window.__pkm.tutoEnd(false); const t = Array.from({ length: 20 }, (_, i) => ({ rank: i + 1, pseudo: 'Dresseur' + (i + 1), grade: 2, pl: 900 - i * 30, me: i === 13 }));
    window.__pkm.setState({ ligueTuto: 'done', progBoard: { unit: 'pl', season: { n: 1, start: '2026-11-07T23:00:00Z', end: '2027-01-06T23:00:00Z' }, players: 40, top: t, me: { rank: 14, pl: 510 }, grade: 2 }, progAt: Date.now() }); });
  await page.waitForTimeout(500); await page.locator('button.pkm-pg-replay').click(); await page.waitForTimeout(1500);
  for (let i = 1; i <= 5; i++) {
    await page.waitForTimeout(1300);
    const g = await page.evaluate(() => { const R = q => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom) }; };
      return { bub: R('.pkm-tuto-bubble'), card: R('section.pkm-pg-card'), pin: R('.pkm-pg-pin'), season: R('.pkm-pg-season'), tab: R('.pkm-pg-tabs'), nav: R('nav[aria-label="Navigation principale"]'), fr: R('.pkm-tt-frame'), count: (document.querySelector('.pkm-tt-count') || {}).textContent }; });
    await page.screenshot({ path: shot('ligue-tuto-' + w + '-' + i + '.png') });
    ok(w + ' px, ' + g.count + ' : bulle sous la barre d’état (' + JSON.stringify(g) + ')', g.bub.t >= top + 8 && g.bub.b <= h - bot);
    if (i === 2) ok(w + ' px, étape 2 : carte entière visible et encadrée, saison et onglets hors de vue', g.card.t >= g.bub.b + 8 && g.card.b <= g.nav.t && g.fr.t <= g.card.t && g.fr.b >= g.card.b && g.pin.b <= g.bub.b);
    if (i === 1) ok(w + ' px, étape 1 : saison entière au-dessus de la bulle', g.season.b <= g.bub.t && g.fr.b >= g.season.b);
    if (i === 4) ok(w + ' px, étape 4 : onglets entiers au-dessus de la bulle', g.tab.b <= g.bub.t);
    if (i < 5) { await page.locator('.pkm-tt-next').click(); await page.waitForTimeout(80); await page.evaluate(() => 0); }
    // 1er appui : finit la phrase ; 2e : étape suivante.
    if (i < 5 && (await page.locator('.pkm-tt-count').textContent()) === g.count) await page.locator('.pkm-tt-next').click();
  }
  await page.evaluate(() => window.__pkm.tutoEnd(true)); await page.waitForTimeout(300);
  ok(w + ' px : saison et onglets de nouveau figés après l’explication', await page.evaluate(() => getComputedStyle(document.querySelector('.pkm-pg-pin')).position === 'sticky'));
  await ctx.close();
}
ok('aucune erreur JS', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log('Erreurs :', errors);
await browser.close(); process.exit(res.some(r => r[0] === '✗') || errors.length ? 1 : 0);
