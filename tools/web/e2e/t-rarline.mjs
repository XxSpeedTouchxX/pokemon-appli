// Rareté sous la carte (2027-01-01, porteur) : symbole imprimé sur la carte puis nom (« Illustration spéciale rare (ALT) »…), une
// carte de chaque rareté du catalogue ; visuels japonais des 3 Mew RGB et leur numéro « B/RGB » ; lien Discord de Mon profil.
import { launch, BASE as E2E, shot, ROOT } from './helpers.mjs';
import { readFileSync } from 'node:fs';
const browser = await launch(), res = [], errors = [], ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), N = t => String(t || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
await ctx.route(/images\.scrydex\.com/, r => r.fulfill({ body: PX, contentType: 'image/png' }));
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?start=set&setId=sv03.5&debug', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pkm && window.__pkm.catalog().length > 3); await page.waitForTimeout(1200);
const DOC = JSON.parse(readFileSync(ROOT + 'web/data/cards.json', 'utf8')), F = Object.fromEntries(DOC.fields.map((f, i) => [f, i]));
const fiche = async id => { await page.evaluate(i => window.__pkm.fiOpen(i), id); await page.locator('section.pkm-fi .pkm-fi-rarity').waitFor({ timeout: 8000 }); await page.waitForTimeout(120); };
const line = () => page.evaluate(() => { const e = document.querySelector('section.pkm-fi .pkm-fi-rarity'), s = e.querySelector('.pkm-rs'), r = e.getBoundingClientRect(), v = document.querySelector('section.pkm-fi .pkm-fi-visual').getBoundingClientRect(), g = s && s.getBoundingClientRect();
  return { t: [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(''), cls: s ? s.className : '', w: g ? g.width : 0, h: g ? g.height : 0, under: r.top >= v.bottom - 1, fit: r.left >= 0 && r.right <= innerWidth }; });
const one = new Map(); DOC.cards.forEach(r => { const k = r[F.rarity]; if (k && !one.has(k) && r[F.set] !== '30th-c') one.set(k, r[F.id]); });
one.set('Illustration spéciale rare', 'me06-138');
const out = [];
for (const [rar, id] of one) { await fiche(id); const l = await line(), none = rar === 'Sans Rareté';
  const want = { 'Illustration spéciale rare': 'Illustration spéciale rare (ALT)', 'Illustration rare': 'Illustration rare (AR)', 'Sans Rareté': 'Sans rareté', 'Collection Classique': 'Réimpression (Collection Classique)' }[rar] || rar;
  const good = N(l.t) === want && !!l.cls === !none && (none || (l.w > 8 && l.h > 8)) && l.under && l.fit; out.push(want); if (!good) ok(rar + ' ' + id + ' : ' + JSON.stringify(l), false);
  if (id === 'me06-138') { ok('Méga-Rayquaza 138 : 2 étoiles dorées, « ' + N(l.t) + ' »', /pkm-rs-sir/.test(l.cls)); await page.screenshot({ path: shot('rarline-138.png') }); } }
ok(out.length + ' raretés vérifiées, une carte de chacune', out.length > 30);
for (const l of ['B', 'G', 'R']) { await fiche('30th-' + l); await page.locator('section.pkm-fm').getByRole('radio', { name: 'Japonais' }).click(); await page.waitForTimeout(1500);
  const a = await page.evaluate(() => { const s = document.querySelector('section.pkm-fi'); return { src: s.querySelector('.pkm-fi-card').getAttribute('src'), num: s.querySelector('.pkm-fi-num').innerText, note: !!s.querySelector('.pkm-fi-imgnote'), eb: [...s.querySelectorAll('.pkm-fm a')].map(x => decodeURIComponent(x.href)).find(h => /ebay/.test(h)) }; });
  ok('Mew ' + l + ' japonais : ' + a.src + ' · ' + a.num + ' · ' + a.eb, a.src.indexOf('m6a_ja-' + l + '/') > 0 && a.num === l + '/RGB' && !a.note && a.eb.indexOf('Mew ' + l + '/RGB Japanese') > 0); }
await page.evaluate(() => { window.__pkm.setState({ fiId: null }); window.__pkm.push('profile'); }); await page.waitForTimeout(800);
ok('Discord relié', await page.locator('a[href="https://discord.gg/r7tc2XzX4"]').count() === 1);
console.log(res.join('\n')); console.log(errors.length ? 'Erreurs : ' + errors.join(' | ') : 'aucune erreur'); await browser.close(); process.exit(errors.length || res.some(x => x[0] === '✗') ? 1 : 0);
