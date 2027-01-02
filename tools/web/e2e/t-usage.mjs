// Temps passé sur chaque page (2026-12-26, usage.js, 059) : accord, mesure, Réglages, panneau Admin. Serveur imité.
process.env.E2E_GRADE = '0';
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const FAKE = 'http://127.0.0.1:59993', KEY = 'pkm-collection-v1', Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const browser = await launch(), res = [], errors = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), N = t => String(t).replace(/[\s  ]+/g, ' ').trim();
const PAGES = { yes: 12, no: 3, users: 11, sessions: 40, pages: [
  { p: 'jeux', visits: 50, users: 9, total: 5400, med: 95, exits: 10, prev: [{ p: 'home', n: 40 }], next: [{ p: 'safari', n: 25 }, { p: 'home', n: 10 }] },
  { p: 'dropipass', visits: 8, users: 6, total: 100, med: 12, exits: 4, prev: [], next: [] }] };
const open = async (o) => {
  const S = { calls: [], track: [], count: [], ok: o.ok, fail: !!o.fail };
  const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: 'u1', email: 'x@exemple.fr' })).toString('base64url') + '.s';
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, ...(o.ua ? { userAgent: 'Mozilla/5.0 ' + o.ua } : {}) });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
  await ctx.route(FAKE + '/**', route => {
    const rq = route.request(), p = new URL(rq.url()).pathname.replace('/rest/v1/rpc/', ''), b = rq.method() === 'POST' ? JSON.parse(rq.postData() || '{}') : {};
    const send = (c, j) => route.fulfill({ status: c, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
    S.calls.push(p);
    if (o.missing && /usage|page/.test(p)) return send(404, { code: 'PGRST202', message: 'Could not find the function' });
    if (p === 'page_count') { S.count.push({ b: b, auth: rq.headers().authorization }); return send(200, true); }
    if (p === 'admin_page_totals') { S.cdays = b.days; return send(200, { n: 4, first: '2027-01-02', pages: [{ p: 'home', opens: 90, secs: 1800 }, { p: 'scan', opens: 10, secs: 600 }] }); }
    if (p === 'usage_state') return send(200, { allowed: o.allowed !== false, ok: S.ok });
    if (p === 'usage_consent') { if (S.fail) return send(500, {}); S.ok = b.yes; return send(200, { allowed: true, ok: S.ok }); }
    if (p === 'page_track') { S.track.push(b); return send(200, S.ok === true); }
    if (p === 'admin_pages') { S.days = b.days; return send(200, PAGES); }
    if (p === 'admin_player_pages') { S.who = b.uid; return send(200, { ok: true, pages: [{ p: 'jeux', visits: 4, total: 200 }, { p: 'scan', visits: 1, total: 20 }] }); }
    if (p === 'admin_players') return send(200, [{ id: 'p1', pseudo: 'Sacha', email: 's@exemple.fr', role: 'user', status: 'active', grade: 1, pk: 10, pa: 5 }]);
    if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Moi', age_range: '25-35', starter: 25, news_optin: false, role: o.role || 'user', status: 'active' }]);
    return send(404, {});
  });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=home' + Q, { waitUntil: 'load' }); await page.waitForTimeout(400);
  await page.evaluate(([k, t, role, guest]) => { const d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; d.ligueTuto = 'done'; localStorage.setItem(k, JSON.stringify(d));
    if (!guest) localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: 'u1', email: 'x@exemple.fr', role: role })); }, [KEY, TOKEN, o.role || 'user', !!o.guest]);
  await page.goto(E2E + '/?start=home&debug' + Q, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pkm && window.__pkm.ugAnswer, null, { timeout: 15000 });
  await page.evaluate(() => window.__pkm.setState({ tuto: 'done', tutoStep: -2 }));
  return { ctx, page, S, ask: page.locator('.pkm-uga') };
};
const hide = page => page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
const scen = [
  async () => { // question, « oui », mesure
    const { ctx, page, S, ask } = await open({ ok: null });
    await ask.waitFor({ timeout: 20000 });
    ok('question posée sur l’accueil, rien d’envoyé avant la réponse', S.track.length === 0);
    const bs = await ask.locator('.pkm-uga-row button').evaluateAll(l => l.map(b => [b.innerText, b.offsetWidth, b.offsetHeight, getComputedStyle(b).backgroundColor].join('|').replace(/^[^|]*/, '')));
    ok('« Non merci » et « Oui, avec plaisir » : même taille, même couleur', bs.length === 2 && bs[0] === bs[1]);
    await page.waitForTimeout(900);
    ok('fenêtre opaque', await ask.evaluate(e => getComputedStyle(e).opacity === '1' && !/rgba\([^)]*, 0/.test(getComputedStyle(e).backgroundColor)));
    await page.screenshot({ path: shot('usage-question.png') });
    await ask.locator('text=En savoir plus').click(); await page.waitForTimeout(500);
    ok('la politique s’ouvre et décrit la mesure par page', /Temps passé sur chaque page/.test(await page.evaluate(() => document.body.innerText)) && !(await ask.count()));
    await page.evaluate(() => window.__pkm.setState({ legal: '' })); await page.waitForTimeout(400);
    ok('politique fermée : la question est toujours là', (await ask.count()) === 1);
    await ask.locator('text=Oui, avec plaisir').click(); await page.waitForTimeout(3200);
    await page.evaluate(() => window.__pkm.tab('market')); await page.waitForTimeout(2600);
    await page.evaluate(() => window.__pkm.setState({ gameTab: 'dex' })); await page.waitForTimeout(2100);
    await page.evaluate(() => window.__pkm.setState({ points: 'pk' })); await page.waitForTimeout(2100);
    await hide(page); await page.waitForTimeout(500);
    const all = S.track.flatMap(t => t.visits), at = p => Math.max(0, ...all.filter(v => v.p === p).map(v => v.s));
    ok('pages mesurées à la seconde près : ' + JSON.stringify(all), Math.abs(at('home') - 3) <= 1 && Math.abs(at('jeux') - 3) <= 1 && Math.abs(at('pokedex') - 2) <= 1 && Math.abs(at('points') - 2) <= 1);
    ok('une séance au hasard, rangs dans l’ordre, rien d’autre que n, p et s', /^[a-f0-9]{16}$/.test(S.track[0].sid) && all.map(v => v.p).join() === 'home,jeux,pokedex,points' && all.every(v => Object.keys(v).sort().join() === 'n,p,s'));
    ok('aucun temps compté en arrière-plan', await (async () => { const n = S.track.length; await page.waitForTimeout(1500); return S.track.length === n; })());
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); window.__pkm.setState({ points: '' }); window.__pkm.push('settings'); });
    const sec = page.locator('section[aria-label="Mesure d’utilisation"]'); await sec.waitFor();
    ok('Réglages : « Mesure d’utilisation » sur Oui', (await sec.locator('button[aria-pressed="true"]').innerText()) === 'Oui');
    await sec.locator('button', { hasText: 'Non' }).click(); await page.waitForTimeout(1500);
    const n = S.track.length; await hide(page); await page.waitForTimeout(400);
    ok('Réglages › Non : refus envoyé, plus aucune mesure', S.ok === false && S.track.length === n && (await sec.locator('button[aria-pressed="true"]').innerText()) === 'Non');
    await ctx.close();
  },
  async () => { // « non », puis immobile
    const { ctx, page, S, ask } = await open({ ok: null });
    await ask.waitFor({ timeout: 20000 }); await ask.locator('text=Non merci').click(); await page.waitForTimeout(6000); await hide(page);
    ok('« Non merci » : gardé, question fermée, rien d’envoyé', S.ok === false && !(await ask.count()) && S.track.length === 0);
    await ctx.close();
  },
  async () => { // moins de 15 ans, 059 absent
    const a = await open({ ok: null, allowed: false }), b = await open({ ok: null, missing: true });
    await a.page.waitForTimeout(9000);
    ok('moins de 15 ans : ni question ni mesure', !(await a.ask.count()) && a.S.track.length === 0);
    ok('serveur sans 059 : ni question ni mesure, un seul essai' + ' (' + b.S.calls.filter(c => c === 'usage_state').length + ', ' + (await b.ask.count()) + ')', !(await b.ask.count()) && b.S.calls.filter(c => c === 'usage_state').length === 1);
    await a.ctx.close(); await b.ctx.close();
  },
  async () => { // sans toucher l'écran pendant plus d'une minute (horloge avancée), réponse pas enregistrée
    const { ctx, page, S } = await open({ ok: true });
    await page.waitForTimeout(3500);
    await page.evaluate(() => { const real = Date.now, t0 = real(); Date.now = () => real() + 61000; void t0; });
    await page.waitForTimeout(700); const s = await page.evaluate(() => 0); void s;
    await page.waitForTimeout(3000); await hide(page); await page.waitForTimeout(400);
    const m = Math.max(...S.track.flatMap(t => t.visits).map(v => v.s));
    ok('écran pas touché depuis une minute : le temps ne compte plus (' + m + ' s)', m <= 9);
    await ctx.close();
    const f = await open({ ok: null, fail: true });
    await f.ask.waitFor({ timeout: 20000 }); await f.ask.locator('text=Oui, avec plaisir').click(); await f.page.waitForTimeout(2500); await hide(f.page);
    ok('accord pas enregistré par le serveur : aucune mesure', f.S.track.length === 0);
    await f.ctx.close();
  },
  async () => { // pages vues : visiteur sans compte, puis refus, iPhone, admin, serveur sans 075
    const a = await open({ ok: null, guest: true }), b = await open({ ok: false }), c = await open({ ok: null, ua: 'DropicardsApp/iOS PK/1' }), d = await open({ ok: null, role: 'admin' }), e = await open({ ok: null, allowed: false }), f = await open({ ok: true, ua: 'DropicardsApp/iOS PK/1' }), g = await open({ ok: null, guest: true, missing: true });
    const all = [a, b, c, d, e, f, g];
    for (const x of [a, g]) await x.page.evaluate(() => window.__pkm.guestStart()); // sans compte : seul le scan est ouvert
    await a.page.waitForTimeout(3000);
    for (const x of all) if (x !== a && x !== g) await x.page.evaluate(() => window.__pkm.tab('market'));
    await a.page.waitForTimeout(3000);
    for (const x of all) await hide(x.page);
    await a.page.waitForTimeout(600);
    const sum = (x, p) => x.S.count.flatMap(y => y.b.pages).filter(v => v.p === p).reduce((t, v) => [t[0] + v.o, t[1] + v.s], [0, 0]);
    ok('pages vues : visiteur sans compte, scan compté une fois : ' + JSON.stringify(a.S.count.map(x => x.b)), sum(a, 'scan')[0] === 1 && sum(a, 'scan')[1] >= 4);
    ok('pages vues : seulement p, o et s, jamais le jeton du compte', [a, e, f].every(x => x.S.count.length && x.S.count.every(y => y.auth === 'Bearer test' && Object.keys(y.b).join() === 'pages' && y.b.pages.every(v => Object.keys(v).sort().join() === 'o,p,s'))));
    ok('pages vues : réponse « Non » et compte admin : rien', !b.S.count.length && !d.S.count.length);
    ok('pages vues : app iPhone sans « Oui » : rien ; avec « Oui » : compté', !c.S.count.length && sum(f, 'home')[0] === 1);
    ok('pages vues : compte sans réponse ou moins de 15 ans : total anonyme, rien de relié au compte', sum(e, 'home')[0] === 1 && sum(e, 'jeux')[0] === 1 && sum(e, 'jeux')[1] >= 2 && !e.S.track.length);
    await g.page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await g.page.waitForTimeout(1800); await hide(g.page); await g.page.waitForTimeout(300);
    ok('pages vues : serveur sans 075 : un seul essai', g.S.calls.filter(x => x === 'page_count').length === 1);
    for (const x of all) await x.ctx.close();
  },
  async () => { // Admin
    const { ctx, page, S } = await open({ ok: false, role: 'admin' });
    await page.evaluate(() => window.__pkm.setState({ admin: { on: true, hash: 'x', salt: 'y' }, cloudGame: Object.assign({}, window.__pkm.st().cloudGame || {}, { adminUntil: new Date(Date.now() + 864e5).toISOString() }), admSheet: true }));
    const pv = page.locator('section[aria-label="Pages vues"]'); await pv.locator('.pkm-ugp-row').first().waitFor();
    const u = N(await pv.innerText());
    ok('Admin : pages vues, 100 ouvertures, 25 par jour, accueil 90, 20 s en moyenne', /100 pages ouvertes/.test(u) && /25 par jour en moyenne/.test(u) && /Accueil Ouvertures 90 Temps moyen 20 s/i.test(u) && /22,5|23 par jour/.test(u) && /90 % des pages ouvertes/.test(u));
    await pv.locator('button', { hasText: 'Aujourd’hui' }).click(); await page.waitForTimeout(300);
    ok('Admin : pages vues d’aujourd’hui demandées', S.cdays === 1);
    await pv.scrollIntoViewIfNeeded(); await pv.screenshot({ path: shot('usage-pages-vues.png') });
    const sec = page.locator('section[aria-label="Temps par page"]'); await sec.locator('.pkm-ugp-row').first().waitFor();
    const t = N(await sec.innerText());
    ok('Admin : « Jeux à PK », temps typique 1 min 35, total 1 h 30, 20 % quittent ici', /Jeux à PK/.test(t) && /1 min 35/.test(t) && /1 h 30/.test(t) && /50 visites · 9 joueurs · 20 % quittent l’app ici/.test(t));
    ok('Admin : pages d’avant et d’après, accords et refus', /Avant : Accueil 80 %/.test(t) && /Après : Safari éclair \(partie\) 50 % · Accueil 20 %/.test(t) && /12 ont accepté/.test(t) && /3 ont refusé/.test(t));
    await sec.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('usage-admin.png') });
    await sec.locator('button', { hasText: '30 jours' }).click(); await page.waitForTimeout(400);
    ok('Admin : période de 30 jours demandée au serveur', S.days === 30);
    const row = page.locator('.pkm-ply:not(.pkm-ugp) .pkm-ply-row').first(); await row.locator('button', { hasText: 'Voir ses pages' }).click(); await page.waitForTimeout(500);
    ok('Admin : pages d’un joueur (Jeux 3 min 20, Scan 20 s)', S.who === 'p1' && /Jeux à PK 4 visites 3 min 20/.test(N(await row.innerText())) && /Scan 1 visite 20 s/.test(N(await row.innerText())));
    await row.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('usage-joueur.png') });
    ok('pas de débordement', await page.evaluate(() => [...document.querySelectorAll('.pkm-ugp, .pkm-ugp-one')].every(e => e.scrollWidth <= e.clientWidth + 1)));
    await ctx.close();
  }
];
await Promise.all(scen.map(f => f().catch(e => ok('scénario interrompu : ' + e.message.split('\n')[0], false))));
ok('aucune erreur JavaScript ' + errors.join(' | '), errors.length === 0);
console.log(res.join('\n')); await browser.close();
process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
