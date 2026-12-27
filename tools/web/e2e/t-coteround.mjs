// Cotes arrondies (2026-12-27, porteur) : à l'euro dès 20 €, au dixième en dessous, sur toutes les cartes de l'app
// (cote, état, note) ; produits scellés et vrais prix relevés inchangés.
import { launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch(), res = [], errors = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), N = t => String(t || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?today=2026-12-27&start=home&debug', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pkm && window.__pkm.catalog, null, { timeout: 20000 });
await page.evaluate(() => { window.__pkm.setState({ onb: 0, tuto: 'done', tutoStep: -2 }); window.__pkm.fiOpen('me06-138'); });
await page.locator('section.pkm-fi .pkm-fm-row').first().waitFor({ timeout: 20000 });
const r = await page.evaluate(() => {
  const k = window.__pkm, c = v => k.cote({ id: 'zz', tcg: true, type: 'card', cm: v / 1.25 });
  const all = window.__TCG ? window.__TCG.rows : null;
  return { ex: [449.4, 449.5, 449.99, 16.76, 19.94, 19.96, 20.49, 20.5, 0.07, 0.03].map(v => [v, c(v), k.eur(c(v))]),
    sealed: k.cote({ id: 'zs', real: true, type: 'sealed', cm: 44.76 }), eur: [k.eur(449), k.eur(16.8), k.eur(244.64), k.eur(0)] };
});
const want = { 449.4: 449, 449.5: 450, 449.99: 450, 16.76: 16.8, 19.94: 19.9, 19.96: 20, 20.49: 20, 20.5: 21, 0.07: 0.1, 0.03: 0.03 };
ok('arrondis : ' + r.ex.map(e => e[0] + ' → ' + N(e[2])).join(' · '), r.ex.every(e => Math.abs(e[1] - want[e[0]]) < 1e-9));
ok('format : ' + r.eur.map(N).join(' · '), r.eur.map(N).join('|') === '449 €|16,80 €|244,64 €|0 €');
ok('scellé : centimes gardés (' + r.sealed + ')', Math.abs(r.sealed - 55.95) < 1e-9);
const good = t => { const v = Number(t.replace(/[^\d,]/g, '').replace(',', '.')); return v >= 20 ? /^\D*[\d ]+ €$/.test(t) : v < 0.05 || /^\D*\d+( €|,\d0 €)$/.test(t); };
const vals = async (sel) => (await page.locator(sel).allInnerTexts()).join(' ').replace(/[\u00a0\u202f]/g, ' ').match(/\d[\d ]*(?:,\d+)? €/g) || [];
const gr = await vals('section.pkm-fi .pkm-fg');
ok('prix gradés arrondis (' + gr.length + ') : ' + gr.slice(0, 5).join(' · '), gr.length > 8 && gr.every(good));
await page.screenshot({ path: shot('cote-arrondie-fiche.png') });
for (const id of ['me06', 'base1']) {
  await page.evaluate(i => { const k = window.__pkm; k.setState({ fiId: null }); k.openSet ? k.openSet(i) : k.push('set', { setId: i }); }, id).catch(() => {});
  await page.waitForTimeout(1500);
  const t = N(await page.locator('body').innerText()).match(/\d[\d ]*(?:,\d+)? €/g) || [];
  const bad = t.filter(q => !good(q.trim()));
  ok('écran ' + id + ' : ' + t.length + ' montants, non arrondis : ' + (bad.slice(0, 5).join(' · ') || 'aucun'), t.length > 5 && !bad.length);
  await page.screenshot({ path: shot('cote-arrondie-' + id + '.png') });
}
ok('aucune erreur JavaScript ' + errors.join(' | '), !errors.length);
console.log(res.join('\n')); await browser.close(); process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
