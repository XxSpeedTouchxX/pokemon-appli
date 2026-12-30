// 2026-12-09 (porteur, refus d'Apple pour « jeux de hasard ») : jeux à PK sans hasard, joués sur l'appareil (sans
// serveur) : Cartes éclair (6 paires, 3 chances, 150 / 50 / 0 PK), Superbooster (300 PK après 5 jours d'affilée), Safari éclair sans perte.
import { withFonts, launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await withFonts(ctx);
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
const pkOf = () => page.evaluate(() => Number(window.__pkm.st().pk) || 0);

await page.goto(E2E + '/?start=market&debug', { waitUntil: 'load' });
await page.waitForTimeout(3500); // catalogue des cartes chargé

// Cartes éclair (à la place de pile ou face) : 12 cartes montrées 2,5 s, 6 paires, 3 chances ; 150 PK sans erreur,
// 50 PK avec 1 ou 2 erreurs, 0 PK à la 3ᵉ erreur (partie arrêtée).
ok('« Plus ou moins cher ? » retiré', (await page.locator('section[aria-label="Plus ou moins cher ?"]').count()) === 0 && !/Plus ou moins cher/.test(await page.locator('#app main').innerText()));
const memo = page.locator('section[aria-label="Cartes éclair"]');
{ const mt = (await memo.innerText()).replace(/\s+/g, ' '); ok('Cartes éclair : 2,5 secondes, 150 / 50 / 0 PK en couleur, aperçu 12 cartes en 4 × 3, délai de la pièce', /6 paires de cartes à trouver, tu as 2,5 secondes pour mémoriser les cartes/.test(mt) && /150 PK si tu trouves les 6 paires sans la moindre erreur/.test(mt) && /50 PK si tu fais 1 ou 2 erreurs/.test(mt) && /0 PK si tu fais 3 erreurs/.test(mt) && (await memo.locator('.pkm-mm-g150').count()) === 1 && (await memo.locator('.pkm-mm-g0').count()) === 1 && (await memo.locator('.pkm-mm-preview .pkm-mm-c').count()) === 12 && /1 partie toutes les 4 h/.test(mt)); }
const ready = () => page.evaluate(() => { const c = window.__pkm; c.setState({ games: Object.assign({}, c.st().games, { coinAt: '' }) }); });
// Joue une partie : `miss` erreurs d'abord (deux cartes de paires différentes), puis toutes les paires.
const play = async (miss, label) => {
  await ready(); await page.waitForTimeout(200);
  const p0 = await pkOf();
  await memo.locator('button.pkm-gm-go').click(); await page.waitForTimeout(600);
  const brief = await page.locator('.pkm-sk').innerText();
  await page.locator('.pkm-sk .pkm-sk-go').click(); await page.waitForTimeout(300);
  const shown = await page.locator('.pkm-sk .pkm-mm-c.pkm-mm-up').count();
  const w = await page.locator('.pkm-sk .pkm-mm-c').first().evaluate(e => e.getBoundingClientRect().width);
  if (label === 'parfait') await page.screenshot({ path: shot('skill-eclair-show.png') });
  await page.waitForTimeout(1700);
  const stillUp = await page.locator('.pkm-sk .pkm-mm-c.pkm-mm-up').count();
  await page.waitForTimeout(1000);
  const hidden = await page.locator('.pkm-sk .pkm-mm-c.pkm-mm-up').count();
  const srcs = await page.evaluate(() => [...document.querySelectorAll('.pkm-sk .pkm-mm-c .pkm-mm-face img')].map(i => i.getAttribute('data-id')));
  const pairs = {}; srcs.forEach((x, i) => { (pairs[x] = pairs[x] || []).push(i); });
  const P = Object.values(pairs);
  const click = async i => page.locator('.pkm-sk .pkm-mm-c').nth(i).evaluate(e => e.click());
  for (let k = 0; k < miss; k++) { await click(P[0][0]); await click(P[1][0]); await page.waitForTimeout(1150); }
  const lives = await page.locator('.pkm-sk .pkm-mm-life:not(.pkm-mm-life-lose)').count();
  const hearts = await page.locator('.pkm-sk .pkm-mm-life').evaluateAll(es => es.filter(e => getComputedStyle(e).opacity !== '0' && e.getBoundingClientRect().width > 0).length);
  if (miss < 3) for (const [a, b] of P) { await click(a); await click(b); await page.waitForTimeout(120); }
  if (label === 'parfait') await page.screenshot({ path: shot('skill-eclair-play.png') });
  await page.waitForTimeout(1500);
  const end = await page.locator('.pkm-sk').innerText();
  await page.locator('.pkm-sk .pkm-sk-go').click(); await page.waitForTimeout(3800);
  return { brief, shown, w, stillUp, hidden, pairs: P, lives, heartsShown: hearts, end, won: (await pkOf()) - p0 };
};
const g0 = await play(0, 'parfait');
ok('consigne : 2,5 secondes pour mémoriser, 3 chances, 150 / 50 / 0 PK, aucun hasard', /2,5 secondes/.test(g0.brief) && /3 chances/.test(g0.brief) && /150PKsansaucuneerreur/.test(g0.brief.replace(/\s+/g, '')) && /Aucun hasard dans le gain/.test(g0.brief));
ok('12 cartes montrées 2,5 s (encore visibles à 2 s, retournées à 3 s)', g0.shown === 12 && g0.stillUp === 12 && g0.hidden === 0);
ok('6 paires de cartes différentes', g0.pairs.length === 6 && g0.pairs.every(a => a.length === 2));
ok('cartes agrandies : 3 colonnes (' + Math.round(g0.w) + ' px de large)', g0.w > 120);
ok('fin de partie : les cartes sans aucun prix', !/€/.test(g0.end));
ok('sans erreur : « Parfait ! », 150 PK crédités (' + g0.won + ')', /Parfait/.test(g0.end) && /sans aucune erreur/.test(g0.end) && g0.won === 150);
ok('délai de la pièce ensuite (coinAt)', /Tu dois attendre/.test(await memo.innerText()) && await page.evaluate(() => !!window.__pkm.st().games.coinAt));
const g2 = await play(2, 'deux');
ok('2 erreurs : 1 chance restante, un seul cœur affiché, 50 PK (' + g2.won + ')', g2.lives === 1 && g2.heartsShown === 1 && /avec 2 erreurs/.test(g2.end) && g2.won === 50);
const g1 = await play(1, 'une');
ok('1 erreur : 50 PK (' + g1.won + ')', g1.won === 50);
const g3 = await play(3, 'trois');
ok('3ᵉ erreur : « Partie terminée », 0 PK (' + g3.won + ')', g3.lives === 0 && /Partie terminée/.test(g3.end) && /\+0 PK/.test(g3.end) && g3.won === 0);
await page.screenshot({ path: shot('skill-eclair-over.png') });

// 3. Superbooster : au moins 1 booster chaque jour pendant 5 jours, puis 300 PK ; un jour manqué remet la série à zéro.
const boost = page.locator('section[aria-label="Booster PK"]');
const openB = async () => { await page.evaluate(() => { const c = window.__pkm; c.setState({ games: Object.assign({}, c.st().games, { boosterAt: '', bPhase: 'idle' }) }); }); await page.waitForTimeout(200);
  await boost.locator('button.pkm-gm-go').click(); await page.waitForTimeout(3600); };
// Jour de Paris décalé de k jours (k = -1 : hier).
const parisDay = k => page.evaluate(k => new Date(Date.now() + k * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), k);
const yesterday = async () => { const y = await parisDay(-1); await page.evaluate(y => window.__pkm.setState({ bDay: y }), y); await page.waitForTimeout(150); };
await page.evaluate(() => window.__pkm.setState({ bRun: 0, bDay: '' })); await page.waitForTimeout(200);
const bt0 = (await boost.innerText()).replace(/\s+/g, ' ').replace(/[\u202f\u00a0]/g, ' ');
ok('Booster PK : « Gain : 100 PK à chaque ouverture » seul, puis la règle du Superbooster', /Gain : 100 PK à chaque ouverture/.test(bt0) && !/2XP|Gain fixe/.test(bt0)
  && /Ouvre au moins 1 booster chaque jour pendant 5 j pour avoir un Superbooster \(300 PK\)/.test(bt0) && /0 \/ 5 j/.test(bt0) && (await boost.locator('.pkm-sk-dot').count()) === 5);
const gains = [];
for (let k = 0; k < 5; k++) { if (k) await yesterday(); await openB(); gains.push(await page.evaluate(() => window.__pkm.st().games.hist[0].pk)); }
ok('5 jours d’affilée : 100 PK chaque jour (' + gains.join(', ') + '), série 5 / 5', gains.join() === '100,100,100,100,100' && await page.evaluate(() => window.__pkm.st().bRun === 5));
ok('5 jours faits : une coche verte en haut à droite de J1 à J5', (await boost.locator('.pkm-sk-dot').evaluateAll(ds => ds.filter(d => getComputedStyle(d, '::after').backgroundColor === 'rgb(34, 179, 94)').length)) === 5);
await page.evaluate(() => { const c = window.__pkm; c.setState({ games: Object.assign({}, c.st().games, { boosterAt: '', bPhase: 'idle' }) }); }); await page.waitForTimeout(250);
ok('Superbooster prêt : booster arc-en-ciel « SUPERBOOSTER », bouton « Ouvrir mon Superbooster »', (await boost.locator('.pkm-gm-super').count()) === 1 && /SUPERBOOSTER/.test(await boost.innerText()) && /Ouvrir mon Superbooster/.test(await boost.innerText()));
await boost.screenshot({ path: shot('skill-superbooster.png') });
// Ouverture (2026-12-30, porteur) : couleurs argentées gardées pendant l'animation, puis pluie de confettis et feu d'artifice.
await boost.locator('button.pkm-gm-go').click(); const supFx = [];
for (let k = 0; k < 32; k++) { supFx.push(await page.evaluate(() => { const p = document.querySelector('section[aria-label="Booster PK"] .pkm-gm-body'); return { pack: p ? !!p.closest('.pkm-gm-super') : null, conf: document.querySelectorAll('.pkm-party-c').length, fw: document.querySelectorAll('.pkm-fw').length }; })); if (k === 9) await page.screenshot({ path: shot('skill-super-ouvre.png') }); if (k === 27) await page.screenshot({ path: shot('skill-super-confettis.png') }); await page.waitForTimeout(90); }
ok('ouverture du Superbooster : argenté du début à la fin (' + supFx.filter(x => x.pack !== null).length + ' images)', supFx.some(x => x.pack) && supFx.every(x => x.pack !== false));
ok('ouverture du Superbooster : confettis et feu d’artifice d’un achat direct', Math.max(...supFx.map(x => x.conf)) >= 110 && Math.max(...supFx.map(x => x.fw)) === 6);
await page.waitForTimeout(1500);
ok('Superbooster : 300 PK, « Superbooster », série repartie à 0', (await page.evaluate(() => window.__pkm.st().games.hist[0].pk)) === 300 && /Superbooster/.test(await boost.innerText()) && await page.evaluate(() => window.__pkm.st().bRun === 0));
await openB();
ok('même jour que le Superbooster : 100 PK, série toujours à 0', (await page.evaluate(() => window.__pkm.st().games.hist[0].pk)) === 100 && await page.evaluate(() => window.__pkm.st().bRun === 0));
await yesterday(); await openB();
ok('lendemain : série 1 / 5 j', await page.evaluate(() => window.__pkm.st().bRun === 1) && /1 \/ 5 j/.test(await boost.innerText()));
ok('1 jour fait : coche verte sur J1 seulement', (await boost.locator('.pkm-sk-dot').evaluateAll(ds => ds.map(d => getComputedStyle(d, '::after').backgroundColor === 'rgb(34, 179, 94)').join())) === 'true,false,false,false,false');
await openB();
ok('2ᵉ booster du même jour : série toujours 1 / 5 j', await page.evaluate(() => window.__pkm.st().bRun === 1));
await boost.screenshot({ path: shot('skill-booster-run.png') });
// Un jour manqué : série affichée à 0, puis repartie à 1.
const twoAgo = await parisDay(-2);
await page.evaluate(d => window.__pkm.setState({ bRun: 3, bDay: d }), twoAgo); await page.waitForTimeout(200);
ok('un jour manqué : série affichée à 0 / 5 j', /0 \/ 5 j/.test(await boost.innerText()));
await openB();
ok('après un jour manqué : 100 PK, série 1 / 5 j', (await page.evaluate(() => window.__pkm.st().games.hist[0].pk)) === 100 && await page.evaluate(() => window.__pkm.st().bRun === 1));
// Un Superbooster gagné reste acquis.
await page.evaluate(d => { const c = window.__pkm; c.setState({ bRun: 5, bDay: d, games: Object.assign({}, c.st().games, { boosterAt: '', bPhase: 'idle' }) }); }, twoAgo); await page.waitForTimeout(200);
ok('Superbooster gardé après un jour manqué', (await boost.locator('.pkm-gm-super').count()) === 1);
await openB();
ok('Superbooster gardé : 300 PK', (await page.evaluate(() => window.__pkm.st().games.hist[0].pk)) === 300);
// PA du jour : plus de super booster.
await page.evaluate(() => { const c = window.__pkm, y = new Date(Date.now() - 86400000); const d = new Date(y.getTime() - y.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  c.setState({ paDay: d, paRun: 4, paStreak: 4 }); });
await page.waitForTimeout(200);
await page.evaluate(() => window.__pkm.paClaim()); await page.waitForTimeout(4500);
ok('5ᵉ jour d’affilée de PA : PA seulement, plus de super booster', await page.evaluate(() => window.__pkm.st().paRun === 5 && window.__pkm.st().superN === undefined));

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
