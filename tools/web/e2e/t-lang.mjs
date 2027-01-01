// Prix du marché par langue (2026-12-29, porteur) : menu de 3 drapeaux dans la fiche d'une carte ; français = cote de l'app,
// anglais = prix du marché américain (TCGplayer, tcp), japonais = version japonaise de Cardmarket (data/cards-jp.json).
// Les prix attendus sont relus dans les fichiers de données : le test ne dépend pas des cours du jour.
import fs from 'node:fs';
import { launch, BASE as E2E, shot } from './helpers.mjs';
const J = n => JSON.parse(fs.readFileSync(new globalThis.URL('../../../web/data/' + n, import.meta.url), 'utf8'));
const jp = J('cards-jp.json'), doc = J('cards.json'), F = Object.fromEntries(doc.fields.map((f, i) => [f, i]));
const eur = v => { const n = v >= 20 ? Math.round(v) : v < 0.05 ? Math.round(v * 100) / 100 : Math.max(Math.round(v * 10) / 10, 0.05); return n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }); };
const browser = await launch(), res = [], errors = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), N = t => String(t || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
let asked = 0; page.on('request', r => { if (/cards-jp\.json/.test(r.url())) asked++; });
await page.goto(E2E + '/?start=set&setId=sv03.5&debug', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pkm && window.__pkm.catalog().length > 3); await page.waitForTimeout(1500);
const box = page.locator('section.pkm-fi section.pkm-fm'), btn = box.locator('button.pkm-fm-lang');
const open = async id => { await page.evaluate(i => window.__pkm.fiOpen(i), id); await box.waitFor({ timeout: 15000 }); await page.waitForTimeout(500); await box.scrollIntoViewIfNeeded(); };
const pick = async label => { await btn.click(); await box.getByRole('menuitemradio', { name: label }).click(); await page.waitForTimeout(700); };
const head = async () => page.evaluate(() => { const b = document.querySelector('section.pkm-fi .pkm-fi-src'); return b.parentElement.innerText; });
const read = async () => box.evaluate(b => { const v = c => (b.querySelector(c) || {}).textContent || ''; return { rows: [...b.querySelectorAll('.pkm-fm-row')].map(r => r.innerText), dp: b.querySelector('.pkm-fm-row .pkm-fm-v').textContent, vals: [...b.querySelectorAll('.pkm-fm-row .pkm-fm-v')].map(e => e.textContent), cm: b.querySelector('a.pkm-fm-cm').href, eb: b.querySelector('a.pkm-fm-eb').href, vt: b.querySelector('a.pkm-fm-vt').href, drops: b.querySelectorAll('.pkm-fm-drop').length, over: b.scrollWidth - b.clientWidth, lang: v('.pkm-fm-lang') }; });
// Visuels par langue (2027-01-01) : petites listes d'essai à la place des fichiers, images jamais demandées.
await ctx.route(/data\/img-(ja|en)\.json/, r => r.fulfill({ json: /ja/.test(r.request().url().split('/').pop()) ? { p: { 'sv03.5-199': 'sv2a-201' } } : { no: ['sv03.5-006'], alt: {} } }));
const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
await ctx.route(/images\.scrydex\.com|assets\.tcgdex\.net\/en\//, r => r.fulfill({ body: PX, contentType: 'image/png' }));
const art = async () => page.evaluate(() => { const i = document.querySelector('section.pkm-fi .pkm-fi-card'), n = document.querySelector('section.pkm-fi .pkm-fi-imgnote'), b = document.querySelector('section.pkm-fi'); return { src: i.getAttribute('src'), cls: i.className, note: n ? n.textContent : '', top: b.scrollTop, num: document.querySelector('.pkm-fi-num').textContent }; });
const id = 'sv03.5-199', row = doc.cards.find(r => r[0] === id), j = jp.prices[id];
await open(id);
const fr = await read();
ok('menu fermé, français par défaut (« ' + N(fr.lang) + ' »), fichier japonais pas encore demandé', N(fr.lang) === 'Français' && !(await box.locator('.pkm-fm-langs').count()) && asked === 0);
await btn.click();
const opts = await box.locator('.pkm-fm-langopt').allInnerTexts();
ok('3 choix avec drapeau : ' + opts.map(N).join(', '), opts.map(N).join() === 'Français,Anglais,Japonais' && await box.locator('.pkm-fm-langopt .pkm-fm-lflag').count() === 3);
ok('drapeau du Royaume-Uni', /flag-uk\.svg/.test(await box.locator('.pkm-fm-langopt .pkm-fm-lflag').nth(1).evaluate(e => getComputedStyle(e).backgroundImage)) && await page.evaluate(() => fetch('img/brand/flag-uk.svg').then(r => r.ok)));
const g = await box.locator('.pkm-fm-langs').boundingBox(); ok('menu entier à l’écran', g.x >= 0 && g.x + g.width <= 390);
await page.screenshot({ path: shot('langue-menu.png') }); await btn.click();
await pick('Anglais'); const en = await read();
ok('anglais : prix américain ' + N(en.dp) + ' (attendu ' + N(eur(row[F.tcp])) + ')', N(en.dp) === N(eur(row[F.tcp])) && /Marché américain · TCGplayer/.test(en.rows[0]) && N(en.lang) === 'Anglais');
ok('anglais : liens dans la langue, eBay et Vinted recalculés', /language=1/.test(en.cm) && en.eb.includes('_nkw=' + encodeURIComponent('Charizard ex 199/165 English') + '&LH_Sold=1') && en.vt.endsWith('search_text=Charizard-ex-199%2F165-English') && en.vals[2] !== fr.vals[2]);
await page.screenshot({ path: shot('langue-en.png') });
await page.waitForTimeout(500); const aEn = await art();
ok('anglais : visuel anglais, la fiche remonte jusqu’à la carte (' + aEn.src + ', ' + aEn.top + ')', /tcgdex\.net\/en\/sv\/sv03\.5\/199\//.test(aEn.src) && /pkm-fi-lg-en/.test(aEn.cls) && aEn.top < 5 && !aEn.note);
await pick('Japonais'); await page.waitForTimeout(600); const ja = await read(), top = Math.max(j[1], j[2], j[3]);
ok('japonais : cote ' + N(ja.dp) + ' (attendu ' + N(eur(top * 1.25)) + '), Cardmarket version japonaise', N(ja.dp) === N(eur(top * 1.25)) && /Version japonaise · au \d\d\/\d\d/.test(N(ja.rows[1])) && ja.cm.endsWith('idProduct=' + j[0]));
ok('japonais : fichier demandé une fois, mêmes blocs d’annonces que le français, rien ne dépasse', asked === 1 && ja.drops === fr.drops && ja.over <= 0);
ok('japonais : recherches « ' + decodeURIComponent(ja.vt.split('=')[1]) + ' »', j[4] === '201/165' && ja.eb.includes('_nkw=' + encodeURIComponent('Charizard ex 201/165 Japanese') + '&LH_Sold=1') && ja.vt.endsWith('search_text=Charizard-ex-201%2F165-Japanese'));
ok('confiance affichée comme en français', [fr, en, ja].every(x => /(Confiance bonne|Confiance moyenne|Cote à confirmer) · \d+/.test(N(x.rows[0]))));
ok('Vinted : plus de menu déroulant', (await box.locator('.pkm-fm-tog-vt, .pkm-vtl').count()) === 0);
ok('grand prix de la fiche dans la langue choisie', N(await head()).includes(N(ja.dp)) && /Cote de la version japonaise/.test(await head()));
await page.locator('section.pkm-fi .pkm-fi-src').scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('langue-ja.png') });
const aJa = await art();
ok('japonais : visuel de la carte japonaise et son numéro (' + aJa.src + ', ' + aJa.num + ')', /scrydex\.com\/pokemon\/sv2a_ja-201\/small$/.test(aJa.src) && /pkm-fi-lg-ja/.test(aJa.cls) && N(aJa.num) === '201/165' && !aJa.note);
await pick('Français'); const back = await read();
ok('retour au français : visuel français', !/scrydex|\/en\//.test((await art()).src));
ok('retour au français : mêmes prix qu’au départ', back.vals.join() === fr.vals.join() && /Near Mint/.test(await head()));
await pick('Japonais'); await page.locator('section.pkm-fi button[aria-label="Fermer"]').first().click(); await page.waitForTimeout(500);
await open('sv03.5-006'); ok('nouvelle fiche : revient au français', N((await read()).lang) === 'Français');
await pick('Anglais'); await page.waitForTimeout(500); const a6 = await art();
ok('carte sans visuel dans la langue : visuel français et message (« ' + a6.note + ' »)', /Visuel anglais pas encore disponible/.test(a6.note) && !/\/en\//.test(a6.src));
// Carte sans version japonaise reliée : tiret, jamais un prix inventé
const no = doc.cards.find(r => r[F.set] === 'svp' && !jp.prices[r[0]] && r[F.cm] > 5);
if (no) { await open(no[0]); await pick('Japonais'); const z = await read(); ok('sans prix japonais (' + no[0] + ') : « — » partout et message', z.vals.every(v => N(v) === '—') && /Pas encore de prix japonais/.test(z.rows[0])); }
// Fichier injoignable
await ctx.route(/cards-jp\.json/, r => r.abort()); await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.__pkm && window.__pkm.catalog().length > 3); await page.waitForTimeout(1500);
await page.evaluate(() => caches.keys().then(k => Promise.all(k.map(x => caches.delete(x))))).catch(() => {});
await open(id); await pick('Japonais'); ok('sans connexion : message clair, pas de prix', /Prix japonais indisponibles/.test((await read()).rows[0]));
console.log(res.join('\n')); console.log(errors.length ? '✗ Erreurs : ' + errors.join(' | ') : 'aucune erreur');
await browser.close(); process.exit(res.some(r => r[0] === '✗') || errors.length ? 1 : 0);
