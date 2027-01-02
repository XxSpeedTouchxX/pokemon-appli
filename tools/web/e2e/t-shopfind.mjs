// Radar et Territoire (2027-01-02, porteur, points L1, L2, L3) : pourcentage annoncé comme une estimation, « J'en ai
// trouvé ici » (24 h, script 076, serveur imité), vert = ouvert et rouge = fermé, filtre « Ouvert maintenant », favorites.
import { launch, withFonts, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = [], errors = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
const N = t => String(t || '').replace(/\s+/g, ' ').trim();
const FAKE = 'http://127.0.0.1:59994', UID = 'u-find', EMAIL = 'find@exemple.fr', TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL })).toString('base64url') + '.s';
const WARN = /Ce n’est qu’une estimation, pas fiable à 100 %\. Dropicards ne connaît pas le stock des boutiques : appelle avant de te déplacer/;
const setup = async (S, o = {}) => {
  const ctx = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, deviceScaleFactor: 2, geolocation: { latitude: 45.764, longitude: 4.8357 }, permissions: ['geolocation'], timezoneId: 'Europe/Paris' });
  await withFonts(ctx);
  await ctx.addInitScript(() => localStorage.setItem('pkm-premium-force', '1'));
  await ctx.route(FAKE + '/**', route => {
    const req = route.request(), p = new URL(req.url()).pathname, body = JSON.parse(req.postData() || '{}'), fn = p.replace('/rest/v1/rpc/', '');
    const send = (st, j) => route.fulfill({ status: st, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
    S.calls.push([fn, body]);
    if (/^shop_find/.test(fn) && S.old) return send(404, { code: 'PGRST202', message: 'not found' });
    if (fn === 'shop_finds') return send(200, S.list);
    if (fn === 'shop_find_add') { if (S.refuse) return send(400, { code: 'P0001', message: S.refuse }); S.list = S.list.concat([{ s: body.shop, p: body.prod, at: Math.floor(Date.now() / 1000), n: 1, me: true }]); return send(200, S.list); }
    if (fn === 'shop_find_undo') { S.list = S.list.filter(x => !(x.s === body.shop && x.me)); return send(200, S.list); }
    if (fn === 'game_state') return send(200, { pk: 500, pa: 0, pk_earned: 500, unlocked: [], today: new Date().toISOString().slice(0, 10) });
    if (p === '/rest/v1/profiles') return send(200, [{ pseudo: 'Sacha', age_range: '25-35', starter: 25, role: 'user', status: 'active' }]);
    return send(404, {});
  });
  const page = await ctx.newPage(); page.setDefaultTimeout(6000); page.on('pageerror', e => errors.push(e.message));
  await page.clock.setFixedTime(new Date(o.at || '2026-10-06T15:00:00+02:00')); // mardi 15 h : des boutiques ouvertes
  await page.goto(E2E + '/?debug&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test', { waitUntil: 'load' }); await page.waitForTimeout(700);
  await page.evaluate(([tok, uid, email, guest]) => {
    const d = JSON.parse(localStorage.getItem('pkm-collection-v1') || '{}'); d.tuto = 'done'; d.ligueTuto = 'done'; d.onb = 0;
    localStorage.setItem('pkm-collection-v1', JSON.stringify(d)); localStorage.setItem('pkm-pky-asked', '1');
    if (!guest) localStorage.setItem('pkm-cloud-session', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 36e6, uid: uid, email: email, role: 'user' }));
  }, [TOKEN, UID, EMAIL, !!o.guest]);
  await page.goto(E2E + '/?debug&cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test&r=1#territoire', { waitUntil: 'load' }); await page.waitForTimeout(2200);
  return page;
};
const SEC = 'section[aria-label="Boutiques autour de toi"]', ROW = SEC + ' button[aria-label*="chance"]:not([style*="position: absolute"])';
{
  const S = { calls: [], list: [] }, page = await setup(S, { at: '2026-10-06T09:40:00+02:00' }); // mardi 9 h 40 : ouvertes et fermées
  ok('L1 : avertissement visible au-dessus de la liste', WARN.test(N(await page.locator(SEC + ' .pkm-est-warn').innerText())));
  ok('L1 : chaque pourcentage est précédé de « ≈ »', (await page.locator(ROW).allInnerTexts()).every(t => /≈\s\d+\s%/.test(t)));
  // Couleur attendue lue sur l'élément lui-même : le vert et le rouge du thème changent selon la surface.
  const st = await page.$$eval(ROW + ' span', l => l.filter(e => !e.children.length && /^(Ouvert|Fermé)/.test(e.textContent.trim())).map(e => {
    const open = /^Ouvert/.test(e.textContent.trim()), i = document.createElement('i'); i.style.color = 'var(' + (open ? '--pkm-green' : '--pkm-red') + ')'; e.appendChild(i);
    const same = getComputedStyle(i).color === getComputedStyle(e).color, c = getComputedStyle(e).color.match(/\d+/g).map(Number); i.remove(); return { open, ok: same && (open ? c[1] > c[0] : c[0] > c[1]) }; }));
  ok('L3 : ouvert en vert (' + st.filter(x => x.open).length + '), fermé en rouge (' + st.filter(x => !x.open).length + ')', st.some(x => x.open) && st.some(x => !x.open) && st.every(x => x.ok));
  const before = await page.locator(ROW).count();
  await page.click(SEC + ' button:has-text("Ouvert maintenant")'); await page.waitForTimeout(400);
  const open = await page.locator(ROW).allInnerTexts();
  ok('L3 : « Ouvert maintenant » ne garde que les boutiques ouvertes (' + open.length + ')', open.length > 0 && open.every(t => /Ouvert/.test(t)) && /ouvertes? à moins de/.test(N(await page.locator(SEC).innerText())));
  await page.click(SEC + ' button:has-text("Ouvert maintenant")'); await page.waitForTimeout(300);
  ok('filtre retiré : toutes les boutiques', (await page.locator(ROW).count()) === before);
  await page.click(SEC + ' button:has-text("Mes favorites")'); await page.waitForTimeout(300);
  ok('aucune favorite : explication', /Aucune boutique favorite ici : touche l’étoile/.test(N(await page.locator(SEC).innerText())));
  await page.click(SEC + ' button:has-text("Mes favorites")'); await page.waitForTimeout(300);
  await page.screenshot({ path: shot('shopfind-liste.png') });
  const name = (await page.locator(ROW).first().getAttribute('aria-label')).split(',')[0];
  await page.locator(ROW).first().click(); await page.waitForTimeout(600);
  ok('fiche : avertissement', WARN.test(N(await page.locator('main .pkm-est-warn').innerText())));
  await page.click('button[aria-label$="mes boutiques favorites"]'); await page.waitForTimeout(300);
  ok('étoile : favorite gardée sur l’appareil', (await page.locator('button[aria-label^="Retirer"][aria-label$="favorites"][aria-pressed="true"]').count()) === 1 && (await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); return Object.keys(window.__pkm.st().shopFavs).length; })) === 1);
  await page.click('button:has-text("J’en ai trouvé ici")'); await page.waitForTimeout(300);
  ok('L2 : un appui demande seulement le produit', N(await page.locator('.pkm-find-picks').innerText()) === 'Qu’as-tu trouvé aujourd’hui ? Booster ETB Display UPC Autre produit');
  await page.screenshot({ path: shot('shopfind-choix.png') });
  await page.click('.pkm-find-picks button:has-text("ETB")'); await page.waitForTimeout(500);
  const add = S.calls.filter(c => c[0] === 'shop_find_add');
  ok('L2 : envoyé avec la boutique et le produit, sans position', add.length === 1 && Object.keys(add[0][1]).sort().join() === 'prod,shop' && add[0][1].prod === 'ETB' && /^[nwr]\d+$/.test(add[0][1].shop));
  ok('L2 : « Trouvé ici à l’instant · ETB », pas vérifié', /Trouvé ici à l’instant · ETB Signalé par un joueur, pas vérifié/.test(N(await page.locator('main .pkm-find-box').innerText())));
  await page.screenshot({ path: shot('shopfind-fiche.png') });
  await page.click('button[aria-label="Retour"]'); await page.waitForTimeout(500);
  ok('L2 : visible aussi dans la liste, avec l’étoile', /★\s*.*Trouvé ici à l’instant · ETB/.test(N(await page.locator(ROW).first().innerText())));
  await page.click(SEC + ' button:has-text("Mes favorites")'); await page.waitForTimeout(300);
  ok('« Mes favorites » : la boutique seule (' + name + ')', (await page.locator(ROW).count()) === 1);
  await page.locator(ROW).first().click(); await page.waitForTimeout(400);
  await page.click('button:has-text("Signalé, annuler ?")'); await page.waitForTimeout(500);
  ok('annuler retire le signalement', S.calls.some(c => c[0] === 'shop_find_undo') && (await page.locator('.pkm-find-box').count()) === 0 && (await page.locator('button:has-text("J’en ai trouvé ici")').count()) === 1);
  S.refuse = 'Tu as déjà envoyé 5 signalements aujourd’hui : merci, reviens demain.';
  await page.click('button:has-text("J’en ai trouvé ici")'); await page.click('.pkm-find-picks button:has-text("UPC")'); await page.waitForTimeout(400);
  ok('refus du serveur affiché tel quel', N(await page.evaluate(() => window.__pkm.st().toast)) === N(S.refuse));
}
{ // Signalement d'un autre joueur, puis trop vieux.
  const now = Math.floor(Date.parse('2026-10-06T15:00:00+02:00') / 1000);
  const S = { calls: [], list: [] }, page = await setup(S);
  const ids = await page.evaluate(() => window.__pkmRadar.stores.filter(x => Math.hypot(x.lat - 45.764, x.lon - 4.8357) < 0.012).slice(0, 2).map(x => x.id));
  S.list = [{ s: ids[0], p: 'UPC', at: now - 7200, n: 2, me: false }, { s: ids[1], p: 'ETB', at: now - 90000, n: 1, me: false }];
  await page.evaluate(() => window.__pkm.fndLoad(true)); await page.waitForTimeout(500);
  const txt = N(await page.locator(SEC).innerText());
  ok('signalement d’un autre joueur : « il y a 2 h · UPC » ; plus de 24 h : rien', /Trouvé ici il y a 2 h · UPC/.test(txt) && !/Trouvé ici il y a 2[45] h/.test(txt));
}
{ // Radar plein écran.
  const S = { calls: [], list: [] }, page = await setup(S);
  await page.evaluate(() => window.__pkm.openRadar()); await page.waitForTimeout(2500);
  await page.locator('#pkm-radar-sheet button:has-text("Scanner ma zone")').click(); await page.waitForTimeout(6500);
  ok('Radar : avertissement et « ≈ »', WARN.test(N(await page.locator('#pkm-radar-sheet .pkm-est-warn').innerText())) && /≈\s\d+\s%/.test(await page.locator('#pkm-radar-sheet').innerText()));
  await page.screenshot({ path: shot('shopfind-radar.png') });
  const B = '#pkm-radar-sheet button[aria-label*="indice"]', num = async () => +(N(await page.locator('#pkm-radar-sheet').innerText()).match(/(\d+) boutiques? balayées?/) || [0, 0])[1], n0 = await num();
  await page.click('section[aria-label="Radar des boutiques"] button:has-text("Ouvert maintenant")'); await page.waitForTimeout(500);
  const l = await page.locator(B).allInnerTexts();
  ok('Radar : « Ouvert maintenant » (' + n0 + ' → ' + await num() + ')', l.length > 0 && (await num()) < n0 && l.every(t => /Ouvert/.test(t)));
  await page.locator(B).first().click(); await page.waitForTimeout(1300);
  const fit = await page.evaluate(() => { const s = document.getElementById('pkm-radar-sheet').getBoundingClientRect(), e = document.querySelector('.pkm-shop-end').getBoundingClientRect(), w = document.querySelector('#pkm-radar-sheet .pkm-est-warn').getBoundingClientRect(); return { end: s.bottom - e.bottom, warn: w.top >= s.top && w.bottom <= s.bottom }; });
  ok('Radar : avertissement et boutons visibles sans défiler (marge ' + Math.round(fit.end) + ' px)', fit.end >= 0 && fit.warn);
  await page.screenshot({ path: shot('shopfind-radar-fiche.png') });
}
{ // Script pas encore installé : pas de bouton, le reste marche.
  const S = { calls: [], list: [], old: true }, page = await setup(S);
  await page.locator(ROW).first().click(); await page.waitForTimeout(500);
  ok('script 076 absent : pas de bouton « J’en ai trouvé ici », étoile présente', (await page.locator('.pkm-find-btn').count()) === 0 && (await page.locator('.pkm-fav-btn').count()) === 1);
}
{
  const S = { calls: [], list: [] }, page = await setup(S, { guest: true });
  ok('sans compte : aucun appel au serveur', !S.calls.some(c => /^shop_find/.test(c[0])));
}
{
  const S = { calls: [], list: [] }, page = await setup(S, { w: 320, h: 640 });
  const over = () => page.evaluate(() => { const m = document.querySelector('#app main'); return m.scrollWidth - m.clientWidth; });
  const a = await over(); await page.locator(ROW).first().click(); await page.waitForTimeout(500);
  ok('320 px : rien ne déborde', a <= 1 && (await over()) <= 1);
  await page.screenshot({ path: shot('shopfind-320.png') });
}
ok('aucune erreur JavaScript', !errors.length);
console.log(res.join('\n')); if (errors.length) console.log(errors.slice(0, 3)); await browser.close(); process.exit(res.some(r => r.startsWith('✗')) ? 1 : 0);
