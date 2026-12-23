// Scan rapide (2026-10-25, porteur) : une fausse caméra filme la carte de test (Zekrom TG05/TG30) ; la carte doit être
// reconnue vite (objectif 1,5 s, mesuré ici sur la machine de test), sa fiche s'ouvrir directement avec la carte, sa
// valeur Cardmarket, les 6 états illustrés et « Ajouter à ma collection », puis l'ajout arriver dans le classeur.
import { writeFileSync, readFileSync } from 'node:fs';
import { launch, BASE as E2E, shot, ROOT } from './helpers.mjs';
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
// 1. Vidéo de la fausse caméra : la photo de test réduite au centre d'une image portrait 720 × 1280, en MJPEG.
const OUT = ROOT + 'tools/web/e2e/out/', CAM = OUT + 'scan-cam.mjpeg';
{
  const b = await launch(), p = await b.newPage();
  const jpg = await p.evaluate(async src => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = 720; c.height = 1280;
    const g = c.getContext('2d'); g.fillStyle = '#5A4A3A'; g.fillRect(0, 0, 720, 1280);
    const w = 470, h = w * img.naturalHeight / img.naturalWidth; g.drawImage(img, (720 - w) / 2, (1280 - h) / 2 - 85, w, h);
    return c.toDataURL('image/jpeg', 0.92).split(',')[1];
  }, 'data:image/jpeg;base64,' + readFileSync(ROOT + 'tools/web/e2e/files/photo-tg05.jpg').toString('base64'));
  const frame = Buffer.from(jpg, 'base64');
  writeFileSync(CAM, Buffer.concat(Array.from({ length: 10 }, () => frame)));
  await b.close();
}
// 2. L'app avec cette caméra.
// playwright-core par helpers.mjs (le paquet « playwright » n'est pas installé en CI, 2026-11-01).
const browser = await launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + CAM] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['camera'] });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|pokemontcg/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?start=scan&today=2026-10-04&debug', { waitUntil: 'load' });
// Temps : de la caméra prête (lecture en cours) jusqu'à la fiche de la carte.
let tLive = 0;
const t0 = Date.now();
while (Date.now() - t0 < 90000) {
  const st = await page.evaluate(() => ({ sheet: !!document.querySelector('section[aria-label="Résultat du scan"]'), txt: document.body.innerText }));
  if (!tLive && !/Préparation de la lecture|Ouverture de la caméra/.test(st.txt) && /Place la carte dans le cadre/.test(st.txt)) tLive = Date.now();
  if (st.sheet) break;
  await page.waitForTimeout(40);
}
const tRes = Date.now(), sheet = page.locator('section[aria-label="Résultat du scan"]');
const ms = tLive ? tRes - tLive : -1;
ok('carte reconnue en ' + ms + ' ms après le démarrage de la lecture (objectif 1 500 ms sur téléphone)', (await sheet.count()) === 1 && ms > 0 && ms <= 1500);
console.log('écran Scan ouvert → fiche : ' + (tRes - t0) + ' ms (dont chargement de la page et de la caméra)');
const txt = (await sheet.innerText()).replace(/\s+/g, ' ');
ok('fiche directe : ' + txt.slice(0, 90) + '…', /Zekrom/.test(txt) && /TG05/.test(txt) && (await page.locator('section[aria-label="C’est laquelle ?"]').count()) === 0);
ok('carte affichée en grand', await sheet.locator('.pkm-scan-card img').evaluate(i => i.getBoundingClientRect().width >= 150));
ok('valeur et « Moyenne sur le prix du marché en Near Mint », sans « Cardmarket »', /Moyenne sur le prix du marché en Near Mint/.test(txt) && !/Valeur Cardmarket/.test(txt) && /€|Pas encore de cote/.test(txt));
// Prix qui monte (2026-11-30, porteur) : la valeur part de 0 €, monte en or jusqu'à la valeur Cardmarket, puis éclat et
// pièces « € » qui jaillissent.
{
  const num = t => Number(String(t || '').replace(/[^\d,]/g, '').replace(',', '.')) || 0;
  const target = await page.evaluate(() => Number((document.querySelector('.pkm-scan-val') || {}).getAttribute?.('data-v')) || 0);
  const seen = [], t1 = Date.now(); let gold = false, coins = 0, paid = false;
  while (Date.now() - t1 < 3200) {
    const st = await page.evaluate(() => { const e = document.querySelector('.pkm-scan-val'), b = document.querySelector('.pkm-scan-valbox'); return { t: e ? e.textContent : '', gold: !!(b && b.classList.contains('pkm-scan-counting')), paid: !!(b && b.classList.contains('pkm-scan-paid')), coins: document.querySelectorAll('.pkm-cash-coin').length }; });
    seen.push(num(st.t)); gold = gold || st.gold; paid = paid || st.paid; coins = Math.max(coins, st.coins);
    await page.waitForTimeout(60);
  }
  const rising = seen.every((v, i) => !i || v >= seen[i - 1] - 0.001), last = seen[seen.length - 1];
  ok('prix qui monte : ' + seen.filter((v, i) => i % 6 === 0).map(v => v.toFixed(2)).join(' → ') + ' (cote ' + target + ' €)', target > 0 && seen[0] < target * 0.5 && rising && Math.abs(last - target) < 0.006 && new Set(seen).size >= 5);
  ok('valeur en or pendant la montée, puis éclat et pièces « € » (' + coins + ')', gold && paid && coins >= 8);
}
const conds = sheet.locator('[aria-label="État"] button');
ok('6 états illustrés : ' + (await conds.allInnerTexts()).map(t => t.split('\n')[0]).join(', '), (await conds.count()) === 6 && (await conds.locator('img').count()) === 6);
const val = async () => (await sheet.locator('section[aria-label="Valeur de la carte"]').innerText()).replace(/\s+/g, ' ');
const vNM = await val(); await conds.nth(0).click(); await page.waitForTimeout(150); const vMT = await val();
ok('la valeur suit l’état (Near Mint → Mint) : ' + vMT, vMT !== vNM && /Moyenne sur le prix du marché · Mint/.test(vMT));
await page.screenshot({ path: shot('scan-fiche.png') });
const nBefore = await page.evaluate(() => (JSON.parse(localStorage.getItem('pkm-collection-v1') || '{}').purchases || []).length);
await sheet.locator('button:has-text("Ajouter à ma collection")').click(); await page.waitForTimeout(250);
// 2026-11-19 (porteur) : même animation que l'ajout depuis une fiche (carte qui s'envole dans le classeur, « +X € »).
const afx = await page.evaluate(() => { const el = document.querySelector('.pkm-afx'); return el ? { item: !!el.querySelector('.pkm-afx-item img'), gain: (el.querySelector('.pkm-afx-gain') || {}).textContent || '', what: (el.querySelector('.pkm-afx-what') || {}).textContent || '' } : null; });
ok('animation d’ajout au classeur : ' + (afx ? afx.gain + ' · ' + afx.what : 'absente'), !!afx && afx.item && /^\+/.test(afx.gain) && /Mes cartes/.test(afx.what));
// La consigne de la caméra pour la carte suivante (« Carte ajoutée : place la suivante dans le cadre ») n'est pas un message
// du bas : elle peut déjà s'afficher sur une machine plus lente (GitHub, 2026-11-21).
ok('plus de message du bas pendant l’animation', await page.evaluate(() => !Array.from(document.querySelectorAll('[role="status"]')).some(e => !e.closest('.pkm-afx') && /ajout/i.test(e.textContent) && !/place la suivante dans le cadre/.test(e.textContent))));
await page.waitForTimeout(450);
await page.waitForFunction(n => { const d = JSON.parse(localStorage.getItem('pkm-collection-v1')); return d.purchases && d.purchases.length > n; }, nBefore, { timeout: 5000 }).catch(() => {});
const saved = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('pkm-collection-v1')); const l = d.purchases.slice(-1)[0].lines[0]; return { pid: l.pid, cond: l.cond }; });
ok('ajout enregistré : ' + saved.pid + ' · ' + saved.cond, /tg05/i.test(saved.pid) && saved.cond === 'MT');
ok('retour à la caméra pour la carte suivante', (await page.locator('section[aria-label="Résultat du scan"]').count()) === 0);
// 2026-12-18 (porteur) : 1,5 s sans aucune lecture après un scan réussi, puis la caméra relit ; la carte ajoutée et ses
// voisines n'ouvrent plus les propositions (« Le plus probable »).
const pz = await page.evaluate(() => { const S = window.__pkmScan && window.__pkmScan.SCAN; return S ? { on: S.paused(), left: S.pauseUntil - Date.now() } : null; });
ok('pause de 1,5 s après l’ajout (' + (pz ? Math.round(pz.left) + ' ms restantes' : 'SCAN absent') + ')', !!pz && pz.left > 0 && pz.left <= 1500);
await page.waitForTimeout(Math.max(0, (pz ? pz.left : 0)) + 100);
ok('pause finie : la caméra relit', await page.evaluate(() => !window.__pkmScan.SCAN.paused()));
ok('pas de propositions pour la carte qu’on vient d’ajouter', (await page.locator('section[aria-label="Résultat du scan"]').count()) === 0);
// 2026-12-18 (porteur : « enlève le pop après chaque scan ») : une lecture pas sûre (« ask ») n'ouvre plus « C'est
// laquelle ? » à la caméra ; la lecture continue. Une photo importée garde ses propositions.
const askLive = await page.evaluate(() => {
  const S = window.__pkmScan.SCAN, C = window.__pkmScan.ScanCore, inst = S.inst || window.__pkm, real = C.decide, q = inst.scanQuota();
  C.decide = () => ({ state: 'ask', ids: S.idx.rows.slice(100, 103).map(r => r[S.idx.F.id]) });
  S.pauseUntil = 0; S.cool = new Map();
  let opened; try { opened = S.consider(inst, { num: '', name: '', vis: null }, false); } finally { C.decide = real; }
  return { opened, pick: window.__pkm.st().scanPhase, left: q.left, msg: window.__pkm.st().scanMsg };
});
ok('lecture pas sûre à la caméra : pas de fenêtre « C’est laquelle ? » (' + askLive.pick + ')', askLive.left > 0 && askLive.opened === false && askLive.pick !== 'pick' && /Lecture en cours/.test(askLive.msg) && (await page.locator('section[aria-label="C’est laquelle ?"]').count()) === 0);
// 2026-12-23 (porteur) : fiche refermée sans ajouter → pas de « C'est laquelle ? », pause de 1,5 s sans message.
{
  const PICK = 'section[aria-label="C’est laquelle ?"]', SHEET = 'section[aria-label="Résultat du scan"]';
  await page.evaluate(() => { const S = window.__pkmScan.SCAN; S.pauseUntil = 0; S.cool = new Map(); S.frames = []; });
  await page.waitForSelector(SHEET, { timeout: 15000 });
  await page.mouse.click(195, 30); await page.waitForTimeout(120);
  const a = await page.evaluate(() => { const S = window.__pkmScan.SCAN, s = window.__pkm.st(); return { left: S.pauseUntil - Date.now(), ph: s.scanPhase, msg: s.scanMsg }; });
  let pop = 0; for (let i = 0; i < 25; i++) { pop += await page.locator(PICK).count() + await page.locator(SHEET).count(); await page.waitForTimeout(80); }
  ok('fiche refermée sans ajouter : caméra, pause invisible (' + Math.round(a.left) + ' ms), aucune fenêtre pendant 2 s', a.ph === 'live' && a.left > 0 && a.left <= 1500 && !a.msg && pop === 0);
  // Bouton « Pas la bonne carte ? » : les propositions restent accessibles, à la demande.
  await page.evaluate(() => { const S = window.__pkmScan.SCAN; S.pauseUntil = 0; S.cool = new Map(); });
  await page.waitForSelector(SHEET, { timeout: 15000 });
  await page.locator(SHEET + ' button:has-text("Pas la bonne carte ?")').click(); await page.waitForTimeout(200);
  ok('« Pas la bonne carte ? » ouvre les propositions', (await page.locator(PICK).count()) === 1);
  await page.locator(PICK + ' button').last().click(); await page.waitForTimeout(200);
  ok('« Réessayer » : retour à la caméra', (await page.locator(PICK).count()) === 0 && await page.evaluate(() => window.__pkm.st().scanPhase === 'live'));
}
await page.goto(E2E + '/?start=home&today=2026-10-04', { waitUntil: 'load' }); await page.waitForTimeout(1500);
ok('la carte scannée est dans « Mon classeur »', (await page.locator('section[aria-label="Mon classeur"] button[aria-label^="Zekrom"]').count()) > 0);
await browser.close();
// 3. Vraie carte (scan TCGdex du banc d'essai, Pikachu-ex de Étincelles Déferlantes) filmée un peu de travers : reconnue par son dessin,
// sans attendre la lecture du texte (2026-11-08, porteur : résultat instantané).
{
  const CAM2 = OUT + 'scan-cam-real.mjpeg';
  const b0 = await launch(), p0 = await b0.newPage();
  const jpg = await p0.evaluate(async src => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = 720; c.height = 1280;
    const g = c.getContext('2d'); g.fillStyle = '#3A4048'; g.fillRect(0, 0, 720, 1280);
    g.translate(360, 555); g.rotate(-2 * Math.PI / 180);
    const w = 440, h = w * img.naturalHeight / img.naturalWidth; g.drawImage(img, -w / 2, -h / 2, w, h);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }, 'data:image/jpeg;base64,' + readFileSync(ROOT + 'tools/web/e2e/files/bench/sv08-238.jpg').toString('base64'));
  writeFileSync(CAM2, Buffer.concat(Array.from({ length: 10 }, () => Buffer.from(jpg, 'base64'))));
  await b0.close();
  const b2 = await launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + CAM2] });
  const c2 = await b2.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] });
  await c2.route(/fonts\.(googleapis|gstatic)|openfreemap|pokemontcg|tcgdex/, r => r.abort());
  const p2 = await c2.newPage(); p2.on('pageerror', e => errors.push(e.message));
  await p2.goto(E2E + '/?start=scan&today=2026-10-04', { waitUntil: 'load' });
  const s0 = Date.now(); let sLive = 0, done = false;
  while (Date.now() - s0 < 60000) {
    const st = await p2.evaluate(() => ({ sheet: !!document.querySelector('section[aria-label="Résultat du scan"]'), txt: document.body.innerText }));
    if (!sLive && /Place la carte dans le cadre/.test(st.txt) && !/Préparation de la lecture|Ouverture de la caméra/.test(st.txt)) sLive = Date.now();
    if (st.sheet) { done = true; break; }
    await p2.waitForTimeout(20);
  }
  const s1 = Date.now(), t2 = done ? (await p2.locator('section[aria-label="Résultat du scan"]').innerText()).replace(/\s+/g, ' ') : '';
  ok('vraie carte reconnue par son dessin en ' + (sLive ? s1 - sLive : -1) + ' ms après l’allumage de la caméra (' + (s1 - s0) + ' ms depuis l’ouverture du scan) : ' + t2.slice(0, 60), done && /Pikachu/.test(t2) && sLive && s1 - sLive <= 1500);
  await b2.close();
}
// 4. La même carte dans un toploader (2026-11-26, porteur : « scanner en 2 s max la carte même si elle est dans une
// sleeve ou une protection ») : cadre épais transparent, voile, reflet doux en diagonale, carte posée au fond (83 % du
// toploader, que l'utilisateur aligne sur le cadre de l'écran). La carte doit être retrouvée dans le plastique et sa
// fiche ouverte en 2 s au plus après l'allumage de la caméra.
{
  const CAM3 = OUT + 'scan-cam-toploader.mjpeg';
  const b0 = await launch(), p0 = await b0.newPage();
  const jpg = await p0.evaluate(async src => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = 720; c.height = 1280;
    const g = c.getContext('2d'); g.fillStyle = '#5A4A3A'; g.fillRect(0, 0, 720, 1280);
    const th = 560, tw = th * 76 / 102, w = tw * 63 / 76, h = w * img.naturalHeight / img.naturalWidth, rim = tw * 2.5 / 76;
    g.translate(360, 555); g.rotate(1 * Math.PI / 180);
    g.drawImage(img, -w / 2, th / 2 - rim - 4 - h, w, h);
    const x = -tw / 2, y = -th / 2;
    g.fillStyle = 'rgba(235,242,255,0.1)'; g.fillRect(x, y, tw, th);
    const gr = g.createLinearGradient(x, y, x + tw, y + th);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.3, 'rgba(255,255,255,0)'); gr.addColorStop(0.38, 'rgba(255,255,255,0.3)'); gr.addColorStop(0.46, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x, y, tw, th);
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(x, y, tw, rim); g.fillRect(x, y + th - rim, tw, rim); g.fillRect(x, y + rim, rim, th - 2 * rim); g.fillRect(x + tw - rim, y + rim, rim, th - 2 * rim);
    g.lineWidth = 2.5; g.strokeStyle = 'rgba(255,255,255,0.7)'; g.strokeRect(x + 1, y + 1, tw - 2, th - 2);
    g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,0.28)'; g.strokeRect(x + rim, y + rim, tw - 2 * rim, th - 2 * rim);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }, 'data:image/jpeg;base64,' + readFileSync(ROOT + 'tools/web/e2e/files/bench/sv08-238.jpg').toString('base64'));
  writeFileSync(CAM3, Buffer.concat(Array.from({ length: 10 }, () => Buffer.from(jpg, 'base64'))));
  await b0.close();
  const b3 = await launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + CAM3] });
  const c3 = await b3.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] });
  await c3.route(/fonts\.(googleapis|gstatic)|openfreemap|pokemontcg|tcgdex/, r => r.abort());
  const p3 = await c3.newPage(); p3.on('pageerror', e => errors.push(e.message));
  await p3.goto(E2E + '/?start=scan&today=2026-10-04', { waitUntil: 'load' });
  const s0 = Date.now(); let sLive = 0, done = false;
  while (Date.now() - s0 < 60000) {
    const st = await p3.evaluate(() => ({ sheet: !!document.querySelector('section[aria-label="Résultat du scan"]'), txt: document.body.innerText }));
    if (!sLive && /Place la carte dans le cadre/.test(st.txt) && !/Préparation de la lecture|Ouverture de la caméra/.test(st.txt)) sLive = Date.now();
    if (st.sheet) { done = true; break; }
    await p3.waitForTimeout(20);
  }
  const s1 = Date.now(), t3 = done ? (await p3.locator('section[aria-label="Résultat du scan"]').innerText()).replace(/\s+/g, ' ') : '';
  ok('carte dans un toploader reconnue en ' + (sLive ? s1 - sLive : -1) + ' ms après l’allumage de la caméra (' + (s1 - s0) + ' ms depuis l’ouverture du scan) : ' + t3.slice(0, 60), done && /Pikachu/.test(t3) && sLive && s1 - sLive <= 2000);
  await b3.close();
}
// 5. Classeur effleuré (2026-12-23, porteur) : la caméra passe sur 6 cartes sans s'arrêter (≈ 0,45 s par carte), puis
// s'arrête sur la dernière. Rien ne doit s'ouvrir pendant le passage ; la dernière doit s'ouvrir.
{
  const CAM4 = OUT + 'scan-cam-binder.mjpeg', SWEEP = 6, PER = 14, STOP = 90;
  const L = JSON.parse(readFileSync(ROOT + 'tools/web/e2e/files/bench/cards.json', 'utf8')).map(c => c.id).filter(id => id !== 'sv08-238').slice(0, SWEEP).concat('sv08-238');
  const b0 = await launch(), p0 = await b0.newPage();
  const frames = await p0.evaluate(async ({ srcs, SWEEP, PER, STOP }) => {
    const im = await Promise.all(srcs.map(async s => { const i = new Image(); i.src = s; await i.decode(); return i; }));
    const c = document.createElement('canvas'); c.width = 720; c.height = 1280; const g = c.getContext('2d'), out = [];
    const one = x => { g.fillStyle = '#20242B'; g.fillRect(0, 0, 720, 1280); im.forEach((m, k) => { const w = 440, h = w * m.naturalHeight / m.naturalWidth, X = 360 + (k - x) * 470; if (Math.abs(X - 360) < 620) g.drawImage(m, X - w / 2, 555 - h / 2, w, h); }); return c.toDataURL('image/jpeg', 0.8).split(',')[1]; };
    for (let f = 0; f <= SWEEP * PER; f++) out.push(one(f / PER));
    const last = one(SWEEP); for (let f = 0; f < STOP; f++) out.push(last);
    return out;
  }, { srcs: L.map(id => 'data:image/jpeg;base64,' + readFileSync(ROOT + 'tools/web/e2e/files/bench/' + id + '.jpg').toString('base64')), SWEEP, PER, STOP });
  writeFileSync(CAM4, Buffer.concat(frames.map(f => Buffer.from(f, 'base64'))));
  await b0.close();
  const b4 = await launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + CAM4] });
  const c4 = await b4.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] });
  await c4.route(/fonts\.(googleapis|gstatic)|openfreemap|pokemontcg|tcgdex/, r => r.abort());
  const p4 = await c4.newPage(); p4.on('pageerror', e => errors.push(e.message));
  await p4.goto(E2E + '/?start=scan&today=2026-10-04&debug', { waitUntil: 'load' });
  // 3 passages : chaque fiche ouverte est notée puis refermée, comme le ferait l'utilisateur.
  const got = await p4.evaluate(async () => {
    const S = () => window.__pkmScan && window.__pkmScan.SCAN, out = [], t0 = Date.now(); 
    while (Date.now() - t0 < 30000 && out.length < 3) {
      const s = window.__pkm && window.__pkm.st();
      if (s && s.scanSheet && s.scanPid) { out.push(s.scanPid); S().resume(window.__pkm, [], 0, ''); }
      await new Promise(r => setTimeout(r, 40));
    }
    return out;
  });
  ok('classeur effleuré : seule la carte sur laquelle on s’arrête s’ouvre (' + got.join(', ') + ')', got.length >= 2 && got.every(id => id === 'sv08-238'));
  await b4.close();
}
console.log(res.join('\n'));
console.log(errors.length ? 'Erreurs : ' + errors.join(' | ') : 'aucune erreur');
