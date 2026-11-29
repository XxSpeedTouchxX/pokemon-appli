// Scan sous pochette ou toploader (2026-11-28, porteur : « lorsque la carte est dans sa sleeve ou son toploader,
// l'application n'arrive presque pas à l'identifier »). Vraies cartes du banc d'essai (files/bench/<id>.jpg) :
// 1. bande de reflet (lampe du plafond) : ScanPrint.deglare retrouve sa direction à quelques degrés près et le dessin
//    corrigé est plus proche de la bonne carte ;
// 2. tache ronde de la lampe du téléphone : ScanPrint.despot la retrouve et le dessin corrigé est plus proche ;
// 3. carte sans reflet : aucune tache inventée ;
// 4. SCAN.look sur une carte dans un toploader (bord intérieur du plastique pris pour la carte) avec la tache de la lampe :
//    bonne carte en tête, tache signalée ;
// 5. règle de la lampe (SCAN.spotCheck) : éteinte après 3 images de suite avec la tache, jamais si elle est déjà éteinte.
import { launch, BASE as E2E } from './helpers.mjs';
import fs from 'node:fs';
const BENCH = new URL('./files/bench/', import.meta.url);
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?start=home&debug', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pkmScan, null, { timeout: 20000 });
await page.evaluate(async () => { const S = window.__pkmScan; await S.SCAN.catalog(); await S.SCAN.prints(); });
// Cartes de toutes les époques (Écarlate et Violet, Épée et Bouclier, Soleil et Lune, XY, Noir et Blanc, Wizards).
const IDS = ['sv08-122', 'sv03-104', 'sv10.5b-170', 'swsh12-123', 'swsh8-156', 'sm10-24', 'xy6-87', 'bw2-4', 'hgss2-93', 'base1-42']
  .filter(id => fs.existsSync(new URL(id + '.jpg', BENCH)));
const rows = [];
for (const id of IDS) {
  const b64 = fs.readFileSync(new URL(id + '.jpg', BENCH)).toString('base64');
  rows.push(await page.evaluate(async ([b64, want]) => {
    const { SCAN, ScanPrint } = window.__pkmScan;
    const im = new Image(); im.src = 'data:image/jpeg;base64,' + b64; await im.decode();
    const W = 900, H = 1200, cw = 620, ch = Math.round(cw * 88 / 63), x = (W - cw) / 2, y = (H - ch) / 2, r = { sx: x, sy: y, sw: cw, sh: ch };
    // Photo : fond de table, carte, reflet éventuel, bruit, compression.
    const shot = async fx => {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      g.fillStyle = '#3b3530'; g.fillRect(0, 0, W, H); g.drawImage(im, x, y, cw, ch);
      if (fx) fx(g);
      const j = new Image(); j.src = c.toDataURL('image/jpeg', 0.8); await j.decode();
      const o = document.createElement('canvas'); o.width = W; o.height = H; o.getContext('2d').drawImage(j, 0, 0); return o;
    };
    // Bande blanche presque brûlée au centre, le long de la direction th (degrés), sur tout le plastique : elle continue
    // au-delà du bord de la carte.
    const TH = -35, band = g => {
      const a = TH * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), L = Math.hypot(cw, ch), cx = W / 2, cy = H / 2 - ch * 0.08;
      const gr = g.createLinearGradient(cx - uy * L / 2, cy + ux * L / 2, cx + uy * L / 2, cy - ux * L / 2);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.43, 'rgba(255,255,255,0)'); gr.addColorStop(0.47, 'rgba(255,255,255,0.4)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.93)'); gr.addColorStop(0.53, 'rgba(255,255,255,0.4)'); gr.addColorStop(0.57, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    };
    // Tache de la lampe : cœur blanc, halo, à 46 % de la largeur et 38 % de la hauteur de la carte.
    const SX = x + cw * 0.46, SY = y + ch * 0.38, spot = g => {
      const gr = g.createRadialGradient(SX, SY, 0, SX, SY, cw * 0.17);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.16, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.75)');
      gr.addColorStop(0.45, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    };
    const dist = (src, rect) => { const p = ScanPrint.jitter(rect).map(q => ScanPrint.print(src, q)), v = ScanPrint.distTo(SCAN.pidx, p, [want]); return v.length ? v[0].d : 999; };
    const clean = await shot(), banded = await shot(band), spotted = await shot(spot);
    const out = { want: want, clean: dist(clean, r), dgClean: !!ScanPrint.deglare(clean, r), dsClean: !!(ScanPrint.despot(clean, r) || {}).lamp };
    out.band = dist(banded, r);
    const dg = ScanPrint.deglare(banded, r);
    if (dg) {
      out.dg = dist(dg.canvas, dg.r);
      // deglare donne la direction perpendiculaire à la bande (modulo 180°).
      const deg = ((dg.angle * 180 / Math.PI) % 180 + 180) % 180, want2 = (((TH + 90) % 180) + 180) % 180;
      out.dgAngle = Math.min(Math.abs(deg - want2), 180 - Math.abs(deg - want2));
    }
    out.spot = dist(spotted, r);
    const ds = ScanPrint.despot(spotted, r);
    if (ds) {
      out.ds = dist(ds.canvas, ds.r);
      const k = ds.r.sw / cw; out.dsOff = Math.hypot(ds.spot.x - (ds.r.sx + (SX - x) * k), ds.spot.y - (ds.r.sy + (SY - y) * k));
    }
    // Carte dans un toploader (bord intérieur du plastique à 4 mm autour de la carte, épais cadre clair) avec la tache
    // de la lampe : SCAN.look doit retrouver la carte à l'intérieur et signaler la tache.
    const T = await shot(g => {
      const tw = cw * 76 / 63, th = tw * 102 / 76, tx = (W - tw) / 2, ty = y - (th - ch) + cw * 2.5 / 63 + cw / 63, rim = tw * 2.5 / 76;
      g.fillStyle = 'rgba(235,242,255,0.10)'; g.fillRect(tx, ty, tw, th);
      g.fillStyle = 'rgba(255,255,255,0.32)'; g.fillRect(tx, ty, tw, rim); g.fillRect(tx, ty + th - rim, tw, rim); g.fillRect(tx, ty, rim, th); g.fillRect(tx + tw - rim, ty, rim, th);
      g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,0.3)'; g.strokeRect(tx + rim, ty + rim, tw - 2 * rim, th - 2 * rim);
      spot(g);
    });
    const look = SCAN.look(T, { sx: (W - cw * 1.25) / 2, sy: (H - ch * 1.25) / 2, sw: cw * 1.25, sh: ch * 1.25 }, 'Test');
    out.lookTop = look.vis && look.vis[0] ? look.vis[0].id : '';
    out.lookD = look.vis && look.vis[0] ? look.vis[0].d : 999;
    out.lookSpot = !!look.spot;
    return out;
  }, [b64, id]));
}
const n = rows.length, cnt = f => rows.filter(f).length;
rows.forEach(r => console.log('  ' + r.want.padEnd(12) + ' net ' + r.clean + ' · bande ' + r.band + ' → ' + (r.dg != null ? r.dg + ' (' + r.dgAngle.toFixed(1) + '°)' : '—') + ' · tache ' + r.spot + ' → ' + (r.ds != null ? r.ds + ' (' + r.dsOff.toFixed(1) + ' px)' : '—') + ' · toploader ' + r.lookTop + ':' + r.lookD + (r.lookSpot ? ' tache' : '')));
ok(n + ' cartes de toutes les époques', n >= 8);
ok('bande de reflet retrouvée sur chaque carte', cnt(r => r.dg != null) === n);
ok('direction de la bande à 4° près (' + cnt(r => r.dgAngle <= 4) + '/' + n + ')', cnt(r => r.dgAngle <= 4) === n);
ok('bande retirée : dessin plus proche de la bonne carte (' + cnt(r => r.dg < r.band) + '/' + n + ')', cnt(r => r.dg < r.band) >= n - 1);
ok('bande retirée : distance moyenne divisée par 1,5 au moins', rows.reduce((a, r) => a + r.dg, 0) * 1.5 <= rows.reduce((a, r) => a + r.band, 0));
ok('tache de la lampe retrouvée, à 6 px près (' + cnt(r => r.ds != null && r.dsOff <= 6) + '/' + n + ')', cnt(r => r.ds != null && r.dsOff <= 6) >= n - 1);
ok('tache retirée : dessin plus proche de la bonne carte (' + cnt(r => r.ds < r.spot) + '/' + n + ')', cnt(r => r.ds <= r.spot) >= n - 1 && cnt(r => r.ds < r.spot) >= n / 2);
ok('carte sans reflet : aucune tache de lampe inventée (' + cnt(r => r.dsClean) + '/' + n + ')', cnt(r => r.dsClean) === 0);
ok('toploader + lampe : bonne carte en tête (' + cnt(r => r.lookTop === r.want) + '/' + n + ')', cnt(r => r.lookTop === r.want) >= n - 1);
const hes = rows.filter(r => r.lookD > 12);
ok('toploader + lampe : tache signalée quand le dessin hésite (' + hes.filter(r => r.lookSpot).length + '/' + hes.length + ')', hes.filter(r => r.lookSpot).length >= hes.length - 1);

// 5. Règle de la lampe.
const torch = await page.evaluate(() => {
  const { SCAN } = window.__pkmScan, calls = [], msgs = [], save = SCAN.setTorch;
  let on = true;
  const inst = { st: () => ({ scanTorch: on, scanMsg: '' }), setState: o => { if ('scanMsg' in o) msgs.push(o.scanMsg); } };
  SCAN.setTorch = (i, v) => { calls.push(v); on = v; };
  SCAN.spotN = 0;
  const r = [SCAN.spotCheck(inst, { spot: true }, 1), SCAN.spotCheck(inst, { spot: true }, 2), SCAN.spotCheck(inst, { spot: false }, 3),
    SCAN.spotCheck(inst, { spot: true }, 4), SCAN.spotCheck(inst, { spot: true }, 5), SCAN.spotCheck(inst, { spot: true }, 6)];
  const after = [SCAN.spotCheck(inst, { spot: true }, 7), SCAN.spotCheck(inst, { spot: true }, 8), SCAN.spotCheck(inst, { spot: true }, 9)];
  SCAN.setTorch = save;
  return { r: r, after: after, calls: calls, msgs: msgs, SPOT: SCAN.SPOT };
});
ok('lampe : rien avant 3 images de suite avec la tache (une image sans tache remet à zéro)', torch.r.slice(0, 5).every(v => !v));
ok('lampe : éteinte à la 3e image de suite', torch.r[5] === true && torch.calls.length === 1 && torch.calls[0] === false);
ok('lampe : message « ' + torch.SPOT + ' »', torch.msgs.indexOf(torch.SPOT) >= 0);
ok('lampe déjà éteinte : rien de plus', torch.after.every(v => !v) && torch.calls.length === 1);

ok('aucune erreur JS', errors.length === 0);
if (errors.length) console.log(errors.join('\n'));
console.log(res.join('\n'));
await browser.close();
if (res.some(r => r.startsWith('✗'))) process.exit(1);
