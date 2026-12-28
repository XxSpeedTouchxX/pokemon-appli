// Attribution Apple Ads de l'app iPhone (2026-12-17, attrib.js) : jeton demandé une seule fois au téléphone, envoyé à la
// fonction « attribution », installation reliée au compte dès la connexion ; jeton renvoyé tant qu'Apple n'a pas
// répondu, remplacé après 24 h, abandon après 30 jours ; installations perdues par l'ancienne version reprises ; rien sur le site ni dans les anciennes versions de l'app.
// Le serveur et le module natif sont imités : jamais le vrai serveur ni Apple.
const { launch, BASE: E2E } = await import('./helpers.mjs');
const FAKE = 'http://127.0.0.1:59993';
const Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const UID = '6f1c2a30-1111-4222-8333-944455550054', EMAIL = 'ads@exemple.fr';
const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const S = { calls: [], answer: 'attributed' };
async function fake(route) {
  const req = route.request(), url = new URL(req.url()), p = url.pathname;
  const send = (status, j) => route.fulfill({ status: status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
  if (p.startsWith('/functions/v1/attribution/')) {
    const b = req.postData() ? JSON.parse(req.postData()) : {};
    const auth = req.headers().authorization || '';
    S.calls.push({ route: p.split('/').pop(), auth: auth, body: b });
    const user = auth === 'Bearer ' + TOKEN;
    if (p.endsWith('/token')) return send(200, { ok: true, status: S.answer, linked: user });
    if (p.endsWith('/link')) return user ? send(200, { ok: true, known: true, linked: true, status: 'attributed' }) : send(401, { ok: false });
  }
  if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Ondine', age_range: '25-35', starter: 7, news_optin: false, role: 'user', status: 'active' }]);
  if (p.startsWith('/rest/v1/rpc/')) return send(200, null);
  return send(404, {});
}
// Faux module natif : compte les demandes de jeton.
const PLUGIN = mode => `(() => {
  window.__adsAsked = Number(sessionStorage.getItem('ads-asked') || 0);
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { AdAttribution: { token: async () => {
    window.__adsAsked++; sessionStorage.setItem('ads-asked', String(window.__adsAsked));
    if (${JSON.stringify(mode)} === 'throw') throw new Error('indisponible');
    return { token: 'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo0NTY3ODk=' };
  } } } };
})()`;
const LS = 'pkm-ads-v1';
async function app(mode, opts) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR' });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
  await ctx.route(FAKE + '/**', fake);
  if (mode) await ctx.addInitScript(PLUGIN(mode));
  if (opts && opts.seed) await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, JSON.stringify(v)); sessionStorage.setItem('seeded', '1'); } }, [LS, opts.seed]);
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?debug' + (opts && opts.web ? '' : '&store=ios') + Q, { waitUntil: 'load' });
  return { ctx, page };
}
const state = page => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), LS);
const due = page => page.evaluate(k => { const v = JSON.parse(localStorage.getItem(k)); v.next = 1; localStorage.setItem(k, JSON.stringify(v)); }, LS);
const waitCalls = async (n, ms) => { for (let i = 0; i < (ms || 9000) / 100 && S.calls.length < n; i++) await new Promise(r => setTimeout(r, 100)); };

// 1. Premier lancement, pas encore de compte : jeton demandé, envoyé avec la clé publique, rangé.
S.calls = []; S.answer = 'attributed';
let { ctx, page } = await app('ok');
await waitCalls(1);
let s = await state(page);
ok('premier lancement : jeton demandé une fois et envoyé au serveur', S.calls.length === 1 && S.calls[0].route === 'token' && /^[0-9a-f-]{36}$/.test(S.calls[0].body.installId)
  && S.calls[0].body.token.startsWith('QUJD') && (await page.evaluate(() => window.__adsAsked)) === 1);
ok('pas de compte : envoyé avec la clé publique seulement', S.calls[0].auth === 'Bearer test');
ok('réponse rangée, jeton effacé de l’appareil', s && s.st === 'attributed' && !s.linked && !s.tok && s.id === S.calls[0].body.installId);
// 2. Relancement : plus aucune demande de jeton.
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(5500);
ok('relancement : jeton jamais redemandé ni renvoyé', (await page.evaluate(() => window.__adsAsked)) === 1 && S.calls.filter(c => c.route === 'token').length === 1);
// 3. Connexion ensuite : installation reliée au compte.
await page.evaluate(([tok, uid, email]) => localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: uid, email: email, role: 'user' })), [TOKEN, UID, EMAIL]);
await page.evaluate(() => window.__pkmAds.tick());
s = await state(page);
const lk = S.calls.find(c => c.route === 'link');
ok('après la connexion : rattachement au compte (jeton du compte)', !!lk && lk.auth === 'Bearer ' + TOKEN && lk.body.installId === s.id && s.linked === true);
const before = S.calls.length;
await page.evaluate(() => window.__pkmAds.tick());
ok('une fois relié : plus rien n’est envoyé', S.calls.length === before);
await ctx.close();

// 4. Apple pas encore prêt (« pending ») : le même jeton est renvoyé à l'ouverture suivante.
S.calls = []; S.answer = 'pending';
({ ctx, page } = await app('ok'));
await waitCalls(1);
ok('« pending » : jeton gardé pour un nouvel envoi', (await state(page)).st === 'pending' && !!(await state(page)).tok);
await page.evaluate(() => window.__pkmAds.tick());
ok('« pending » : pas de nouvel envoi avant l’heure prévue', S.calls.length === 1);
S.answer = 'organic'; await due(page);
await page.reload({ waitUntil: 'load' }); await waitCalls(2);
s = await state(page);
ok('renvoi à l’ouverture suivante : même jeton, même installation, puis rangé', S.calls.length === 2 && S.calls[1].body.token === S.calls[0].body.token
  && S.calls[1].body.installId === S.calls[0].body.installId && s.st === 'organic' && !s.tok && (await page.evaluate(() => window.__adsAsked)) === 1);
await ctx.close();

// 5. Jeton de plus de 24 h : remplacé par un nouveau ; 30 jours sans réponse : abandon.
const ID = '11111111-2222-4333-8444-555566667777', OLD = 'QUJDREVGR0hJSktMTU5PUA==';
S.calls = []; S.answer = 'attributed';
({ ctx, page } = await app('ok', { seed: { id: ID, st: 'pending', tok: OLD, at: Date.now() - 25 * 3600e3, n: 1, v: 2, t0: Date.now() - 25 * 3600e3, linked: false } }));
await waitCalls(1); await page.waitForTimeout(300);
ok('jeton de plus de 24 h : nouveau jeton, même installation', S.calls.length === 1 && S.calls[0].body.token !== OLD && S.calls[0].body.installId === ID && (await state(page)).st === 'attributed');
await ctx.close();
S.calls = [];
({ ctx, page } = await app('ok', { seed: { id: ID, st: 'pending', n: 9, v: 2, t0: Date.now() - 31 * 864e5, linked: false } }));
await page.waitForTimeout(5500);
ok('30 jours sans réponse : abandon', S.calls.length === 0 && (await state(page)).st === 'gone');
await ctx.close();

// 5 bis. Installation abandonnée par l'ancienne version : reprise une fois.
S.calls = []; S.answer = 'attributed';
({ ctx, page } = await app('ok', { seed: { id: ID, st: 'gone', asked: true, n: 6, linked: false } }));
await waitCalls(1); await page.waitForTimeout(300);
ok('installation perdue par l’ancienne version : reprise', S.calls.length === 1 && S.calls[0].body.installId === ID && (await state(page)).st === 'attributed');
await ctx.close();

// 5 ter. Jeton refusé par Apple : nouveau jeton, 3 fois au plus.
S.calls = []; S.answer = 'invalid';
({ ctx, page } = await app('ok'));
await waitCalls(1); await page.waitForTimeout(300);
ok('jeton refusé : nouvel essai prévu', (await state(page)).st === 'pending' && !(await state(page)).tok);
for (let i = 0; i < 4; i++) { await due(page); await page.evaluate(() => window.__pkmAds.tick()); }
ok('jeton refusé : 3 essais au plus', S.calls.length === 3 && (await state(page)).st === 'invalid' && (await page.evaluate(() => window.__adsAsked)) === 3);
await ctx.close(); S.answer = 'attributed';

// 6. Module natif en erreur (réseau absent, simulateur) : rien envoyé, nouvel essai plus tard.
S.calls = [];
({ ctx, page } = await app('throw'));
await page.waitForTimeout(5500);
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(5500);
ok('jeton indisponible : rien envoyé, essai suivant attendu', S.calls.length === 0 && (await state(page)).st === 'new' && (await page.evaluate(() => window.__adsAsked)) === 1);
await ctx.close();

// 7. App 1.0 / 1.1 (sans module) et site : rien.
S.calls = [];
({ ctx, page } = await app(null));
await page.waitForTimeout(5500);
ok('app sans module AdAttribution : rien envoyé, rien gardé', S.calls.length === 0 && (await state(page)) === null);
await ctx.close();
({ ctx, page } = await app(null, { web: true }));
await page.waitForTimeout(5500);
ok('site dropicards.fr : rien envoyé', S.calls.length === 0 && (await state(page)) === null);
await ctx.close();

ok('aucune erreur JavaScript', errors.length === 0);
if (errors.length) console.log(errors.join('\n'));
console.log(res.join('\n'));
await browser.close();
const bad = res.filter(l => l.startsWith('✗')).length;
console.log('\n' + (res.length - bad) + ' / ' + res.length + ' tests réussis');
process.exit(bad ? 1 : 0);
