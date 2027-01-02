// Pages publiques de prix (2026-12-23, porteur : « optimise tout ce qui est référencement de Dropicards »).
// Génère, à partir du catalogue de l'app (web/data/cards.json), des pages HTML simples que Google peut lire sans
// ouvrir l'app : /cartes/ (toutes les extensions), une page par extension, une page par Pokémon, « Les plus chères »,
// les guides (tools/seo/guides/*.html), le plan du site (sitemap.xml), robots.txt et la page 404.
// Usage : node tools/seo/build_pages.mjs   (aucune dépendance ; relancé chaque lundi par .github/workflows/seo.yml)
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), WEB = ROOT + 'web/', HERE = ROOT + 'tools/seo/';
const SITE = 'https://dropicards.fr', APP_ID = '6843051391', STORE = 'https://apps.apple.com/fr/app/dropicards/id' + APP_ID;
const read = p => readFileSync(p, 'utf8');
const doc = JSON.parse(read(WEB + 'data/cards.json'));
const cal = JSON.parse(read(WEB + 'data/calendar.json'));
const logos = JSON.parse(read(WEB + 'data/logos-local.json')).p;
const F = {}; doc.fields.forEach((k, i) => { F[k] = i; });

// ——— Même cote que l'app : les réglages sont lus dans tools/web/catalog.js, jamais recopiés ———
const catalogJs = read(ROOT + 'tools/web/catalog.js');
const grab = re => { const m = re.exec(catalogJs); if (!m) throw new Error('Règle introuvable dans tools/web/catalog.js : ' + re); return m[1]; };
const SPREAD = Number(grab(/COTE_SPREAD = ([\d.]+)/)), MULT = Number(grab(/COTE_MULT = ([\d.]+)/)), CONFIRM = Number(grab(/COTE_CONFIRM = ([\d.]+)/));
const CLASSIC_30 = [...grab(/const CLASSIC_30 = \[([\s\S]*?)\]/).matchAll(/'([^']+)'/g)].map(m => m[1]);
const PARENT = { '30th-c': '30th', cel25cc: 'cel25' };
// Logos absents de TCGdex (web/img/logo-*.webp), et deux noms du catalogue mal orthographiés.
const LOGOS = Object.fromEntries([...grab(/const SET_LOGO_LOCAL = \{([^}]*)\}/).matchAll(/'?([\w-]+)'?: '([^']+)'/g)].map(m => [m[1], '/img/' + m[2] + '.webp']));
doc.sets.bw8[0] = 'Tempête Plasma'; doc.sets.dp4[0] = 'Duels au Sommet';
const num = v => typeof v === 'number' && v > 0;
const dup = new Set(), seen = {};
doc.cards.forEach(r => { if (r[F.cm] >= 20) (seen[[r[F.set], r[F.cm], r[F.avg30], r[F.avg7]].join('|')] ||= []).push(r[F.id]); });
Object.values(seen).forEach(l => { if (l.length > 1) l.forEach(id => dup.add(id)); });
const prices3 = r => [r[F.cm], r[F.avg30], r[F.avg7]].filter(num);
const refOf = r => { if (dup.has(r[F.id])) return 0; return [r[F.cm], r[F.avg7], r[F.avg30]].find(num) || 0; };
const ranked = r => {
  const v = prices3(r), k = refOf(r) * MULT, t = r[F.tcp];
  return (r[F.q] !== 1 && (v.length < 2 || Math.max(...v) / Math.min(...v) <= SPREAD)) || (k > 0 && num(t) && k <= CONFIRM * t && t <= CONFIRM * k);
};

// Cote d'après les ventes eBay relevées (même règle que coteEbay, catalog.js), sans limite de durée.
const EBAY_ON = grab(/COTE_EBAY_ON = (\w+)/) === 'true', EBAY = JSON.parse(read(new URL('../../web/data/ebay-sold.json', import.meta.url)));
// Arrondi de l'app (coteRound, catalog.js) : à l'euro dès 20 €, au dixième en dessous.
const coteRound = v => { const c = Math.round(v * 100) / 100; return c >= 20 ? Math.round(c) : c < 0.05 ? c : Math.round(c * 10 + 1e-9) / 10; };
const coteOf = c => { const v = EBAY_ON && EBAY.cards[c.id]; return v ? coteRound(v.cote || v.avg * EBAY.coef) : coteRound(c.ref * MULT); };

// ——— Outils ———
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fold = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/♀/g, ' femelle').replace(/♂/g, ' male').replace(/[^a-z0-9]+/g, ' ').trim();
const slug = t => fold(t).replace(/ /g, '-');
const eur = v => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: v >= 1000 || Number.isInteger(v) ? 0 : 2, minimumFractionDigits: v >= 1000 || Number.isInteger(v) ? 0 : 2 }).format(v);
const nb = v => new Intl.NumberFormat('fr-FR').format(v);
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateFr = d => { const [y, m, j] = d.split('-').map(Number); return (j ? (j === 1 ? '1er ' : j + ' ') : '') + MOIS[m - 1] + ' ' + y; };
const DAY = doc.generated.slice(0, 10), DAY_FR = dateFr(DAY);
const plural = (n, s, p) => nb(n) + ' ' + (n > 1 ? p || s + 's' : s);
const cut = (parts, max) => { let o = ''; for (const p of parts) { if ((o + p).length > max) break; o += p; } return o.trim(); };

// ——— Extensions ———
const FR_DATES = {}; cal.items.forEach(it => { if (it.set && it.status === 'sortie' && /^\d{4}-\d{2}(-\d{2})?$/.test(it.date || '')) FR_DATES[it.set] = it.date; });
const byId = {}; doc.cards.forEach(r => { byId[r[F.id]] = r; });
const cards = doc.cards.map(r => {
  const id = r[F.id], s = doc.sets[r[F.set]], m = /^30th-c-(\d{3})$/.exec(id), o = m && byId[CLASSIC_30[Number(m[1]) - 1]];
  const src = o || r, off = (o ? doc.sets[o[F.set]] : s)[4], n = String(src[F.num] || '');
  return { r, id, name: r[F.name], set: PARENT[r[F.set]] || r[F.set], own: r[F.set], no: n + (off && /^\d+$/.test(n) ? '/' + off : ''), n: parseInt(n, 10) || 9999,
    rarity: r[F.rarity] === 'Sans Rareté' || !r[F.rarity] ? (o ? 'Collection Classique' : '') : r[F.rarity], en: !o && r[F.lang] === 'en', ed1: r[F.ed1] === 1, unl: r[F.ed1] === 1 && num(r[F.cmh]) ? r[F.cmh] : 0, img: src[F.img], ref: refOf(r), rank: ranked(r) };
});
const bySet = {}; cards.forEach(c => { (bySet[c.set] ||= []).push(c); });
const used = new Set();
const sets = Object.keys(doc.sets).filter(id => doc.sets[id][5] === 'fr' && bySet[id] && !PARENT[id] && !/^tk-|^(mee|sve|xya)$/.test(id)).map(id => {
  const s = doc.sets[id], date = FR_DATES[id] || s[2];
  let sl = slug(s[0].replace(/^EX /, 'EX ')); if (['les-plus-cheres', 'pokemon'].includes(sl) || used.has(sl)) sl += '-' + slug(id); used.add(sl);
  const list = bySet[id].slice().sort((a, b) => (a.own === id ? 0 : 1) - (b.own === id ? 0 : 1) || a.n - b.n);
  return { id, name: s[0], serie: s[1], date, logo: LOGOS[id] || (logos[s[3]] ? '/img/logos/' + logos[s[3]][0] : ''), list, url: '/cartes/' + sl + '/', top: list.filter(c => c.ref && c.rank).sort((a, b) => b.ref - a.ref) };
}).sort((a, b) => (a.date < b.date ? 1 : -1));
const setById = Object.fromEntries(sets.map(s => [s.id, s]));

// ——— Pokémon : ceux qui ont assez de cartes pour une page utile ———
const MIN_CARDS = 25;
const species = read(HERE + 'pokemon-fr.csv').trim().split('\n').map(l => { const i = l.indexOf(','); return { n: Number(l.slice(0, i)), name: l.slice(i + 1).trim() }; });
const byWord = {}; species.forEach(p => { p.key = fold(p.name); p.list = []; (byWord[p.key.split(' ')[0]] ||= []).push(p); });
cards.forEach(c => {
  c.mons = [];
  if (/^Lien Spirituel/i.test(c.name) || /^Énergie/.test(c.name)) return;
  const f = ' ' + fold(c.name) + ' ';
  f.trim().split(' ').forEach(w => (byWord[w] || []).forEach(p => { if (f.includes(' ' + p.key + ' ') && !c.mons.includes(p)) { c.mons.push(p); p.list.push(c); } }));
});
const mons = species.filter(p => p.list.length >= MIN_CARDS);
mons.forEach(p => { p.url = '/cartes/pokemon/' + slug(p.name) + '/'; p.top = p.list.filter(c => c.ref && c.rank).sort((a, b) => b.ref - a.ref); });

// ——— Gabarit ———
const css = read(HERE + 'pages.css'), CSS_V = createHash('sha256').update(css).digest('hex').slice(0, 8);
const pages = [];
const ORG = { '@type': 'Organization', '@id': SITE + '/#org', name: 'Dropicards', url: SITE + '/', logo: SITE + '/icons/icon-512.png' };
// Espaces insécables avant la ponctuation double et dans les guillemets.
const nbsp = t => t.replace(/ ([:;?!»€])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/n° /g, 'n°\u00a0');
function layout({ url, title, desc, crumbs, body: raw, robots, type }) {
  const body = nbsp(raw);
  if (title.length > 65) throw new Error('Titre trop long (' + title.length + ') : ' + title);
  if (desc.length > 160) throw new Error('Description trop longue (' + desc.length + ') : ' + desc);
  const trail = [['Accueil', '/decouvrir/'], ...crumbs];
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': type || 'CollectionPage', '@id': SITE + url, url: SITE + url, name: title, description: desc, inLanguage: 'fr-FR', ...(type === 'Article' ? { headline: title, datePublished: '2026-12-23', author: ORG, publisher: ORG, image: SITE + '/decouvrir/assets/img/og-dropicards.jpg' } : { dateModified: DAY, publisher: ORG }) },
    { '@type': 'BreadcrumbList', itemListElement: trail.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: SITE + (u || url) })) } ] };
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${robots ? `<meta name="robots" content="${robots}">` : `<link rel="canonical" href="${SITE + url}">`}
<meta name="theme-color" content="#FFD60A">
<meta name="apple-itunes-app" content="app-id=${APP_ID}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Dropicards"><meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE + url}">
<meta property="og:image" content="${SITE}/decouvrir/assets/img/og-dropicards.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icons/favicon-32.png" type="image/png">
<link rel="preload" href="/decouvrir/assets/fonts/bricolage-grotesque-latin-standard-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/cartes/pages.css?v=${CSS_V}">
${robots ? '' : `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n`}</head>
<body>
<header class="hd"><a href="/decouvrir/"><img src="/decouvrir/assets/img/dropicards-header.png" alt="Dropicards" width="192" height="26"></a>
<nav aria-label="Navigation principale"><a href="/cartes/">Extensions</a><a href="/cartes/pokemon/">Pokémon</a><a href="/cartes/les-plus-cheres/">Les plus chères</a><a href="/guides/">Guides</a></nav></header>
<main>
${crumbs.length ? `<nav class="fil" aria-label="Fil d'Ariane">${trail.map(([n, u], i) => i < trail.length - 1 ? `<a href="${u}">${esc(n)}</a>` : `<span aria-current="page">${esc(n)}</span>`).join(' › ')}</nav>` : ''}
${body}
</main>
<footer class="ft"><p><a href="/cartes/">Prix des cartes par extension</a> <a href="/cartes/pokemon/">Prix par Pokémon</a> <a href="/cartes/les-plus-cheres/">Cartes les plus chères</a> <a href="/guides/">Guides</a> <a href="/decouvrir/">L'app Dropicards</a> <a href="/mentions-legales.html">Mentions légales</a> <a href="/confidentialite.html">Confidentialité</a></p>
<p>Dropicards est une application indépendante, non affiliée à Nintendo, GAME FREAK, The Pokémon Company ou Cardmarket. Catalogue et visuels : TCGdex.</p></footer>
</body>
</html>
`;
}
const emit = (url, html, lastmod) => {
  mkdirSync(WEB + url.slice(1), { recursive: true });
  writeFileSync(WEB + url.slice(1) + 'index.html', html);
  pages.push([url, lastmod]);
};
const CTA = t => `<aside class="cta"><p><b>${t}</b> Avec Dropicards, tu scannes tes cartes, tu suis leur cote chaque jour et tu vois ce que vaut toute ta collection. Gratuit sur iPhone et dans le navigateur.</p><p><a class="btn" href="${STORE}">Télécharger sur l'App Store</a> <a class="btn btn--b" href="/?app=1">Ouvrir la version web</a></p></aside>`;
const METHOD = `<section class="note"><h2>D'où viennent ces prix ?</h2><p>Prix relevés le ${DAY_FR} ; cette page est mise à jour chaque semaine, l'app chaque jour. « Cardmarket » est la tendance des ventes, toutes langues confondues. La « cote Dropicards » est ce prix, arrondi ; pour les cartes dont nous avons relevé les ventes réussies sur eBay, elle vient de ces ventes. Ce sont des repères pour une carte en bon état, pas une offre d'achat : l'état, la langue et l'édition changent le prix réel.</p></section>`;
const thumb = c => !c.img ? '' : c.img.startsWith('en/dc/') ? '/img/local/' + c.img.replace(/\//g, '_') + '-low.webp' : c.img.startsWith('ptcg:') ? 'https://images.pokemontcg.io/' + c.img.slice(5) + '.png' : c.img.startsWith('sdx:') ? 'https://images.scrydex.com/pokemon/' + c.img.slice(4) + '/small' : 'https://assets.tcgdex.net/' + c.img + '/low.webp';
const priceTd = c => c.ref ? `<td>${eur(c.ref)}${c.rank ? '' : '<abbr title="Prix à confirmer">*</abbr>'}</td><td>${eur(coteOf(c))}</td>` : '<td>—</td><td>—</td>';
const tag = c => (c.en ? ' <small>(anglais)</small>' : '') + (c.ed1 ? ' <small>(Édition 1)</small>' : '');
const nameOf = c => esc(c.name) + tag(c);
const pick = l => l.filter(c => c.img).slice(0, 10);
const setLink = c => setById[c.set] ? `<a href="${setById[c.set].url}">${esc(setById[c.set].name)}</a>` : esc(doc.sets[c.own][0]);
const hasSpread = l => l.some(c => c.ref && !c.rank) ? '<p class="mute">* Prix très variable ou encore mal connu, à confirmer.</p>' : '';
const topGrid = (list, withSet) => `<ol class="top">${list.map(c => `<li>${thumb(c) ? `<img src="${thumb(c)}" alt="Carte Pokémon ${esc(c.name)} ${esc(c.no)}, ${esc(doc.sets[c.own][0])}" width="245" height="337" loading="lazy" decoding="async">` : ''}<b>${nameOf(c)}</b><span>${withSet ? setLink(c) + ' · ' : ''}n° ${esc(c.no)}</span><strong>${eur(c.ref)}</strong></li>`).join('')}</ol>`;

const wipe = d => { if (existsSync(WEB + d)) rmSync(WEB + d, { recursive: true }); mkdirSync(WEB + d, { recursive: true }); };
wipe('cartes'); wipe('guides');
writeFileSync(WEB + 'cartes/pages.css', css);

// ——— Une page par extension ———
sets.forEach((s, i) => {
  const n = s.list.length, best = s.top[0], total = s.list.reduce((t, c) => t + c.ref, 0), priced = s.list.filter(c => c.ref).length;
  const rar = {}; s.list.forEach(c => { if (c.rarity) rar[c.rarity] = (rar[c.rarity] || 0) + 1; });
  const over = s.list.filter(c => c.ref >= 10 && c.rank).length, linked = new Set();
  const cell = c => { const p = c.mons.find(m => m.url && !linked.has(m)); if (!p) return nameOf(c); linked.add(p); return `<a href="${p.url}">${esc(c.name)}</a>` + tag(c); };
  const nm = s.name;
  let title = `${nm} : liste des cartes Pokémon et prix`; if (title.length > 60) title = `${nm} : cartes et prix`; if (title.length > 65) title = nm.slice(0, 48).trim() + ' : cartes et prix';
  const desc = cut([`Les ${n} cartes de ${s.name} avec leur prix Cardmarket.`, best ? ` Jusqu'à ${eur(best.ref)} pour ${best.name}.` : '', ' Liste complète, numéros et raretés.', ' Mise à jour chaque semaine.'], 155);
  const near = [sets[i - 1], sets[i + 1], ...sets.filter(x => x.serie === s.serie && x !== s)].filter(Boolean).filter((x, k, a) => a.indexOf(x) === k).slice(0, 10);
  emit(s.url, layout({ url: s.url, title, desc, crumbs: [['Extensions', '/cartes/'], [s.name, '']], body: `
${s.logo ? `<img class="logo" src="${s.logo}" alt="Logo de l'extension Pokémon ${esc(s.name)}" height="70">` : ''}
<h1>${esc(s.name)} : <em>liste des cartes et prix</em></h1>
<p class="lead">${esc(s.name)} compte ${plural(n, 'carte')}${s.name === s.serie ? '' : ` et fait partie de la série ${esc(s.serie)}`}. Sortie : ${dateFr(s.date)}.${best ? ` Parmi les cartes au prix bien établi, la plus chère est ${esc(best.name)}${best.ed1 ? ' Édition 1' : ''} (n° ${esc(best.no)}), à ${eur(best.ref)} sur Cardmarket.` : ''}${priced > n * .8 ? ` Un exemplaire de chaque carte représente environ ${eur(Math.round(total))}, et ${over ? plural(over, 'carte vaut', 'cartes valent') + ' 10 € ou plus' : 'aucune carte n\'atteint 10 €'}.` : ''}</p>
${s.top.length > 5 ? `<h2>Les cartes les plus chères de ${esc(s.name)}</h2>${topGrid(pick(s.top))}` : ''}
${CTA('Tu as des cartes de cette extension ?')}
<h2>Toutes les cartes de ${esc(s.name)}</h2>
${Object.keys(rar).length > 1 ? `<p class="mute">${Object.entries(rar).sort((a, b) => b[1] - a[1]).map(([k, v]) => esc(k) + ' : ' + v).join(' · ')}</p>` : ''}
<div class="tw"><table><thead><tr><th>N°</th><th>Carte</th><th>Rareté</th><th>Cardmarket</th><th>Cote Dropicards</th></tr></thead><tbody>
${s.list.map(c => `<tr><td>${esc(c.no)}</td><td>${cell(c)}</td><td>${esc(c.rarity)}</td>${priceTd(c)}</tr>`).join('\n')}
</tbody></table></div>
${hasSpread(s.list)}
${s.list.some(c => c.unl) ? `<h2>Édition 1 ou tirage illimité ?</h2><p>Les prix ci-dessus concernent le premier tirage du Set de Base, avec le tampon « Édition 1 » sous l'illustration, à gauche. Sans ce tampon, ta carte vaut beaucoup moins. Voici la tendance Cardmarket des cartes sans tampon :</p><div class="tw"><table><thead><tr><th>N°</th><th>Carte</th><th>Édition 1</th><th>Tirage illimité</th></tr></thead><tbody>${s.list.filter(c => c.unl).sort((a, b) => b.unl - a.unl).slice(0, 20).map(c => `<tr><td>${esc(c.no)}</td><td>${esc(c.name)}</td><td>${c.ref ? eur(c.ref) : '—'}</td><td>${eur(c.unl)}</td></tr>`).join('')}</tbody></table></div>` : ''}
${METHOD}
<h2>Autres extensions</h2><ul class="liens">${near.map(x => `<li><a href="${x.url}">${esc(x.name)}</a></li>`).join('')}</ul>` }), DAY);
});

// ——— Une page par Pokémon ———
mons.forEach(p => {
  const l = p.list.slice().sort((a, b) => b.ref - a.ref), best = p.top[0], n = l.length, vals = l.map(c => c.ref).filter(Boolean).sort((a, b) => a - b), mid = vals[Math.floor(vals.length / 2)];
  const count = new Set(l.map(c => c.set)).size;
  const cheap = l.filter(c => c.ref && c.rank).slice(-1)[0];
  const desc = cut([`Prix de ${n} cartes ${p.name} en euros.`, best ? ` Exemple : ${best.name} ${doc.sets[best.own][0]}, ${eur(best.ref)}.` : '', ' Extension, numéro et cote de chaque carte.'], 155);
  const kin = mons.filter(x => x !== p).sort((a, b) => Math.abs(a.n - p.n) - Math.abs(b.n - p.n)).slice(0, 10);
  emit(p.url, layout({ url: p.url, title: `Carte ${p.name} : prix et cote de toutes ses cartes`, desc, crumbs: [['Pokémon', '/cartes/pokemon/'], [p.name, '']], body: `
<h1>Carte ${esc(p.name)} : <em>prix et cote</em></h1>
<p class="lead">Il existe ${plural(n, 'carte')} ${esc(p.name)} dans notre catalogue, réparties sur ${plural(count, 'extension')}.${best ? ` Parmi celles au prix bien établi, la plus chère est ${esc(best.name)} (${esc(doc.sets[best.own][0])}${best.ed1 ? ', Édition 1' : ''}, n° ${esc(best.no)}), à ${eur(best.ref)} sur Cardmarket.` : ''}${mid ? ` La moitié des cartes ${esc(p.name)} valent moins de ${eur(mid)}` + (cheap ? `, et la moins chère se trouve autour de ${eur(cheap.ref)}` : '') + '.' : ''}</p>
${p.top.length ? `<h2>Les cartes ${esc(p.name)} les plus chères</h2>${topGrid(pick(p.top), true)}` : ''}
${CTA(`Tu as une carte ${esc(p.name)} ?`)}
<h2>Quel ${esc(p.name)} as-tu ?</h2><p>Le nom ne suffit pas : compare le numéro imprimé en bas de ta carte avec la colonne « N° ». Deux cartes ${esc(p.name)} presque identiques peuvent avoir des prix très différents.</p>
<div class="tw"><table><thead><tr><th>Carte</th><th>Extension</th><th>N°</th><th>Rareté</th><th>Cardmarket</th><th>Cote Dropicards</th></tr></thead><tbody>
${l.map(c => `<tr><td>${nameOf(c)}</td><td>${setLink(c)}</td><td>${esc(c.no)}</td><td>${esc(c.rarity)}</td>${priceTd(c)}</tr>`).join('\n')}
</tbody></table></div>
${hasSpread(l)}
${METHOD}
<h2>Autres Pokémon</h2><ul class="liens">${kin.map(x => `<li><a href="${x.url}">${esc(x.name)}</a></li>`).join('')}</ul>` }), DAY);
});

// ——— Accueils : extensions, Pokémon, plus chères ———
const series = []; sets.forEach(s => { let g = series.find(x => x.name === s.serie); if (!g) series.push(g = { name: s.serie, list: [] }); g.list.push(s); });
emit('/cartes/', layout({ url: '/cartes/', title: 'Prix des cartes Pokémon : la cote par extension', desc: `Liste et prix de ${nb(sets.reduce((t, s) => t + s.list.length, 0))} cartes Pokémon, classées par extension, du Set de Base à ${sets[0].name}. Prix Cardmarket en euros.`, crumbs: [['Extensions', '']], body: `
<h1>Prix des cartes Pokémon : <em>la cote par extension</em></h1>
<p class="lead">Choisis une extension pour voir toutes ses cartes avec leur numéro, leur rareté et leur prix en euros. Tu cherches un Pokémon précis ? Passe par <a href="/cartes/pokemon/">la liste des Pokémon</a>.</p>
${series.map(g => `<h2>${esc(g.name)}</h2><ul class="sets">${g.list.map(s => `<li><a href="${s.url}">${s.logo ? `<img src="${s.logo}" alt="" height="44" loading="lazy">` : ''}<b>${esc(s.name)}</b></a><span>${dateFr(s.date)} · ${plural(s.list.length, 'carte')}${s.top[0] ? `<br>Jusqu'à ${eur(s.top[0].ref)}` : ''}</span></li>`).join('')}</ul>`).join('\n')}
${CTA('Pas envie de chercher ?')}
${METHOD}` }), DAY);

const alpha = mons.slice().sort((a, b) => a.name.localeCompare(b.name, 'fr'));
emit('/cartes/pokemon/', layout({ url: '/cartes/pokemon/', title: 'Prix des cartes par Pokémon : Pikachu, Dracaufeu, Mewtwo…', desc: `Combien vaut ta carte Pikachu, Dracaufeu ou Évoli ? Le prix de toutes les cartes de ${mons.length} Pokémon, avec leur numéro et leur extension.`, crumbs: [['Pokémon', '']], body: `
<h1>Prix des cartes <em>par Pokémon</em></h1>
<p class="lead">Les ${mons.length} Pokémon qui ont le plus de cartes, avec le prix de chacune.</p>
<h2>Les plus collectionnés</h2><ul class="liens">${mons.slice().sort((a, b) => b.list.length - a.list.length).slice(0, 20).map(p => `<li><a href="${p.url}">${esc(p.name)}</a> <small>${p.list.length}</small></li>`).join('')}</ul>
<h2>De A à Z</h2><ul class="liens">${alpha.map(p => `<li><a href="${p.url}">${esc(p.name)}</a> <small>${p.list.length}</small></li>`).join('')}</ul>
${CTA('Tu ne reconnais pas ta carte ?')}` }), DAY);

const top = cards.filter(c => c.ref && c.rank && setById[c.set]).sort((a, b) => b.ref - a.ref).slice(0, 100);
emit('/cartes/les-plus-cheres/', layout({ url: '/cartes/les-plus-cheres/', title: `Les 100 cartes Pokémon les plus chères en ${DAY.slice(0, 4)}`, desc: cut([`Le top 100 des cartes Pokémon les plus chères sur Cardmarket.`, ` En tête : ${top[0].name} (${doc.sets[top[0].own][0]}), ${eur(top[0].ref)}.`, ' Prix en euros, mis à jour chaque semaine.'], 155), crumbs: [['Les plus chères', '']], body: `
<h1>Les 100 cartes Pokémon <em>les plus chères</em></h1>
<p class="lead">Ce classement suit les prix courants de Cardmarket pour les cartes sorties en français, hors cartes gradées et ventes aux enchères record. Les cartes au marché trop irrégulier n'y figurent pas.</p>
${topGrid(pick(top), true)}
${CTA('Une de ces cartes dort dans ton classeur ?')}
<h2>Le classement complet</h2><div class="tw"><table><thead><tr><th>Rang</th><th>Carte</th><th>Extension</th><th>N°</th><th>Cardmarket</th><th>Cote Dropicards</th></tr></thead><tbody>
${top.map((c, i) => `<tr><td>${i + 1}</td><td>${nameOf(c)}</td><td>${setLink(c)}</td><td>${esc(c.no)}</td>${priceTd(c)}</tr>`).join('\n')}
</tbody></table></div>
${METHOD}` }), DAY);

// ——— Guides : 1re ligne « <!-- {"slug","title","desc","h1","date"} --> », puis le texte ———
const guides = readdirSync(HERE + 'guides').filter(f => f.endsWith('.html')).sort().map(f => {
  const t = read(HERE + 'guides/' + f), m = /^<!-- (\{.*\}) -->\n([\s\S]*)$/.exec(t); return { ...JSON.parse(m[1]), body: m[2] };
});
const fill = t => t.replace(/href="@set:([^"]+)"/g, (_, id) => `href="${setById[id].url}"`).replace(/@CTA:([^@]+)@/g, (_, x) => CTA(x));
guides.forEach(g => {
  const url = '/guides/' + g.slug + '/';
  emit(url, layout({ url, title: g.title, desc: g.desc, type: 'Article', crumbs: [['Guides', '/guides/'], [g.short, '']], body: `<article class="g"><h1>${g.h1}</h1>${fill(g.body)}
<h2>À lire aussi</h2><ul>${guides.filter(x => x !== g).map(x => `<li><a href="/guides/${x.slug}/">${esc(x.short)}</a></li>`).join('')}<li><a href="/cartes/">Le prix des cartes par extension</a></li></ul></article>` }), g.date);
});
emit('/guides/', layout({ url: '/guides/', title: 'Guides pour collectionneurs de cartes Pokémon', desc: 'Connaître la valeur d\'une carte Pokémon, la scanner avec son téléphone, la faire grader : nos guides pratiques pour les collectionneurs.', crumbs: [['Guides', '']], body: `<h1>Guides <em>du collectionneur</em></h1>${guides.map(g => `<h2><a href="/guides/${g.slug}/">${esc(g.short)}</a></h2><p>${esc(g.desc)}</p>`).join('')}` }), guides.map(g => g.date).sort().pop());

// ——— 404, robots.txt, plan du site ———
writeFileSync(WEB + '404.html', layout({ url: '/404.html', robots: 'noindex', title: 'Page introuvable · Dropicards', desc: 'Cette page n\'existe pas ou a changé d\'adresse.', crumbs: [], body: '<h1>Page <em>introuvable</em></h1><p class="lead">Cette page n\'existe pas ou a changé d\'adresse.</p><p><a class="btn" href="/cartes/">Voir le prix des cartes</a> <a class="btn btn--b" href="/decouvrir/">Découvrir Dropicards</a></p>' }));
writeFileSync(WEB + 'robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync(WEB + 'sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[['/decouvrir/', ''], ...pages].map(([u, d]) => `<url><loc>${SITE + u}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
console.log(`${sets.length} extensions, ${mons.length} Pokémon, ${guides.length} guides, ${pages.length + 1} adresses au plan du site (prix du ${DAY}).`);
