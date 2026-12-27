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
  const out = { t: N(await row.innerText()), head: N(await page.locator('section.pkm-fi .pkm-fi-price').innerText()), h: await page.locator('section.pkm-fi .pkm-fm-row').evaluateAll(l => l.map(e => e.offsetHeight)), over: await row.evaluate(e => e.scrollWidth > e.clientWidth) };
  if (w || today === '2026-12-27') await page.screenshot({ path: shot('ebay-ventes-' + id + '-' + (w || 390) + '.png') });
  await ctx.close(); return out;
};
const [a, b, c, d] = await Promise.all([run('2026-12-27', 'me06-138'), run('2027-02-10', 'me06-138'), run('2026-12-27', 'me06-136'), run('2026-12-27', 'me06-138', 320)]);
ok('eBay : « ' + a.t + ' »', /9 ventes réussies Prix du milieu 449,99 € Relevé 27\/12/.test(a.t) && !/Estimation|≈/.test(a.t));
ok('la cote ne change pas : ' + a.head, a.head === b.head && !/449/.test(a.head));
ok('relevé de plus de 30 jours : l’estimation revient (« ' + b.t + ' »)', /≈.*Estimation/.test(b.t) && !/Relevé/.test(b.t));
ok('autre carte : estimation (« ' + c.t + ' »)', /≈.*Estimation/.test(c.t));
ok('bulles à la même hauteur, rien ne déborde (390 et 320 px) ' + a.h + ' / ' + d.h, new Set(a.h).size === 1 && new Set(d.h).size === 1 && !a.over && !d.over);
ok('aucune erreur JavaScript ' + errors.join(' | '), !errors.length);
console.log(res.join('\n')); await browser.close(); process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
