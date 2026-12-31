// Espace partenaire (2026-12-31, 073) : page d'invitation /p/, espace /partenaire/espace/, Admin › « Partenaires » et
// comptage des vues et des clics. Serveur imité : rien ne part vers le vrai serveur.
process.env.E2E_GRADE = '0';
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const FAKE = 'http://127.0.0.1:59991', KEY = 'pkm-collection-v1', Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const browser = await launch(), res = [], errors = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), N = t => String(t || '').replace(/[\s  ]+/g, ' ').trim();
const mk = o => { const d = new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth() - o, 1)); return d.toISOString().slice(0, 10); };
const DAY = i => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
const P = { partner: true, id: 'p1', name: 'PokéPépites', slug: 'pokepepites', code: 'PEPITES', kind: 'boutique', active: true, scheme: 'tiers', fixed: null, pct: 35, subs: 62, email: 'part@exemple.fr',
  signups: 318, clicks: 1284, news: 19, stops: 4, trials: 23, card: { vue: 2140, boutique: 386, reseau: 94 }, days: Array.from({ length: 30 }, (_, i) => ({ d: DAY(29 - i), n: i })),
  months: [{ month: mk(0), subs: 62, pct: 35, net: 37146, adjust: 0, cents: 13001, paid_at: null, stores: [{ store: 'apple', n: 54, gross: 53946, net: 31482 }, { store: 'google', n: 8, gross: 7992, net: 5664 }] },
    { month: mk(1), subs: 47, pct: 30, net: 28026, adjust: -100, cents: 8308, paid_at: null, stores: [] }, { month: mk(2), subs: 31, pct: 30, net: 18448, adjust: 0, cents: 5534, paid_at: '2026-11-03T10:00:00Z', stores: [] }] };
const mkCtx = async (S, o = {}) => {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 375, height: 812 }, permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true }, o));
  await ctx.addInitScript(u => { try { sessionStorage.setItem('test-cloud', u); } catch (e) { /* page vide */ } }, FAKE);
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
  await ctx.route(FAKE + '/**', route => {
    const rq = route.request(), u = new URL(rq.url()), p = u.pathname.replace('/rest/v1/rpc/', ''), b = rq.method() === 'POST' ? JSON.parse(rq.postData() || '{}') : {};
    const send = (c, j) => route.fulfill({ status: c, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: JSON.stringify(j) });
    if (rq.method() === 'OPTIONS') return send(200, {});
    S.calls.push([p, b]);
    if (p === 'pl_invite') return send(200, b.code === 'PEPITES' ? { pseudo: 'PokéPépites', partner: true, slug: 'pokepepites' } : null);
    if (p === 'partner_hit') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
    if (p === '/auth/v1/token') return b.password === 'bon-mot-de-passe' || b.refresh_token ? send(200, { access_token: 'tok', refresh_token: 'ref', expires_in: 3600, user: { id: 'u' } }) : send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    if (p === 'partner_state') return S.missing ? send(404, { code: 'PGRST202', message: 'x' }) : send(200, S.none ? { partner: false } : Object.assign({}, S.data || P, b.jours === 7 ? { signups: 81 } : {}));
    if (S.missing && /^admin_partner/.test(p)) return send(404, { code: 'PGRST202', message: 'x' });
    if (p === 'admin_partners') return send(200, { apple: S.apple || 30, list: [P] });
    if (/^admin_partner_/.test(p)) { if (S.refuse) return send(400, { code: 'P0001', message: S.refuse }); if (p === 'admin_partner_apple') S.apple = b.p_pct; return send(200, { ok: true }); }
    if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Moi', age_range: '25-35', starter: 25, news_optin: false, role: 'admin', status: 'active' }]);
    return send(404, {});
  });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  return { ctx, page };
};
const fits = pg => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const scen = [
  async () => { // Page d'invitation
    const S = { calls: [] }, { ctx, page } = await mkCtx(S, { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile Safari' });
    await page.goto(E2E + '/p/?pepites'); await page.locator('#codebox').waitFor(); await page.waitForTimeout(300);
    const t = N(await page.innerText('main'));
    ok('invitation au nom du partenaire, code affiché', /PokéPépites t’invite sur Dropicards/.test(t) && /PEPITES/.test(t) && /50 PL/.test(t));
    ok('clic compté une fois', S.calls.filter(c => c[0] === 'partner_hit').length === 1 && S.calls.some(c => c[1].p_kind === 'clic' && c[1].p_ref === 'PEPITES'));
    ok('iPhone : App Store, pas Android', await page.isVisible('#ios') && !(await page.isVisible('#and')));
    ok('le site reçoit le code', (await page.getAttribute('#web', 'href')) === '/?app=1&parrain=PEPITES');
    ok('aucun cookie', (await ctx.cookies()).length === 0); ok('page d’invitation : pas de débordement', await fits(page));
    await page.screenshot({ path: shot('p-invite.png'), fullPage: true });
    await page.goto(E2E + '/p/?INCONNU1'); await page.waitForTimeout(400);
    ok('code inconnu : page simple, sans code ni clic', !(await page.isVisible('#codebox')) && S.calls.filter(c => c[0] === 'partner_hit').length === 1);
    await page.goto(E2E + '/?app=1&parrain=PEPITES' + Q); await page.waitForFunction(() => /PokéPépites t.invite/.test(document.body.innerText), null, { timeout: 15000 });
    ok('l’app reprend l’invitation du partenaire', true); await ctx.close();
  },
  async () => { // Espace
    const S = { calls: [] }, { ctx, page } = await mkCtx(S); const u = E2E + '/partenaire/espace/';
    await page.goto(u); await page.locator('#login').waitFor();
    await page.fill('[name=email]', 'part@exemple.fr'); await page.fill('[name=pwd]', 'faux'); await page.click('#lgo'); await page.locator('#lerr').waitFor();
    ok('mauvais mot de passe : message clair', /Adresse ou mot de passe incorrect/.test(await page.innerText('#lerr')));
    await page.fill('[name=pwd]', 'bon-mot-de-passe'); await page.click('#lgo'); await page.locator('#res').waitFor(); await page.waitForTimeout(300);
    let t = N(await page.innerText('#res'));
    ok('résultats : 1 284 clics, 318 inscriptions, 19 nouveaux, 4 arrêts, 62 abonnés, 23 essais', /1 284 clics/.test(t) && /318 inscriptions/.test(t) && /19 nouveaux/.test(t) && /4 abonnements arrêtés/.test(t) && /paient 62/.test(t) && /paiement 23/.test(t));
    ok('30 barres, jour touché affiché', (await page.locator('#bars button').count()) === 30 && /: 29 inscriptions/.test(N(await page.innerText('#tip'))));
    await page.locator('#bars button').nth(1).click(); ok('autre jour : 1 inscription', /: 1 inscription$/.test(N(await page.innerText('#tip'))));
    await page.screenshot({ path: shot('esp-res.png'), fullPage: true }); ok('résultats sans débordement', await fits(page));
    await page.click('[data-p="7"]'); await page.waitForTimeout(300); ok('7 jours demandés au serveur', (await page.innerText('#k-signups')) === '81' && S.calls.some(c => c[1].jours === 7));
    await page.click('[data-go=gains]'); t = N(await page.innerText('#gains'));
    ok('gains : 130,01 €, palier 35 %, encore 39', /130,01 €/.test(t) && /Ton palier : 35 %/.test(t) && /Encore 39 pour passer à 40 %/.test(t) && /35 %, toi/.test(t));
    ok('calcul par magasin', /54 paiements sur l’App Store 539,46 € payés, 314,82 € reçus/.test(t) && /8 paiements sur Google Play/.test(t) && /Reçu par Dropicards 371,46 €/.test(t));
    ok('versements : en cours, à venir, versé', /130,01 € En cours/.test(t) && /83,08 € À venir/.test(t) && /55,34 € Versé le/.test(t));
    await page.screenshot({ path: shot('esp-gains.png'), fullPage: true }); ok('gains sans débordement', await fits(page));
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#csv')]); const { readFileSync } = await import('fs'); const csv = readFileSync(await dl.path(), 'utf8');
    ok('relevé téléchargé', dl.suggestedFilename() === 'releve-dropicards-PEPITES.csv' && csv.split('\r\n').length === 4 && /;83,08;/.test(csv));
    await page.click('[data-go=lien]'); ok('code et lien', (await page.innerText('#l-code')) === 'PEPITES' && (await page.innerText('#l-link')) === 'dropicards.fr/p/?PEPITES' && (await page.locator('#qr svg').count()) === 1);
    await page.click('#cp-link'); await page.waitForTimeout(100); ok('lien copié', (await page.evaluate(() => navigator.clipboard.readText())) === 'https://dropicards.fr/p/?PEPITES');
    const [d2] = await Promise.all([page.waitForEvent('download'), page.click('#qrdl')]); ok('QR code enregistré', d2.suggestedFilename() === 'dropicards-PEPITES.png');
    await page.screenshot({ path: shot('esp-lien.png'), fullPage: true });
    await page.reload(); await page.locator('#res').waitFor(); ok('session gardée', true);
    await page.setViewportSize({ width: 320, height: 640 }); await page.click('[data-go=gains]'); ok('320 px sans débordement', await fits(page));
    await page.click('#out'); ok('déconnexion', await page.isVisible('#login') && !(await page.evaluate(() => localStorage.getItem('dpc-partner'))));
    S.none = true; await page.fill('[name=email]', 'x@exemple.fr'); await page.fill('[name=pwd]', 'bon-mot-de-passe'); await page.click('#lgo'); await page.locator('#none').waitFor(); ok('compte sans partenariat : aucun chiffre', true);
    S.none = false; S.missing = true; await page.reload(); await page.locator('#fail').waitFor(); ok('073 absent : message', /pas encore ouvert/.test(await page.innerText('#fail')));
    S.missing = false; await page.goto(u + '?voir=pokepepites'); await page.locator('#fail').waitFor(); ok('aperçu admin sans session de l’app : refusé', /mode Admin/.test(await page.innerText('#fail')));
    S.data = Object.assign({}, P, { scheme: 'none', pct: 0 }); await page.goto(u); await page.locator('#res').waitFor(); ok('partenaire sans part : pas d’onglet « Mes gains »', !(await page.isVisible('[data-go=gains]')));
    await ctx.close();
  },
  async () => { // Mode Admin
    const S = { calls: [] }, { ctx, page } = await mkCtx(S); const T = 'h.' + Buffer.from(JSON.stringify({ sub: 'u1' })).toString('base64url') + '.s';
    await page.goto(E2E + '/?start=home' + Q, { waitUntil: 'load' }); await page.waitForTimeout(400);
    await page.evaluate(([k, t]) => { const d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; d.ligueTuto = 'done'; localStorage.setItem(k, JSON.stringify(d)); localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: 'u1', email: 'x@exemple.fr', role: 'admin' })); }, [KEY, T]);
    const open = async () => { await page.goto(E2E + '/?start=home&debug' + Q, { waitUntil: 'load' }); await page.waitForFunction(() => window.__pkm && window.__pkm.ptaLoad, null, { timeout: 15000 });
      await page.evaluate(() => window.__pkm.setState({ tuto: 'done', tutoStep: -2, admin: { on: true, hash: 'x', salt: 'y' }, cloudGame: Object.assign({}, window.__pkm.st().cloudGame || {}, { adminUntil: new Date(Date.now() + 864e5).toISOString() }), admSheet: true })); };
    await open(); const sec = page.locator('section[aria-label="Partenaires"]'); await sec.locator('.pkm-ply-row').waitFor(); let t = N(await sec.innerText());
    ok('admin : 83,08 € à verser, 241,45 € restants, 62 abonnés', /83,08 € à verser/i.test(t) && /241,45 € te restent/i.test(t) && /62 abonnés apportés/i.test(t) && /Code PEPITES · actif · part@exemple.fr/.test(t));
    ok('lien vers son espace', (await sec.locator('a').getAttribute('href')) === '/partenaire/espace/?voir=pokepepites');
    const pay = sec.locator('.pkm-ply-row .pkm-ada-go'); ok('seuls les mois terminés et dus se paient', (await pay.count()) === 1);
    await pay.click(); await page.waitForTimeout(150); ok('un appui demande confirmation', /Confirmer : 83,08 €/.test(N(await pay.innerText())) && !S.calls.some(c => c[0] === 'admin_partner_pay'));
    await pay.click(); await page.waitForTimeout(400); const c1 = S.calls.find(c => c[0] === 'admin_partner_pay'); ok('versement noté', c1 && c1[1].p_id === 'p1' && c1[1].p_month === mk(1) && /noté/.test(await sec.innerText()));
    await sec.locator('button', { hasText: '15 %' }).click(); await page.waitForTimeout(400); ok('part d’Apple réglée à 15 %', S.calls.some(c => c[0] === 'admin_partner_apple' && c[1].p_pct === 15) && (await sec.locator('button', { hasText: '15 %' }).getAttribute('aria-pressed')) === 'true');
    await sec.locator('button', { hasText: 'Nouveau partenaire' }).click(); const inp = sec.locator('.pkm-pta-f input');
    await inp.nth(0).fill('Chaîne Test'); await inp.nth(1).fill('ma chaîne 1'); await page.waitForTimeout(100); ok('code nettoyé en majuscules', /^MACHA/.test(await inp.nth(1).inputValue()));
    await inp.nth(1).fill('TEST73'); await sec.locator('button', { hasText: 'Part fixe' }).click(); await inp.nth(4).fill('25'); await page.waitForTimeout(100); await sec.evaluate(e => e.scrollIntoView()); await page.evaluate(() => window.__pkm.setState({ toast: '' })); await sec.screenshot({ path: shot('pta-form.png') });
    S.refuse = 'Ce code est déjà celui d\'un joueur'; await sec.locator('.pkm-ada-imp .pkm-ada-go').click(); await page.waitForTimeout(300); ok('refus du serveur affiché, formulaire gardé', /déjà celui d'un joueur/.test(await sec.innerText()) && (await inp.nth(0).inputValue()) === 'Chaîne Test');
    S.refuse = ''; await sec.locator('.pkm-ada-imp .pkm-ada-go').click(); await page.waitForTimeout(400); const c2 = S.calls.filter(c => c[0] === 'admin_partner_save').pop()[1].p; ok('partenaire créé', c2.name === 'Chaîne Test' && c2.code === 'TEST73' && c2.scheme === 'fixed' && c2.pct === '25' && !c2.id && /p\/\?TEST73/.test(await sec.innerText()));
    await sec.locator('button', { hasText: 'Modifier' }).click(); await sec.locator('.pkm-ada-dates input').nth(0).fill('−1,75'); await sec.locator('.pkm-ada-dates input').nth(1).fill('Remboursement Google'); await sec.locator('button', { hasText: 'Enregistrer la correction' }).click(); await page.waitForTimeout(400);
    const c3 = S.calls.find(c => c[0] === 'admin_partner_adjust'); ok('correction de −1,75 € envoyée', c3 && c3[1].p_cents === -175 && c3[1].p_month === mk(0));
    ok('admin sans débordement', await sec.evaluate(e => [e, ...e.querySelectorAll('*')].every(x => x.tagName === 'INPUT' || x.scrollWidth <= x.clientWidth + 1 || getComputedStyle(x).display === 'inline')));
    await page.evaluate(() => { window.__pkm.setState({ admSheet: false }); window.__pkm.tab('coin'); }); await page.waitForTimeout(500); await page.locator('.pkm-coin-tabs [role="tab"]').nth(1).click(); await page.locator('.pkm-prt-card').first().waitFor(); await page.waitForTimeout(300);
    const hits = k => S.calls.filter(c => c[0] === 'partner_hit' && c[1].p_kind === k).length;
    ok('fiche vue : comptée une fois', hits('vue') === 1);
    await ctx.route(/whatnot|tiktok|instagram/, r => r.fulfill({ contentType: 'text/html', body: 'ok' }));
    await page.locator('.pkm-prt-go').first().click(); await page.locator('.pkm-prt-nets a').first().click(); await page.waitForTimeout(300); ok('clic boutique et clic réseau comptés', hits('boutique') === 1 && hits('reseau') === 1);
    S.missing = true; await open(); await sec.locator('.pkm-admz-err').waitFor(); ok('073 absent : quoi coller', /073_partenaires\.sql dans Studio/.test(await sec.innerText()));
    await ctx.close();
  }
];
await Promise.all(scen.map(f => f().catch(e => res.push('✗ ' + String(e).slice(0, 400)))));
await browser.close();
console.log(res.join('\n')); if (errors.length) console.log('Erreurs :', errors);
process.exit(res.some(r => r[0] === '✗') || errors.length ? 1 : 0);
