// Contrôle des pages publiques : titres et descriptions uniques, un seul H1, données structurées lisibles, adresse
// officielle, prix datés, liens internes valides et plan du site complet. Usage : node tools/seo/test_pages.mjs
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const WEB = fileURLToPath(new URL('../../web/', import.meta.url)), SITE = 'https://dropicards.fr';
const errors = [], bad = (u, m) => errors.push(u + ' : ' + m);
const urls = [...readFileSync(WEB + 'sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(SITE, ''));
const titles = new Map(), descs = new Map(), checked = new Map();
const exists = h => { if (!checked.has(h)) { const p = WEB + decodeURIComponent(h.replace(/[?#].*$/, '')).slice(1); checked.set(h, existsSync(p) && (!statSync(p).isDirectory() || existsSync(p + '/index.html'))); } return checked.get(h); };
if (urls.length < 200) bad('sitemap.xml', 'seulement ' + urls.length + ' adresses');
if (/noindex/.test(readFileSync(WEB + 'index.html', 'utf8'))) bad('/', 'encore interdite à Google');
if (!readFileSync(WEB + 'robots.txt', 'utf8').includes(SITE + '/sitemap.xml')) bad('robots.txt', 'plan du site absent');
for (const u of urls) {
  const h = readFileSync(WEB + u.slice(1) + 'index.html', 'utf8');
  const title = (/<title>([^<]+)</.exec(h) || [])[1] || '', desc = (/<meta name="description" content="([^"]+)"/.exec(h) || [])[1] || '';
  if (!title || titles.has(title)) bad(u, 'titre absent ou déjà pris par ' + titles.get(title)); titles.set(title, u);
  if (!desc || descs.has(desc)) bad(u, 'description absente ou déjà prise par ' + descs.get(desc)); descs.set(desc, u);
  if ((h.match(/<h1[\s>]/g) || []).length !== 1) bad(u, 'il faut un seul H1');
  if (!h.includes(`<link rel="canonical" href="${SITE + u}">`)) bad(u, 'adresse officielle absente');
  if (/noindex/.test(h)) bad(u, 'interdite à Google');
  if (!/ffili/.test(h)) bad(u, 'mention de non-affiliation absente');
  for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) try { JSON.parse(m[1]); } catch (e) { bad(u, 'données structurées illisibles'); }
  if (u !== '/decouvrir/') {
    if (/NaN|undefined|\[object/.test(h)) bad(u, 'valeur non remplie');
    if (/<th>Cardmarket/.test(h) && !/Prix relevés le/.test(h)) bad(u, 'prix sans date');
    for (const m of h.matchAll(/(?:href|src)="(\/[^"]*)"/g)) if (!exists(m[1])) bad(u, 'lien cassé ' + m[1]);
  }
}
if (errors.length) { console.error(errors.slice(0, 40).join('\n') + '\n' + errors.length + ' erreur(s)'); process.exit(1); }
console.log(urls.length + ' pages contrôlées, aucune erreur.');
