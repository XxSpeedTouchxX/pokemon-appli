// Produits scellés d'avant Écarlate et Violet (2026-12-29, porteur : « Noir et blanc on a aucun item, Épée et Bouclier
// aussi ») : onglet « Items » de chaque extension, autres items de la série, catalogue du scellé, recherche.
import { launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch(), res = [], errors = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), N = t => String(t || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex|pokemon\.com/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?today=2026-12-29&start=home&debug', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pkm && window.__pkm.catalog, null, { timeout: 20000 });
await page.evaluate(() => window.__pkm.setState({ onb: 0, tuto: 'done', tutoStep: -2 })); await page.waitForTimeout(1500);
const items = async id => { await page.evaluate(i => { const k = window.__pkm; k.setState({ fiId: null, setFilter: 'items', setOwnI: false }); k.openSet ? k.openSet(i) : k.push('set', { setId: i }); }, id);
  await page.waitForTimeout(500); await page.evaluate(() => window.__pkm.setState({ setFilter: 'items' })); await page.waitForTimeout(700);
  return page.evaluate(() => ({ own: [...document.querySelectorAll('main .pkm-sv-items:not(.pkm-sv-others) article')].map(a => a.innerText), others: document.querySelectorAll('main .pkm-sv-others article').length, note: (document.querySelector('main .pkm-sv-others-h') || {}).innerText || '' })); };
const min = { base1: 8, gym2: 5, neo4: 3, ecard3: 3, ex16: 3, dp1: 5, pl1: 5, hgss1: 6, bw1: 10, bw11: 5, xy1: 14, xy12: 14, sm1: 15, sm12: 12, swsh1: 14, swsh4: 15, 'swsh12.5': 18, cel25: 15,
  sv01: 14, sv03: 14, 'sv04.5': 18, sv08: 12, 'sv08.5': 25, 'swsh9tg': 14, 'tk-xy-su': 1, mfb: 2, '2024sv': 1 };
for (const id of Object.keys(min)) { const r = await items(id); ok(id + ' : ' + r.own.length + ' items, ' + r.others + ' autres affichés (' + N(r.own[0]).slice(0, 60) + ')', r.own.length >= min[id] && !r.own.some(t => /undefined|NaN|Prix à venir/.test(t)));
  if (id === 'bw1' || id === 'swsh4') { await page.screenshot({ path: shot('archive-' + id + '.png') });
    ok(id + ' : autres items de sa série, 24 d’abord', r.others === 24 && /Noir|Épée/.test(r.note));
    await page.locator('main button.pkm-more').click(); await page.waitForTimeout(400);
    ok(id + ' : « Afficher plus »', await page.locator('main .pkm-sv-others article').count() > 24); await page.locator('main .pkm-sv-others').scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('archive-' + id + '-autres.png') }); } }
await items('bw1');
// Recherche dans l'onglet « Items » (2026-12-29, porteur).
const Q = 'main input[aria-label="Rechercher un item de l’extension"]';
await page.fill(Q, 'deck theme'); await page.waitForTimeout(400);
let f = await page.locator('main .pkm-sv-items article').allInnerTexts(); ok('recherche « deck theme » : ' + f.length + ' decks', f.length === 3 && f.every(t => /Deck à thème/.test(t))); await page.screenshot({ path: shot('archive-recherche.png') });
await page.fill(Q, 'zzz'); await page.waitForTimeout(300); ok('rien trouvé : message', /Aucun item ne correspond/.test(await page.locator('main').innerText()));
await page.click('main .pkm-sv-isearch button'); await page.waitForTimeout(300); ok('effacer la recherche', await page.locator('main .pkm-sv-items:not(.pkm-sv-others) article').count() === 11);
const more = page.locator('main .pkm-sv-items:not(.pkm-sv-others) article:has-text("Display Noir & Blanc") button:has-text("Détails")').first(); await more.click(); await page.waitForTimeout(900);
await page.screenshot({ path: shot('archive-fiche.png') });
ok('fiche du display Noir & Blanc', /Display Noir & Blanc/.test(N(await page.locator('body').innerText())));
await page.evaluate(() => { const k = window.__pkm; k.setState({ fiId: null }); k.openSealedList(); }); await page.waitForTimeout(700);
const n = await page.locator('main article').count(); ok('catalogue « Tout » : ' + n + ' produits d’abord', n === 60);
await page.locator('main button.pkm-more').click(); await page.waitForTimeout(400); ok('puis 120', await page.locator('main article').count() === 120);
await page.locator('main button:has-text("Blisters")').click(); await page.waitForTimeout(400); ok('type « Blisters »', /blister/i.test(await page.locator('main article').first().innerText()));
await page.locator('main button:has-text("Par série")').click(); await page.waitForTimeout(500);
const ser = await page.locator('main section h3').allInnerTexts(); ok('par série : ' + ser.join(', '), ['Noir & Blanc', 'Épée et Bouclier', 'XY', 'Base', 'Platine'].every(x => ser.includes(x)));
await page.screenshot({ path: shot('archive-series.png') });
await page.locator('main section[aria-label="XY"] button[aria-label^="Autres items"]').click(); await page.waitForTimeout(500); ok('Autres items de XY', await page.locator('main article').count() === 60); await page.screenshot({ path: shot('archive-xy.png') });
await items('swsh4'); await page.evaluate(() => document.querySelector('main .pkm-sv-items').scrollIntoView()); await page.waitForTimeout(500); await page.setViewportSize({ width: 390, height: 1700 }); await page.waitForTimeout(500); await page.screenshot({ path: shot('archive-dessins.png') });
console.log(res.join('\n')); console.log(errors.length ? 'ERREURS\n' + errors.join('\n') : 'aucune erreur');
await browser.close();
if (errors.length || res.some(r => r[0] === '✗')) process.exit(1);
