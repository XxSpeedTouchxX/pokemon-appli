// Visuels dessinés des produits scellés sans photo officielle (2026-12-29, porteur : « rajoute les photos là où il n'y en a
// pas ») : une forme par type de produit, le logo de l'extension posé dessus par l'app (sealed.js, look). Dessins de
// Dropicards, neutres (blanc, noir et gris translucides) : la couleur vient du fond de l'extension. Aucune marque.
// Usage : node tools/brand/sealed/make_sealed.mjs
import { writeFileSync } from 'node:fs';
const OUT = new URL('../../../web/img/sealed/', import.meta.url);
const G = '<defs><linearGradient id="f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3B4C7E"/><stop offset=".5" stop-color="#22305A"/><stop offset="1" stop-color="#141D3A"/></linearGradient>'
  + '<linearGradient id="s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0D1430"/><stop offset="1" stop-color="#1B2750"/></linearGradient>'
  + '<linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7386C4"/><stop offset="1" stop-color="#4A5C97"/></linearGradient>'
  + '<linearGradient id="m" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8894B4"/><stop offset=".3" stop-color="#F1F4FC"/><stop offset=".6" stop-color="#A9B4D0"/><stop offset="1" stop-color="#6C789A"/></linearGradient>'
  + '<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".35" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>'
  + '<ellipse cx="200" cy="284" rx="160" ry="9" fill="#000" opacity=".35"/>';
const E = 'stroke="#FFD60A" stroke-opacity=".55" stroke-width="2"', P = (d, fill, x = '') => `<path d="${d}" fill="${fill}" ${x}/>`;
const pack = (x, w, r) => `<g transform="rotate(${r} ${x + w / 2} 280)">` + P(`M${x} 26h${w}v252h${-w}z`, 'url(#f)', E) + P(`M${x} 26h${w}v18h${-w}z M${x} 260h${w}v18h${-w}z`, 'url(#m)')
  + Array.from({ length: Math.floor(w / 9) }, (_, i) => `<path d="M${x + 5 + i * 9} 28v14 M${x + 5 + i * 9} 262v14" stroke="#4D5878" stroke-opacity=".55" stroke-width="2"/>`).join('') + P(`M${x} 44h${w}L${x} 230z`, 'url(#g)') + '</g>';
const box = (x, y, w, h, d) => P(`M${x} ${y}l${d} ${-d * 0.7}h${w - d}l0 ${d * 0.7}z`, 'url(#t)', E) + P(`M${x} ${y}h${w}v${h}h${-w}z`, 'url(#f)', E) + P(`M${x} ${y}h${w}L${x} ${y + h * 0.9}z`, 'url(#g)');
const shapes = {
  bst: pack(52, 128, -9) + pack(220, 128, 9) + pack(118, 164, 0),
  dsp: P('M58 74l26-46h232l26 46z', 'url(#t)', E) + P('M92 62l12-26h192l12 26z', '#0B1126') + [0, 1, 2, 3, 4, 5].map(i => P(`M${106 + i * 32} 36h28v26h-28z`, i % 2 ? '#C9D3EA' : '#8FA0CF')).join('') + box(40, 74, 320, 200, 0),
  etb: P('M330 62l34 20v180l-34 14z', 'url(#s)', E) + box(44, 62, 288, 214, 0) + P('M44 62l30-26h262l28 46-32-20z', 'url(#t)', E) + P('M44 96h288v6H44z', '#FFD60A', 'opacity=".75"'),
  bdl: P('M330 50l26 16v200l-26 10z', 'url(#s)', E) + box(56, 50, 276, 226, 0) + P('M56 50l22-18h260l18 34-24-16z', 'url(#t)', E) + P('M56 236h276v14H56z', 'url(#m)'),
  cft: P('M34 44h332v232H34z', 'url(#f)', E) + P('M50 60h300v200H50z', '#fff', 'opacity=".07"') + P('M34 44h332L34 250z', 'url(#g)') + P('M150 44c0-22 18-26 50-26s50 4 50 26h-16c0-10-12-11-34-11s-34 1-34 11z', 'url(#m)'),
  tin: P('M44 70v182c0 14 70 26 156 26s156-12 156-26V70z', 'url(#f)', E) + '<ellipse cx="200" cy="66" rx="160" ry="34" fill="url(#m)"/><ellipse cx="200" cy="61" rx="146" ry="27" fill="url(#t)"/>' + P('M40 66v16c0 18 72 33 160 33s160-15 160-33V66c0 18-72 34-160 34S40 84 40 66z', 'url(#m)') + P('M62 110v150c8 5 22 9 34 11V116c-12-2-26-4-34-6z', '#fff', 'opacity=".16"'),
  dck: P('M318 40l34 18v204l-34 14z', 'url(#s)', E) + box(66, 40, 254, 236, 0) + P('M66 40l24-14h238l24 32-32-18z', 'url(#t)', E) + P('M150 40a43 26 0 0 0 86 0z', '#0B1126') + P('M66 250h254v10H66z', '#FFD60A', 'opacity=".75"'),
  bli: P('M48 14h304a12 12 0 0 1 12 12v240a12 12 0 0 1-12 12H48a12 12 0 0 1-12-12V26a12 12 0 0 1 12-12z', 'url(#f)', E) + P('M170 26h22a8 8 0 0 1 16 0h22a6 6 0 0 1 0 14h-60a6 6 0 0 1 0-14z', '#0B1126') + P('M58 56h284v196H58z', '#fff', 'opacity=".12" stroke="#fff" stroke-opacity=".6" stroke-width="2"') + P('M58 56h284L58 220z', 'url(#g)')
};
shapes.upc = shapes.cft.replace('url(#f)', '#17130A').replace(/stroke-opacity="\.55" stroke-width="2"/, 'stroke-width="6"');
for (const [k, v] of Object.entries(shapes)) writeFileSync(new URL(k + '.svg', OUT), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">' + G + v + '</svg>\n');
console.log(Object.keys(shapes).length + ' visuels');
