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
  // Valeur remontée juste sous l'en-tête (2026-12-05, porteur) : en-tête des autres photos en haut, puis la capture du
  // porteur depuis son encadré de la valeur (y = 283), un peu plus agrandie en hauteur (×2,3) qu'en largeur (×2,1).
  const vSrc = 283, navSrc = 1018, kx = 1.97, ky = 2.36, sw = H.naturalWidth * kx, mh = 246, y0 = 26, cardTop = y0 + mh + 14;
  const m0 = document.createElement('canvas'); m0.width = 4; m0.height = 4; const mg = m0.getContext('2d'); mg.drawImage(M, 0, 0, 4, 4, 0, 0, 4, 4); const mc = mg.getImageData(1, 1, 1, 1).data;
  g.fillStyle = 'rgb(' + mc[0] + ',' + mc[1] + ',' + mc[2] + ')'; g.fillRect(0, 0, W, HT);
  // Fond de l'en-tête : premières et dernières lignes étirées jusqu'au haut et jusqu'à l'encadré.
  g.drawImage(M, 0, 0, M.naturalWidth, 2, 0, 0, W, y0 + 1);
  g.drawImage(M, 0, mh - 2, M.naturalWidth, 2, 0, y0 + mh - 1, W, cardTop - (y0 + mh) + 8);
  // Capture jusqu'à sa barre du bas ; notre barre posée exactement sur la sienne (bouton de scan compris).
  const navY = cardTop + (navSrc - vSrc) * ky;
  g.drawImage(H, 0, vSrc - 4, H.naturalWidth, navSrc - vSrc + 4, (W - sw) / 2, cardTop - 4 * ky, sw, (navSrc - vSrc + 4) * ky);
  g.drawImage(M, 0, 0, M.naturalWidth, mh, 0, y0, W, mh);
  const px = g.getImageData(8, Math.round(navY) - 20, 1, 1).data;
  g.fillStyle = 'rgb(' + px[0] + ',' + px[1] + ',' + px[2] + ')'; g.fillRect(0, navY - 2, W, HT - navY + 2);
  g.drawImage(N, 0, navY - 2150, W, N.naturalHeight * W / N.naturalWidth);
  return c.toDataURL('image/png');
}, [u('1-accueil-porteur-brut.png'), u('1-accueil.png'), u('1-nav.png')]);
writeFileSync(SC + '1-accueil-porteur.png', Buffer.from(out.split(',')[1], 'base64'));
await b.close();
console.log('✓ 1-accueil-porteur.png');
