// Visuels anglais et japonais de chaque carte (2027-01-01, porteur : « lorsque je choisis le drapeau japonais sur prix du
// marché, la carte change de visuel, que l'on ait vraiment la carte japonaise ; pareil pour les anglaises »).
// Japonais : les visuels des extensions japonaises (Scrydex, hébergeur de pokemontcg.io, déjà utilisé par l'app) sont comparés
// au dessin de nos cartes (empreintes de scan-print.js, les mêmes que le scan). Une carte japonaise n'est retenue que si son
// extension correspond à la nôtre, si son dessin est le même, et de préférence si elle porte le numéro imprimé connu
// (web/data/cards-jp.json, version dont l'app donne le prix). Sinon rien : l'app garde le visuel français et le dit.
// Anglais : visuel TCGdex de la même carte ; sinon Scrydex, même extension et même numéro, dessin vérifié.
// Sorties : web/data/img-ja.json { p: { carte: "sv2a-201" } }, web/data/img-en.json { no: [cartes sans visuel], alt: { carte: chemin } },
// planches de contrôle tools/visuels/apercu/. Cache : .cache/lang (GitHub Actions). Usage : node tools/visuels/lang_match.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const { chromium } = createRequire(ROOT + 'tools/web/package.json')('playwright-core');
const CACHE = ROOT + '.cache/lang/'; mkdirSync(CACHE + 'img', { recursive: true });
const SDX = 'https://images.scrydex.com/pokemon/', UA = { headers: { 'User-Agent': 'Dropicards/1.0 (+https://dropicards.fr)' } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SETS = ('adv1 adv2 adv3 adv4 adv5 base1 base2 base3 base4 bw1b bw1w bw2 bw3h bw3p bw4 bw5d bw5s bw6c bw7 bw8s bw8t bw9 cp1 cp2 cp3 cp4 cp5 cp6 dp3 dp6 ecard1 ecard2 ecard3 ecard4 ecard5 '
  + 'gym1 gym2 l1hg l1ss l2 l3 lp m1l m1s m2 m2a m3 m4 m5 m6 m6a mbg mc mf neo1 neo2 neo3 neo4 pcg1 pcg10 pcg2 pcg3 pcg4 pcg5 pcg6 pcg7 pcg8 pcg9 pt1 pt2 pt3 pt4 sm0 sm10 sm10a sm10b sm11 sm11a sm11b '
  + 'sm12 sm12a sm1m sm1p sm1s sm2k sm2l sm2p sm3h sm3n sm3p sm4a sm4p sm4s sm5m sm5p sm5s sm6 sm6a sm6b sm7 sm7a sm7b sm8 sm8a sm8b sm9 sm9a sm9b smp sv10 sv11b sv11w sv1a sv1s sv1v sv2a sv2d sv2p sv3 sv3a '
  + 'sv4a sv4k sv4m sv5a sv5k sv5m sv6 sv6a sv7 sv7a sv8 sv8a sv9 sv9a swsh10a swsh10b swsh10d swsh10p swsh11 swsh11a swsh12 swsh12a swsh1a swsh1h swsh1w swsh2 swsh2a swsh3 swsh3a swsh4 swsh4a swsh5a swsh5i '
  + 'swsh5r swsh6a swsh6h swsh6k swsh7d swsh7r swsh8 swsh8a swsh8b swsh9 swsh9a swshp vs1 web1 xy10 xy11c xy1x xy1y xy2 xy3 xy4 xy5t xy6 xy7 xy8b xy8r xy9').split(' ');
// Extensions japonaises absentes de la première recherche : lettres essayées (carte n° 1).
const MORE = [...'abcdefghijklmnopqrstuvwxyz'].flatMap(l => ['dp1', 'dp2', 'dp4', 'dp5', 'bw6', 'xy5', 'xy11'].map(p => p + l)).concat(['dp1', 'dp2', 'dp4', 'dp5', 'dp7', 'ebb', 'svp', 'mp', 'xyp', 'bwp', 'dpp', 'pcgp', 'advp']);

async function get(url, tries = 4) {
  for (let k = 0; k < tries; k++) {
    try {
      const r = await fetch(url, UA);
      if (r.ok) return Buffer.from(await r.arrayBuffer());
      if (r.status === 404) return null;
    } catch (e) { /* nouvel essai */ }
    await sleep(1500 * (k + 1));
  }
  return null;
}
const pool = async (list, n, fn) => { const q = list.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); })); };
const fileOf = id => CACHE + 'img/' + id + '.img';
const wait = await get(SDX + 'sv2a_ja-99999/small'), waitHash = createHash('sha1').update(wait).digest('hex');
if (!(await get(SDX + 'sv2a_ja-99998/small')).equals(wait)) { console.error('Image d’attente non reconnaissable : arrêt.'); process.exit(1); }
const real = b => !!b && b.length > 500 && createHash('sha1').update(b).digest('hex') !== waitHash;
const fetchSdx = async id => { const f = fileOf(id); if (existsSync(f)) return true; const b = await get(SDX + id + '/small'); if (!real(b)) return false; writeFileSync(f, b); return true; };

// 1. Visuels japonais, extension par extension : numéros 1, 2, 3… jusqu'à 15 numéros de suite sans carte.
const idx = existsSync(CACHE + 'sets.json') ? JSON.parse(readFileSync(CACHE + 'sets.json', 'utf8')) : {};
await pool(MORE, 8, async s => { if (!idx[s] && !SETS.includes(s) && await fetchSdx(s + '_ja-1')) { console.log('extension trouvée en plus :', s); SETS.push(s); } });
const fresh = /^(m\d|sv|mc)/; // extensions récentes relues à chaque passage
await pool(SETS.filter(s => !idx[s] || fresh.test(s)), 4, async s => {
  const got = []; let miss = 0;
  for (let i = 1; i <= 800 && miss < 15; i += 6) {
    const r = await Promise.all([0, 1, 2, 3, 4, 5].map(k => fetchSdx(s + '_ja-' + (i + k))));
    r.forEach((v, k) => { if (v) { got.push(i + k); miss = 0; } else miss++; });
  }
  idx[s] = got;
});
writeFileSync(CACHE + 'sets.json', JSON.stringify(idx));
const JP = Object.entries(idx).flatMap(([s, l]) => l.map(n => ({ id: s + '_ja-' + n, s: s, n: n })));
console.log(Object.keys(idx).length + ' extensions japonaises, ' + JP.length + ' visuels');

// 2. Nos cartes, et la liste anglaise de TCGdex.
const doc = JSON.parse(readFileSync(ROOT + 'web/data/cards.json', 'utf8')), F = {}; doc.fields.forEach((k, i) => { F[k] = i; });
const cards = doc.cards.map(r => ({ id: r[F.id], set: r[F.set], num: String(r[F.num] || ''), img: r[F.img] || '', name: r[F.name] }));
const enImg = {};
const enSets = JSON.parse(await get('https://api.tcgdex.net/v2/en/sets'));
if (enSets.length < 150) { console.error('Liste anglaise incomplète : arrêt.'); process.exit(1); }
await pool(enSets, 8, async s => { const b = await get('https://api.tcgdex.net/v2/en/sets/' + s.id); if (b) (JSON.parse(b).cards || []).forEach(c => { if (c.image) enImg[c.id] = c.image.replace('https://assets.tcgdex.net/', ''); }); });
const TABLE = { '30th': 'me55', '30th-c': 'me55c', cel25cc: 'cel25c', hgssp: 'hsp', 'sv10.5b': 'zsv10pt5', 'sv10.5w': 'rsv10pt5', '2011bw': 'mcd11', '2012bw': 'mcd12', '2014xy': 'mcd14', '2015xy': 'mcd15', '2016xy': 'mcd16',
  '2017sm': 'mcd17', '2018sm': 'mcd18', '2019sm': 'mcd19', '2021swsh': 'mcd21', '2022swsh': 'mcd22', '2023sv': 'mcd23', '2024sv': 'mcd24', fut2020: 'fut20', bog: 'bp', exu: 'ex10' }; // comme tools/tcgdex/ptcg.py
const norm = n => decodeURIComponent(n).replace(/(^|\D)0+(?=\d)/g, '$1').toUpperCase();
const sdxEn = c => {
  const short = c.set.replace(/^([a-z]+)0(\d)/, '$1$2'), L = TABLE[c.set] ? [TABLE[c.set]] : [...new Set([short, short.replace('.5', 'pt5'), short.replace('.', '')])].filter(x => x.indexOf('.') < 0);
  return /^tk-|-fr$/.test(c.set) ? [] : L.map(s => s + '-' + norm(c.num));
};
const isEn = p => /^(en\/|ptcg:|sdx:)/.test(p);
const lack = cards.filter(c => !isEn(c.img) && !enImg[c.id]), enTry = {};
await pool(lack, 8, async c => { for (const id of sdxEn(c)) if (await fetchSdx(id)) { enTry[c.id] = id; break; } });
console.log('anglais : ' + lack.length + ' cartes sans visuel TCGdex, ' + Object.keys(enTry).length + ' trouvées chez Scrydex');

// 3. Empreintes.
const ALG = createHash('sha1').update(readFileSync(ROOT + 'tools/web/scan-print.js')).digest('hex');
const pk = existsSync(CACHE + 'prints.json') ? JSON.parse(readFileSync(CACHE + 'prints.json', 'utf8')) : {}, pr = pk.alg === ALG ? pk.p : {};
const need = [...JP.map(j => j.id), ...Object.values(enTry)].filter(id => !pr[id]);
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const page = await (await b.newContext({ deviceScaleFactor: 1 })).newPage();
await page.setContent('<!doctype html><html><body></body></html>');
await page.addScriptTag({ content: readFileSync(ROOT + 'tools/web/scan-print.js', 'utf8') + '\nwindow.SP = ScanPrint;' });
const mime = f => { const h = f.subarray(0, 12).toString('latin1'); return h.startsWith('\x89PNG') ? 'png' : h.startsWith('RIFF') ? 'webp' : /ftypavi/.test(h) ? 'avif' : 'jpeg'; };
const data = id => { const f = readFileSync(fileOf(id)); return 'data:image/' + mime(f) + ';base64,' + f.toString('base64'); };
for (let i = 0; i < need.length; i += 150) {
  const part = need.slice(i, i + 150);
  const out = await page.evaluate(async list => {
    const res = [];
    for (const s of list) { try { const im = new Image(); im.src = s; await im.decode(); res.push(Array.from(SP.print(im, { sx: 0, sy: 0, sw: im.naturalWidth, sh: im.naturalHeight }))); } catch (e) { res.push(null); } }
    return res;
  }, part.map(data));
  part.forEach((id, k) => { if (out[k]) pr[id] = out[k]; });
}
writeFileSync(CACHE + 'prints.json', JSON.stringify({ alg: ALG, p: pr }));
const sp = JSON.parse(readFileSync(ROOT + 'web/data/scan-prints.json', 'utf8')), sb = Buffer.from(sp.b64, 'base64'), ours = {};
sp.ids.forEach((id, i) => { ours[id] = [0, 1, 2, 3].map(k => sb.readUInt32LE(i * 16 + k * 4)); });
const pop = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0xF0F0F0F) * 0x1010101) >>> 24; };
const dist = (p, q) => pop(p[0] ^ q[0]) + pop(p[1] ^ q[1]) + pop(p[2] ^ q[2]) + pop(p[3] ^ q[3]);

// Deuxième vérification, plus fine : l'illustration elle-même (empreintes seules : un autre Pokémon aux mêmes couleurs passait).
// Accord de 0 à 1 entre les deux illustrations (48 × 40 points, petits décalages essayés) et même couleur de carte.
const frUrl = p => p.startsWith('ptcg:') ? 'https://images.pokemontcg.io/' + p.slice(5) + '.png' : p.startsWith('sdx:') ? SDX + p.slice(4) + '/small' : 'https://assets.tcgdex.net/' + p + '/low.webp';
const frId = c => 'fr_' + createHash('sha1').update(c.img).digest('hex').slice(0, 20);
const fetchFr = async c => { const f = fileOf(frId(c)); if (existsSync(f)) return true; const b = await get(frUrl(c.img)); if (!b || b.length < 500) return false; writeFileSync(f, b); return true; };
await page.addScriptTag({ content: `
  const artCache = new Map(), ART = { x: 0.07, y: 0.09, w: 0.86, h: 0.43 }, M = 4, W = 48, H = 40;
  async function artOf(key, src) {
    if (artCache.has(key)) return artCache.get(key);
    const im = new Image(); im.src = src; await im.decode();
    const c = document.createElement('canvas'); c.width = W + 2 * M; c.height = H + 2 * M;
    const g = c.getContext('2d', { willReadFrequently: true }), iw = im.naturalWidth, ih = im.naturalHeight; g.imageSmoothingQuality = 'high';
    const zw = ART.w / W * (W + 2 * M), zh = ART.h / H * (H + 2 * M), zx = ART.x - ART.w / W * M, zy = ART.y - ART.h / H * M;
    g.drawImage(im, zx * iw, zy * ih, zw * iw, zh * ih, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data, l = [[], [], []];
    for (let i = 0; i < d.length; i += 4) { l[0].push(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); l[1].push(d[i] - d[i + 1]); l[2].push((d[i] + d[i + 1]) / 2 - d[i + 2]); }
    const k = document.createElement('canvas'); k.width = k.height = 1; const q = k.getContext('2d'); // couleur de la carte : bas de la carte
    q.drawImage(im, 0.06 * iw, 0.55 * ih, 0.88 * iw, 0.38 * ih, 0, 0, 1, 1); const m = q.getImageData(0, 0, 1, 1).data;
    const r = { l: l, c: [m[0] - m[1], (m[0] + m[1]) / 2 - m[2]] }; artCache.set(key, r); if (artCache.size > 900) artCache.delete(artCache.keys().next().value); return r;
  }
  function ncc(a, b, dx, dy) {
    const S = W + 2 * M; let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
    for (let y = M; y < M + H; y++) for (let x = M; x < M + W; x++) { const u = a[y * S + x], v = b[(y + dy) * S + x + dx]; n++; sa += u; sb += v; aa += u * u; bb += v * v; ab += u * v; }
    const va = aa - sa * sa / n, vb = bb - sb * sb / n; return va > 0 && vb > 0 ? (ab - sa * sb / n) / Math.sqrt(va * vb) : 0;
  }
  async function agree(list) {
    const out = [];
    for (const [ka, a, kb, b] of list) {
      try {
        const p = await artOf(ka, a), q = await artOf(kb, b); let best = -1, at = [0, 0];
        for (let dy = -M; dy <= M; dy++) for (let dx = -M; dx <= M; dx++) { const v = ncc(p.l[0], q.l[0], dx, dy); if (v > best) { best = v; at = [dx, dy]; } }
        const col = (ncc(p.l[1], q.l[1], at[0], at[1]) + ncc(p.l[2], q.l[2], at[0], at[1])) / 2, na = Math.hypot(...p.c), nb = Math.hypot(...q.c);
        const hue = na > 25 && nb > 25 ? (p.c[0] * q.c[0] + p.c[1] * q.c[1]) / na / nb : 1;
        out.push([best, col, hue]);
      } catch (e) { out.push(null); }
    }
    return out;
  }` });
const agreeAll = async pairs => { // [[carte, visuel]] → [[clarté, couleur, teinte]]
  const uniq = [...new Map(pairs.map(([c]) => [frId(c), c])).values()], have = new Set(), res = [];
  await pool(uniq, 8, async c => { if (await fetchFr(c)) have.add(frId(c)); });
  for (let i = 0; i < pairs.length; i += 100) {
    const part = pairs.slice(i, i + 100), ok = part.map(([c]) => have.has(frId(c)));
    const out = await page.evaluate(l => agree(l), part.filter((x, k) => ok[k]).map(([c, id]) => [frId(c), data(frId(c)), id, data(id)])); let n = 0;
    ok.forEach(v => res.push(v ? out[n++] : null));
  }
  return res;
};
// Règle réglée sur les planches du 2027-01-01 : clarté (a[0]) et couleur (a[1]) ensemble ; une carte sombre ou dorée, presque sans
// couleur, passe si l'empreinte est très proche (d ≤ 26).
const good = (a, d) => { if (!a) return false; const t = a[0] + a[1]; if (a[2] <= (t >= 1.4 ? 0.25 : 0.5)) return false;
  return t >= 1.17 || (a[1] >= 0.65 && a[0] >= 0.48) || (d <= 26 && a[0] >= 0.72) || (d <= 32 && t >= 1.03 && a[0] >= 0.5); };
const score = a => a[0] + 0.5 * a[1];

// 4. Japonais : extensions qui se répondent (dessins identiques), puis carte à carte.
const withP = cards.filter(c => ours[c.id] && c.img), bySet = {}; withP.forEach(c => { (bySet[c.set] = bySet[c.set] || []).push(c); });
const jpS = {}; JP.forEach(j => { if (pr[j.id]) (jpS[j.s] = jpS[j.s] || []).push(j); });
const DECK = /^(mc|mbg|mf|svp|smp|swshp|xyp|bwp|dpp|pcgp|advp|mp|lp)$/; // decks et promos : en dernier choix
const partners = {};
for (const [s, list] of Object.entries(jpS)) {
  const votes = {};
  list.forEach(j => { const best = {}; withP.forEach(c => { if (dist(pr[j.id], ours[c.id]) <= 20) best[c.set] = 1; }); Object.keys(best).forEach(k => { votes[k] = (votes[k] || 0) + 1; }); });
  Object.entries(votes).forEach(([k, n]) => { if (n >= 4 && (n >= 0.1 * list.length || n >= 0.15 * bySet[k].length)) (partners[k] = partners[k] || []).push(s); });
}
const jp = JSON.parse(readFileSync(ROOT + 'web/data/cards-jp.json', 'utf8')).prices, ja = {}, rep = {}, clash = [], all = [], pairs = [], of = [];
const allJ = Object.values(jpS).flat();
for (const [set, list] of Object.entries(bySet)) {
  const own = new Set(partners[set] || []), cand = allJ.filter(j => own.has(j.s));
  list.forEach(c => {
    const n = jp[c.id] && jp[c.id][4] ? Number(jp[c.id][4].split('/')[0]) : 0;
    let l = cand.map(j => ({ j: j, d: dist(pr[j.id], ours[c.id]), own: 1 })).filter(x => x.d <= 48);
    // Ailleurs : seulement un dessin presque identique (carte japonaise d'une autre extension au même dessin).
    l = l.concat(allJ.filter(j => !own.has(j.s)).map(j => ({ j: j, d: dist(pr[j.id], ours[c.id]), own: 0 })).filter(x => x.d <= 24));
    l.sort((a, z) => a.d - z.d); const num = l.filter(x => n && x.own && x.j.n === n && !DECK.test(x.j.s));
    l = [...new Set([...num, ...l.slice(0, 7)])];
    l.forEach(x => { pairs.push([c, x.j.id]); of.push(Object.assign(x, { c: c, n: n })); });
  });
}
console.log(pairs.length + ' comparaisons fines');
const fine = await agreeAll(pairs), byC = {};
of.forEach((x, i) => { x.a = fine[i]; (byC[x.c.id] = byC[x.c.id] || []).push(x); });
for (const l of Object.values(byC)) {
  const c = l[0].c, n = l[0].n, g = l.filter(x => good(x.a, x.d) && !(x.own === 0 && score(x.a) < 1)).sort((a, z) => score(z.a) - score(a.a));
  if (!g.length) continue;
  const top = score(g[0].a), close = g.filter(x => score(x.a) >= top - 0.2); // versions au même dessin
  const pick = close.find(x => n && x.own && x.j.n === n && !DECK.test(x.j.s)) || close.find(x => x.own && !DECK.test(x.j.s)) || close.find(x => !DECK.test(x.j.s)) || g[0];
  if (n && pick.j.n !== n) clash.push(c.id + ' ' + c.name + ' ' + jp[c.id][4] + ' → ' + pick.j.id);
  ja[c.id] = pick.j.id.replace('_ja', ''); all.push({ c: c, n: n, j: pick.j, own: pick.own, id: pick.j.id, d: pick.d, s: score(pick.a), t: pick.a.map(v => v.toFixed(2)).join('/') });
}
// Numéro imprimé de la carte montrée, quand celui du fichier des prix (rang dans la liste de Cardmarket) est faux ou inconnu : le
// numéro du visuel, avec le total imprimé de l'extension (celui des autres cartes de la même extension japonaise).
const totals = {}, num = {};
all.forEach(x => { if (x.n && x.n === x.j.n) { const t = jp[x.c.id][4].split('/')[1], m = totals[x.j.s] = totals[x.j.s] || {}; m[t] = (m[t] || 0) + 1; } });
all.forEach(x => { if (x.n && x.n !== x.j.n && !totals[x.j.s]) { const m = totals['?' + x.j.s] = totals['?' + x.j.s] || {}, t = jp[x.c.id][4].split('/')[1]; m[t] = (m[t] || 0) + 1; } });
all.forEach(x => { const m = totals[x.j.s] || totals['?' + x.j.s]; if (x.n !== x.j.n && m && !DECK.test(x.j.s)) num[x.c.id] = String(x.j.n).padStart(3, '0') + '/' + Object.entries(m).sort((a, z) => z[1] - a[1])[0][0]; });
console.log('numéros corrigés ou ajoutés : ' + Object.keys(num).length, Object.entries(num).slice(0, 60).join(' '));
Object.entries(bySet).forEach(([set, list]) => { rep[set] = list.filter(c => ja[c.id]).length + '/' + list.length + ' ' + (partners[set] || []).join(','); });
console.log('JAPONAIS ' + Object.keys(ja).length + ' cartes sur ' + cards.length + ' ; avec un prix japonais et sans visuel : ' + Object.keys(jp).filter(id => !ja[id]).length);
Object.entries(rep).forEach(([s, t]) => console.log('SET ' + s + ' ' + t));
console.log('NUMEROS en désaccord ' + clash.length); clash.slice(0, 250).forEach(x => console.log('  ' + x));

// 5. Anglais.
const alt = {}, no = [], enBad = [], enFine = {};
{ const l = cards.filter(c => enTry[c.id] && c.img && !isEn(c.img)), r = await agreeAll(l.map(c => [c, enTry[c.id]])); l.forEach((c, i) => { enFine[c.id] = r[i]; }); }
cards.forEach(c => {
  if (isEn(c.img)) return;
  const e = enImg[c.id];
  if (e) { if (c.img.replace(/^[a-z-]+\//, 'en/') !== e) alt[c.id] = e; return; }
  const t = enTry[c.id];
  if (t && (!c.img || good(enFine[c.id], ours[c.id] && pr[t] ? dist(pr[t], ours[c.id]) : 99))) alt[c.id] = 'sdx:' + t; else { no.push(c.id); if (t) enBad.push(c.id + ':' + t + ':' + (enFine[c.id] || []).map(v => v.toFixed(2)).join('/')); }
});
console.log('ANGLAIS ' + (cards.length - no.length) + ' cartes sur ' + cards.length + ', dont ' + Object.keys(alt).length + ' chemins particuliers ; dessin différent, écarté : ' + enBad.length, enBad.slice(0, 40).join(' '));
if (Object.keys(ja).length < 8000 || no.length > 4000) { console.error('::error::Trop peu de visuels : rien écrit.'); process.exit(1); }
const day = new Date().toISOString().slice(0, 10);
// Mew RGB du 30ᵉ anniversaire : visuels japonais rangés par lettre chez Scrydex (vérifiés à l'œil le 2027-01-01), numéro imprimé « B/RGB ».
for (const l of ['R', 'G', 'B']) if (await fetchSdx('m6a_ja-' + l)) { ja['30th-' + l] = 'm6a-' + l; num['30th-' + l] = l + '/RGB'; }
writeFileSync(ROOT + 'web/data/img-ja.json', JSON.stringify({ made: day, p: ja, n: num }));
writeFileSync(ROOT + 'web/data/img-en.json', JSON.stringify({ made: day, no: no, alt: alt }));

// 6. Planches de contrôle : notre carte à gauche, la japonaise à droite (les plus éloignées, puis au hasard).
mkdirSync(ROOT + 'tools/visuels/apercu', { recursive: true });
const sheet = async (name, list) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.setContent('<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(8,1fr);gap:6px;font:11px sans-serif;color:#fff">' + list.map(x => '<div><img src="' + data(frId(x.c)) + '" width="96"><img src="' + data(x.id) + '" width="96"><br>' + x.c.id + ' ' + x.id + ' ' + x.d + ' ' + (x.t || '') + '</div>').join('') + '</body>', { waitUntil: 'networkidle' }).catch(() => {});
  await page.screenshot({ path: ROOT + 'tools/visuels/apercu/' + name + '.jpg', type: 'jpeg', quality: 60, fullPage: true });
};
const worst = all.slice().sort((a, z) => a.s - z.s), step = Math.max(1, Math.floor(all.length / 64)), low = worst.slice(0, 1500).filter((x, i) => i % 23 === 0);
await sheet('ja-ecarts', worst.slice(0, 64)); await sheet('ja-25-30', low.slice(0, 64)); await sheet('ja-hasard', all.filter((x, i) => i % step === 0).slice(0, 64));
const lost = cards.filter(c => jp[c.id] && !ja[c.id] && byC[c.id]).map(c => { const x = byC[c.id].filter(y => y.a).sort((a, z) => score(z.a) - score(a.a))[0]; return x && { c: c, id: x.j.id, d: x.d, t: x.a.map(v => v.toFixed(2)).join('/') }; }).filter(Boolean);
await sheet('ja-refuses', lost.filter((x, i) => i % Math.max(1, Math.floor(lost.length / 64)) === 0).slice(0, 64));
await b.close();
