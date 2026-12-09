// 2026-12-09 (porteur, refus d'Apple pour « jeux de hasard ») : jeux à PK sans hasard, joués sur l'appareil (sans
// serveur) : Cartes éclair (6 paires, 3 chances, 150 / 50 / 0 PK), série de boosters (300 PK au 6ᵉ d'affilée), Safari éclair sans perte.
import { withFonts, launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await withFonts(ctx);
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
const pkOf = () => page.evaluate(() => Number(window.__pkm.st().pk) || 0);

await page.goto(E2E + '/?start=market&debug', { waitUntil: 'load' });
await page.waitForTimeout(3500); // catalogue des cartes chargé

// Cartes éclair (à la place de pile ou face) : 12 cartes montrées 5 s, 6 paires, 3 chances ; 150 PK sans erreur,
// 50 PK avec 1 ou 2 erreurs, 0 PK à la 3ᵉ erreur (partie arrêtée).
ok('« Plus ou moins cher ? » retiré', (await page.locator('section[aria-label="Plus ou moins cher ?"]').count()) === 0 && !/Plus ou moins cher/.test(await page.locator('#app main').innerText()));
const memo = page.locator('section[aria-label="Cartes éclair"]');
ok('Cartes éclair : 150 PK sans erreur, 50 PK avec 1 ou 2 erreurs, délai de la pièce', /150 PK sans aucune erreur/.test(await memo.innerText()) && /50 PK avec 1 ou 2 erreurs/.test(await memo.innerText()) && /1 partie toutes les 4 h/.test(await memo.innerText()));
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
  await page.waitForTimeout(3600);
  const stillUp = await page.locator('.pkm-sk .pkm-mm-c.pkm-mm-up').count();
  await page.waitForTimeout(1700);
  const hidden = await page.locator('.pkm-sk .pkm-mm-c.pkm-mm-up').count();
  const srcs = await page.evaluate(() => [...document.querySelectorAll('.pkm-sk .pkm-mm-c .pkm-mm-face img')].map(i => i.getAttribute('data-id')));
  const pairs = {}; srcs.forEach((x, i) => { (pairs[x] = pairs[x] || []).push(i); });
  const P = Object.values(pairs);
  const click = async i => page.locator('.pkm-sk .pkm-mm-c').nth(i).evaluate(e => e.click());
  for (let k = 0; k < miss; k++) { await click(P[0][0]); await click(P[1][0]); await page.waitForTimeout(1150); }
  const lives = await page.locator('.pkm-sk .pkm-mm-life:not(.pkm-mm-life-off)').count();
  if (miss < 3) for (const [a, b] of P) { await click(a); await click(b); await page.waitForTimeout(120); }
  if (label === 'parfait') await page.screenshot({ path: shot('skill-eclair-play.png') });
  await page.waitForTimeout(1500);
  const end = await page.locator('.pkm-sk').innerText();
  await page.locator('.pkm-sk .pkm-sk-go').click(); await page.waitForTimeout(3800);
  return { brief, shown, w, stillUp, hidden, pairs: P, lives, end, won: (await pkOf()) - p0 };
};
const g0 = await play(0, 'parfait');
ok('consigne : 3 chances, 150 / 50 / 0 PK, aucun hasard', /3 chances/.test(g0.brief) && /150PKsansaucuneerreur/.test(g0.brief.replace(/\s+/g, '')) && /Aucun hasard dans le gain/.test(g0.brief));
ok('12 cartes montrées 5 s (encore visibles à 3,9 s, retournées à 5,6 s)', g0.shown === 12 && g0.stillUp === 12 && g0.hidden === 0);
ok('6 paires de cartes différentes', g0.pairs.length === 6 && g0.pairs.every(a => a.length === 2));
ok('cartes agrandies : 3 colonnes (' + Math.round(g0.w) + ' px de large)', g0.w > 110);
ok('sans erreur : « Parfait ! », 150 PK crédités (' + g0.won + ')', /Parfait/.test(g0.end) && /sans aucune erreur/.test(g0.end) && g0.won === 150);
ok('délai de la pièce ensuite (coinAt)', /Tu dois attendre/.test(await memo.innerText()) && await page.evaluate(() => !!window.__pkm.st().games.coinAt));
const g2 = await play(2, 'deux');
ok('2 erreurs : 1 chance restante, 50 PK (' + g2.won + ')', g2.lives === 1 && /avec 2 erreurs/.test(g2.end) && g2.won === 50);
const g1 = await play(1, 'une');
ok('1 erreur : 50 PK (' + g1.won + ')', g1.won === 50);
const g3 = await play(3, 'trois');
ok('3ᵉ erreur : « Partie terminée », 0 PK (' + g3.won + ')', g3.lives === 0 && /Partie terminée/.test(g3.end) && /\+0 PK/.test(g3.end) && g3.won === 0);
await page.screenshot({ path: shot('skill-eclair-over.png') });

// 3. Série de boosters : 5 d'affilée, le 6ᵉ à 300 PK ; coupée seulement après plus de 24 h sans connexion.
const boost = page.locator('section[aria-label="Booster PK"]');
const openB = async () => { await page.evaluate(() => { const c = window.__pkm; c.setState({ games: Object.assign({}, c.st().games, { boosterAt: '', bPhase: 'idle' }) }); }); await page.waitForTimeout(200);
  await boost.locator('button:has-text("Ouvrir mon booster")').click(); await page.waitForTimeout(3600); };
await page.evaluate(() => window.__pkm.setState({ bRun: 0, bSeen: Date.now() })); await page.waitForTimeout(200);
ok('série : « Encore 5 boosters d’affilée, puis le suivant rapporte 300 PK », 0 / 5', /Encore 5 boosters d’affilée, puis le suivant rapporte 300\s?PK/.test(await boost.innerText()) && /0 \/ 5/.test(await boost.innerText()));
const gains = [];
for (let k = 0; k < 6; k++) { await openB(); gains.push(await page.evaluate(() => window.__pkm.st().games.hist[0].pk)); }
ok('série : 5 × 100 PK puis 300 PK au 6ᵉ (' + gains.join(', ') + ')', gains.join() === '100,100,100,100,100,300');
ok('série : repartie à 0 après le 6ᵉ', await page.evaluate(() => window.__pkm.st().bRun === 0));
await page.evaluate(() => window.__pkm.setState({ bRun: 5, bSeen: Date.now() })); await page.waitForTimeout(200);
ok('série à 5 : « Ton prochain booster rapporte 300 PK ! », 6ᵉ case allumée', /Ton prochain booster rapporte 300\s?PK/.test(await boost.innerText()) && (await boost.locator('.pkm-sk-dot-next').count()) === 1);
await boost.screenshot({ path: shot('skill-booster-run.png') });
// 20 h sans connexion : la série continue ; 25 h : elle repart à zéro.
await page.evaluate(() => window.__pkm.setState({ bRun: 3, bSeen: Date.now() - 20 * 3600000 })); await page.waitForTimeout(200);
ok('20 h sans connexion : série gardée (3 / 5)', /3 \/ 5/.test(await boost.innerText()));
await page.evaluate(() => window.__pkm.setState({ bRun: 3, bSeen: Date.now() - 25 * 3600000 })); await page.waitForTimeout(200);
ok('25 h sans connexion : série affichée à 0 / 5', /0 \/ 5/.test(await boost.innerText()));
await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(200);
ok('retour dans l’app après 25 h : série remise à zéro et connexion notée', await page.evaluate(() => window.__pkm.st().bRun === 0 && Date.now() - window.__pkm.st().bSeen < 5000));
await openB();
ok('après 25 h : le booster rapporte 100 PK (série 1 / 5)', (await page.evaluate(() => window.__pkm.st().games.hist[0].pk)) === 100 && await page.evaluate(() => window.__pkm.st().bRun === 1));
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
