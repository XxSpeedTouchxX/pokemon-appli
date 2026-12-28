// Panneau Admin › « Pubs Apple Ads » (2026-12-28, adsadm.js, ads-report.js, 060) : tableau par mot-clé, groupe et
// campagne, coût par abonné, période, import d'un rapport, script pas encore installé. Serveur imité.
process.env.E2E_GRADE = '0';
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const FAKE = 'http://127.0.0.1:59993', KEY = 'pkm-collection-v1', Q = '&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
const browser = await launch(), res = [], errors = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), N = t => String(t).replace(/[\s  ]+/g, ' ').trim();
const C = 2145383082, B = { src: 'ads', c: C, cn: 'FR - Recherche - Cartes Pokémon' };
const DATA = { states: { attributed: 12, organic: 30, pending: 2 }, last: new Date(Date.now() - 7200e3).toISOString(), spend_from: '2026-12-24', spend_to: '2026-12-28', approx: true, rows: [
  { ...B, g: 7, gn: 'Generique - Large', k: 70, kn: 'trading card', m: 'Broad', installs: 8, accounts: 6, again: 1, views: 1, n1: 5, back1: 3, n7: 2, back7: 1, secs: 3600, measured: 4, offer: 3, subs: 2, subs_on: 2, subs_stop: 1, sub_day: 0, renews: 0, pa: 1, gross: 24.97, net: 17.69, oth: 0, spend: 11, imp: 400, taps: 20, inst: 9 },
  { ...B, g: 7, gn: 'Generique - Large', k: 71, kn: 'tcg', installs: 4, accounts: 3, secs: 60, subs: 0, net: 0, spend: 9.16, inst: 2, imp: 300, taps: 10 },
  { ...B, g: 8, gn: 'Decouverte - Search Match', k: 0, installs: 1, accounts: 1, secs: 0, subs: 0, net: 0 },
  { src: 'organic', installs: 30, accounts: 20, n1: 18, back1: 9, secs: 9000, subs: 1, subs_on: 1, sub_day: 3, renews: 0, pa: 0, net: 7.08 }] };
const open = async (missing) => {
  const S = { jours: [], rows: null, refuse: false };
  const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: 'u1', email: 'x@exemple.fr' })).toString('base64url') + '.s';
  const ctx = await browser.newContext({ viewport: { width: 375, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
  await ctx.route(FAKE + '/**', route => {
    const rq = route.request(), p = new URL(rq.url()).pathname.replace('/rest/v1/rpc/', ''), b = rq.method() === 'POST' ? JSON.parse(rq.postData() || '{}') : {};
    const send = (c, j) => route.fulfill({ status: c, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
    if (missing && /^admin_ads/.test(p)) return send(404, { code: 'PGRST202', message: 'Could not find the function' });
    if (p === 'admin_ads') { S.jours.push(b.jours); return send(200, DATA); }
    if (p === 'admin_ads_import') { S.rows = b.p_rows; return S.refuse ? send(400, { code: 'P0001', message: 'Un rapport déjà importé va du 24/12 au 28/12.' }) : send(200, { ok: true, rows: b.p_rows.length }); }
    if (p === 'usage_state') return send(200, { allowed: true, ok: false });
    if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Moi', age_range: '25-35', starter: 25, news_optin: false, role: 'admin', status: 'active' }]);
    return send(404, {});
  });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=home' + Q, { waitUntil: 'load' }); await page.waitForTimeout(400);
  await page.evaluate(([k, t]) => { const d = JSON.parse(localStorage.getItem(k) || '{}'); d.tuto = 'done'; d.onb = 0; d.ligueTuto = 'done'; localStorage.setItem(k, JSON.stringify(d));
    localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 3600e3, uid: 'u1', email: 'x@exemple.fr', role: 'admin' })); }, [KEY, TOKEN]);
  await page.goto(E2E + '/?start=home&debug' + Q, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pkm && window.__pkm.adaLoad, null, { timeout: 15000 });
  await page.evaluate(() => window.__pkm.setState({ tuto: 'done', tutoStep: -2, admin: { on: true, hash: 'x', salt: 'y' }, cloudGame: Object.assign({}, window.__pkm.st().cloudGame || {}, { adminUntil: new Date(Date.now() + 864e5).toISOString() }), admSheet: true }));
  const sec = page.locator('section[aria-label="Pubs Apple Ads"]'); await sec.waitFor();
  return { ctx, page, S, sec };
};
const scen = [
  async () => {
    const { ctx, page, S, sec } = await open(false);
    await sec.locator('.pkm-ply-row').first().waitFor();
    let t = N(await sec.innerText()); const row = async i => N(await sec.locator('.pkm-ply-row').nth(i).innerText());
    ok('chargé une fois, depuis le début', S.jours.join() === '0');
    ok('totaux : 13 installations, 10 joueurs, 2 abonnés, 10 € par abonné', /13 installations par pub 10 nouveaux joueurs 2 abonnés DropiPass 10 € coût par abonné/i.test(t));
    ok('écart avec Apple Ads, attente, période des dépenses, bilan', /Apple Ads annonce 11 installations, l’app en a reconnu 13/.test(t) && /2 en attente de la réponse d’Apple/.test(t) && /du 24\/12 au 28\/12/.test(t) && /prorata/.test(t) && /Bilan des pubs : − 2,47 €/.test(t));
    const r0 = await row(0);
    ok('meilleur mot-clé en tête : ' + r0, /^trading card Generique - Large 8 installations 6 joueurs 2 abonnés 1 achat de PA 11,00 € dépense 1,22 € par installation 5,50 € par abonné 17,69 € revenu net/i.test(r0) && /3 sur 5 · après 7 jours : 1 sur 2/.test(r0) && /10 min 00 par joueur · offre DropiPass vue par 3 sur 4/.test(r0) && /dont 1 qui arrête/.test(r0) && /le jour même/.test(r0) && /1 retéléchargement · 1 après une simple vue/.test(r0));
    ok('Search Match sans dépense importée : tirets', /^Sans mot-clé \(Search Match\)/.test(await row(2)) && /– dépense – par installation – par abonné/i.test(await row(2)));
    ok('installations sans pub en dernier', /^Sans pub Pour comparer/.test(await row(3)));
    await page.waitForTimeout(4000); await sec.evaluate(e => e.scrollIntoView({ block: 'start' })); await page.screenshot({ path: shot('ads-admin.png') });
    await sec.locator('button', { hasText: 'Groupes' }).click(); await page.waitForTimeout(200);
    ok('par groupe : 12 installations, 20,16 €', /^Generique - Large FR - Recherche - Cartes Pokémon 12 installations/.test(await row(0)) && /20,16 € dépense/i.test(await row(0)) && (await sec.locator('.pkm-ply-row').count()) === 3);
    await sec.locator('button', { hasText: 'Campagnes' }).click(); await page.waitForTimeout(200);
    ok('par campagne', /^FR - Recherche - Cartes Pokémon 13 installations/.test(await row(0)));
    await sec.locator('button', { hasText: '30 jours' }).click(); await page.waitForTimeout(400);
    ok('30 jours demandés au serveur', S.jours.join() === '0,30');
    await sec.locator('button', { hasText: 'Importer un rapport' }).click();
    ok('dates proposées : du début de la campagne à aujourd’hui', (await sec.locator('input[type=date]').first().inputValue()) === '2026-12-19');
    await sec.locator('.pkm-ada-go').click(); await page.waitForTimeout(200);
    ok('import vide : message', /Choisis le fichier/.test(await sec.innerText()) && !S.rows);
    await sec.locator('input[type=date]').first().fill('2026-12-24');
    await sec.locator('input[type=file]').setInputFiles({ name: 'keywords.csv', mimeType: 'text/csv', buffer: Buffer.from('Campaign ID,Ad Group ID,Keyword,Keyword ID,Spend,Installs (Total)\n' + C + ',7,tcg,71,9.16,2\n') });
    await page.waitForTimeout(300);
    ok('fichier prêt', /« keywords.csv » prêt/.test(await sec.innerText()));
    await sec.screenshot({ path: shot('ads-import.png') });
    S.refuse = true; await sec.locator('.pkm-ada-go').click(); await page.waitForTimeout(400);
    ok('refus du serveur affiché', /Un rapport déjà importé va du 24\/12/.test(await sec.innerText()));
    S.refuse = false; await sec.locator('.pkm-ada-go').click(); await page.waitForTimeout(500);
    ok('rapport envoyé et tableau relu', S.rows && S.rows.length === 1 && S.rows[0].k === 71 && S.rows[0].spend === 916 && S.rows[0].from === '2026-12-24' && /Rapport importé : 9,16 €/.test(N(await sec.innerText())) && S.jours.length === 3);
    await sec.locator('textarea').fill('Campaign ID\tAd Group ID\tSpend\n1\t2\t3'); await sec.locator('.pkm-ada-go').click(); await page.waitForTimeout(400);
    ok('tableau collé accepté', S.rows[0].c === 1 && S.rows[0].spend === 300);
    ok('pas de débordement', await page.evaluate(() => [...document.querySelectorAll('.pkm-ada, .pkm-ada *')].every(e => e.tagName === 'TEXTAREA' || e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === 'inline')));
    await ctx.close();
  },
  async () => {
    const { ctx, sec } = await open(true); await sec.locator('.pkm-admz-err').waitFor();
    ok('script pas installé : le message dit quoi coller', /install_055_a_060\.sql dans Studio/.test(await sec.innerText()));
    await ctx.close();
  }
];
await Promise.all(scen.map(f => f().catch(e => ok('scénario interrompu : ' + e.message.split('\n')[0], false))));
ok('aucune erreur JavaScript ' + errors.join(' | '), errors.length === 0);
console.log(res.join('\n')); await browser.close();
process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
