// Carte agrandie : zoom au doigt (2026-12-12, porteur : « recliquer dessus pour avoir le visuel entier de la carte et
// pouvoir bien zoomer dessus », « la meilleure qualité possible »). Depuis le classeur et depuis une série : pincer à
// deux doigts (1 à 6 fois), déplacer la carte zoomée, toucher deux fois (×2,5 puis retour), un toucher ne ferme plus
// la carte, le fond ou la croix la ferment ; visuel en haute qualité (high.png de TCGdex).
import { withFonts, withDemoCards, launch, BASE as E2E, shot } from './helpers.mjs';
const BASE = E2E + '/?today=2026-10-04&debug&hd=0';
const SEC = 'section[aria-label="Mon classeur"]', PANEL = SEC + ' [role="tabpanel"]', TILE = PANEL + ' button[aria-label$="Ouvrir la fiche"]';
const FI = 'section.pkm-fi[role="dialog"]', Z = '#pkm-zoom';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await withFonts(ctx); await ctx.unroute(/openfreemap|tcgdex|pokemontcg/); await ctx.route(/openfreemap|pokemontcg/, r => r.abort()); await withDemoCards(ctx);
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(2500);
const scale = () => page.evaluate(() => { const t = getComputedStyle(document.querySelector('#pkm-zoom img')).transform; if (!t || t === 'none') return 1; const m = t.match(/matrix\(([^,]+),\s*([^,]+)/); return m ? Math.hypot(+m[1], +m[2]) : 1; });
const pos = () => page.locator(Z + ' .pkm-zoom-pos').innerText().catch(() => '');
// Gestes simulés sur la carte agrandie.
const pinch = (d0, d1) => page.evaluate(([d0, d1]) => {
  const el = document.querySelector('#pkm-zoom img'), b = el.getBoundingClientRect(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  const tt = d => [new Touch({ identifier: 1, target: el, clientX: cx - d / 2, clientY: cy }), new Touch({ identifier: 2, target: el, clientX: cx + d / 2, clientY: cy })];
  const fire = (type, ts, ch) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: ts, changedTouches: ch }));
  fire('touchstart', tt(d0), tt(d0));
  for (let k = 1; k <= 8; k++) fire('touchmove', tt(d0 + (d1 - d0) * k / 8), tt(d0 + (d1 - d0) * k / 8));
  fire('touchend', [], tt(d1));
}, [d0, d1]);
const drag = (dx, dy) => page.evaluate(([dx, dy]) => {
  const el = document.querySelector('#pkm-zoom img'), b = el.parentElement.getBoundingClientRect(), x0 = b.x + b.width / 2, y0 = b.y + b.height / 2;
  const t = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
  const fire = (type, x, y) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t(x, y)], changedTouches: [t(x, y)] }));
  fire('touchstart', x0, y0); for (let k = 1; k <= 6; k++) fire('touchmove', x0 + dx * k / 6, y0 + dy * k / 6); fire('touchend', x0 + dx, y0 + dy);
}, [dx, dy]);
// Deux touchers à 80 ms, envoyés depuis la page : l'écart ne dépend pas de la vitesse de la machine.
const twice = () => page.evaluate(async () => { const el = document.querySelector('#pkm-zoom img'), b = el.parentElement.getBoundingClientRect(), o = { bubbles: true, cancelable: true, clientX: b.x + b.width / 2, clientY: b.y + b.height / 2 }; el.dispatchEvent(new MouseEvent('click', o)); await new Promise(r => setTimeout(r, 80)); el.dispatchEvent(new MouseEvent('click', o)); });
const translate = () => page.evaluate(() => { const t = getComputedStyle(document.querySelector('#pkm-zoom img')).transform; const m = t.match(/matrix\(([^)]+)\)/); return m ? m[1].split(',').slice(4).map(Number) : [0, 0]; });
// 1. Classeur : 2ᵉ carte, fiche, appui sur le visuel.
await page.locator(SEC).scrollIntoViewIfNeeded();
await page.locator(TILE).nth(1).tap(); await page.waitForTimeout(900);
await page.locator(FI + ' button.pkm-fi-visual').tap(); await page.waitForTimeout(600);
ok('carte agrandie ouverte depuis le classeur', await page.locator(Z).isVisible());
const src = await page.locator(Z + ' img').getAttribute('src');
ok('visuel en haute qualité (' + (src || '').split('/').slice(-1)[0] + ')', /high\.(png|webp)$|\/img\/(local|fix|c30)\//.test(src || ''));
ok('aide « Pince à deux doigts ou touche deux fois la carte pour zoomer »', /Pince à deux doigts ou touche deux fois/.test(await page.locator(Z + ' .pkm-zoom-hint').innerText().catch(() => '')));
const p0 = await pos();
await pinch(60, 220); await page.waitForTimeout(400);
const s1 = await scale();
ok('pincer à deux doigts : carte zoomée (× ' + s1.toFixed(2) + ')', s1 > 3 && s1 <= 6.01);
ok('le pincement ne change pas de carte (' + p0 + ')', (await pos()) === p0);
await pinch(40, 400); await page.waitForTimeout(400);
ok('zoom plafonné à × 6 (× ' + (await scale()).toFixed(2) + ')', (await scale()) <= 6.01);
await pinch(400, 40); await page.waitForTimeout(500);
const s2 = await scale();
await pinch(60, 150); await page.waitForTimeout(400);
const tr0 = await translate();
await drag(-80, -60); await page.waitForTimeout(400);
const tr1 = await translate();
ok('carte zoomée déplacée au doigt (' + tr0.map(v => v.toFixed(0)).join(',') + ' → ' + tr1.map(v => v.toFixed(0)).join(',') + ')', tr1[0] < tr0[0] && tr1[1] < tr0[1]);
ok('déplacer la carte zoomée ne change pas de carte', (await pos()) === p0);
await page.locator(Z + ' img').tap(); await page.waitForTimeout(500);
ok('un seul toucher ne ferme plus la carte', await page.locator(Z).isVisible());
// Toucher deux fois : retour à la taille normale, puis zoom × 2,5.
await twice(); await page.waitForTimeout(500);
ok('toucher deux fois une carte zoomée : retour à la taille normale (× ' + (await scale()).toFixed(2) + ')', (await scale()) < 1.01);
await page.waitForTimeout(400);
await twice(); await page.waitForTimeout(500);
ok('toucher deux fois : zoom × 2,5 (× ' + (await scale()).toFixed(2) + ')', Math.abs((await scale()) - 2.5) < 0.05);
await page.screenshot({ path: shot('zoompinch-zoome.png') });
await twice(); await page.waitForTimeout(500);
ok('pincement refermé sous × 1 : carte revenue à sa taille', s2 < 1.01);
// À taille normale, le glissement change toujours de carte.
await drag(-140, 0); await page.waitForTimeout(800);
ok('taille normale : glisser change toujours de carte (' + p0 + ' → ' + await pos() + ')', (await pos()) !== p0);
// Le fond ferme la carte agrandie.
await page.evaluate(() => { const d = document.querySelector('#pkm-zoom img').parentElement; d.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); await page.waitForTimeout(500);
ok('un toucher sur le fond ferme la carte agrandie', !(await page.locator(Z).isVisible().catch(() => false)));
// 2. Depuis une série (fiche ouverte hors du classeur) : même zoom, sans flèches.
await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(2500);
const id = await page.evaluate(() => { const st = window.__pkm.st(); const l = (st.purchases || []).flatMap(p => p.lines || []).map(x => x.pid).filter(Boolean); return l[l.length - 1]; });
await page.evaluate(id => window.__pkm.fiOpen(id, { from: 'set' }), id); await page.waitForTimeout(900);
await page.locator(FI + ' button.pkm-fi-visual').tap(); await page.waitForTimeout(600);
ok('série : carte agrandie sans flèches', (await page.locator(Z).isVisible()) && (await page.locator(Z + ' button.pkm-zoom-nav').count()) === 0);
await pinch(60, 200); await page.waitForTimeout(400);
ok('série : pincer zoome aussi (× ' + (await scale()).toFixed(2) + ')', (await scale()) > 2.5);
await page.locator(Z + ' button[aria-label="Fermer"]').tap(); await page.waitForTimeout(500);
ok('la croix ferme la carte agrandie', !(await page.locator(Z).isVisible().catch(() => false)));
ok('aucune erreur de page', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log(errors.join('\n'));
await browser.close();
process.exit(res.some(r => r.startsWith('✗')) ? 1 : 0);
