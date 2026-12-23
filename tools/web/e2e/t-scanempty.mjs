// Scan sans carte (2026-11-29, porteur) : « Lorsque j'ouvre le scan et qu'il n'y a absolument aucune carte, le scan se
// met à scanner en continu et me propose au bout de 3 s une carte aléatoire ; lorsque l'on sélectionne "Aucune de ces
// cartes", ça ouvre une page aléatoire avec des items. Je ne veux plus que cette page existe, ni que le scan se mette à
// fonctionner dans la nature tant qu'il ne détecte pas de carte. »
// 1. Une fausse caméra filme une scène sans carte (table en bois, plafond, écran de téléphone avec du texte et des
//    chiffres, aux proportions d'un téléphone), dos d'une carte, toujours la même image (le pire cas : le même dessin
//    lointain revient à chaque image) : en 12 s, aucune proposition ni fiche ; sans rectangle de carte (table, plafond),
//    « En attente d'une carte… », pas de trait de lecture, pas de lecture du texte.
// 2. Propositions : un seul bouton « Aucune de ces cartes · Réessayer », qui revient à la caméra (plus de page du Marché).
// 3. « Rechercher une carte à la main » (aide) et 4. « Rechercher une carte » (caméra refusée) : la page « Toutes les
//    séries », en haut, avec toutes les séries (plus la page du Marché), par un glissement de page comme le reste de
//    l'app : l'aide redescend, puis la page arrive de la droite et le scan recule avec l'image de la caméra figée.
import { writeFileSync, readFileSync } from 'node:fs';
import { launch, BASE as E2E, shot, ROOT } from './helpers.mjs';
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const OUT = ROOT + 'tools/web/e2e/out/';
// Scènes dessinées dans une page (720 × 1280, comme une vidéo de téléphone en portrait).
const SCENES = {
  'table en bois': `g.fillStyle = '#7B5532'; g.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 3) { g.fillStyle = 'rgba(' + (60 + 40 * Math.sin(y / 23 + Math.sin(y / 97) * 3)) + ',30,10,0.35)'; g.fillRect(0, y, W, 2); }`,
  'plafond éclairé': `const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#F4F4F2'); gr.addColorStop(1, '#C9CBCC'); g.fillStyle = gr; g.fillRect(0, 0, W, H); const r2 = g.createRadialGradient(W * 0.7, H * 0.3, 10, W * 0.7, H * 0.3, 260); r2.addColorStop(0, 'rgba(255,255,255,1)'); r2.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r2; g.fillRect(0, 0, W, H);`,
  // Dos d'une carte (carte retournée : de vrais bords de carte, mais aucun dessin du catalogue).
  'dos d’une carte': `g.fillStyle = '#5A4A3A'; g.fillRect(0, 0, W, H); const w = 470, h = w * 88 / 63, x = (W - w) / 2, y = (H - h) / 2 - 85; g.fillStyle = '#1B3E8C'; g.beginPath(); g.roundRect(x, y, w, h, 18); g.fill(); g.fillStyle = '#2F6BD0'; g.beginPath(); g.roundRect(x + 22, y + 22, w - 44, h - 44, 12); g.fill(); for (let k = 0; k < 7; k++) { g.strokeStyle = 'rgba(120,180,255,' + (0.5 - k * 0.06) + ')'; g.lineWidth = 14; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, 60 + k * 26, 40 + k * 34, k * 0.5, 0, 6.2); g.stroke(); } g.fillStyle = '#D8262E'; g.beginPath(); g.arc(x + w / 2, y + h / 2, 70, Math.PI, 0); g.fill(); g.fillStyle = '#F2F2F2'; g.beginPath(); g.arc(x + w / 2, y + h / 2, 70, 0, Math.PI); g.fill(); g.fillStyle = '#111'; g.fillRect(x + w / 2 - 70, y + h / 2 - 6, 140, 12); g.beginPath(); g.arc(x + w / 2, y + h / 2, 22, 0, 7); g.fill(); g.fillStyle = '#F2F2F2'; g.beginPath(); g.arc(x + w / 2, y + h / 2, 13, 0, 7); g.fill();`,
  'écran avec du texte': `g.fillStyle = '#0B0C0E'; g.fillRect(0, 0, W, H); const sh = H * 0.72, sw = sh * 9 / 19.5, sx = (W - sw) / 2, sy = H * 0.12; g.fillStyle = '#F7F7F7'; g.fillRect(sx, sy, sw, sh); g.fillStyle = '#333'; g.font = '22px Arial'; for (let k = 0; k < 16; k++) g.fillText('Annonce ' + (k + 1) + ' · 1/90 · 12 €', sx + 16, sy + 50 + k * 54);`
};
const cam = async (name, code) => {
  const b = await launch(), p = await b.newPage();
  const jpg = await p.evaluate(code => {
    const W = 720, H = 1280, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    new Function('g', 'W', 'H', code)(g, W, H);
    const d = g.getImageData(0, 0, W, H); let s = 5; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const n = (s / 2147483647 - 0.5) * 14; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  }, code);
  await b.close();
  const f = OUT + 'scan-empty-' + name.replace(/[^a-z]+/gi, '-') + '.mjpeg';
  writeFileSync(f, Buffer.concat(Array.from({ length: 10 }, () => Buffer.from(jpg, 'base64'))));
  return f;
};
const open = async file => {
  const b = await launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + file] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|pokemontcg|tcgdex/, r => r.abort());
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=scan&today=2026-10-04&debug', { waitUntil: 'load' });
  return { b, page };
};
// 1. Scènes sans carte.
for (const [name, code] of Object.entries(SCENES)) {
  const { b, page } = await open(await cam(name, code));
  // Lectures du texte comptées (ScanOcr.read est appelé sur cet objet par la boucle de lecture).
  await page.waitForFunction(() => window.__pkmScan && window.__pkmScan.ScanOcr, null, { timeout: 30000 });
  await page.evaluate(() => { const O = window.__pkmScan.ScanOcr, r = O.read; window.__reads = 0; O.read = function () { window.__reads++; return r.apply(this, arguments); }; });
  // SCAN_OLD=1 : comportement d'avant le 2026-11-29 (présence toujours vraie, propositions sans indice net), pour
  // vérifier que ce test voit bien le défaut.
  if (process.env.SCAN_OLD) await page.evaluate(() => { const C = window.__pkmScan.ScanCore; C.present = () => true; C.ASK.n = 0; });
  const t0 = Date.now(); let live = 0, waiting = 0, laser = 0, opened = '', n = 0;
  while (Date.now() - t0 < 60000) {
    const st = await page.evaluate(() => ({ pick: !!document.querySelector('section[aria-label="C’est laquelle ?"]'), sheet: !!document.querySelector('section[aria-label="Résultat du scan"]'),
      txt: document.body.innerText, laser: !!document.querySelector('[style*="pkmScanLine"]') }));
    if (!live && /Place la carte dans le cadre/.test(st.txt) && !/Préparation de la lecture|Ouverture de la caméra/.test(st.txt)) live = Date.now();
    if (st.pick || st.sheet) { opened = st.pick ? 'propositions' : 'fiche'; break; }
    if (live) { n++; if (/En attente d’une carte/.test(st.txt)) waiting++; if (st.laser) laser++; if (Date.now() - live > 12000) break; }
    await page.waitForTimeout(100);
  }
  const reads = await page.evaluate(() => window.__reads);
  if (name === 'écran avec du texte') await page.screenshot({ path: shot('scan-sans-carte.png') });
  ok(name + ' : rien de proposé en 12 s (' + (opened || 'aucune proposition, aucune fiche') + ')', live && !opened);
  // Dos d'une carte (vrais bords de carte) et écran couvert de lignes de texte (l'app y voit un rectangle de carte) :
  // la lecture peut tourner ; seulement : rien de proposé.
  if (!/^dos|^écran/.test(name)) ok(name + ' : « En attente d’une carte… » ' + waiting + '/' + n + ', trait de lecture ' + laser + '/' + n + ', lectures du texte ' + reads, live && n > 50 && waiting >= n * 0.9 && laser <= n * 0.1 && reads <= 6);
  else console.log(name + ' : « En attente d’une carte… » ' + waiting + '/' + n + ', lectures du texte ' + reads);
  await b.close();
}
// 2 et 3. Propositions et aide (même caméra : la table).
{
  const { b, page } = await open(OUT + 'scan-empty-table-en-bois.mjpeg');
  await page.waitForFunction(() => /En attente d’une carte/.test(document.body.innerText), null, { timeout: 60000 });
  // 3 propositions posées à la main (cartes du catalogue du scan).
  await page.evaluate(() => { const I = window.__pkmScan.SCAN.idx; window.__pkm.setState({ scanPhase: 'pick', scanAsk: true, scanCands: I.rows.slice(100, 103).map(r => r[I.F.id]) }); });
  await page.waitForTimeout(600);
  const pick = page.locator('section[aria-label="C’est laquelle ?"]');
  const btns = await pick.locator('button').allInnerTexts();
  ok('propositions : un seul bouton « Aucune de ces cartes · Réessayer » (' + btns.filter(t => /Aucune|Réessayer/.test(t)).join(' | ') + ')', btns.filter(t => /Aucune de ces cartes · Réessayer/.test(t)).length === 1 && btns.filter(t => /Aucune|Réessayer/.test(t)).length === 1);
  await pick.locator('button:has-text("Aucune de ces cartes")').click(); await page.waitForTimeout(700);
  const st = await page.evaluate(() => { const s = window.__pkm.st(); return { screen: s.screen, ph: s.scanPhase }; });
  ok('« Aucune de ces cartes » : retour à la caméra (' + st.screen + ', ' + st.ph + '), pas de page du Marché', st.screen === 'scan' && st.ph === 'live' && (await page.locator('input[aria-label="Rechercher une carte ou un produit"]').count()) === 0 && (await pick.count()) === 0);
  await page.locator('.pkm-scan-helpbtn').click(); await page.waitForTimeout(600);
  // Transition (2026-11-29, porteur : « plus satisfaisante, moins brusque ») : l'aide redescend d'abord, puis « Toutes
  // les séries » arrive de la droite par-dessus le scan, qui recule avec l'image de la caméra figée (pas un écran noir).
  await page.evaluate(() => {
    const rec = window.__tr = []; const t0 = performance.now();
    const tick = () => {
      const t = performance.now() - t0, root = document.querySelector('#app .pkm-root');
      const snap = root && [...root.children].find(c => c.getAttribute('aria-hidden') === 'true' && c.hasAttribute('inert') && c.dataset.on);
      const main = document.querySelector('#app main'), sh = document.querySelector('.pkm-scanhelp');
      let tx = null; if (snap) { const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(snap).transform); tx = m ? parseFloat(m[1].split(',')[4]) : 0; }
      let lit = null; const cv = snap && snap.querySelector('canvas');
      if (cv && cv.width) { try { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let s = 0; for (let i = 0; i < d.length; i += 4 * 97) s += d[i] + d[i + 1] + d[i + 2]; lit = s / (d.length / (4 * 97)) / 3; } catch (e) { lit = -1; } }
      const mainA = main ? [...(main.parentElement || main).children].some(el => el.getAnimations().some(a => a.playState === 'running' && a.effect && a.effect.getKeyframes().some(k => /translateX\(100%\)/.test(k.transform || '')))) : false;
      rec.push({ t: Math.round(t), screen: window.__pkm.st().screen, sheet: !!sh, closing: !!(sh && sh.dataset.closing), snap: !!snap, tx, lit, video: !!(snap && snap.querySelector('video')), mainA });
      if (t < 1600) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.locator('button:has-text("Rechercher une carte à la main")').click(); await page.waitForTimeout(1800);
  const tr = await page.evaluate(() => window.__tr);
  const firstSer = tr.find(f => f.screen === 'collection'), closing = tr.filter(f => f.closing && f.screen === 'scan'), snaps = tr.filter(f => f.snap);
  ok('transition : l\'aide redescend d\'abord (' + closing.length + ' images, scan encore affiché), puis « Toutes les séries » à ' + (firstSer ? firstSer.t : '?') + ' ms', closing.length >= 3 && firstSer && firstSer.t >= 250);
  ok('transition : la page du scan recule (' + snaps.length + ' images, décalage ' + (snaps.length ? Math.round(snaps[snaps.length - 1].tx) : '?') + ' px) pendant que la nouvelle arrive de la droite (' + tr.filter(f => f.mainA).length + ' images)', snaps.length >= 8 && snaps.some(f => f.tx < -40) && tr.some(f => f.mainA));
  ok('transition : image de la caméra figée dans la page qui recule (luminosité ' + (snaps.find(f => f.lit != null) || {}).lit + '), pas de vidéo copiée', snaps.some(f => f.lit > 8) && !snaps.some(f => f.video));
  ok('transition : terminée, plus de copie de la page du scan', !tr[tr.length - 1].snap);
  // Page « Toutes les séries » en haut, avec toutes les séries et la recherche vide (2026-11-29, porteur).
  const series = async () => ({ screen: await page.evaluate(() => window.__pkm.st().screen), top: await page.evaluate(() => document.querySelector('#app main').scrollTop),
    groups: await page.locator('main section[aria-label][id^="pkm-ser-"]').count(), q: await page.inputValue('input[aria-label="Rechercher dans le catalogue"]').catch(() => null),
    market: await page.locator('input[aria-label="Rechercher une carte ou un produit"]').count() });
  const s2 = await series();
  ok('« Rechercher une carte à la main » (aide) : « Toutes les séries » en haut, ' + s2.groups + ' séries, recherche vide', s2.screen === 'collection' && s2.top === 0 && s2.groups >= 10 && s2.q === '' && !s2.market);
  await page.screenshot({ path: shot('scan-recherche-main.png') });
  await b.close();
}
// 4. Caméra refusée : « Rechercher une carte » ouvre aussi « Toutes les séries ».
{
  const b = await launch({ args: ['--use-fake-device-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|pokemontcg|tcgdex/, r => r.abort());
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  // Caméra refusée par le navigateur (comme un refus de l'utilisateur).
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('refus', 'NotAllowedError')); });
  await page.goto(E2E + '/?start=scan&today=2026-10-04&debug', { waitUntil: 'load' });
  await page.waitForFunction(() => /Caméra refusée/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
  const panel = /Caméra refusée/.test(await page.locator('body').innerText());
  await page.evaluate(() => { const rec = window.__tr = []; const t0 = performance.now(); const tick = () => { const t = performance.now() - t0, root = document.querySelector('#app .pkm-root'); rec.push({ t, snap: !!(root && [...root.children].find(c => c.hasAttribute('inert') && c.dataset.on)) }); if (t < 900) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await page.locator('button:has-text("Rechercher une carte")').first().click(); await page.waitForTimeout(1200);
  const tr = await page.evaluate(() => window.__tr);
  ok('caméra refusée → glissement de page (' + tr.filter(f => f.snap).length + ' images)', tr.filter(f => f.snap).length >= 8);
  const st = { screen: await page.evaluate(() => window.__pkm.st().screen), groups: await page.locator('main section[aria-label][id^="pkm-ser-"]').count(),
    q: await page.inputValue('input[aria-label="Rechercher dans le catalogue"]').catch(() => null), market: await page.locator('input[aria-label="Rechercher une carte ou un produit"]').count() };
  ok('caméra refusée → « Rechercher une carte » : « Toutes les séries » (' + st.screen + ', ' + st.groups + ' séries)', panel && st.screen === 'collection' && st.groups >= 10 && st.q === '' && !st.market);
  await b.close();
}
console.log(res.join('\n'));
console.log(errors.length ? 'Erreurs : ' + errors.join(' | ') : 'aucune erreur');
if (res.some(r => r.startsWith('✗')) || errors.length) process.exitCode = 1;
