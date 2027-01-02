// « Tout afficher » : barre de recherche « Où est ma carte ? » (2027-01-02, porteur, point C10) : page, rangée et place dans
// l'ordre du classeur ; un appui ouvre la bonne page et fait briller la carte.
import { launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const N = t => String(t || '').replace(/\s+/g, ' ').trim();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?today=2026-10-31&debug', { waitUntil: 'load' }); await page.waitForTimeout(3000);
// 40 cartes de plusieurs extensions : 5 pages.
const SEC = page.locator('section[aria-label="Mon classeur"]'), HF = page.locator('section.pkm-hf');
const open = async () => { await SEC.locator('.pkm-hk-all').click(); await page.waitForTimeout(500); };
const addAll = l => page.evaluate(l => { const p = window.__pkm; p.setState({ purchases: l.map((id, i) => ({ id: 'q' + i, date: '2026-10-30', where: '', total: null, lines: [{ pid: id, qty: 1, lang: 'FR', cond: 'NM' }] })), sales: [] }); }, l);
const cat = await page.evaluate(async () => (await (await fetch('data/cards-base.json')).json()).cards.filter((c, i) => i % 430 === 0).map(c => c[0]).slice(0, 40));
await page.evaluate(l => window.__pkm.setState({ extra: l }), cat);
await addAll(cat); await page.waitForTimeout(1200);
for (const sort of ['price', 'set', 'num']) {
  await page.evaluate(s => window.__pkm.setState({ hbSort: s, hbcp: 0 }), sort); await page.waitForTimeout(300);
  await open();
  const names = await HF.locator('.pkm-hf-tile').evaluateAll(l => l.map(b => b.getAttribute('aria-label').split(',')[0]));
  const uniq = names.filter(n => names.filter(m => m === n).length === 1), name = uniq[Math.min(23, uniq.length - 1)];
  await HF.locator('input[type="search"]').fill(name); await page.waitForTimeout(300);
  const row = HF.locator('.pkm-plc-r').first(), txt = N(await row.innerText());
  const where = N(await row.locator('em').innerText());
  if (sort === 'price') { ok('résultat : nom et place (' + txt + ')', txt.indexOf(name) >= 0 && /Page \d+ · .+, (à gauche|au milieu|à droite)/.test(where)); await page.screenshot({ path: shot('place-1.png') }); }
  ok(sort + ' : grille et filtres cachés pendant la recherche', (await HF.locator('.pkm-hf-tile').count()) === 0);
  await row.click(); await page.waitForSelector('.pkm-plc-here', { timeout: 8000 }).catch(() => 0); await page.waitForTimeout(250);
  const pg = N(await SEC.locator('span[aria-live]').innerText());
  const got = await SEC.evaluate(s => {
    const el = s.querySelector('.pkm-plc-here'); if (!el) return null;
    const all = [...s.querySelectorAll('.pkm-hk-grid button')], r = el.getBoundingClientRect();
    const tops = [...new Set(all.map(b => Math.round(b.getBoundingClientRect().top)))].sort((a, b) => a - b), lefts = [...new Set(all.map(b => Math.round(b.getBoundingClientRect().left)))].sort((a, b) => a - b);
    return { label: el.getAttribute('aria-label').split(',')[0], row: tops.findIndex(t => Math.abs(t - r.top) < 12), col: Math.round((r.left - lefts[0]) / (r.width + 8)), vis: r.top > 0 && r.bottom < innerHeight };
  });
  const R = got && (got.row < 3 ? ['en haut', 'rangée du milieu', 'en bas'][got.row] : (got.row + 1) + 'ᵉ rangée') + ', ' + ['à gauche', 'au milieu', 'à droite'][got.col];
  ok(sort + ' : « ' + where + ' » = vraie place (' + pg + ', ' + R + '), carte visible', !!got && got.label === name && got.vis && where === 'Page ' + /Page (\d+)/.exec(pg)[1] + ' · ' + R);
  if (sort === 'set') await page.screenshot({ path: shot('place-2.png') });
}
await open();
await HF.locator('input[type="search"]').fill('zzzz'); await page.waitForTimeout(250);
ok('carte absente : message clair', /n’est pas dans ton classeur/.test(N(await HF.innerText())));
await HF.locator('button[aria-label="Effacer la recherche"]').click(); await page.waitForTimeout(250);
ok('effacer : toutes les cartes reviennent', (await HF.locator('.pkm-hf-tile').count()) === 30);
const num = await page.evaluate(() => { const p = window.__pkm.catalog().find(q => q.tcg && q.numShort && window.__pkm.st().purchases.some(a => a.lines[0].pid === q.id)); return { n: p.numShort, name: p.name }; });
await HF.locator('input[type="search"]').fill(num.n); await page.waitForTimeout(250);
ok('recherche par numéro « ' + num.n + ' »', N(await HF.locator('.pkm-plc-l').innerText()).indexOf(num.name) >= 0);
console.log(res.join('\n')); console.log(errors.length ? 'Erreurs : ' + errors.join(' | ') : 'aucune erreur');
await browser.close();
if (res.some(r => r.startsWith('✗')) || errors.length) process.exitCode = 1;
