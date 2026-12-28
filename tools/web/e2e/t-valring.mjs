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
const read = () => page.evaluate(() => { const q = s => document.querySelector('main ' + s), r = document.querySelectorAll('main .pkm-vr-row b'); return q('.pkm-vr') && { label: q('.pkm-vr').getAttribute('aria-label'), pct: q('.pkm-vr-pct b').innerText, total: q('.pkm-vr-total').innerText, mine: r[0].innerText, miss: r[1].innerText, dash: parseFloat(getComputedStyle(q('.pkm-vr-arc')).strokeDasharray) }; });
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
for (const th of ['pkm-theme-day', 'pkm-theme-night', '']) { await page.evaluate(t => { document.documentElement.classList.remove('pkm-theme-day', 'pkm-theme-night'); if (t) document.documentElement.classList.add(t); }, th); await page.waitForTimeout(300); await page.locator('.pkm-vr').screenshot({ path: shot('valring-' + (th || 'original') + '.png') }); }
for (const w of [320, 360, 430]) for (const id of ['30th', 'base1', 'sv08.5', 'swsh7', 'me02.5']) { await page.setViewportSize({ width: w, height: 844 }); await open(id); r = await read(); s = await sum();
  const over = await page.evaluate(() => { const b = document.querySelector('.pkm-vr').getBoundingClientRect(), g = document.querySelector('.pkm-vr-ring').getBoundingClientRect(); return [...document.querySelectorAll('.pkm-vr-total, .pkm-vr-row, .pkm-vr-row *')].filter(e => { const x = e.getBoundingClientRect(); return x.right > b.right + 0.5 || x.left < g.right; }).length + [...document.querySelectorAll('.pkm-vr-row, .pkm-vr-total')].filter(e => e.scrollWidth > e.clientWidth + 1).length; });
  ok(id + ' ' + w + ' px : ' + r.pct + ', ' + N(r.total) + ', rien ne dépasse', good(r, s) && over === 0);
  if (w === 320) await page.screenshot({ path: shot('valring-320-' + id + '.png') }); }
await page.evaluate(() => { const k = window.__pkm, b = k.compute; k.compute = function (s) { const c = b.call(this, s); return Object.assign({}, c, { stock: new Proxy(c.stock, { get: (t, i) => t[i] || { qty: 1 } }) }); }; k.setState({ setQ: '' }); });
await page.waitForTimeout(1000); r = await read(); ok('série complète : ' + N(r.label), r.pct.replace(/\s/g, ' ') === '100 %' && eur(r.miss) === 0 && r.mine === r.total && (await page.locator('main .pkm-vr-full').count()) === 1);
await page.screenshot({ path: shot('valring-full.png') });
ok('aucune erreur JavaScript ' + errors.join(' | '), !errors.length);
console.log(res.join('\n')); await browser.close(); process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
