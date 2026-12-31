// Ventes réussies eBay relevées à la main (2026-12-27, data/ebay-sold.json) : affichées sur la ligne eBay de la fiche, à la
// place de l'estimation, sans date ni limite de durée (porteur, 2026-12-31) ; les autres cartes gardent l'estimation.
import { launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch(), res = [], errors = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), N = t => String(t || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const run = async (today, id, w) => {
  const ctx = await browser.newContext({ viewport: { width: w || 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?today=' + today + '&start=home&debug', { waitUntil: 'load' });
  await page.waitForFunction(i => window.__pkm && window.__pkm.catalog().some(p => p.id === i) || (window.__pkm && window.__pkm.fiOpen && window.__pkm.st && !window.__o && (window.__o = 1, window.__pkm.setState({ onb: 0, tuto: 'done', tutoStep: -2 }), window.__pkm.fiOpen(i), false)), id, { timeout: 30000 }).catch(() => {});
  await page.evaluate(i => { window.__pkm.setState({ onb: 0, tuto: 'done', tutoStep: -2 }); window.__pkm.fiOpen(i); }, id);
  const row = page.locator('section.pkm-fi .pkm-fm-eb'); await row.waitFor({ timeout: 20000 }); await page.waitForTimeout(900);
  await row.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
  const hp = await page.evaluate(i => { const k = window.__pkm, p = k.catalog().find(z => z.id === i); return p ? k.fiPoints(p, { hist: {} }, k.cote(p)).pts.map(q => Math.round(q.v * 100) / 100) : [0]; }, id);
  const rows = page.locator('section.pkm-fi .pkm-fm-row');
  const out = { pts: hp, jump: Math.max(...hp.slice(-3).map((v, i, l) => i ? v / l[i - 1] : 1)), dp: N(await rows.nth(0).innerText()), cm: N(await rows.nth(1).innerText()), t: N(await row.innerText()), head: N(await page.locator('section.pkm-fi .pkm-fi-price').innerText()), h: await page.locator('section.pkm-fi .pkm-fm-row').evaluateAll(l => l.map(e => e.offsetHeight)), over: await row.evaluate(e => e.scrollWidth > e.clientWidth) };
  if (w || today === '2026-12-27') await page.screenshot({ path: shot('ebay-ventes-' + id + '-' + (w || 390) + '.png') });
  await ctx.close(); return out;
};
// Cartes relevées : id, nom, cote attendue, nombre de ventes, prix moyen (une ligne par nouvelle carte)
const CARDS = [
  ['me06-136', 'Raikou-ex', '174', 8, '183,52'], ['me06-141', 'Méga-Rayquaza-ex', '217', 5, '228,24'],
  ['me06-135', 'Méga-Sarmuraï-ex', '25', 5, '26,57'], ['me06-137', 'Méga-Golemastoc-ex', '24', 8, '25,56'],
  ['me06-139', 'Millepertuis', '19,80', 5, '20,82'], ['me06-140', 'Confiance d’Amaryllis', '28', 5, '29,16'],
  ['me06-114', 'Évoli', '20', 13, '21,06'],
  ['me06-111', 'Groudon', '25', 10, '25,92'],
  ['me06-117', 'Kecleon', '15,70', 16, '16,52'],
  ['me06-106', 'Caninos', '9,60', 6, '10,09'],
  ['me06-105', 'Poussacha', '6,60', 12, '6,92'],
  ['me06-112', 'Zorua', '8,20', 10, '8,67'],
  ['me06-115', 'Azurill', '6,20', 10, '6,57'],
  ['30th-G', 'Mew', '1 982', 4, '2 100,33', 1],
  ['30th-R', 'Mew', '2 100', 2, '1 982,49', 1],
  ['30th-B', 'Mew', '1 625', 1, '1 625,20', 1],
  ['30th-158', 'Mew-ex', '47', 16, '49,01'],
  ['30th-152', 'Mew-ex', '97', 26, '101,78'],
  ['30th-154', 'Ectoplasma-ex', '57', 23, '60,25'],
  ['30th-150', 'Pikachu-ex', '51', 16, '53,96'],
  ['30th-157', 'Mewtwo-ex', '43', 8, '45,01'],
  ['30th-149', 'Pikachu-ex', '43', 16, '45,46'],
  ['30th-153', 'Nymphali-ex', '35', 19, '37,36'],
  ['30th-155', 'Jirachi-ex', '32', 23, '34,11'],
  ['30th-151', 'Mewtwo-ex', '53', 13, '56,11'],
  ['30th-148', 'Amphinobi-ex', '17,60', 25, '18,56'],
  ['30th-156', 'Drattak-ex', '17,80', 18, '18,78'],
  ['30th-147', 'Chochodile-ex', '15,60', 9, '16,44'],
  ['30th-c-029', 'Lugia', '251', 26, '264,25'],
  ['30th-c-001', 'Dracaufeu', '175', 17, '184,24'],
  ['30th-c-030', 'Magicarpe', '90', 15, '94,85'],
  ['30th-c-018', 'Ectoplasma', '56', 14, '58,87'],
  ['30th-c-008', 'Pikachu et Zekrom GX', '41', 8, '42,66'],
  ['30th-c-016', 'Rayquaza EX', '35', 14, '37,04'],
  ['30th-146', 'Famignol', '4,70', 13, '4,97'],
  ['30th-130', 'Sulfura', '5,50', 12, '5,77'],
  ['30th-132', 'Artikodin', '4,40', 17, '4,59'],
  ['me05-116', 'Méga-Darkrai-ex', '226', 5, '237,46'],
  ['me05-117', 'Morpeko-ex', '41', 5, '43,32'],
  ['me05-114', 'Méga-Zeraora-ex', '49', 5, '51,91'],
  ['me05-115', 'Méga-Lugulabre-ex', '30', 5, '31,34'],
  ['me05-118', 'Combat Final de Gladio', '22', 5, '23,43'],
  ['me05-119', 'Albia', '19,50', 5, '20,57'],
  ['me05-087', 'Poissirène', '10,30', 5, '10,81'],
  ['me05-090', 'Flagadoss', '6,70', 5, '7,04'],
  ['me05-088', 'Oratoria', '4', 5, '4,17'],
  ['me05-091', 'Sinistrail', '5,10', 6, '5,37'],
  ['me05-086', 'Carmadura', '3,50', 5, '3,70'],
  ['me05-089', 'Élecsprint', '4,40', 5, '4,65'],
  ['me05-085', 'Mimantis', '4,50', 5, '4,68'],
  ['me05-095', 'Silvallié', '3,40', 5, '3,58'],
  ['me05-094', 'Bazoucan', '3,90', 5, '4,08'],
  ['me05-093', 'Bastiodon', '3,70', 5, '3,89'],
  ['me05-092', 'Roublenard', '3,20', 5, '3,33'],
  ['me04-116', 'Méga-Amphinobi-ex', '125', 5, '132,09'],
  ['me04-117', 'Méga-Floette-ex', '29', 5, '30,56'],
  ['me04-118', 'Méga-Kravarech-ex', '32', 5, '34,14'],
  ['me04-119', 'Pashmilla-ex', '29', 5, '30,88'],
  ["me04-120", "Tranquillité d'A.Z.", "23", 5, "24,48"],
  ['me04-121', 'Performance de Strykna', '15,30', 5, '16,07'],
  ['me04-087', 'Marisson', '5,30', 5, '5,62'],
  ['me04-088', 'Grenousse', '7,60', 5, '7,96'],
  ['me04-089', 'Croâporal', '5,40', 5, '5,65'],
  ['me04-090', 'Pharamp', '7,10', 5, '7,42'],
  ['me04-091', 'Xerneas', '8,30', 8, '8,71'],
  ['me04-092', 'Kaorine', '3,70', 5, '3,92'],
  ['me04-093', 'Nostenfer', '4,20', 5, '4,39'],
  ['me04-094', 'Métang', '4,70', 5, '4,98'],
  ['me04-095', 'Colimucus', '4,60', 5, '4,80'],
  ['me04-096', 'Tauros', '4,50', 5, '4,78'],
  ['me04-097', 'Miradar', '1,90', 5, '2,02'],
  ['me03-121', 'Miaouss-ex', '63', 5, '66,53'],
  ['me03-120', 'Méga-Zygarde-ex', '57', 5, '59,74'],
  ['me03-119', 'Méga-Mélodelfe-ex', '47', 5, '49,06'],
  ["me03-123", "Encouragement d'Écho", "37", 6, "38,85"],
  ['me03-118', 'Méga-Staross-ex', '45', 5, '47,77'],
  ['me03-094', 'Mélofée', '17,60', 5, '18,54'],
  ['me03-093', 'Dedenne', '4,20', 6, '4,43'],
  ['me03-090', 'Brindibou', '4,40', 5, '4,64'],
  ['me03-095', 'Psystigri', '5,80', 6, '6,10'],
  ['me03-099', 'Rattatac', '5,30', 6, '5,57'],
  ['me03-092', 'Dragmara', '5,20', 5, '5,50'],
  ['me03-091', 'Flambusard', '4,80', 5, '5,04'],
  ['me03-098', 'Dimoclès', '3,50', 5, '3,72'],
  ['me03-089', 'Pérégrain', '3,60', 5, '3,83'],
  ['me03-097', 'Drascore', '4,30', 5, '4,52'],
  ['me03-096', 'Tarinorme', '1,70', 5, '1,76'],
  ['me03-124', 'Méga-Zygarde-ex', '109', 4, '115'],
  ['me04-122', 'Méga-Amphinobi-ex', '121', 4, '127,82'],
  ['me05-120', 'Méga-Darkrai-ex', '136', 5, '143,57'],
  ["me02.5-294", "Méga-Dracaufeu Y-ex", "238", 4, "250,94"],
  ["me02.5-295", "Méga-Dracolosse-ex", "151", 2, "158,87"],
  ["me02.5-284", "Méga-Ectoplasma-ex", "699", 3, "735,27"],
  ["me02.5-276", "Pikachu-ex", "764", 4, "803,83"],
  ["me02.5-290", "Méga-Dracolosse-ex", "337", 5, "355,21"],
  ["me02.5-281", "Mewtwo-ex de la Team Rocket", "281", 3, "295,71"],
  ["me02.5-277", "Pikachu-ex", "301", 2, "317,07"],
  ["me02.5-286", "Zoroark-ex de N", "151", 5, "158,97"],
  ["me02.5-280", "Mélofée-ex de Lilie", "85", 2, "89,02"],
  ["me02.5-274", "Méga-Aligatueur-ex", "84", 2, "87,99"],
  ["me02.5-272", "Méga-Méganium-ex", "47", 5, "49,95"],
  ["me02.5-289", "Métalosse-ex de Pierre", "70", 3, "74,01"],
  ["me02.5-275", "Méga-Momartik-ex", "69", 3, "72,88"],
  ["me02.5-288", "Favianos-ex", "47", 2, "49,26"],
  ["me02.5-287", "Angoliath-ex de Rosemary", "51", 5, "53,44"],
  ["me02.5-282", "Méga-Diancie-ex", "37", 4, "38,88"],
  ["me02.5-283", "Méga-Brutalibré-ex", "41", 3, "42,77"],
  ["me02.5-273", "Méga-Roitiflam-ex", "49", 3, "51,86"],
  ["me02.5-285", "Méga-Baggaïd-ex", "51", 4, "53,85"],
  ["me02.5-279", "Ampibidou-ex de Mashynn", "32", 2, "33,52"],
  ["me02.5-278", "Méga-Ohmassacre-ex", "29", 5, "30,39"],
  ["me02.5-292", "Esprit Combatif d'Iris", "28", 4, "29,60"],
  ["me02.5-291", "Narica", "21", 4, "22"],
  ["me02.5-293", "Surfeur", "13,10", 3, "13,83"],
  ["me02.5-226", "Psykokwak", "44", 5, "46,01"],
  ["me02.5-238", "Mimiqui de la Team Rocket", "18,20", 9, "19,13"],
  ["me02.5-218", "Saquedeneu d'Erika", "12,20", 5, "12,83"],
  ["me02.5-232", "Marill", "7,10", 5, "7,42"],
  ["me02.5-234", "Branette", "7,10", 5, "7,43"],
  ["me02.5-243", "Grahyèna", "6,20", 5, "6,57"],
  ["me02.5-225", "Flambino", "6,90", 5, "7,25"],
  ["me02.5-244", "Spiritomb de Cynthia", "8,80", 5, "9,21"],
  ["me02.5-239", "Triopikeur de la Team Rocket", "9,70", 5, "10,20"],
  ["me02-130", "Méga-Dracaufeu X-ex", "231", 5, "243,25"],
  ["me02-125", "Méga-Dracaufeu X-ex", "642", 6, "675,64"],
  ["me02-129", "Aurore", "20", 5, "21,49"],
  ["me02-127", "Méga-Sharpedo-ex", "25", 5, "25,91"],
  ["me02-128", "Méga-Lockpin-ex", "18,80", 5, "19,78"],
  ["me02-126", "Motisma-ex", "17,70", 5, "18,61"],
  ["me02-106", "Miaouss", "17,30", 5, "18,16"],
  ["me02-098", "Tiplouf", "11,60", 5, "12,16"],
  ["me02-105", "Grodoudou", "7,20", 5, "7,58"],
  ["me02-097", "Lamantine", "5", 5, "5,29"],
  ["me02-101", "Libégon", "5,40", 5, "5,67"],
  ["me02-100", "Zacian", "4,60", 5, "4,81"],
].filter((x, i) => !process.env.EBS_PART || i % (+process.env.EBS_PARTS || 3) === +process.env.EBS_PART); // EBS_PART=0, 1 ou 2 : un tiers des cartes (EBS_PARTS=9 : un neuvième), pour lancer les parties en même temps
// Pages ouvertes 3 par 3 (plus : la machine sature et les attentes échouent)
const jobs = [['2026-12-27', 'me06-138'], ['2027-02-10', 'me06-138'], ['2026-12-27', 'me06-134'], ['2026-12-27', 'me06-138', 320], ...CARDS.map(x => ['2026-12-27', x[0]])], outs = [];
let nx = 0; await Promise.all([1, 2, 3].map(async () => { while (nx < jobs.length) { const k = nx++; outs[k] = await run(...jobs[k]); } }));
const [a, b, c, d, ...cards] = outs;
ok('eBay : « ' + a.t + ' »', /9 ventes réussies Prix moyen 472,68 €/.test(a.t) && !/Estimation|≈|Relevé/.test(a.t));
ok('cote = 472,68 × 0,95 = 449 € (« ' + a.head + ' »), toujours la même 45 jours après (« ' + b.head + ' »)', /^449 €/.test(a.head) && /^449 €/.test(b.head));
ok('Dropicards : « ' + a.dp + ' », Cardmarket inchangé : « ' + a.cm + ' »', /Cote Dropicards · ventes eBay 449 €/.test(a.dp) && !/Confiance/.test(a.dp) && /Toutes langues/.test(a.cm) && !/449|472/.test(a.cm) && !/Confiance/.test(b.dp));
CARDS.forEach(([id, nm, cote, n, avg, set], k) => { const o = cards[k]; ok(id.slice(5) + ' ' + nm + ' relevée : « ' + o.dp + ' · ' + o.t + ' »', o.dp.includes((set ? 'Cote Dropicards ' : 'ventes eBay ') + cote + ' €') && o.t.includes(' ' + n + (n > 1 ? ' ventes réussies' : ' vente réussie') + ' Prix moyen ' + avg + ' €')); });
ok('courbe : dernier point ' + a.pts.slice(-1) + ' €, sans faux bond (' + a.jump + ')', Math.abs(a.pts.slice(-1)[0] - 449) < 0.06 && a.jump < 1.25);
ok('45 jours après : ventes eBay toujours affichées (« ' + b.t + ' »)', /9 ventes réussies Prix moyen 472,68 €/.test(b.t) && !/Estimation|Relevé/.test(b.t));
ok('autre carte : estimation (« ' + c.t + ' »)', /≈.*Estimation/.test(c.t));
ok('bulles à la même hauteur, rien ne déborde (390 et 320 px) ' + a.h + ' / ' + d.h, new Set(a.h).size === 1 && new Set(d.h).size === 1 && !a.over && !d.over);
ok('aucune erreur JavaScript ' + errors.join(' | '), !errors.length);
console.log(res.join('\n')); await browser.close(); process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
