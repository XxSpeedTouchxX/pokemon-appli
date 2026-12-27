// Symboles de rareté des cartes (2026-12-27, porteur : « à côté du numéro de toutes les cartes, le petit logo de la rareté »).
// Redessinés d'après ceux imprimés à côté du numéro : rond, losange, étoile noire, étoiles argentées ou dorées, spirale
// rouge, verte et bleue des 3 Mew. Écrit tools/web/rarity.css. Lancer : node make_rarity.mjs
import { writeFileSync } from 'node:fs';
const pts = (cx, cy, R, r, n) => Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R; return (cx + q * Math.cos(a)).toFixed(2) + ',' + (cy + q * Math.sin(a)).toFixed(2); }).join(' ');
const star = (x, fill, stroke, sw = 1.5) => `<polygon points="${pts(x, 10.6, 8.6, 3.9, 5)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
const BLACK = ['#14161C', '#FFFFFF', 1.7], GOLD = ['url(#g)', '#5B3E00', 1], SILVER = ['url(#s)', '#3E4657', 1];
const lin = (id, a) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${a.map((c, i) => `<stop offset="${(i / (a.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const G = lin('g', ['#FFF0A0', '#FFC919', '#E39A00']), S = lin('s', ['#FFFFFF', '#C9D2E3', '#8F9BB3']);
const row = (n, look, defs = '') => [n === 1 ? 20 : 20 + (n - 1) * 15, (defs ? `<defs>${defs}</defs>` : '') + Array.from({ length: n }, (_, i) => star(10 + i * 15, ...look)).join('')];
const one = (stops, stroke = '#2A2140') => [20, `<defs>${lin('g', stops)}</defs>` + star(10, 'url(#g)', stroke, 1)];
// Spirale des RGB Rare : trois pales, une rouge, une verte, une bleue.
const blade = (a, c) => `<path d="M10 10C6.2 8.6 5.6 3.6 9.6 1.2C14 0.6 18 3 18.6 6.6C16.4 4.6 11.6 5 10 10Z" fill="${c}" transform="rotate(${a} 10 10)"/>`;
const LOOKS = {
  c: [20, '<circle cx="10" cy="10" r="6.4" fill="#14161C" stroke="#FFFFFF" stroke-width="1.7"/>'],
  u: [20, '<path d="M10 2.2L17 10L10 17.8L3 10Z" fill="#14161C" stroke="#FFFFFF" stroke-width="1.7" stroke-linejoin="round"/>'],
  r: row(1, BLACK), rr: row(2, BLACK), ur: row(2, SILVER, S), ir: row(1, GOLD, G), sir: row(2, GOLD, G), hr: row(3, GOLD, G),
  holo: one(['#FFFFFF', '#8FE3FF', '#B79BFF', '#FFB3E6'], '#3B3F66'),
  sec: [20, star(10, '#14161C', '#FFC919', 1.9)],
  mhr: [20, `<defs>${G}</defs><path d="M10 0.9C10.9 6.6 13.4 9.1 19.1 10C13.4 10.9 10.9 13.4 10 19.1C9.1 13.4 6.6 10.9 0.9 10C6.6 9.1 9.1 6.6 10 0.9Z" fill="url(#g)" stroke="#14161C" stroke-width="1.3" stroke-linejoin="round"/>`],
  ma: [35, star(10, '#FF9FCB', '#7A2450', 1) + star(25, '#9BE8B4', '#1E6638', 1)],
  bw: [35, star(10, '#14161C', '#FFFFFF', 1.7) + star(25, '#FFFFFF', '#14161C', 1.2)],
  sh: [20, star(10, 'none', '#FFC919', 2.2)], ssh: [35, star(10, 'none', '#FFC919', 2.2) + star(25, 'none', '#FFC919', 2.2)],
  ace: one(['#FFC4EA', '#FF4FB4', '#D81B86'], '#5E0838'), fu: one(['#E9D5FF', '#A45BFF', '#6420D8'], '#2A0B63'),
  am: one(['#FF5A5A', '#FFC93C', '#4CD97B', '#3FA9FF', '#A45BFF']), ra: one(['#FFE58A', '#FF9A3C', '#FF4D6D'], '#5E1D08'),
  pk: [20, '<path d="M12.6 1.2L3.6 11.2H9L7 18.8L16.6 8.2H11Z" fill="#FFDC1E" stroke="#5B3E00" stroke-width="1.1" stroke-linejoin="round"/>'],
  rgb: [20, blade(0, '#FF2D3D') + blade(120, '#18C54A') + blade(240, '#2F6BFF')]
};
const uri = ([w, body]) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 20">${body}</svg>`).replace(/%20/g, ' ').replace(/%3D/g, '=').replace(/%3A/g, ':').replace(/%2F/g, '/').replace(/%22/g, "'")}")`;
const css = `/* Symboles de rareté : fichier écrit par tools/brand/rarity/make_rarity.mjs, ne pas modifier à la main. */
.pkm-rs { flex: none; display: inline-block; height: 1.15em; width: calc(1.15em * var(--rw, 1)); background: center / contain no-repeat; vertical-align: -0.2em; }
.pkm-rs-tag { width: auto; height: auto; padding: 0 0.32em; border-radius: 0.3em; background: linear-gradient(120deg, #FFFFFF, #BFE9FF 45%, #D9C8FF); color: #14161C; font-size: 0.8em; font-weight: 800; line-height: 1.35; letter-spacing: 0; vertical-align: 0; }
${Object.entries(LOOKS).map(([k, v]) => `.pkm-rs-${k} { ${v[0] === 20 ? '' : `--rw: ${v[0] / 20}; `}background-image: ${uri(v)}; }`).join('\n')}
/* Pastilles « Filtrer par rareté » : symbole, nombre de cartes, valeur totale de la rareté dans l'extension. */
.pkm-rp { flex: none; min-height: 40px; padding: 0 12px; border-radius: 999px; border: 1px solid #24345C; font: inherit; font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 7px; cursor: pointer; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pkm-rp .pkm-rs { font-size: 14px; }
.pkm-rp .pkm-rs-tag { font-size: 11px; }
/* Pastille choisie (fond jaune, bleu ou nuit) : symbole sur un fond sombre, les étoiles dorées restent visibles. */
.pkm-rp[aria-pressed="true"] .pkm-rs:not(.pkm-rs-tag) { background-color: #14161C; border-radius: 3px; box-shadow: 0 0 0 4px #14161C; margin: 0 3px; }
.pkm-rp-n { opacity: 0.82; }
.pkm-rp-v { font-weight: 800; }
.pkm-sv-num { display: inline-flex; align-items: center; gap: 4px; max-width: 92%; box-sizing: border-box; white-space: nowrap; }
.pkm-sv-s .pkm-sv-num { gap: 3px; }
`;
writeFileSync(new URL('../../web/rarity.css', import.meta.url), css);
console.log('rarity.css', css.length, 'octets');
