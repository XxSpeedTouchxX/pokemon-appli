// Scan : classeur effleuré. PKM_NOHOLD=1 coupe l'attente « téléphone arrêté sur la carte » : le test doit alors échouer.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { launch, BASE as E2E, ROOT } from './helpers.mjs';
const OUT = ROOT + 'tools/web/e2e/out/'; mkdirSync(OUT, { recursive: true });
const res = [], errors = [], ok = (n, c) => res.push((c ? '✓ ' : '✗ ') + n), OFF = !!process.env.PKM_NOHOLD;
// Classeur effleuré (2026-12-23, porteur) : la caméra passe sur 6 cartes en hésitant à peine (≈ 0,35 s) sur chacune, puis
// s'arrête sur la dernière. Rien ne doit s'ouvrir pendant le passage ; la dernière doit s'ouvrir.
{
  const CAM4 = OUT + 'scan-cam-binder' + (OFF ? '-off' : '') + '.mjpeg', SWEEP = 6, PER = 20, STOP = 90;
  const L = JSON.parse(readFileSync(ROOT + 'tools/web/e2e/files/bench/cards.json', 'utf8')).map(c => c.id).filter(id => id !== 'sv08-238').slice(0, SWEEP).concat('sv08-238');
  const b0 = await launch(), p0 = await b0.newPage();
  const frames = await p0.evaluate(async ({ srcs, SWEEP, PER, STOP }) => {
    const im = await Promise.all(srcs.map(async s => { const i = new Image(); i.src = s; await i.decode(); return i; }));
    const c = document.createElement('canvas'); c.width = 720; c.height = 1280; const g = c.getContext('2d'), out = [];
    const one = x => { g.fillStyle = '#20242B'; g.fillRect(0, 0, 720, 1280); im.forEach((m, k) => { const w = 440, h = w * m.naturalHeight / m.naturalWidth, X = 360 + (k - x) * 470; if (Math.abs(X - 360) < 620) g.drawImage(m, X - w / 2, 555 - h / 2, w, h); }); return c.toDataURL('image/jpeg', 0.8).split(',')[1]; };
    for (let f = 0; f <= SWEEP * PER; f++) { const k = Math.floor(f / PER), u = Math.max(0, (f % PER) - 10) / 10; out.push(one(k + u * u * (3 - 2 * u))); }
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
  const got = await p4.evaluate(async off => {
    const S = () => window.__pkmScan && window.__pkmScan.SCAN, out = [], t0 = Date.now();
    while (!S()) await new Promise(r => setTimeout(r, 5));
    if (off) { S().HOLD_MS = 0; S().STILL = -2; }
    while (Date.now() - t0 < 30000 && out.length < 3) {
      const s = window.__pkm && window.__pkm.st();
      if (s && s.scanSheet && s.scanPid) { out.push(s.scanPid); S().resume(window.__pkm, [], 0, ''); }
      await new Promise(r => setTimeout(r, 40));
    }
    return out;
  }, OFF);
  ok('classeur effleuré : seule la carte sur laquelle on s’arrête s’ouvre (' + got.join(', ') + ')', got.length >= 2 && got.every(id => id === 'sv08-238'));
  await b4.close();
}
console.log(res.join('\n'));
console.log(errors.length ? 'Erreurs : ' + errors.join(' | ') : 'aucune erreur');
