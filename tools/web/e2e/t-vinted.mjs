// Vinted dans la fiche (2026-12-31, porteur) : seulement la ligne « Voir sur Vinted » du « Prix du marché », sans menu
// déroulant « Voir les annonces Vinted ». Rien n'est lu chez Vinted : un lien de recherche exacte.
const { launch, BASE: E2E } = await import('./helpers.mjs');
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [], vinted = [];
const KEY = 'pkm-collection-v1';
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|ebayimg|\/functions\/v1\//, r => r.abort());
await ctx.route(/vinted\.(fr|com)/, r => { vinted.push(r.request().url()); return r.abort(); });
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?debug', { waitUntil: 'load' }); await page.waitForTimeout(800);
await page.evaluate(k => { const d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; localStorage.setItem(k, JSON.stringify(d)); }, KEY);
await page.goto(E2E + '/?debug', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pkm && window.__pkm.fiOpen && window.__pkmEb && window.__pkmEb.item('me06-138'), null, { timeout: 15000 });
const row = page.locator('section.pkm-fi section.pkm-fm a.pkm-fm-vt');
for (const [id, want] of [['me06-138', /Rayquaza.*138\/\d+/i], ['base1-4', /Dracaufeu.*4\/102/i]]) {
  await page.evaluate(i => { window.__pkm.fiClose(); window.__pkm.fiOpen(i); }, id); await row.waitFor();
  const href = await row.getAttribute('href'), q = decodeURIComponent(new URL(href).searchParams.get('search_text')).replace(/-/g, ' ');
  ok(id + ' : une seule ligne « Voir sur Vinted », nouvelle page, recherche « ' + q + ' »', (await row.count()) === 1 && /Voir sur Vinted/.test(await row.innerText()) && href.startsWith('https://www.vinted.fr/catalog?search_text=') && want.test(q) && (await row.getAttribute('target')) === '_blank');
  ok(id + ' : aucun prix ni « Estimation » à côté de Vinted (« ' + (await row.innerText()).replace(/\s+/g, ' ') + ' »)', (await row.innerText()).replace(/\s+/g, ' ').trim() === 'Vinted Annonces en ligne Voir sur Vinted');
  ok(id + ' : plus de menu déroulant Vinted', !/annonces Vinted/i.test(await page.locator('section.pkm-fi').innerText()) && (await page.locator('.pkm-fm-tog-vt, .pkm-vtl').count()) === 0);
}
await page.locator('section.pkm-fm').scrollIntoViewIfNeeded(); await page.locator('section.pkm-fm').screenshot({ path: '/tmp/fm-vt.png' });
ok('rien demandé à Vinted', vinted.length === 0);
ok('aucune erreur JS', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log(errors.join('\n'));
await browser.close();
process.exit(res.some(r => r.startsWith('✗')) ? 1 : 0);
