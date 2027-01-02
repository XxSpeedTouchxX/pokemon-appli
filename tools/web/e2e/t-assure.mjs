// Inventaire PDF pour l'assurance (2027-01-02, point C5, assure.js, assure-pdf.mjs) : ligne de Mon profil, réservé au
// DropiPass, informations, photos et facture par objet gardées sur l'appareil, PDF créé et relu, aucune promesse.
// « SAMPLE=1 » : vrais visuels de TCGdex et exemple de dossier dans e2e/out/ (identité fictive).
import { writeFileSync, readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { launch, BASE as E2E, shot, withFonts, ROOT, OUT } from './helpers.mjs';
const SAMPLE = !!process.env.SAMPLE;
const browser = await launch();
const res = [], errors = [], ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
const N = t => String(t || '').replace(/[\s  ]+/g, ' ').trim();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
if (!SAMPLE) await withFonts(ctx);
const sent = []; ctx.on('request', r => { if (r.method() !== 'GET') sent.push(r.method() + ' ' + r.url()); });
const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => errors.push(e.message));
const open = async pass => {
  await page.evaluate(p => (p ? localStorage.setItem('pkm-premium-force', '1') : localStorage.removeItem('pkm-premium-force')), pass);
  await page.goto(E2E + '/?today=2027-01-02&debug&start=profile', { waitUntil: 'load' }); await page.waitForTimeout(1800);
};
await page.goto(E2E + '/?today=2027-01-02&debug', { waitUntil: 'load' }); await page.waitForTimeout(1500);
const IDS = ['me02.5-284', 'me02.5-294', '30th-c-018', 'sv08-238', 'sv08.5-161', 'me01-188', 'me03-116', 'me02-130', 'sv10-231', 'me02.5-226', 'me01-133', 'sv08-239', 'me02.5-243', 'me01-146'];
await page.evaluate(ids => { const a = window.__pkm; a.resetCollection('empty'); a.setState({ extra: ids.concat(['me02.5-276', 'me01-178', 'sp-30th-celebration-booster-bundle']) }); }, IDS);
await page.evaluate(() => window.__pkm.tab('collection')); await page.waitForTimeout(1500);
const missing = await page.evaluate(ids => { const c = window.__pkm.catalog(); return ids.filter(i => !c.some(p => p.id === i)); }, IDS.concat(['me02.5-276', 'me01-178', 'sp-30th-celebration-booster-bundle']));
if (missing.length) console.log('absents : ' + missing, await page.evaluate(() => window.__pkm.catalog().filter(p => p.type === 'sealed').slice(0, 4).map(p => p.id).join(' ')));
await page.evaluate(ids => {
  const a = window.__pkm;
  const L = (pid, o) => Object.assign({ pid: pid, qty: 1, lang: 'FR', cond: 'NM' }, o);
  const buy = ids.map((id, i) => ({ id: 'a' + i, date: '2026-1' + (i % 3) + '-0' + (1 + i % 9), where: '', total: null, lines: [L(id, i === 9 ? { qty: 3, cond: 'EX' } : {})] }));
  buy.push({ id: 'g1', date: '2026-12-01', where: '', total: null, lines: [L('me02.5-276', { gr: 'PSA-10' })] });
  buy.push({ id: 'j1', date: '2026-12-02', where: '', total: null, lines: [L('sv08-238', { lang: 'JP' }), L('me01-178', { lang: 'EN' })] });
  buy.push({ id: 's1', date: '2026-12-03', where: '', total: null, lines: [{ pid: 'sp-30th-celebration-booster-bundle', qty: 2, lang: 'FR', cond: 'SO' }] });
  // Même carte, deux ajouts identiques : une seule ligne tant qu'aucun n'a de justificatif.
  buy.push({ id: 'd1', date: '2026-09-01', where: '', total: null, lines: [L('me02-130')] });
  a.setState({ purchases: buy, sales: [], extra: buy.flatMap(x => x.lines.map(l => l.pid)) });
}, IDS);
await page.waitForTimeout(800);

// 1. Sans DropiPass : fenêtre « Accès verrouillé ».
await open(false);
const entry = page.locator('.pkm-as-entry');
ok('Mon profil : ' + N(await entry.innerText()), /Inventaire pour l’assurance Réservé au DropiPass/.test(N(await entry.innerText())));
await entry.click(); await page.waitForTimeout(600);
await page.screenshot({ path: shot('assure-verrou.png') }); const lock = N(await page.locator('[role="alertdialog"].pkm-lockw').innerText());
ok('sans DropiPass, fenêtre verrouillée : ' + lock.slice(0, 120), /réservé au DropiPass/i.test(lock) && !(await page.locator('.pkm-as').count()));
await page.screenshot({ path: shot('assure-verrou.png') });

// 2. Avec le DropiPass.
await open(true);
await entry.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('assure-profil.png') });
await entry.click(); await page.waitForTimeout(800);
const S = page.locator('.pkm-as'), txt = async () => N(await S.innerText());
let t = await txt();
ok('écran ouvert, 22 objets comptés', /22 objets dans ton classeur/.test(t));
ok('0 % documenté au départ', /0 objet avec photo ou facture · 0 %/.test(t));
ok('aucune promesse : « ni une expertise, ni une garantie »', /Ce n’est ni une expertise, ni une garantie/.test(t) && !/certifi/i.test(t.replace(/certificat/gi, '')));
await page.screenshot({ path: shot('assure-1.png') });
if (process.env.DBG) console.log(await page.evaluate(() => document.querySelector('.pkm-as .pkm-acc-l').outerHTML));
const names = ['name', 'address', 'insurer', 'contract', 'place'], vals = ['Camille Exemple', '12 rue des Lilas, 69003 Lyon', 'Assureur Exemple', 'HAB-0000-1234', 'Classeurs dans une armoire fermée à clé'];
for (let i = 0; i < names.length; i++) { await page.fill('[name="pkm-as-' + names[i] + '"]', vals[i]); }
await page.locator('.pkm-as-fold').click(); await page.waitForTimeout(700);
ok('informations repliées avec le résumé', /Camille Exemple · Assureur Exemple/.test(await txt()));
// Photos d'exemple : visuel posé sur une table (canvas), pour la carte la plus chère ; facture en PDF pour une autre.
const photo = async (label, bg) => Buffer.from((await page.evaluate(async ([label, bg, src]) => {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 1600; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 1200, 1600); gr.addColorStop(0, bg); gr.addColorStop(1, '#3B2C20'); g.fillStyle = gr; g.fillRect(0, 0, 1200, 1600);
  g.translate(600, 800); g.rotate(-0.03); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 50; g.fillStyle = '#E9EDF5'; g.fillRect(-420, -600, 840, 1200); g.shadowBlur = 0;
  try { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src; await im.decode(); g.drawImage(im, -360, -460, 720, 990); } catch (e) { g.fillStyle = '#8894B4'; g.fillRect(-360, -460, 720, 990); }
  g.fillStyle = '#C8102E'; g.fillRect(-360, -570, 720, 84); g.fillStyle = '#fff'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.fillText(label, 0, -512);
  return c.toDataURL('image/jpeg', 0.9);
}, [label, bg, /VERSO/.test(label) ? 'img/card-back.webp' : await page.locator('.pkm-as-head img').getAttribute('src')])).split(',')[1], 'base64');
const first = page.locator('.pkm-as-row').first(), firstName = N(await first.locator('b').innerText());
await first.click(); await page.waitForTimeout(500);
await page.setInputFiles('[name="pkm-as-f-recto"]', { name: 'r.jpg', mimeType: 'image/jpeg', buffer: await photo('EXEMPLE, RECTO', '#8A6B4F') }); await page.waitForTimeout(500);
await page.setInputFiles('[name="pkm-as-f-verso"]', { name: 'v.jpg', mimeType: 'image/jpeg', buffer: await photo('EXEMPLE, VERSO', '#6F7F8F') }); await page.waitForTimeout(500);
await page.fill('[name="pkm-as-date"]', '2026-11-20'); await page.fill('[name="pkm-as-price"]', '690,50'); await page.fill('[name="pkm-as-seller"]', 'Boutique Exemple, Lyon'); await page.fill('[name="pkm-as-note"]', 'Achetée en boutique, carte sous étui rigide.');
if (await page.locator('[name="pkm-as-cert"]').count()) await page.fill('[name="pkm-as-cert"]', '00000000');
await page.waitForTimeout(700);
await page.evaluate(() => { document.querySelector('.pkm-as').scrollTop = 0; }); await page.screenshot({ path: shot('assure-2.png') });
ok('fiche ' + firstName + ' : 2 photos affichées', (await page.locator('.pkm-as-slot-on').count()) === 2);
await page.locator('.pkm-as-x').first().click(); await page.waitForTimeout(500);
// Facture PDF sur une carte non gradée ; fausse facture illisible refusée proprement à la création.
const inv = await PDFDocument.create(), ip = inv.addPage([595, 842]); ip.drawText('FACTURE EXEMPLE (document fictif)', { x: 60, y: 760, size: 20 }); ip.drawText('1 carte Pokemon : 210,00 EUR   20/11/2026', { x: 60, y: 715, size: 12 });
await page.locator('.pkm-as-row').nth(2).click(); await page.waitForTimeout(400);
await page.setInputFiles('[name="pkm-as-f-recto"]', { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') }); await page.waitForTimeout(300);
ok('PDF refusé à la place d’une photo', (await page.locator('.pkm-as-slot-on').count()) === 0);
await page.setInputFiles('[name="pkm-as-f-facture"]', { name: 'facture-2026.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await inv.save()) }); await page.waitForTimeout(500);
await page.setInputFiles('[name="pkm-as-f-recto"]', { name: 'r.jpg', mimeType: 'image/jpeg', buffer: await photo('EXEMPLE, RECTO', '#5B6B57') }); await page.waitForTimeout(500);
ok('facture PDF gardée avec son nom', /facture-2026\.pdf/.test(await txt()));
await page.evaluate(() => window.__pkm.navBack()); await page.waitForTimeout(400);
ok('bouton Retour du téléphone : revient à la liste', (await page.locator('.pkm-as-row').count()) > 5);
t = await txt(); ok('2 objets documentés', /2 objets avec photo ou facture/.test(t) && /2 photos/.test(t) && /1 photo \+ facture/.test(t));
await page.screenshot({ path: shot('assure-3.png'), fullPage: false });

// 3. Gardé sur l'appareil après un rechargement.
await open(true); await entry.click(); await page.waitForTimeout(900); t = await txt();
ok('après rechargement : informations et photos toujours là', /Camille Exemple/.test(t) && /2 objets avec photo ou facture/.test(t));

// 4. Le PDF.
await page.locator('.pkm-as-chip').nth(1).click();
const T0 = Date.now(); await page.locator('.pkm-as-go:has-text("Créer mon PDF")').click();
await page.waitForSelector('.pkm-as-done', { timeout: 60000 }); await page.waitForTimeout(600);
ok('PDF créé en ' + (Date.now() - T0) + ' ms : ' + N(await page.locator('.pkm-as-done .pkm-as-dim').first().innerText()), true);
await page.screenshot({ path: shot('assure-4.png') });
await page.evaluate(() => { navigator.share = undefined; navigator.canShare = undefined; });
const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.pkm-as-done .pkm-as-go').click()]);
ok('fichier : ' + dl.suggestedFilename(), dl.suggestedFilename() === 'dropicards-inventaire-assurance-2027-01-02.pdf');
await dl.saveAs(OUT + 'inventaire-exemple.pdf');
const doc = await PDFDocument.load(readFileSync(OUT + 'inventaire-exemple.pdf'), { updateMetadata: false });
ok(doc.getPageCount() + ' pages, titre « ' + doc.getTitle() + ' »', doc.getPageCount() >= 6 && /inventaire/i.test(doc.getTitle() || ''));
ok('rien envoyé sur Internet (photos, informations)' + (sent.length ? ' : ' + sent[0] : ''), !sent.some(u => /supabase|functions|rest\/v1/.test(u)));
// 5. Contraste et débordement.
for (const k of ['day', 'yellow']) { await page.evaluate(k => window.__pkm.setState({ look: k }), k); await page.waitForTimeout(400); await page.evaluate(() => { document.querySelector('.pkm-as').scrollTop = 0; }); await page.screenshot({ path: shot('assure-' + k + '.png') }); }
const over = await page.evaluate(() => { const e = document.querySelector('.pkm-as'); return e.scrollWidth - e.clientWidth; });
ok('aucun débordement en largeur', over <= 0);
ok('aucune erreur' + (errors.length ? ' : ' + errors[0] : ''), !errors.length);
console.log(res.join('\n')); await browser.close();
if (res.some(l => l[0] === '✗')) process.exitCode = 1;
