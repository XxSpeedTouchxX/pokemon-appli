// Visuels App Store de Dropicards (2026-12-05, porteur) : 7 photos sur fond jaune, un titre et une phrase en haut, l'écran
// de l'app dans un iPhone dessiné ; une seule bande de 7 photos pour que des éléments passent de l'une à l'autre.
// Entrées : tools/store/screens/ (store-screens.mjs, et la photo du Radar prise par le porteur sur son iPhone).
// Sorties : docs/52-visuels-app-store/ (1290 × 2796, iPhone 6,9 pouces) et sous-dossier 1206x2622 (écran moyen).
//   CHROMIUM=/opt/pw-browsers/chromium node e2e/store-visuals.mjs
import { readFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { ROOT } from './helpers.mjs';
const SC = ROOT + 'tools/store/screens/', OUT = ROOT + 'docs/52-visuels-app-store/';
mkdirSync(OUT + '1206x2622', { recursive: true });
const uri = (f, t) => 'data:' + t + ';base64,' + readFileSync(f).toString('base64');
const png = f => uri(SC + f, 'image/png');
const img = f => uri(ROOT + 'web/img/' + f, /\.svg$/.test(f) ? 'image/svg+xml' : /\.png$/.test(f) ? 'image/png' : /\.gif$/.test(f) ? 'image/gif' : 'image/webp');
const font = f => uri(ROOT + 'web/fonts/' + f, 'font/woff2');
const PANELS = [
  { t: 'La <em>valeur</em> de ta collection', s: 'Cartes et scellés au prix du marché, mis à jour chaque jour', src: uri(SC + '1-accueil-porteur.png', 'image/png') },
  { small: true, t: 'Toutes les <em>séries</em>, toutes les <em>extensions</em>', s: 'Plus de 21 000 cartes, du Set de Base à Méga-Évolution', src: png('2-series.png') },
  { t: 'Estime ta carte en un instant grâce au <em>Scan</em>', s: 'Sa cote s’affiche dès que la carte est reconnue', src: png('3-scan.png'), small: true },
  { t: 'Le <em>Radar</em> des boutiques', s: 'Les magasins près de chez toi et tes chances d’y trouver des items Pokémon', src: png('4-radar.png') },
  { t: 'Des <em>jeux</em> pour gagner des PK', s: 'Chaque jour, de nouvelles parties à jouer', src: png('5-jeux.png'), games: true },
  { t: 'Fais évoluer ton <em>Pokédex</em>', s: 'Débloque tes Pokémon avec tes PA et monte en grade pour profiter de nouveaux avantages', src: png('6-pokedex.png') },
  { t: 'Grimpe dans <em>ta ligue</em>', s: 'Un classement entre dresseurs, saison après saison, pour tenter de gagner de nombreux lots', src: png('7-ligue.png') },
  { t: 'Monte en <em>grade</em>', s: '6 grades à atteindre, de Recrue à Grand maître Pokémon', bullets: ['Plus de scans chaque jour', 'Un classeur plus grand', 'Des jeux plus souvent', 'Le Radar des boutiques'], src: png('8-grades.png'), tilt: true },
  { t: '', s: '', none: true }
];
const W = 430, H = 932, N = PANELS.length;
// iPhone dessiné : 336 points de large, écran 393 × 852 réduit à l'échelle.
const PW = 336, BZ = 11, SW = PW - 2 * BZ, SH = Math.round(SW * 852 / 393), PH = SH + 2 * BZ, SB = Math.round(SW * 54 / 393);
const status = `<div class="sb"><b>14:13</b><span class="ic"><svg viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg viewBox="0 0 16 12"><path d="M8 11.5 5.6 9a3.4 3.4 0 0 1 4.8 0zM3.5 6.9a6.4 6.4 0 0 1 9 0l-1.5 1.5a4.3 4.3 0 0 0-6 0zM1.2 4.6a9.6 9.6 0 0 1 13.6 0l-1.5 1.5a7.5 7.5 0 0 0-10.6 0z"/></svg><svg viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" opacity=".5"/><rect x="2.5" y="2.5" width="19" height="8" rx="2"/><path d="M25 4.5v4c.8-.3 1.5-1 1.5-2s-.7-1.7-1.5-2z" opacity=".5"/></svg></span></div>`;
const phone = (p, i) => p.none ? '' : `<div class="ph${p.tilt ? ' tilt' : ''}" style="left:${p.tilt ? i * W + (W - PW) / 2 + 318 : i * W + (W - PW) / 2}px">
  <div class="scr" data-i="${i}">${status}<div class="app${p.photo ? ' photo' : ''}" style="background-image:url(${p.src})"></div><i class="di"></i></div></div>`;
const head = (p, i) => `<div class="hd${p.small ? ' sm' : ''}" style="left:${i * W}px">${p.t ? '<h1>' + p.t + '</h1>' : ''}${p.s ? '<p>' + p.s + '</p>' : ''}${p.bullets ? '<ul>' + p.bullets.map(x => '<li>' + x + '</li>').join('') + '</ul>' : ''}</div>`;
const chip = (p, i) => p.chipX ? `<div class="chip" style="left:${i * W + 238}px;top:${H - 268}px"><span class="ok">${p.chip[0]}</span><span><b>${p.chip[1]}</b><small>${p.chip[2]}</small></span></div>` : '';
const games = (p, i) => p.games ? ['Booster PK', 'Plus ou moins cher ?', 'Safari éclair'].map((g, k) => `<div class="tag t${k}" style="left:${i * W + [10, 140, 18][k]}px;top:${[470, 640, 790][k]}px"><span>${g}</span></div>`).join('') : '';
// Éléments qui passent d'une photo à l'autre (bords 1|2, 2|3, 4|5, 5|6, 6|7).
const deco = `
  <img class="gem" src="${img('brand/pk.svg')}" style="left:${4 * W + 8}px;top:236px;width:64px;transform:rotate(-14deg)">
  <img class="gem" src="${img('brand/pk.svg')}" style="left:${4 * W + 362}px;top:520px;width:56px;transform:rotate(16deg)">
  <img class="gem" src="${img('brand/pa.svg')}" style="left:${5 * W + 6}px;top:250px;width:66px;transform:rotate(-12deg)">
  <img class="gem" src="${img('brand/pa.svg')}" style="left:${5 * W + 362}px;top:560px;width:58px;transform:rotate(14deg)">
  <img class="gem" src="${img('brand/pl.svg')}" style="left:${6 * W + 10}px;top:470px;width:62px;transform:rotate(-10deg)">
  <img class="gem" src="${img('brand/pl.svg')}" style="left:${6 * W + 360}px;top:250px;width:56px;transform:rotate(12deg)">
  ${[[1, 7 * W + 56, 400, -7], [2, 7 * W + 38, 550, 7], [3, 7 * W + 20, 700, -7], [4, 8 * W + 320, 530, 7], [5, 8 * W + 302, 680, -7], [6, 8 * W + 284, 830, 7]].map(([g, x, y, r]) => `<img class="emb" src="${img('grades/grade-' + g + '.svg')}" style="left:${x}px;top:${y}px;width:96px;transform:rotate(${r}deg)">`).join('')}`;
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:L;src:url(${font('luckiest-guy-latin-400-normal.woff2')})}
@font-face{font-family:L;src:url(${font('luckiest-guy-latin-ext-400-normal.woff2')});unicode-range:U+0100-024F,U+1E00-1EFF}
@font-face{font-family:J;font-weight:600;src:url(${font('plus-jakarta-sans-latin-600-normal.woff2')})}
@font-face{font-family:J;font-weight:800;src:url(${font('plus-jakarta-sans-latin-800-normal.woff2')})}
html,body{margin:0;width:${N * W}px;height:${H}px;overflow:hidden}
.bg{position:absolute;inset:0;background:linear-gradient(165deg,#FFE878 0%,#FFD23F 38%,#FFC21A 100%)}
.bg:before{content:"";position:absolute;inset:0;background-image:url(${img('brand/pk.svg')});background-size:46px;opacity:.07;transform:rotate(-12deg) scale(1.4)}
.band{position:absolute;left:-200px;width:${N * W + 400}px;height:250px;top:560px;background:linear-gradient(90deg,#FFB800,#FFDA4A,#FFB800);opacity:.55;transform:rotate(-7deg);border-top:3px solid rgba(255,255,255,.55);border-bottom:3px solid rgba(255,255,255,.55)}
.hd{position:absolute;top:0;width:${W}px;padding:50px 26px 0;box-sizing:border-box;text-align:center;color:#13182B}
h1{margin:0;font-family:L;font-weight:400;font-size:37px;line-height:1.04;letter-spacing:.3px;text-transform:uppercase}
h1 em{font-style:normal;color:#fff;-webkit-text-stroke:2.2px #13182B;paint-order:stroke fill;text-shadow:0 3px 0 #13182B}
.hd p{margin:12px 8px 0;font-family:J;font-weight:600;font-size:16.5px;line-height:1.35;color:#2A2410}
.ph{position:absolute;top:208px;width:${PW}px;height:${PH}px;border-radius:56px;background:#0B0B0D;box-shadow:0 0 0 2.5px #3A3A40 inset,0 0 0 1px #000,0 30px 60px rgba(70,45,0,.35);z-index:3}
.scr{position:absolute;left:${BZ}px;top:${BZ}px;width:${SW}px;height:${SH}px;border-radius:${56 - BZ}px;overflow:hidden;background:#1E1F22}
.sb{position:absolute;left:0;right:0;top:0;height:${SB}px;display:flex;align-items:center;justify-content:space-between;padding:6px 26px 0 36px;box-sizing:border-box;color:#fff;font-family:J;font-weight:800;font-size:15px;z-index:2}
.ic{display:flex;gap:5px;align-items:center}.ic svg{fill:currentColor;height:11px;width:auto}
.app{position:absolute;left:0;right:0;top:${SB}px;bottom:0;background-size:100% auto;background-repeat:no-repeat;background-position:top center}
.app.photo{top:${SB}px;background-color:#0C1226}
.di{position:absolute;left:50%;top:10px;width:100px;height:29px;margin-left:-50px;border-radius:20px;background:#000;z-index:3}
.card{position:absolute;width:128px;border-radius:7px;box-shadow:0 14px 30px rgba(60,40,0,.4);z-index:2}
.c1{transform:rotate(-14deg)}.c2{transform:rotate(12deg)}
.gem{position:absolute;width:74px;z-index:4;filter:drop-shadow(0 8px 10px rgba(80,50,0,.35))}
.g1{transform:rotate(-16deg)}.g2{width:52px;transform:rotate(18deg)}.g3{width:80px}.g4{width:76px;transform:rotate(10deg)}
.mon{position:absolute;width:140px;image-rendering:pixelated;z-index:4;filter:drop-shadow(0 8px 8px rgba(80,50,0,.3))}
.chip{position:absolute;z-index:5;display:flex;gap:10px;align-items:center;padding:11px 15px;border-radius:18px;background:#fff;box-shadow:0 12px 28px rgba(60,40,0,.28);font-family:J;color:#13182B}
.chip .ok{width:30px;height:30px;border-radius:50%;background:#22B573;color:#fff;display:grid;place-items:center;font-weight:800}
.chip b{display:block;font-weight:800;font-size:15px}.chip small{font-weight:600;font-size:12px;color:#5A5A66}
.tag{position:absolute;z-index:5;display:flex;align-items:center;gap:8px;padding:10px 16px 10px 10px;border-radius:999px;background:#13182B;color:#FFD23F;font-family:L;font-size:19px;letter-spacing:.4px;box-shadow:0 10px 24px rgba(60,40,0,.3)}
.tag img{width:30px;height:30px;object-fit:contain;image-rendering:pixelated}.t1{transform:rotate(4deg)}.t0{transform:rotate(-4deg)}

.hd.sm h1{font-size:33px}
.hd ul{list-style:none;margin:30px 0 0 6px;padding:0;display:inline-flex;flex-direction:column;gap:12px;text-align:left}
.hd li{font-family:L;font-size:25px;letter-spacing:.3px;text-transform:uppercase;color:#13182B;display:flex;align-items:center;gap:12px}
.hd li:before{content:"";width:14px;height:14px;border-radius:50%;background:#13182B;box-shadow:0 0 0 4px #fff}
.ph.tilt{top:215px;transform:perspective(1600px) rotateX(14deg) rotateY(-28deg) rotateZ(20deg) scale(1.42);transform-origin:50% 30%;transform-style:preserve-3d;box-shadow:0 0 0 2.5px #4A4A52 inset}
.ph.tilt:before,.ph.tilt:after{content:"";position:absolute;inset:0;border-radius:56px;background:linear-gradient(90deg,#55555d,#232327 40%,#3a3a40);transform:translateZ(-7px)}
.ph.tilt:after{transform:translateZ(-14px);background:#18181b;box-shadow:-26px 40px 50px rgba(70,45,0,.35)}
.emb{position:absolute;z-index:4;width:92px;filter:drop-shadow(0 8px 10px rgba(80,50,0,.35))}
.g5{width:60px;transform:rotate(14deg)}.g6{width:62px;transform:rotate(-12deg)}.g7{width:58px;transform:rotate(16deg)}
.tag{padding:0 20px;height:46px;line-height:1;box-sizing:border-box}.tag span{display:block;transform:translateY(2.5px)}
.shop{position:absolute;z-index:5;width:362px;padding:14px 16px;box-sizing:border-box;border-radius:22px;background:#0B1224;border:2px solid #2A3A5C;box-shadow:0 16px 36px rgba(40,25,0,.45)}.shop img{display:block;width:100%}
</style><div id="all" style="position:absolute;left:0;top:0;width:${N * W}px;height:${H}px"><div class="bg"></div><div class="band"></div>${PANELS.map(head).join('')}${deco}${PANELS.map(phone).join('')}${PANELS.map(chip).join('')}${PANELS.map(games).join('')}</div>`;
// Qualité (2026-12-06, porteur : « des écritures légèrement floues ») : chaque photo est dessinée 2 fois plus grande
// (× 6 au lieu de × 3, 2580 × 5592), puis réduite au format d'Apple avec un filtre net (lanczos).
const SS = 6;
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const prep = async pg => {
  await pg.setContent(html, { waitUntil: 'load' }); await pg.waitForTimeout(800);
  await pg.evaluate(async () => {
    for (const s of document.querySelectorAll('.scr')) {
      const a = s.querySelector('.app'), u = getComputedStyle(a).backgroundImage.slice(5, -2), im = new Image(); im.src = u; await im.decode();
      const c = document.createElement('canvas'); c.width = 40; c.height = 4; const g = c.getContext('2d'); g.drawImage(im, 0, 0, im.naturalWidth, 8, 0, 0, 40, 4);
      const d = g.getImageData(0, 0, 40, 4).data; let r = 0, gg = 0, bb = 0; for (let k = 0; k < d.length; k += 4) { r += d[k]; gg += d[k + 1]; bb += d[k + 2]; }
      const n = d.length / 4; s.style.background = `rgb(${r / n | 0},${gg / n | 0},${bb / n | 0})`;
    }
  });
};
const names = ['1-valeur-collection', '2-toutes-les-series', '3-scan', '4-radar', '5-jeux', '6-pokedex', '7-ma-ligue', '8-grades', '9-avantages'];
const pg = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SS });
await prep(pg);
for (let i = 0; i < N; i++) {
  const f = OUT + names[i] + '.png', big = OUT + names[i] + '.big.png';
  await pg.evaluate(x => { document.getElementById('all').style.transform = 'translateX(' + (-x) + 'px)'; }, i * W);
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: big });
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', big, '-vf', 'scale=1290:2796:flags=lanczos,unsharp=5:5:0.55:5:5:0', '-pix_fmt', 'rgb24', f]);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', big, '-vf', 'scale=-2:2622:flags=lanczos,crop=1206:2622,unsharp=5:5:0.55:5:5:0', '-pix_fmt', 'rgb24', OUT + '1206x2622/' + names[i] + '.png']);
  execFileSync('rm', ['-f', big]);
  console.log('✓ ' + names[i]);
}
const band = await b.newPage({ viewport: { width: N * W, height: H }, deviceScaleFactor: 1 });
await prep(band);
await band.screenshot({ path: OUT + 'apercu-bande.png' });
await b.close();
