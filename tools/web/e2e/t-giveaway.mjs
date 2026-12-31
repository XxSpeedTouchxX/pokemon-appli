// Giveaway du PK shop (2026-12-31, giveaway.js, 072) : carte, inscription, DropiPass, résultat, adresse, et toutes les
// étapes du panneau Admin. Serveur imité (les règles elles-mêmes sont testées en SQL : tests/test_072.sql).
process.env.E2E_GRADE = '0';
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const FAKE = 'http://127.0.0.1:59972', KEY = 'pkm-collection-v1', Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const browser = await launch(), res = [], errors = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), N = t => String(t).replace(/\s+/g, ' ').trim();
const D = 864e5, iso = t => new Date(t).toISOString(), soon = Date.now() + 9.6 * D;
const LOT = { lot: 'Booster Règne Delta', img: 'img/shop-booster-regne-delta.webp' };
const state = o => Object.assign({ on: true, test: false, now: iso(Date.now()), pass: true, cur: Object.assign({ id: 'g1', draw_at: iso(soon), closed: false, n: 42, in: false }, LOT), res: null, mine: null, winners: [{ pseudo: 'Ondine', lot: 'Booster 30 ans', img: 'img/shop-booster-30-anniversaire.webp', at: iso(Date.now() - 20 * D) }] }, o);
const open = async (st, { role = 'user', adm = null, size = [390, 844], store = '', ls = {} } = {}) => {
  const S = { st, adm, calls: [], fail: {} };
  const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: 'u1', email: 'x@exemple.fr' })).toString('base64url') + '.s';
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 2 });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
  await ctx.route(FAKE + '/**', route => {
    const rq = route.request(), p = new URL(rq.url()).pathname.replace('/rest/v1/rpc/', ''), b = rq.method() === 'POST' ? JSON.parse(rq.postData() || '{}') : {};
    const send = (c, j) => route.fulfill({ status: c, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: JSON.stringify(j) });
    if (/giveaway/.test(p)) {
      S.calls.push([p, b]);
      if (S.st === null) return send(404, { code: 'PGRST202', message: 'Could not find the function' });
      if (S.fail[p]) return send(400, { code: 'P0001', message: S.fail[p] });
      if (p === 'giveaway_state') return send(200, S.st);
      if (p === 'giveaway_join') { S.st = Object.assign({}, S.st, { cur: Object.assign({}, S.st.cur, { in: true, n: S.st.cur.n + 1 }) }); return send(200, S.st); }
      if (p === 'giveaway_claim') { S.st = Object.assign({}, S.st, { mine: Object.assign({}, S.st.mine, { claim: b }) }); return send(200, S.st); }
      if (S.next && S.next[p]) S.adm = S.next[p](S.adm, b);
      return send(200, S.adm);
    }
    if (p === 'usage_state') return send(200, { allowed: true, ok: false });
    if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Moi', age_range: '25-35', starter: 25, news_optin: false, role: role, status: 'active' }]);
    return send(404, {});
  });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.setDefaultNavigationTimeout(30000); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=home' + Q + store, { waitUntil: 'load' }); await page.waitForTimeout(300);
  await page.evaluate(([k, t, r, ls]) => { const d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; d.ligueTuto = 'done'; localStorage.setItem(k, JSON.stringify(d)); Object.keys(ls).forEach(x => localStorage.setItem(x, ls[x]));
    localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: 'u1', email: 'x@exemple.fr', role: r, confirmed: true })); }, [KEY, TOKEN, role, ls]);
  await page.goto(E2E + '/?start=pkshop&debug' + Q + store, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pkm && window.__pkm.gwLoad, null, { timeout: 15000 });
  await page.waitForTimeout(4300); // ouverture de l'app
  return { ctx, page, S, card: page.locator('section.pkm-gw[aria-label="Giveaway"]').first() };
};
const snap = (p, n) => p.screenshot({ path: shot('gw-' + n + '.png') });
const over = p => p.evaluate(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('.pkm-gw *, .pkm-gw-sheet *')].filter(e => !e.closest('.pkm-gw-rays, .pkm-gw-roll, .pkm-gw-tabs') && !e.matches('.pkm-gw-rays, .pkm-gw-cf') && e.getBoundingClientRect().width && (e.getBoundingClientRect().right > w + 1 || e.getBoundingClientRect().left < -1)).length; });
const scen = [
  async () => { // Joueur abonné : carte, détail, règlement, inscription.
    const { ctx, page, S, card } = await open(state());
    await card.waitFor({ timeout: 8000 }); const t = N(await card.innerText());
    ok('carte : lot, rythme, dimanche 21 h 30, compte à rebours', /GIVEAWAY Toutes les 3 semaines Booster Règne Delta 1 gagnant tiré au sort Dimanche à 21 h 30 9 jours/i.test(t) && /Aucun PK à dépenser/.test(t));
    ok('aucun montant en euros', !/€|euro/i.test(t));
    ok('juste au-dessus des achats directs', await page.evaluate(() => { const g = document.querySelector('section.pkm-gw'), h = [...document.querySelectorAll('.pkm-shop-head')].find(e => /Achat direct/i.test(e.textContent)); return !!h && g.getBoundingClientRect().bottom <= h.getBoundingClientRect().top && h.getBoundingClientRect().top - g.getBoundingClientRect().bottom < 40; }));
    await snap(page, '1');
    await card.locator('button', { hasText: 'Voir le détail' }).click(); await page.waitForTimeout(600); await snap(page, '2');
    const sh = page.locator('.pkm-gw-sheet');
    ok('détail : 3 étapes, derniers gagnants, 5 jours', /Sans cet appui, tu n’es pas inscrit/.test(await sh.innerText()) && /5 jours pour donner son adresse/.test(await sh.innerText()) && /Ondine/.test(await sh.innerText()) && !(await over(page)));
    await sh.locator('button', { hasText: 'règlement' }).click(); await page.waitForTimeout(500); await snap(page, '6');
    ok('règlement : organisateur, Apple et Google, France, parent, 90 jours, aucun euro', /Apple et Google n’organisent pas/.test(await sh.innerText()) && /habitent en France/.test(await sh.innerText()) && /accord d’un parent/.test(await sh.innerText()) && /90 jours/.test(await sh.innerText()) && !/€|euro/i.test(await sh.innerText()));
    await sh.locator('button[aria-label="Fermer"]').click(); await page.waitForTimeout(600);
    ok('fermer le règlement ramène au détail', /Comment ça marche/.test(await sh.innerText()));
    await sh.locator('button', { hasText: 'Je participe' }).click(); await page.waitForTimeout(900); await snap(page, '3');
    ok('« C’est noté ! »', /C’EST NOTÉ/.test(await page.locator('.pkm-gw-pop').innerText()) && S.calls.filter(c => c[0] === 'giveaway_join').length === 1 && S.calls.find(c => c[0] === 'giveaway_join')[1].gid === 'g1');
    await page.locator('.pkm-gw-pop button').click(); await page.waitForTimeout(300); await snap(page, '4');
    ok('« Tu participes ! », 43 dresseurs, plus de bouton', /Tu participes ! 43 dresseurs participent/.test(N(await card.innerText())) && !(await card.locator('button', { hasText: 'Je participe' }).count()));
    S.st = Object.assign({}, S.st, { cur: Object.assign({}, S.st.cur, { closed: true, draw_at: iso(Date.now() - 1000) }) });
    await page.evaluate(() => window.__pkm.gwLoad()); await page.waitForTimeout(300); await snap(page, '7');
    ok('21 h 30 : participations fermées, tirage en cours', /Participations fermées/.test(await card.innerText()) && /Tirage en cours/.test(await card.innerText()) && !(await card.locator('.pkm-cdx').count()));
    await ctx.close();
  },
  async () => { // Sans DropiPass ; serveur fermé ; script absent.
    const { ctx, page, S, card } = await open(state({ pass: false }));
    await card.waitFor(); await snap(page, '5');
    ok('sans DropiPass : « Réservé au DropiPass »', /Réservé au DropiPass/.test(await card.innerText()) && !(await card.locator('button', { hasText: 'Je participe' }).count()));
    await card.locator('.pkm-gw-lk').click(); await page.waitForTimeout(500);
    ok('fenêtre « Accès verrouillé » du giveaway', /Le giveaway est réservé au DropiPass/.test(N(await page.locator('.pkm-lockw').innerText())) && !S.calls.some(c => c[0] === 'giveaway_join'));
    S.st = { on: false }; await page.evaluate(() => { window.__pkm.setState({ shopLock: null }); return window.__pkm.gwLoad(); }); await page.waitForTimeout(300);
    ok('pas encore ouvert : rien du tout', !(await card.count()));
    S.st = null; await page.evaluate(() => window.__pkm.gwLoad()); await page.waitForTimeout(200);
    ok('072 pas installé : rien, sans erreur', !(await card.count()));
    await ctx.close();
  },
  async () => { // Ancienne app Android : jamais un mot du DropiPass.
    const { ctx, page, card } = await open(state({ pass: false }), { store: '&store=1' });
    await card.waitFor(); await card.locator('.pkm-gw-lk').click(); await page.waitForTimeout(500);
    ok('ancienne app Android : « Bientôt disponible », sans DropiPass', /Bientôt disponible/.test(await card.innerText()) && !/DropiPass/.test(await card.innerText()) && !/DropiPass/.test(await page.locator('.pkm-lockw').innerText()));
    await ctx.close();
  },
  async () => { // Résultat pour un participant.
    const { ctx, page, S, card } = await open(state({ res: Object.assign({ id: 'g0', at: iso(Date.now() - 6e5), pseudo: 'Sacha', avatar: null }, LOT) }));
    const pop = page.locator('.pkm-gw-pop'); await pop.waitFor(); await page.waitForTimeout(500); await snap(page, '8');
    ok('résultat : le gagnant et le suivant', /ET LE GAGNANT EST… Sacha remporte : Booster Règne Delta/.test(N(await pop.innerText())));
    await pop.locator('button', { hasText: 'Je participe au suivant' }).click(); await page.waitForTimeout(600);
    ok('« Je participe au suivant » inscrit', S.calls.some(c => c[0] === 'giveaway_join') && /C’EST NOTÉ/.test(await pop.innerText()));
    await pop.locator('button').click(); await page.evaluate(() => window.__pkm.gwLoad()); await page.waitForTimeout(700);
    ok('résultat montré une seule fois', !(await pop.count()));
    await ctx.close();
  },
  async () => { // Gagnant : adresse (petit écran).
    const { ctx, page, S, card } = await open(state({ mine: Object.assign({ id: 'g0', at: iso(Date.now() - 6e5), deadline: iso(Date.now() + 5 * D), sent: false, claim: null }, LOT) }), { size: [320, 640] });
    const pop = page.locator('.pkm-gw-pop'); await pop.waitFor(); await page.waitForTimeout(500); await snap(page, '9');
    ok('« Tu as gagné ! », 5 jours', /TU AS GAGNÉ/.test(await pop.innerText()) && /5 jours pour donner ton adresse/.test(await pop.innerText()) && !(await over(page)));
    await pop.locator('button', { hasText: 'Plus tard' }).click(); await page.waitForTimeout(200);
    await card.locator('button', { hasText: 'Donner mon adresse' }).click(); await page.waitForTimeout(600);
    const sh = page.locator('.pkm-gw-sheet'), inp = i => sh.locator('.pkm-gw-f input').nth(i);
    await inp(0).fill('Sacha Exemple'); await inp(1).fill('1 rue de l’Exemple'); await inp(2).fill('750'); await inp(3).fill('Paris');
    await sh.locator('button', { hasText: 'Envoyer mon adresse' }).click(); await page.waitForTimeout(150);
    ok('code postal faux : message', /5 chiffres/.test(await sh.innerText()));
    await inp(2).fill('75000'); await sh.locator('button', { hasText: 'Envoyer mon adresse' }).click(); await page.waitForTimeout(150);
    ok('case à cocher obligatoire', /Coche la case/.test(await sh.innerText()) && !S.calls.some(c => c[0] === 'giveaway_claim'));
    await sh.locator('input[type=checkbox]').check(); await snap(page, '10'); ok('formulaire : rien ne dépasse à 320 px', !(await over(page)));
    await sh.locator('button', { hasText: 'Envoyer mon adresse' }).click(); await page.waitForTimeout(500);
    const c = S.calls.find(x => x[0] === 'giveaway_claim');
    ok('adresse envoyée au serveur', c && c[1].gid === 'g0' && c[1].zip === '75000' && c[1].city === 'Paris' && c[1].agree === true);
    ok('« Adresse reçue » sur la carte, jamais gardée sur l’appareil', /Adresse reçue/.test(await card.innerText()) && !(await page.evaluate(() => JSON.stringify(localStorage).includes('rue de l’Exemple'))));
    await ctx.close();
  },
  async () => { // Panneau Admin, du premier au dernier écran.
    const ent = ['Sacha', 'LunaTCG', 'Mathis_38', 'Nolan', 'Jade.cards'].map((p, i) => ({ pseudo: p, avatar: null, at: iso(Date.now() - (5 - i) * D), ok: i !== 3 }));
    const G = o => Object.assign({ id: 'g1', test: false, draw_at: iso(soon), status: 'open', can_draw: false, can_redraw: false, entries: ent, left: 4, draws: 0, winner: null, claim: null, announced_at: null, deadline: null }, LOT, o);
    const W = { pseudo: 'Sacha', avatar: null, joined: true, pass: true, mail: true, admin: false }, wrap = (g, more = []) => ({ open: true, now: iso(Date.now()), list: [g, ...more] });
    const { ctx, page, S } = await open(state({ test: true }), { role: 'admin', adm: { open: false, list: [G({ test: true, entries: [], left: 0, can_draw: true })] }, ls: {} });
    await page.evaluate(() => window.__pkm.setState({ admin: { on: true, hash: 'x', salt: 'y' }, cloudGame: Object.assign({}, window.__pkm.st().cloudGame || {}, { adminUntil: new Date(Date.now() + 864e5).toISOString() }), admSheet: true }));
    const line = page.locator('section[aria-label="Giveaway"].pkm-ply'); await line.waitFor(); await page.waitForTimeout(400);
    ok('ligne du panneau Admin : essai', /Essai, visible par toi seul · 0 dresseur/.test(N(await line.innerText())));
    await line.locator('button').click(); await page.waitForTimeout(600); const sh = page.locator('.pkm-gw-sheet'), T = async () => N(await sh.innerText()), b = t => sh.locator('button', { hasText: t });
    ok('essai : tirage bloqué sans participant', /Touche d’abord « Je participe »/.test(await T()) && !(await b('Lancer le tirage').count())); await snap(page, 'a0');
    S.next = { admin_giveaway_open: () => wrap(G()) };
    await b('Ouvrir à tous les joueurs').click(); ok('ouverture : une confirmation d’abord', /avocat/.test(await T()) && !S.calls.some(c => c[0] === 'admin_giveaway_open'));
    await b('Oui, ouvrir à tous').click(); await page.waitForTimeout(400); await snap(page, 'a1');
    ok('A. avant dimanche : liste, bouton fermé', /5 participants/.test(await T()) && /🔒 Lancer le tirage/.test(await T()) && /DropiPass arrêté/.test(await (async () => { await b('Voir toute la liste').click(); return T(); })()));
    S.next.admin_giveaway_lot = (a, x) => wrap(G({ lot: x.lot, img: x.img }));
    await b('Changer').click(); await sh.locator('.pkm-gw-lotb').nth(1).click(); ok('changer le lot : avertit les inscrits', /5 dresseurs sont déjà inscrits/.test(await T())); await b('Enregistrer ce lot').click(); await page.waitForTimeout(300);
    ok('lot changé', /Lot à gagner Booster 30 ans/.test(await T()) && S.calls.find(c => c[0] === 'admin_giveaway_lot')[1].img === 'img/shop-booster-30-anniversaire.webp');
    S.adm = wrap(G({ can_draw: true, draw_at: iso(Date.now() - 6e4) })); await page.evaluate(() => window.__pkm.gwAdmLoad()); await page.waitForTimeout(300); await snap(page, 'a2');
    ok('B. 21 h 30 : le bouton s’ouvre, rien de lancé', /participations fermées/.test(await T()) && /Rien ne se passe tant que tu n’appuies pas/.test(await T()) && !S.calls.some(c => c[0] === 'admin_giveaway_draw'));
    S.next.admin_giveaway_draw = (a, x) => wrap(G({ status: 'drawn', winner: x.reason ? Object.assign({}, W, { pseudo: 'LunaTCG' }) : W, left: x.reason ? 2 : 3, can_redraw: true }));
    await b('Lancer le tirage').click(); await page.waitForTimeout(300); const roll = page.locator('.pkm-gw-roll');
    ok('C. les pseudos défilent, sans ceux qui n’ont plus le DropiPass', (await roll.count()) === 1 && !/Nolan/.test(await roll.innerText()));
    await page.waitForTimeout(3300);
    ok('C. le défilement s’arrête sur le gagnant du serveur', await page.evaluate(() => { const r = document.querySelector('.pkm-gw-roll').getBoundingClientRect(), w = document.querySelector('.pkm-gw-strip .win').getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - (w.top + w.bottom) / 2) < 6 && document.querySelector('.pkm-gw-strip .win').textContent === 'Sacha'; })); await snap(page, 'a3');
    await page.waitForTimeout(1300); await snap(page, 'a4');
    ok('D. résultat gardé pour l’admin, 3 vérifications', /Le gagnant tiré au sort Sacha/i.test(await T()) && /A touché « Je participe »/.test(await T()) && /Toi seul vois ce résultat/.test(await T()) && !(await roll.count()));
    await b('Un problème ?').click(); await b('Plusieurs comptes').click(); await page.waitForTimeout(5200);
    ok('un problème : raison notée, autre gagnant', S.calls.filter(c => c[0] === 'admin_giveaway_draw')[1][1].reason === 'Plusieurs comptes' && /LunaTCG/.test(await T()));
    S.next.admin_giveaway_announce = () => wrap(G({ status: 'announced', winner: W, announced_at: iso(Date.now()), deadline: iso(Date.now() + 3.5 * D), left: 2 }), [G({ id: 'g2', draw_at: iso(soon + 21 * D), entries: [], left: 0 })]);
    await b('Annoncer le gagnant').click(); await page.waitForTimeout(500); await snap(page, 'a5');
    ok('E. 5 jours pour l’adresse, nouveau tirage fermé, e-mail demandé', /En attente de l’adresse/.test(await T()) && /🔒 Tirer un autre gagnant/.test(await T()) && S.calls.some(c => /notify\/giveaway/.test(c[0])) && (await sh.locator('.pkm-gw-tabs button').count()) === 2);
    S.adm = wrap(G({ status: 'announced', winner: W, announced_at: iso(Date.now() - 6 * D), deadline: iso(Date.now() - D), left: 2 })); await page.evaluate(() => window.__pkm.gwAdmLoad()); await page.waitForTimeout(300);
    ok('5 jours passés : « Tirer un autre gagnant » s’ouvre', (await b('Tirer un autre gagnant').count()) === 1 && /les 2 autres inscrits/.test(await T()));
    S.adm = wrap(G({ status: 'announced', winner: W, announced_at: iso(Date.now() - D), deadline: iso(Date.now() + 4 * D), claim: { name: 'Sacha Exemple', address: '1 rue de l’Exemple', zip: '75000', city: 'Paris', phone: '', at: iso(Date.now()) } })); await page.evaluate(() => window.__pkm.gwAdmLoad()); await page.waitForTimeout(300); await snap(page, 'a6');
    ok('F. adresse reçue, plus de nouveau tirage', /1 rue de l’Exemple, 75000 Paris/.test(await T()) && !(await b('Tirer un autre').count()));
    S.next.admin_giveaway_sent = () => wrap(G({ id: 'g2', entries: [], left: 0 }));
    await b('Marquer comme envoyé').click(); await page.waitForTimeout(200); ok('envoi : une confirmation d’abord', !S.calls.some(c => c[0] === 'admin_giveaway_sent'));
    await b('Oui, le colis est parti').click(); await page.waitForTimeout(400); ok('envoyé : le suivant prend la place', S.calls.some(c => c[0] === 'admin_giveaway_sent') && /0 participant/.test(await T()));
    S.fail.admin_giveaway = 'Réservé aux admins'; await page.evaluate(() => window.__pkm.gwAdmLoad()); await page.waitForTimeout(300); ok('refus du serveur affiché', /Réservé aux admins/.test(await T()));
    await ctx.close();
  }
];
await Promise.all(scen.map(f => f().catch(e => { ok('erreur du test : ' + e.message.split('\n')[0], false); })));
ok('aucune erreur JavaScript' + (errors.length ? ' : ' + errors[0] : ''), !errors.length);
await browser.close(); console.log(res.join('\n')); process.exit(res.some(x => x.startsWith('✗')) ? 1 : 0);
