// Rapport de bug (2027-01-02, bugs.js, 078) : ce qui part, sans compte ni donnée, le refus, l'app iPhone, le panneau Admin,
// l'app qui ne démarre pas. Serveur imité.
process.env.E2E_GRADE = '0';
const { launch, BASE, shot } = await import('./helpers.mjs');
const FAKE = 'http://127.0.0.1:59994', KEY = 'pkm-collection-v1', Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const browser = await launch(), res = [], ok = (l, c, x) => res.push((c ? '✓ ' : '✗ ') + l + (c || x === undefined ? '' : ' : ' + JSON.stringify(x).slice(0, 400)));
const LIST = { bugs: [{ k: 'js', m: 'TypeError : x is null', hits: 12, opens: 7, first: '2027-01-01', last: '2027-01-02', w: 'app.js:4:120', v: 'v600', fresh: true, pages: ['scan', 'home'], devices: ['iPhone · iOS 26 · Safari'] }, { k: 'demarrage', m: 'SyntaxError au démarrage', hits: 1, opens: 1, first: '2027-01-02', last: '2027-01-02', w: '', v: 'v600', fresh: false, pages: ['demarrage'], devices: ['Android'] }] };
const open = async o => {
  const S = { sent: [], rows: () => S.sent.flatMap(x => x.b.bugs) }, TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: 'u1', email: 'x@exemple.fr' })).toString('base64url') + '.s';
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...(o.ua ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) ' + o.ua } : {}) });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
  await ctx.route(FAKE + '/**', route => {
    const rq = route.request(), p = new URL(rq.url()).pathname.replace('/rest/v1/rpc/', ''), b = rq.method() === 'POST' ? JSON.parse(rq.postData() || '{}') : {};
    const send = (c, j) => route.fulfill({ status: c, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: JSON.stringify(j) });
    if (rq.method() === 'OPTIONS') return send(200, {});
    if (p === 'bug_count') { S.tries = (S.tries || 0) + 1; if (o.missing) return send(404, { code: 'PGRST202', message: 'Could not find the function' }); S.sent.push({ b: b, auth: rq.headers().authorization || '' }); return send(200, true); }
    if (p === 'admin_bugs') { S.days = b.days; return send(200, LIST); }
    if (p === 'usage_state') return send(200, { allowed: true, ok: o.ok === undefined ? null : o.ok });
    if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Moi', age_range: '25-35', starter: 25, news_optin: false, role: o.role || 'user', status: 'active' }]);
    return send(404, {});
  });
  if (o.broken) await ctx.route(/\/app\.js/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'const a = ; // casse' }));
  const page = await ctx.newPage();
  await page.addInitScript(([k, t, role, guest, flag]) => {
    if (!localStorage.getItem('pkm-t')) { localStorage.setItem('pkm-t', '1'); localStorage.setItem(k, JSON.stringify({ tuto: 'done', onb: 0, ligueTuto: 'done' })); if (flag) localStorage.setItem('pkm-bugs', flag);
      if (!guest) localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: 'u1', email: 'x@exemple.fr', role: role })); }
  }, [KEY, TOKEN, o.role || 'user', !!o.guest, o.flag || '']);
  await page.goto(BASE + '/?start=home&debug' + Q, { waitUntil: 'load' });
  if (!o.broken) await page.waitForFunction(() => window.__pkm && window.__pkm.bugLoad, null, { timeout: 20000 });
  return { ctx, page, S };
};
// Erreurs lancées depuis un vrai fichier du site (la pile doit citer app.js) : on abîme une fonction de l'app.
const boom = page => page.evaluate(() => {
  const at = (n, m) => { const e = new (window[n] || Error)(m); e.stack = n + ': ' + m + '\n    at f (' + location.origin + '/app.js?v=abc:4:120)'; return e; };
  const js = e => window.dispatchEvent(new ErrorEvent('error', { message: e.message, error: e, filename: location.origin + '/app.js?v=abc', lineno: 4, colno: 120 }));
  js(at('TypeError', "Cannot read properties of undefined (reading 'price')")); js(at('TypeError', "Cannot read properties of undefined (reading 'price')"));
  js(at('SyntaxError', 'Unexpected token \'S\', "Sacha sacha@exemple.fr" is not valid JSON'));
  js(at('TypeError', 'Failed to fetch')); window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.' }));
  const x = new TypeError('extension'); x.stack = 'at chrome-extension://abc/x.js:1:2'; js2(x); function js2(e) { window.dispatchEvent(new ErrorEvent('error', { message: e.message, error: e })); }
});
const scen = [
  async () => { // joueur sans réponse, sur le site
    const { ctx, page, S } = await open({});
    await page.waitForTimeout(1500); await boom(page); await page.waitForTimeout(5500);
    const r = S.rows(), all = JSON.stringify(S.sent);
    ok('deux bugs envoyés, le réseau et l’extension ignorés', r.length === 2, r);
    ok('le même bug deux fois : une ligne, 2 fois, 1 ouverture', r[0] && r[0].n === 2 && r[0].o === 1 && /reading price/.test(r[0].m), r);
    ok('endroit, page, version, appareil', r[0] && r[0].w === 'app.js:4:120' && r[0].p === 'home' && /^v\d+$/.test(S.sent[0].b.v) && S.sent[0].b.d.length > 3, S.sent);
    ok('ni pseudo, ni e-mail, ni compte, ni jeton', !/sacha|exemple|u1|Moi/i.test(all) && S.sent.every(x => !/eyJ|h\./.test(x.auth)), S.sent);
    await boom(page); await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(500);
    ok('app quittée : la suite part, la même ouverture n’est pas recomptée', S.rows().length === 4 && S.rows()[2].o === 0 && S.rows()[2].n === 2, S.rows().slice(2));
    ok('réponse gardée pour un démarrage raté', (await page.evaluate(() => localStorage.getItem('pkm-bugs'))) === '1');
    await ctx.close();
  },
  async () => { // erreur d'affichage
    const { ctx, page, S } = await open({ guest: true });
    await page.evaluate(() => { const i = window.__pkm, v = i.renderVals; let bad = true; i.renderVals = function () { const r = v.call(this); return bad ? new Proxy(r, { get: (t, k) => { if (bad && typeof k === 'string' && !/^__/.test(k)) { bad = false; throw new TypeError('x is null'); } return t[k]; } }) : r; }; i.setState({ bugDays: 1 }); });
    await page.waitForTimeout(5500);
    ok('visiteur : page qui ne se dessine pas, envoyée', S.rows().some(b => b.k === 'affichage' && /x is null/.test(b.m)), S.rows());
    await ctx.close();
  },
  async () => { // « Non »
    const { ctx, page, S } = await open({ ok: false });
    await page.waitForTimeout(3500); await boom(page); await page.waitForTimeout(5000);
    ok('« Non » à la mesure : rien ne part', !S.sent.length && (await page.evaluate(() => localStorage.getItem('pkm-bugs'))) === '0', S.sent);
    await ctx.close();
  },
  async () => { // app iPhone
    const a = await open({ ua: 'AppleWebKit/605.1.15 DropicardsApp/iOS' }), b = await open({ ok: true, ua: 'AppleWebKit/605.1.15 DropicardsApp/iOS' });
    await a.page.waitForTimeout(3500); await boom(a.page); await boom(b.page); await a.page.waitForTimeout(5000);
    ok('app iPhone sans « Oui » : rien ne part', !a.S.sent.length, a.S.sent);
    ok('app iPhone avec « Oui » : envoyé', b.S.rows().length === 2 && /iPhone/.test(b.S.sent[0].b.d), b.S.sent);
    await a.ctx.close(); await b.ctx.close();
  },
  async () => { // script absent du serveur
    const { ctx, page, S } = await open({ missing: true, guest: true });
    await boom(page); await page.waitForTimeout(5000); await boom(page); await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await page.waitForTimeout(600);
    ok('script pas installé : un seul essai, l’app continue', S.tries === 1, S.tries);
    await ctx.close();
  },
  async () => { // démarrage raté
    const a = await open({ broken: true, guest: true }), b = await open({ broken: true }), c = await open({ broken: true, flag: '1' });
    for (let i = 0; i < 40 && !(a.S.sent.length && c.S.sent.length); i++) await a.page.waitForTimeout(300);
    await b.page.waitForTimeout(1500);
    ok('app qui ne démarre pas : signalée sans son texte', a.S.rows().length === 1 && a.S.rows()[0].k === 'demarrage' && /SyntaxError au démarrage/.test(a.S.rows()[0].m), a.S.sent);
    ok('joueur sans réponse connue : rien ; réponse « envoyer » : signalé', !b.S.sent.length && c.S.rows().length === 1, [b.S.sent, c.S.sent]);
    await a.ctx.close(); await b.ctx.close(); await c.ctx.close();
  },
  async () => { // admin
    const { ctx, page, S } = await open({ role: 'admin' });
    await page.evaluate(() => window.__pkm.setState({ admin: { on: true, hash: 'x', salt: 'y' }, cloudGame: Object.assign({}, window.__pkm.st().cloudGame || {}, { adminUntil: new Date(Date.now() + 864e5).toISOString() }), admSheet: true })); const z = page.locator('.pkm-bug');
    await z.waitFor({ timeout: 8000 }); await page.waitForTimeout(900); await z.scrollIntoViewIfNeeded();
    const t = (await z.innerText()).replace(/\s+/g, ' ');
    ok('panneau : bugs, page, appareil, nouveau, version', /2 ?bugs différents/i.test(t) && /Erreur · Scan, Accueil/.test(t) && /Nouveau/i.test(t) && /iPhone · iOS 26/.test(t) && /version v600 · app\.js:4:120/.test(t) && /App qui ne démarre pas/.test(t), t);
    ok('rien ne dépasse en largeur', await z.evaluate(e => e.scrollWidth <= e.clientWidth + 1));
    await z.screenshot({ path: shot('bugs-admin.png') });
    await z.locator('text=30 jours').click(); await page.waitForTimeout(400);
    ok('période changée', S.days === 30, S.days);
    await ctx.close();
  }
];
await Promise.all(scen.map(f => f().catch(e => ok('scénario', false, String(e.message)))));
await browser.close();
console.log(res.join('\n')); process.exit(res.some(x => x[0] === '✗') ? 1 : 0);
