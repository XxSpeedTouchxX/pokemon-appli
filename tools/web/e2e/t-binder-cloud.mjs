// Classeur gardé avec le compte (2026-12-28, binder.js, 065) : envoi, téléphone vidé, espace plein, deux téléphones,
// deux comptes sur le même téléphone, serveur sans 065, réseau coupé. Serveur imité (page.route), jamais le vrai.
import { launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch();
let bad = 0; const ok = (l, c, x) => { if (!c) bad++; console.log((c ? '✓ ' : '✗ ') + l + (c || x === undefined ? '' : ' · ' + JSON.stringify(x))); };
const saves = {}, writes = {};
const users = { 'a@test.fr': 'uid-a', 'b@test.fr': 'uid-b', 'c@test.fr': 'uid-c', 'd@test.fr': 'uid-d' };
const jwt = id => 'h.' + Buffer.from(JSON.stringify({ sub: id })).toString('base64url') + '.s';
const sess = (id, email) => ({ access_token: jwt(id), refresh_token: 'r-' + id, expires_in: 3600, user: { id: id, email: email, email_confirmed_at: '2026-11-07T00:00:00Z' } });
async function fake(route, net) {
  const req = route.request(), url = new URL(req.url()), body = req.postData() ? JSON.parse(req.postData()) : {}, p = url.pathname;
  const send = (status, j) => route.fulfill({ status: status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }, body: JSON.stringify(j) });
  if (net.down) return route.abort();
  if (req.method() === 'OPTIONS') return send(200, {});
  const uid = Object.values(users).find(id => (req.headers().authorization || '').includes(jwt(id)));
  if (p === '/auth/v1/token') return send(200, sess(users[body.email], body.email));
  if (p.endsWith('/logout')) return send(200, {});
  if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Testeur', age_range: '25-35', starter: 1, buddy: 1, news_optin: false, role: 'user', status: 'active', created_at: '2026-11-07T00:00:00Z' }]);
  const c = saves[uid];
  if (net.installed && p.endsWith('/rpc/binder_get')) return send(200, !c ? { rev: 0 } : c.rev === body.p_rev ? { rev: c.rev } : c);
  if (net.installed && p.endsWith('/rpc/binder_save')) {
    if ((c ? c.rev : 0) !== body.p_rev) return send(200, Object.assign({ ok: false }, c || { rev: 0 }));
    writes[uid] = (writes[uid] || 0) + 1; saves[uid] = { rev: body.p_rev + 1, data: body.p_data };
    return send(200, { ok: true, rev: body.p_rev + 1 });
  }
  return send(404, { code: 'PGRST202', message: 'Could not find the function' });
}
const URLA = E2E + '/?app=1&first=1&debug&cloud=http://127.0.0.1:59999&cloudkey=test';
async function phone() {
  const net = { down: false, installed: true };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route(u => u.port === '59999', r => fake(r, net));
  const page = await ctx.newPage(); page.on('pageerror', e => ok('erreur de page : ' + String(e).slice(0, 200), false));
  const T = {
    page, ctx, net,
    open: async () => { await page.goto(URLA); await page.waitForFunction(() => window.__pkm && window.__pkm.st().tcg > 1000 && window.__pkm.st().sealedN > 0, null, { timeout: 60000 }); await page.waitForTimeout(700); },
    login: async email => {
      await page.evaluate(() => __pkm.setState({ onb: 2, obMode: 'login' }));
      await page.fill('input[name=email]', email); await page.fill('input[name=password]', 'motdepasse1');
      await page.locator('form button[type=submit]').click(); await page.waitForFunction(() => !document.querySelector('form input[name=password]'), null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(1000);
    },
    // Ajout rapide de n cartes du catalogue (setview.js), à partir de la position « from ».
    add: (from, n) => page.evaluate(async ([from, n]) => {
      const d = window.__ids || (window.__ids = await fetch('data/cards.json').then(r => r.json()).then(d => (d.cards || d.rows).map(r => r[d.fields.indexOf('id')])));
      __pkm.addFx = () => {};
      for (const id of d.slice(from, from + n)) { __pkm.setState({ extra: (__pkm.st().extra || []).concat([id]) }); __pkm.svQuickAdd(__pkm.catalog().find(q => q.id === id)); }
    }, [from, n]),
    n: () => page.evaluate(() => __pkm.st().purchases.length),
    sync: async () => { await page.evaluate(() => __pkm.binderSync()); await page.waitForTimeout(100); },
    fill: () => page.evaluate(() => { for (let n = 1 << 20, i = 0; n >= 1;) { try { localStorage.setItem('fill' + i++, 'x'.repeat(n)); } catch (e) { n >>= 1; } } })
  };
  return T;
}
// Attend que c'est fait (machine lente comprise), 12 s au plus, puis laisse passer un envoi de plus.
const until = async (T, f) => { const t = Date.now(); while (!(await f()) && Date.now() - t < 12000) await T.page.waitForTimeout(150); await T.page.waitForTimeout(500); };
const srv = id => (saves[id] ? saves[id].data.purchases.length : 0);

// Deux déroulés indépendants, en même temps (comptes différents).
const solo = async () => {
// 1. Envoi automatique, réouverture, téléphone vidé.
const A = await phone();
await A.open(); await A.login('a@test.fr'); await A.add(3000, 20); await until(A, () => srv('uid-a') === 20);
ok('20 cartes : parties en ligne toutes seules', srv('uid-a') === 20, srv('uid-a'));
ok('les cartes citées partent avec le classeur', Object.keys(saves['uid-a'].data.cards).length === 20);
const w1 = writes['uid-a']; await A.open(); await A.page.waitForTimeout(3500);
ok('réouverture : 20 cartes, rien à renvoyer', (await A.n()) === 20 && writes['uid-a'] === w1, [await A.n(), writes['uid-a'], w1]);
// Bug imité : le classeur se vide en mémoire sans aucun geste du joueur, et c'est enregistré. Il revient du serveur.
await A.page.evaluate(() => __pkm.setState({ purchases: [] })); await A.page.waitForTimeout(900); await until(A, async () => (await A.n()) === 20 && srv('uid-a') === 20);
ok('classeur vidé par un bug : les 20 cartes reviennent, en ligne aussi', (await A.n()) === 20 && srv('uid-a') === 20, [await A.n(), srv('uid-a')]);
// Vidé exprès : respecté en ligne. Puis « Il me manque des cartes » : la copie du jour remet tout.
await A.page.evaluate(() => { window.confirm = () => true; __pkm.resetCollection('empty'); }); await until(A, async () => (await A.n()) === 0 && srv('uid-a') === 0);
ok('vidé exprès : vide partout', (await A.n()) === 0 && srv('uid-a') === 0, [await A.n(), srv('uid-a')]);
await A.page.evaluate(() => __pkm.setState({ onb: 0, tuto: 'done', screen: 'settings', stack: [] }));
await A.page.getByText('Il me manque des cartes').click(); await A.page.waitForTimeout(600);
await A.page.locator('.pkm-rsc-row').first().scrollIntoViewIfNeeded(); await A.page.screenshot({ path: shot('binder-copies.png') });
await A.page.locator('.pkm-rsc-row button').first().click(); await until(A, async () => (await A.n()) === 20 && srv('uid-a') === 20);
ok('copie du jour remise : 20 cartes partout', (await A.n()) === 20 && srv('uid-a') === 20, [await A.n(), srv('uid-a')]);
// Première mémoire effacée, sans réseau : la deuxième copie du téléphone suffit.
await A.page.waitForTimeout(1500); await A.page.evaluate(() => { __pkm.saveNow = () => {}; __pkm.saveFlush = () => {}; localStorage.clear(); });
A.net.down = true; await A.open(); await A.page.waitForTimeout(500);
ok('mémoire effacée, sans réseau : les 20 cartes sont là', (await A.n()) === 20, await A.n()); A.net.down = false;
await A.page.evaluate(async () => { __pkm.saveNow = () => {}; __pkm.saveFlush = () => {}; localStorage.clear(); const d = await new Promise(r => { const q = indexedDB.open('pkm-rescue'); q.onsuccess = () => r(q.result); }); await new Promise(r => { const t = d.transaction('copies', 'readwrite'); t.objectStore('copies').clear(); t.oncomplete = r; }); });
await A.open(); ok('téléphone vidé : classeur vide avant la connexion', (await A.n()) === 0);
await A.login('a@test.fr'); await A.page.waitForTimeout(500);
ok('connexion : les 20 cartes reviennent', (await A.n()) === 20, await A.n());
ok('message « de retour »', /de retour : 20/.test(await A.page.evaluate(() => __pkm.st().toast || '')));
ok('téléphone vidé : rien d’effacé en ligne', srv('uid-a') === 20);

// 2. Espace plein : les vignettes laissent leur place ; puis plus rien à libérer : alerte et classeur gardé en ligne.
await A.page.waitForTimeout(600);
await A.page.evaluate(() => localStorage.setItem('pkm-pgd-thumbs', 'v'.repeat(400000))); await A.fill();
await A.add(3100, 5); await A.page.waitForTimeout(600);
ok('espace plein : les vignettes de pré-gradation sont libérées', await A.page.evaluate(() => localStorage.getItem('pkm-pgd-thumbs') === null && JSON.parse(localStorage.getItem('pkm-collection-v1')).purchases.length === 25));
await A.fill(); await A.add(3200, 5); await A.page.waitForFunction(() => /n’enregistre plus/.test(__pkm.st().toast || ''), null, { timeout: 5000 }).catch(() => {});
ok('plus de place du tout : le joueur est prévenu', /n’enregistre plus/.test(await A.page.evaluate(() => __pkm.st().toast || '')));
await A.page.waitForTimeout(1500);
ok('cartes gardées en ligne malgré le téléphone plein', srv('uid-a') === 30, srv('uid-a'));
await A.page.evaluate(() => { __pkm.setState({ onb: 0, tuto: 'done', screen: 'home', stack: [], toast: null }); });
await A.page.waitForTimeout(400);
ok('encadré sur l’accueil', await A.page.getByText('Ton téléphone n’enregistre plus ton classeur').count() > 0);
await A.page.getByText('Ton téléphone n’enregistre plus ton classeur').first().scrollIntoViewIfNeeded().catch(() => {}); await A.page.screenshot({ path: shot('binder-alerte.png') });
A.net.down = true; await A.open(); await A.page.waitForTimeout(800);
ok('téléphone plein, rouvert sans réseau : les 30 cartes sont là', (await A.n()) === 30, await A.n()); A.net.down = false;
await A.open(); await A.page.waitForTimeout(1500);
ok('réouverture : les 30 cartes sont là', (await A.n()) === 30, await A.n());
// Session impossible à écrire : la connexion marche quand même.
await A.page.evaluate(() => localStorage.removeItem('pkm-cloud-session')); await A.fill(); await A.open(); await A.login('a@test.fr');
const full = await A.page.evaluate(() => ({ label: ((__pkm.renderVals().pf || {}).trainer || {}).cloudLabel, onb: __pkm.st().onb, err: __pkm.st().obErr, ls: !!localStorage.getItem('pkm-cloud-session') }));
ok('téléphone plein : connecté, 30 cartes', (await A.n()) === 30 && full.label === 'Me déconnecter', [await A.n(), full]);
await A.page.evaluate(() => __pkm.setState({ onb: 0, tuto: 'done', screen: 'profile', stack: [] })); await A.page.waitForTimeout(300);
ok('Mon profil : classeur gardé sur le serveur', await A.page.getByText('Classeur à jour en ligne').count() > 0);
await A.ctx.close();

};
const multi = async () => {
// 3. Deux téléphones.
let [A, B] = await Promise.all([phone(), phone()]);
await A.open(); await A.login('c@test.fr'); await A.add(3000, 30); await A.sync(); await B.open(); await B.login('c@test.fr'); await A.page.waitForTimeout(300);
ok('deux téléphones : 30 cartes chacun', (await A.n()) === 30 && (await B.n()) === 30);
await A.add(3300, 2); await A.sync();
await B.page.evaluate(() => __pkm.setState({ purchases: __pkm.st().purchases.slice(1) })); await B.add(3400, 1); await B.sync(); await A.sync();
ok('ajouts et retrait réunis : 32 partout', (await A.n()) === 32 && (await B.n()) === 32 && srv('uid-c') === 32, [await A.n(), await B.n(), srv('uid-c')]);
await B.ctx.close();

// 4. Réseau coupé, puis autre compte sur le même téléphone : rien ne se mélange, rien ne se perd.
A.net.down = true; await A.add(3500, 3); await A.sync(); A.net.down = false;
ok('réseau coupé : cartes gardées sur le téléphone', (await A.n()) === 35 && srv('uid-c') === 32);
await A.page.waitForTimeout(400); await A.page.evaluate(() => localStorage.removeItem('pkm-cloud-session'));
await A.open(); await A.login('d@test.fr'); await A.page.waitForTimeout(500);
ok('autre compte : son classeur à lui (vide)', (await A.n()) === 0 && srv('uid-d') === 0, [await A.n(), srv('uid-d')]);
await A.add(3600, 2); await A.sync();
await A.page.waitForTimeout(400); await A.page.evaluate(() => localStorage.removeItem('pkm-cloud-session'));
await A.open(); await A.login('c@test.fr'); await A.page.waitForTimeout(700);
ok('retour du premier compte : 35 cartes, partout', (await A.n()) === 35 && srv('uid-c') === 35 && srv('uid-d') === 2, [await A.n(), srv('uid-c'), srv('uid-d')]);
await A.ctx.close();

// 5. Serveur sans 065 : comme avant, sans message.
const C = await phone(); C.net.installed = false;
await C.open(); await C.login('d@test.fr'); await C.add(3700, 4); await C.page.waitForTimeout(3500);
ok('serveur sans 065 : classeur sur le téléphone', (await C.n()) === 4 && srv('uid-d') === 2);
await C.open(); ok('serveur sans 065 : toujours là à la réouverture', (await C.n()) === 4);
C.net.installed = true; await C.open(); await C.page.waitForTimeout(1000);
ok('065 installé : tout est réuni', (await C.n()) === 6 && srv('uid-d') === 6, [await C.n(), srv('uid-d')]);
};
await Promise.all([solo(), multi()]);
await browser.close();
process.exit(bad ? 1 : 0);
