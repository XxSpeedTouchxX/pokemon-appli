// Carte en grand (2027-01-01, porteur) : très grande depuis le classeur comme depuis une série, qualité doublée sur le
// téléphone (hd.js), glissement d'une carte à l'autre, retour au visuel d'origine si le traitement échoue.
import { readFileSync } from 'node:fs';
import { launch, BASE, shot, ROOT } from './helpers.mjs';
const res = [], ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), errors = [], DIR = ROOT + 'tools/web/e2e/files/';
const b = await launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const Z = '#pkm-zoom', IDS = ['sv08-238', 'neo1-9'];
const open = async (q = '') => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap/, r => r.abort());
  await ctx.route(/scrydex\.com|tcgdex\.net|pokemontcg/, r => r.fulfill({ contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' }, body: readFileSync(DIR + (/neo1\/9/.test(r.request().url()) ? 'hd-neo1-9.webp' : 'hd-sv08-238.webp')) }));
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
  await p.goto(BASE + '/?start=home&debug' + q, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__pkm && window.__pkm.catalog().some(c => c.tcg), null, { timeout: 30000 }).catch(() => {});
  return p;
};
const size = p => p.evaluate(() => { const i = document.querySelector('#pkm-zoom img'), r = i.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), nw: i.naturalWidth, src: i.currentSrc.slice(0, 60) }; });
const zoom = (p, nav) => p.evaluate(([ids, n]) => { const a = window.__pkm; a.fiOpen(ids[0], n ? { from: 'binder', lang: 'FR', nav: { list: ids.map(id => ({ id, lang: 'FR' })), i: 0 } } : {}); a.setState({ fiZoom: true }); }, [IDS, nav]);
const hd = p => p.waitForFunction(() => { const i = document.querySelector('#pkm-zoom img'); return i && i.currentSrc.startsWith('blob:') && i.naturalWidth === 1200; }, null, { timeout: 20000 }).then(() => true, () => false);

const p = await open();
await zoom(p, false); await p.waitForSelector(Z + ' img'); await p.waitForTimeout(400);
const s0 = await size(p);
ok('depuis une série : visuel d’origine affiché tout de suite (' + s0.nw + ' px)', s0.nw > 0);
ok('puis version nette, 1200 px', await hd(p));
const s1 = await size(p); await p.screenshot({ path: shot('hdzoom-serie.png') });
ok('taille à l’écran inchangée par le remplacement (' + s0.w + ' → ' + s1.w + ' px)', Math.abs(s0.w - s1.w) <= 1 && s1.w >= 360);
await p.evaluate(() => window.__pkm.fiClose()); await p.waitForTimeout(300);
await zoom(p, true); await p.waitForSelector(Z + ' img'); await hd(p);
const s2 = await size(p); await p.screenshot({ path: shot('hdzoom-classeur.png') });
ok('depuis le classeur : aussi grande que depuis une série (' + s2.w + ' px)', Math.abs(s2.w - s1.w) <= 1);
ok('flèches et « 1 / 2 » sous la carte', await p.evaluate(() => { const i = document.querySelector('#pkm-zoom img').getBoundingClientRect(), n = [...document.querySelectorAll('#pkm-zoom .pkm-zoom-nav')]; return n.length === 2 && n.every(x => x.getBoundingClientRect().top >= i.bottom) && /1 \/ 2/.test(document.querySelector('.pkm-zoom-pos').textContent); }));
const swipe = dx => p.evaluate(async d => {
  const el = document.querySelector('#pkm-zoom img'), r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  const t = X => new Touch({ identifier: 1, target: el, clientX: X, clientY: y });
  const f = (n, X) => el.dispatchEvent(new TouchEvent(n, { bubbles: true, cancelable: true, touches: n === 'touchend' ? [] : [t(X)], changedTouches: [t(X)] }));
  f('touchstart', x); for (let i = 1; i <= 6; i++) { f('touchmove', x + d * i / 6); await new Promise(q => setTimeout(q, 16)); } f('touchend', x + d);
}, dx);
await p.waitForTimeout(1500); await swipe(-140); await p.waitForTimeout(700);
ok('glisser vers la gauche : carte suivante (« 2 / 2 »)', /2 \/ 2/.test(await p.locator(Z + ' .pkm-zoom-pos').innerText()));
ok('carte suivante nette elle aussi', await hd(p));
const s3 = await size(p); await p.screenshot({ path: shot('hdzoom-suivante.png') });
await swipe(140); await p.waitForTimeout(700);
ok('glisser vers la droite : carte précédente', /1 \/ 2/.test(await p.locator(Z + ' .pkm-zoom-pos').innerText()) && (await size(p)).src !== s3.src);
await p.waitForTimeout(500);
// Zoom en cours gardé quand la version nette arrive : même image pour l'app.
const q = await open('&hd=0'); await zoom(q, true); await q.waitForSelector(Z + ' img'); await q.waitForTimeout(1200);
ok('sans traitement (?hd=0) : visuel d’origine', /^https:/.test((await size(q)).src));
ok('aucune erreur JavaScript ' + errors.slice(0, 2).join(' | '), !errors.length);
await b.close(); console.log(res.join('\n')); process.exit(res.some(r => r[0] === '✗') ? 1 : 0);
