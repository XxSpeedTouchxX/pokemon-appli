// Vitrine réservée (2026-12-09, porteur) : sans DropiPass (à tous les grades depuis le 2026-12-23), aucun interrupteur de vitrine dans
// la fiche, une ligne verrouillée qui ouvre « Accès verrouillé » ; ligne « Ta vitrine débloquée » dans l'offre DropiPass.
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const N = t => String(t || '').replace(/\s+/g, ' ');
const ABORT = /fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/;
const FAKE = 'http://127.0.0.1:59993', Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const UID = 'u-vt', EMAIL = 'vt@exemple.fr', TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const ago = m => new Date(Date.now() - m * 60000).toISOString();
const wait = ms => new Promise(r => setTimeout(r, ms));

const setup = async (S, role) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.route(ABORT, r => r.abort());
  await ctx.route(FAKE + '/**', route => {
    const req = route.request(), p = new URL(req.url()).pathname, send = (st, j) => route.fulfill({ status: st, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
    const fn = p.replace('/rest/v1/rpc/', ''), body = JSON.parse(req.postData() || '{}');
    S.calls[fn] = (S.calls[fn] || []).concat([body]);
    const game = msg => send(400, { code: 'P0001', message: msg });
    if (fn === 'game_state') return send(200, { pk: 500, pa: 0, pk_earned: 500, unlocked: [], today: new Date().toISOString().slice(0, 10) });
    if (fn === 'pl_state') return send(404, {});
    if (fn === 'season_board') return send(200, { unit: 'pl', season: { n: 1, start: '2026-11-07T23:00:00Z', end: '2027-01-06T23:00:00Z' }, players: 40, ranked: 25,
      top: Array.from({ length: 12 }, (_, i) => ({ id: 'u-' + (i + 1), rank: i + 1, pseudo: 'Dresseur' + (i + 1), grade: 1, pl: 2000 - i * 100, me: false })), me: { id: UID, rank: 14, pl: 150 }, pl_season: 150, pl_total: 150, pk_total: 500, grade: 1 });
    if (fn === 'player_card') return send(200, { id: body.target, pseudo: body.target === UID ? 'Sacha' : 'Ondine', avatar: body.target === UID ? null : { skin: 's2', hair: 'long', hc: 'roux', bg: 'holo', poke: 25 }, grade: 3, me: body.target === UID, since: '2026-11', season: { n: 1, rank: 5, pl: 1600, players: 40 }, past: [] });
    if (fn === 'quick_msg_state') return send(200, { unread: S.items.filter(x => !x.read).length, left: S.left, off: false });
    if (fn === 'quick_msg_inbox') return send(200, { off: false, unread: S.items.filter(x => !x.read).length, left: S.left, trade: true, items: S.items.map(x => Object.assign({}, x)) });
    if (fn === 'quick_msg_read') { S.items.forEach(x => { x.read = true; }); return send(200, { ok: true }); }
    if (fn === 'quick_msg_reply') { const it = S.items.find(x => x.id === body.msg_id); it.replied = body.code; S.left--; return send(200, { ok: true, left: S.left }); }
    if (fn === 'want_alerts_take') { const a = S.alerts || []; S.alerts = []; return send(200, a); }
    if (fn === 'showcase_offers') return send(200, S.offers || []);
    if (/^(showcase_set|wants_set|trade_)/.test(fn) || fn === 'player_showcase') {
      if (S.off33) return send(404, { code: 'PGRST202', message: 'not found' });
      if (fn === 'trade_state') return send(200, { adult: S.adult, age_ok: S.ageOk, mine: S.vit.map((x, i) => ({ ref: x.ref, sid: 900 + i, deal: !!S.deal[x.ref] })), demand: { [S.ids[0]]: 2 }, supply: { [S.ids[5]]: 1 } });
      if ((fn === 'showcase_set' || fn === 'wants_set') && S.pseudo === null) return send(403, { code: '42501', message: 'Compte suspendu ou sans pseudo.' });
      if (fn === 'showcase_set') {
        if (!S.ageOk && body.items.some(x => x.trade || x.sale)) return game('Les échanges sont ouverts à partir de 15 ans');
        if (body.items.some(x => x.sale) && !S.adult) return game('Confirme d’abord avoir 18 ans ou plus pour vendre une carte');
        S.vit = body.items; S.sets++; return send(200, { ok: true, n: body.items.length });
      }
      if (fn === 'wants_set') { S.wants = body.ids; return send(200, { ok: true, n: body.ids.length }); }
      if (fn === 'trade_adult_confirm') { S.adult = true; return send(200, { ok: true, adult: true }); }
      if (fn === 'trade_card') return send(200, { wanted: 2, offered: 1 });
      if (fn === 'trade_matches') return send(200, [{ id: 'u-ond', pseudo: 'Ondine', avatar: { skin: 's2', hair: 'long', hc: 'roux', bg: 'holo', poke: 25 }, grade: 3, has: 2, wants: 1, has_ids: [S.ids[5]], want_ids: [S.ids[0]] }]);
      if (fn === 'player_showcase') return send(200, body.target === UID ? { me: true, items: S.myItems || [], wants: [] } : { me: false, has_for_me: 1, wants_mine: 1, wants: [S.ids[0], S.ids[6]], items: [
        { sid: 501, card_id: S.ids[5], lang: 'FR', cond: 'NM', grade: null, trade: true, sale: false, price_cents: null, deal: false },
        { sid: 502, card_id: S.ids[6], lang: 'FR', cond: 'EX', grade: null, trade: false, sale: true, price_cents: 4000, deal: false },
        { sid: 503, card_id: S.ids[7], lang: 'EN', cond: 'NM', grade: null, trade: true, sale: true, price_cents: 1250, deal: true }] });
      if (fn === 'trade_send') { S.tsend.push(body); S.left--; return send(200, { ok: true, id: 300 + S.tsend.length, left: S.left }); }
      if (fn === 'trade_answer') { const it = S.items.find(x => x.id === body.msg_id); it.replied = body.code; it.deal = body.code === 'deal_yes'; S.left--; return send(200, { ok: true, left: S.left, deal: body.code === 'deal_yes' }); }
    }
    if (p === '/rest/v1/profiles' && req.method() === 'PATCH') { S.patch = body; S.pseudo = body.pseudo; return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' }); }
    if (p === '/rest/v1/profiles') return send(200, [{ pseudo: S.pseudo === undefined ? 'Sacha' : S.pseudo, age_range: S.ageOk ? '25-35' : 'u15', starter: 25, role: role || 'user', status: 'active' }]);
    if (p === '/auth/v1/token') return send(200, { access_token: TOKEN, refresh_token: 'r', expires_in: 3600, user: { id: UID, email: EMAIL } });
    return send(404, {});
  });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  // Lien d'essai du Discord de Dropicards (tests seulement, profile.js : SOCIAL_LINKS).
  await page.addInitScript(() => { window.__pkmSocial = { discord: 'https://discord.gg/essai-dropicards' }; });
  await page.goto(E2E + '/?debug' + Q, { waitUntil: 'load' }); await page.waitForTimeout(800);
  // Cartes réelles du catalogue : 3 dans mon classeur (0, 1, 2), les autres pour l'autre joueur.
  S.ids = await page.evaluate(() => window.__pkm.catalog().filter(p => p.type !== 'sealed' && p.img).slice(0, 6).map(p => p.id));
  S.ids.push(S.ids[4], S.ids[3]); // cartes 6 et 7 : hors de mon classeur
  await page.evaluate(([tok, uid, email, rl, ids, nick]) => {
    const d = JSON.parse(localStorage.getItem('pkm-collection-v1') || '{}'); d.tuto = 'done'; d.ligueTuto = 'done'; d.onb = 0;
    d.purchases = ids.slice(0, 3).map((id, i) => ({ id: 'vt' + i, date: '2026-11-01', seq: i, lines: [{ pid: id, qty: i === 1 ? 2 : 1, lang: 'FR', cond: i === 2 ? 'EX' : 'NM' }], total: null, where: 'Test', by: 'toi' }));
    d.sales = []; d.seq = 10; d.vit = {}; d.wants = []; if (nick) d.trainer = Object.assign({}, d.trainer || {}, { name: nick });
    localStorage.setItem('pkm-collection-v1', JSON.stringify(d)); localStorage.setItem('pkm-pky-asked', '1');
    localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: uid, email: email, role: rl }));
  }, [TOKEN, UID, EMAIL, role || 'user', S.ids, S.nick || '']);
  await page.goto(E2E + '/?debug' + Q, { waitUntil: 'load' }); await page.waitForTimeout(1500);
  return { ctx, page };
};
const S = { calls: {}, items: [], left: 10, vit: [], deal: {}, adult: false, ageOk: true, sets: 0, tsend: [] };
const { page } = await setup(S);
const fiche = async () => { await page.evaluate(() => window.__pkm.setState({ fiId: null })); await page.waitForTimeout(250);
  await page.evaluate(id => window.__pkm.fiOpen(id, { from: 'binder' }), S.ids[0]); await page.waitForTimeout(900); };
const force = async (g, prem) => { await page.evaluate(([g, p]) => { localStorage.setItem('pkm-grade-force', String(g)); if (p) localStorage.setItem('pkm-premium-force', '1'); else localStorage.removeItem('pkm-premium-force'); window.__pkm.setState({ toast: null }); }, [g, prem]); };
// Recrue sans DropiPass : verrouillée.
await force(1, false); await fiche();
const fi = page.locator('section.pkm-fi');
ok('Recrue : aucun vrai interrupteur « Dans ma vitrine », « Pour trade » ni « À vendre » (seulement des factices floutés, cachés aux lecteurs d’écran)', (await fi.locator('[role="switch"]').count()) === 0 && (await fi.locator('.pkm-vt-fake[aria-hidden="true"]').count()) === 1 && !/Pour trade|À vendre/.test(N(await fi.evaluate(el => { const c = el.cloneNode(true); c.querySelectorAll('.pkm-vt-fake').forEach(x => x.remove()); return c.textContent; }))));
const lock = fi.locator('section[aria-label="Ma vitrine verrouillée"] .pkm-vt-locked .pkm-fh-veil');
ok('Recrue : voile comme le calendrier JCC (cadenas jaune, « Ma vitrine », « Réservé au DropiPass », « Débloquer »)', (await lock.count()) === 1 && (await lock.locator('svg.pkm-fh-veil-lock').count()) === 1 && /Ma vitrine/.test(N(await lock.innerText())) && /Réservé au DropiPass/.test(N(await lock.innerText())) && !/grade/.test(N(await lock.innerText())) && /Débloquer/.test(N(await lock.innerText())));
const veilSt = await lock.evaluate(el => { const f = el.parentElement.querySelector('.pkm-vt-fake'), lab = f.querySelector('.pkm-nt-label'); return { lock: getComputedStyle(el.querySelector('.pkm-fh-veil-lock')).color, lockF: getComputedStyle(el.querySelector('.pkm-fh-veil-lock')).filter, fakeF: getComputedStyle(f).filter, ghost: getComputedStyle(lab).color, shadow: getComputedStyle(lab).textShadow }; });
ok('cadenas jaune et interrupteurs factices flous (' + veilSt.lock + ', ' + veilSt.shadow + ')', veilSt.lock === 'rgb(255, 214, 10)' && veilSt.ghost === 'rgba(0, 0, 0, 0)' && /7px/.test(veilSt.shadow));
ok('sans latence : aucun filtre à peindre (flou ' + veilSt.fakeF + ', ombre du cadenas ' + veilSt.lockF + ')', veilSt.fakeF === 'none' && veilSt.lockF === 'none');
await lock.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(300); await lock.locator('.pkm-fh-veil-in').screenshot({ path: shot('vitrine-verrou-logos.png') }).catch(() => {});
const logos = await lock.locator('small img').evaluateAll(l => l.map(e => e.getAttribute('src')));
ok('logos à la suite de « Réservé au … » : DropiPass seul (' + logos.join(', ') + ')', logos.length === 1 && /dropipass-2b\.svg$/.test(logos[0]));
await fi.screenshot({ path: shot('vitrine-verrou-fiche.png') });
await lock.click(); await page.waitForTimeout(700);
const lw = page.locator('.pkm-lockw');
ok('appui : fenêtre « Accès verrouillé » (DropiPass seul, sans « Voir le grade »)', (await lw.count()) === 1 && !/grade/.test(N(await lw.innerText())) && /DropiPass/.test(N(await lw.innerText())));
await page.screenshot({ path: shot('vitrine-verrou-fenetre.png') });
await page.goto(E2E + '/?debug' + Q, { waitUntil: 'load' }); await page.waitForTimeout(1500);
await fiche();
await page.evaluate(() => window.__pkm.setState({ shopLock: null })); await page.waitForTimeout(300);
await page.evaluate(() => window.__pkm.vtToggle('x', 'show')); await page.waitForTimeout(400);
ok('Recrue : vtToggle ne touche pas la vitrine (fenêtre verrouillée à la place)', Object.keys(await page.evaluate(() => window.__pkm.st().vit || {})).length === 0 && (await page.locator('.pkm-lockw').count()) === 1);
await page.evaluate(() => window.__pkm.setState({ shopLock: null, fiId: null })); await page.waitForTimeout(300);
// Grand maître sans DropiPass : verrouillée aussi.
await force(6, false); await fiche();
ok('Grand maître Pokémon sans DropiPass : verrouillée', (await fi.locator('[role="switch"]').count()) === 0 && (await fi.locator('.pkm-vt-locked').count()) === 1);
// Collectionneur avec DropiPass : ouverte.
await force(3, true); await fiche();
ok('Collectionneur avec DropiPass : interrupteurs visibles', (await fi.locator('[role="switch"]', { hasText: 'Dans ma vitrine' }).count()) >= 1);
await force(3, false); await fiche();
ok('Collectionneur sans DropiPass : verrouillée', (await fi.locator('[role="switch"]').count()) === 0 && (await fi.locator('.pkm-vt-locked').count()) === 1);
// Ma carte de dresseur : cartes déjà en vitrine cachées pour moi tant que c'est verrouillé.
S.myItems = [{ sid: 801, card_id: S.ids[0], lang: 'FR', cond: 'NM', grade: null, trade: true, sale: false, price_cents: null, deal: false }];
const myCard = async () => { await page.evaluate(() => window.__pkm.setState({ fiId: null, pcCard: null, pcVit: null })); await page.waitForTimeout(250);
  await page.evaluate(uid => window.__pkm.pcOpen({ id: uid, pseudo: 'Sacha', grade: 0, avatar: null }, 'PL', 0), UID); await page.waitForTimeout(1500); };
await force(1, false); await myCard();
const pcv = page.locator('section', { hasText: 'Ma vitrine' }).filter({ has: page.locator('.pkm-vt-locked') });
ok('ma carte de dresseur, verrouillée : mes cartes en vitrine cachées, ligne verrouillée', (await pcv.count()) >= 1 && (await page.locator('.pkm-vt-locked').count()) >= 1 && !/POUR TRADE/.test(N(await page.locator('body').innerText())));
await page.screenshot({ path: shot('vitrine-verrou-carte.png') });
await page.locator('.pkm-vt-locked').first().click(); await page.waitForTimeout(700);
await page.goto(E2E + '/?debug' + Q, { waitUntil: 'load' }); await page.waitForTimeout(1500);
await force(1, true); await myCard();
ok('ma carte de dresseur, avec DropiPass : ma vitrine de nouveau visible', /POUR TRADE/.test(N(await page.locator('body').innerText())) && (await page.locator('.pkm-vt-locked').count()) === 0);
await page.evaluate(() => window.__pkm.setState({ pcCard: null, pcVit: null })); await page.waitForTimeout(300);
// PK shop (2026-12-28, porteur) : tout débloqué avec le DropiPass, même au grade Recrue ; verrouillé sinon.
const shopLocks = async prem => { await force(1, prem); await page.evaluate(() => window.__pkm.setState({ fiId: null, screen: 'pkshop', stack: [] })); await page.waitForTimeout(600);
  return page.locator('.pkm-shop-tk-lock:visible, .pkm-shop-lockbtn:not(.pkm-lockchip):visible').count(); };
const lk0 = await shopLocks(false), lk1 = await shopLocks(true);
// Bulle verte « grade atteint » (2026-12-28, porteur) : à la place de la rouge, le grade nécessaire reste affiché.
const okBars = () => page.locator('.pkm-shop-okbar:visible').allInnerTexts().then(l => l.map(N));
await shopLocks(false); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(400);
const big = await page.locator('.pkm-shop-tk-lock:visible').evaluateAll(l => l.map(e => ({ fs: parseFloat(getComputedStyle(e).fontSize), ok: e.scrollWidth <= e.clientWidth + 1 && e.querySelector('b').scrollWidth <= e.querySelector('b').clientWidth + 1 })));
await page.screenshot({ path: shot('shop-lock-360.png') }); await page.setViewportSize({ width: 390, height: 844 });
ok('grades sous les tickets en 12 px, entiers même à 360 px (' + JSON.stringify(big) + ')', big.length === 3 && big.every(x => x.fs >= 12 && x.ok));
await shopLocks(true);
const dpBars = await okBars(), dpTk = await page.locator('.pkm-shop-tk-ok:visible').count();
await page.evaluate(() => window.__pkm.setState({ toast: null })); await page.screenshot({ path: shot('shop-ok-dp.png') });
ok('DropiPass, Recrue : « ' + dpBars.join(' | ') + ' »', dpTk === 3 && dpBars[0] === 'Grade Chasseur · débloqué avec le DropiPass' && dpBars[1] === 'Grade Dresseur Pokémon · débloqué avec le DropiPass' && dpBars[2] === 'Grade Maître Pokémon · débloqué avec le DropiPass');
await shopLocks(false); await force(4, false); await page.waitForTimeout(500);
const gBars = await okBars(), gTk = (await page.locator('.pkm-shop-tk-ok:visible').allInnerTexts()).map(N);
await page.screenshot({ path: shot('shop-ok-grade.png') });
ok('Dresseur Pokémon sans DropiPass : bulles vertes « ' + gBars.join(' | ') + ' », tickets « ' + gTk.join(' | ') + ' », ETB seule verrouillée', gBars.join('|') === 'Grade Chasseur atteint|Grade Dresseur Pokémon atteint' && gTk.join('|') === 'Chasseur|Collectionneur|Dresseur Pokémon' && (await page.locator('.pkm-shop-lockbtn:not(.pkm-lockchip):visible').count()) === 1);
const vp = page.viewportSize(); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(400);
const wide = await page.locator('.pkm-shop-tk-ok:visible').evaluateAll(l => l.every(e => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= e.parentElement.getBoundingClientRect().right));
await page.screenshot({ path: shot('shop-ok-360.png') }); await page.setViewportSize(vp); await page.waitForTimeout(300);
ok('bulles vertes entières dans les tuiles des tickets, même à 360 px de large', wide);
await page.locator('.pkm-shop-tk').nth(1).click(); await page.waitForTimeout(700);
ok('fiche du ticket Argent : « Grade Collectionneur atteint »', /Grade Collectionneur atteint/.test(N(await page.locator('section[aria-label="Ticket Argent"]').innerText())));
await page.locator('section[aria-label="Ticket Argent"] .pkm-shop-okbar').scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('shop-ok-fiche.png') });
await page.locator('section[aria-label="Ticket Argent"] button:has-text("Fermer")').last().click(); await page.waitForTimeout(700);
await page.locator('section[aria-label="Item semi-rare"]').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: shot('shop-ok-items.png') });
ok('PK shop, Recrue : 6 articles verrouillés sans DropiPass, aucun avec (' + lk0 + ', ' + lk1 + ')', lk0 === 6 && lk1 === 0);
// Offre DropiPass : « Ta vitrine débloquée » entre l'historique et le calendrier.
await page.evaluate(() => window.__pkm.setState({ fiId: null })); await page.waitForTimeout(250);
await force(3, true); await page.evaluate(() => window.__pkm.premOpen()); await page.waitForTimeout(1200);
const titles = await page.locator('.pkm-prem-perks:visible').first().locator('li b').allInnerTexts();
const iH = titles.findIndex(t => /Historique des prix complet/.test(t)), iV = titles.findIndex(t => /Ta vitrine débloquée/.test(t)), iC = titles.findIndex(t => /calendrier JCC/.test(t));
ok('DropiPass : « Ta vitrine débloquée » entre l’historique et le calendrier (' + [iH, iV, iC].join(',') + ')', iH >= 0 && iV === iH + 1 && iC === iV + 2 && /Tous les items du PK shop débloqués/.test(titles[iV + 1]));
const li = page.locator('.pkm-prem-perks:visible').first().locator('li', { hasText: 'Ta vitrine débloquée' });
ok('DropiPass : logo de la vitrine et « Pour pouvoir échanger ou vendre tes cartes avec d’autres dresseurs de l’app. »', (await li.locator('img[src="img/brand/vitrine.svg"]').count()) === 1 && /Pour pouvoir échanger ou vendre tes cartes avec d’autres dresseurs de l’app\./.test(N(await li.innerText())));
await li.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(400); await li.screenshot({ path: shot('dropipass-vitrine.png'), timeout: 5000 }).catch(() => {});
ok('aucune erreur JavaScript', errors.length === 0);
console.log(res.join('\n'));
await browser.close();
process.exit(res.some(r => r.startsWith('✗')) ? 1 : 0);
