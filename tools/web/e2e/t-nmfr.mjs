// Premier prix Near Mint en français (2026-12-06, porteur) : la ligne Cardmarket du « Prix du marché » montre le prix
// lu par l'API officielle (data/cards-nmfr.json, imité ici) ; sans ce prix, l'ancienne ligne « Toutes langues ».
import { launch, BASE as E2E } from './helpers.mjs';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const N = t => String(t || '').replace(/\s+/g, ' ').replace(/[  ]/g, ' ').trim();
const run = async withFile => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
  await ctx.route(/data\/cards-nmfr\.json/, r => withFile
    ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ prices: { 'k1': [450, 3, '2026-12-06'] } }) })
    : r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  const URL = E2E + '/?today=2026-10-31';
  await page.goto(URL + '&debug', { waitUntil: 'load' }); await page.waitForTimeout(2000);
  await page.evaluate(() => window.__pkm.resetCollection('demo')); await page.waitForTimeout(1200);
  await page.goto(URL + '&debug', { waitUntil: 'load' }); await page.waitForTimeout(3000);
  await page.locator('section[aria-label="Mon classeur"] button[aria-label^="Pikachu ex,"]').click(); await page.waitForTimeout(1500);
  const fm = page.locator('section.pkm-fi section.pkm-fm');
  await fm.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  const t = N(await fm.locator('.pkm-fm-row').nth(1).innerText());
  const head = N(await page.locator('section.pkm-fi .pkm-fi-price').innerText());
  await ctx.close();
  return { t, head };
};
const a = await run(true);
ok('ligne Cardmarket : « ' + a.t + ' »', /Cardmarket/.test(a.t) && /1er prix Near Mint · français · au 06\/12/.test(a.t) && /450,00 €/.test(a.t));
ok('le prix en tête de la fiche reste la cote (« ' + a.head + ' »)', /^99,00 €/.test(a.head));
const b = await run(false);
ok('sans fichier : « Toutes langues » (« ' + b.t + ' »)', /Toutes langues/.test(b.t) && !/1er prix/.test(b.t));
ok('aucune erreur JavaScript', errors.length === 0);
await browser.close();
console.log(res.join('\n')); if (errors.length) console.log(errors.join('\n'));
if (res.some(r => r.startsWith('✗'))) process.exit(1);
