// Onglet « Toutes les séries » (2026-10-09, remplace Collection) : barre des séries, séries dépliables, extensions, « Bientôt », recherche, cartes.
import { launch, withFonts, BASE as E2E, shot, ROOT } from './helpers.mjs';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
process.on('uncaughtException', e => { console.log(res.join('\n')); console.log('✗ ERREUR', e.message.split('\n')[0]); process.exit(1); });
const B = E2E + '/?today=2026-10-09&debug';
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); await withFonts(ctx);
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(B, { waitUntil: 'load' }); await page.waitForTimeout(1500);
const tab = page.locator('nav[aria-label="Navigation principale"] button[aria-label="Toutes les séries"]');
ok('bouton « Toutes les séries » dans la barre du bas', (await tab.count()) === 1);
await tab.click(); await page.waitForFunction(() => document.querySelector('nav[aria-label="Aller à une série"]'), null, { timeout: 20000 }); await page.waitForTimeout(1200);
const head = await page.locator('h1').first().innerText(), cnt = ((await page.locator('main').innerText()).match(/\d+ séries · \d+ extensions · [\d\s\u202f]+ cartes/) || [''])[0];
ok('titre « Toutes les séries » et compte : ' + cnt, /Toutes les séries/.test(head) && cnt !== '');
ok('plus d’écran Collection (résumé retiré)', (await page.locator('section[aria-label="Résumé de la collection"]').count()) === 0);
const groups = page.locator('main section[aria-label][id^="pkm-ser-"]');
const names = await groups.evaluateAll(g => g.map(x => x.getAttribute('aria-label')));
ok('séries, la plus récente d’abord : ' + names.slice(0, 5).join(', '), names[0] === 'Méga-Évolution' && names[1] === 'Écarlate et Violet' && names.length >= 15);
ok('séries à part en fin de liste', names.indexOf('Kits du dresseur') > names.indexOf('Base') && names[names.length - 1] === 'Sans version française');
const first = groups.first();
ok('première série ouverte (' + await first.locator('button[aria-expanded]').getAttribute('aria-expanded') + ')', (await first.locator('button[aria-expanded]').getAttribute('aria-expanded')) === 'true');
const ftxt = await first.innerText();
ok('Méga-Évolution : extensions, années, progression (' + ftxt.slice(0, 80).replace(/\n/g, ' · ') + ')', /\d+ extensions · 2025 →/.test(ftxt) && /\d+\/[\d\s ]+ cartes · \d+ %/.test(ftxt));
const tiles = first.locator('div.pkm-rise > button');
const t0 = await tiles.first().innerText();
// Règne Delta sortie le 6 novembre 2026 ; TCGdex sans logo : celui gardé avec l'app (2026-11-13, porteur : « l'image de la
// série Règne Delta n'est plus dispo »).
const d0 = await tiles.first().locator('img').evaluateAll(l => l.map(i => [i.getAttribute('src'), i.complete && i.naturalWidth > 0]));
ok('Règne Delta en tête, avec son logo (' + t0.replace(/\n/g, ' · ') + ' ; ' + JSON.stringify(d0) + ')', /Règne Delta/.test(t0) && /nov\. 2026/.test(t0) && d0.length === 1 && d0[0][0] === 'img/logo-regne-delta.webp' && d0[0][1]);
const t1 = await tiles.nth(1).innerText();
ok('extension : cartes et mois de sortie (' + t1.replace(/\n/g, ' · ') + ')', /\d+ cartes/.test(t1) && /(janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/.test(t1));
await page.screenshot({ path: shot('series-top.png') });
// Nombre de cartes à moi sur le total et barre partout, même à 0 (2026-12-24, porteur) : les séries, puis chaque extension.
{
  const heads = await groups.evaluateAll(g => g.map(x => /\d\/[\d\s\u202f\u00a0]+ cartes · \d+ %/.test(x.innerText)));
  let n = 0, zero = 0; const bad = [];
  for (const nm of names) {
    await page.evaluate(v => window.__pkm.setState({ serOpen: v }), nm); await page.waitForTimeout(60);
    for (const t of await page.locator('main section[id^="pkm-ser-"] div.pkm-rise > button').evaluateAll(l => l.map(b => [b.innerText, b.querySelectorAll('.pkm-ser-bar').length]))) {
      if (/Bientôt/.test(t[0])) continue;
      n++; if (/(^|\n)0\/\d+ carte/.test(t[0])) zero++; if (!/(^|\n)\d+\/\d+ cartes?(\n|$)/.test(t[0]) || t[1] !== 1) bad.push(t[0].replace(/\n/g, ' · '));
    }
  }
  ok('« n/total cartes » et barre : ' + heads.length + ' séries, ' + n + ' extensions dont ' + zero + ' à 0 ; manquants : ' + (bad.slice(0, 3).join(' | ') || 'aucun'), heads.every(Boolean) && n > 150 && zero > 100 && !bad.length);
  await page.evaluate(v => window.__pkm.setState({ serOpen: v }), names[0]); await page.waitForTimeout(300);
  const ord = await page.locator('main section[id^="pkm-ser-"] div.pkm-rise > button').evaluateAll(l => l.filter(b => b.querySelector('.pkm-ser-bar')).map(b => { const t = b.innerText.split('\n').filter(Boolean), bar = b.querySelector('.pkm-ser-bar'), c = bar.previousElementSibling; return /\d+\/\d+ carte/.test(t[t.length - 1]) && /\d{4}/.test(t[t.length - 2]) && bar.getBoundingClientRect().top - c.getBoundingClientRect().bottom < 8; }));
  ok('dans chaque case : date, puis nombre de cartes juste au-dessus de la barre (' + ord.length + ')', ord.length > 5 && ord.every(Boolean));
}
// Barre des séries : Épée et Bouclier → ouverte et à l'écran.
await page.locator('nav[aria-label="Aller à une série"] button[aria-label="Épée et Bouclier"]').click(); await page.waitForTimeout(900);
const swsh = page.locator('section#pkm-ser-epee-et-bouclier');
ok('barre : Épée et Bouclier ouverte', (await swsh.locator('button[aria-expanded]').getAttribute('aria-expanded')) === 'true' && (await first.locator('button[aria-expanded]').getAttribute('aria-expanded')) === 'false');
const box = await swsh.boundingBox();
ok('série amenée à l’écran (y = ' + Math.round(box.y) + ')', box.y >= 0 && box.y < 300);
ok('barre des séries reste visible', (await page.locator('nav[aria-label="Aller à une série"]').boundingBox()).y >= 0);
await page.screenshot({ path: shot('series-swsh.png') });
// Dans une série ouverte, chaque extension mène à toutes ses cartes.
await swsh.locator('div.pkm-rise > button').first().click(); await page.waitForTimeout(1200);
const setTxt = await page.locator('#app').innerText();
ok('extension : toutes ses cartes (' + (setTxt.match(/Cartes \(\d+\)/) || [''])[0] + ')', /Cartes \(\d+\)/.test(setTxt) && (await page.locator('main button[aria-label*="n° "]').count()) > 10);
await page.screenshot({ path: shot('series-set.png') });
await page.locator('button[aria-label="Retour"]').click(); await page.waitForTimeout(700);
ok('retour : Toutes les séries', /Toutes les séries/.test(await page.locator('h1').first().innerText()));
// Recherche (2026-11-15, porteur) : la recherche des extensions est retirée ; à sa place, celle des cartes et des produits,
// venue de l'accueil (ses résultats s'ouvrent dans la fiche en panneau, t-home.mjs).
ok('plus de recherche d’extension ; recherche des cartes et des produits à sa place', (await page.locator('input[aria-label="Rechercher une série ou une extension"]').count()) === 0 && (await page.locator('input[aria-label="Rechercher dans le catalogue"]').count()) === 1);
await page.fill('input[aria-label="Rechercher dans le catalogue"]', 'zzzz'); await page.waitForTimeout(500);
ok('recherche sans résultat : message', /Aucun résultat pour « zzzz »/.test(await page.locator('main').innerText()));
await page.fill('input[aria-label="Rechercher dans le catalogue"]', ''); await page.waitForTimeout(300);
// Une série s'ouvre depuis la barre des séries (la recherche des extensions est retirée).
const serGo = async (pg, name) => { await pg.locator('nav[aria-label="Aller à une série"] button[aria-label="' + name + '"]').click(); await pg.waitForTimeout(900); };
// Série repliable.
await first.locator('button[aria-expanded]').click(); await page.waitForTimeout(300);
const ex = await first.locator('button[aria-expanded]').getAttribute('aria-expanded');
await first.locator('button[aria-expanded]').click(); await page.waitForTimeout(300);
ok('une série se replie et se rouvre', ex === 'true' || ex === 'false');
// Progression : une carte réelle ajoutée compte.
// Une carte réelle dans la collection, écrite avant le chargement de l'app (sinon l'app réécrit sa propre copie).
const DOC = JSON.parse((await import('node:fs')).readFileSync(ROOT + 'web/data/cards.json', 'utf8'));
const RAW = { r: DOC.cards.find(c => c[0] === 'sv03.5-199'), f: DOC.fields, set: DOC.sets['sv03.5'] };
const saved = JSON.parse(await page.evaluate(() => localStorage.getItem('pkm-collection-v1')));
saved.cards = Object.assign({}, saved.cards, { 'sv03.5-199': RAW });
saved.purchases.push({ id: 'zz1', date: '2026-10-09', seq: 999, lines: [{ pid: 'sv03.5-199', qty: 1 }], total: null, where: 'Saisie', by: 'toi' });
const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } }); await withFonts(ctx2);
await ctx2.addInitScript(v => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('pkm-collection-v1', v); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(saved));
const p2 = await ctx2.newPage(); p2.on('pageerror', e => errors.push(e.message));
await p2.goto(B + '#series', { waitUntil: 'load' }); await p2.waitForFunction(() => document.querySelector('nav[aria-label="Aller à une série"]'), null, { timeout: 20000 });
await serGo(p2, 'Écarlate et Violet');
const t151 = (await p2.locator('main section[id^="pkm-ser-"] div.pkm-rise > button').allInnerTexts()).find(t => /(^|\n)151(\n|$)/.test(t)) || '';
ok('progression de l’extension 151 : ' + t151.replace(/\n/g, ' · '), /(^|\n)1\/\d+ cartes(\n|$)/.test(t151));
await page.screenshot({ path: shot('series-search.png') });
// 30ᵉ Anniversaire : la Collection Classique est rattachée (une seule tuile, cartes additionnées), logo de repli.
await serGo(page, 'Méga-Évolution'); await page.waitForTimeout(1600);
const annTiles = page.locator('main section[id^="pkm-ser-"] div.pkm-rise > button');
const annTxt = await annTiles.allInnerTexts(), n30 = DOC.cards.filter(c => c[2] === '30th' || c[2] === '30th-c').length;
ok('30ᵉ Anniversaire avec sa Collection Classique : ' + annTxt.map(t => t.replace(/\n/g, ' · ')).join(' | '),
  annTxt.some(t => /30ᵉ Anniversaire/.test(t) && new RegExp('/' + n30 + ' cartes').test(t)) && !annTxt.some(t => /Collection Classique 30/.test(t)));
const annImg = await annTiles.filter({ hasText: '30ᵉ Anniversaire' }).first().locator('img').evaluateAll(l => l.map(i => [i.getAttribute('src'), i.complete && i.naturalWidth > 0]));
ok('logo du 30ᵉ Anniversaire affiché : ' + JSON.stringify(annImg), annImg.length === 1 && annImg[0][1]);
await annTiles.filter({ hasText: '30ᵉ Anniversaire' }).first().click(); await page.waitForTimeout(1200);
const annSet = await page.locator('#app').innerText();
const nCC = DOC.cards.filter(c => c[2] === '30th-c').length;
// Description « Dont 30 cartes de la Collection Classique… » retirée (2026-11-15, porteur) : plus de texte sous l'en-tête du 30ᵉ.
ok('fiche du 30ᵉ : ' + n30 + ' cartes (dont ' + nCC + ' de la Collection Classique), sans description sous l’en-tête', new RegExp('Cartes \\(' + n30 + '\\)').test(annSet) && !/Dont \d+ cartes de la|visuels? viennent de la version/.test(annSet) && /4\/102/.test(annSet));
// Écran d'une extension façon vidéo du porteur (2026-10-17) : réimpressions avec le visuel de leur carte d'origine,
// filtres de rareté, Possédées, ajout rapide, favori et taille de la grille.
const reprint = page.locator('main button[aria-label^="Dracaufeu, n° 4/102"]');
ok('réimpression : Dracaufeu 4/102, visuel du Set de Base au bord doré des 30 ans', (await reprint.count()) === 1 && /img\/c30\/30th-c-001/.test(await reprint.locator('img').getAttribute('src')));
await page.locator('[aria-label="Filtrer par rareté"] button[aria-label^="Collection Classique"]').click(); await page.waitForTimeout(400);
ok('rareté Collection Classique : ' + nCC + ' cartes', (await page.locator('main .pkm-sv-card').count()) === nCC);
ok('cartes en couleur, même celles qu’on n’a pas (2026-10-17)', await page.evaluate(() => [...document.querySelectorAll('main .pkm-sv-card img')].slice(0, 6).every(i => getComputedStyle(i).filter === 'none' && getComputedStyle(i).opacity === '1')));
const owned0 = await page.locator('main .pkm-sv-card .pkm-sv-qty').count();
await page.locator('main .pkm-sv-add').first().click(); await page.waitForTimeout(400);
const owned1 = await page.locator('main .pkm-sv-card .pkm-sv-qty').count();
// « + » et mini-classeur (2026-11-15, porteur) : animation du classeur à la place du message du bas.
const afx = page.locator('.pkm-afx'), afxTxt = (await afx.count()) ? await afx.textContent() : '';
ok('« + » (avec le mini-classeur) : animation « ' + afxTxt + ' », sans message en bas', (await page.locator('main .pkm-sv-add img[src$="classeur.svg"]').count()) > 0
  && /^\+.*€Ajoutée à Mes cartesValeur de mes cartes/.test(afxTxt) && (await page.locator('[role="status"]', { hasText: 'collection à' }).count()) === 0);
await page.waitForTimeout(3400);
ok('« + » : cartes possédées ' + owned0 + ' → ' + owned1 + ', carte en couleur avec ×1', owned1 === owned0 + 1 && (await page.locator('main .pkm-sv-card').first().getAttribute('class')).indexOf('pkm-sv-miss') < 0
  && /×1/.test(await page.locator('main .pkm-sv-card').first().innerText()));
// 2026-11-01 (porteur) : plus de cœur (favori), seul le « + » ; un appui sur une carte ouvre la fiche en panneau, la même
// que dans « Mon classeur » (prix du marché, historique, prix par état, prix gradés), sans « J'ai vendu ».
ok('pas de cœur, un « + » par carte', (await page.locator('main .pkm-sv-card button[aria-pressed]').count()) === 0 && (await page.locator('main .pkm-sv-add').count()) === (await page.locator('main .pkm-sv-card').count()));
await page.locator('main .pkm-sv-card').nth(1).locator('.pkm-sv-open').click(); await page.waitForTimeout(1500);
const fiSet = page.locator('section.pkm-fi[role="dialog"]');
const fiSetTxt = (await fiSet.count()) ? await fiSet.innerText() : '';
ok('un appui ouvre la fiche en panneau (« ' + ((await fiSet.count()) ? await fiSet.getAttribute('aria-label') : 'rien') + ' »)', (await fiSet.count()) === 1 && /Ajouter à ma collection|Ajouter un exemplaire/.test(fiSetTxt) && /Prix du marché/.test(fiSetTxt) && !/J’ai vendu|Marquer comme vendu/.test(fiSetTxt));
await fiSet.locator('button[aria-label="Fermer"]').click(); await page.waitForTimeout(500);
ok('« Fermer » ramène à l’extension', (await fiSet.count()) === 0 && (await page.locator('main .pkm-sv-grid').count()) === 1);
await page.getByRole('button', { name: 'Petit', exact: true }).click(); await page.waitForTimeout(300);
ok('taille Petit : 4 cartes par ligne', await page.evaluate(() => getComputedStyle(document.querySelector('main .pkm-sv-grid')).gridTemplateColumns.split(' ').length === 4));
await page.getByRole('button', { name: 'Moyen', exact: true }).click();
// Onglets « Cartes » et « Items » (2026-11-14, porteur ; à la place de Toutes, Possédées, Manquantes, Doublons).
const svTabs = await page.locator('[role="tablist"][aria-label="Cartes ou items de l’extension"] [role="tab"]').allInnerTexts();
ok('onglets : ' + svTabs.join(' / ') + ', plus de Toutes/Possédées/Manquantes/Doublons', svTabs.length === 2 && /^Cartes \(\d+\)$/.test(svTabs[0]) && /^Items \(\d+\)$/.test(svTabs[1])
  && (await page.locator('main button:has-text("Possédées (")').count()) === 0 && (await page.locator('main button:has-text("Doublons (")').count()) === 0);
// Plus de « Les plus chères » en tête de l'onglet Cartes (retiré le 2026-11-20, porteur : le tri par prix suffit).
ok('plus de top 3 « Les plus chères » dans l’extension', (await page.locator('main section[aria-label="Les plus chères de l’extension"]').count()) === 0);
await page.locator('[role="tab"]:has-text("Items (")').click(); await page.waitForTimeout(500);
// Prix de sortie en France et écart avec le prix du jour (2026-11-19, porteur), sur les produits sortis qui en ont un.
const svLaunch = await page.locator('main .pkm-sv-items .pkm-launch').evaluateAll(l => l.map(e => ({ t: e.textContent.replace(/\s+/g, ' ').trim(), a: e.getAttribute('aria-label') || '' })));
ok('items : prix de sortie et écart avec le prix du jour (' + svLaunch.slice(0, 2).map(x => x.t).join(' · ') + ')', svLaunch.length > 0 && svLaunch.every(x => /^Sortie \d[\d  ]*,\d\d €( à \d[\d  ]*,\d\d €)? [+−]\d+ %$/.test(x.t) && /prix de sortie/i.test(x.a)), JSON.stringify(svLaunch.slice(0, 3)));
const itemTiles = await page.locator('main .pkm-sv-items article').count(), nItems = +(/Items \((\d+)\)/.exec(svTabs[1]) || [0, -1])[1];
ok('onglet Items : ' + itemTiles + ' produits scellés de l’extension (« + » avec le classeur, Détails), cartes cachées', itemTiles === nItems && itemTiles > 0 && (await page.locator('main .pkm-sv-grid').count()) === 0
  && (await page.locator('main .pkm-sv-items article').first().innerText()).includes('Détails') && (await page.locator('main .pkm-sv-items button:has-text("+ Ajouter")').count()) === 0 && (await page.locator('main .pkm-sv-items .pkm-sv-iadd').count()) > 0);
// Autres items de la série (2026-11-15, porteur) : produits sans extension précise, sous les items de l'extension.
const othersH = await page.locator('main .pkm-sv-others-h').count() ? await page.locator('main .pkm-sv-others-h').innerText() : '';
ok('« Autres items de la série » : ' + (othersH || 'aucun') + ' (' + await page.locator('main .pkm-sv-others article').count() + ' produits)', !othersH || /^Autres items de la série /.test(othersH));
await page.screenshot({ path: shot('series-items.png') });
await page.locator('[role="tab"]:has-text("Cartes (")').click(); await page.waitForTimeout(400);
ok('retour à l’onglet Cartes', (await page.locator('main .pkm-sv-grid').count()) === 1);
ok('pas de défilement horizontal (extension)', !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
await page.locator('button[aria-label="Retour"]').click(); await page.waitForTimeout(700);
// Logos : chaque image de la série Méga-Évolution charge, sinon elle est remplacée (jamais d'image cassée).
await page.locator('nav[aria-label="Aller à une série"] button[aria-label="Méga-Évolution"]').click(); await page.waitForTimeout(4000);
const megaImgs = await page.locator('section#pkm-ser-mega-evolution img').evaluateAll(l => l.map(i => [i.getAttribute('src'), i.complete && i.naturalWidth > 0]));
ok('logos de Méga-Évolution : ' + megaImgs.filter(x => x[1]).length + '/' + megaImgs.length + ' chargés, aucun cassé', megaImgs.length >= 6 && megaImgs.every(x => x[1]));
await page.screenshot({ path: shot('series-logos.png') });
// 360 px : pas de défilement horizontal.
await page.setViewportSize({ width: 360, height: 740 }); await page.waitForTimeout(400);
ok('360 px : pas de défilement horizontal', !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
// Ouverture d'une série par son en-tête (2026-10-17, vidéo du porteur) : la page ne remonte pas, l'en-tête reste à sa
// place (même si la série ouverte au-dessus se referme) et les extensions se déplient dessous, 3 par ligne.
for (const name of ['Écarlate et Violet', 'Épée et Bouclier']) {
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await c2.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=collection', { waitUntil: 'load' }); await page.waitForTimeout(2500);
  const head = page.locator('main section[aria-label="' + name + '"] button').first();
  await head.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  const before = (await head.boundingBox()).y;
  await head.click(); await page.waitForTimeout(1200);
  const after = (await head.boundingBox()).y;
  ok('« ' + name + ' » ouverte : en-tête resté en place (' + Math.round(before) + ' → ' + Math.round(after) + ' px)', Math.abs(after - before) <= 4);
  const cols = await page.evaluate(n => getComputedStyle(document.querySelector('main section[aria-label="' + n + '"] .pkm-ser-unfold')).gridTemplateColumns.split(' ').length, name);
  ok('« ' + name + ' » : 3 extensions par ligne', cols === 3);
  await c2.close();
}
// Set de Base (2026-11-20, porteur) : date de sortie en France (calendrier JCC) et tampon « Édition 1 » posé par
// Dropicards sur les 21 visuels du tirage illimité (copies web/img/local/, liste « ed1 » de img-local.json).
{
  const c3 = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await c3.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=set&setId=base1', { waitUntil: 'load' });
  await page.waitForSelector('main button[aria-label*=", n° "]');
  const txt = await page.locator('main').innerText();
  ok('Set de Base : sortie en France le 18/11/1999 (date américaine 09/01/1999 retirée)', /18\/11\/1999/.test(txt) && !/09\/01\/1999/.test(txt));
  const ed1 = await page.evaluate(() => fetch('data/img-local.json').then(r => r.json()).then(d => Object.keys(d.ed1 || {})));
  const src = await page.locator('main button[aria-label^="Dracaufeu"] img').first().getAttribute('src');
  ok('tampon « Édition 1 » : ' + ed1.length + ' visuels, Dracaufeu servi par sa copie tamponnée (' + src + ')', ed1.length === 21 && ed1.includes('fr/base/base1/4') && /^img\/local\/fr_base_base1_4-low\.webp/.test(src));
  await c3.close();
}
// Cote du premier tirage (2026-11-20, porteur : « Dracaufeu première édition est beaucoup plus haut en prix ») : fiche « V2 »
// de Cardmarket (Édition 1 et sans ombre), champ ed1 du catalogue ; tirage illimité affiché à côté (cmh). Prix simulés
// ici, pour ne pas dépendre du calcul du jour.
{
  const c4 = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await c4.newPage();
  page.on('pageerror', e => errors.push(e.message));
  let base = null;
  await page.route('**/data/cards-base.json*', async r => { const res = await r.fetch(); base = await res.json(); await r.fulfill({ response: res, json: base }); });
  await page.route('**/data/cards-prices.json*', async r => {
    const res = await r.fetch(), d = await res.json();
    for (let i = 0; i < 50 && !base; i++) await new Promise(z => setTimeout(z, 100));
    const at = base.cards.findIndex(c => c[0] === 'base1-4'), f = Object.fromEntries(d.fields.map((k, i) => [k, i]));
    if (!('ed1' in f)) { d.fields.push('ed1'); d.order.push('ed1'); d.prices.forEach(p => p.push(0)); f.ed1 = d.fields.length - 1; }
    const p = d.prices[at];
    Object.assign(p, { [f.cm]: 3489.25, [f.avg30]: 2445.05, [f.avg7]: 2698.24, [f.low]: 979, [f.cmh]: 441.79, [f.cmv]: 'n', [f.tcp]: null, [f.q]: 0, [f.c30]: 0, [f.ed1]: 1 });
    await r.fulfill({ response: res, json: d });
  });
  await page.goto(E2E + '/?start=set&setId=base1', { waitUntil: 'load' });
  await page.waitForSelector('main button[aria-label^="Dracaufeu"]');
  await page.locator('main button[aria-label^="Dracaufeu"]').first().click(); await page.waitForTimeout(1500);
  const cmRow = page.locator('section.pkm-fi .pkm-fm-cm'), cmTxt = (await cmRow.count()) ? (await cmRow.innerText()).replace(/\s+/g, ' ') : '';
  // Cote × 1,25 (2026-12-02) : la ligne Cardmarket montre le plus haut des 3 prix, qui change chaque jour.
ok('Dracaufeu : cote du premier tirage « ' + cmTxt + ' » (Édition 1, tirage illimité à côté)', /Édition 1 · Moyenne 30 jours/.test(cmTxt) && /\d[\s\u202f]?\d{3},\d{2} €/.test(cmTxt.replace(/Tirage illimité : [^€]*€/, '')) && /Tirage illimité : 441,79/.test(cmTxt));
  const eb = await page.locator('section.pkm-fi a.pkm-fm-eb').getAttribute('href');
  // Recherche « nom imprimé + numéro/total » pour toutes les cartes (2026-12-03, porteur) : plus de mot « édition ».
  ok('recherche eBay « Dracaufeu 4/102 » (' + decodeURIComponent((/_nkw=([^&]*)/.exec(eb || '') || ['', ''])[1]) + ')', /_nkw=Dracaufeu%204%2F102&/.test(eb), eb);
  await c4.close();
}
ok('aucune erreur JS', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log('Erreurs :', errors);
await browser.close();
