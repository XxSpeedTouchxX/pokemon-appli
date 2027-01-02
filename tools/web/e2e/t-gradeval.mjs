// Valeur des cartes gradées (2027-01-01, porteur) : vraie moyenne des ventes eBay dès la première vente pour la
// carte et la note, sinon estimation = montant fixe + cote × coefficient. Contrôles : les vraies moyennes s'affichent
// telles quelles, les notes d'une entreprise baissent toujours de la plus haute à la plus basse, rien ne déborde.
import { launch, BASE as E2E, shot } from './helpers.mjs';
import { readFileSync } from 'node:fs';
const sold = JSON.parse(readFileSync(new URL('../../../web/data/graded-sold.json', import.meta.url), 'utf8')).cards;
const tuned = JSON.parse(readFileSync(new URL('../../../web/data/graded-sold.json', import.meta.url), 'utf8')).tuned.cards;
const browser = await launch(); let bad = 0; const ok = (l, c) => { console.log((c ? '✓ ' : '✗ ') + l); if (!c) bad++; };
const N = t => String(t).replace(/[\s  ]+/g, ' ').trim(), num = t => Number(N(t).replace(/[^\d,]/g, '').replace(',', '.'));
const rnd = v => (v >= 20 ? Math.round(v) : Math.round(v * 10) / 10);
for (const w of [390, 320]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2 });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?today=2026-12-31&debug', { waitUntil: 'load' }); await page.waitForTimeout(2500); await page.evaluate(() => window.__pkm.resetCollection("empty")); await page.waitForTimeout(500);
  const G = page.locator('section.pkm-fi section[aria-label="Prix gradés"]');
  const ids = w === 390 ? [...Object.keys(sold), 'base1-4', 'sv03.5-199'] : ['me02.5-276', 'me05-116', 'sv10-231', 'base1-4'];
  let real = 0, seen = 0; const wrong = [], order = [], over = [];
  for (const id of ids) {
    await page.evaluate(i => window.__pkm.fiOpen(i), id); await page.waitForTimeout(w === 390 ? 130 : 900);
    if (!await G.count()) { await page.waitForTimeout(500); if (!await G.count()) continue; }
    seen++;
    const cos = await G.locator('.pkm-fg-co').evaluateAll(cs => cs.map(c => [c.querySelector('img').alt, [...c.querySelectorAll('.pkm-fg-row')].map(r => [r.querySelector('b').textContent.replace(',', '.'), r.querySelector('i') ? r.querySelector('i').textContent : '', r.querySelector('.pkm-fg-v').textContent, r.querySelector('.pkm-fg-est').textContent, r.scrollWidth > r.clientWidth + 1 || r.querySelector('.pkm-fg-v').scrollWidth > r.querySelector('.pkm-fg-v').clientWidth + 1, r.classList.contains('pkm-fg-sold') && !!r.querySelector('.pkm-fg-ok img')])]));
    cos.forEach(([co, rows]) => rows.forEach(([g, lab, v, est, ov, green], i) => {
      const k = co + '-' + g + (lab ? lab.replace(/[^A-Z]/g, '') : ''), r = (sold[id] || {})[k];
      if (r) { real++; if (Math.abs(num(v) - rnd(r.avg)) > 0.01 || /≈/.test(v) || est !== (r.n > 1 ? 'Moyenne de ' + r.n + ' ventes' : '1 vente réussie') || !green) wrong.push([id, k, v, est, r.avg]); }
      else if (((tuned[id] || {}).est || {})[k] && num(v) !== rnd(tuned[id].est[k])) wrong.push([id, k, v, 'estimation réglée', tuned[id].est[k]]);
      else if (!/^≈/.test(v) || est !== 'Estimation' || green) wrong.push([id, k, v, est]);
      if (i && num(rows[i - 1][2]) < num(v) && (/≈/.test(v) || /≈/.test(rows[i - 1][2]))) order.push([id, k, rows[i - 1][2], v]);
      if (tuned[id] && Number(g) < tuned[id].min) wrong.push([id, k, 'note sous ' + tuned[id].min]);
      if (ov) over.push([id, k]);
    }));
    if (w === 320 || id === 'me02.5-276') { await G.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('gradeval-' + id + '-' + w + '.png') }); }
  }
  ok(w + ' px : ' + seen + ' cartes lues, ' + real + ' vraies moyennes', seen >= ids.length - 8 && real > 5);
  ok('montants et mentions justes ' + JSON.stringify(wrong.slice(0, 4)), !wrong.length);
  ok('notes toujours dans l’ordre ' + JSON.stringify(order.slice(0, 6)), !order.length);
  ok('rien ne déborde ' + JSON.stringify(over.slice(0, 4)), !over.length);
  ok('aucune erreur JS ' + errors.slice(0, 2).join(), !errors.length);
  await ctx.close();
}
await browser.close(); process.exit(bad ? 1 : 0);
