// Banc d'essai de la pré-gradation (2026-11-29, porteur : « optimise au max les critères de coin, bord et surface »).
// Les 48 scans HD du banc du scan (tools/web/e2e/files/bench/, bords jaunes, argentés, pleine illustration) servent de
// recto ; le verso est dessiné (bord bleu, tourbillon, Poké Ball). Des défauts dont la gravité exacte est connue sont
// dessinés sur la carte, au même coin ou au même bord du recto et du verso (verso retourné) :
//  - coins : blanchiment (effilochage du carton, plus marqué au verso), coin écrasé ou arrondi (matière manquante) ;
//  - bords : éclats blanchis, entailles (matière manquante) ;
//  - surface : rayures fines, éraflures (voile clair), taches, plis (trait clair et ombre).
// Puis la carte est « photographiée » : posée sur un fond sombre, un peu tournée, ombre portée, lumière inégale, teinte,
// reflet (1 photo sur 4), flou, bruit, compression JPEG ; et préparée comme dans l'app (PG.prepare : zone autour de la
// carte, PGCore.findCard, redressement, recadrage à 750 × 1047).
// Vérité de chaque critère (barème du banc, en mm sur la vraie carte de 63 × 88 mm) :
//  - coin réel : blanchiment (mm², face la plus abîmée) + 3 × matière manquante (mm²) ;
//  - bord réel : longueur blanchie (mm) + 4 × matière manquante (mm²) ;
//  - surface d'une face : somme des gravités (rayure 0,6 + longueur/8 mm, éraflure 0,5 + diamètre/4, tache 1 + diamètre/2,
//    pli 6 + longueur/10) ;
//  - critère : coin, bord ou face le plus abîmé, un demi-point de moins si 3 coins ou bords au moins sont touchés.
// Mesures : écart moyen de chaque critère (sur 10), cartes propres déclarées abîmées (fausse alerte), défauts manqués,
// note finale.
// Usage : CHROMIUM=… E2E_BASE=http://localhost:8799 node bench-pregrade.mjs [--n=60] [--seed=1] [--core=<fichier>]
//   [--json=<fichier>] [--shots=<k>] (k premières cartes : planches photo + repères dans e2e/out/pgb-*.png) [--clean]
//   (cartes sans aucun défaut seulement) [--only=corners|edges|surface]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const { launch, BASE, OUT } = await import('./helpers.mjs');
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const N = +arg('n', 60), SEED = +arg('seed', 1), SHOTS = +arg('shots', 0), JSON_OUT = arg('json', ''), ONLY = arg('only', '');
const CLEAN = process.argv.includes('--clean');
// Carte sortie de booster (2026-11-30, porteur : « une carte sortie de booster sur fond noir obtient 5 ») : --dust ajoute
// des poussières et des fibres claires sur la carte et sur ses bords (la vérité ne change pas : une poussière s'enlève),
// --black pose la carte sur un fond noir.
const DUST = process.argv.includes('--dust'), BLACK = process.argv.includes('--black');
const CORE = arg('core', new URL('../pregrade-core.js', import.meta.url).pathname);
const BENCH = new URL('./files/bench/', import.meta.url);
// Scans écartés : marge blanche du scanner autour de la carte, coins du fond du scan ou bord du bas d'une autre couleur
// sur toute sa longueur (le banc les compterait comme des défauts « propres »).
const SKIP = ['30th-151', 'ecard2-55', 'hgss2-93', 'sm3-136', 'sm8-153', 'swshp-SWSH224', 'swsh8-156', 'swsh9-045', 'base1-42', 'bw2-4', 'neo1-72'];
const LIST = JSON.parse(readFileSync(new URL('cards.json', BENCH), 'utf8')).filter(c => existsSync(new URL(c.id + '.jpg', BENCH)) && !SKIP.includes(c.id));
const IMGS = LIST.map(c => 'data:image/jpeg;base64,' + readFileSync(new URL(c.id + '.jpg', BENCH)).toString('base64'));

const b = await launch(), page = await (await b.newContext({ viewport: { width: 600, height: 800 } })).newPage();
page.on('pageerror', e => console.error('page :', e.message));
await page.goto(BASE + '/data/status.json');
await page.addScriptTag({ content: readFileSync(CORE, 'utf8') + '\nwindow.PGCore = PGCore;' });

// ——— Tout le reste tourne dans la page (canevas du navigateur) ———
await page.evaluate(() => {
  const PX = 900 / 63; // carte dessinée à 900 px de large : 14,3 px/mm
  const CW = 900, CH = Math.round(900 * 88 / 63), RC = 3.0 * PX;
  window.BENCH = {};
  const rng = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const roundRect = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  // Masque de la carte (arrondi de 3 mm).
  const cardMask = () => { const c = canvas(CW, CH), g = c.getContext('2d'); g.fillStyle = '#fff'; roundRect(g, 0, 0, CW, CH, RC); g.fill(); return g.getImageData(0, 0, CW, CH).data; };
  const MASK = cardMask();
  const inCard = (x, y) => x >= 0 && y >= 0 && x < CW && y < CH && MASK[(y * CW + x) * 4 + 3] > 127;

  // ——— Recto : scan découpé à l'arrondi ; bord recoloré en argent (cartes récentes) si demandé ———
  BENCH.front = async (src, silver, rnd) => {
    const im = new Image(); im.src = src; await im.decode();
    // Carte exacte dans le scan (certains scans ont une marge, les coins montrent le fond du scanner) : boîte des lignes
    // et colonnes surtout différentes du fond du scan, rognée de 0,7 % (liseré, petites usures de la carte scannée).
    const sc = canvas(im.width, im.height), sg = sc.getContext('2d'); sg.drawImage(im, 0, 0);
    const SD = sg.getImageData(0, 0, im.width, im.height).data, IW = im.width, IH = im.height;
    const spx = (x, y) => { const i = (y * IW + x) * 4; return [SD[i], SD[i + 1], SD[i + 2]]; };
    const corners4 = [spx(1, 1), spx(IW - 2, 1), spx(1, IH - 2), spx(IW - 2, IH - 2)], bgS = [0, 1, 2].map(k2 => corners4.map(c2 => c2[k2]).sort((a, z) => a - z)[1]);
    const far = (x, y) => { const c2 = spx(x, y); return Math.hypot(c2[0] - bgS[0], c2[1] - bgS[1], c2[2] - bgS[2]) > 40; };
    let bx0 = 0, bx1 = IW - 1, by0 = 0, by1 = IH - 1;
    const rowOk = y => { let n = 0; for (let x = 0; x < IW; x += 2) if (far(x, y)) n++; return n > IW * 0.3; };
    const colOk = x => { let n = 0; for (let y = 0; y < IH; y += 2) if (far(x, y)) n++; return n > IH * 0.3; };
    while (by0 < IH / 4 && !rowOk(by0)) by0++; while (by1 > IH * 0.75 && !rowOk(by1)) by1--;
    while (bx0 < IW / 4 && !colOk(bx0)) bx0++; while (bx1 > IW * 0.75 && !colOk(bx1)) bx1--;
    const tw = (bx1 - bx0) * 0.007, th = (by1 - by0) * 0.007;
    const c = canvas(CW, CH), g = c.getContext('2d');
    g.save(); roundRect(g, 0, 0, CW, CH, RC); g.clip();
    g.drawImage(im, bx0 + tw, by0 + th, bx1 - bx0 - 2 * tw, by1 - by0 - 2 * th, 0, 0, CW, CH); g.restore();
    // Coins : fond du scan encore visible dans l'arrondi (scan à coins plus ronds) repeint de la couleur du bord voisin.
    {
      const d = g.getImageData(0, 0, CW, CH), D = d.data, n = Math.round(RC + 12);
      [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([qx, qy]) => {
        const ref = [];
        for (let k2 = Math.round(RC); k2 < Math.round(RC + 30); k2++) { const x = qx ? CW - 1 - k2 : k2, y = qy ? CH - 1 - Math.round(1.0 * PX) : Math.round(1.0 * PX); const i = (y * CW + x) * 4; ref.push([D[i], D[i + 1], D[i + 2]]); }
        const rc2 = [0, 1, 2].map(k2 => ref.map(c2 => c2[k2]).sort((a, z) => a - z)[ref.length >> 1]);
        for (let j = 0; j < n; j++) for (let i2 = 0; i2 < n; i2++) {
          const x = qx ? CW - 1 - i2 : i2, y = qy ? CH - 1 - j : j, ii = (y * CW + x) * 4;
          if (D[ii + 3] < 128) continue;
          if (Math.hypot(D[ii] - bgS[0], D[ii + 1] - bgS[1], D[ii + 2] - bgS[2]) < 45) { D[ii] = rc2[0]; D[ii + 1] = rc2[1]; D[ii + 2] = rc2[2]; }
        }
      });
      // Liseré d'origine du scan (mélange avec le fond du scanner, petites usures de la carte scannée) : le dernier
      // demi-millimètre prend la couleur du bord vers 0,65 mm de profondeur, médiane sur ±70 px le long du bord (le
      // texte imprimé près du bord n'est pas recopié) ; arrondis : médiane du coin.
      const lim = 0.45 * PX, dd = Math.round(0.65 * PX), src = new Uint8ClampedArray(D);
      const at2 = (x, y) => { const j = (y * CW + x) * 4; return [src[j], src[j + 1], src[j + 2]]; };
      const med3 = cs => [0, 1, 2].map(k2 => cs.map(c2 => c2[k2]).sort((a, z) => a - z)[cs.length >> 1]);
      const sideCol = [[], [], [], []];
      for (let u = 0; u < CW; u++) { sideCol[0].push(at2(u, dd)); sideCol[1].push(at2(u, CH - 1 - dd)); }
      for (let u = 0; u < CH; u++) { sideCol[2].push(at2(dd, u)); sideCol[3].push(at2(CW - 1 - dd, u)); }
      const filt = sideCol.map(a => a.map((_, u) => med3(a.slice(Math.max(0, u - 70), u + 71))));
      const cornerCol = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([qx, qy]) => { const cs = []; for (let k2 = 0; k2 < 24; k2++) { const a0 = k2 / 23 * Math.PI / 2, r0 = RC - dd; cs.push(at2(Math.round(qx ? CW - 1 - RC + Math.cos(a0) * r0 : RC - Math.cos(a0) * r0), Math.round(qy ? CH - 1 - RC + Math.sin(a0) * r0 : RC - Math.sin(a0) * r0))); } return med3(cs); });
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
        const ii = (y * CW + x) * 4; if (D[ii + 3] < 8) continue;
        const dx = x < RC ? RC - x : x > CW - 1 - RC ? x - (CW - 1 - RC) : 0, dy = y < RC ? RC - y : y > CH - 1 - RC ? y - (CH - 1 - RC) : 0;
        let depth, c2;
        if (dx > 0 && dy > 0) { depth = RC - Math.hypot(dx, dy); c2 = cornerCol[(x > CW / 2 ? 1 : 0) + (y > CH / 2 ? 2 : 0)]; }
        else { const m4 = [y, CH - 1 - y, x, CW - 1 - x], k4 = m4.indexOf(Math.min(...m4)); depth = m4[k4]; c2 = filt[k4][k4 < 2 ? x : y]; }
        if (depth >= lim) continue;
        D[ii] = c2[0]; D[ii + 1] = c2[1]; D[ii + 2] = c2[2];
      }
      g.putImageData(d, 0, 0);
    }
    if (silver) {
      const d = g.getImageData(0, 0, CW, CH), D = d.data, ref = [];
      for (let t = 0.2; t < 0.8; t += 0.02) { const pts = [[Math.round(CW * t), Math.round(1.4 * PX)], [Math.round(1.4 * PX), Math.round(CH * t)]]; pts.forEach(([x, y]) => { const i = (y * CW + x) * 4; ref.push([D[i], D[i + 1], D[i + 2]]); }); }
      const med = k2 => ref.map(c2 => c2[k2]).sort((a, z) => a - z)[ref.length >> 1], bc = [med(0), med(1), med(2)];
      // Pixels du bord : reliés au pourtour, de la couleur du bord (remplissage depuis l'extérieur).
      const seen = new Uint8Array(CW * CH), q = [], lim = 6 * PX;
      for (let x = 0; x < CW; x++) { q.push(x, CW * (CH - 1) + x); }
      for (let y = 0; y < CH; y++) { q.push(y * CW, y * CW + CW - 1); }
      const near = i => Math.hypot(D[i * 4] - bc[0], D[i * 4 + 1] - bc[1], D[i * 4 + 2] - bc[2]) < 70;
      while (q.length) {
        const j = q.pop(); if (seen[j]) continue; seen[j] = 1;
        const x = j % CW, y = (j / CW) | 0;
        if (Math.min(x, y, CW - 1 - x, CH - 1 - y) > lim || !near(j)) { seen[j] = 2; continue; }
        const l = 196 + 18 * Math.sin(x / CW * 3 + y / CH * 2) + (rnd() - 0.5) * 10;
        D[j * 4] = l - 4; D[j * 4 + 1] = l; D[j * 4 + 2] = l + 8;
        if (x > 0) q.push(j - 1); if (x < CW - 1) q.push(j + 1); if (y > 0) q.push(j - CW); if (y < CH - 1) q.push(j + CW);
      }
      g.putImageData(d, 0, 0);
    }
    return c;
  };
  // ——— Verso dessiné : bord bleu, tourbillon, lueur, Poké Ball, logo jaune ———
  BENCH.back = rnd => {
    const c = canvas(CW, CH), g = c.getContext('2d');
    g.save(); roundRect(g, 0, 0, CW, CH, RC); g.clip();
    g.fillStyle = 'rgb(30, 82, 168)'; g.fillRect(0, 0, CW, CH);
    const bw = 0.072 * CW;
    g.save(); roundRect(g, bw, bw, CW - 2 * bw, CH - 2 * bw, RC * 0.6); g.clip();
    g.fillStyle = 'rgb(16, 38, 98)'; g.fillRect(0, 0, CW, CH);
    for (let k = 0; k < 26; k++) {
      const r0 = 60 + k * 38, a0 = rnd() * 6.28;
      g.strokeStyle = 'rgba(' + (70 + rnd() * 40) + ', ' + (120 + rnd() * 50) + ', 220, ' + (0.18 + rnd() * 0.25) + ')';
      g.lineWidth = 18 + rnd() * 40;
      g.beginPath(); g.arc(CW * 0.5, CH * 0.5, r0, a0, a0 + 2.2 + rnd() * 2); g.stroke();
    }
    const gl = g.createRadialGradient(CW * 0.5, CH * 0.5, 10, CW * 0.5, CH * 0.5, CW * 0.6);
    gl.addColorStop(0, 'rgba(120, 180, 255, 0.55)'); gl.addColorStop(1, 'rgba(120, 180, 255, 0)');
    g.fillStyle = gl; g.fillRect(0, 0, CW, CH);
    // Poké Ball.
    const bx = CW * 0.52, by = CH * 0.55, br = CW * 0.2;
    g.fillStyle = 'rgb(206, 34, 44)'; g.beginPath(); g.arc(bx, by, br, Math.PI, 0); g.fill();
    g.fillStyle = 'rgb(236, 236, 236)'; g.beginPath(); g.arc(bx, by, br, 0, Math.PI); g.fill();
    g.fillStyle = 'rgb(20, 20, 24)'; g.fillRect(bx - br, by - br * 0.08, 2 * br, br * 0.16);
    g.beginPath(); g.arc(bx, by, br * 0.28, 0, 6.29); g.fill();
    g.fillStyle = 'rgb(236, 236, 236)'; g.beginPath(); g.arc(bx, by, br * 0.17, 0, 6.29); g.fill();
    // Logo.
    g.save(); g.translate(CW * 0.33, CH * 0.24); g.rotate(-0.28);
    g.font = 'bold ' + Math.round(CW * 0.15) + 'px sans-serif'; g.lineWidth = CW * 0.02; g.strokeStyle = 'rgb(40, 70, 160)'; g.fillStyle = 'rgb(255, 203, 5)';
    g.strokeText('Pokémon', 0, 0); g.fillText('Pokémon', 0, 0); g.restore();
    g.restore(); g.restore();
    // Grain d'impression.
    const d = g.getImageData(0, 0, CW, CH), D = d.data;
    for (let i = 0; i < D.length; i += 4) { const n = (rnd() - 0.5) * 7; D[i] += n; D[i + 1] += n; D[i + 2] += n; }
    g.putImageData(d, 0, 0);
    return c;
  };

  // ——— Défauts ———
  // Les dégâts d'un coin ou d'un bord réel touchent le recto et le verso au même endroit (verso retourné : gauche ↔
  // droite). Blanchiment dessiné sur un masque (blanc), puis mélangé à la carte (carton blanc cassé) ; matière manquante :
  // pixels effacés (transparents : le fond de la photo apparaît), et un liseré de carton blanc le long de la cassure.
  const PAPER = rnd => { const l = 236 + rnd() * 16; return [l, l - 2, l - 8]; };
  const contourPt = (corner, t, depth) => {
    // Point du contour arrondi d'un coin (t de −1 à 2 : 0 à 1 sur l'arc, au-delà le long des côtés), enfoncé de depth.
    const sx = corner % 2 ? -1 : 1, sy = corner > 1 ? -1 : 1, ox = corner % 2 ? CW : 0, oy = corner > 1 ? CH : 0;
    let x, y, nx, ny;
    if (t < 0) { x = RC + (-t) * RC * 1.4; y = 0; nx = 0; ny = 1; }         // le long du côté horizontal
    else if (t > 1) { x = 0; y = RC + (t - 1) * RC * 1.4; nx = 1; ny = 0; } // le long du côté vertical
    else { const a = Math.PI * 1.5 - t * Math.PI / 2; x = RC + Math.cos(a) * RC; y = RC + Math.sin(a) * RC; nx = -Math.cos(a); ny = -Math.sin(a); }
    // Repère du coin TL → coin voulu.
    return [ox + sx * (x + nx * depth), oy + sy * (y + ny * depth)];
  };
  // Effilochage d'un coin : bande dont la profondeur varie le long du contour (bosses), centrée sur la pointe.
  const fray = (g, corner, depthMm, span, rnd) => {
    const n = 90, mid = 0.5 + (rnd() - 0.5) * 0.3, pts = [], inner = [];
    const bumps = [0, 1, 2, 3].map(() => [rnd() * 6.28, 1 + rnd() * 3]);
    for (let k = 0; k <= n; k++) {
      const t = mid - span / 2 + span * k / n, w = Math.max(0, 1 - Math.abs((t - mid) / (span / 2)) ** 2);
      const wob = bumps.reduce((s, [p, f]) => s + 0.25 * Math.sin(p + f * t * 6.28), 0.75);
      pts.push(contourPt(corner, t, -2)); inner.push(contourPt(corner, t, Math.max(0, depthMm * PX * w * wob)));
    }
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); inner.reverse().forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill();
    // Petits points blancs autour.
    for (let k = 0; k < Math.round(depthMm * 10); k++) { const t = mid + (rnd() - 0.5) * span, [x, y] = contourPt(corner, t, rnd() * depthMm * PX * 1.5); g.beginPath(); g.arc(x, y, 0.6 + rnd() * 1.4, 0, 6.29); g.fill(); }
  };
  // Coin écrasé : la pointe est enlevée selon une courbe irrégulière (arrondi plus grand ou cassure).
  const ding = (g, corner, sizeMm, rnd) => {
    const s = sizeMm * PX, sx = corner % 2 ? -1 : 1, sy = corner > 1 ? -1 : 1, ox = corner % 2 ? CW : 0, oy = corner > 1 ? CH : 0;
    const P = (x, y) => [ox + sx * x, oy + sy * y];
    const a = s * (0.7 + rnd() * 0.6), b2 = s * (0.7 + rnd() * 0.6);
    g.beginPath(); g.moveTo(...P(-5, -5)); g.lineTo(...P(a + RC * 0.6, -5));
    for (let k = 0; k <= 12; k++) { const t = k / 12, x = (a + RC * 0.6) * (1 - t), y = (b2 + RC * 0.6) * t, bow = Math.sin(t * Math.PI) * s * 0.35 * (0.6 + rnd() * 0.8); g.lineTo(...P(x + bow * 0.7 + (rnd() - 0.5) * 2, y + bow * 0.7 + (rnd() - 0.5) * 2)); }
    g.lineTo(...P(-5, b2 + RC * 0.6)); g.closePath(); g.fill();
  };
  const edgePt = (edge, u, depth) => (edge === 0 ? [u, depth] : edge === 1 ? [u, CH - 1 - depth] : edge === 2 ? [depth, u] : [CW - 1 - depth, u]);
  // Éclat blanchi le long d'un bord : longueur L (px) à la position u, profondeur D.
  const chip = (g, edge, u, L, D, rnd) => {
    const n = 24, pts = [], inn = [];
    for (let k = 0; k <= n; k++) { const t = k / n, w = Math.sin(t * Math.PI) ** 0.7 * (0.7 + rnd() * 0.6); pts.push(edgePt(edge, u - L / 2 + L * t, -2)); inn.push(edgePt(edge, u - L / 2 + L * t, D * w)); }
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); inn.reverse().forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill();
  };
  const nick = (g, edge, u, L, D) => { const [x, y] = edgePt(edge, u, 0); g.beginPath(); g.ellipse(x, y, edge < 2 ? L / 2 : D, edge < 2 ? D : L / 2, 0, 0, 6.29); g.fill(); };
  // Application d'un masque de blanchiment (alpha) et d'un masque de matière manquante sur une face.
  const apply = (face, white, gone, rnd, strength) => {
    const g = face.getContext('2d'), d = g.getImageData(0, 0, CW, CH), D = d.data;
    const W = white.getContext('2d').getImageData(0, 0, CW, CH).data, G = gone.getContext('2d').getImageData(0, 0, CW, CH).data;
    let wa = 0, ga = 0;
    for (let i = 0, p = 0; i < D.length; i += 4, p++) {
      if (D[i + 3] < 128) continue;
      if (G[i + 3] > 127) { D[i + 3] = 0; ga++; continue; }
      const a = (W[i + 3] / 255) * strength;
      if (a > 0.02) { const pp = PAPER(rnd); D[i] = D[i] * (1 - a) + pp[0] * a; D[i + 1] = D[i + 1] * (1 - a) + pp[1] * a; D[i + 2] = D[i + 2] * (1 - a) + pp[2] * a; if (a > 0.5) wa++; }
    }
    // Liseré de carton le long de la matière manquante (1 à 2 px).
    for (let y = 1; y < CH - 1; y++) for (let x = 1; x < CW - 1; x++) {
      const i = (y * CW + x) * 4;
      if (D[i + 3] < 128) continue;
      if (G[i + 3] > 127) continue;
      if (G[i - 4 + 3] > 127 || G[i + 4 + 3] > 127 || G[i - CW * 4 + 3] > 127 || G[i + CW * 4 + 3] > 127) { const pp = PAPER(rnd); D[i] = pp[0]; D[i + 1] = pp[1]; D[i + 2] = pp[2]; wa++; }
    }
    g.putImageData(d, 0, 0);
    return { white: wa / (PX * PX), gone: ga / (PX * PX) };
  };
  // Longueur touchée d'un bord : positions où un pixel blanchi (≥ 50 %) ou enlevé se trouve dans le premier millimètre.
  const edgeLen = (wm, gm, edge) => {
    const Wd = wm.getContext('2d').getImageData(0, 0, CW, CH).data, Gd = gm.getContext('2d').getImageData(0, 0, CW, CH).data, len = edge < 2 ? CW : CH;
    let n = 0;
    for (let u = 0; u < len; u++) for (let d = 0; d < PX; d++) { const [x, y] = edgePt(edge, u, d), i = (Math.round(y) * CW + Math.round(x)) * 4; if (!inCard(Math.round(x), Math.round(y))) continue; if (Wd[i + 3] > 127 || Gd[i + 3] > 127) { n++; break; } }
    return n / PX;
  };
  const mirrorX = c => { const m = canvas(CW, CH), g = m.getContext('2d'); g.translate(CW, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); return m; };
  const MIR_CORNER = [1, 0, 3, 2], MIR_EDGE = [0, 1, 3, 2];

  // Plan des défauts d'une carte : niveau 0 = aucun ; sinon gravité tirée au hasard.
  BENCH.plan = (seed, clean) => {
    const rnd = rng(seed * 7919 + 13), P = { corners: [], edges: [], surf: { f: [], b: [] } };
    const pick = (p0, max) => (clean || rnd() < p0 ? 0 : rnd() * max);
    const allClean = !clean && rnd() < 0.22;
    for (let c = 0; c < 4; c++) {
      const w = allClean ? 0 : pick(0.55, 1), d = allClean || rnd() < 0.8 ? 0 : pick(0, 1);
      P.corners.push({ fray: w ? 0.12 + w * w * 1.3 : 0, span: 0.5 + rnd() * 0.9, ding: d ? 0.4 + d * 1.6 : 0, front: 0.35 + rnd() * 0.5 });
    }
    for (let e = 0; e < 4; e++) {
      const lvl = allClean ? 0 : pick(0.5, 1), chips = [], nicks = [], len = e < 2 ? CW : CH;
      const nc = lvl ? Math.round(1 + lvl * lvl * 9) : 0;
      for (let k = 0; k < nc; k++) chips.push({ u: RC * 1.6 + rnd() * (len - RC * 3.2), L: (0.25 + rnd() * (0.4 + lvl * 2.2)) * PX, D: (0.1 + rnd() * (0.15 + lvl * 0.45)) * PX });
      if (lvl > 0.6 && rnd() < 0.5) nicks.push({ u: RC * 2 + rnd() * (len - RC * 4), L: (0.6 + rnd() * 1.5) * PX, D: (0.25 + rnd() * 0.5) * PX });
      P.edges.push({ chips: chips, nicks: nicks, front: 0.35 + rnd() * 0.5 });
    }
    ['f', 'b'].forEach(side => {
      const lvl = allClean ? 0 : pick(0.55, 1), list = P.surf[side];
      const n = lvl ? Math.round(1 + lvl * 4) : 0;
      for (let k = 0; k < n; k++) {
        const r = rnd(), x = 5 + rnd() * 53, y = 6 + rnd() * 76;
        if (r < 0.45) list.push({ kind: 'rayure', x: x, y: y, len: 3 + rnd() * (6 + lvl * 20), ang: rnd() * 3.14, a: 0.25 + rnd() * 0.45, w: 1 + rnd() * 1.2 });
        else if (r < 0.7) list.push({ kind: 'éraflure', x: x, y: y, d: 2 + rnd() * 5, a: 0.12 + rnd() * 0.18 });
        else if (r < 0.92) list.push({ kind: 'tache', x: x, y: y, d: 0.8 + rnd() * 2.6, a: 0.25 + rnd() * 0.35, dark: rnd() < 0.7 });
        else if (lvl > 0.5) list.push({ kind: 'pli', x: x, y: y, len: 15 + rnd() * 40, ang: rnd() * 3.14, a: 0.3 + rnd() * 0.3 });
      }
    });
    return P;
  };
  // Dessin des défauts du plan sur le recto et le verso ; vérité mesurée sur les pixels.
  BENCH.damage = (front, back, P, seed) => {
    const rnd = rng(seed * 104729 + 7), truth = { corners: [], edges: [], surf: { f: [], b: [] } };
    // Coins et bords : un masque par coin et par bord (vérité séparée), pour chaque face.
    const faceDo = (face, isBack) => {
      const out = { corners: [], edges: [] };
      P.corners.forEach((c, pc) => {
        const corner = isBack ? MIR_CORNER[pc] : pc;
        const wm = canvas(CW, CH), gm = canvas(CW, CH), wg = wm.getContext('2d'), gg = gm.getContext('2d');
        wg.fillStyle = gg.fillStyle = '#fff';
        if (c.fray) fray(wg, corner, c.fray * (isBack ? 1 : c.front), c.span, rng(seed * 31 + pc));
        if (c.ding) ding(gg, corner, c.ding, rng(seed * 37 + pc));
        out.corners.push(apply(face, wm, gm, rnd, isBack ? 1 : 0.85));
      });
      P.edges.forEach((e, pe) => {
        const edge = isBack ? MIR_EDGE[pe] : pe, len = edge < 2 ? CW : CH;
        const wm = canvas(CW, CH), gm = canvas(CW, CH), wg = wm.getContext('2d'), gg = gm.getContext('2d');
        wg.fillStyle = gg.fillStyle = '#fff';
        const rr = rng(seed * 41 + pe);
        let lenW = 0;
        e.chips.forEach(ch => {
          // Verso retourné : la position le long d'un bord haut ou bas est inversée.
          const u = isBack && edge < 2 ? len - ch.u : ch.u;
          chip(wg, edge, u, ch.L, ch.D * (isBack ? 1 : e.front), rr); lenW += ch.L / PX;
        });
        e.nicks.forEach(nk => nick(gg, edge, isBack && edge < 2 ? len - nk.u : nk.u, nk.L, nk.D));
        const r = apply(face, wm, gm, rnd, isBack ? 1 : 0.85);
        out.edges.push(Object.assign(r, { len: edgeLen(wm, gm, edge) }));
      });
      return out;
    };
    const tf = faceDo(front, false), tb = faceDo(back, true);
    for (let pc = 0; pc < 4; pc++) {
      const w = Math.max(tf.corners[pc].white, tb.corners[pc].white), g0 = Math.max(tf.corners[pc].gone, tb.corners[pc].gone);
      truth.corners.push({ white: w, gone: g0, eff: w + 3 * g0 });
    }
    for (let pe = 0; pe < 4; pe++) {
      const g0 = Math.max(tf.edges[pe].gone, tb.edges[pe].gone), len = Math.max(tf.edges[pe].len, tb.edges[pe].len);
      truth.edges.push({ len: len, gone: g0, eff: len + 4 * g0 });
    }
    // Surface.
    [['f', front], ['b', back]].forEach(([side, face]) => {
      const g = face.getContext('2d'), before = g.getImageData(0, 0, CW, CH).data;
      g.save(); roundRect(g, 0, 0, CW, CH, RC); g.clip();
      P.surf[side].forEach(s => {
        const x = s.x * PX, y = s.y * PX;
        if (s.kind === 'rayure') {
          g.strokeStyle = 'rgba(255, 255, 255, ' + s.a + ')'; g.lineWidth = s.w; g.lineCap = 'round';
          const dx = Math.cos(s.ang) * s.len * PX / 2, dy = Math.sin(s.ang) * s.len * PX / 2;
          g.beginPath(); g.moveTo(x - dx, y - dy); g.quadraticCurveTo(x + dy * 0.08, y - dx * 0.08, x + dx, y + dy); g.stroke();
          truth.surf[side].push({ kind: s.kind, x: s.x, y: s.y, sev: 0.6 + s.len / 8 });
        } else if (s.kind === 'éraflure') {
          const gr = g.createRadialGradient(x, y, 0, x, y, s.d * PX / 2); gr.addColorStop(0, 'rgba(255, 255, 255, ' + s.a + ')'); gr.addColorStop(1, 'rgba(255, 255, 255, 0)');
          g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, s.d * PX / 2, s.d * PX / 3, s.d, 0, 6.29); g.fill();
          for (let k = 0; k < 14; k++) { g.strokeStyle = 'rgba(255, 255, 255, ' + s.a * 1.4 + ')'; g.lineWidth = 1; const a0 = s.d + (rnd() - 0.5) * 0.4, r0 = (rnd() - 0.5) * s.d * PX * 0.7; g.beginPath(); g.moveTo(x + r0 * Math.sin(a0) - Math.cos(a0) * s.d * PX * 0.3, y - r0 * Math.cos(a0) - Math.sin(a0) * s.d * PX * 0.3); g.lineTo(x + r0 * Math.sin(a0) + Math.cos(a0) * s.d * PX * 0.3, y - r0 * Math.cos(a0) + Math.sin(a0) * s.d * PX * 0.3); g.stroke(); }
          truth.surf[side].push({ kind: s.kind, x: s.x, y: s.y, sev: 0.5 + s.d / 4 });
        } else if (s.kind === 'tache') {
          g.fillStyle = s.dark ? 'rgba(70, 52, 30, ' + s.a + ')' : 'rgba(250, 248, 238, ' + s.a + ')';
          g.beginPath(); for (let k = 0; k <= 16; k++) { const a0 = k / 16 * 6.29, r0 = s.d * PX / 2 * (0.75 + rnd() * 0.5); k ? g.lineTo(x + Math.cos(a0) * r0, y + Math.sin(a0) * r0) : g.moveTo(x + Math.cos(a0) * r0, y + Math.sin(a0) * r0); } g.fill();
          truth.surf[side].push({ kind: s.kind, x: s.x, y: s.y, sev: 1 + s.d / 2 });
        } else if (s.kind === 'pli') {
          const dx = Math.cos(s.ang) * s.len * PX / 2, dy = Math.sin(s.ang) * s.len * PX / 2, nx = -Math.sin(s.ang), ny = Math.cos(s.ang);
          g.lineWidth = 1.6; g.strokeStyle = 'rgba(255, 255, 255, ' + (s.a + 0.2) + ')'; g.beginPath(); g.moveTo(x - dx, y - dy); g.lineTo(x + dx, y + dy); g.stroke();
          g.lineWidth = 2.4; g.strokeStyle = 'rgba(0, 0, 0, ' + s.a + ')'; g.beginPath(); g.moveTo(x - dx + nx * 2, y - dy + ny * 2); g.lineTo(x + dx + nx * 2, y + dy + ny * 2); g.stroke();
          truth.surf[side].push({ kind: s.kind, x: s.x, y: s.y, sev: 6 + s.len / 10 });
        }
      });
      g.restore();
      // Visibilité de chaque défaut : écart moyen de luminosité des pixels qu'il a changés (avant la photo simulée).
      const after = g.getImageData(0, 0, CW, CH).data, L = (a, i) => 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2];
      truth.surf[side].forEach((t, k) => {
        const s = P.surf[side][k], r = (s.len ? s.len / 2 : s.d * 0.65) * PX + 4, cx = s.x * PX, cy = s.y * PX;
        let n = 0, sum = 0;
        for (let y = Math.max(0, Math.round(cy - r)); y < Math.min(CH, Math.round(cy + r)); y++) for (let x = Math.max(0, Math.round(cx - r)); x < Math.min(CW, Math.round(cx + r)); x++) {
          const i = (y * CW + x) * 4, dl = Math.abs(L(after, i) - L(before, i)); if (dl > 3) { n++; sum += dl; }
        }
        t.vis = n ? Math.round(sum / n) : 0;
      });
    });
    return truth;
  };

  // ——— Photo simulée puis préparation comme dans l'app ———
  BENCH.photo = async (face, seed, opt) => {
    const rnd = rng(seed * 6007 + 3), PH = 1150 + rnd() * 450, k = PH / CH, W = Math.round(CW * k * 1.5), H = Math.round(PH * 1.32);
    const c = canvas(W, H), g = c.getContext('2d');
    const bgL = opt.black ? 4 + rnd() * 10 : 18 + rnd() * 34, tint = [rnd() * 8, rnd() * 6, rnd() * 10];
    g.fillStyle = 'rgb(' + (bgL + tint[0]) + ',' + (bgL + tint[1]) + ',' + (bgL + tint[2]) + ')'; g.fillRect(0, 0, W, H);
    const ang = (rnd() - 0.5) * 3.2 * Math.PI / 180, cx = W / 2 + (rnd() - 0.5) * W * 0.06, cy = H / 2 + (rnd() - 0.5) * H * 0.05;
    // Ombre portée douce.
    g.save(); g.translate(cx + 4 + rnd() * 6, cy + 5 + rnd() * 6); g.rotate(ang); g.filter = 'blur(' + (5 + rnd() * 6) + 'px)'; g.fillStyle = 'rgba(0, 0, 0, 0.45)'; roundRect(g, -CW * k / 2, -PH / 2, CW * k, PH, RC * k); g.fill(); g.restore();
    g.save(); g.translate(cx, cy); g.rotate(ang); g.imageSmoothingQuality = 'high'; g.drawImage(face, -CW * k / 2, -PH / 2, CW * k, PH);
    if (opt.dust) {
      // Poussières (0,1 à 0,5 mm) et fibres (1 à 4 mm, très fines) claires ; 1 sur 3 sur un bord ou un coin, quelques-unes
      // sur le fond tout près de la carte.
      const mm = CW * k / 63, n = 8 + Math.floor(rnd() * 22), w2 = CW * k / 2, h2 = PH / 2;
      for (let q = 0; q < n; q++) {
        const onEdge = rnd() < 0.35, l = 200 + rnd() * 55, a = 0.35 + rnd() * 0.55;
        let x = (rnd() - 0.5) * 2 * w2, y = (rnd() - 0.5) * 2 * h2;
        if (onEdge) { if (rnd() < 0.5) x = (rnd() < 0.5 ? -1 : 1) * (w2 + (rnd() - 0.6) * 1.2 * mm); else y = (rnd() < 0.5 ? -1 : 1) * (h2 + (rnd() - 0.6) * 1.2 * mm); }
        g.fillStyle = g.strokeStyle = 'rgba(' + l + ',' + l + ',' + l + ',' + a + ')';
        if (rnd() < 0.3) { const L = (1 + rnd() * 3) * mm, t = rnd() * 6.28; g.lineWidth = (0.05 + rnd() * 0.08) * mm; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(t + 0.6) * L / 2, y + Math.sin(t + 0.6) * L / 2, x + Math.cos(t) * L, y + Math.sin(t) * L); g.stroke(); }
        else { g.beginPath(); g.arc(x, y, (0.05 + rnd() * 0.2) * mm, 0, 6.29); g.fill(); }
      }
    }
    g.restore();
    // Lumière inégale et teinte.
    const lg = g.createLinearGradient(rnd() * W, 0, rnd() * W, H); lg.addColorStop(0, 'rgba(0, 0, 0, ' + rnd() * 0.22 + ')'); lg.addColorStop(1, 'rgba(255, 255, 255, ' + rnd() * 0.06 + ')');
    g.fillStyle = lg; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(' + (240 + rnd() * 15) + ',' + (238 + rnd() * 17) + ',' + (228 + rnd() * 27) + ')'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    // Reflet (1 photo sur 4) : tache claire douce.
    let glare = null;
    if (opt.glare !== false && rnd() < 0.25) {
      const gx = cx + (rnd() - 0.5) * CW * k * 0.8, gy = cy + (rnd() - 0.5) * PH * 0.8, gr0 = (0.06 + rnd() * 0.1) * PH;
      const gr = g.createRadialGradient(gx, gy, 0, gx, gy, gr0); gr.addColorStop(0, 'rgba(255, 255, 255, ' + (0.45 + rnd() * 0.45) + ')'); gr.addColorStop(1, 'rgba(255, 255, 255, 0)');
      g.globalCompositeOperation = 'screen'; g.fillStyle = gr; g.beginPath(); g.arc(gx, gy, gr0, 0, 6.29); g.fill(); g.globalCompositeOperation = 'source-over';
      glare = { x: gx, y: gy, r: gr0 };
    }
    // Flou, bruit, JPEG.
    const blur = 0.4 + rnd() * 0.9, c2 = canvas(W, H), g2 = c2.getContext('2d');
    g2.filter = 'blur(' + blur.toFixed(2) + 'px)'; g2.drawImage(c, 0, 0); g2.filter = 'none';
    const d = g2.getImageData(0, 0, W, H), D = d.data, ns = 2 + rnd() * 4;
    let s1 = seed | 1; const r2 = () => ((s1 = (s1 * 1103515245 + 12345) >>> 0) / 4294967296);
    for (let i = 0; i < D.length; i += 4) { const n = (r2() + r2() + r2() - 1.5) * ns * 1.4; D[i] += n + (r2() - 0.5) * ns; D[i + 1] += n; D[i + 2] += n + (r2() - 0.5) * ns; }
    g2.putImageData(d, 0, 0);
    const q = 0.72 + rnd() * 0.2, im = new Image(); im.src = c2.toDataURL('image/jpeg', q); await im.decode();
    const c3 = canvas(W, H); c3.getContext('2d').drawImage(im, 0, 0);
    // Préparation (PG.prepare) : zone de la carte connue à quelques pixels près (comme ScanPrint.locate), 6 % de marge.
    const bw = CW * k, bh = PH, ex = (rnd() - 0.5) * 8, ey = (rnd() - 0.5) * 8;
    const l = { sx: cx - bw / 2 + ex, sy: cy - bh / 2 + ey, sw: bw, sh: bh };
    const mg = 0.06, x0 = Math.max(0, l.sx - l.sw * mg), y0 = Math.max(0, l.sy - l.sh * mg), x1 = Math.min(W, l.sx + l.sw * (1 + mg)), y1 = Math.min(H, l.sy + l.sh * (1 + mg)), kz = Math.min(1.6, 1150 / (y1 - y0));
    let z = canvas(Math.round((x1 - x0) * kz), Math.round((y1 - y0) * kz)), zg = z.getContext('2d', { willReadFrequently: true });
    zg.imageSmoothingQuality = 'high'; zg.drawImage(c3, x0, y0, x1 - x0, y1 - y0, 0, 0, z.width, z.height);
    let img = zg.getImageData(0, 0, z.width, z.height), f = PGCore.findCard(img);
    if (f.found && Math.abs(f.angle) > 0.003) {
      const r = canvas(z.width, z.height), rg = r.getContext('2d', { willReadFrequently: true });
      rg.fillStyle = 'rgb(' + f.bg.map(Math.round).join(',') + ')'; rg.fillRect(0, 0, r.width, r.height);
      rg.translate(r.width / 2, r.height / 2); rg.rotate(-f.angle); rg.translate(-r.width / 2, -r.height / 2); rg.drawImage(z, 0, 0);
      z = r; zg = rg; img = rg.getImageData(0, 0, r.width, r.height); f = PGCore.findCard(img);
    }
    if (!f.found) return { err: 'carte introuvable' };
    const CH2 = Math.round(750 * 88 / 63);
    let card, pad = null;
    if (PGCore.cropPad) { const cp = PGCore.cropPad(img, f, 750, CH2, 24); card = cp.card; pad = { pad: cp.pad, p: cp.p }; } else card = PGCore.crop(img, f, 750, CH2);
    return { card: card, pad: pad, glare: glare, blur: blur, noise: ns, q: q, ratioOk: f.ratioOk, photo: opt.keep ? c3 : null, z: opt.keep ? z : null };
  };
  BENCH.toUrl = (img, w) => { const c = canvas(img.width, img.height); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0); if (!w) return c.toDataURL('image/png'); const t = canvas(w, Math.round(w * img.height / img.width)); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.85); };
  BENCH.CW = CW; BENCH.PX = PX;
});

// ——— Barème du banc (vérité) ———
const tab = (v, t) => { for (const [lim, g] of t) if (v <= lim) return g; return t[t.length - 1][1]; };
const CORNER_T = [[0.03, 10], [0.1, 9.5], [0.25, 9], [0.5, 8.5], [0.9, 8], [1.6, 7], [2.8, 6], [4.5, 5], [7, 4], [11, 3], [Infinity, 2]];
const EDGE_T = [[0.3, 10], [0.8, 9.5], [1.6, 9], [3, 8.5], [5, 8], [9, 7], [15, 6], [24, 5], [36, 4], [Infinity, 3]];
const SURF_T = [[0.01, 10], [0.9, 9], [2, 8], [3.5, 7], [5.5, 6], [8, 5], [12, 4], [Infinity, 3]];
const crit = scores => { const s = scores.slice().sort((a, z) => a - z), lo = s[0], n = s.filter(v => v < 10 && v <= lo + 0.5).length; return Math.max(1, lo - (n >= 3 ? 0.5 : 0)); };
const NAMES = ['haut gauche', 'haut droit', 'bas gauche', 'bas droit'], EDGES = ['haut', 'bas', 'gauche', 'droit'];
const MIR_C = [1, 0, 3, 2], MIR_E = [0, 1, 3, 2];

const rows = [];
const t0 = Date.now();
const IDX = arg('idx', '') ? arg('idx', '').split(',').map(Number) : null;
if (process.argv.includes('--dbg')) await page.evaluate(() => { window.__dbg = true; });
await page.evaluate(([d, k]) => { window.__dust = d; window.__black = k; }, [DUST, BLACK]);
for (let i = 0; i < N; i++) {
  if (IDX && !IDX.includes(i)) continue;
  const seed = SEED * 1000 + i, ci = (seed * 7) % IMGS.length, silver = ((seed * 13) % 5) === 0;
  const r = await page.evaluate(async ([src, seed, silver, clean, keep]) => {
    const rnd = ((s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296))(seed);
    const front = await BENCH.front(src, silver, rnd), back = BENCH.back(rnd);
    const P = BENCH.plan(seed, clean), T = BENCH.damage(front, back, P, seed);
    const pf = await BENCH.photo(front, seed * 2 + 1, { keep: keep, dust: window.__dust, black: window.__black }), pb = await BENCH.photo(back, seed * 2 + 2, { keep: keep, dust: window.__dust, black: window.__black });
    if (pf.err || pb.err) return { err: pf.err || pb.err };
    const t1 = performance.now();
    if (window.__dbg && pf.pad) { pf.pad.dbg = window.__dbgF = {}; pb.pad.dbg = window.__dbgB = {}; }
    const F = PGCore.face(pf.card, pf.pad), B = PGCore.face(pb.card, Object.assign({}, pb.pad, { back: true }));
    // Centrage hors du banc (non abîmé ici) : la note finale ne dépend que des coins, des bords et de la surface.
    [F, B].forEach(x => { x.centering = Object.assign({}, x.centering, { ok: false }); });
    const G = PGCore.grade(F, B), CO = PGCore.graders ? PGCore.companies(G, F, B) : null;
    const ms = performance.now() - t1;
    const out = {
      truth: T, plan: P, ms: ms, glare: [!!pf.glare, !!pb.glare], blur: [pf.blur, pb.blur],
      est: { corners: [F, B].map(x => x.wear.corners.map(c => ({ name: c.name, score: c.score, f: c.f, white: c.white, gone: c.gone, light: c.light, unread: c.unread, r: c.r }))),
        edges: [F, B].map(x => x.wear.edges.map(c => ({ name: c.name, score: c.score, f: c.f, len: c.len, gone: c.gone, chips: c.chips ? c.chips.length : null, light: c.light, unread: c.unread, tex: c.tex, contrast: c.contrast }))),
        meta: [F, B].map(x => ({ rc: x.wear.rc, blur: x.wear.blur, white: x.wear.white, bg: x.wear.bg })),
        surf: [{ score: F.surface.score, readable: F.surface.readable, defects: F.surface.defects }, { score: B.surface.score, readable: B.surface.readable, defects: B.surface.defects }],
        light: [F.wear.light, B.wear.light], grade: G.grade, subs: G.subs, rel: G.reliability, co: CO ? { PSA: CO.PSA.best.key, PCA: CO.PCA.best.key, CCC: CO.CCC.best.key } : null }
    };
    if (keep) out.shots = { padF: pf.pad ? BENCH.toUrl(pf.pad.pad) : null, padB: pb.pad ? BENCH.toUrl(pb.pad.pad) : null, f: BENCH.toUrl(pf.card, 375), b: BENCH.toUrl(pb.card, 375), marks: [F, B].map(x => ({ wear: x.wear.marks || [], surf: (x.surface.defects || []).map(d => ({ x: d.x, y: d.y, kind: d.kind })) })) };
    return out;
  }, [IMGS[ci], seed, silver, CLEAN, i < SHOTS || !!IDX]);
  if (r.err) { rows.push({ seed, err: r.err }); continue; }
  if (process.argv.includes('--dbg')) {
    const dd = await page.evaluate(() => ({ F: window.__dbgF, B: window.__dbgB }));
    // Surface : marques candidates proches de chaque vrai défaut (raison du rejet), puis les coins et bords.
    ['F', 'B'].forEach((k, j) => {
      const td = r.truth.surf[j ? 'b' : 'f'], list = (dd[k] && dd[k].surf) || [];
      td.forEach(t => {
        console.log('SURF ' + k + ' vrai ' + t.kind + ' @' + t.x.toFixed(1) + ',' + t.y.toFixed(1) + ' vis' + t.vis + ' sev' + t.sev.toFixed(1));
        list.filter(c => Math.hypot(c.x * 63 - t.x, c.y * 88 - t.y) < 5).forEach(c => console.log('     ', JSON.stringify(c)));
      });
      console.log('SURF ' + k + ' gardées hors vrais :', list.filter(c => c.kind && !td.some(t => Math.hypot(c.x * 63 - t.x, c.y * 88 - t.y) < 4)).length);
      if (dd[k]) delete dd[k].surf;
    });
    if (!process.argv.includes('--surf')) console.log(JSON.stringify(dd.F, null, 0));
  }
  const T = r.truth;
  const tc = T.corners.map(c => tab(c.eff, CORNER_T)), te = T.edges.map(e => tab(e.eff, EDGE_T));
  const sevF = T.surf.f.reduce((s, d) => s + d.sev, 0), sevB = T.surf.b.reduce((s, d) => s + d.sev, 0);
  const ts = Math.min(tab(sevF, SURF_T), tab(sevB, SURF_T));
  const truthSub = { corners: crit(tc), edges: crit(te), surface: ts };
  // Estimation par coin et bord réels : le plus abîmé du recto et du verso (verso retourné).
  const byName = (list, name) => list.find(c => c.name === name);
  const ec = [0, 1, 2, 3].map(pc => Math.min(byName(r.est.corners[0], NAMES[pc]).score, byName(r.est.corners[1], NAMES[MIR_C[pc]]).score));
  const ee = [0, 1, 2, 3].map(pe => Math.min(byName(r.est.edges[0], EDGES[pe]).score, byName(r.est.edges[1], EDGES[MIR_E[pe]]).score));
  const row = { seed, card: LIST[ci].id, silver, co: r.est.co, truth: truthSub, tc, te, ts, est: { corners: r.est.subs.corners, edges: r.est.subs.edges, surface: r.est.subs.surface, grade: r.est.grade },
    ec, ee, es: [r.est.surf[0].score, r.est.surf[1].score], readable: r.est.surf.map(s => +s.readable.toFixed(2)), light: r.est.light, glare: r.glare, ms: r.ms,
    tcEff: T.corners.map(c => +c.eff.toFixed(3)), teEff: T.edges.map(e => +e.eff.toFixed(2)), sev: [+sevF.toFixed(2), +sevB.toFixed(2)],
    estC: r.est.corners, estE: r.est.edges, meta: r.est.meta, defects: r.est.surf.map(s => s.defects), truthDefects: [T.surf.f, T.surf.b], rel: r.est.rel };
  // Note finale vraie : comme le moteur (moyenne plafonnée par le plus faible + 1), centrage exclu (non abîmé ici).
  const tv = [truthSub.corners, truthSub.edges, truthSub.surface], tl = Math.min(...tv), ta = tv.reduce((a, z) => a + z, 0) / 3;
  row.truth.grade = Math.floor(Math.min(ta, tl + 1) * 2 + 0.25) / 2;
  rows.push(row);
  if (r.shots && r.shots.padF) { writeFileSync(OUT + 'pgb-' + i + '-f.png', Buffer.from(r.shots.padF.split(',')[1], 'base64')); writeFileSync(OUT + 'pgb-' + i + '-b.png', Buffer.from(r.shots.padB.split(',')[1], 'base64')); }
  if (r.shots) {
    const dot = (x, y, c, t) => '<div style="position:absolute;left:' + (x * 375 - 7) + 'px;top:' + (y * 523 - 7) + 'px;width:14px;height:14px;border:2px solid ' + c + ';border-radius:50%" title="' + t + '"></div>';
    const html = '<html><body style="margin:0;background:#222;color:#eee;font:12px sans-serif;display:flex;gap:8px;padding:8px">' + ['f', 'b'].map((k, j) => '<div style="position:relative"><img src="' + r.shots[k] + '">'
      + r.truth.surf[k].map(d => dot(d.x / 63, d.y / 88, '#3f3', d.kind)).join('') + r.shots.marks[j].surf.map(d => dot(d.x, d.y, '#f33', d.kind)).join('') + r.shots.marks[j].wear.map(d => dot(d.x, d.y, '#fc0', d.kind)).join('') + '</div>').join('') + '<pre>' + JSON.stringify({ truth: row.truth, est: row.est, tc: row.tc, ec: row.ec, te: row.te, ee: row.ee, sev: row.sev, es: row.es }, null, 1) + '</pre></body></html>';
    const p2 = await b.newPage(); await p2.setViewportSize({ width: 1150, height: 560 }); await p2.setContent(html); await p2.waitForTimeout(150); await p2.screenshot({ path: OUT + 'pgb-' + i + '.png' }); await p2.close();
  }
  if ((i + 1) % 10 === 0) process.stdout.write((i + 1) + '/' + N + ' ');
}
console.log('\n' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');

// ——— Résumé ———
const ok = rows.filter(r => !r.err);
const mae = k => ok.filter(r => r.est[k] !== null && r.est[k] !== undefined).reduce((s, r) => s + Math.abs(r.est[k] - r.truth[k]), 0) / Math.max(1, ok.filter(r => r.est[k] !== null && r.est[k] !== undefined).length);
const bias = k => ok.filter(r => r.est[k] !== null && r.est[k] !== undefined).reduce((s, r) => s + (r.est[k] - r.truth[k]), 0) / Math.max(1, ok.filter(r => r.est[k] !== null && r.est[k] !== undefined).length);
const within = (k, d) => ok.filter(r => r.est[k] !== null && r.est[k] !== undefined && Math.abs(r.est[k] - r.truth[k]) <= d).length / Math.max(1, ok.filter(r => r.est[k] !== null && r.est[k] !== undefined).length);
const pieces = (tk, ek) => { const a = []; ok.forEach(r => r[tk].forEach((t, j) => a.push([t, r[ek][j]]))); return a; };
const pstat = (tk, ek) => {
  const a = pieces(tk, ek), clean = a.filter(([t]) => t >= 10), bad = a.filter(([t]) => t <= 8.5);
  return { n: a.length, mae: +(a.reduce((s, [t, e]) => s + Math.abs(t - e), 0) / a.length).toFixed(2),
    fauxAbimes: clean.length ? +(clean.filter(([, e]) => e < 9.5).length / clean.length).toFixed(3) : null,
    manques: bad.length ? +(bad.filter(([, e]) => e >= 9.5).length / bad.length).toFixed(3) : null, propres: clean.length, abimes: bad.length };
};
const surfClean = ok.flatMap(r => [0, 1].map(j => [r.sev[j], r.es[j]])).filter(([s]) => s === 0);
let rec = 0, recN = 0, fp = 0, vis = 0, visN = 0;
ok.forEach(r => [0, 1].forEach(j => {
  const td = r.truthDefects[j], ed = r.defects[j] || [];
  td.forEach(d => { recN++; const hit = ed.some(e => Math.hypot((e.x * 63 - d.x), (e.y * 88 - d.y)) < 4); if (hit) rec++; if (d.vis >= 12) { visN++; if (hit) vis++; } });
  ed.forEach(e => { if (!td.some(d => Math.hypot((e.x * 63 - d.x), (e.y * 88 - d.y)) < 4)) fp++; });
}));
const sum = {
  cartes: ok.length, echecs: rows.length - ok.length, msParCarte: Math.round(ok.reduce((s, r) => s + r.ms, 0) / Math.max(1, ok.length)),
  critere: Object.fromEntries(['corners', 'edges', 'surface', 'grade'].map(k => [k, { ecart: +mae(k).toFixed(2), biais: +bias(k).toFixed(2), a05: +within(k, 0.5).toFixed(2), a1: +within(k, 1).toFixed(2) }])),
  coinsReels: pstat('tc', 'ec'), bordsReels: pstat('te', 'ee'),
  surface: { facesPropres: surfClean.length, propresAlerte: surfClean.length ? +(surfClean.filter(([, e]) => e < 9.5).length / surfClean.length).toFixed(3) : null,
    defautsRetrouves: recN ? +(rec / recN).toFixed(2) : null, defautsVrais: recN, visiblesRetrouves: visN ? +(vis / visN).toFixed(2) : null, defautsVisibles: visN, faussesMarques: +(fp / Math.max(1, ok.length * 2)).toFixed(2), illisible: ok.filter(r => r.est.surface === null).length }
};
// Notes par entreprise (cartes sans défaut : toutes devraient être à 10 ou proches).
const hist = co => { const h = {}; ok.forEach(r => { const k = r.co ? r.co[co] : '?'; h[k] = (h[k] || 0) + 1; }); return h; };
sum.entreprises = { PSA: hist('PSA'), PCA: hist('PCA'), CCC: hist('CCC') };
console.log(JSON.stringify(sum, null, 1));
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ sum, rows }, null, 1));
await b.close();
