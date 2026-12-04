// Premier écran en 3 pages (2026-10-30, demande du porteur) : cinq cartes gardées dans l'app (web/img/onb/) ;
// page 1 « Créer mon compte » → page 2 e-mail, mot de passe (8 caractères au moins depuis le 2026-11-21, jamais enregistré), « Suivant »
// → page 3 âge (4 tranches), pseudo de dresseur et starter (bulle choisie bien visible, fiche qui change avec une
// transition, « Choisir X comme compagnon ») ; le starter remercie au milieu de l'écran en souriant, puis lance le
// didacticiel. Retour possible (flèche et points), saisies gardées, transition glissée entre les pages.
// « Passer » seulement quand le compte existe ; Mon profil : « Retour à la page d'accueil », plus de « Ventes et marge ».
import { launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?first=1', { waitUntil: 'load' });
await page.waitForSelector('button:has-text("Créer mon compte")', { timeout: 15000 });
await page.waitForTimeout(800);
const fan = await page.evaluate(() => [...document.querySelectorAll('section[aria-label^="Bienvenue"] img[src^="img/onb/"]')].map(i => [i.getAttribute('src'), i.naturalWidth]));
ok('cinq cartes de l’app : ' + fan.map(f => f[0].replace('img/onb/', '')).join(', '), fan.length === 5 && fan.every(f => /^img\/onb\/.+\.webp$/.test(f[0]) && f[1] > 100));
ok('page 1 : ni « Passer » ni retour avant le compte', (await page.locator('button:has-text("Passer")').count()) === 0 && (await page.locator('button[aria-label="Page précédente"]').count()) === 0);
// Ligne pré-gradation entre le Radar et l'estimation du prix (2026-11-15, porteur), avec le logo de la pré-gradation.
const lines = await page.locator('ul[aria-label="Ce que fait Dropicards"] li').allInnerTexts();
const pgAt = lines.findIndex(t => /^Une pré-gradation de ta carte pour connaître la rentabilité liée à une future gradation/.test(t));
ok('ligne pré-gradation après le Radar, avant l’estimation du prix', pgAt > 0 && /^Radar/.test(lines[pgAt - 1]) && /^Estimation du prix/.test(lines[pgAt + 1])
  && (await page.locator('ul[aria-label="Ce que fait Dropicards"] li img').count()) === 0);
// Toutes les icônes du premier écran au même format, traits jaunes (2026-12-04, porteur : pré-gradation et vitrine comprises).
const icons = await page.$$eval('ul[aria-label="Ce que fait Dropicards"] li > svg:first-child', els => els.map(e => [e.getAttribute('width'), getComputedStyle(e).stroke]));
ok('7 icônes en traits jaunes de 22 px (' + [...new Set(icons.map(i => i[1]))].join(', ') + ')', icons.length === 7 && icons.every(i => i[0] === '22') && new Set(icons.map(i => i[1])).size === 1);
ok('trois points de progression', (await page.locator('.pkm-onb-dot').count()) === 3);
await page.screenshot({ path: shot('onb-1.png') });
// Page 2 : compte, avec transition glissée.
await page.click('button:has-text("Créer mon compte")'); await page.waitForTimeout(120);
const tr = await page.evaluate(() => { const e = document.querySelector('.pkm-onb-page'); return e ? getComputedStyle(e).transform : ''; });
ok('transition glissée vers la page 2 (' + tr + ')', /matrix/.test(tr) && tr !== 'none');
await page.waitForTimeout(500);
const form = page.locator('form[aria-label="Crée ton compte Dropicards"]');
ok('page 2 : création du compte avec « Suivant »', (await form.count()) === 1 && (await form.locator('button[type=submit]:has-text("Suivant")').count()) === 1);
await form.locator('input[name=email]').fill('pas-une-adresse');
await form.locator('button[type=submit]').click(); await page.waitForTimeout(250);
ok('adresse invalide refusée', /Adresse e-mail invalide/.test(await page.locator('.pkm-acc-err').innerText()));
await form.locator('input[name=email]').fill('sacha@exemple.fr'); await form.locator('input[name=password]').fill('pika202');
await form.locator('button[type=submit]').click(); await page.waitForTimeout(250);
ok('mot de passe de 7 caractères refusé : « au moins 8 caractères »', /au moins 8 caractères/.test(await page.locator('.pkm-acc-err').innerText()));
ok('consigne : « 8 caractères au moins »', /8 caractères au moins/.test(await form.innerText()));
ok('nouveautés décochées par défaut', !(await form.locator('input[name=news]').isChecked()));
await form.locator('input[name=password]').fill('pika2026'); // 8 caractères : accepté
await page.screenshot({ path: shot('onb-2-compte.png') });
await form.locator('button[type=submit]').click(); await page.waitForTimeout(600);
const f3 = page.locator('form[aria-label="Ton profil de dresseur"]');
ok('page 3 : profil de dresseur', (await f3.count()) === 1);
// Retour à la page 1 depuis la page 3, puis saisies gardées.
await page.click('button[aria-label^="Présentation"]'); await page.waitForTimeout(600);
ok('retour à la page 1 depuis la page 3', (await page.locator('button:has-text("Créer mon compte")').count()) === 1);
await page.click('button:has-text("Créer mon compte")'); await page.waitForTimeout(600);
ok('e-mail et mot de passe gardés au retour', (await form.locator('input[name=email]').inputValue()) === 'sacha@exemple.fr' && (await form.locator('input[name=password]').inputValue()) === 'pika2026');
await form.locator('button[type=submit]').click(); await page.waitForTimeout(600);
await page.click('button[aria-label="Page précédente"]'); await page.waitForTimeout(600);
ok('flèche retour : page 3 → page 2', (await form.count()) === 1);
await form.locator('button[type=submit]').click(); await page.waitForTimeout(600);
// Page 3 : sans choix, refus ; âge, pseudo, starter.
ok('quatre starters', (await f3.locator('button[aria-label^="Découvrir"]').count()) === 4);
const ages = (await f3.locator('.pkm-onb-ages button').allInnerTexts()).map(t => t.replace('✓', '').trim());
ok('quatre tranches d’âge : ' + ages.join(' / '), ages.join('|') === 'Moins de 15 ans|Entre 15 et 25 ans|Entre 25 et 35 ans|35 ans et plus');
await f3.locator('button:has-text("Entre 15 et 25 ans")').click(); await page.waitForTimeout(450);
const chip = await f3.locator('button:has-text("Entre 15 et 25 ans")').evaluate(b => ({ bg: getComputedStyle(b).backgroundColor, ok: getComputedStyle(b.querySelector('.pkm-onb-ok')).display, other: getComputedStyle(b.parentElement.children[0]).opacity }));
ok('âge choisi bien visible (fond ' + chip.bg + ', coche ' + chip.ok + ', autres ' + chip.other + ')', chip.bg === 'rgb(255, 255, 255)' && chip.ok === 'block' && Number(chip.other) < 0.7);
await f3.locator('input[name=nickname]').fill('Sacha du Bourg');
await f3.locator('button[aria-label="Découvrir Pikachu"]').click(); await page.waitForTimeout(700);
await f3.locator('button[aria-label="Découvrir Carapuce"]').click(); await page.waitForTimeout(100);
const swap = await page.evaluate(() => document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.pkm-onb-focus')).length);
ok('transition entre les deux descriptions (' + swap + ' animations)', swap >= 2);
await page.waitForTimeout(700);
const stb = await f3.locator('button[aria-label="Découvrir Carapuce"]').evaluate(b => ({ bg: getComputedStyle(b).backgroundColor, other: getComputedStyle(b.parentElement.children[3]).opacity }));
ok('compagnon choisi en couleur, les autres effacés (' + stb.bg + ', ' + stb.other + ')', stb.bg !== 'rgb(11, 19, 34)' && Number(stb.other) < 0.7);
const focus = (await page.locator('.pkm-onb-focus').innerText()).replace(/\s+/g, ' ');
ok('mise en avant de Carapuce : ' + focus.slice(0, 60) + '…', /Carapuce/.test(focus) && /Eau/.test(focus) && /carapace/.test(focus));
await page.screenshot({ path: shot('onb-3-profil.png') });
await page.click('button:has-text("Choisir Carapuce comme compagnon")'); await page.waitForTimeout(1800);
const ty = page.locator('.pkm-ty');
const tyBox = await ty.evaluate(e => { const i = e.querySelector('.pkm-ty-m').getBoundingClientRect(); return { cx: Math.round(i.left + i.width / 2), w: Math.round(i.width), src: e.querySelector('.pkm-ty-m').getAttribute('src') }; }).catch(() => null);
ok('Carapuce au milieu de l’écran, en grand et souriant (' + JSON.stringify(tyBox) + ')', tyBox && Math.abs(tyBox.cx - 195) <= 4 && tyBox.w >= 200 && /talk\/7-[23]\.png/.test(tyBox.src));
await page.screenshot({ path: shot('onb-4-merci.png') });
await page.waitForFunction(() => /Merci de m’avoir choisi.*application\./.test((document.querySelector('.pkm-ty-typed') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
ok('« Merci de m’avoir choisi ! … »', /Pour te remercier, je vais te montrer comment fonctionne l’application\./.test(await page.locator('.pkm-ty-typed').textContent().catch(() => '')));
await page.waitForSelector('.pkm-ty', { state: 'detached', timeout: 6000 }).catch(() => {});
await page.waitForTimeout(400);
ok('transition directe vers le didacticiel (calque retiré)', (await page.locator('.pkm-ty').count()) === 0 && !(await page.evaluate(() => document.body.classList.contains('pkm-tt-arrive'))));
const st = await page.evaluate(() => { const t = localStorage.getItem('pkm-collection-v1') || ''; const d = JSON.parse(t || '{}'); return { acc: d.account, tr: d.trainer, evo: d.evo, buddy: d.buddy, pwd: t.includes('solide') }; });
ok('compte, âge et pseudo gardés, mot de passe jamais enregistré (' + JSON.stringify(st.acc) + ')', st.acc && st.acc.email === 'sacha@exemple.fr' && st.acc.news === false && st.acc.age === '15-25' && st.tr.name === 'Sacha du Bourg' && !st.pwd);
ok('Carapuce devient le compagnon (buddy ' + st.buddy + ')', st.buddy === 7);
const mascot = await page.locator('.pkm-tt-m0').getAttribute('src').catch(() => '');
ok('le didacticiel démarre avec Carapuce (' + mascot + ')', (await page.locator('section.pkm-tuto-bubble').count()) === 1 && /\/7-/.test(mascot || ''));
await page.screenshot({ path: shot('onb-5-tuto.png') });
// Mon profil.
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('pkm-collection-v1')); d.tuto = 'done'; localStorage.setItem('pkm-collection-v1', JSON.stringify(d)); });
await page.goto(E2E + '/?start=profile', { waitUntil: 'load' }); await page.waitForTimeout(1500);
const prof = await page.locator('main').innerText();
ok('Mon profil : pseudo, « Retour à la page d’accueil », sans « Ventes et marge »', /Sacha du Bourg/.test(prof) && /Retour à la page d’accueil/.test(prof) && !/Ventes et marge/.test(prof));
await page.click('button:has-text("Retour à la page d’accueil")'); await page.waitForTimeout(600);
ok('accueil revu : « Passer » et « Continuer »', (await page.locator('button:has-text("Passer")').count()) === 1 && (await page.locator('button:has-text("Continuer")').count()) >= 1);
// Les trois pages restent accessibles, préremplies, sans créer un second compte.
await page.click('button:has-text("Continuer")'); await page.waitForTimeout(700);
const f2b = page.locator('form[aria-label="Ton compte Dropicards"]');
ok('accueil revu : page 2 « Ton compte Dropicards », adresse préremplie', (await f2b.count()) === 1 && (await f2b.locator('input[name=email]').inputValue()) === 'sacha@exemple.fr');
await f2b.locator('button[type=submit]').click(); await page.waitForTimeout(700);
const f3b = page.locator('form[aria-label="Ton profil de dresseur"]');
const pre = await f3b.evaluate(f => ({ nick: f.querySelector('input[name=nickname]').value, age: (f.querySelector('.pkm-onb-chip-on') || {}).textContent || '', st: (f.querySelector('.pkm-onb-st-on') || {}).textContent || '' }));
ok('accueil revu : page 3 préremplie (' + JSON.stringify(pre) + ')', (await f3b.count()) === 1 && pre.nick === 'Sacha du Bourg' && /15 et 25/.test(pre.age) && /Carapuce/.test(pre.st));
await page.click('button[aria-label^="Présentation"]'); await page.waitForTimeout(600);
ok('accueil revu : retour à la page 1', (await page.locator('section[aria-label^="Bienvenue"] button:has-text("Continuer")').count()) >= 1);
await page.click('button:has-text("Continuer")'); await page.waitForTimeout(700);
await f2b.locator('button[type=submit]').click(); await page.waitForTimeout(700);
await f3b.locator('input[name=nickname]').fill('Sacha le Grand');
await page.click('button:has-text("Choisir Carapuce comme compagnon")'); await page.waitForTimeout(800);
ok('accueil revu : Carapuce remercie à nouveau', (await page.locator('.pkm-ty').count()) === 1);
await page.waitForSelector('.pkm-ty', { state: 'detached', timeout: 9000 }).catch(() => {});
const st2 = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('pkm-collection-v1') || '{}'); return { at: d.account.at, n: d.trainer.name, buddy: d.buddy }; });
ok('pseudo modifié, compte gardé (' + JSON.stringify(st2) + ')', st2.n === 'Sacha le Grand' && st2.at === st.acc.at && st2.buddy === 7);
console.log(res.join('\n'));
console.log(errors.length ? 'Erreurs : ' + errors.join(' | ') : 'aucune erreur');
await browser.close();
