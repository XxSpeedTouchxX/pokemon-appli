// Moteur de netteté de la carte en grand (hd.js) : Anime4K 4.0.1 (bloc97, MIT), portage WebGL Anime4K.js (monyone, MIT).
// Seuls les deux réseaux utilisés sont gardés : nettoyage des traits, puis agrandissement × 2. Tourne en arrière-plan
// (Worker), pour que l'écran ne se fige jamais ; sur un téléphone trop ancien pour cela, dans la page.
import ImageUpscaler from './node_modules/anime4k.js/dist/upscaler/image.mjs';
import Restore from './node_modules/anime4k.js/dist/glsl/Restore/Anime4K_Restore_CNN_M.mjs';
import Upscale from './node_modules/anime4k.js/dist/glsl/Upscale/Anime4K_Upscale_CNN_x2_VL.mjs';
const canvas = (w, h) => { if (self.OffscreenCanvas) return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// Moteur gardé d'une carte à l'autre (ses calculs ne sont préparés qu'une fois) ; refait si la taille change ou si le
// téléphone a repris la carte graphique.
let u = null, size = '';
const run = bmp => {
  const s = bmp.width + 'x' + bmp.height;
  if (!u || !u.gl || u.gl.isContextLost() || s !== size) { if (u) u.detachSource(); u = new ImageUpscaler([Restore, Upscale]); size = s; u.attachSource(bmp, canvas(1, 1)); }
  else u.source = bmp;
  u.upscale();
  return u.canvas;
};
// Couleurs moyennes de 36 zones de la carte : un résultat noir, vide ou aux couleurs fausses est refusé.
const mini = src => {
  const g = canvas(96, 132).getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, 96, 132);
  const d = g.getImageData(0, 0, 96, 132).data, o = new Float64Array(108);
  for (let y = 0; y < 132; y++) for (let x = 0; x < 96; x++) for (let k = 0; k < 3; k++) o[(Math.floor(y / 22) * 6 + Math.floor(x / 16)) * 3 + k] += d[(y * 96 + x) * 4 + k] / 352;
  return o;
};
const same = (a, b) => { const A = mini(a), B = mini(b); let d = 0; for (let i = 0; i < 108; i++) d += Math.abs(A[i] - B[i]); return d / 108 < 14; };
// url → image nette (Blob), null si le visuel est déjà grand.
const make = async url => {
  const r = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!r.ok) throw new Error('réseau');
  const bmp = await createImageBitmap(await r.blob()), W = bmp.width * 2, H = bmp.height * 2;
  if (bmp.width > 1000) return null;
  const out = canvas(W, H), g = out.getContext('2d');
  g.drawImage(run(bmp), 0, 0, W, H);
  if (!same(bmp, out)) throw new Error('rendu');
  // Coins transparents du scan gardés.
  g.globalCompositeOperation = 'destination-in'; g.drawImage(bmp, 0, 0, W, H);
  return out.convertToBlob ? out.convertToBlob({ type: 'image/png' }) : new Promise(ok => out.toBlob(ok, 'image/png'));
};
if (typeof document === 'undefined') self.onmessage = e => make(e.data.url).then(b => self.postMessage({ url: e.data.url, blob: b }), x => self.postMessage({ url: e.data.url, err: String(x && x.message || x) }));
else window.PkmHd = make;
