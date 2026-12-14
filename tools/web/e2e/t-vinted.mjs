// Bloc « Annonces Vinted » de la fiche (2026-12-14, ebay.js VT.view). Rien n'est lu chez Vinted : vignettes au visuel
// Dropicards, chacune un lien de recherche exacte (toutes, gradées PSA, gradées PCA ; scellé : une seule), aucun prix.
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
await page.waitForFunction(() => window.__pkm && window.__pkm.fiOpen, null, { timeout: 15000 });
await page.waitForTimeout(2500);
const open = async id => { await page.evaluate(() => window.__pkm.fiClose()); await page.waitForTimeout(200); await page.evaluate(i => window.__pkm.fiOpen(i), id); await page.waitForTimeout(1500); };
const box = page.locator('section.pkm-fi section.pkm-vtl');

const tog = page.locator('section.pkm-fi button.pkm-fm-tog-vt');
await open('me06-138');
ok('fermé par défaut : flèche « Voir les annonces Vinted » sous la ligne Vinted', (await box.count()) === 0 && /Voir les annonces Vinted/.test(await tog.innerText()) && (await tog.getAttribute('aria-expanded')) === 'false' && await page.evaluate(() => { const r = document.querySelector('section.pkm-fm a.pkm-fm-vt'); return !!(r && r.nextElementSibling && r.nextElementSibling.querySelector('button.pkm-fm-tog-vt')); }));
await tog.click(); await page.waitForTimeout(500);
const n = await box.count();
ok('bloc « Annonces Vinted » présent', n === 1);
const tiles = await box.locator('a.pkm-vtl-card').evaluateAll(as => as.map(a => ({ href: a.href, t: a.innerText })));
ok('4 vignettes : toutes, PSA, PCA, CCC', tiles.length === 4 && /Toutes/.test(tiles[0].t) && /PSA/.test(tiles[1].t) && /PCA/.test(tiles[2].t) && /CCC/.test(tiles[3].t));
const q = tiles.map(x => decodeURIComponent(new URL(x.href).searchParams.get('search_text') || '').replace(/ /g, ' '));
ok('recherche exacte nom + numéro (' + q[0] + ')', /138\/\d+/.test(q[0]) && /Rayquaza/i.test(q[0]) && / PSA$/.test(q[1]) && / PCA$/.test(q[2]) && / CCC$/.test(q[3]));
ok('toutes vers vinted.fr, nouvelle page', tiles.every(x => x.href.startsWith('https://www.vinted.fr/catalog?search_text=')) && (await box.locator('a[target="_blank"]').count()) === 5);
ok('même lien que la vignette 1 pour le gros bouton', (await box.locator('a.pkm-vtl-more').getAttribute('href')) === (await box.locator('a.pkm-vtl-card').first().getAttribute('href')));
ok('aucun prix dans le bloc', !/€/.test(await box.innerText()));
ok('visuel de la carte dans chaque vignette', (await box.locator('img.pkm-vtl-img').count()) === 4);
await box.scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
await box.screenshot({ path: '/tmp/vtl-card.png' });
await open('base1-4'); await tog.click(); await page.waitForTimeout(500); await page.locator('section.pkm-fm').scrollIntoViewIfNeeded(); await page.waitForTimeout(800); await page.locator('section.pkm-fm').screenshot({ path: '/tmp/fm-vt-open.png' }); await box.scrollIntoViewIfNeeded(); await page.waitForTimeout(1200); await box.screenshot({ path: '/tmp/vtl-base.png' });

const sv = await page.evaluate(() => window.__pkmVt.view({ real: true, type: 'sealed', code: 'ETB', name: 'Coffret Dresseur d’Élite Nuit Noire' }, true, 'x.webp'));
ok('scellé : une seule vignette, recherche par le nom', sv.show && sv.tiles.length === 1 && /Nuit/.test(decodeURIComponent(sv.tiles[0].href)));
const demo = await page.evaluate(() => window.__pkmVt.view({ type: 'sealed', name: 'Démo' }, true, ''));
ok('article de démo : bloc caché', !demo.show);
ok('rien demandé à Vinted', vinted.length === 0);
ok('aucune erreur JS', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log(errors.join('\n'));
await browser.close();
process.exit(res.some(r => r.startsWith('✗')) ? 1 : 0);
