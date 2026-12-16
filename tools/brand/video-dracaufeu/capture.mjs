// Vidéo « Ton vieux Dracaufeu vaut combien ? » (2026-12-16, porteur) : captures nettes de l'app (classeur rempli de
// cartes du Set de Base, dont les visuels sont copiés sur dropicards.fr), reprises ensuite par make_video.mjs.
// Usage : app servie en local (E2E_BASE), puis node tools/brand/video-dracaufeu/capture.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch, withFonts } from '../../web/e2e/helpers.mjs';
const BASE = process.env.E2E_BASE || 'http://localhost:8771';
const OUT = fileURLToPath(new URL('./shots/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const CARDS = ['base1-4', 'base1-2', 'base1-15', 'base1-10', 'base1-16', 'base1-7', 'base1-6', 'base1-13', 'base1-8', 'base1-58', 'base1-14', 'base1-12'];
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await withFonts(ctx);
const page = await ctx.newPage();
await page.goto(BASE + '/?debug&today=2026-12-15', { waitUntil: 'load' }); await page.waitForTimeout(2500);
await page.evaluate(cards => {
  const k = 'pkm-collection-v1', d = JSON.parse(localStorage.getItem(k) || '{}');
  d.onb = 0; d.tuto = 'done'; d.trainer = Object.assign({}, d.trainer || {}, { name: 'Sacha' });
  d.purchases = cards.map((pid, i) => ({ id: 'v' + i, date: '2026-10-' + String(3 + i).padStart(2, '0'), lines: [{ pid: pid, qty: 1, cond: 'NM', lang: 'fr' }], total: 0, where: 'Classeur', by: 'toi' }));
  localStorage.setItem(k, JSON.stringify(d));
}, CARDS);
await page.goto(BASE + '/?debug&today=2026-12-15', { waitUntil: 'load' }); await page.waitForTimeout(4000);
const snap = async n => { await page.waitForTimeout(900); await page.screenshot({ path: OUT + n + '.png' }); };
await snap('home');
const cl = page.locator('section[aria-label="Mon classeur"]');
await cl.scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -90)); await snap('classeur');
await page.evaluate(() => window.__pkm.fiOpen('base1-4', { from: 'set' })); await page.waitForTimeout(1500);
const price = await page.locator('section.pkm-fi[role="dialog"]').innerText();
writeFileSync(OUT + 'fiche.txt', price);
await snap('fiche');
await page.evaluate(() => window.__pkm.fiClose());
for (const [scr, n] of [['games', 'jeux'], ['coin', 'coin'], ['series', 'series']]) {
  await page.evaluate(s => window.__pkm.setState({ screen: s, stack: [] }), scr); await page.evaluate(() => window.scrollTo(0, 0)); await snap(n);
}
await browser.close();
