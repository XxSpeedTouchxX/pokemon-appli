// Banc d'essai de la langue au scan (2027-01-01, porteur) : les mêmes cartes en français, anglais et japonais, passées par le vrai code
// de l'app (repérage de la carte, lecture, ScanLang). Photo simulée : carte un peu de travers, floue, sur une table.
// Lancement en parts : BL_PART=0 BL_PARTS=4 node e2e/bench-lang.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { launch, BASE, ROOT } from './helpers.mjs';
const DIR = ROOT + 'tools/web/e2e/files/bench/', P = Number(process.env.BL_PART || 0), N = Number(process.env.BL_PARTS || 1);
const jp = readdirSync(DIR + 'ja').filter(f => f.endsWith('.jpg')).map(f => f.slice(0, -4));
const jobs = []; jp.forEach(id => [['JP', 'ja/'], ['FR', ''], ['EN', 'en/']].forEach(([l, d]) => { try { jobs.push({ id, l, b: readFileSync(DIR + d + id + '.jpg').toString('base64') }); } catch (e) { /* visuel absent dans cette langue */ } }));
const only = (process.env.BL_ONLY || '').split(',').filter(Boolean); // ex. « sv03-208:JP »
const pick = only.length ? jobs.filter(j => only.includes(j.id + ':' + j.l)) : jobs;
const mine = pick.filter((j, i) => i % N === P);
const b = await launch(), p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto(BASE + '/?start=home&today=2026-10-04&debug', { waitUntil: 'load' });
await p.waitForFunction(() => window.__pkmScan && window.__pkm, null, { timeout: 30000 });
await p.evaluate(async () => { const X = window.__pkmScan; X.SCAN.inst = window.__pkm; X.SCAN.idx = await X.SCAN.catalog(); await X.ScanOcr.start(); });
const M = {}, T = [];
for (const j of mine) {
  const r = await p.evaluate(async j => {
    const X = window.__pkmScan, img = new Image(); img.src = 'data:image/jpeg;base64,' + j.b; await img.decode();
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1500; const g = c.getContext('2d');
    g.fillStyle = '#4A4036'; g.fillRect(0, 0, 1080, 1500); g.filter = 'blur(0.8px)'; g.translate(540, 750); g.rotate(1.5 * Math.PI / 180); g.drawImage(img, -400, -560, 800, 1120);
    const look = X.SCAN.look(c, { sx: 130, sy: 180, sw: 820, sh: 1145 }, 'Bench');
    X.SCAN.stillAt = Math.random(); X.SCAN.lg = null; X.SCAN.ev = {};
    const k = X.SCAN.langAsk(j.id, look, true); if (!k) return null;
    await k.p; return k.read || { lang: '', err: true };
  }, j);
  const k = j.l + '>' + ((r && r.lang) || '?'); M[k] = (M[k] || 0) + 1; if (r) T.push(r.ms);
  if (process.env.BL_TEXT && r) console.log(j.id, j.l, JSON.stringify(r.text));
  if (!r || r.lang !== j.l) console.log('  ' + j.id + ' ' + j.l + ' → ' + JSON.stringify(Object.assign({}, r, { text: undefined })));
}
T.sort((x, y) => x - y);
console.log('RESULTAT ' + JSON.stringify(M) + ' médiane ' + T[T.length >> 1] + ' ms, 90 % ' + T[Math.floor(T.length * 0.9)] + ' ms');
await b.close();
