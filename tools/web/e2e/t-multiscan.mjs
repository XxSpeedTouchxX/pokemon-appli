// Multi-scan (2026-12-03, porteur : « un mode multi scan […] scanner d'un seul coup une page de classeur Pokémon, par 9
// ou par 12 […] une fois scannés, qu'ils apparaissent quelque part pour que l'utilisateur soit ok ; s'il y a une erreur
// il pourra le modifier manuellement »). Une fausse caméra filme une page de classeur de 9 vraies cartes (scans du banc
// d'essai, dans des pochettes) calée dans la grille de l'écran ; on vérifie : les deux modes, la grille de 9 et de 12,
// « Scanner la page », l'écran « Ta page » (9 cartes, justes), la correction d'une case (propositions, recherche,
// langue, vider), l'état de la page, l'ajout des cartes au classeur (animation) et les scans du jour comptés.
import { writeFileSync, readFileSync } from 'node:fs';
import { launch, BASE as E2E, shot, ROOT } from './helpers.mjs';
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const OUT = ROOT + 'tools/web/e2e/out/', CAM = OUT + 'multiscan-cam.mjpeg', BENCH = ROOT + 'tools/web/e2e/files/bench/';
const LIST = JSON.parse(readFileSync(BENCH + 'cards.json', 'utf8'));
// Cartes de la page : 9 cartes au dessin unique (pas de réimpression au même dessin, que seul le numéro départage).
const PICK = ['sv08-122', 'sv03-208', 'sv10.5b-021', 'swsh9-045', 'sm8-153', 'hgss2-93', 'sv08-238', 'sv03.5-205', 'dp3-111'].filter(id => LIST.some(c => c.id === id));
const VW = 1080, VH = 1920;
const ctxOpts = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['camera'] };
const open = async (browser, multi, free) => {
  const ctx = await browser.newContext(ctxOpts);
  // Multi-scan réservé au DropiPass (2027-01-01, porteur) : ces essais se font avec le DropiPass, sauf « free ».
  if (!free) await ctx.addInitScript(() => { try { localStorage.setItem('pkm-premium-force', '1'); } catch (e) { /* rien */ } });
  // Mode gardé sur l'appareil (persist.js) : le scan s'ouvre directement en multi-scan.
  if (multi) await ctx.addInitScript(() => { try { const k = 'pkm-collection-v1', o = JSON.parse(localStorage.getItem(k) || '{}'); if (!('scanMulti' in o)) { localStorage.setItem(k, JSON.stringify(Object.assign({ v: 1, purchases: [], sales: [] }, o, { scanMulti: true }))); } } catch (e) { /* stockage indisponible */ } });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|pokemontcg|tcgdex/, r => r.abort());
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=scan&today=2026-12-03', { waitUntil: 'load' });
  return { ctx, page };
};
// 1. Où est la grille de 9 à l'écran, en pixels de la vidéo (vidéo 1080 × 1920 en « cover ») ?
const blank = OUT + 'multiscan-blank.mjpeg';
{
  const b = await launch(), p = await b.newPage();
  const jpg = await p.evaluate(({ w, h }) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#5A4A3A'; g.fillRect(0, 0, w, h); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; }, { w: VW, h: VH });
  writeFileSync(blank, Buffer.concat(Array.from({ length: 4 }, () => Buffer.from(jpg, 'base64'))));
  await b.close();
}
let grid = null;
{
  const browser = await launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + blank] });
  const { page } = await open(browser);
  await page.waitForSelector('button[role="tab"]:has-text("Multi-scan")', { timeout: 30000 });
  ok('deux modes en haut du scan : « 1 carte » et « Multi-scan »', (await page.locator('[role="tablist"][aria-label="Mode du scan"] button').allInnerTexts()).join('|') === '1 carte|Multi-scan');
  await page.locator('button[role="tab"]:has-text("Multi-scan")').click();
  await page.waitForSelector('#pkm-ms-frame', { timeout: 10000 });
  ok('grille de la page : 9 cases (3 × 3)', (await page.locator('#pkm-ms-frame .pkm-ms-cell').count()) === 9);
  await page.locator('button[role="radio"]:has-text("12 cartes")').click(); await page.waitForTimeout(150);
  ok('page de 12 : 12 cases (4 × 3)', (await page.locator('#pkm-ms-frame .pkm-ms-cell').count()) === 12);
  // 4 colonnes, 3 lignes ; texte des bulles « 9 cartes » / « 12 cartes » centré (2026-12-03, porteur).
  const geo12 = await page.evaluate(() => { const c = [...document.querySelectorAll('#pkm-ms-frame .pkm-ms-cell')].map(e => e.getBoundingClientRect()); return { cols: new Set(c.map(r => Math.round(r.left))).size, rows: new Set(c.map(r => Math.round(r.top))).size, w: document.getElementById('pkm-ms-frame').getBoundingClientRect().width }; });
  ok('page de 12 : 4 colonnes et 3 lignes, grille large (' + Math.round(geo12.w) + ' px)', geo12.cols === 4 && geo12.rows === 3 && geo12.w >= 330);
  const lays = await page.evaluate(() => [...document.querySelectorAll('.pkm-ms-lay')].map(b => { const r = b.getBoundingClientRect(), k = [...b.children].map(e => e.getBoundingClientRect()), l = Math.min(...k.map(x => x.left)), rr = Math.max(...k.map(x => x.right)), t = Math.min(...k.map(x => x.top)), bt = Math.max(...k.map(x => x.bottom)); return { dx: Math.abs((l + rr) / 2 - (r.left + r.right) / 2), dy: Math.abs((t + bt) / 2 - (r.top + r.bottom) / 2), txt: b.innerText.replace(/\s+/g, ' ') }; }));
  ok('bulles « ' + lays.map(l => l.txt).join(' / ') + ' » : texte centré', lays.length === 2 && lays.every(l => l.dx <= 1.5 && l.dy <= 1.5) && /4 × 3/.test(lays[1].txt));
  const proto = async h => { await page.setViewportSize({ width: h < 700 ? 360 : 390, height: h }); await page.waitForTimeout(300); return page.evaluate(() => { const e = document.querySelector('.pkm-ms-proto'), f = document.getElementById('pkm-ms-frame'); return e && f ? { t: e.textContent, side: e.getBoundingClientRect().right <= innerWidth - 4 && document.querySelector('.pkm-ms-lay').getBoundingClientRect().left >= 4, gap: f.getBoundingClientRect().top - e.getBoundingClientRect().bottom, down: document.querySelector('.pkm-ms-shoot').getBoundingClientRect().bottom <= innerHeight } : null; }); };
  for (const [n, h] of [[12, 844], [9, 844], [9, 667]]) {
    await page.locator('button[role="radio"]:has-text("' + n + ' cartes")').click();
    const g = await proto(h);
    ok('« Version Proto » au-dessus de la grille de ' + n + ', écran de ' + h + ' px (' + JSON.stringify(g) + ')', g && /Version Proto/.test(g.t) && g.gap >= 0 && g.side && g.down);
    await page.screenshot({ path: shot('multiscan-proto-' + n + '-' + h + '.png') });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('button[role="radio"]:has-text("12 cartes")').click(); await page.waitForTimeout(200);
  await page.screenshot({ path: shot('multiscan-grille-12.png') });
  await page.locator('button[role="radio"]:has-text("9 cartes")').click(); await page.waitForTimeout(200);
  ok('déclencheur « Scanner la page » au milieu de la barre du bas', (await page.locator('button.pkm-ms-shoot').count()) === 1);
  // Grille dans la vidéo (même calcul que l'app : vidéo affichée en « cover » dans #pkm-scan-cam).
  grid = await page.evaluate(({ VW, VH }) => {
    const a = document.getElementById('pkm-scan-cam').getBoundingClientRect(), b = document.getElementById('pkm-ms-frame').getBoundingClientRect();
    const k = Math.max(a.width / VW, a.height / VH), ox = (a.width - VW * k) / 2, oy = (a.height - VH * k) / 2;
    return { sx: (b.left - a.left - ox) / k, sy: (b.top - a.top - oy) / k, sw: b.width / k, sh: b.height / k };
  }, { VW, VH });
  await page.screenshot({ path: shot('multiscan-grille.png') });
  await browser.close();
}
// 2. Vidéo : la page de classeur posée sur la table, ses cartes dans la grille (un peu décalées dans leur pochette).
{
  const b = await launch(), p = await b.newPage();
  const cards = PICK.map(id => 'data:image/jpeg;base64,' + readFileSync(BENCH + id + '.jpg').toString('base64'));
  const jpg = await p.evaluate(async ({ cards, grid, VW, VH }) => {
    const imgs = await Promise.all(cards.map(async s => { const i = new Image(); i.src = s; await i.decode(); return i; }));
    const c = document.createElement('canvas'); c.width = VW; c.height = VH;
    const g = c.getContext('2d'); g.fillStyle = '#5A4A3A'; g.fillRect(0, 0, VW, VH);
    const G = 5, W = 3 * 63 + 2 * G, H = 3 * 88 + 2 * G, cw = grid.sw * 63 / W, ch = grid.sh * 88 / H;
    g.fillStyle = '#1B1C22'; g.fillRect(grid.sx - cw * 0.2, grid.sy - cw * 0.2, grid.sw + cw * 0.4, grid.sh + cw * 0.4);
    let seed = 11; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    imgs.forEach((im, i) => {
      const x = grid.sx + (i % 3) * grid.sw * (63 + G) / W, y = grid.sy + Math.floor(i / 3) * grid.sh * (88 + G) / H;
      g.save(); g.translate(x + cw / 2 + (R() - 0.5) * cw * 0.04, y + ch / 2 + (R() - 0.5) * ch * 0.03); g.rotate((R() - 0.5) * 2 * Math.PI / 180);
      g.drawImage(im, -cw / 2, -ch / 2, cw, ch); g.restore();
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x - cw * 0.03, y - ch * 0.025, cw * 1.06, ch * 1.05);
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.strokeRect(x - cw * 0.03, y - ch * 0.025, cw * 1.06, ch * 1.05);
    });
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  }, { cards, grid, VW, VH });
  writeFileSync(CAM, Buffer.concat(Array.from({ length: 6 }, () => Buffer.from(jpg, 'base64'))));
  writeFileSync(OUT + 'multiscan-page.jpg', Buffer.from(jpg, 'base64'));
  await b.close();
}
// 3. Le multi-scan sur cette page.
const browser = await launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + CAM] });
const { page } = await open(browser, true);
await page.waitForSelector('button.pkm-ms-shoot', { timeout: 30000 });
ok('mode gardé sur l’appareil : le scan rouvre en multi-scan', (await page.locator('button[role="tab"][aria-selected="true"]').innerText()) === 'Multi-scan');
// Caméra prête (vidéo lue) avant d'appuyer.
await page.waitForFunction(() => { const v = document.querySelector('#pkm-scan-cam video'); return v && v.readyState >= 2 && v.videoWidth > 0; }, null, { timeout: 30000 });
await page.waitForTimeout(600);
const leftBefore = await page.evaluate(() => (JSON.parse(localStorage.getItem('pkm-collection-v1') || '{}').scanN || 0));
const t0 = Date.now();
await page.locator('button.pkm-ms-shoot').click();
await page.waitForSelector('section[aria-label="Ta page scannée"]', { timeout: 90000 }).catch(() => {});
const ms = Date.now() - t0, resSec = page.locator('section[aria-label="Ta page scannée"]');
ok('page analysée en ' + (ms / 1000).toFixed(1) + ' s (écran « Ta page »)', (await resSec.count()) === 1 && ms < 60000);
const tiles = await resSec.locator('.pkm-ms-tile').evaluateAll(ts => ts.map(t => ({ cls: t.className, name: (t.querySelector('.pkm-ms-tname') || {}).textContent || '', num: (t.querySelector('.pkm-ms-tnum') || {}).textContent || '' })));
const want = PICK.map(id => { const c = LIST.find(x => x.id === id); return { name: c.name, num: c.num }; });
const right = tiles.filter((t, i) => want[i] && t.name === want[i].name && t.num.split('/')[0].replace(/^0+/, '') === String(want[i].num).replace(/^0+/, '')).length;
const wrongSure = tiles.filter((t, i) => /pkm-ms-t-ok/.test(t.cls) && !(want[i] && t.name === want[i].name)).length;
ok('9 cases dans l’ordre de la page : ' + right + ' cartes justes sur 9 (' + tiles.map(t => t.name + ' ' + t.num).join(', ') + ')', tiles.length === 9 && right >= 8);
ok('aucune carte fausse marquée sûre', wrongSure === 0);
const head = (await resSec.locator('.pkm-ms-res-head').innerText()).replace(/\s+/g, ' ');
ok('titre et consigne : « ' + head + ' »', /cartes? trouvées?/.test(head));
ok('valeur de la page et « Ajouter les … cartes à ma collection »', /Valeur de la page/.test(await resSec.innerText()) && /Ajouter les \d+ cartes à ma collection/.test(await resSec.locator('.pkm-ms-add').innerText()));
await page.screenshot({ path: shot('multiscan-page.png') });
// Scans du jour : une page = un seul scan (2027-01-01, porteur).
await page.waitForTimeout(600); const leftAfter = await page.evaluate(() => (JSON.parse(localStorage.getItem('pkm-collection-v1') || '{}').scanN || 0));
const found = tiles.filter(t => /pkm-ms-t-(ok|check)/.test(t.cls)).length;
ok('scans du jour : ' + leftBefore + ' → ' + leftAfter + ' (un seul pour la page, ' + found + ' cartes)', found > 1 && leftAfter - leftBefore === 1);
// 4. Correction d'une case : propositions, recherche, langue, vider.
await resSec.locator('.pkm-ms-tile').nth(0).click();
await page.waitForSelector('section.pkm-ms-edit', { timeout: 5000 });
const ed = page.locator('section.pkm-ms-edit');
ok('case ouverte : « ' + (await ed.locator('h2').innerText()) + ' », propositions du scan', /Case 1 sur 9/.test(await ed.locator('h2').innerText()) && (await ed.locator('.pkm-ms-cand').count()) >= 1);
await ed.locator('input[type="search"]').fill('Dracaufeu'); await ed.locator('input[type="search"]').dispatchEvent('change'); await page.waitForTimeout(250);
const nFound = await ed.locator('.pkm-ms-elist').nth(1).locator('.pkm-ms-cand').count();
ok('recherche « Dracaufeu » : ' + nFound + ' cartes', nFound >= 5);
await ed.locator('.pkm-ms-elist').nth(1).locator('.pkm-ms-cand').first().click(); await page.waitForTimeout(200);
const t0n = await resSec.locator('.pkm-ms-tile').nth(0).locator('.pkm-ms-tname').innerText();
ok('carte choisie à la main : case 1 = « ' + t0n + ' », marquée juste', /Dracaufeu/.test(t0n) && /pkm-ms-t-ok/.test(await resSec.locator('.pkm-ms-tile').nth(0).getAttribute('class')));
await resSec.locator('.pkm-ms-tile').nth(1).click(); await page.waitForSelector('section.pkm-ms-edit');
await page.locator('section.pkm-ms-edit button[role="radio"]:has-text("EN")').click(); await page.waitForTimeout(100);
await page.locator('section.pkm-ms-edit .pkm-tks-buy').click(); await page.waitForTimeout(400);
ok('langue changée : case 2 en EN', /EN/.test(await resSec.locator('.pkm-ms-tile').nth(1).locator('.pkm-ms-lg').innerText()));
await resSec.locator('.pkm-ms-tile').nth(8).click(); await page.waitForSelector('section.pkm-ms-edit');
await page.locator('section.pkm-ms-edit .pkm-ms-clear').click(); await page.waitForTimeout(400);
ok('« Vider cette case » : case 9 vide', /Vide/.test(await resSec.locator('.pkm-ms-tile').nth(8).innerText()));
// 5. État de la page et ajout.
await resSec.locator('.pkm-ms-cond:has-text("EX")').click(); await page.waitForTimeout(150);
ok('état de la page : Excellent', /Excellent/.test(await resSec.locator('.pkm-ms-condbox p').innerText()));
const addTxt = await resSec.locator('.pkm-ms-add').innerText();
const nBefore = await page.evaluate(() => (JSON.parse(localStorage.getItem('pkm-collection-v1') || '{}').purchases || []).length);
await resSec.locator('.pkm-ms-add').click(); await page.waitForTimeout(300);
const afx = await page.evaluate(() => { const el = document.querySelector('.pkm-afx'); return el ? (el.querySelector('.pkm-afx-what') || {}).textContent || '' : ''; });
const nAdd = parseInt((/(\d+) cartes/.exec(addTxt) || [0, 0])[1], 10);
ok('animation d’ajout : « ' + afx + ' »', new RegExp(nAdd + ' cartes ajoutées à Mes cartes').test(afx));
await page.waitForTimeout(800);
const saved = await page.evaluate(() => (JSON.parse(localStorage.getItem('pkm-collection-v1') || '{}').purchases || []));
const fresh = saved.slice(nBefore);
ok(nAdd + ' cartes enregistrées dans le classeur (« Multi-scan », état Excellent, 1 en anglais)', fresh.length === nAdd && fresh.every(a => a.where === 'Multi-scan' && a.lines[0].cond === 'EX') && fresh.filter(a => a.lines[0].lang === 'EN').length === 1);
ok('retour à la grille pour la page suivante', (await page.locator('section[aria-label="Ta page scannée"]').count()) === 0 && (await page.locator('button.pkm-ms-shoot').count()) === 1);
// 6. Le mode est gardé : retour à « 1 carte » possible.
await page.locator('button[role="tab"]:has-text("1 carte")').click(); await page.waitForTimeout(300);
ok('« 1 carte » : cadre d’une carte de retour, sans grille', (await page.locator('#pkm-scan-frame').count()) === 1 && (await page.locator('#pkm-ms-frame').count()) === 0);
// 7. Sans DropiPass : cadenas, « Accès verrouillé », et le scan rouvre sur « 1 carte » même si le multi-scan était gardé.
{
  // Caméra sans carte : sinon une fiche s'ouvrirait par-dessus.
  const b3 = await launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + blank] });
  const f = await open(b3, true, true), tab = f.page.locator('button[role="tab"]:has-text("Multi-scan")');
  await tab.waitFor({ timeout: 30000 }); await f.page.waitForTimeout(800);
  ok('sans DropiPass : le scan rouvre sur « 1 carte », multi-scan avec un cadenas', (await f.page.locator('#pkm-ms-frame').count()) === 0 && /pkm-ms-tab-lock/.test(await tab.getAttribute('class')));
  await tab.click(); await f.page.waitForTimeout(700);
  const t = await f.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  ok('sans DropiPass : un appui ouvre « Accès verrouillé » et l’offre, pas la grille', /Le multi-scan est réservé au DropiPass/.test(t) && /Découvrir le DropiPass/.test(t) && (await f.page.locator('#pkm-ms-frame').count()) === 0);
  await f.page.screenshot({ path: shot('multiscan-lock.png') });
  await b3.close();
}
await browser.close();
res.forEach(l => console.log(l));
console.log(errors.length ? 'ERREURS : ' + errors.join(' | ') : 'aucune erreur');
