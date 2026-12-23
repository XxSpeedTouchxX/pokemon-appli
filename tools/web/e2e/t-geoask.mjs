// Position refusée puis radar touché de nouveau (2026-12-04, porteur) : chaque appui redemande la position ; quand le
// téléphone a gardé le refus (réponse immédiate), fenêtre « Autoriser la position » avec le chemin le plus court ;
// recherche relancée dès l'autorisation. La position du téléphone est imitée (aucune vraie position).
process.env.E2E_PASS = '1'; // Radar et vitrine réservés au DropiPass (2026-12-23)
const { launch, BASE: E2E } = await import('./helpers.mjs');
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const FAKE_GEO = () => {
  window.__geo = { mode: sessionStorage.getItem('geo-mode') || 'fast', calls: 0 };
  const g = {
    getCurrentPosition(okf, errf) {
      window.__geo.calls++;
      const m = window.__geo.mode;
      if (m === 'ok') return setTimeout(() => okf({ coords: { latitude: 43.4416, longitude: 4.9446, accuracy: 30 } }), 50);
      setTimeout(() => errf({ code: 1, message: 'denied' }), m === 'slow' ? 1300 : 30);
    },
    watchPosition() { return 0; }, clearWatch() {}
  };
  Object.defineProperty(navigator, 'geolocation', { value: g, configurable: true });
};
const run = async (ua, label) => {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 } }, ua ? { userAgent: ua } : {}));
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
  await ctx.addInitScript(FAKE_GEO);
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=home&debug', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  return { ctx, page };
};
const help = p => p.locator('section[aria-labelledby="pkm-geo-t"]');
const tapHome = async p => { await p.evaluate(() => window.__pkm.terLocate(false)); await p.waitForTimeout(700); };

// 1. Android (Chrome) : la question vient d'être posée et refusée → pas de fenêtre, message ; puis refus gardé.
let { ctx, page } = await run('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36');
await page.evaluate(() => { window.__geo.mode = 'slow'; });
await tapHome(page); await page.waitForTimeout(900);
ok('refus à la question : pas de fenêtre, « touche de nouveau le radar »', (await help(page).count()) === 0 && /touche de nouveau le radar/.test(await page.evaluate(() => window.__pkm.st().tmsg || '')));
await page.evaluate(() => { window.__geo.mode = 'fast'; });
const c0 = await page.evaluate(() => window.__geo.calls);
await tapHome(page);
ok('radar touché de nouveau : la position est redemandée au téléphone', (await page.evaluate(() => window.__geo.calls)) === c0 + 1);
ok('refus gardé par Chrome : fenêtre « Autoriser la position » (icône de la barre d’adresse › Autorisations › Position)', (await help(page).count()) === 1 && /barre d’adresse[\s\S]*Position/.test(await help(page).innerText()));
await page.evaluate(() => { window.__geo.mode = 'ok'; });
await help(page).locator('.pkm-pgcam-main').click(); await page.waitForTimeout(800);
ok('« C’est fait, réessayer » : position trouvée, fenêtre fermée', (await help(page).count()) === 0 && !!(await page.evaluate(() => window.__pkm.st().tpos)));
// Radar : « Scanner ma zone » avec refus gardé.
await page.evaluate(() => { window.__geo.mode = 'fast'; window.__pkm.setState({ tpos: null, raround: null }); });
await page.evaluate(() => window.__pkm.openRadar()); await page.waitForTimeout(1500);
await page.waitForTimeout(1500);
await page.evaluate(() => window.__pkm.radarZone()); await page.waitForTimeout(700);
ok('Radar › « Scanner ma zone » avec refus gardé : même fenêtre, avec « Touche une région… »', (await help(page).count()) === 1 && /Touche une région/.test(await help(page).innerText()));
await help(page).locator('.pkm-pgcam-close').click(); await page.waitForTimeout(400);
ok('« Fermer » : fenêtre fermée', (await help(page).count()) === 0);
await ctx.close();

// 2. iPhone (Safari) : « Recharger et autoriser » → après le rechargement, la recherche repart toute seule.
({ ctx, page } = await run('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'));
await tapHome(page);
ok('iPhone : « Recharger et autoriser »', (await help(page).count()) === 1 && (await help(page).locator('.pkm-pgcam-main').innerText()).trim() === 'Recharger et autoriser');
await page.evaluate(() => sessionStorage.setItem('geo-mode', 'ok'));
await help(page).locator('.pkm-pgcam-main').click(); await page.waitForLoadState('load'); await page.waitForTimeout(3500);
ok('après le rechargement : position redemandée toute seule et trouvée', (await page.evaluate(() => window.__geo.calls)) >= 1 && !!(await page.evaluate(() => window.__pkm.st().tpos)));
await ctx.close();

// 3. App iPhone : chemin par les Réglages de l'iPhone.
({ ctx, page } = await run('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 DropicardsApp/iOS'));
await tapHome(page);
ok('app iPhone : Réglages › Dropicards › Position', (await help(page).count()) === 1 && /Réglages de l’iPhone[\s\S]*Dropicards[\s\S]*Position/.test(await help(page).innerText()));
await ctx.close();

ok('aucune erreur JavaScript (' + errors.length + ')', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log(errors.join('\n'));
await browser.close();
process.exit(res.some(r => r.startsWith('✗')) ? 1 : 0);
