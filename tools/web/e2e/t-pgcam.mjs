// Pré-gradation : caméra refusée (2026-11-30, porteur : « s'il met non, il doit ouvrir ses réglages de téléphone,
// c'est trop fastidieux »). L'appareil photo reste actif et redemande la caméra ; si le téléphone ne pose plus la
// question (refus gardé), la fenêtre « Autoriser la caméra » donne le chemin le plus court selon le téléphone.
// La caméra est simulée : getUserMedia refuse tout de suite (refus gardé), refuse après 1,5 s (l'utilisateur a vu la
// question et dit non) ou accepte (flux d'un canevas).
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const FAKE = 'http://127.0.0.1:59995';
const Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const KEY = 'pkm-collection-v1', UID = 'u-pgc', EMAIL = 'cam@exemple.fr';
const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
async function fake(route) {
  const p = new URL(route.request().url()).pathname;
  const send = (status, j) => route.fulfill({ status: status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
  if (p === '/rest/v1/rpc/game_state') return send(200, { unlimited: false, pk: 300, pa: 0, pk_earned: 300, pa_gain: 20, today: '2026-11-30', grade: 0, unlocked: [], shop: {}, buddy: 25, shop_draw: {},
    premium: { on: true, plan: 'month', status: 'active', until: '2026-12-30T10:00:00Z', cancel: false, customer: true } });
  if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Cam', age_range: '15-25', starter: 25, news_optin: false, role: 'user', status: 'active' }]);
  if (p === '/auth/v1/user') return send(200, { id: UID, email: EMAIL, email_confirmed_at: '2026-11-09T10:00:00Z' });
  return send(200, []);
}
// Caméra simulée, réglée par sessionStorage (gardé au rechargement) : 'deny' (refus immédiat), 'slow' (refus après
// 1,5 s), 'allow'. Compteur des demandes : window.__gum.
const CAM = () => {
  window.__gum = 0;
  const md = navigator.mediaDevices || {};
  md.getUserMedia = () => {
    window.__gum++;
    const m = sessionStorage.getItem('cam-mode') || 'deny';
    if (m === 'allow') { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d'); g.fillStyle = '#333'; g.fillRect(0, 0, 640, 480); return Promise.resolve(c.captureStream(5)); }
    const err = new DOMException('Permission denied', 'NotAllowedError');
    return m === 'slow' ? new Promise((a, b) => setTimeout(() => b(err), 1500)) : Promise.reject(err);
  };
  try { Object.defineProperty(navigator, 'mediaDevices', { value: md, configurable: true }); } catch (e) { /* déjà là */ }
  // Autorisations : un objet qu'on peut faire changer (window.__perm.state, puis onchange).
  const perm = { state: 'denied', onchange: null };
  window.__perm = perm;
  try { Object.defineProperty(navigator, 'permissions', { value: { query: () => Promise.resolve(perm) }, configurable: true }); } catch (e) { /* rien */ }
};
const open = async (ctxOpts, extra, init) => {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }, ctxOpts || {}));
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
  await ctx.route(FAKE + '/**', fake);
  await ctx.addInitScript(CAM);
  if (init) await ctx.addInitScript(init);
  await ctx.addInitScript(([k, tok, uid, email]) => {
    const d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.ligueTuto = 'done'; d.onb = 0; localStorage.setItem(k, JSON.stringify(d));
    localStorage.setItem('pkm-pky-asked', '1');
    localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: uid, email: email, role: 'user', confirmed: true }));
  }, [KEY, TOKEN, UID, EMAIL]);
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=pregrade&debug' + (extra || '') + Q, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pkm && window.__pkm.st().screen === 'pregrade' && window.__pkm.st().pgCam, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(500);
  return { ctx, page };
};
const st = page => page.evaluate(() => window.__pkm.st());
const sheetTxt = page => page.locator('.pkm-pgcam').first().innerText().catch(() => '');
const sheetOpen = page => page.locator('.pkm-pgcam').first().isVisible().catch(() => false);

// 1. Ordinateur (Chrome) : refus gardé.
{
  const { ctx, page } = await open();
  const s0 = await st(page);
  ok('refus à l’ouverture : état « denied », demandé une fois (' + await page.evaluate(() => window.__gum) + ')', s0.pgCam === 'denied' && await page.evaluate(() => window.__gum) === 1);
  const msg = await page.locator('.pkm-pgd-camoff').innerText().catch(() => '');
  ok('message « Caméra refusée. Touche l’appareil photo pour l’autoriser… »', /Caméra refusée\. Touche l’appareil photo pour l’autoriser/.test(msg));
  ok('bouton « Autoriser la caméra » dans le message', /Autoriser la caméra/.test(await page.locator('.pkm-pgd-camask').innerText().catch(() => '')));
  const sh = page.locator('.pkm-pgd-shutter');
  ok('appareil photo actif (pas grisé, il appelle à l’appui)', await sh.getAttribute('aria-disabled') === 'false' && /pkm-pgd-shutter-ask/.test(await sh.getAttribute('class')) && !/shutter-off/.test(await sh.getAttribute('class')) && await sh.getAttribute('aria-label') === 'Autoriser la caméra');
  ok('pas de fenêtre d’aide au premier refus (l’utilisateur vient de répondre)', !(await sheetOpen(page)));
  await sh.click(); await page.waitForTimeout(700);
  ok('appui sur l’appareil photo : la caméra est redemandée (' + await page.evaluate(() => window.__gum) + ' demandes)', await page.evaluate(() => window.__gum) === 2);
  ok('refus immédiat (plus de question du navigateur) : fenêtre « Autoriser la caméra »', await sheetOpen(page) && /Autoriser la caméra/.test(await sheetTxt(page)));
  const t = await sheetTxt(page);
  ok('ordinateur : 3 étapes (icône à gauche de l’adresse, Appareil photo, Autoriser)', await page.locator('.pkm-pgcam-steps li').count() === 3 && /icône à gauche de l’adresse/.test(t) && /Choisis « Autoriser »/.test(t));
  ok('« Importer une photo à la place » et « Fermer » présents', /Importer une photo à la place/.test(t) && /Fermer/.test(t));
  const geo = await page.evaluate(() => { const r = document.querySelector('.pkm-pgcam').getBoundingClientRect(); return [Math.round(r.bottom), innerHeight, Math.round(r.top)]; });
  ok('fenêtre posée en bas de l’écran, entière (' + geo.join(', ') + ')', Math.abs(geo[0] - geo[1]) <= 2 && geo[2] > 0);
  await page.screenshot({ path: shot('pgcam-desktop.png') });
  // Fermer, puis rouvrir avec le bouton du message.
  await page.locator('.pkm-pgcam-close').click(); await page.waitForTimeout(700);
  ok('« Fermer » : la fenêtre redescend', !(await sheetOpen(page)) && !(await st(page)).pgCamHelp);
  await page.locator('.pkm-pgd-camask').click(); await page.waitForTimeout(700);
  ok('bouton du message : nouvelle demande puis fenêtre', await page.evaluate(() => window.__gum) === 3 && await sheetOpen(page));
  // L'utilisateur autorise, puis « C'est fait, réessayer ».
  await page.evaluate(() => sessionStorage.setItem('cam-mode', 'allow'));
  await page.locator('.pkm-pgcam-main').click(); await page.waitForTimeout(900);
  const s1 = await st(page);
  ok('« C’est fait, réessayer » : caméra en marche, fenêtre fermée', s1.pgCam === 'live' && !s1.pgCamHelp && !(await sheetOpen(page)));
  ok('message « Caméra autorisée : tu peux prendre la photo »', /Caméra autorisée/.test(s1.toast || '') || /Caméra autorisée/.test(await page.locator('body').innerText()));
  ok('message de refus retiré, appareil photo normal', await page.locator('.pkm-pgd-camoff').count() === 0 && /Prendre la photo du recto/.test(await page.locator('.pkm-pgd-shutter').getAttribute('aria-label')));
  await ctx.close();
}

// 2. Question revue puis refusée de nouveau (réponse lente) : pas de fenêtre d'aide.
{
  const { ctx, page } = await open();
  await page.evaluate(() => sessionStorage.setItem('cam-mode', 'slow'));
  await page.locator('.pkm-pgd-shutter').click(); await page.waitForTimeout(2100);
  ok('refus après la question (1,5 s) : message gardé, pas de fenêtre', (await st(page)).pgCam === 'denied' && !(await sheetOpen(page)));
  // Autorisation changée dans le navigateur pendant que l'app est ouverte : la caméra repart seule.
  await page.evaluate(() => { sessionStorage.setItem('cam-mode', 'allow'); window.__perm.state = 'granted'; window.__perm.onchange && window.__perm.onchange(); });
  await page.waitForTimeout(900);
  ok('autorisation changée (icône de l’adresse) : caméra relancée toute seule', (await st(page)).pgCam === 'live');
  await ctx.close();
}

// 3. iPhone (Safari) : « Recharger et autoriser », retour direct sur la prise de vue.
{
  const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  const { ctx, page } = await open({ userAgent: IOS, isMobile: true, hasTouch: true });
  await page.locator('.pkm-pgd-shutter').click(); await page.waitForTimeout(700);
  const t = await sheetTxt(page);
  ok('iPhone : « Recharger et autoriser » et « Safari te reposera la question »', /Recharger et autoriser/.test(t) && /Safari te reposera la question/.test(t));
  ok('iPhone : aide « aA › Réglages du site web › Appareil photo »', /aA/.test(t) && /Réglages du site web/.test(t));
  await page.screenshot({ path: shot('pgcam-iphone.png') });
  // Écran d'avant : l'accueil n'est pas la pré-gradation après rechargement sans le drapeau.
  await page.evaluate(() => window.__pkm.setState({ pgStep: 'back' }));
  await page.waitForTimeout(300);
  const nav = page.waitForNavigation({ waitUntil: 'load' }).catch(() => null);
  await page.locator('.pkm-pgcam-main').click({ noWaitAfter: true }).catch(() => {});
  await nav;
  await page.waitForFunction(() => window.__pkm && window.__pkm.st().screen === 'pregrade', null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(600);
  const s2 = await st(page), flag = await page.evaluate(() => sessionStorage.getItem('pkm-pg-resume'));
  ok('après rechargement : retour sur la pré-gradation, au recto (' + s2.screen + ', ' + s2.pgStep + ')', s2.screen === 'pregrade' && s2.pgStep === 'front');
  ok('après rechargement : caméra redemandée, drapeau effacé', await page.evaluate(() => window.__gum) >= 1 && flag === null);
  ok('après rechargement : pas d’animation d’ouverture', await page.locator('#pkm-intro, .pi-full, .pi-hold').count() === 0);
  await ctx.close();
}

// 4. Android (Chrome) : chemin par l'icône de la barre d'adresse.
{
  const AND = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  const { ctx, page } = await open({ userAgent: AND, isMobile: true, hasTouch: true });
  await page.locator('.pkm-pgd-shutter').click(); await page.waitForTimeout(700);
  const t = await sheetTxt(page);
  ok('Android : « l’icône à gauche de « dropicards.fr » » › Autorisations › Appareil photo', /icône à gauche de « dropicards\.fr »/.test(t) && /Autorisations/.test(t) && /C’est fait, réessayer/.test(t));
  await page.screenshot({ path: shot('pgcam-android.png') });
  await ctx.close();
}

// 5. App Android (Capacitor) : « Ouvrir les réglages » appelle le module natif ; la caméra repart au retour.
{
  const AND = 'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 DropicardsApp/Android';
  const NATIVE = () => { window.__native = []; window.Capacitor = { isNativePlatform: () => true, nativePromise: (p, m, o) => { window.__native.push(p + '.' + m); return sessionStorage.getItem('native-old') ? Promise.reject(new Error('not implemented')) : Promise.resolve(); } }; };
  const { ctx, page } = await open({ userAgent: AND, isMobile: true, hasTouch: true }, '', NATIVE);
  await page.locator('.pkm-pgd-shutter').click(); await page.waitForTimeout(700);
  const t = await sheetTxt(page);
  ok('app Android : « Ouvrir les réglages », « Autorisations », « Appareil photo »', /Ouvrir les réglages/.test(t) && /Autorisations/.test(t) && /Appareil photo/.test(t));
  await page.screenshot({ path: shot('pgcam-app.png') });
  await page.locator('.pkm-pgcam-main').click(); await page.waitForTimeout(400);
  ok('app Android : module natif appelé (Reglages.ouvrirApp)', (await page.evaluate(() => window.__native)).join() === 'Reglages.ouvrirApp');
  // Retour des réglages, caméra autorisée.
  await page.evaluate(() => { sessionStorage.setItem('cam-mode', 'allow'); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(900);
  const s3 = await st(page);
  ok('retour dans l’app : caméra relancée sans appui, fenêtre fermée', s3.pgCam === 'live' && !s3.pgCamHelp);
  // Ancienne version de l'app (sans le module) : chemin écrit.
  await page.evaluate(() => { sessionStorage.setItem('cam-mode', 'deny'); sessionStorage.setItem('native-old', '1'); window.__pkm.setState({ pgCam: 'denied', pgCamHelp: true, pgCamManual: false }); });
  await page.waitForTimeout(300);
  await page.locator('.pkm-pgcam-main').click(); await page.waitForTimeout(600);
  ok('ancienne app sans module : chemin des Réglages du téléphone écrit', /Applications › Dropicards › Autorisations/.test(await sheetTxt(page)));
  await ctx.close();
}

ok('aucune erreur de page', errors.length === 0);
if (errors.length) console.log('Erreurs : ' + errors.slice(0, 5).join(' | '));
console.log(res.join('\n'));
await browser.close();
