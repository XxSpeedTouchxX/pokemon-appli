// Anneau de la valeur en haut d'une extension : total, ce que tu as, ce qu'il te manque (2026-12-28, porteur).
import { launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch(), res = [], errors = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), N = t => String(t || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim(), eur = t => Number(t.replace(/[^\d,]/g, '').replace(',', '.')) || 0;
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?today=2026-12-28&start=home&debug', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pkm && window.__pkm.catalog, null, { timeout: 20000 });
await page.evaluate(() => window.__pkm.setState({ onb: 0, tuto: 'done', tutoStep: -2 }));
const open = async id => { await page.evaluate(i => { const k = window.__pkm; k.setState({ fiId: null }); k.openSet ? k.openSet(i) : k.push('set', { setId: i }); }, id); await page.locator('main .pkm-sv-card').first().waitFor(); await page.waitForTimeout(1500); };
const read = sealed => page.evaluate(sealed => { const V = document.querySelector('main .pkm-vr' + (sealed ? '.pkm-vr-sealed' : ':not(.pkm-vr-sealed)')); if (!V) return null; const q = s => s === '.pkm-vr' ? V : V.querySelector(s), r = V.querySelectorAll('.pkm-vr-row b'); return q('.pkm-vr') && { label: q('.pkm-vr').getAttribute('aria-label'), pct: q('.pkm-vr-pct b').innerText, total: q('.pkm-vr-total').innerText, mine: r[0].innerText, miss: r[1].innerText, dash: parseFloat(getComputedStyle(q('.pkm-vr-arc')).strokeDasharray) }; }, !!sealed);
const sum = () => page.locator('main .pkm-sv-card').evaluateAll(l => l.reduce((t, c) => { const v = Number(c.querySelector('.pkm-sv-meta').innerText.replace(/[^\d,]/g, '').replace(',', '.')) || 0, own = !c.classList.contains('pkm-sv-miss'); return [t[0] + v, t[1] + (own ? v : 0)]; }, [0, 0]));
const good = (r, s) => Math.abs(eur(r.total) - s[0]) <= 0.51 && Math.abs(eur(r.mine) - s[1]) <= 0.51 && Math.abs(eur(r.total) - eur(r.mine) - eur(r.miss)) <= 1.01 && Math.abs(r.dash - Math.max(s[1] ? 3 : 0, s[1] / s[0] * 301.6)) < 1;
await open('30th');
let r = await read(), s = await sum(); ok('30ᵉ au départ : ' + N(r.label), good(r, s));
await page.screenshot({ path: shot('valring-0.png') });
const add = async l => { await page.locator('.pkm-sv-card:has(button[aria-label^="' + l + '"]) .pkm-sv-add').first().click(); await page.waitForTimeout(4200); };
const m0 = eur(r.mine); await add('Mewtwo-ex, n° 151'); await add('Dracaufeu, n° 4/102');
r = await read(); s = await sum(); ok('2 cartes ajoutées : ' + N(r.label), good(r, s) && eur(r.mine) > m0 && r.dash > 3);
const before = r.mine; await add('Dracaufeu, n° 4/102'); r = await read(); ok('un doublon ne remplit pas l’anneau', r.mine === before);
await page.evaluate(() => document.querySelectorAll('main, main *').forEach(e => { if (e.scrollTop) e.scrollTop = 0; })); await page.waitForTimeout(300);
await page.screenshot({ path: shot('valring-2.png') });
for (const th of ['pkm-theme-day', 'pkm-theme-night', '']) { await page.evaluate(t => { document.documentElement.classList.remove('pkm-theme-day', 'pkm-theme-night'); if (t) document.documentElement.classList.add(t); }, th); await page.waitForTimeout(300); await page.locator('.pkm-vrs').screenshot({ path: shot('valring-' + (th || 'original') + '.png') }); }
for (const w of [320, 360, 430]) for (const id of ['30th', 'base1', 'sv08.5', 'swsh7', 'me02.5']) { await page.setViewportSize({ width: w, height: 844 }); await open(id); r = await read(); s = await sum();
  const over = await page.evaluate(() => { return [...document.querySelectorAll('main .pkm-vr')].reduce((n, v) => { const b = v.getBoundingClientRect(); return n + [...v.querySelectorAll('.pkm-vr-total, .pkm-vr-row, .pkm-vr-row *')].filter(e => { if (!e.getBoundingClientRect().width) return false; const x = e.getBoundingClientRect(); return x.right > b.right + 0.5 || x.left < b.left - 0.5; }).length + [...v.querySelectorAll('.pkm-vr-row')].filter(e => { const k = e.children[1].getBoundingClientRect(), m = e.children[2].getBoundingClientRect(); return k.right > m.left - 2; }).length; }, 0) + [...document.querySelectorAll('.pkm-vr-row, .pkm-vr-total')].filter(e => e.scrollWidth > e.clientWidth + 1).length; });
  ok(id + ' ' + w + ' px : ' + r.pct + ', ' + N(r.total) + ', rien ne dépasse', good(r, s) && over === 0);
  if (w === 320) await page.screenshot({ path: shot('valring-320-' + id + '.png') }); }
// Items scellés : total des prix affichés dans l'onglet « Items », anneau qui se remplit à l'ajout.
await page.setViewportSize({ width: 390, height: 844 }); await open('30th');
const tab = async t => { await page.locator('.pkm-sv-tabs button', { hasText: t }).click(); await page.waitForTimeout(400); };
let ri = await read(true); await tab('Items');
const px = await page.locator('.pkm-sv-items:not(.pkm-sv-others) article').evaluateAll(l => l.reduce((t, a) => { const m = a.innerText.match(/([\d\s\u202f\u00a0]+(?:,\d+)?)\s*€/); return t + (m ? Number(m[1].replace(/\s/g, '').replace(',', '.')) : 0); }, 0));
ok('items : ' + N(ri.label) + ' (somme affichée ' + px.toFixed(2) + ')', Math.abs(eur(ri.total) - px) <= 0.51 && eur(ri.mine) === 0);
{ const a = await read(), t = await page.locator('.pkm-vrs-sum b').innerText(); ok('valeur de la série = cartes + items : ' + N(t), Math.abs(eur(t) - eur(a.total) - eur(ri.total)) < 0.01); }
const cBefore = (await read()).mine;
// Onglet ouvert mis en avant.
const act = () => page.evaluate(() => [...document.querySelectorAll('main .pkm-vr')].map(e => e.classList.contains('pkm-vr-act') + ':' + getComputedStyle(e).opacity).join(' '));
await page.waitForTimeout(400); ok('onglet Items : côté items mis en avant : ' + await act(), (await act()) === 'false:0.6 true:1');
ok('titre « Valeur totale de l’extension »', /Valeur totale de l’extension/.test(await page.locator('.pkm-vrs-sum').innerText()));
// « + » d'un item : rangé dans la vitrine avec l'animation, sans formulaire ; retiré ensuite pour la suite du test.
{ const n0 = await page.locator('.pkm-sv-items article').count(), add = page.locator('.pkm-sv-items article:has(.pkm-sv-iadd) .pkm-sv-iadd').first(), pur = await page.evaluate(() => window.__pkm.st().purchases);
  const im = await page.locator('.pkm-sv-items article button').first().evaluate(e => e.getBoundingClientRect().width); ok('images des items agrandies (' + Math.round(im) + ' px de large)', im > 165);
  await add.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('valring-items.png') }); await add.click(); await page.waitForTimeout(500);
  ok('« + » : animation de la vitrine en verre, sans formulaire', (await page.locator('.pkm-afx.pkm-afx-sealed .pkm-afx-case').count()) === 1 && (await page.locator('.pkm-afx-binder').count()) === 0 && (await page.locator('[role="dialog"]').count()) === 0);
  await page.screenshot({ path: shot('valring-case1.png') });
  await page.waitForTimeout(1200); await page.screenshot({ path: shot('valring-case2.png') });
  await page.waitForTimeout(1800); ok('item possédé', (await page.locator('.pkm-sv-items article', { hasText: '×1' }).count()) === 1);
  const flt = async t => { await page.click('.pkm-sv-ibar .pkm-sv-sort'); await page.locator('.pkm-sv-mi', { hasText: t }).click(); await page.waitForTimeout(350); };
  await flt('Possédés'); ok('filtre Possédés : 1 item sur ' + n0, (await page.locator('.pkm-sv-items article').count()) === 1 && /1 produit possédé/.test(await page.locator('.pkm-sv-ibar').innerText())); await page.screenshot({ path: shot('valring-items-own.png') });
  await flt('Tous les items'); ok('tous les items', (await page.locator('.pkm-sv-items article').count()) === n0);
  await page.evaluate(p => window.__pkm.setState({ purchases: p }), pur); await page.waitForTimeout(400); await flt('Possédés'); ok('aucun item : message clair', /pas encore d’item/.test(await page.locator('main').innerText())); await flt('Tous les items'); }
await page.evaluate(() => { const k = window.__pkm, b = k.compute; window.__cb = b; k.compute = function (s) { const c = b.call(this, s); return Object.assign({}, c, { stock: new Proxy(c.stock, { get: (t, i) => t[i] || (/30th-celebration-booster-bundle/.test(String(i)) ? { qty: 1 } : undefined) }) }); }; k.setState({ setQ: '' }); });
await page.waitForTimeout(900); ri = await read(true); ok('un item possédé remplit son anneau seulement : ' + N(ri.label), eur(ri.mine) > 0 && ri.dash >= 3 && (await read()).mine === cBefore);
await tab('Cartes'); await page.screenshot({ path: shot('valring-duo.png') });
// Détail au toucher de l'anneau : parts par rareté ou par type, somme 100 %, valeurs justes.
const part = () => page.evaluate(() => { const S = document.querySelector('section[aria-label="Détail de la valeur de la série"]'); if (!S) return null; const l = [...S.querySelectorAll('.pkm-vp-list')].map(u => [...u.children].map(r => [r.querySelector('.pkm-vp-t b').innerText, r.querySelector('small').innerText, r.querySelector('.pkm-vp-pct').textContent])); return { mine: S.querySelector('.pkm-vp-sum b').innerText, h: S.querySelector('.pkm-vp-h').innerText, l: l, segs: S.querySelectorAll('.pkm-vp-seg').length, over: [...S.querySelectorAll('.pkm-vp-row *, .pkm-vp-top *')].filter(e => { const x = e.getBoundingClientRect(); return x.width && x.right > innerWidth - 14; }).length }; });
await page.locator('.pkm-vr:not(.pkm-vr-sealed)').click(); await page.waitForTimeout(1300);
{ const p = await part(); ok('détail des cartes : ' + p.l[0].map(x => N(x.join(' '))).join(' | '), p.l[0].length === 2 && p.segs === 2 && p.l[0].reduce((t, x) => t + parseInt(x[2]), 0) === 100 && /^Réimpressions/.test(p.l[0][0][0]) && /^ALT/.test(p.l[0][1][0]) && (v => Math.abs(parseInt(p.l[0][0][2]) - v[0] / (v[0] + v[1]) * 100) <= 1)(p.l[0].map(x => Number(/· ([\d ]+) €/.exec(N(x.join(' ')))[1].replace(/ /g, '')))) && p.l[1].length === 7 && !p.over); }
await page.screenshot({ path: shot('valring-part.png') });
await page.locator('.pkm-pts-sheet .pkm-pa-sheet-x').click(); await page.waitForTimeout(900); ok('détail refermé', (await part()) === null);
await page.locator('.pkm-vr-sealed').click(); await page.waitForTimeout(1300);
{ const p = await part(); ok('détail des items : ' + p.l[0].map(x => N(x.join(' '))).join(' | '), p.l[0].length === 1 && parseInt(p.l[0][0][2]) === 100 && p.l[1].length > 2 && !p.over); }
await page.screenshot({ path: shot('valring-part-items.png') });
await page.locator('.pkm-pts-shut').click({ position: { x: 20, y: 10 } }); await page.waitForTimeout(900); ok('voile touché : détail refermé', (await part()) === null);
// Menu déroulant : Possédées, tri, fermeture au toucher à côté, effacement, remise à zéro sur une autre extension.
const card = () => page.locator('main .pkm-sv-card').count(), menu = () => page.locator('.pkm-sv-menu').count(), all30 = await card();
await page.click('.pkm-sv-sort'); await page.waitForTimeout(300); ok('menu ouvert, 5 choix', (await menu()) === 1 && (await page.locator('.pkm-sv-mi').count()) === 5 && await page.locator('.pkm-sv-menu').evaluate(e => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight - 70; }));
await page.screenshot({ path: shot('valring-menu.png') });
await page.mouse.click(30, 300); await page.waitForTimeout(250); ok('toucher à côté : menu fermé', (await menu()) === 0 && (await card()) === all30);
await page.click('.pkm-sv-sort'); await page.locator('.pkm-sv-mi', { hasText: 'Possédées' }).click(); await page.waitForTimeout(400);
ok('Possédées : ' + (await card()) + ' cartes', (await menu()) === 0 && (await card()) === 2 && (await page.locator('main .pkm-sv-miss').count()) === 0 && /2 cartes possédées/.test(await page.locator('main').innerText()) && N(await page.locator('.pkm-sv-sort').innerText()) === 'Possédées');
await page.click('.pkm-sv-sort'); await page.locator('.pkm-sv-mi', { hasText: 'Prix' }).click(); await page.waitForTimeout(300); ok('tri par prix en gardant Possédées', (await card()) === 2 && /par prix/.test(await page.locator('main').innerText()));
await page.screenshot({ path: shot('valring-own.png') });
await page.locator('main button', { hasText: 'Effacer' }).click(); await page.waitForTimeout(300); ok('Effacer : toutes les cartes', (await card()) === all30);
await page.click('.pkm-sv-sort'); await page.locator('.pkm-sv-mi', { hasText: 'Possédées' }).click(); await open('base1'); ok('autre extension : filtre remis à zéro (102 cartes)', (await card()) === 102);
await page.click('.pkm-sv-sort'); await page.locator('.pkm-sv-mi', { hasText: 'Possédées' }).click(); await page.waitForTimeout(300); ok('extension sans carte : message clair', /pas encore de carte de cette extension/.test(await page.locator('main').innerText()));
await open('me02.5');
await page.evaluate(() => { const k = window.__pkm, b = window.__cb; k.compute = function (s) { const c = b.call(this, s); return Object.assign({}, c, { stock: new Proxy(c.stock, { get: (t, i) => t[i] || { qty: 1 } }) }); }; k.setState({ setQ: '' }); });
await page.waitForTimeout(1000); r = await read(); ok('série complète : ' + N(r.label), r.pct.replace(/\s/g, ' ') === '100 %' && eur(r.miss) === 0 && r.mine === r.total && (await page.locator('main .pkm-vr-full').count()) === (await page.locator('main .pkm-vr').count()));
await page.screenshot({ path: shot('valring-full.png') });
for (const w of [320, 390]) { await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(300); await page.locator('.pkm-vr:not(.pkm-vr-sealed)').click(); await page.waitForTimeout(1300); const p = await part();
  ok(w + ' px, série complète : ' + p.l[0].length + ' raretés, 100 % en tout, rien ne dépasse', p.l[0].reduce((t, x) => t + (parseInt(x[2]) || 0), 0) === 100 && !p.over && p.segs === p.l[0].length); await page.screenshot({ path: shot('valring-part-full-' + w + '.png') });
  await page.locator('.pkm-pts-sheet .pkm-pa-sheet-x').click(); await page.waitForTimeout(800); }
{ const g = await page.evaluate(() => [...document.querySelectorAll('main .pkm-vr-arc')].map(e => getComputedStyle(e).stroke).concat(getComputedStyle(document.querySelector('main .pkm-sv-bar-in')).backgroundColor)); ok('100 % : cercles et barre en vert : ' + g.join(' '), g.every(x => x === 'rgb(61, 220, 151)')); }
ok('aucune erreur JavaScript ' + errors.join(' | '), !errors.length);
console.log(res.join('\n')); await browser.close(); process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
