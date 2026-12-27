// Logo de la rareté à côté du numéro de chaque carte et valeur totale de chaque rareté d'une extension (2026-12-27, porteur).
import { launch, BASE as E2E, shot, ROOT } from './helpers.mjs';
import { readFileSync } from 'node:fs';
const browser = await launch(), res = [], errors = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), N = t => String(t || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const eur = t => Number(t.replace(/[^\d,]/g, '').replace(',', '.'));
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?today=2026-12-27&start=home&debug', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pkm && window.__pkm.catalog, null, { timeout: 20000 });
await page.evaluate(() => window.__pkm.setState({ onb: 0, tuto: 'done', tutoStep: -2 }));
const open = async id => { await page.evaluate(i => { const k = window.__pkm; k.setState({ fiId: null }); k.openSet ? k.openSet(i) : k.push('set', { setId: i }); }, id); await page.locator('main .pkm-sv-card').first().waitFor(); await page.waitForTimeout(700); };
const cards = () => page.locator('main .pkm-sv-card').evaluateAll(l => l.map(c => ({ label: c.querySelector('.pkm-sv-open').getAttribute('aria-label'), rs: (c.querySelector('.pkm-sv-num .pkm-rs') || {}).className || '', cote: c.querySelector('.pkm-sv-meta').innerText })));
const pills = () => page.locator('.pkm-rp').evaluateAll(l => l.map(b => ({ label: b.getAttribute('aria-label'), rs: b.querySelector('.pkm-rs').className, n: b.querySelector('.pkm-rp-n').innerText, v: b.querySelector('.pkm-rp-v').innerText })));
const nums = () => page.locator('main .pkm-sv-num').evaluateAll(l => l.map(e => e.firstChild.textContent));
const DOC = JSON.parse(readFileSync(ROOT + 'web/data/cards.json', 'utf8'));
await open('30th');
ok('Pikachu 023 : pastille « 01/30 » de la carte', (await page.locator('.pkm-sv-num .pkm-rs-pk').first().innerText()) === '01/30');
let c = await cards(), p = await pills();
{ const n = await nums(); ok('numéro / total sur chaque carte : ' + n.slice(0, 3).join(', ') + ' … ' + n.slice(155, 163).join(', '), n[0] === '001/128' && n.includes('4/102') && n.includes('R/RGB') && n.every(x => /\//.test(x))); }
const by = re => c.filter(x => re.test(N(x.label)));
for (const [name, re, cls, alt] of [['ALT : 2 étoiles dorées', /Illustration spéciale rare/, 'sir'], ['AR : 1 étoile dorée', /, Illustration rare/, 'ir'], ['Mew RGB : 3 disques', /RGB Rare/, 'rgb'], ['Double rare', /Double rare/, 'rr'], ['Commune', /, Commune/, 'c'], ['Futuristic', /Futuristic/, 'fu', 'fu2'], ['Réimpressions : Pikachu 30', /Collection Classique/, 'c30'], ['Pikachu', /Pikachu Rare/, 'pk']])
  ok(name + ' (' + by(re).length + ' cartes)', by(re).length > 0 && by(re).every(x => x.rs.endsWith('pkm-rs-' + cls) || (alt && x.rs.endsWith('pkm-rs-' + alt))));
ok('30ᵉ : logo sur toutes les cartes (' + c.filter(x => x.rs).length + '/' + c.length + ')', c.every(x => x.rs));
ok('pastilles : ' + p.map(x => N(x.label)).join(' | '), p.length === 9 && p.every(x => /^×\d+$/.test(x.n) && /€$/.test(x.v)));
const sumOk = () => p.map(q => { const r = q.label.split(', ')[0], l = c.filter(x => x.label.split(', ').includes(r)), s = l.reduce((t, x) => t + (/€/.test(x.cote) ? eur(x.cote) : 0), 0); return [r, l.length, s, eur(q.v), l.length === Number(q.n.slice(1)) && Math.abs(s - eur(q.v)) <= Math.max(0.51, 0)]; });
let so = sumOk(); ok('total de chaque rareté = somme des cotes affichées : ' + so.map(x => x[0] + ' ' + x[3]).join(' · '), so.every(x => x[4]));
const rgb = p.find(x => /^RGB/.test(x.label)); ok('RGB : 2 100 + 1 982 + 1 625 = ' + N(rgb.v), eur(rgb.v) === 5707);
await page.locator('.pkm-rp[aria-label^="RGB Rare"]').click(); await page.waitForTimeout(400);
ok('filtre RGB : 3 cartes et nom de la rareté écrit', (await page.locator('main .pkm-sv-card').count()) === 3 && /3 cartes · RGB Rare · par/.test(await page.locator('main').innerText()));
ok('symbole du filtre toujours sur fond sombre', await page.locator('.pkm-rp-ic').first().evaluate(e => getComputedStyle(e).backgroundColor === 'rgb(20, 22, 28)'));
await page.locator('.pkm-rp[aria-label^="Illustration spé"]').click(); await page.waitForTimeout(300);
await page.screenshot({ path: shot('rarity-rgb.png') });
await page.locator('main button', { hasText: 'Effacer' }).click();
// Toutes les extensions : chaque rareté du catalogue a son symbole.
const seen = new Map(); // (Collections rattachées à une autre extension : vues avec elle ; « Sans rareté » n'a pas de symbole.)
DOC.cards.forEach(x => { if (x[4] && !/^(30th-c|cel25cc|Sans)/.test(x[2]) && x[4] !== 'Sans Rareté' && !seen.has(x[4])) seen.set(x[4], x[2]); });
for (const id of new Set(seen.values())) {
  try { await open(id); } catch (e) { ok('extension ' + id + ' ouverte', false); continue; }
  c = await cards(); p = await pills(); so = p.length ? sumOk() : [];
  const miss = c.filter(x => !x.rs && /, (Commune|[^,]*[Rr]are[^,]*|Promo|Magnifique|LÉGENDE)(,|$)/.test(x.label));
  ok(id + ' : ' + c.length + ' cartes, ' + p.length + ' raretés, totaux justes', p.length && !miss.length && so.every(x => x[4]));
  if (so.some(x => !x[4])) console.log(id, JSON.stringify(so.filter(x => !x[4])));
}
// Des cartes possédées aux symboles larges : « ×1 » ne doit pas toucher le symbole.
await open('30th');
for (const l of ['Pikachu, n° 023', 'Dracaufeu, n° 4/102', 'Mewtwo-ex, n° 151']) await page.locator('.pkm-sv-card:has(button[aria-label^="' + l + '"]) .pkm-sv-add').first().click();
await page.waitForTimeout(3600); ok('3 cartes ajoutées', (await page.locator('.pkm-sv-qty').count()) === 3);
// Rien ne dépasse, aux 3 tailles et sur les petits écrans ; image de contrôle dans chaque thème.
for (const w of [320, 390]) {
  await page.setViewportSize({ width: w, height: 844 });
  for (const id of ['30th', 'swsh12.5', 'swsh4.5', 'me02.5', 'sm12', 'base1']) { await open(id);
    for (const z of ['Petit', 'Moyen', 'Grand']) {
      await page.locator('.pkm-sv-size', { hasText: z }).click(); await page.waitForTimeout(250);
      const bad = await page.evaluate(() => [...document.querySelectorAll('.pkm-rp')].filter(b => b.getBoundingClientRect().right > innerWidth - 8).length
        + [...document.querySelectorAll('.pkm-sv-pic')].filter(q => { const n = q.querySelector('.pkm-sv-num').getBoundingClientRect(), r = q.getBoundingClientRect(), t = q.querySelector('.pkm-sv-qty'); const k = t && t.getBoundingClientRect(); return n.right > r.right || n.left < r.left || (k && n.right > k.left && k.bottom > n.top); }).length);
      const g = await page.evaluate(() => { const l = [...document.querySelectorAll('.pkm-rp')]; return [new Set(l.map(b => Math.round(b.getBoundingClientRect().top))).size, l.filter(b => { const r = b.getBoundingClientRect(), i = b.querySelector('.pkm-rp-ic').getBoundingClientRect(), v = b.querySelector('.pkm-rp-v').getBoundingClientRect(), n = b.querySelector('.pkm-rp-n').getBoundingClientRect(); return Math.max(i.right, v.right, n.right) > r.right || Math.min(i.left, n.left) < r.left || (i.right > v.left + 0.5 && i.bottom > v.top + 0.5); }).map(b => b.getAttribute('aria-label'))]; });
      if (z === 'Petit') ok(id + ' ' + w + ' px : raretés sur ' + g[0] + ' ligne(s), textes dans leur case ' + g[1].join(' ; '), g[0] <= 3 && !g[1].length);
      ok(id + ' ' + w + ' px ' + z + ' : rien ne dépasse (' + bad + ')', bad === 0);
      if (id === '30th') await page.locator('.pkm-sv-card:has(button[aria-label^="Dracaufeu, n° 4/102"])').evaluate(e => e.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: shot('rarity-' + id + '-' + w + '-' + z + '.png') });
    } } }
ok('aucune erreur JavaScript ' + errors.join(' | '), !errors.length);
console.log(res.join('\n')); await browser.close(); process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
