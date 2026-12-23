// Lampe du scan (2026-12-23, porteur) : éteinte à l'ouverture, allumée par l'éclair, gardée jusqu'à un nouvel appui.
// Caméra factice avec lampe : comme un vrai téléphone, chaque applyConstraints remplace tout le réglage précédent.
const { launch, BASE } = await import('./helpers.mjs');
const b = await launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] })).newPage(), res = [], ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
await p.addInitScript(() => {
  window.__lamp = []; const P = MediaStreamTrack.prototype;
  P.getCapabilities = () => ({ torch: true, focusMode: ['continuous'] });
  P.applyConstraints = c => { window.__lamp.push((c.advanced || []).some(x => x.torch === true)); return Promise.resolve(); };
});
await p.goto(BASE + '/?start=scan&debug', { waitUntil: 'load' });
const btn = l => p.locator(`button[aria-label="${l}"]`), lamp = () => p.evaluate(() => window.__lamp[window.__lamp.length - 1] || false);
await btn('Allumer la lampe').waitFor({ timeout: 15000 }); await p.waitForTimeout(1500);
ok('ouverture du scan : lampe éteinte', !(await p.evaluate(() => window.__lamp.includes(true))));
await btn('Allumer la lampe').click(); await btn('Éteindre la lampe').waitFor(); await p.waitForTimeout(3000);
ok('un appui : lampe allumée, toujours allumée 3 s après', await lamp());
await p.evaluate(() => { const S = window.__pkmScan.SCAN; for (let i = 0; i < 8; i++) S.spotCheck(window.__pkm, { spot: true }, Date.now()); }); await p.waitForTimeout(300);
ok('reflet vu 8 fois : lampe toujours allumée', await lamp() && (await btn('Éteindre la lampe').count()) === 1);
await p.evaluate(() => { const S = window.__pkmScan.SCAN; S.stopCam(); S.sync(window.__pkm); }); await p.waitForTimeout(2000);
ok('caméra relancée (retour dans l’app) : lampe rallumée', await lamp() && (await btn('Éteindre la lampe').count()) === 1);
await btn('Éteindre la lampe').click(); await btn('Allumer la lampe').waitFor(); await p.waitForTimeout(1500);
ok('nouvel appui : lampe éteinte', !(await lamp()));
await btn('Allumer la lampe').click(); await p.waitForTimeout(400);
await p.evaluate(() => window.__pkm.tab('home')); await p.waitForTimeout(1200); await p.evaluate(() => { window.__lamp = []; window.__pkm.openScan(); }); await btn('Allumer la lampe').waitFor({ timeout: 15000 }); await p.waitForTimeout(1000);
ok('scan quitté puis rouvert : lampe éteinte', !(await p.evaluate(() => window.__lamp.includes(true))));
console.log(res.join('\n')); await b.close();
