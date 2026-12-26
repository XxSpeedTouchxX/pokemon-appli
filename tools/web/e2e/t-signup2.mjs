// Inscription, lot 1 (2026-12-20, « go » du porteur) : adresse déjà inscrite repérée dès la saisie (056) avec « Me
// connecter » et « Mot de passe oublié ? », e-mail de sécurité demandé au serveur, code à 6 chiffres synchronisé avec le
// lien de l'e-mail (code refusé mais adresse déjà validée → suite ; validation repérée seule), page « Adresse validée »
// (adresse-validee.html) et reprise du compte sur le site, lien « Me connecter » (?connexion=1). Serveur imité : jamais
// le vrai serveur.
import { launch, BASE as E2E, shot } from './helpers.mjs';
const FAKE = 'http://127.0.0.1:59998';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const users = {}; const calls = []; const CODE = '482915';
const jwt = (uid, email) => 'h.' + Buffer.from(JSON.stringify({ sub: uid, email: email, aal: 'aal1' })).toString('base64url') + '.s';
const sess = u => ({ access_token: jwt(u.id, u.email), refresh_token: 'r-' + u.id, expires_in: 3600, user: { id: u.id, email: u.email, email_confirmed_at: u.confirmed ? '2026-12-20T10:00:00Z' : null } });
const addUser = (email, pwd, meta, confirmed) => (users[email] = { id: 'u-' + Object.keys(users).length, email: email, pwd: pwd, meta: meta || {}, confirmed: !!confirmed });
async function fake(route) {
  const req = route.request(), url = new URL(req.url()), body = req.postData() ? JSON.parse(req.postData()) : {};
  const p = url.pathname;
  calls.push(req.method() + ' ' + p + (body && body.p_email ? ' ' + body.p_email : body && body.email ? ' ' + body.email : ''));
  const send = (status, j) => route.fulfill({ status: status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(j) });
  if (req.headers().apikey !== 'test') return send(401, { message: 'No API key' });
  if (p === '/rest/v1/rpc/email_taken') return send(200, !!users[String(body.p_email || '').toLowerCase()]);
  if (p === '/functions/v1/notify/signup-attempt') return send(200, { ok: true });
  if (p === '/auth/v1/signup') {
    if (users[body.email]) return send(422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' });
    const u = addUser(body.email, body.password, body.data, false);
    return send(200, { id: u.id, email: body.email, identities: [{}] });
  }
  if (p === '/auth/v1/verify') {
    const u = users[body.email];
    if (!u || body.token !== CODE || u.used) return send(403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
    u.confirmed = true; u.used = true; return send(200, sess(u));
  }
  if (p === '/auth/v1/resend' || p === '/auth/v1/recover') return send(200, {});
  if (p === '/auth/v1/token') {
    const u = users[body.email];
    if (url.searchParams.get('grant_type') === 'password') {
      if (!u || u.pwd !== body.password) return send(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      if (!u.confirmed) return send(400, { code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
      return send(200, sess(u));
    }
    if (url.searchParams.get('grant_type') === 'refresh_token') { const v = Object.values(users).find(x => 'r-' + x.id === body.refresh_token); return v ? send(200, sess(v)) : send(400, {}); }
    return send(400, {});
  }
  if (p === '/auth/v1/user') { const v = Object.values(users).find(x => (req.headers().authorization || '').includes(jwt(x.id, x.email))); return v ? send(200, sess(v).user) : send(401, {}); }
  if (p === '/rest/v1/profiles') {
    const u = Object.values(users).find(x => url.searchParams.get('id') === 'eq.' + x.id);
    if (!u) return send(200, []);
    if (req.method() === 'PATCH') { u.meta = Object.assign({}, u.meta, body); return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } }); }
    return send(200, [{ pseudo: u.meta.pseudo, age_range: u.meta.age_range, starter: u.meta.starter, news_optin: !!u.meta.news_optin, role: 'user', status: 'active' }]);
  }
  if (p.startsWith('/rest/v1/rpc/')) return send(404, { code: 'PGRST202', message: 'Could not find the function' });
  return send(404, {});
}
const Q = '?cloud=' + encodeURIComponent(FAKE) + '&cloudkey=test';
async function open(path, opts) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }, opts || {}));
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
  await ctx.route(FAKE + '/**', fake);
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + path, { waitUntil: 'load' });
  return { ctx, page };
}
const toPage2 = async page => {
  await page.waitForSelector('button:has-text("Créer mon compte")', { timeout: 15000 }); await page.waitForTimeout(500);
  await page.click('button:has-text("Créer mon compte")'); await page.waitForTimeout(600);
  return page.locator('form[aria-label="Crée ton compte Dropicards"]');
};
addUser('deja@exemple.fr', 'mot-de-passe-deja-1', { pseudo: 'Sacha', age_range: '15-25', starter: 25 }, true);

// 1. Adresse déjà inscrite tapée : encadré tout de suite, avant l'âge et le compagnon.
let { ctx, page } = await open('/?first=1&' + Q.slice(1));
let f2 = await toPage2(page);
await f2.locator('input[name=email]').pressSequentially('Deja@Exemple.fr', { delay: 20 }); await page.waitForTimeout(1300);
const box = page.locator('.pkm-acc-taken');
ok('adresse inscrite : encadré « Un compte existe déjà » pendant la saisie', (await box.count()) === 1 && /Un compte existe déjà/.test(await box.innerText()));
ok('une seule vérification pour l’adresse finie (pas à chaque lettre)', calls.filter(c => c.startsWith('POST /rest/v1/rpc/email_taken')).length <= 2 && calls.includes('POST /rest/v1/rpc/email_taken deja@exemple.fr'));
await page.screenshot({ path: shot('signup2-existe.png') });
await f2.locator('input[name=email]').fill('autre@exemple.fr'); await page.waitForTimeout(1200);
ok('adresse changée : encadré retiré', (await page.locator('.pkm-acc-taken').count()) === 0);
await f2.locator('input[name=email]').fill('deja@exemple.fr'); await page.waitForTimeout(1200);
await page.locator('.pkm-acc-taken button:has-text("Me connecter")').click(); await page.waitForTimeout(500);
const fl = page.locator('form[aria-label="Connecte-toi"]');
ok('« Me connecter » : page de connexion, adresse gardée', (await fl.count()) === 1 && (await fl.locator('input[name=email]').inputValue()) === 'deja@exemple.fr');
await fl.locator('input[name=password]').fill('mot-de-passe-deja-1'); await fl.locator('button[type=submit]').click(); await page.waitForTimeout(1500);
ok('connexion : entrée dans l’app sans rechoisir âge ni compagnon', (await page.locator('form[aria-label="Ton profil de dresseur"]').count()) === 0 && (await page.locator('form[aria-label="Connecte-toi"]').count()) === 0);
await ctx.close();

// 2. « Mot de passe oublié ? » depuis l'encadré.
({ ctx, page } = await open('/?first=1&' + Q.slice(1)));
f2 = await toPage2(page);
await f2.locator('input[name=email]').fill('deja@exemple.fr'); await f2.locator('input[name=email]').blur(); await page.waitForTimeout(800);
await page.locator('.pkm-acc-taken button:has-text("Mot de passe oublié")').click(); await page.waitForTimeout(500);
const fr = page.locator('form[aria-label="Mot de passe oublié"]');
ok('« Mot de passe oublié ? » : adresse gardée', (await fr.count()) === 1 && (await fr.locator('input[name=email]').inputValue()) === 'deja@exemple.fr');
await ctx.close();

// 3. Envoi immédiat avec une adresse inscrite : pas de compte créé, connexion proposée, e-mail de sécurité demandé.
({ ctx, page } = await open('/?first=1&' + Q.slice(1)));
f2 = await toPage2(page);
calls.length = 0;
await f2.locator('input[name=email]').fill('deja@exemple.fr'); await f2.locator('input[name=nickname]').fill('Pirate'); await f2.locator('input[name=password]').fill('un-autre-mot-de-passe');
await f2.locator('input[name=age13]').check(); await f2.locator('button[type=submit]').click(); await page.waitForTimeout(1200);
ok('envoi avec une adresse inscrite : aucune inscription tentée', !calls.some(c => c.startsWith('POST /auth/v1/signup')));
ok('e-mail de sécurité demandé au serveur (titulaire prévenu)', calls.includes('POST /functions/v1/notify/signup-attempt deja@exemple.fr'));
const err3 = await page.locator('.pkm-acc-err').innerText().catch(() => '');
ok('connexion proposée : « ' + err3 + ' »', (await page.locator('form[aria-label="Connecte-toi"]').count()) === 1 && /existe déjà/.test(err3) && /Mot de passe oublié/.test(err3));
await ctx.close();

// 4. Code refusé alors que l'adresse est déjà validée par le lien de l'e-mail : la suite au lieu de « Code invalide ».
({ ctx, page } = await open('/?first=1&' + Q.slice(1)));
f2 = await toPage2(page);
await f2.locator('input[name=email]').fill('lien@exemple.fr'); await f2.locator('input[name=nickname]').fill('Ondine'); await f2.locator('input[name=password]').fill('mot-de-passe-lien-1');
await f2.locator('input[name=age13]').check(); await f2.locator('button[type=submit]').click(); await page.waitForTimeout(1200);
let f4 = page.locator('form[aria-label="Confirme ton adresse"]');
ok('nouvelle adresse : compte créé, page du code', (await f4.count()) === 1 && !!users['lien@exemple.fr']);
users['lien@exemple.fr'].confirmed = true; users['lien@exemple.fr'].used = true; // bouton de l'e-mail touché ailleurs
await f4.locator('input[name=code]').fill(CODE); await f4.locator('button[type=submit]').click(); await page.waitForTimeout(1500);
const offer = page.locator('section[aria-label="Face ID et empreinte"]');
if (await offer.count()) { await offer.locator('button:has-text("Non, plus tard")').click(); await page.waitForTimeout(400); }
ok('code déjà servi mais adresse validée : pas de « Code invalide », page du profil de dresseur', (await page.locator('.pkm-acc-err').count()) === 0 && (await page.locator('form[aria-label="Ton profil de dresseur"]').count()) === 1);
await ctx.close();

// 5. Validation par le lien pendant que la page du code est ouverte : l'app passe seule à la suite.
({ ctx, page } = await open('/?first=1&' + Q.slice(1)));
f2 = await toPage2(page);
await f2.locator('input[name=email]').fill('auto@exemple.fr'); await f2.locator('input[name=nickname]').fill('Pierre'); await f2.locator('input[name=password]').fill('mot-de-passe-auto-1');
await f2.locator('input[name=age13]').check(); await f2.locator('button[type=submit]').click(); await page.waitForTimeout(1200);
ok('page du code ouverte', (await page.locator('form[aria-label="Confirme ton adresse"]').count()) === 1);
users['auto@exemple.fr'].confirmed = true;
await page.waitForSelector('form[aria-label="Ton profil de dresseur"], section[aria-label="Face ID et empreinte"]', { timeout: 12000 }).catch(() => {});
ok('adresse validée ailleurs : suite de l’inscription sans rien taper', (await page.locator('form[aria-label="Confirme ton adresse"]').count()) === 0);
// Code vraiment faux, adresse pas validée : message habituel.
await ctx.close();
({ ctx, page } = await open('/?first=1&' + Q.slice(1)));
f2 = await toPage2(page);
await f2.locator('input[name=email]').fill('faux@exemple.fr'); await f2.locator('input[name=nickname]').fill('Flora'); await f2.locator('input[name=password]').fill('mot-de-passe-faux-1');
await f2.locator('input[name=age13]').check(); await f2.locator('button[type=submit]').click(); await page.waitForTimeout(1200);
f4 = page.locator('form[aria-label="Confirme ton adresse"]');
await f4.locator('input[name=code]').fill('111111'); await f4.locator('button[type=submit]').click(); await page.waitForTimeout(1000);
ok('code faux et adresse pas validée : « plus valable ou il est faux »', /plus valable ou il est faux/.test(await page.locator('.pkm-acc-err').innerText().catch(() => '')));
await ctx.close();

// 6. Page « Adresse validée » : le lien de l'e-mail n'ouvre plus « Créer un compte ».
const TOK = jwt('u-0', 'deja@exemple.fr');
const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };
({ ctx, page } = await open('/#access_token=' + TOK + '&expires_in=3600&refresh_token=r-u-0&token_type=bearer&type=signup', iphone));
await page.waitForURL(/adresse-validee\.html/, { timeout: 8000 }).catch(() => {});
await page.waitForTimeout(800);
ok('lien de validation : page « Adresse e-mail validée ! »', /adresse-validee\.html/.test(page.url()) && (await page.locator('h1').innerText()) === 'Adresse e-mail validée !');
ok('jetons retirés de l’adresse affichée', !/access_token/.test(page.url()));
ok('adresse du compte rappelée', /deja@exemple\.fr/.test(await page.locator('#d').innerText()));
ok('iPhone : « Retourner sur l’application » (dropicards://) en premier', await page.locator('#app').isVisible() && (await page.locator('#app').getAttribute('href')) === 'dropicards://adresse-validee');
ok('« Continuer sur le site » rend la main à l’app web (pkmgo)', /pkmgo=1/.test(await page.locator('#site').getAttribute('href')) && /access_token=/.test(await page.locator('#site').getAttribute('href')));
await page.screenshot({ path: shot('signup2-adresse-validee.png') });
await page.locator('#close').click(); await page.waitForTimeout(500);
ok('« Fermer cette page » : la page dit qu’on peut fermer l’onglet', /fermer cet onglet/.test(await page.locator('#h').innerText()));
await ctx.close();
({ ctx, page } = await open('/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'));
await page.waitForURL(/adresse-validee\.html/, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(600);
ok('lien déjà servi : « Ce lien a déjà servi ou n’est plus valable », tout est bon si l’adresse est validée', /déjà servi/.test(await page.locator('h1').innerText()) && /tout est bon/.test(await page.locator('#d').innerText()));
ok('ordinateur : pas de bouton vers l’app, « Ouvrir Dropicards »', !(await page.locator('#app').isVisible()) && (await page.locator('#site').innerText()) === 'Ouvrir Dropicards');
await page.screenshot({ path: shot('signup2-lien-expire.png') });
await ctx.close();
// Lien de mot de passe : pas redirigé.
({ ctx, page } = await open('/#access_token=' + TOK + '&refresh_token=r-u-0&type=recovery'));
await page.waitForTimeout(1500);
ok('lien d’un autre type (mot de passe) : pas envoyé sur la page « Adresse validée »', !/adresse-validee/.test(page.url()));
await ctx.close();

// 7. « Continuer sur le site » : le compte du lien est repris (profil complet → l'app), pas « Créer mon compte ».
({ ctx, page } = await open('/' + Q + '&first=1#access_token=' + TOK + '&expires_in=3600&refresh_token=r-u-0&type=signup&pkmgo=1'));
await page.waitForTimeout(3500);
ok('« Continuer sur le site » : compte repris, pas de « Créer mon compte »', !/adresse-validee/.test(page.url()) && (await page.locator('button:has-text("Créer mon compte")').count()) === 0
  && (await page.locator('form[aria-label="Connecte-toi"]').count()) === 0 && (await page.evaluate(() => !!JSON.parse(localStorage.getItem('pkm-collection-v1') || '{}').account)));
await ctx.close();

// 8. « Me connecter » de l'e-mail de sécurité (?connexion=1) : page de connexion directe.
({ ctx, page } = await open('/?connexion=1&first=1&' + Q.slice(1)));
await page.waitForSelector('form[aria-label="Connecte-toi"]', { timeout: 15000 }).catch(() => {});
ok('?connexion=1 : page de connexion directe', (await page.locator('form[aria-label="Connecte-toi"]').count()) === 1);
await ctx.close();

ok('aucune erreur JavaScript' + (errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''), errors.length === 0);
await browser.close();
console.log(res.join('\n'));
console.log('ok=' + res.filter(x => x.startsWith('✓')).length + ' ko=' + res.filter(x => x.startsWith('✗')).length);
if (res.some(x => x.startsWith('✗'))) process.exit(1);
