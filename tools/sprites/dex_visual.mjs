// dex_visual.mjs : taille perçue de chaque Pokémon, pour des évolutions bien proportionnées dans l'arbre du Pokédex
// (2026-12-31, porteur : « la taille entre Miaouss et Persian est énorme »).
// Pour chaque dessin (GIF animé, toutes ses images ; image fixe 96 × 96) : racine de (racine de la surface dessinée ×
// plus grande dimension du corps), pour 1 px de hauteur affichée. Écrit « vg » (GIF) et « vp » (image fixe) dans dex.json.
// À relancer après un changement de sprite : serveur local de tools/web/e2e, puis
//   E2E_BASE=http://localhost:8771 node tools/sprites/dex_visual.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { launch, BASE, ROOT } from '../web/e2e/helpers.mjs';
const F = ROOT + 'tools/sprites/dex.json', raw = readFileSync(F, 'utf8'), data = JSON.parse(raw);
const browser = await launch(), page = await (await browser.newContext()).newPage();
await page.goto(BASE + '/mentions-legales.html');
const res = await page.evaluate(async ids => {
  const mes = (img, w, h) => {
    const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, w, h).data; let a = 0, x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let q = 0; q < w * h; q++) if (d[q * 4 + 3] > 40) { a++; const X = q % w, Y = (q - X) / w; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
    return a ? { m: Math.sqrt(Math.sqrt(a) * Math.max(x1 - x0 + 1, y1 - y0 + 1)), bh: y1 - y0 + 1 } : null;
  };
  const one = async (n, ext) => {
    const dec = new ImageDecoder({ data: await (await fetch('/img/pokemon/' + n + '.' + ext)).arrayBuffer(), type: 'image/' + ext });
    await dec.tracks.ready; await dec.completed; const N = dec.tracks.selectedTrack.frameCount, out = []; let H = 0;
    for (let i = 0; i < N; i++) { const { image } = await dec.decode({ frameIndex: i }); H = image.displayHeight; const r = mes(image, image.displayWidth, H); if (r) out.push(r); image.close(); }
    const m = out.reduce((t, r) => t + r.m, 0) / out.length;
    return m / (ext === 'gif' ? H : out[0].bh);
  };
  const r = {};
  for (let i = 0; i < ids.length; i += 12) await Promise.all(ids.slice(i, i + 12).map(async n => { r[n] = [await one(n, 'gif'), await one(n, 'png')]; }));
  return r;
}, data.dex.map(e => e.n));
data.dex.forEach(e => { e.vg = Math.round(res[e.n][0] * 1000) / 1000; e.vp = Math.round(res[e.n][1] * 1000) / 1000; });
writeFileSync(F, JSON.stringify(data) + (raw.endsWith('\n') ? '\n' : ''));
await browser.close();
console.log(data.dex.length + ' Pokémon mesurés');
