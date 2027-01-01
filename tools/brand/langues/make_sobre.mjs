// Fonds sobres selon la langue (2027-01-01, porteur : « quelque chose de plus discret, tout en reconnaissant les pays, avec des
// symboles discrets et sobres ») : six propositions, a à f, à voir dans la fiche avec ?lgfond=a … f. Dessins originaux, 390 × 320 ;
// la carte couvre le milieu (x 100 à 290, y 26 à 287) : les symboles sont sur les côtés.
// node tools/brand/langues/make_sobre.mjs → web/img/lang/{fr,en,ja}-{a…f}.svg
import { writeFileSync } from 'node:fs';
const OUT = new URL('../../../web/img/lang/', import.meta.url), W = 390, H = 320;
const INK = '#D5DCEB', BLUE = '#5D7FD6', RED = '#D65A68', WHITE = '#E6EAF3';
const svg = (body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#222938"/><stop offset="1" stop-color="#161B26"/></linearGradient>${defs}</defs><rect width="${W}" height="${H}" fill="url(#bg)"/>${body}</svg>`;
const g = (x, y, s, body, a = '') => `<g transform="translate(${x} ${y}) scale(${s})" ${a}>${body}</g>`;
const p = (d, a = '') => `<path d="${d}" ${a}/>`;
const line = (body, op, w = 1.5, c = INK) => `<g fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}">${body}</g>`;
// Monuments au trait, pied à y = 0, centrés sur x = 0.
const T = {
  eiffel: p('M-34 0 C-22 -22 -13 -52 -9 -92 L-3 -168 L-1.500 -186 H1.500 L3 -168 L9 -92 C13 -52 22 -22 34 0 H21 C17 -14 9 -22 0 -22 C-9 -22 -17 -14 -21 0 Z M-26 -18 H26 M-25 -24 H25 M-14.500 -64 H14.500 M-13.500 -70 H13.500 M-4 -168 H4 M0 -186 V-200 M-25 -24 L-4 -64 M25 -24 L4 -64 M-14 -24 L-14 -64 M14 -24 L14 -64 M-9 -92 L8 -108 M9 -92 L-8 -108 M-7.500 -108 L6.500 -126 M7.500 -108 L-6.500 -126 M-6 -126 L5 -144 M6 -126 L-5 -144'),
  arc: p('M-34 0 V-62 H34 V0 H14 V-26 A14 14 0 0 0 -14 -26 V0 Z M-37 -62 H37 V-67 H-37 Z M-33 -67 V-80 H33 V-67 M-34 -46 H-14 M14 -46 H34 M-29 -40 H-19 V-20 H-29 Z M19 -40 H29 V-20 H19 Z'),
  ben: p('M-14 0 V-138 H14 V0 M-7 -6 V-132 M0 -6 V-132 M7 -6 V-132 M-14 -46 H14 M-14 -92 H14 M-17 -138 H17 V-176 H-17 Z M-17 -176 L-9 -194 H9 L17 -176 M-7 -194 V-203 H7 V-194 M-8 -203 L0 -226 L8 -203 Z M0 -226 V-234 M0 -157 V-165 M0 -157 L5 -154') + '<circle cy="-157" r="12"/>',
  phone: p('M-19 0 V-84 H19 V0 Z M-22 0 H22 M-19 -84 C-16 -95 16 -95 19 -84 M-15 -80 H15 V-72 H-15 Z M-13 -5 V-66 H13 V-5 Z M-4.500 -5 V-66 M4.500 -5 V-66 M-13 -54 H13 M-13 -42 H13 M-13 -30 H13 M-13 -18 H13'),
  pagoda: [0, 1, 2, 3, 4].map(i => { const w = 32 - i * 4, y = -i * 30; return p(`M${-w} ${y - 20} C${-w + 8} ${y - 21} ${-w + 12} ${y - 26} ${-w + 14} ${y - 30} H${w - 14} C${w - 12} ${y - 26} ${w - 8} ${y - 21} ${w} ${y - 20} Z M${-w + 13} ${y - 20} V${y} M${w - 13} ${y - 20} V${y} M-3.500 ${y - 20} V${y} M3.500 ${y - 20} V${y}`); }).join('') + p('M-36 0 H36 M0 -150 V-186 M-4 -158 H4 M-3.500 -164 H3.500 M-3 -170 H3'),
  fuji: p('M-44 0 C-26 -20 -16 -42 -10 -60 Q-7 -64 -3 -62 Q0 -65 3 -62 Q7 -64 10 -60 C16 -42 26 -20 44 0 M-18 -40 L-12 -44 L-8 -36 L-2 -46 L4 -35 L9 -44 L18 -40 M-52 0 H52'),
};
// Silhouettes pleines (Horizon), pied à y = 0.
const S = {
  eiffel: 'M-34 0 C-22 -22 -13 -52 -9 -92 L-3 -168 L0 -200 L3 -168 L9 -92 C13 -52 22 -22 34 0 H21 C17 -14 9 -20 0 -20 C-9 -20 -17 -14 -21 0 Z M-26 -22 H26 V-17 H-26 Z M-15 -68 H15 V-63 H-15 Z',
  ben: 'M-14 0 V-138 H-17 V-178 L-9 -196 H-7 V-205 L0 -232 L7 -205 V-196 H9 L17 -178 V-138 H14 V0 Z',
  pagoda: [0, 1, 2, 3, 4].map(i => { const w = 32 - i * 4, y = -i * 30; return `M${-w} ${y - 19} C${-w + 8} ${y - 21} ${-w + 12} ${y - 26} ${-w + 14} ${y - 31} H${w - 14} C${w - 12} ${y - 26} ${w - 8} ${y - 21} ${w} ${y - 19} Z M${-w + 12} ${y - 20} H${w - 12} V${y} H${-w + 12} Z`; }).join(' ') + ' M-1.200 -150 H1.200 V-188 H-1.200 Z',
};
// b. Liseré : fond uni, fin ruban aux couleurs du pays dans le bas.
const ribbon = parts => { const w = 74, x0 = W / 2 - w / 2, y = 299; let x = x0; return `<clipPath id="r"><rect x="${x0}" y="${y}" width="${w}" height="5" rx="2.500"/></clipPath>` + '|' + `<g clip-path="url(#r)">${parts.map(([c, k]) => { const o = `<rect x="${x}" y="${y}" width="${w * k + 0.2}" height="5" fill="${c}"/>`; x += w * k; return o; }).join('')}</g>`; };
const withRibbon = parts => { const [d, b] = ribbon(parts).split('|'); return svg(b, d); };
// c. Halo : les couleurs du drapeau en lumière très floue.
const glow = (id, c, a) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${a}"/><stop offset="0.500" stop-color="${c}" stop-opacity="${a * 0.45}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const soft = '<filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>';
// d. Motif ton sur ton : vagues seigaiha, fleurs de lys, couronnes anglaises.
const tile = (w, h, body) => `<pattern id="m" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${body}</pattern><radialGradient id="v" cx="0.500" cy="0.500" r="0.720"><stop offset="0.500" stop-color="#161B26" stop-opacity="0"/><stop offset="1" stop-color="#161B26" stop-opacity="0.650"/></radialGradient>`;
const motif = (w, h, body) => svg(`<rect width="${W}" height="${H}" fill="url(#m)"/><rect width="${W}" height="${H}" fill="url(#v)"/>`, tile(w, h, body));
const lys = (x, y, s) => g(x, y, s, p('M0 -13 C5 -7 5 -1 2 4 H-2 C-5 -1 -5 -7 0 -13Z M-3.500 4 C-4 -3 -8 -7 -11 -4.500 C-13.500 -2 -12 2 -9 1.500 C-9.500 -1 -7 -1 -6.500 1.500 C-6.300 2.800 -6 3.500 -6 4Z M3.500 4 C4 -3 8 -7 11 -4.500 C13.500 -2 12 2 9 1.500 C9.500 -1 7 -1 6.500 1.500 C6.300 2.800 6 3.500 6 4Z M-7 5.200 H7 V7.400 H-7Z M-2 8.600 H2 C2 11 4 13 6 13.500 H-6 C-4 13 -2 11 -2 8.600Z'));
const crown = (x, y, s) => g(x, y, s, p('M-11 8 H11 V11.500 H-11Z M-11 6 L-13 -5 C-9 -3 -7 -3 -5.500 -6 C-4 -3.500 -2 -4.500 0 -9 C2 -4.500 4 -3.500 5.500 -6 C7 -3 9 -3 13 -5 L11 6Z M-1.100 -15.500 H1.100 V-13.400 H3.200 V-11.400 H1.100 V-9 H-1.100 V-11.400 H-3.200 V-13.400 H-1.100Z') + '<circle cx="-13" cy="-7.300" r="1.900"/><circle cx="13" cy="-7.300" r="1.900"/>');
const sei = (x, y) => [18, 12.5, 7].map((r, i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#1B212E" stroke="${INK}" stroke-opacity="${0.3 - i * 0.04}" stroke-width="1.200"/>`).join('');
// e. Drapeau au trait : la géométrie du drapeau en quelques lignes fines.
const sets = {
  fr: {
    a: () => svg(line(g(56, 292, 1.02, T.eiffel) + g(334, 292, 0.94, T.arc), 0.42, 1.35)),
    b: () => withRibbon([[BLUE, 1 / 3], [WHITE, 1 / 3], [RED, 1 / 3]]),
    c: () => svg('<ellipse cx="28" cy="160" rx="150" ry="190" fill="url(#h1)"/><ellipse cx="195" cy="160" rx="130" ry="200" fill="url(#h2)"/><ellipse cx="362" cy="160" rx="150" ry="190" fill="url(#h3)"/>', glow('h1', '#3F66D8', 0.62) + glow('h2', '#FFFFFF', 0.24) + glow('h3', '#DB3E52', 0.58)),
    d: () => motif(44, 52, `<g fill="${INK}" opacity="0.200">${lys(11, 14, 0.68)}${lys(33, 40, 0.68)}</g>`),
    e: () => svg(line(p('M44 -5 V325 M56 -5 V325'), 0.85, 2, BLUE) + line(p('M68 -5 V325 M322 -5 V325'), 0.45, 1.6, WHITE) + line(p('M334 -5 V325 M346 -5 V325'), 0.8, 2, RED)),
    f: () => svg(`<rect y="286" width="${W}" height="34" fill="#0D1119"/><g fill="#0D1119">${g(54, 288, 0.98, p(S.eiffel))}${g(338, 288, 1, p('M-36 0 V-70 H-33 V-82 H33 V-70 H36 V0 H14 V-28 A14 14 0 0 0 -14 -28 V0 Z'))}${[0, 92, 130, 176, 214, 258].map((x, i) => p(`M${x} 288 V${270 - i % 3 * 4} L${x + 5} ${262 - i % 3 * 4} H${x + 36} L${x + 41} ${270 - i % 3 * 4} V288Z`)).join('')}</g>`, '') .replace('<rect y="286"', '<ellipse cx="195" cy="300" rx="260" ry="150" fill="url(#h)"/><rect y="286"').replace('</defs>', glow('h', '#93A8DC', 0.85) + '</defs>'),
  },
  en: {
    a: () => svg(line(g(54, 292, 1, T.ben) + g(335, 292, 1.1, T.phone), 0.42, 1.35)),
    b: () => withRibbon([[BLUE, 0.3], [WHITE, 0.1], [RED, 0.2], [WHITE, 0.1], [BLUE, 0.3]]),
    c: () => svg('<g filter="url(#s)"><path d="M-10 -8 L400 328 M400 -8 L-10 328" stroke="#FFFFFF" stroke-opacity="0.150" stroke-width="34"/><path d="M195 -20 V340 M-20 160 H410" stroke="#FFFFFF" stroke-opacity="0.200" stroke-width="74"/><path d="M195 -20 V340 M-20 160 H410" stroke="#DB3E52" stroke-opacity="0.600" stroke-width="36"/></g>', soft).replace('<g filter', '<rect width="390" height="320" fill="#3F66D8" opacity="0.300"/><g filter'),
    d: () => motif(46, 52, `<g fill="${INK}" opacity="0.200">${crown(11.5, 15, 0.66)}${crown(34.5, 41, 0.66)}</g>`),
    e: () => svg(line(p('M-10 2 L400 318 M400 2 L-10 318'), 0.3, 1.6, BLUE) + line(p('M-10 -12 L400 304 M400 -12 L-10 304 M-10 16 L400 332 M400 16 L-10 332'), 0.24, 1.3, WHITE) + `<rect y="128" width="${W}" height="64" fill="#1B212E"/>` + line(p('M-5 132 H395 M-5 188 H395'), 0.45, 1.6, WHITE) + line(p('M-5 142 H395 M-5 178 H395'), 0.8, 1.8, RED)),
    f: () => svg(`<ellipse cx="195" cy="300" rx="260" ry="150" fill="url(#h)"/><rect y="286" width="${W}" height="34" fill="#0D1119"/><g fill="#0D1119">${g(52, 288, 0.94, p(S.ben))}${[66, 88, 110].map(x => p(`M${x} 288 V${254} l7 -12 l7 12 V288Z`)).join('')}<path d="M300 288 V196 L313 168 L326 196 V288Z M352 288 V196 L365 168 L378 196 V288Z M313 214 H365 V221 H313Z M290 262 H390 V269 H290Z M313 262 Q339 262 352 222 L356 222 Q345 268 313 268Z"/></g>`, glow('h', '#93A8DC', 0.85)),
  },
  ja: {
    a: () => svg(line(g(56, 292, 1, T.pagoda) + g(334, 292, 0.76, T.fuji), 0.42, 1.35) + line('<circle cx="344" cy="204" r="16"/>', 0.7, 1.4, RED)),
    b: () => withRibbon([[WHITE, 0.38], [RED, 0.24], [WHITE, 0.38]]),
    c: () => svg(`<rect width="${W}" height="${H}" fill="#FFFFFF" opacity="0.070"/><circle cx="195" cy="158" r="196" fill="url(#h1)"/>`, `<radialGradient id="h1"><stop offset="0" stop-color="#DB3E52" stop-opacity="0.800"/><stop offset="0.620" stop-color="#DB3E52" stop-opacity="0.480"/><stop offset="1" stop-color="#DB3E52" stop-opacity="0"/></radialGradient>`),
    d: () => motif(36, 18, Array.from({ length: 6 }, (_, j) => [-1, 0, 1].map(i => sei(i * 36 + 18 + (j % 2) * 18, j * 9 + 9)).join('')).join('')),
    e: () => svg(line('<circle cx="195" cy="158" r="151"/>', 0.8, 2, RED) + line('<circle cx="195" cy="158" r="160"/>', 0.28, 1.3, WHITE)),
    f: () => svg(`<ellipse cx="195" cy="300" rx="260" ry="150" fill="url(#h)"/><circle cx="346" cy="196" r="20" fill="#C95563" opacity="0.800"/><rect y="286" width="${W}" height="34" fill="#0D1119"/><path d="M252 288 C290 276 312 250 322 228 Q327 223 332 226 Q337 222 342 228 C352 250 372 276 410 288Z" fill="#0D1119"/><g fill="#0D1119">${g(54, 288, 1, p(S.pagoda))}</g>`, glow('h', '#93A8DC', 0.85)),
  },
};
for (const [k, set] of Object.entries(sets)) for (const n of 'abcdef') writeFileSync(new URL(`${k}-${n}.svg`, OUT), set[n]().replace(/(\.\d*?[1-9])0+(?=[^\d])/g, '$1').replace(/\.0+(?=[^\d])/g, ''));
console.log('18 fonds écrits');
