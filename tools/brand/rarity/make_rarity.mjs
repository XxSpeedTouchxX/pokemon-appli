// Symboles de rareté des cartes (2026-12-27, porteur : « exactement les mêmes que ceux sur les cartes »), redessinés
// d'après de vrais scans (fetch_ref.sh, dossier ref/) : formes, couleurs, contour blanc et décalage des étoiles mesurés dessus.
// Écrit tools/web/rarity.css. Lancer : node make_rarity.mjs
import { writeFileSync } from 'node:fs';
const f = v => +v.toFixed(2);
const pts = (cx, cy, R, r, n = 5) => Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R; return f(cx + q * Math.cos(a)) + ',' + f(cy + q * Math.sin(a)); }).join(' ');
// Étoile imprimée : couleur unie, contour blanc épais aux angles arrondis.
const star = (x, y, fill, edge = '#FFFFFF', R = 7.6, r = 3.6, w = 4) => `<polygon points="${pts(x, y, R, r)}" fill="${edge}" stroke="${edge}" stroke-width="${w}" stroke-linejoin="round"/>` + (fill ? `<polygon points="${pts(x, y, R, r)}" fill="${fill}"/>` : '');
const hollow = (x, y, c, w, inner = 'none') => `<polygon points="${pts(x, y, 7.6, 3.9)}" fill="${inner}" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`;
const A = [10, 10.4], B = [27.3, 16]; // 2ᵉ étoile à droite et plus bas, comme sur les cartes
const two = (a, b) => [37.3, 25.4, a + b];
const GOLD = '#FDB515', BLACK = '#17161A';
// Tête de Pikachu des Pikachu Rare (tracée sur ref/sdx_me55c-11.jpg, agrandi 9 fois).
const HEAD = 'M545 440Q755 370 960 440C1080 270 1230 95 1400 88Q1440 86 1436 130C1420 260 1290 420 1105 555C1180 640 1195 740 1160 860C1100 1030 920 1100 755 1100C590 1100 410 1030 345 860C305 740 320 640 398 555C210 420 80 260 66 130Q62 86 105 88C270 95 430 270 545 440Z';
// Réimpressions (2026-12-27, porteur : « un 30, intérieur noir, bord tout autour en or, dans la bulle noire ») : chiffres
// épais tracés deux fois, en or puis en noir plus fin.
const DIG = { 3: 'M3.2 5.6Q4.6 3.4 7.4 3.4Q11 3.4 11 6.6Q11 9.6 7 9.8Q11.6 10 11.6 13.4Q11.6 17 7.4 17Q4.2 17 2.8 14.6', 0: 'M20.4 3.4Q25 3.4 25 10.2Q25 17 20.4 17Q15.8 17 15.8 10.2Q15.8 3.4 20.4 3.4Z',
  2: 'M3 6.6Q3.6 3.4 7.2 3.4Q11 3.4 11 6.8Q11 9.6 3 17H11.4', 5: 'M24 3.4H17.2L16.6 9.6Q24.8 7.6 24.8 12.8Q24.8 17 20.2 17Q17 17 15.8 14.8' };
const gold = (a, b) => [28, 20.4, `<defs><linearGradient id="o" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="24" y2="20"><stop offset="0" stop-color="#FFE68A"/><stop offset=".4" stop-color="#E9AE22"/><stop offset=".62" stop-color="#FFF0A6"/><stop offset="1" stop-color="#C98F12"/></linearGradient></defs><g fill="none" stroke-linecap="round" stroke-linejoin="round">`
  + ['url(#o)|5.6', '#0B0B0E|2.7'].map(x => x.split('|')).map(([c, w]) => `<path d="${DIG[a]}${DIG[b]}" stroke="${c}" stroke-width="${w}"/>`).join('') + '</g>'];
const LOOKS = {
  c: [20, 20, `<circle cx="10" cy="10" r="6.6" fill="${BLACK}" stroke="#FFF" stroke-width="2"/>`],
  u: [20, 20, `<path d="M10 2.2L17.8 10L10 17.8L2.2 10Z" fill="${BLACK}" stroke="#FFF" stroke-width="2" stroke-linejoin="round"/>`],
  r: [20, 20, star(...A, BLACK)], w: [20, 20, star(...A, '')],
  ir: [20, 20, star(...A, GOLD)], leg: [20, 20, star(...A, '#F5B82E')], ace: [20, 20, star(...A, '#EC008C')],
  fu: [20, 20, star(...A, '#8E1A8C', '#FFF', 7.9)], fu2: [20, 20, star(...A, '#00A887', '#FFF', 7.9)],
  rr: two(star(...A, BLACK), star(...B, BLACK)), ur: two(star(...A, ''), star(...B, '')), sir: two(star(...A, GOLD), star(...B, GOLD)),
  hr: [40, 32, star(20, 9.8, GOLD) + star(10, 22.4, GOLD) + star(30, 21.6, GOLD)],
  mhr: [24, 24, `<g stroke-linejoin="round"><path id="a" d="M12 1.8Q14.2 9.8 22.2 12Q14.2 14.2 12 22.2Q9.8 14.2 1.8 12Q9.8 9.8 12 1.8Z" fill="#FFD500" stroke="#FFD500" stroke-width="3.4"/><path d="M12 1.8Q14.2 9.8 22.2 12Q14.2 14.2 12 22.2Q9.8 14.2 1.8 12Q9.8 9.8 12 1.8Z" fill="#FFD500" stroke="${BLACK}" stroke-width="1.5"/><path d="M12 7.6Q12.9 11.1 16.4 12Q12.9 12.9 12 16.4Q11.1 12.9 7.6 12Q11.1 11.1 12 7.6Z" fill="${BLACK}"/></g>`],
  ma: two(hollow(...A, '#EC1E8C', 1.9, '#F4A6CF'), hollow(...B, '#12A85A', 1.9, '#8FDB9C')),
  bw: two(star(...A, ''), hollow(...B, '#FFFFFF', 1.9, BLACK)),
  sh: [20, 20, hollow(...A, GOLD, 3.4)], ssh: two(hollow(...A, GOLD, 3.4), hollow(...B, GOLD, 3.4)),
  // Rare magnifique : éclat de cinq couleurs et « M » blanc.
  am: [24, 24, `<path d="M12 12L7 2.2L13.4 5Z" fill="#FFCB05"/><path d="M12 .8L15.6 7L12 12L8 7Z" fill="#FFCB05"/><path d="M12 12L16 7L22.6 6.6L20.6 11.6L22.4 15.4L16 15Z" fill="#12A85A"/><path d="M12 12L17 14.6L18.4 22L12.4 19.4L6.4 22.6L7 15Z" fill="#8F4FA8"/><path d="M12 12L7 16L1.6 16.4L4 12L1.4 8.8L8 8Z" fill="#29ABE2"/><path d="M12 12L4 10.6L3.8 3.4L9.4 5.2Z" fill="#ED1C3A"/><path d="M6.6 18V8.2H9.8L12 13L14.2 8.2H17.4V18" fill="none" stroke="#FFF" stroke-width="3" stroke-linejoin="round"/>`],
  promo: [34, 26, `<defs><path id="p" d="M4.6 20.4A12.6 11.6 0 0 1 29.4 20.4"/></defs>${star(17, 13.6, BLACK, '#FFF', 11, 5, 2.8)}<text font-family="Arial,Helvetica,sans-serif" font-weight="900" font-size="7.4" textLength="28" fill="${BLACK}" stroke="#FFF" stroke-width="2.4" paint-order="stroke" stroke-linejoin="round" text-anchor="middle"><textPath href="#p" startOffset="50%">PROMO</textPath></text>`],
  // RGB : trois disques qui se recouvrent à tour de rôle (rouge sur vert, vert sur bleu, bleu sur rouge), centre et contour blancs.
  rgb: [24, 23.6, (() => { const R = 'cx="12" cy="8.6"', G = 'cx="8.7" cy="14.4"', B = 'cx="15.3" cy="14.4"', c = (p, r, x) => `<circle ${p} r="${r}" ${x}/>`;
    return `<defs><clipPath id="g">${c(G, 7.2, '')}</clipPath><clipPath id="b">${c(B, 7.2, '')}</clipPath></defs><g fill="#FFF">${c(R, 8.5, '') + c(G, 8.5, '') + c(B, 8.5, '')}</g>`
      + c(R, 7.2, 'fill="#EE2A2E"') + c(B, 7.2, 'fill="#2150A5"') + c(G, 7.2, 'fill="#2FB04A"') + c(R, 7.2, 'fill="#EE2A2E" clip-path="url(#g)"') + `<g clip-path="url(#g)">${c(R, 7.2, 'fill="#FFF" clip-path="url(#b)"')}</g>`; })()],
  c30: gold(3, 0), c25: gold(2, 5)
};
const enc = s => encodeURIComponent(s).replace(/%20/g, ' ').replace(/%3D/g, '=').replace(/%3A/g, ':').replace(/%2F/g, '/').replace(/%22/g, "'").replace(/%2C/g, ',');
const svg = ([w, h, body]) => `url("data:image/svg+xml,${enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>`)}")`;
const HEADB = [30, 23, `<path transform="translate(1.4 .3) scale(.0181)" d="${HEAD}" fill="#000"/>`];
const css = `/* Symboles de rareté : fichier écrit par tools/brand/rarity/make_rarity.mjs, ne pas modifier à la main. */
.pkm-rs { --k: 0.06em; flex: none; display: inline-block; width: calc(var(--k) * var(--rw, 20)); height: calc(var(--k) * var(--rh, 20)); margin: -0.2em 0; background: center / contain no-repeat; }
${Object.entries(LOOKS).map(([k, v]) => `.pkm-rs-${k} { ${v[0] === 20 && v[1] === 20 ? '' : `--rw: ${v[0]}; --rh: ${v[1]}; `}${/^c\d/.test(k) ? '--k: 0.066em; ' : k === 'promo' ? '--k: 0.066em; ' : ''}background-image: ${svg(v)}; }`).join('\n')}
/* Pikachu Rare : pastille jaune, tête de Pikachu noire et « 01/30 », comme à côté du numéro sur la carte. */
.pkm-rs-pk { width: auto; height: auto; margin: 0; padding: 0 0.45em 0 1.75em; border: 1px solid #14161C; border-radius: 999px; box-shadow: 0 0 0 1px #FFF200; background: #FFF200 ${svg(HEADB)} 0.4em center / 1.2em auto no-repeat; color: #14161C; font-size: 0.86em; font-weight: 800; font-style: italic; line-height: 1.35; }
.pkm-rs-pk:empty { width: 0; height: 1.35em; padding-right: 0.3em; }
.pkm-rs-none { width: auto; height: auto; margin: 0; color: #FFFFFF; font-weight: 700; }
/* Raretés (2026-12-27, porteur : « sur 3 lignes maximum ») : grille de 3 cases par ligne, 4 au-delà de 9 raretés.
   Case : symbole sur fond noir, valeur totale et, dessous, nombre de cartes. */
.pkm-rps { flex: none; display: grid; grid-template-columns: repeat(var(--rc, 3), minmax(0, 1fr)); gap: 6px; }
.pkm-rp { min-width: 0; height: 42px; padding: 0 6px 0 5px; border-radius: 21px; border: 1px solid #24345C; font: inherit; display: flex; align-items: center; gap: 6px; cursor: pointer; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pkm-rp-ic { flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 3px; min-width: 32px; height: 32px; padding: 0 6px; box-sizing: border-box; border-radius: 16px; background: #14161C; color: #FFFFFF; font-size: 13px; }
.pkm-rp-ic small { font-size: 10px; font-weight: 700; letter-spacing: -0.02em; }
.pkm-rp-t { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; line-height: 1.15; }
.pkm-rp-v { font-size: 13px; font-weight: 800; letter-spacing: -0.02em; }
.pkm-rp-n { font-size: 11px; font-weight: 600; opacity: 0.85; }
/* Raretés avec un petit nom (V, Secrète…), ou plus de 9 : symbole au-dessus, « ×17 47 € » dessous. */
.pkm-rps-q { --rc: 4; }
.pkm-rps-st .pkm-rp { height: 46px; padding: 3px; flex-direction: column; justify-content: center; gap: 3px; border-radius: 14px; }
.pkm-rps-st .pkm-rp-ic { min-width: 30px; height: 20px; font-size: 11px; }
.pkm-rps-st .pkm-rp-t { flex: none; flex-direction: row-reverse; gap: 4px; align-items: baseline; }
.pkm-rps-st .pkm-rp-v { font-size: 12px; }
.pkm-rps-st .pkm-rp-n { font-size: 10.5px; }
@media (max-width: 350px) { .pkm-rp { gap: 3px; padding: 0 3px; } .pkm-rp-ic { min-width: 28px; height: 30px; padding: 0 4px; font-size: 11.5px; } .pkm-rp-ic small { font-size: 9px; } .pkm-rp-v { font-size: 12px; } .pkm-rps-st .pkm-rp-v { font-size: 11px; } .pkm-rps-st .pkm-rp-n { font-size: 9.5px; } .pkm-rps-st .pkm-rp-t { gap: 2px; } }
.pkm-sv-num { display: inline-flex; align-items: center; gap: 4px; max-width: 92%; box-sizing: border-box; white-space: nowrap; }
.pkm-sv-s .pkm-sv-num { gap: 3px; }
/* Numéro complet « 147/128 » (2026-12-27, porteur) : « ×N » d'une carte possédée passe au-dessus ; cartes étroites :
   pastille des Pikachu réduite à la tête. */
.pkm-sv-num ~ .pkm-sv-qty { bottom: calc(3.5% + 26px); }
.pkm-sv-s .pkm-sv-num { left: 3%; padding: 0 3px; max-width: 95%; letter-spacing: -0.02em; }
.pkm-sv-s .pkm-rs-pk { width: 0; height: 1.35em; padding: 0 0.3em 0 1.75em; overflow: hidden; color: transparent; }
@media (max-width: 370px) {
  .pkm-sv-m .pkm-rs-pk { width: 0; height: 1.35em; padding: 0 0.3em 0 1.75em; overflow: hidden; color: transparent; }
  .pkm-sv-s .pkm-sv-num { font-size: 8px; gap: 2px; }
}
`;
writeFileSync(new URL('../../web/rarity.css', import.meta.url), css);
console.log('rarity.css', css.length, 'octets');
