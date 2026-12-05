// Photo 1 des visuels App Store (2026-12-05, porteur) : sa capture de l'accueil (ses cartes) agrandie pour remplir tout
// l'écran, avec l'en-tête (PK, PA, emblème, avatar) et la barre du bas des autres photos (store-screens.mjs).
// Entrées : tools/store/screens/1-accueil-porteur-brut.png (capture du porteur, 590 × 1280), 1-accueil.png, 1-nav.png.
// Sortie : tools/store/screens/1-accueil-porteur.png (1179 × 2394).
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { ROOT } from './helpers.mjs';
const SC = ROOT + 'tools/store/screens/';
const u = f => 'data:image/png;base64,' + readFileSync(SC + f).toString('base64');
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const pg = await b.newPage();
const out = await pg.evaluate(async ([his, mine, nav]) => {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  const [H, M, N] = await Promise.all([load(his), load(mine), load(nav)]);
  const W = 1179, HT = 2394, c = document.createElement('canvas'); c.width = W; c.height = HT; const g = c.getContext('2d');
  // Corps du porteur : sous sa barre d'état (81 px) jusqu'au bas de sa barre (1135 px), agrandi à la hauteur de l'écran.
  // Agrandi un peu plus en hauteur (×2,25) qu'en largeur (×2,1) : la capture remplit l'écran sans couper les bords.
  const top = 81, bot = 1135, kx = 2.1, ky = 2.25, sw = H.naturalWidth * kx;
  const m0 = document.createElement('canvas'); m0.width = 4; m0.height = 4; const mg = m0.getContext('2d'); mg.drawImage(M, 0, 0, 4, 4, 0, 0, 4, 4); const mc = mg.getImageData(1, 1, 1, 1).data;
  const bg = 'rgb(' + mc[0] + ',' + mc[1] + ',' + mc[2] + ')';
  g.fillStyle = bg; g.fillRect(0, 0, W, HT);
  g.drawImage(H, 0, top, H.naturalWidth, bot - top, (W - sw) / 2, 0, sw, (bot - top) * ky);
  // Sa barre du bas recouverte, puis la nôtre (même dessin, fond transparent), calée sur la sienne.
  const navTop = (1018 - top) * ky;
  const px = g.getImageData(8, Math.round(navTop) - 30, 1, 1).data;
  g.fillStyle = 'rgb(' + px[0] + ',' + px[1] + ',' + px[2] + ')'; g.fillRect(0, navTop - 4, W, HT - navTop + 4);
  g.drawImage(N, 0, navTop - 2150, W, N.naturalHeight * W / N.naturalWidth);
  // En-tête des autres photos (taille normale) à la place du sien.
  const valTop = (283 - top) * ky, mh = 246;
  // En-tête collé sans raccord : ses premières et dernières lignes sont étirées jusqu'au haut et jusqu'à la valeur.
  const y0 = Math.round((valTop - 6 - mh) * 0.35), y1 = y0 + mh, yEnd = Math.round(valTop - 3);
  g.drawImage(M, 0, 0, M.naturalWidth, 2, 0, 0, W, y0 + 1);
  g.drawImage(M, 0, 0, M.naturalWidth, mh, 0, y0, W, mh);
  g.drawImage(M, 0, mh - 2, M.naturalWidth, 2, 0, y1 - 1, W, yEnd - y1 + 1);
  return c.toDataURL('image/png');
}, [u('1-accueil-porteur-brut.png'), u('1-accueil.png'), u('1-nav.png')]);
writeFileSync(SC + '1-accueil-porteur.png', Buffer.from(out.split(',')[1], 'base64'));
await b.close();
console.log('✓ 1-accueil-porteur.png');
