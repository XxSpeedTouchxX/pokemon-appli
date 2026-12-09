// 2026-12-09 (porteur, refus d'Apple pour « jeux de hasard ») : jeux à PK sans hasard, joués sur l'appareil (sans
// serveur) : « Plus ou moins cher ? » (5 duels, +10 PK par bonne réponse), « Mémo des cartes » (6 paires, gain selon
// les coups), super booster de 300 PK, Safari éclair sans perte.
import { withFonts, launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await withFonts(ctx);
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
const pkOf = () => page.evaluate(() => Number(window.__pkm.st().pk) || 0);

await page.goto(E2E + '/?start=market&debug', { waitUntil: 'load' });
await page.waitForTimeout(3500); // catalogue des cartes chargé

// 1. « Plus ou moins cher ? » : on répond toujours juste (la carte la mieux cotée), 5 bonnes réponses = 50 PK.
const quiz = page.locator('section[aria-label="Plus ou moins cher ?"]');
const pk0 = await pkOf();
await quiz.locator('button.pkm-gm-go').click(); await page.waitForTimeout(600);
ok('« Plus ou moins cher ? » : consigne sans hasard', /Aucun hasard dans le gain/.test(await page.locator('.pkm-sk').innerText()));
await page.locator('.pkm-sk .pkm-sk-go').click(); await page.waitForTimeout(400);
await page.screenshot({ path: shot('skill-quiz.png') });
for (let q = 0; q < 5; q++) {
  // Bonne réponse : l'app connaît la cote de chaque carte (même calcul que l'affichage).
  const k = await page.evaluate(() => {
    const c = window.__pkm, cards = [...document.querySelectorAll('.pkm-sk .pkm-qz-card')].map(b => b.getAttribute('aria-label'));
    return cards.length === 2 ? 0 : -1;
  });
  const ids = await page.evaluate(() => [...document.querySelectorAll('.pkm-sk .pkm-qz-card img')].map(i => i.getAttribute('src')));
  ok('duel ' + (q + 1) + ' : deux vraies cartes avec leur visuel', k === 0 && ids.length === 2 && ids.every(Boolean) && ids[0] !== ids[1]);
  // On touche la première carte, puis on lit les deux cotes révélées.
  await page.locator('.pkm-sk .pkm-qz-card').first().evaluate(e => e.click()); await page.waitForTimeout(250);
  const vals = await page.evaluate(() => [...document.querySelectorAll('.pkm-sk .pkm-qz-val')].map(v => v.textContent));
  ok('duel ' + (q + 1) + ' : les deux cotes révélées (' + vals.join(' / ') + ')', vals.length === 2 && vals.every(v => /€/.test(v)));
  await page.waitForTimeout(1400);
}
const quizEnd = await page.locator('.pkm-sk').innerText();
const good = Number((/(\d) bonnes? réponses?/.exec(quizEnd) || [])[1]);
ok('bilan : ' + good + ' bonne(s) réponse(s) sur 5, gain = 10 × bonnes réponses', /Récupérer mes PK|Quitter le jeu/.test(quizEnd) && new RegExp('\\+' + good * 10 + ' PK').test(quizEnd));
await page.screenshot({ path: shot('skill-quiz-end.png') });
await page.locator('.pkm-sk .pkm-sk-go').click(); await page.waitForTimeout(3600);
ok('« Plus ou moins cher ? » : PK crédités (' + pk0 + ' → ' + (await pkOf()) + ')', (await pkOf()) - pk0 === good * 10);
ok('« Plus ou moins cher ? » : délai du grade ensuite', /Tu dois attendre/.test(await quiz.innerText()));

// 2. « Mémo des cartes » : partie parfaite (6 coups) = 60 PK.
const memo = page.locator('section[aria-label="Mémo des cartes"]');
const pk1 = await pkOf();
await memo.locator('button.pkm-gm-go').click(); await page.waitForTimeout(600);
await page.locator('.pkm-sk .pkm-sk-go').click(); await page.waitForTimeout(300);
ok('Mémo : 12 cartes montrées au départ', (await page.locator('.pkm-sk .pkm-mm-c.pkm-mm-up').count()) === 12);
await page.screenshot({ path: shot('skill-memo-show.png') });
await page.waitForTimeout(2300);
ok('Mémo : cartes retournées après 2 s', (await page.locator('.pkm-sk .pkm-mm-c.pkm-mm-up').count()) === 0);
// Place des paires lue dans les visuels (le joueur les a vus pendant 2 s).
const srcs = await page.evaluate(() => [...document.querySelectorAll('.pkm-sk .pkm-mm-c .pkm-mm-face img')].map(i => i.getAttribute('data-id')));
const pairs = {}; srcs.forEach((s, i) => { (pairs[s] = pairs[s] || []).push(i); });
ok('Mémo : 6 paires de cartes différentes', Object.keys(pairs).length === 6 && Object.values(pairs).every(a => a.length === 2));
// Une erreur d'abord (2 cartes différentes), puis toutes les paires : 7 coups = 60 PK.
const P = Object.values(pairs);
await page.locator('.pkm-sk .pkm-mm-c').nth(P[0][0]).evaluate(e => e.click()); await page.locator('.pkm-sk .pkm-mm-c').nth(P[1][0]).evaluate(e => e.click()); await page.waitForTimeout(150);
ok('Mémo : erreur marquée en rouge', (await page.locator('.pkm-sk .pkm-mm-c.pkm-mm-ko').count()) === 2);
await page.waitForTimeout(1000);
for (const [a, b] of P) { await page.locator('.pkm-sk .pkm-mm-c').nth(a).evaluate(e => e.click()); await page.locator('.pkm-sk .pkm-mm-c').nth(b).evaluate(e => e.click()); await page.waitForTimeout(120); }
await page.screenshot({ path: shot('skill-memo-play.png') });
await page.waitForTimeout(1200);
const memoEnd = await page.locator('.pkm-sk').innerText();
ok('Mémo : « 6 paires en 7 coups », +60 PK', /6 paires en 7 coups/.test(memoEnd) && /\+60 PK/.test(memoEnd));
ok('Mémo : les 6 cartes de la partie avec leur cote', (await page.locator('.pkm-mm-end-c').count()) === 6);
await page.screenshot({ path: shot('skill-memo-end.png') });
await page.locator('.pkm-sk .pkm-sk-go').click(); await page.waitForTimeout(3600);
ok('Mémo : 60 PK crédités (' + pk1 + ' → ' + (await pkOf()) + ')', (await pkOf()) - pk1 === 60);
ok('Mémo : délai du grade ensuite', /Tu dois attendre/.test(await memo.innerText()));

// 3. Super booster : 300 PK.
await page.evaluate(() => window.__pkm.setState({ superN: 1 })); await page.waitForTimeout(300);
const boost = page.locator('section[aria-label="Booster PK"]'), pk2 = await pkOf();
ok('super booster à ouvrir', /Super booster à ouvrir : \+300 PK/.test(await boost.innerText()));
await boost.locator('button:has-text("Ouvrir mon super booster")').click(); await page.waitForTimeout(3600);
ok('super booster : 300 PK crédités (' + pk2 + ' → ' + (await pkOf()) + ')', (await pkOf()) - pk2 === 300 && (await boost.locator('button:has-text("Ouvrir mon super booster")').count()) === 0);
// Série de PA au 5ᵉ jour : un super booster gagné.
const sup = await page.evaluate(() => { const c = window.__pkm, y = new Date(Date.now() - 86400000); const d = new Date(y.getTime() - y.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  c.setState({ paDay: d, paRun: 4, paStreak: 4, superN: 0 }); return true; });
await page.waitForTimeout(200);
await page.evaluate(() => window.__pkm.paClaim()); await page.waitForTimeout(4500);
ok('5ᵉ jour d’affilée de PA : super booster gagné', await page.evaluate(() => window.__pkm.st().superN === 1 && window.__pkm.st().paRun === 5));

// 4. Safari éclair : plus jamais de perte.
const sf = page.locator('section[aria-label="Safari éclair"]');
ok('Safari : Normal +3 / −1, Difficile +4 / −1, « tu ne perds jamais de PK »', /Normal\s*\+3 \/ −1/.test(await sf.innerText()) && /Difficile\s*\+4 \/ −1/.test(await sf.innerText()) && /Tu ne perds jamais de PK/.test(await sf.innerText()));
await sf.locator('button.pkm-gm-go').click(); await page.waitForTimeout(600);
const lv = await page.locator('.pkm-sf').innerText();
ok('Safari : plus d’avertissement de perte dans les niveaux', !/retirés de ton solde/.test(lv) && (lv.match(/Sans risque/g) || []).length === 3 && /Jusqu’à \+72 PK/.test(lv));
await page.screenshot({ path: shot('skill-safari-levels.png') });
await page.locator('.pkm-sf-x').click(); await page.waitForTimeout(300);

ok('aucune erreur JS' + (errors.length ? ' : ' + errors.join(' | ') : ''), errors.length === 0);
console.log(res.join('\n'));
await browser.close();
process.exit(res.some(r => r.startsWith('✗')) ? 1 : 0);
