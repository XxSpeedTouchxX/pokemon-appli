// Apps iPhone et Android (2027-01-02, porteur : notifications I1, récapitulatif du dimanche I2, widget I4).
// A. Android avec le module : bouton « Autoriser », jeton enregistré comme adresse d'envoi, essai confirmé dans l'app,
//    notification touchée, valeur de la collection et rappels envoyés, widget rempli, montants masqués, déconnexion.
// B. iPhone déjà autorisé : adresse Apple. C. Android sans Firebase : le module n'est jamais appelé. D. Déconnecté :
//    rien au serveur, rien dans le widget. Modules natifs et serveur imités.
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const FAKE = 'http://127.0.0.1:59993', Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const UID = 'u-natif', EMAIL = 'natif@exemple.fr', TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const UA_A = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36 DropicardsApp/Android GP/1';
const UA_I = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 DropicardsApp/iOS PK/1';
const native = ({ perm, push }) => {
  const N = window.__n = { perm, calls: [], on: {}, widget: [] };
  Object.defineProperty(window, 'Notification', { value: undefined, configurable: true });
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => (/iPhone/.test(navigator.userAgent) ? 'ios' : 'android'), Plugins: {
    PushNotifications: {
      addListener: (e, f) => { N.on[e] = f; return { remove() {} }; },
      checkPermissions: async () => ({ receive: N.perm }), requestPermissions: async () => { N.calls.push('ask'); N.perm = 'granted'; return { receive: 'granted' }; },
      register: async () => { N.calls.push('register'); setTimeout(() => N.on.registration({ value: 'JETON123' }), 50); }, createChannel: async c => { N.calls.push('canal ' + c.id); }
    },
    Widget: { infos: async () => ({ push }), afficher: async o => { N.widget.push(o); }, effacer: async () => { N.widget.push('vide'); } } } };
};
const setup = async (S, ua, opt, signed) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, userAgent: ua });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
  await ctx.route(FAKE + '/**', route => {
    const req = route.request(), p = new URL(req.url()).pathname, H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    const send = (st, j) => route.fulfill({ status: st, contentType: 'application/json', headers: H, body: JSON.stringify(j) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
    const fn = p.replace('/rest/v1/rpc/', '');
    (S[fn] = S[fn] || []).push(JSON.parse(req.postData() || '{}'));
    if (fn === 'recap_set') return S.no085 ? send(404, { code: 'PGRST202', message: 'x' }) : send(200, { ok: true, token: 'ab'.repeat(24) });
    if (/^push_|push\/test/.test(fn) || p === '/functions/v1/push/test') return send(200, { ok: true, sent: 1 });
    if (fn === 'game_state') return send(200, { pk: 500, pa: 0, pk_earned: 500, unlocked: [], today: new Date().toISOString().slice(0, 10) });
    if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Sacha', age_range: '15-25', starter: 25, role: 'user', status: 'active' }]);
    if (p === '/auth/v1/logout') return send(204, {});
    return send(404, {});
  });
  await ctx.addInitScript(native, opt);
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?debug' + Q, { waitUntil: 'load' }); await page.waitForTimeout(600);
  await page.evaluate(([tok, uid, email, signed]) => {
    const d = JSON.parse(localStorage.getItem('pkm-collection-v1') || '{}'); d.tuto = 'done'; d.onb = 0; if (signed) d.account = { email, pseudo: 'Sacha', server: true };
    localStorage.setItem('pkm-collection-v1', JSON.stringify(d)); localStorage.setItem('pkm-pky-asked', '1');
    if (signed) localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid, email, role: 'user' }));
  }, [TOKEN, UID, EMAIL, signed]);
  await page.goto(E2E + '/?debug' + Q, { waitUntil: 'load' });
  await page.waitForTimeout(3000);
  // Deux cartes du catalogue et un produit scellé dans la collection.
  await page.evaluate(() => window.__pkm.setState({ extra: ['pl4-1', 'xy8-1', 'hgss4-1', 'sp-30th-celebration-mini-tin'] })); await page.waitForTimeout(300);
  const own = await page.evaluate(() => {
    const a = window.__pkm, all = a.catalog(), cards = all.filter(p => p.tcg && p.set && a.cote(p) > 0).slice(0, 2), box = all.find(p => p.type === 'sealed' && p.real && p.cm > 0);
    const list = cards.concat(box ? [box] : []);
    a.setState({ purchases: [{ id: 'z1', date: '2026-12-01', lines: list.map(p => ({ pid: p.id, qty: 1, price: 1 })) }], sales: [], alerts: box ? { ['rel:' + box.id]: '2026-12-01' } : {} });
    return list.map(p => [p.tcg ? p.set : '~s', p.id, p.name]);
  });
  return { ctx, page, own };
};
const sheet = async page => { await page.evaluate(() => window.__pkm.setState({ screen: 'home', stack: [], ntOpen: true })); await page.waitForTimeout(700); return page.locator('section[aria-label="Notifications"]'); };

{ // A
  const S = {}, { ctx, page, own } = await setup(S, UA_A, { perm: 'prompt', push: true }, true);
  const sec = await sheet(page), ask = sec.locator('button', { hasText: 'Autoriser les notifications' });
  ok('Android : canal « rappels » créé, bouton « Autoriser », rien demandé tout seul', (await page.evaluate(() => window.__n.calls.join())) === 'canal rappels' && (await ask.count()) === 1);
  ok('case « Récapitulatif du dimanche » cochée', /Récapitulatif du dimanche/.test(await sec.innerText()));
  await sec.screenshot({ path: shot('natif-demande.png') });
  await ask.click(); await page.waitForTimeout(1500);
  const sub = (S.push_subscribe || [])[0] || {};
  ok('jeton enregistré comme adresse Google (' + sub.endpoint + ')', sub.endpoint === 'https://fcm.googleapis.com/native/JETON123' && sub.p256dh.length === 87 && sub.auth.length === 22 && !('recap' in sub.prefs));
  ok('état : actives même app fermée, essai demandé', /Notifications actives sur ce téléphone/.test(await sec.innerText()) && (S['/functions/v1/push/test'] || []).length === 1);
  await page.evaluate(() => window.__n.on.pushNotificationReceived({})); await page.waitForTimeout(200);
  ok('essai reçu app ouverte : message dans l’app', (await page.locator('text=Ça marche : ce téléphone reçoit les notifications').count()) === 1);
  await page.evaluate(() => { window.__pkm.setState({ ntOpen: false }); window.__n.on.pushNotificationActionPerformed({ notification: { data: { u: './#marche' } } }); }); await page.waitForTimeout(400);
  ok('notification d’un jeu touchée : Jeux', (await page.evaluate(() => window.__pkm.st().screen)) === 'market');
  await page.evaluate(() => window.__pkm.recapTick(true)); await page.waitForTimeout(800);
  const r = (S.recap_set || []).slice(-1)[0].p, tot = await page.evaluate(() => Math.round(window.__pkm.snap(window.__pkm.st(), {}).total * 100));
  ok('valeur envoyée : ' + JSON.stringify(r.items) + ' = ' + tot, r.items.length === own.length && own.every(o => r.items.some(i => i[0] === o[0] && i[1] === o[1])) && Math.abs(r.items.reduce((n, i) => n + i[2], r.rest) - tot) <= 2 && r.on === true && r.masked === false);
  ok('rappels envoyés (liste, sorties passées exclues)', (S.push_alerts_set || []).length >= 1 && Array.isArray(S.push_alerts_set[0].items));
  const w = (await page.evaluate(() => window.__n.widget)).slice(-1)[0];
  ok('widget : valeur, 8 jours, jeton (' + JSON.stringify(w) + ')', w && Math.abs(w.v - tot) <= 2 && w.pts.length === 8 && w.pts[7] === w.v && w.d7 === w.pts[7] - w.pts[0] && w.jeton === 'ab'.repeat(24) && w.url === FAKE);
  const n0 = S.recap_set.length; await page.evaluate(() => window.__pkm.recapTick(true)); await page.waitForTimeout(400);
  ok('rien de changé : pas de nouvel envoi', S.recap_set.length === n0);
  await page.evaluate(() => { window.__pkm.setState({ masked: true }); window.__pkm.notifSet('recap', false); }); await page.waitForTimeout(200);
  await page.evaluate(() => window.__pkm.recapTick()); await page.waitForTimeout(600);
  const r2 = S.recap_set.slice(-1)[0].p, w2 = (await page.evaluate(() => window.__n.widget)).slice(-1)[0];
  ok('montants masqués et case décochée : envoyés, widget masqué', r2.masked === true && r2.on === false && w2.masque === true && !(S.push_prefs_set || []).length);
  // Plan des rappels : sortie future suivie, boutique suivie.
  const plan = await page.evaluate(() => { const a = window.__pkm, d = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10), L = SEALED_TEST(); function SEALED_TEST() { return a.catalog().find(p => p.type === 'sealed' && p.real); } const keep = L.release; L.release = d; const out = a.alertsPlan(Object.assign({}, a.st(), { alerts: { ['rel:' + L.id]: 1, 'osm:1': 1 }, alertsDone: {} })); L.release = keep; return out.filter(x => x.k.includes(L.id)); });
  ok('sortie suivie : la veille et le jour (' + plan.map(x => x.d + ' ' + x.t).join(' ; ') + ')', plan.length === 3 && /sort demain/.test(plan[0].t));
  await page.evaluate(() => window.__pkm.renderVals().pf.trainer.cloudAct()); await page.waitForTimeout(1200);
  ok('déconnexion : widget vidé', (await page.evaluate(() => window.__n.widget.slice(-1)[0])) === 'vide');
  ok('déconnexion : adresse retirée', ((S.push_unsubscribe || [])[0] || {}).endpoint === 'https://fcm.googleapis.com/native/JETON123');
  await ctx.close();
}
{ // B
  const S = { no085: true }, { ctx, page } = await setup(S, UA_I, { perm: 'granted', push: true }, true);
  await page.waitForTimeout(3000);
  ok('iPhone autorisé : adresse Apple envoyée à l’ouverture', ((S.push_subscribe || [])[0] || {}).endpoint === 'https://api.push.apple.com/3/device/JETON123' && !(await page.evaluate(() => window.__n.calls.join())).includes('canal'));
  await page.evaluate(() => window.__pkm.recapTick(true)); await page.waitForTimeout(800);
  const n = (S.recap_set || []).length; await page.evaluate(() => window.__pkm.recapTick(true)); await page.waitForTimeout(400);
  ok('script 090 absent : une seule demande, widget rempli quand même', n >= 1 && S.recap_set.length === n && (await page.evaluate(() => window.__n.widget.slice(-1)[0].v)) > 0);
  await ctx.close();
}
{ // C
  const S = {}, { ctx, page } = await setup(S, UA_A, { perm: 'prompt', push: false }, true);
  const sec = await sheet(page);
  ok('Android sans Firebase : module jamais appelé, « prochaine mise à jour »', (await page.evaluate(() => window.__n.calls.length)) === 0 && /avec la prochaine mise à jour de l’app/.test(await sec.innerText()) && !(await sec.locator('button', { hasText: 'Autoriser' }).count()));
  await ctx.close();
}
{ // D
  const S = {}, { ctx, page } = await setup(S, UA_A, { perm: 'prompt', push: true }, false);
  await page.evaluate(() => window.__pkm.recapTick(true)); await page.waitForTimeout(600);
  ok('déconnecté : rien au serveur ni dans le widget', !S.recap_set && (await page.evaluate(() => window.__n.widget.length)) === 0);
  await ctx.close();
}
ok('aucune erreur de page (' + errors.slice(0, 3).join(' | ') + ')', !errors.length);
console.log(res.join('\n'));
await browser.close();
if (res.some(r => r.startsWith('✗'))) process.exit(1);
