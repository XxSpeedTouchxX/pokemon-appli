import { launch, BASE as E2E, shot } from './helpers.mjs';
// Courbe « Valeur de toute ma collection » lue au doigt (2026-12-04, porteur : « toucher le graphique n'importe où et
// avoir une valeur sur la courbe où l'utilisateur appuie ») : bulle valeur · date au jour le plus proche du doigt.
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
await page.goto(E2E + '/?today=2026-10-04', { waitUntil: 'load' }); await page.waitForTimeout(2500);
const V = page.locator('section[aria-label="Valeur de ma collection"]'), box = V.locator('.pkm-hv-box');
await box.scrollIntoViewIfNeeded();
const B = await box.boundingBox();
ok('cadre de la courbe touchable (' + Math.round(B.width) + ' × ' + Math.round(B.height) + ')', B.width > 150 && B.height === 84);
ok('défilement vertical gardé sur la courbe', (await box.evaluate(e => getComputedStyle(e).touchAction)) === 'pan-y');
const tip = V.locator('.pkm-hv-scrub .pkm-fh-tip');
const read = async fx => {
  const x = B.x + B.width * fx, y = B.y + B.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(80);
  const t = { v: await tip.locator('b').innerText(), d: await tip.locator('small').innerText(), on: await V.locator('.pkm-hv-scrub').evaluate(e => e.classList.contains('pkm-fh-on')), r: await tip.boundingBox() };
  return t;
};
// Période 1 mois (par défaut).
const right = await read(0.99);
ok('bord droit : « ' + right.v + ' · ' + right.d + ' »', right.on && /€/.test(right.v) && right.d === 'Aujourd’hui');
await page.mouse.move(B.x + B.width * 0.005, B.y + 40);
await page.waitForTimeout(80);
const left = { v: await tip.locator('b').innerText(), d: await tip.locator('small').innerText() };
ok('glisser vers la gauche : la bulle suit (« ' + left.v + ' · ' + left.d + ' »)', /^\d\d\/\d\d\/\d\d$/.test(left.d) && left.d === '04/09/26');
await page.mouse.move(B.x + B.width * 0.5, B.y + 40); await page.waitForTimeout(80);
const mid = await tip.locator('small').innerText();
ok('milieu de la courbe : il y a 15 jours (' + mid + ')', mid === '19/09/26');
const tb = await tip.boundingBox(), cb = await V.boundingBox();
ok('bulle dans la rubrique', tb.x >= cb.x - 1 && tb.x + tb.width <= cb.x + cb.width + 1 && tb.y >= cb.y);
await V.screenshot({ path: shot('home-courbe-doigt.png') });
// Le point se pose sur la courbe : même hauteur que le tracé au bord droit.
await page.mouse.move(B.x + B.width * 0.999, B.y + 40); await page.waitForTimeout(80);
const dotY = await V.locator('.pkm-fh-cdot').evaluate(e => e.getBoundingClientRect().top + 6);
const lineY = await V.locator('.pkm-hv-line').evaluate(p => { const L = p.getTotalLength(), q = p.getPointAtLength(L), s = p.ownerSVGElement, m = s.getScreenCTM(); return q.y * m.d + m.f; });
ok('point posé sur la courbe (écart ' + Math.abs(dotY - lineY).toFixed(1) + ' px)', Math.abs(dotY - lineY) < 2.5);
await page.mouse.up();
await page.waitForTimeout(1900);
ok('bulle effacée 1,6 s après avoir levé le doigt', !(await V.locator('.pkm-hv-scrub').evaluate(e => e.classList.contains('pkm-fh-on'))));
// Autre période : Aujourd'hui → hier et aujourd'hui seulement.
await V.locator('[aria-label="Période de la courbe"] button').nth(0).click(); await page.waitForTimeout(700);
const r0 = await read(0.05); await page.mouse.up();
ok('période « Aujourd’hui » : début = « ' + r0.d + ' »', r0.d === 'Hier');
// Au toucher (doigt), la bulle apparaît aussi.
await page.waitForTimeout(1900);
await box.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 7, clientX: B.x + B.width * 0.9, clientY: B.y + 40, bubbles: true }); await page.waitForTimeout(120);
ok('toucher au doigt : bulle affichée', await V.locator('.pkm-hv-scrub').evaluate(e => e.classList.contains('pkm-fh-on')));
ok('aucune erreur de page' + (errors.length ? ' : ' + errors.join(' | ') : ''), !errors.length);
await browser.close();
console.log(res.join('\n'));
process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
