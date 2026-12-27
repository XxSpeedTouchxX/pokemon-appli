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
// Cartes relevées : id, nom, cote attendue, nombre de ventes, prix moyen (une ligne par nouvelle carte)
const CARDS = [
  ['me06-136', 'Raikou-ex', '174', 8, '183,52'], ['me06-141', 'Méga-Rayquaza-ex', '217', 5, '228,24'],
  ['me06-135', 'Méga-Sarmuraï-ex', '25', 5, '26,57'], ['me06-137', 'Méga-Golemastoc-ex', '24', 8, '25,56'],
  ['me06-139', 'Millepertuis', '19,80', 5, '20,82'], ['me06-140', 'Confiance d’Amaryllis', '28', 5, '29,16'],
  ['me06-114', 'Évoli', '20', 13, '21,06'],
  ['me06-111', 'Groudon', '25', 10, '25,92'],
  ['me06-117', 'Kecleon', '15,70', 16, '16,52'],
  ['me06-106', 'Caninos', '9,60', 6, '10,09'],
  ['me06-105', 'Poussacha', '6,60', 12, '6,92'],
  ['me06-112', 'Zorua', '8,20', 10, '8,67'],
  ['me06-115', 'Azurill', '6,20', 10, '6,57'],
  ['30th-G', 'Mew', '1 982', 4, '2 100,33', 1],
  ['30th-R', 'Mew', '2 100', 2, '1 982,49', 1],
  ['30th-B', 'Mew', '1 625', 1, '1 625,20', 1],
  ['30th-158', 'Mew-ex', '47', 16, '49,01'],
  ['30th-152', 'Mew-ex', '97', 26, '101,78'],
  ['30th-154', 'Ectoplasma-ex', '57', 23, '60,25'],
  ['30th-150', 'Pikachu-ex', '51', 16, '53,96'],
  ['30th-157', 'Mewtwo-ex', '43', 8, '45,01'],
  ['30th-149', 'Pikachu-ex', '43', 16, '45,46'],
  ['30th-153', 'Nymphali-ex', '35', 19, '37,36'],
  ['30th-155', 'Jirachi-ex', '32', 23, '34,11'],
  ['30th-151', 'Mewtwo-ex', '53', 13, '56,11'],
  ['30th-148', 'Amphinobi-ex', '17,60', 25, '18,56'],
  ['30th-156', 'Drattak-ex', '17,80', 18, '18,78'],
  ['30th-147', 'Chochodile-ex', '15,60', 9, '16,44'],
  ['30th-c-029', 'Lugia', '251', 26, '264,25'],
  ['30th-c-001', 'Dracaufeu', '175', 17, '184,24'],
  ['30th-c-030', 'Magicarpe', '90', 15, '94,85'],
  ['30th-c-018', 'Ectoplasma', '56', 14, '58,87'],
  ['30th-c-008', 'Pikachu et Zekrom GX', '41', 8, '42,66'],
  ['30th-c-016', 'Rayquaza EX', '35', 14, '37,04'],
  ['30th-146', 'Famignol', '4,70', 13, '4,97'],
  ['30th-130', 'Sulfura', '5,50', 12, '5,77'],
  ['30th-132', 'Artikodin', '4,40', 17, '4,59'],
];
// Pages ouvertes 3 par 3 (plus : la machine sature et les attentes échouent)
const jobs = [['2026-12-27', 'me06-138'], ['2027-02-10', 'me06-138'], ['2026-12-27', 'me06-134'], ['2026-12-27', 'me06-138', 320], ...CARDS.map(x => ['2026-12-27', x[0]])], outs = [];
let nx = 0; await Promise.all([1, 2, 3].map(async () => { while (nx < jobs.length) { const k = nx++; outs[k] = await run(...jobs[k]); } }));
const [a, b, c, d, ...cards] = outs;
ok('eBay : « ' + a.t + ' »', /9 ventes réussies Prix moyen 472,68 € Relevé 27\/12/.test(a.t) && !/Estimation|≈/.test(a.t));
ok('cote = 472,68 × 0,95 = 449 € (« ' + a.head + ' »), puis Cardmarket après 30 jours (« ' + b.head + ' »)', /^449 €/.test(a.head) && !/449|472/.test(b.head));
ok('Dropicards : « ' + a.dp + ' », Cardmarket inchangé : « ' + a.cm + ' »', /Cote Dropicards · ventes eBay 449 €/.test(a.dp) && !/Confiance/.test(a.dp) && /Toutes langues/.test(a.cm) && !/449|472/.test(a.cm) && /Confiance/.test(b.dp));
CARDS.forEach(([id, nm, cote, n, avg, set], k) => { const o = cards[k]; ok(id.slice(5) + ' ' + nm + ' relevée : « ' + o.dp + ' · ' + o.t + ' »', o.dp.includes((set ? 'Cote Dropicards ' : 'ventes eBay ') + cote + ' €') && o.t.includes(' ' + n + (n > 1 ? ' ventes réussies' : ' vente réussie') + ' Prix moyen ' + avg + ' €')); });
ok('courbe : dernier point ' + a.pts.slice(-1) + ' €, sans faux bond (' + a.jump + ')', Math.abs(a.pts.slice(-1)[0] - 449) < 0.06 && a.jump < 1.25);
ok('relevé de plus de 30 jours : l’estimation revient (« ' + b.t + ' »)', /≈.*Estimation/.test(b.t) && !/Relevé/.test(b.t));
ok('autre carte : estimation (« ' + c.t + ' »)', /≈.*Estimation/.test(c.t));
ok('bulles à la même hauteur, rien ne déborde (390 et 320 px) ' + a.h + ' / ' + d.h, new Set(a.h).size === 1 && new Set(d.h).size === 1 && !a.over && !d.over);
ok('aucune erreur JavaScript ' + errors.join(' | '), !errors.length);
console.log(res.join('\n')); await browser.close(); process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
