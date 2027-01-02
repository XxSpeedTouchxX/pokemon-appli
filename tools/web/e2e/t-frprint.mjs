// Cartes vraiment imprimées en français que TCGdex ne donne qu'en anglais (2027-01-02, porteur ; tools/tcgdex/fr-printed.json) :
// nom français et extension rangée avec les françaises ; Skyridge, jamais imprimée en français, reste en anglais et le dit.
import { launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch(), res = [], errors = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
if (!process.env.E2E_NET) await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?start=set&setId=mfb&debug', { waitUntil: 'load' });
await page.waitForSelector('main .pkm-sv-card');
await page.locator('main [aria-label*="Bulbizarre"]').first().waitFor({ timeout: 8000 }).catch(() => {});
const head = await page.locator('body').innerText(); // le titre est au-dessus de « main »
ok('« Mon premier combat » en français, Bulbizarre affiché', /Mon premier combat/i.test(head) && await page.locator('main [aria-label*="Bulbizarre"]').count() > 0 && !/My First Battle|Cartes en anglais/.test(head));
await page.screenshot({ path: shot('frprint-mfb.png') });
const box = page.locator('section.pkm-fi section.pkm-fm');
const open = async id => { await page.evaluate(i => window.__pkm.fiOpen(i), id); await box.waitFor({ timeout: 15000 }); await page.waitForTimeout(700); await box.scrollIntoViewIfNeeded(); };
const note = page.locator('section.pkm-fi').getByText(/pas de version française connue/);
await open('ecard3-146');
ok('Charizard de Skyridge : « pas de version française connue »', await note.count() === 1 && /anglais/.test(await note.innerText()));
await page.screenshot({ path: shot('frprint-skyridge.png') });
for (const id of ['ecard2-50', '2018sm-2', 'mep-093']) { await open(id); ok(id + ' : carte française, sans message', await note.count() === 0); }
ok('aucune erreur de page', !errors.length);
console.log(res.join('\n')); if (errors.length) console.log('ERREURS : ' + errors.join(' | '));
await browser.close();
