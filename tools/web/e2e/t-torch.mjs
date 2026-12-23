// Lampe du scan (2026-12-23 et 24, porteur) : éteinte à l'ouverture, allumée par l'éclair, gardée jusqu'à un nouvel appui,
// rallumée si le téléphone la coupe. Téléphone factice à la façon de Safari : l'image s'éclaire avec la lampe ; une demande
// identique à la dernière est ignorée, même si la lampe a été coupée entre-temps. window.__dead : la lampe de cette caméra
// ne répond plus du tout (seule une caméra relancée la rallume).
const { launch, BASE } = await import('./helpers.mjs');
const b = await launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(), errs = [], ok = (l, c) => console.log((c ? '✓ ' : '✗ ') + l);
p.on('pageerror', e => errs.push(e.message));
await p.addInitScript(() => {
  const T = window.__T = { lamp: false, cams: 0, dead: false, refuse: false, sent: [] };
  navigator.mediaDevices.getUserMedia = async () => {
    T.cams++; T.dead = false; T.lamp = false;
    const c = document.createElement('canvas'); c.width = 720; c.height = 1280; const g = c.getContext('2d');
    const draw = () => { const k = T.lamp ? 1 : 0.5; for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { const y = (40 + ((i * 37 + j * 71) % 150)) * k; g.fillStyle = `rgb(${y},${y},${y})`; g.fillRect(j * 120, i * 160, 120, 160); } };
    draw(); const iv = setInterval(draw, 40), st = c.captureStream(25), t = st.getVideoTracks()[0]; let known = false;
    t.getCapabilities = () => ({ torch: true }); t.getSettings = () => ({ torch: known });
    t.applyConstraints = async k => { const w = (k.advanced || []).filter(x => 'torch' in x).map(x => x.torch)[0]; T.sent.push(w); if (w === undefined || w === known) return; known = w; if (!T.dead && !T.refuse) T.lamp = w; };
    const stop = t.stop.bind(t); t.stop = () => { clearInterval(iv); T.lamp = false; stop(); };
    return st;
  };
});
await p.goto(BASE + '/?start=scan&debug', { waitUntil: 'load' });
p.setDefaultTimeout(6000);
const btn = l => p.locator(`button[aria-label="${l}"]`), lamp = () => p.evaluate(() => window.__T.lamp), T = o => p.evaluate(o => Object.assign(window.__T, o), o);
const lit = () => p.waitForFunction(() => window.__T.lamp, null, { timeout: 6000 }).then(() => true, () => false);
await btn('Allumer la lampe').waitFor({ timeout: 15000 }); await p.waitForTimeout(1200);
ok('ouverture du scan : lampe éteinte', !(await lamp()));
await btn('Allumer la lampe').click(); ok('un appui : lampe allumée', await lit());
await p.waitForTimeout(5000); ok('toujours allumée 5 s après, sans clignoter ni relancer la caméra', await lamp() && (await p.evaluate(() => window.__T.cams === 1 && window.__T.sent.filter(x => x).length === 1)));
await p.evaluate(() => { const S = window.__pkmScan.SCAN; for (let i = 0; i < 8; i++) S.spotCheck(window.__pkm, { spot: true }, Date.now()); }); await p.waitForTimeout(300);
ok('reflet vu 8 fois : lampe toujours allumée', await lamp());
await T({ lamp: false }); ok('coupée par le téléphone : rallumée toute seule', await lit()); await p.waitForTimeout(1200);
ok('… sans relancer la caméra, bouton resté allumé', (await p.evaluate(() => window.__T.cams)) === 1 && (await btn('Éteindre la lampe').count()) === 1);
await T({ dead: true, lamp: false }); ok('lampe qui ne répond plus : caméra relancée, lampe rallumée', await lit() && (await p.evaluate(() => window.__T.cams)) === 2); await p.waitForTimeout(1500);
await btn('Éteindre la lampe').click(); await p.waitForTimeout(1500); ok('nouvel appui : lampe éteinte, et elle le reste', !(await lamp()) && (await btn('Allumer la lampe').count()) === 1);
await T({ dead: true }); await btn('Allumer la lampe').click(); ok('rallumage à la main d’une lampe bloquée : elle revient', await lit()); await p.waitForTimeout(1200);
await btn('Éteindre la lampe').click(); await p.waitForTimeout(300); for (const l of ['Allumer', 'Éteindre', 'Allumer']) { await btn(l + ' la lampe').click(); await p.waitForTimeout(80); }
ok('appuis très rapides : le dernier compte (allumée)', await lit()); await p.waitForTimeout(1200); ok('… et elle tient', await lamp());
await p.evaluate(() => { const S = window.__pkmScan.SCAN; S.stopCam(); S.sync(window.__pkm); }); ok('retour dans l’app : lampe rallumée', await lit()); await p.waitForTimeout(1200);
await p.evaluate(() => { window.__pkmScan.SCAN.lampCuts = []; }); await T({ refuse: true, lamp: false });
ok('refusée pour de bon : le bouton redevient « éteinte », sans boucle', await btn('Allumer la lampe').waitFor({ timeout: 15000 }).then(() => true, () => false));
await T({ refuse: false }); await p.waitForTimeout(500); await btn('Allumer la lampe').click(); ok('puis se rallume quand le téléphone l’accepte', await lit());
await p.evaluate(() => window.__pkm.tab('home')); await p.waitForTimeout(1200); await p.evaluate(() => window.__pkm.openScan()); await btn('Allumer la lampe').waitFor({ timeout: 15000 }); await p.waitForTimeout(1200);
ok('scan quitté puis rouvert : lampe éteinte', !(await lamp()));
ok('aucune erreur JS ' + errs.join(' | '), !errs.length);
await b.close();
