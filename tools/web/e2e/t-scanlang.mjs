// Langue au scan (2027-01-01, porteur) : une carte japonaise ou anglaise filmée sort directement dans sa langue (visuel, numéro, cote,
// langue de l'ajout) ; FR, EN, JP dans cet ordre avec leur drapeau ; la carte tourne au changement, sans fond ; « Pas la bonne
// carte ? » ouvre la recherche. Classeur : la même carte en 3 langues occupe 3 cases, « ×2 » seulement dans la même langue.
import { writeFileSync, readFileSync } from 'node:fs';
import { launch, BASE, shot, ROOT } from './helpers.mjs';
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const DIR = ROOT + 'tools/web/e2e/files/bench/', OUT = ROOT + 'tools/web/e2e/out/', SHEET = 'section[aria-label="Résultat du scan"]';
const ID = 'sv08-122';
async function film(file, cam) {
  const b = await launch(), p = await b.newPage();
  const jpg = await p.evaluate(async src => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = 720; c.height = 1280;
    const g = c.getContext('2d'); g.fillStyle = '#3A4048'; g.fillRect(0, 0, 720, 1280); g.translate(360, 555); g.rotate(-1 * Math.PI / 180); g.drawImage(img, -230, -321, 460, 642);
    return c.toDataURL('image/jpeg', 0.92).split(',')[1];
  }, 'data:image/jpeg;base64,' + readFileSync(DIR + file).toString('base64'));
  await b.close(); writeFileSync(cam, Buffer.concat(Array.from({ length: 10 }, () => Buffer.from(jpg, 'base64'))));
}
async function scan(file, k) {
  const cam = OUT + 'lang-' + k + '.mjpeg'; await film(file, cam);
  const b = await launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + cam] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['camera'] });
  const px = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const pic = l => readFileSync(DIR + (l === 'JP' ? 'ja/' : l === 'EN' ? 'en/' : '') + ID + '.jpg');
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap/, r => r.abort());
  await ctx.route(/scrydex\.com|tcgdex\.net|pokemontcg/, r => { const u = r.request().url(); return r.fulfill({ contentType: 'image/jpeg', body: /sv8_ja-76/.test(u) ? pic('JP') : /\/en\/sv\/sv08\/122/.test(u) ? pic('EN') : /\/fr\/sv\/sv08\/122/.test(u) ? pic('FR') : px }); });
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
  await p.goto(BASE + '/?start=scan&today=2026-10-04&debug', { waitUntil: 'load' });
  await p.waitForSelector(SHEET, { timeout: 60000 }); await p.waitForTimeout(2600);
  return { b, p };
}
const see = p => p.evaluate(sel => { const e = document.querySelector(sel); return { txt: e.innerText.replace(/\s+/g, ' '), img: (e.querySelector('img.pkm-scan-img') || {}).src || '', art: e.querySelector('.pkm-scan-card').getAttribute('data-art'),
  on: [...e.querySelectorAll('.pkm-lgb')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.innerText.trim()).join(), langs: [...e.querySelectorAll('.pkm-lgb')].map(b => b.innerText.trim()).join(),
  flags: [...e.querySelectorAll('.pkm-lgb-f')].filter(f => getComputedStyle(f).backgroundImage !== 'none').length, val: (e.querySelector('.pkm-scan-val') || {}).textContent, lg: window.__pkmScan.SCAN.lg && window.__pkmScan.SCAN.lg.read }; }, SHEET);

// L'une après l'autre, comme sur un téléphone : trois lectures en même temps dépassaient le délai sur une machine lente.
const runs = []; for (const [f, k] of [['ja/' + ID + '.jpg', 'ja'], ['en/' + ID + '.jpg', 'en'], [ID + '.jpg', 'fr']]) runs.push(await scan(f, k));
const [J, E, F] = runs, j = await see(J.p), e = await see(E.p), f = await see(F.p);
await J.p.screenshot({ path: shot('scanlang-ja.png') });
ok('carte japonaise filmée → sortie en japonais (« ' + j.on + ' », ' + (j.lg && j.lg.ms) + ' ms) : ' + j.txt.slice(0, 80), j.on === 'JP' && /sv8_ja-76/.test(j.img) && j.art === ID + ':ja');
ok('numéro et cote de la version japonaise (' + j.val + ')', /0?76\/106/.test(j.txt) && /version japonaise/.test(j.txt) && /\d/.test(j.val));
ok('carte anglaise filmée → sortie en anglais (« ' + e.on + ' »), cote ' + e.val, e.on === 'EN' && /\/en\//.test(e.img) && /version anglaise/.test(e.txt));
ok('carte française filmée → sortie en français (« ' + f.on + ' »)', f.on === 'FR' && /\/fr\//.test(f.img) && /122\/191/.test(f.txt));
ok('ordre FR, EN, JP avec 3 drapeaux', f.langs === 'FR,EN,JP' && f.flags === 3);
// La carte tourne, sans fond, et tout suit.
await J.p.locator(SHEET + ' .pkm-lgb', { hasText: 'FR' }).click();
let spin = false, scene = false; for (let i = 0; i < 40 && !spin; i++) { const q = await J.p.evaluate(s => ({ sp: !!document.querySelector(s + ' .pkm-fi-spin'), sc: !!document.querySelector(s + ' .pkm-fi-scn') }), SHEET); spin = spin || q.sp; scene = scene || q.sc; await J.p.waitForTimeout(25); }
await J.p.waitForTimeout(700); await J.p.screenshot({ path: shot('scanlang-spin.png') }); await J.p.waitForTimeout(1800);
const j2 = await see(J.p);
ok('appui sur FR : la carte tourne sur elle-même, sans fond, puis version française (' + j2.val + ')', spin && !scene && j2.on === 'FR' && /\/fr\//.test(j2.img) && /122\/191/.test(j2.txt) && !/version japonaise/.test(j2.txt) && !(await J.p.locator(SHEET + ' .pkm-fi-spin').count()));
await J.p.locator(SHEET + ' .pkm-lgb', { hasText: 'JP' }).click(); await J.p.waitForTimeout(2200);
await J.p.locator(SHEET + ' button:has-text("Ajouter à ma collection")').click(); await J.p.waitForTimeout(900);
const line = await J.p.evaluate(() => { const d = JSON.parse(localStorage.getItem('pkm-collection-v1')); return d.purchases.slice(-1)[0].lines[0]; });
ok('ajout enregistré en japonais', line.pid === ID && line.lang === 'JP');
// « Pas la bonne carte ? » : recherche directe.
const P = F.p;
await P.locator(SHEET + ' button:has-text("Pas la bonne carte ?")').click(); await P.waitForTimeout(400);
ok('« Pas la bonne carte ? » ouvre la recherche, sans « C’est laquelle ? »', (await P.locator('section[aria-label="Trouver ma carte"] input').count()) === 1 && !(await P.locator('section[aria-label="C’est laquelle ?"]').count()));
await P.locator('#pkm-sfind-q').fill('Dracaufeu 4/102'); await P.waitForTimeout(500);
await P.screenshot({ path: shot('scanlang-find.png') });
const first = P.locator('section[aria-label="Trouver ma carte"] .pkm-ms-cand').first(), ft = await first.innerText();
await first.click(); await P.waitForTimeout(3200);
const g = await see(P);
ok('carte touchée : sa fiche et sa cote (' + ft.replace(/\s+/g, ' ') + ' → ' + g.val + ')', /Dracaufeu/.test(g.txt) && /4\/102/.test(g.txt) && ft.replace(/\s/g, '').includes(g.val.replace(/\s/g, '')) && !(await P.locator('section[aria-label="Trouver ma carte"]').count()));
await P.screenshot({ path: shot('scanlang-found.png') });
// Tampon « Édition 1 » au scan (edition.js) : Set de Base français coché d'office ; décoché, le tampon s'efface et la cote baisse.
const edb = P.locator(SHEET + ' .pkm-edb'), on0 = await edb.getAttribute('aria-checked'); await edb.click(); await P.waitForTimeout(900);
const g2 = await see(P), nb = t => parseFloat(String(t).replace(/[^\d,]/g, '').replace(',', '.'));
await P.screenshot({ path: shot('scanlang-ed1.png') });
ok('case « Édition 1 » au scan : ' + g.val + ' avec, ' + g2.val + ' sans', on0 === 'true' && (await edb.getAttribute('aria-checked')) === 'false' && (await P.locator(SHEET + ' .pkm-ed').count()) === 1 && nb(g2.val) < nb(g.val) / 2);
await E.b.close(); await F.b.close();
// Classeur : 1 FR, 2 EN, 1 JP de la même carte.
await J.p.evaluate(id => { const I = window.__pkm, a = (l, q, n) => ({ id: 'tl' + n, date: '2026-10-04', total: null, where: '', lines: [{ pid: id, qty: q, lang: l, cond: 'NM' }] }); I.setState({ purchases: [a('FR', 1, 1), a('EN', 2, 2), a('JP', 1, 3)], sales: [], extra: [id] }); }, ID);
await J.p.waitForTimeout(600); await J.p.goto(BASE + '/?start=home&today=2026-10-04&debug', { waitUntil: 'load' }); await J.p.waitForTimeout(2500);
const T = J.p.locator('section[aria-label="Mon classeur"] button[aria-label*="Ouvrir la fiche"]'), labs = await T.evaluateAll(l => l.map(b => b.getAttribute('aria-label')));
ok('3 cases, une par langue, « 2 exemplaires » seulement en anglais : ' + labs.map(l => l.slice(0, 60)).join(' | '), labs.length === 3 && ['FR', 'EN', 'JP'].every(l => labs.filter(t => t.includes(', ' + l + ', ')).length === 1) && labs.filter(t => /2 exemplaires/.test(t)).length === 1 && /, EN, /.test(labs.find(t => /2 exemplaires/.test(t))));
await T.first().scrollIntoViewIfNeeded(); await J.p.waitForTimeout(600); await J.p.screenshot({ path: shot('scanlang-binder.png') });
const jl = labs.find(t => t.includes(', JP, ')), want = (/cote ([^.]*?€)/.exec(jl) || [])[1];
await T.nth(labs.indexOf(jl)).click(); await J.p.waitForTimeout(1500);
const fi = await J.p.evaluate(() => { const e = document.querySelector('section.pkm-fi'); return { t: e.innerText.replace(/\s+/g, ' '), art: e.querySelector('.pkm-fi-cardbox').getAttribute('data-art') }; });
const N = t => String(t || '').replace(/[\s\u00a0\u202f]/g, '');
ok('case japonaise : fiche en japonais, même prix (' + want + ')', fi.art === ID + ':ja' && N(fi.t).includes(N(want)) && /possédée ×1/.test(fi.t));
await J.p.locator('section.pkm-fi button:has-text("Retirer de ma collection")').click(); await J.p.waitForTimeout(1500);
const left = await J.p.evaluate(() => window.__pkm.st().purchases.flatMap(a => a.lines.map(l => l.lang + l.qty)).sort().join());
ok('« Retirer » depuis la case japonaise retire la japonaise (' + left + ')', left === 'EN2,FR1');
await J.b.close();
ok('aucune erreur JavaScript' + (errors.length ? ' : ' + errors[0] : ''), !errors.length);
console.log(res.join('\n')); process.exit(res.some(r => r.startsWith('✗')) ? 1 : 0);
