// Page d'un grade (2026-12-10, porteur) : glisser au doigt vers la gauche = grade suivant, vers la droite = grade
// précédent, depuis le haut de la page (pas seulement les boutons du bas). Un geste vertical fait défiler, sans changer.
process.env.E2E_GRADE = '3';
const { launch, BASE: E2E } = await import('./helpers.mjs');
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?start=home&debug', { waitUntil: 'load' }); await page.waitForTimeout(1500);
await page.evaluate(() => window.__pkm.push('grade', { gradeIx: 2 })); await page.waitForTimeout(900);
const ix = () => page.evaluate(() => Number(window.__pkm.st().gradeIx));
const name = () => page.evaluate(() => window.__pkm.renderVals().gr.name);
// Glisser de (x0, y0) à (x1, y1) en plusieurs étapes, sur le haut de la page (emblème du grade).
const swipe = (x0, y0, x1, y1) => page.evaluate(([x0, y0, x1, y1]) => {
  const app = document.getElementById('app'), tgt = document.elementFromPoint(x0, y0) || app;
  const mk = (x, y) => new Touch({ identifier: 1, target: tgt, clientX: x, clientY: y });
  const fire = (type, t) => tgt.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: t ? [t] : [], changedTouches: [t || mk(x1, y1)] }));
  fire('touchstart', mk(x0, y0));
  for (let k = 1; k <= 8; k++) fire('touchmove', mk(x0 + (x1 - x0) * k / 8, y0 + (y1 - y0) * k / 8));
  fire('touchend', null);
}, [x0, y0, x1, y1]);
const n0 = await name();
ok('départ : page du grade ' + n0 + ' (n° 3)', await ix() === 2);
await swipe(320, 180, 120, 186); await page.waitForTimeout(800);
const n1 = await name();
ok('glisser à gauche en haut de la page : grade suivant (' + n1 + ')', await ix() === 3 && n1 !== n0);
await swipe(80, 180, 300, 176); await page.waitForTimeout(800);
ok('glisser à droite : retour au grade précédent (' + await name() + ')', await ix() === 2);
await swipe(80, 180, 300, 176); await page.waitForTimeout(800);
ok('encore à droite : grade d’avant (n° 2)', await ix() === 1);
await swipe(200, 500, 210, 250); await page.waitForTimeout(600);
ok('geste vertical : pas de changement de grade', await ix() === 1);
await swipe(220, 180, 200, 180); await page.waitForTimeout(600);
ok('petit glissement (20 px) : pas de changement', await ix() === 1);
await swipe(80, 180, 300, 180); await page.waitForTimeout(800);
await swipe(80, 180, 300, 180); await page.waitForTimeout(800);
ok('premier grade : rien avant (reste sur Recrue)', await ix() === 0);
await page.evaluate(() => window.__pkm.push('grade', { gradeIx: 5 })); await page.waitForTimeout(900);
await swipe(320, 180, 100, 180); await page.waitForTimeout(800);
ok('dernier grade : rien après', await ix() === 5);
const tr = await page.evaluate(() => { const m = document.querySelector('main'); return m ? m.style.transform : ''; });
ok('page remise en place après le geste', !tr || tr === 'none' || tr === '');
ok('aucune erreur JavaScript (' + errors.length + ')', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log(errors.join('\n'));
await browser.close();
process.exit(res.some(r => r.startsWith('✗')) ? 1 : 0);
