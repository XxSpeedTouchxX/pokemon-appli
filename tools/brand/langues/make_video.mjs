// Proposition des fonds par langue (2027-01-01) : planche des 3 styles et vidéo de la carte qui tourne, prises dans la vraie app.
// node tools/brand/langues/make_video.mjs <dossier avec v-fr.webp, v-en.webp, v-ja.webp, v-enhd.webp> ; serveur des tests lancé (E2E_BASE).
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { launch, BASE } from '../../web/e2e/helpers.mjs';
const S = process.argv[2], OUT = new URL('./', import.meta.url).pathname, TMP = S + '/fr/';
fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const im = k => fs.readFileSync(S + '/v-' + k + '.webp'), b = await launch();
const MS = 40, N = 40, HOLD = 26; // 25 images par seconde
const shots = {};
await Promise.all([1, 2, 3].map(async n => {
  const c = await b.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2 }), p = await c.newPage();
  await c.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => { const u = r.request().url(), k = /sv2a_ja-201\//.test(u) ? 'ja' : /\/en\/.*199\//.test(u) ? 'en' : /\/fr\/.*sv03.5\/199\//.test(u) ? 'fr' : ''; return k ? r.fulfill({ body: im(k), contentType: 'image/webp' }) : r.abort(); });
  await p.goto(BASE + '/?start=set&setId=sv03.5&debug&lgfond=' + n, { waitUntil: 'load' }); await p.waitForFunction(() => window.__pkm && window.__pkm.catalog().length > 3); await p.waitForTimeout(1200);
  await p.evaluate(() => window.__pkm.fiOpen('sv03.5-199')); await p.waitForTimeout(1500);
  const box = await p.locator('.pkm-fi-visual').boundingBox(), clip = { x: box.x, y: box.y, width: box.width, height: box.height };
  let f = 0; const snap = async () => p.screenshot({ path: TMP + n + '-' + String(f++).padStart(4, '0') + '.png', clip });
  const keep = async l => { const x = TMP + n + '-' + String(f - 1).padStart(4, '0') + '.png'; shots[l + n] = fs.readFileSync(x).toString('base64'); for (let i = 1; i < HOLD; i++) fs.copyFileSync(x, TMP + n + '-' + String(f++).padStart(4, '0') + '.png'); };
  await snap(); await keep('fr');
  for (const [label, key] of [['Anglais', 'en'], ['Japonais', 'ja'], ['Français', 'fr']]) {
    await p.locator('button.pkm-fm-lang').click(); await p.waitForTimeout(400); await p.evaluate(() => { const s = document.querySelector('section.pkm-fi'); s.scrollTop = 0; });
    // Toutes les animations de la carte et du décor figées à l'instant voulu : vidéo régulière même sur une machine lente.
    await p.evaluate(() => { window.__late = new Map(); window.__freeze = ms => { for (const a of document.getAnimations()) { const t = a.effect.target; if (!t.closest || !t.closest('.pkm-fi-visual')) continue; a.pause(); if (!window.__late.has(a)) window.__late.set(a, t.className === 'pkm-fi-spin-sh' ? window.__now || 0 : 0); a.currentTime = Math.max(0, ms - window.__late.get(a)); } window.__now = ms; }; });
    await p.getByRole('menuitemradio', { name: label }).evaluate(e => { e.click(); const s = document.querySelector('section.pkm-fi'); s.scrollTop = 0; });
    await p.evaluate(() => new Promise(r => { const g = () => { const o = document.querySelector('.pkm-fi-spin-in'); if (o && o.getAnimations().length) { window.__now = 0; window.__freeze(0); r(); } else requestAnimationFrame(g); }; g(); }));
    for (let i = 0; i < N; i++) { await p.evaluate(t => { window.__freeze(t); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, Math.min(i * MS, 1195)); if (i * MS > 1195) await p.evaluate(t => { for (const a of document.getAnimations()) { const e = a.effect.target; if (e.closest && e.closest('.pkm-fi-visual')) a.currentTime = e.className && /pkm-fi-scn/.test(e.className) ? t : a.currentTime; } }, i * MS); await snap(); }
    await p.evaluate(() => { for (const a of document.getAnimations()) { try { a.finish(); } catch (e) { /* sans fin */ } } }); await p.waitForTimeout(500); await snap(); await keep(key);
  }
  await c.close();
}));
const q = await b.newPage({ viewport: { width: 1180, height: 1010 }, deviceScaleFactor: 2 });
const names = ['1 · Drapeau', '2 · Nuit', '3 · Estampe'], font = 'font-family:Plus Jakarta Sans,Helvetica,Arial,sans-serif';
await q.setContent(`<body style="margin:0;padding:22px;box-sizing:border-box;background:#0F1828;color:#F3F6FC;${font}"><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px 18px">${names.map(t => `<div style="font-size:24px;font-weight:800;color:#FFD60A;text-align:center">${t}</div>`).join('')}${['ja', 'en', 'fr'].map(l => [1, 2, 3].map(n => `<img style="width:100%;display:block;border-radius:22px" src="data:image/png;base64,${shots[l + n]}">`).join('')).join('')}</div>`);
await q.screenshot({ path: OUT + 'planche.png', fullPage: true });
await q.setViewportSize({ width: 1110, height: 60 }); await q.setContent(`<body style="margin:0;background:#0F1828;color:#FFD60A;${font};display:grid;grid-template-columns:repeat(3,1fr);font-size:24px;font-weight:800;text-align:center;line-height:60px">${names.map(t => `<div>${t}</div>`).join('')}`); await q.screenshot({ path: TMP + 'head.png' });
await b.close();
const inp = [1, 2, 3].flatMap(n => ['-framerate', '25', '-i', TMP + n + '-%04d.png']);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inp, '-loop', '1', '-framerate', '25', '-i', TMP + 'head.png', '-filter_complex', '[0]pad=iw+24:ih+24:12:0:0x0F1828[a];[1]pad=iw+24:ih+24:12:0:0x0F1828[b];[2]pad=iw+24:ih+24:12:0:0x0F1828[c];[a][b][c]hstack=3[r];[3][r]scale2ref=w=iw:h=iw*60/1110[h][r2];[h][r2]vstack=shortest=1,scale=1500:-2,format=yuv420p[v]', '-map', '[v]', '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-movflags', '+faststart', OUT + 'propositions.mp4']);
