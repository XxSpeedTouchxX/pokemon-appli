// Ventes réussies eBay relevées à la main (2026-12-27, data/ebay-sold.json) : affichées sur la ligne eBay de la fiche, à la
// place de l'estimation, jamais dans la cote ; périmées après 30 jours ; les autres cartes gardent l'estimation.
import { launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch(), res = [], errors = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), N = t => String(t || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const run = async (today, id, w) => {
  const ctx = await browser.newContext({ viewport: { width: w || 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?today=' + today + '&start=home&debug', { waitUntil: 'load' });
  await page.waitForFunction(i => window.__pkm && window.__pkm.catalog().some(p => p.id === i) || (window.__pkm && window.__pkm.fiOpen && window.__pkm.st && !window.__o && (window.__o = 1, window.__pkm.setState({ onb: 0, tuto: 'done', tutoStep: -2 }), window.__pkm.fiOpen(i), false)), id, { timeout: 30000 }).catch(() => {});
  await page.evaluate(i => { window.__pkm.setState({ onb: 0, tuto: 'done', tutoStep: -2 }); window.__pkm.fiOpen(i); }, id);
  const row = page.locator('section.pkm-fi .pkm-fm-eb'); await row.waitFor({ timeout: 20000 }); await page.waitForTimeout(900);
  await row.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
  const hp = await page.evaluate(i => { const k = window.__pkm, p = k.catalog().find(z => z.id === i); return p ? k.fiPoints(p, { hist: {} }, k.cote(p)).pts.map(q => Math.round(q.v * 100) / 100) : [0]; }, id);
  const rows = page.locator('section.pkm-fi .pkm-fm-row');
  const out = { pts: hp, jump: Math.max(...hp.slice(-3).map((v, i, l) => i ? v / l[i - 1] : 1)), dp: N(await rows.nth(0).innerText()), cm: N(await rows.nth(1).innerText()), t: N(await row.innerText()), head: N(await page.locator('section.pkm-fi .pkm-fi-price').innerText()), h: await page.locator('section.pkm-fi .pkm-fm-row').evaluateAll(l => l.map(e => e.offsetHeight)), over: await row.evaluate(e => e.scrollWidth > e.clientWidth) };
  if (w || today === '2026-12-27') await page.screenshot({ path: shot('ebay-ventes-' + id + '-' + (w || 390) + '.png') });
  await ctx.close(); return out;
};
const g = await run('2026-12-27', 'me06-141'), h = await run('2026-12-27', 'me06-135'), i7 = await run('2026-12-27', 'me06-137'), i9 = await run('2026-12-27', 'me06-139'), i0 = await run('2026-12-27', 'me06-140');
const [e, a, b, c, d] = await Promise.all([run('2026-12-27', 'me06-136'), run('2026-12-27', 'me06-138'), run('2027-02-10', 'me06-138'), run('2026-12-27', 'me06-134'), run('2026-12-27', 'me06-138', 320)]);
ok('eBay : « ' + a.t + ' »', /9 ventes réussies Prix moyen 472,68 € Relevé 27\/12/.test(a.t) && !/Estimation|≈/.test(a.t));
ok('cote = 472,68 × 0,95 = 449 € (« ' + a.head + ' »), puis Cardmarket après 30 jours (« ' + b.head + ' »)', /^449 €/.test(a.head) && !/449|472/.test(b.head));
ok('Dropicards : « ' + a.dp + ' », Cardmarket inchangé : « ' + a.cm + ' »', /Cote Dropicards · ventes eBay 449 €/.test(a.dp) && !/Confiance/.test(a.dp) && /Toutes langues/.test(a.cm) && !/449|472/.test(a.cm) && /Confiance/.test(b.dp));
ok('136 Raikou-ex relevée aussi : « ' + e.dp + ' »', /ventes eBay 174 €/.test(e.dp) && /8 ventes réussies Prix moyen 183,52 €/.test(e.t));
ok('141 Méga-Rayquaza-ex relevée : « ' + g.dp + ' »', /ventes eBay 217 €/.test(g.dp) && /5 ventes réussies Prix moyen 228,24 €/.test(g.t));
ok('135 Méga-Sarmuraï-ex relevée : « ' + h.dp + ' »', /ventes eBay 25 €/.test(h.dp) && /5 ventes réussies Prix moyen 26,57 €/.test(h.t));
ok('137 Méga-Golemastoc-ex relevée : « ' + i7.dp + ' »', /ventes eBay 24 €/.test(i7.dp) && /8 ventes réussies Prix moyen 25,56 €/.test(i7.t));
ok('139 Millepertuis relevée : « ' + i9.dp + ' »', /ventes eBay 19,80 €/.test(i9.dp) && /5 ventes réussies Prix moyen 20,82 €/.test(i9.t));
ok('140 Confiance d’Amaryllis relevée : « ' + i0.dp + ' »', /ventes eBay 28 €/.test(i0.dp) && /5 ventes réussies Prix moyen 29,16 €/.test(i0.t));
ok('courbe : dernier point ' + a.pts.slice(-1) + ' €, sans faux bond (' + a.jump + ')', Math.abs(a.pts.slice(-1)[0] - 449) < 0.06 && a.jump < 1.25);
ok('relevé de plus de 30 jours : l’estimation revient (« ' + b.t + ' »)', /≈.*Estimation/.test(b.t) && !/Relevé/.test(b.t));
ok('autre carte : estimation (« ' + c.t + ' »)', /≈.*Estimation/.test(c.t));
ok('bulles à la même hauteur, rien ne déborde (390 et 320 px) ' + a.h + ' / ' + d.h, new Set(a.h).size === 1 && new Set(d.h).size === 1 && !a.over && !d.over);
ok('aucune erreur JavaScript ' + errors.join(' | '), !errors.length);
console.log(res.join('\n')); await browser.close(); process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
