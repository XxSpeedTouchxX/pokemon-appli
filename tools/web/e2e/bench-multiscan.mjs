// Banc d'essai du multi-scan (2026-12-03, porteur : « un mode multi scan […] il faut que les scans soient parfaits
// pour tout scanner d'un coup ; mets vraiment l'accent sur le scan »).
// Les vraies cartes du banc du scan (tools/web/e2e/files/bench/, 48 scans HD) sont rangées dans des pages de classeur
// simulées : page sombre, pochettes en plastique (voile, bords clairs, reflets en bandes), cartes un peu décalées et de
// travers dans leur pochette, page photographiée (inclinée, floue, sombre, bruit, JPEG), grille de l'écran mal calée.
// Chaque page passe par le vrai code de l'app (MSCAN.analyse : 3 images, SCAN.look sur chaque case, dessin, lecture du
// texte, rapprochement), comme sur le téléphone. On compte, par case : carte juste et « sûre », juste mais « à
// vérifier » (meilleure proposition juste), fausse « sûre » (le pire : ajoutée sans qu'on la voie), fausse à vérifier,
// carte manquée (case dite vide), case vide prise pour une carte.
// Usage : E2E_BASE=… CHROMIUM=… node bench-multiscan.mjs [--quick] [--set=nom,nom] [--noocr] [--planche]
const { launch, BASE, shot } = await import('./helpers.mjs');
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
const BENCH = new URL('./files/bench/', import.meta.url);
const LIST = JSON.parse(readFileSync(new URL('cards.json', BENCH), 'utf8')).filter(c => existsSync(new URL(c.id + '.jpg', BENCH)));
const CARDS = LIST.map(c => ['data:image/jpeg;base64,' + readFileSync(new URL(c.id + '.jpg', BENCH)).toString('base64'), c.id]);
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
// Prises de vue : [nom, disposition, largeur d'une carte (px de la caméra), flou, luminosité, inclinaison de la page
// (degrés), grille décalée (fraction), reflets des pochettes (0 à 1), cases vides par page].
// Largeur d'une carte : 4K, page de 9 qui remplit l'écran ≈ 330 px ; 1080p ≈ 160-220 px.
const SCENES = [['nette 3×3 (4K)', 9, 320, 0.5, 1, 0, 0, 0.15, 0], ['3×4 (4K)', 12, 260, 0.6, 1, 0.5, 0.01, 0.2, 0],
  ['3×3 (1080p)', 9, 200, 0.6, 0.95, 0.5, 0.01, 0.2, 0], ['3×4 (1080p)', 12, 160, 0.7, 0.95, 0.8, 0.015, 0.2, 0],
  ['reflets des pochettes', 9, 280, 0.6, 1.05, 0.5, 0.01, 0.8, 0], ['page de travers, grille mal calée', 9, 280, 0.7, 0.9, 2.2, 0.035, 0.3, 0],
  ['sombre et floue', 12, 240, 1.2, 0.68, 1, 0.02, 0.3, 0], ['page incomplète (6 sur 9)', 9, 280, 0.6, 1, 0.5, 0.01, 0.3, 3]];
let scenes = SCENES;
if (arg('set')) scenes = SCENES.filter(s => arg('set').split(',').some(k => s[0].indexOf(k) >= 0));
// Prises d'essai : --scene='[["nom", 9, 280, 0.7, 0.9, 2.2, 0, 0.3, 0]]'
if (arg('scene')) scenes = JSON.parse(arg('scene'));
if (process.argv.includes('--quick')) scenes = [SCENES[0], SCENES[3], SCENES[5]];
const NOOCR = process.argv.includes('--noocr'), PLANCHE = process.argv.includes('--planche');
const b = await launch(), page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await page.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
await page.goto(BASE + '/?debug', { waitUntil: 'load' });
await page.evaluate(async () => { const S = window.__pkmScan; await S.ScanOcr.start(); await S.SCAN.catalog(); await S.SCAN.prints(); });
if (NOOCR) await page.evaluate(() => { window.__pkmScan.MSCAN.OCR_MS = 1; });
const all = [];
for (const sc of scenes) {
  const res = await page.evaluate(async ({ cards, sc, planche }) => {
    const S = window.__pkmScan, M = S.MSCAN, [name, n, CW, blur, bri, rot, mis, glare, holes] = sc, L = M.L[n], G = M.G;
    let seed = 7 + n + CW; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const imgs = await Promise.all(cards.map(async c => { const i = new Image(); i.src = c[0]; await i.decode(); return [i, c[1]]; }));
    const cw = CW, ch = cw * 88 / 63, gp = cw * G / 63, GW = L[0] * cw + (L[0] - 1) * gp, GH = L[1] * ch + (L[1] - 1) * gp;
    const PM = cw * 0.16, PW = Math.round(GW + 2 * PM), PH = Math.round(GH + 2 * PM);
    // Images de la caméra : la page et un peu de table autour (8 %).
    const FX = Math.round(PW * 0.08), FY = Math.round(PH * 0.08), FW = PW + 2 * FX, FH = PH + 2 * FY;
    const band = (g, x, y, w, h, th, p, bw, a) => {
      g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(th * Math.PI / 180);
      const L2 = Math.hypot(w, h), cx = (p - 0.5) * L2, gr = g.createLinearGradient(cx - bw * L2, 0, cx + bw * L2, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,' + a + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(-L2, -L2, 2 * L2, 2 * L2); g.restore();
    };
    const per = n, pages = [];
    // Cases vides : les dernières de chaque page (holes), le reste rempli avec les cartes dans l'ordre.
    const slots = per - holes;
    for (let i = 0; i < imgs.length; i += slots) pages.push(imgs.slice(i, i + slots));
    const out = [];
    let pl = '';
    for (let pi = 0; pi < pages.length; pi++) {
      const list = pages[pi], layout = [];
      // Ordre des cases : cases vides tirées au hasard.
      const empty = new Set();
      while (empty.size < Math.min(holes, per - list.length + holes)) empty.add(Math.floor(R() * per));
      let k = 0;
      for (let i = 0; i < per; i++) layout.push(empty.has(i) || k >= list.length ? null : list[k++]);
      // Page : fond sombre, cartes de travers dans leur pochette, pochettes par-dessus.
      const pg = document.createElement('canvas'); pg.width = PW; pg.height = PH;
      const g = pg.getContext('2d');
      g.fillStyle = '#1B1C22'; g.fillRect(0, 0, PW, PH);
      layout.forEach((c, i) => {
        const x = PM + (i % L[0]) * (cw + gp), y = PM + Math.floor(i / L[0]) * (ch + gp);
        if (c) {
          g.save(); g.translate(x + cw / 2 + (R() - 0.5) * cw * 0.04, y + ch / 2 + (R() - 0.5) * ch * 0.03); g.rotate((R() - 0.5) * 3 * Math.PI / 180);
          g.drawImage(c[0], -cw / 2, -ch / 2, cw, ch); g.restore();
        }
        // Pochette un peu plus grande que la carte : voile, bord clair, reflets.
        const px = x - cw * 0.03, py = y - ch * 0.025, pw = cw * 1.06, ph = ch * 1.05;
        g.fillStyle = 'rgba(255,255,255,' + (0.06 + R() * 0.06) + ')'; g.fillRect(px, py, pw, ph);
        g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip();
        if (R() < glare) band(g, px, py, pw, ph, 30 + R() * 40, 0.2 + R() * 0.6, 0.05 + R() * 0.12, 0.25 + R() * glare * 0.55);
        g.restore();
        g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5; g.strokeRect(px, py, pw, ph);
      });
      // Grille de l'écran : où l'utilisateur croit avoir calé la page (décalage et échelle tirés au hasard).
      const sx = FX + PM + (R() - 0.5) * 2 * mis * GW, sy = FY + PM + (R() - 0.5) * 2 * mis * GH, k2 = 1 + (R() - 0.5) * 2 * mis;
      const rect = { sx: sx - GW * (k2 - 1) / 2, sy: sy - GH * (k2 - 1) / 2, sw: GW * k2, sh: GH * k2 };
      const frames = [];
      for (let f = 0; f < 3; f++) {
        const c = document.createElement('canvas'); c.width = FW; c.height = FH;
        const h = c.getContext('2d');
        h.fillStyle = '#6F5B45'; h.fillRect(0, 0, FW, FH);
        h.save(); h.translate(FW / 2 + (f ? (R() - 0.5) * 4 : 0), FH / 2 + (f ? (R() - 0.5) * 4 : 0)); h.rotate((rot + (f ? (R() - 0.5) * 0.2 : 0)) * Math.PI / 180);
        h.filter = 'blur(' + blur + 'px) brightness(' + bri + ')'; h.drawImage(pg, -PW / 2, -PH / 2); h.restore(); h.filter = 'none';
        const d = h.getImageData(0, 0, FW, FH); for (let i = 0; i < d.data.length; i += 4) { const nz = (R() - 0.5) * 16; d.data[i] += nz; d.data[i + 1] += nz; d.data[i + 2] += nz; } h.putImageData(d, 0, 0);
        const jpg = new Image(); jpg.src = c.toDataURL('image/jpeg', 0.8); await jpg.decode();
        const c2 = document.createElement('canvas'); c2.width = FW; c2.height = FH; c2.getContext('2d').drawImage(jpg, 0, 0);
        frames.push({ canvas: c2, rect: rect });
        if (planche && !pi && !f) pl = c2.toDataURL('image/jpeg', 0.7);
      }
      const t0 = performance.now(), cells = await M.analyse(frames, n), ms = performance.now() - t0;
      out.push({ ms: Math.round(ms), cells: cells.map((c, i) => ({ want: layout[i] ? layout[i][1] : null, state: c.state, id: c.id, how: c.how, d: c.d, rel: c.rel, ev: c.ev ? JSON.stringify(c.ev) + ' « ' + String(c.read || '').replace(/\s+/g, ' ').slice(0, 90) + ' »' : '', cands: (c.cands || []).slice(0, 3) })) });
    }
    return { name: name, pages: out, planche: pl };
  }, { cards: CARDS, sc: sc, planche: PLANCHE });
  if (res.planche) writeFileSync(shot('bench-ms-' + sc[0].replace(/[^\w]+/g, '-') + '.jpg'), Buffer.from(res.planche.split(',')[1], 'base64'));
  const t = { sure: 0, check: 0, badSure: 0, badCheck: 0, inCands: 0, miss: 0, ghost: 0, empty: 0, cards: 0, ms: 0 };
  const bad = [];
  res.pages.forEach(p => {
    t.ms += p.ms;
    p.cells.forEach(c => {
      if (!c.want) { t.empty++; if (c.id) { t.ghost++; bad.push('vide → ' + c.id + ' (' + c.state + ', d ' + c.d + ', relief ' + c.rel + ', ' + c.ev + ')'); } return; }
      t.cards++;
      if (!c.id) { t.miss++; bad.push(c.want + ' → rien (' + c.state + ')'); return; }
      const ok = c.id === c.want;
      if (c.state === 'sure') { if (ok) t.sure++; else { t.badSure++; bad.push(c.want + ' → ' + c.id + ' SÛRE (' + c.how + ', d ' + c.d + ')'); } }
      else if (ok) t.check++;
      else { t.badCheck++; if (c.cands.indexOf(c.want) >= 0) t.inCands++; bad.push(c.want + ' → ' + c.id + ' à vérifier (' + c.how + ', d ' + c.d + ', lu ' + c.ev + ')' + (c.cands.indexOf(c.want) >= 0 ? ' · dans les propositions' : '')); }
    });
  });
  const pct = v => Math.round(v / Math.max(1, t.cards) * 100) + ' %';
  console.log(sc[0] + ' : ' + t.cards + ' cartes · justes et sûres ' + pct(t.sure) + ' · justes à vérifier ' + pct(t.check)
    + ' · fausses sûres ' + t.badSure + ' · fausses à vérifier ' + t.badCheck + ' (dont ' + t.inCands + ' dans les propositions) · manquées ' + t.miss
    + ' · cases vides ' + t.empty + ' (prises pour une carte : ' + t.ghost + ') · ' + (t.ms / res.pages.length / 1000).toFixed(1) + ' s par page');
  bad.slice(0, 8).forEach(x => console.log('    ' + x));
  // Relief (pochettes vides) : plus petit relief d'une carte, plus grand d'une case vide.
  const rc = [], re = [];
  res.pages.forEach(p => p.cells.forEach(c => (c.want ? rc : re).push(c.rel)));
  console.log('    relief : cartes ≥ ' + Math.min(...rc) + (re.length ? ' · cases vides ≤ ' + Math.max(...re) : ''));
  all.push(Object.assign({ name: sc[0] }, t));
}
const T = all.reduce((a, t) => { Object.keys(t).forEach(k => { if (typeof t[k] === 'number') a[k] = (a[k] || 0) + t[k]; }); return a; }, {});
console.log('TOTAL : ' + T.cards + ' cartes · justes du premier coup ' + Math.round((T.sure + T.check) / T.cards * 100) + ' % (sûres ' + Math.round(T.sure / T.cards * 100) + ' %) · fausses sûres ' + T.badSure + ' · manquées ' + T.miss + ' · cases vides prises pour une carte ' + T.ghost);
if (arg('json')) writeFileSync(arg('json'), JSON.stringify(all, null, 1));
await b.close();
