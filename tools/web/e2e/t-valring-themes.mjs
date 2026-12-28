// L'anneau de la valeur reste lisible sur tous les fonds de l'app (2026-12-28, porteur) : contraste mesuré sur l'image.
import { launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch(), res = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
const T = [['sombre', 'look=dark', ''], ['clair', 'look=day', ''], ['original', 'look=original', ''], ['kyogre', 'look=dark', 'sea'], ['groudon', 'look=dark', 'lava'], ['rayquaza', 'look=dark', 'storm'], ['ancien', 'theme=classic', '']];
await Promise.all([0, 1, 2].map(async w => { for (const [name, q, comp] of T.filter((_, i) => i % 3 === w)) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(E2E + '/?today=2026-12-28&start=home&debug&' + q, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pkm && window.__pkm.catalog, null, { timeout: 30000 });
  await page.evaluate(c => window.__pkm.setState(Object.assign({ onb: 0, tuto: 'done', tutoStep: -2 }, c ? { buddy: { sea: 382, lava: 383, storm: 384 }[c] } : {})), comp);
  await page.evaluate(() => { const k = window.__pkm; const b = k.compute; k.compute = function (s) { const c = b.call(this, s); return Object.assign({}, c, { stock: new Proxy(c.stock, { get: (t, i) => t[i] || (/[0-4]$|30th.*(bundle|etb)/.test(String(i)) ? { qty: 1 } : undefined) }) }); }; k.openSet ? k.openSet('30th') : k.push('set', { setId: '30th' }); });
  await page.locator('main .pkm-vr').first().waitFor(); await page.waitForTimeout(1500);
  if (comp) { await page.evaluate(c => { document.documentElement.classList.remove('pkm-theme-night', 'pkm-theme-day'); document.documentElement.classList.add('pkm-theme-' + c); }, comp); await page.waitForTimeout(400); }
  await page.screenshot({ path: shot('vrt-' + name + '.png') });
  // Couleur du fond : pixel de l'image à l'intérieur de l'encadré, dans le trou de l'anneau et à droite du titre.
  const box = await page.evaluate(() => { const r = e => { const b = document.querySelector(e).getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; }; return { ring: r('.pkm-vr-ring'), side: r('.pkm-vr-side') }; });
  const png = (await page.screenshot()).toString('base64');
  const out = await page.evaluate(async ({ png, box }) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const px = (x, y) => [...g.getImageData(Math.round(x * 2), Math.round(y * 2), 1, 1).data].slice(0, 3);
    const lum = a => { const v = a.map(k => { k /= 255; return k <= 0.03928 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const col = s => getComputedStyle(document.querySelector(s)).color.match(/[\d.]+/g).slice(0, 3).map(Number);
    const [rx, ry, rw] = box.ring, [sx, sy, sw] = box.side, cx = rx + rw / 2, cy = ry + rw / 2, R = rw * 48 / 116;
    const hole = px(cx, cy + rw * 0.29), side = px(sx + sw - 4, sy + 4), I = document.querySelector('.pkm-vr-sealed .pkm-vr-ring').getBoundingClientRect(), iarc = px(I.left + I.width / 2 + R * Math.sin(0.06), I.top + I.width / 2 - R * Math.cos(0.06)), at = d => px(cx + R * Math.sin(d), cy - R * Math.cos(d));
    return { bg: side, total: cr(col('.pkm-vr-total'), side), titre: cr(col('.pkm-vr-h'), side), ligne: cr(col('.pkm-vr-row'), side), pct: cr(col('.pkm-vr-pct b'), hole), atoi: cr(col('.pkm-vr-pct'), hole), arc: cr(at(0.06), side), piste: cr(at(-0.1), side), arcPiste: cr(at(0.06), at(-0.1)), arcItems: cr(iarc, side) };
  }, { png, box });
  const min = { total: 4.5, titre: 4.5, ligne: 4.5, pct: 4.5, atoi: 4.5, arc: 3, piste: 1.5, arcPiste: 3, arcItems: 3 };
  ok(name + ' [' + (await page.evaluate(() => document.documentElement.className)) + '] fond ' + out.bg + ' : ' + Object.keys(min).map(k => k + ' ' + out[k].toFixed(1)).join(', '), Object.keys(min).every(k => out[k] >= min[k]));
  await ctx.close(); } }));
console.log(res.join('\n')); await browser.close(); process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
