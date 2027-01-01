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

// 4. Japonais : extensions qui se répondent (dessins identiques), puis carte à carte.
const withP = cards.filter(c => ours[c.id]), bySet = {}; withP.forEach(c => { (bySet[c.set] = bySet[c.set] || []).push(c); });
const jpS = {}; JP.forEach(j => { if (pr[j.id]) (jpS[j.s] = jpS[j.s] || []).push(j); });
const SURE = 30, MAX = 40, partners = {};
for (const [s, list] of Object.entries(jpS)) {
  const votes = {};
  list.forEach(j => { const best = {}; withP.forEach(c => { const d = dist(pr[j.id], ours[c.id]); if (d <= SURE && d < (best[c.set] === undefined ? 99 : best[c.set])) best[c.set] = d; }); Object.keys(best).forEach(k => { votes[k] = (votes[k] || 0) + 1; }); });
  Object.entries(votes).forEach(([k, n]) => { if (n >= 4 && (n >= 0.12 * list.length || n >= 0.3 * bySet[k].length)) (partners[k] = partners[k] || []).push(s); });
}
const jp = JSON.parse(readFileSync(ROOT + 'web/data/cards-jp.json', 'utf8')).prices, ja = {}, rep = {}, clash = [], all = [];
for (const [set, list] of Object.entries(bySet)) {
  const cand = (partners[set] || []).flatMap(s => jpS[s]);
  // Meilleure de nos cartes (dans l'extension) pour chaque visuel japonais : un dessin voisin ne vole pas une autre carte.
  const back = cand.map(j => Math.min(...list.map(c => dist(pr[j.id], ours[c.id]))));
  list.forEach(c => {
    const l = cand.map((j, i) => ({ j: j, d: dist(pr[j.id], ours[c.id]), b: back[i] })).filter(x => x.d <= MAX && x.d <= x.b + 3).sort((a, z) => a.d - z.d);
    if (!l.length) return;
    const n = jp[c.id] && jp[c.id][4] ? Number(jp[c.id][4].split('/')[0]) : 0, t = n ? Number(jp[c.id][4].split('/')[1]) : 0;
    const ok = n ? l.filter(x => x.j.n === n && x.d <= l[0].d + 14) : [];
    // Numéro connu mais introuvable parmi les dessins identiques : le visuel serait celui d'une autre version que le prix.
    if (n && !ok.length) { clash.push(c.id + ' ' + c.name + ' ' + jp[c.id][4] + ' → ' + l.slice(0, 3).map(x => x.j.id + ':' + x.d).join(' ')); if (l[0].d > SURE) return; }
    const pick = ok[0] || l[0];
    ja[c.id] = pick.j.id.replace('_ja', ''); all.push({ c: c, id: pick.j.id, d: pick.d });
  });
  rep[set] = list.filter(c => ja[c.id]).length + '/' + list.length + ' ' + (partners[set] || []).join(',');
}
console.log('JAPONAIS ' + Object.keys(ja).length + ' cartes sur ' + cards.length + ' ; avec un prix japonais et sans visuel : ' + Object.keys(jp).filter(id => !ja[id]).length);
Object.entries(rep).forEach(([s, t]) => console.log('SET ' + s + ' ' + t));
console.log('NUMEROS en désaccord ' + clash.length); clash.slice(0, 150).forEach(x => console.log('  ' + x));
const hist = {}; all.forEach(x => { const k = Math.floor(x.d / 5) * 5; hist[k] = (hist[k] || 0) + 1; }); console.log('écarts', hist);

// 5. Anglais.
const alt = {}, no = [], enBad = [];
cards.forEach(c => {
  if (isEn(c.img)) return;
  const e = enImg[c.id];
  if (e) { if (c.img.replace(/^[a-z-]+\//, 'en/') !== e) alt[c.id] = e; return; }
  const t = enTry[c.id], p = t && pr[t];
  if (p && (!ours[c.id] || dist(p, ours[c.id]) <= MAX)) alt[c.id] = 'sdx:' + t; else { no.push(c.id); if (p) enBad.push(c.id + ':' + t + ':' + dist(p, ours[c.id])); }
});
console.log('ANGLAIS ' + (cards.length - no.length) + ' cartes sur ' + cards.length + ', dont ' + Object.keys(alt).length + ' chemins particuliers ; dessin différent, écarté : ' + enBad.length, enBad.slice(0, 40).join(' '));
if (Object.keys(ja).length < 8000 || no.length > 4000) { console.error('::error::Trop peu de visuels : rien écrit.'); process.exit(1); }
const day = new Date().toISOString().slice(0, 10);
writeFileSync(ROOT + 'web/data/img-ja.json', JSON.stringify({ made: day, p: ja }));
writeFileSync(ROOT + 'web/data/img-en.json', JSON.stringify({ made: day, no: no, alt: alt }));

// 6. Planches de contrôle : notre carte à gauche, la japonaise à droite (les plus éloignées, puis au hasard).
mkdirSync(ROOT + 'tools/visuels/apercu', { recursive: true });
const url = p => p.startsWith('ptcg:') ? 'https://images.pokemontcg.io/' + p.slice(5) + '.png' : p.startsWith('sdx:') ? SDX + p.slice(4) + '/small' : 'https://assets.tcgdex.net/' + p + '/low.webp';
const sheet = async (name, list) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.setContent('<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(8,1fr);gap:6px;font:11px sans-serif;color:#fff">' + list.map(x => '<div><img src="' + url(x.c.img) + '" width="96"><img src="' + data(x.id) + '" width="96"><br>' + x.c.id + ' ' + x.id + ' ' + x.d + '</div>').join('') + '</body>', { waitUntil: 'networkidle' }).catch(() => {});
  await page.screenshot({ path: ROOT + 'tools/visuels/apercu/' + name + '.jpg', type: 'jpeg', quality: 60, fullPage: true });
};
const worst = all.slice().sort((a, z) => z.d - a.d), step = Math.max(1, Math.floor(all.length / 64));
await sheet('ja-ecarts', worst.slice(0, 64)); await sheet('ja-25-30', worst.filter(x => x.d >= 25 && x.d <= 30).filter((x, i, l) => i % Math.max(1, Math.floor(l.length / 64)) === 0).slice(0, 64)); await sheet('ja-hasard', all.filter((x, i) => i % step === 0).slice(0, 64));
await b.close();
