// Tests de la fonction « google » (index.ts) sous Node, sans réseau : un faux Google Play en mémoire et la base de test
// locale (001 à 071, tools/supabase/README.md). Jamais le vrai serveur ni le vrai Google.
//   node tools/supabase/functions/google/test.mjs        (PGPORT=5499, PGDB=t7 par défaut)
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { makeHandler, readKey, subState } from './index.ts';

const PORT = process.env.PGPORT || '5499', DB = process.env.PGDB || 't7';
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
const sql = (q, role) => execFileSync('runuser', ['-u', 'postgres', '--', 'psql', '-h', '/tmp', '-p', PORT, '-d', DB, '-tAq', '-v', 'ON_ERROR_STOP=1',
  '-c', (role ? 'set role ' + role + '; ' : '') + q], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const lit = v => v === null || v === undefined ? 'null' : typeof v === 'boolean' || typeof v === 'number' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'";
const R = String(Date.now()).slice(-9) + process.pid;
const T = n => 'jeton-google-essai.' + R + '-' + n;
const mk = tag => {
  const id = sql('insert into auth.users (email, email_confirmed_at) values (' + lit('google-' + tag + '-' + R + '@test.fr') + ', now()) returning id');
  sql("update public.profiles set age_range = '25-35', status = 'active', pseudo = " + lit('Go' + tag + R.slice(-6)) + ' where id = ' + lit(id));
  return id;
};
const A = mk('a'), B = mk('b'), tokens = { 'tok-a': { id: A }, 'tok-b': { id: B } };
const pa = u => Number(sql('select pa from public.wallets where user_id = ' + lit(u)));
const prem = u => JSON.parse(sql('select row_to_json(p)::text from public.premium p where user_id = ' + lit(u)) || 'null');
const pays = u => Number(sql('select count(*) from public.premium_payments where user_id = ' + lit(u)));

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const KEY = JSON.stringify({ type: 'service_account', client_email: 'serveur@essai.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), client_id: '1' }, null, 2);
const G = { subs: {}, pa: {}, orders: {}, voided: [], calls: [], oauth: 0, deny: 0, failConfirm: false };
const reply = (status, body) => new Response(JSON.stringify(body), { status });
async function fakeFetch(url, init = {}) {
  const u = new URL(url), h = init.headers || {}, m = init.method || 'GET';
  if (u.hostname === 'oauth2.googleapis.com') {
    G.oauth++;
    const p = new URLSearchParams(init.body), [a, b, c] = p.get('assertion').split('.'), v = createVerify('SHA256'); v.update(a + '.' + b);
    const claims = JSON.parse(Buffer.from(b, 'base64url'));
    return v.verify(publicKey, Buffer.from(c, 'base64url')) && claims.scope.endsWith('/androidpublisher') && claims.aud === 'https://oauth2.googleapis.com/token' ? reply(200, { access_token: 'acces', expires_in: 3600 }) : reply(400, { error: 'invalid_grant' });
  }
  if (u.hostname === 'androidpublisher.googleapis.com') {
    if (h.Authorization !== 'Bearer acces') return reply(401, {});
    if (G.deny) return reply(G.deny, {});
    const base = '/androidpublisher/v3/applications/fr.dropicards.app/';
    if (!u.pathname.startsWith(base)) return reply(404, {});
    const p = decodeURIComponent(u.pathname.slice(base.length)); G.calls.push(m + ' ' + p);
    let x = p.match(/^purchases\/subscriptionsv2\/tokens\/(.+)$/); if (x && m === 'GET') return G.subs[x[1]] ? reply(200, G.subs[x[1]]) : reply(404, {});
    x = p.match(/^purchases\/productsv2\/tokens\/(.+)$/); if (x && m === 'GET') return G.pa[x[1]] ? reply(200, G.pa[x[1]]) : reply(400, {});
    x = p.match(/^purchases\/subscriptions\/(.+)\/tokens\/(.+):acknowledge$/); if (x && m === 'POST') { if (G.failConfirm) return reply(500, {}); G.subs[x[2]].acknowledgementState = 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'; return new Response('', { status: 200 }); }
    x = p.match(/^purchases\/products\/(.+)\/tokens\/(.+):consume$/); if (x && m === 'POST') { if (G.failConfirm) return reply(500, {}); G.pa[x[2]].productLineItem[0].productOfferDetails.consumptionState = 'CONSUMPTION_STATE_CONSUMED'; return new Response('', { status: 200 }); }
    x = p.match(/^orders\/(.+)$/); if (x) return G.orders[x[1]] ? reply(200, { total: G.orders[x[1]] }) : reply(404, {});
    if (p === 'purchases/voidedpurchases') return u.searchParams.get('token') ? reply(200, { voidedPurchases: G.voided.slice(1) }) : reply(200, { voidedPurchases: G.voided.slice(0, 1), tokenPagination: G.voided.length > 1 ? { nextPageToken: 'p2' } : undefined });
    return reply(404, {});
  }
  if (u.pathname === '/auth/v1/user') { const t = String(h.Authorization || '').replace(/^Bearer /, ''); return tokens[t] ? reply(200, tokens[t]) : reply(401, {}); }
  if (h.Authorization !== 'Bearer service-key') return reply(401, {});
  const f = u.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/), a = JSON.parse(init.body || '{}');
  try { return new Response(sql('select to_json(public.' + f[1] + '(' + Object.keys(a).map(k => k + ' => ' + lit(a[k])).join(', ') + '))::text', 'service_role')); }
  catch (e) { return reply(400, { message: String(e.stderr || e.message) }); }
}
const ENV = { GOOGLE_PLAY_KEY: KEY, SUPABASE_URL: 'http://kong:8000', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service-key' };
const H = (over = {}) => makeHandler(k => ({ ...ENV, ...over })[k], fakeFetch);
const handle = H();
const call = async (route, body, tok, h = handle) => { const r = await h(new Request('https://api.dropicards.fr/functions/v1/google/' + route, { method: 'POST', headers: tok ? { Authorization: 'Bearer ' + tok } : {}, body: JSON.stringify(body || {}) })); return { status: r.status, j: await r.json().catch(() => null) }; };
const DAY = 86400e3, at = d => new Date(Date.now() + d * DAY).toISOString(), P = 'fr.dropicards.app.';
const EUR = c => ({ currencyCode: 'EUR', units: String(Math.floor(c / 100)), nanos: (c % 100) * 1e7 });
const sub = (o, item = {}) => ({ subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING', externalAccountIdentifiers: { obfuscatedExternalAccountId: A }, testPurchase: {},
  lineItems: [{ productId: P + 'dropipass.trimestriel', expiryTime: at(90), latestSuccessfulOrderId: 'GPA.' + R, autoRenewingPlan: { autoRenewEnabled: true, recurringPrice: EUR(2499) }, offerPhase: { basePrice: {} }, ...item }], ...o });
const pack = (n, o = {}) => ({ purchaseStateContext: { purchaseState: 'PURCHASED' }, orderId: 'GPA.pa.' + R + n, obfuscatedExternalAccountId: B, purchaseCompletionTime: at(0), productLineItem: [{ productId: P + 'pa.' + n, productOfferDetails: { quantity: 1, consumptionState: 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED' } }], ...o });
const due = () => sql("update public.google_subs set checked_at = now() - interval '2 hours' where token like 'jeton-google-essai.%'; update public.google_voided set done_at = null");

// 1. Clé.
ok('clé : JSON, base64, retours à la ligne abîmés par Coolify', [KEY, Buffer.from(KEY).toString('base64'), KEY.replace(/\\n/g, '\n')].every(k => { const r = readKey(k); return r && r.client_email.startsWith('serveur@') && /BEGIN PRIVATE KEY/.test(r.private_key); }) && readKey('n’importe quoi') === null && readKey('') === null);
let r = await call('verify', { token: T('s1'), kind: 'sub' }, 'tok-a', H({ GOOGLE_PLAY_KEY: '' }));
ok('clé absente : 503 « pas encore configurés »', r.status === 503 && /pas encore configurés/.test(r.j.error));
G.subs[T('s1')] = sub({}, { offerPhase: { freeTrial: {} }, expiryTime: at(14) });
r = await call('verify', { token: T('s1'), kind: 'sub' }, 'tok-a', H({ GOOGLE_PLAY_KEY: KEY.replace(/\\n/g, '\n') }));
ok('clé aux retours à la ligne abîmés : signe et marche vraiment', r.status === 200);
// 2. Abonnement.
ok('sans connexion : 401 ; jeton ou type illisible : 400 ; achat inconnu : 404', (await call('verify', { token: T('s1'), kind: 'sub' })).status === 401 && (await call('verify', { token: 'x', kind: 'sub' }, 'tok-a')).status === 400
  && (await call('verify', { token: T('s1') }, 'tok-a')).status === 400 && (await call('verify', { token: T('zz'), kind: 'sub' }, 'tok-a')).status === 404);
r = await call('verify', { token: T('s1'), kind: 'sub' }, 'tok-a');
ok('essai gratuit : ouvert, sans paiement, prix suivant 24,99 € ' + JSON.stringify(r.j), r.j.trial && r.j.premium && prem(A).status === 'trialing' && prem(A).store === 'google' && pays(A) === 0 && prem(A).next_cents === 2499 && prem(A).livemode === false);
ok('achat confirmé à Google (acknowledge), une seule fois', G.calls.filter(c => c === 'POST purchases/subscriptions/' + P + 'dropipass.trimestriel/tokens/' + T('s1') + ':acknowledge').length === 1);
r = await call('verify', { token: T('s1'), kind: 'sub' }, 'tok-b');
ok('achat d’un autre compte : 403', r.status === 403 && /autre compte/.test(r.j.error));
due(); G.subs[T('s1')].lineItems[0] = sub({}, { latestSuccessfulOrderId: 'GPA.' + R + '..0' }).lineItems[0];
r = await call('sync');
ok('relecture horaire : premier paiement rangé, 2XP PK offert ' + JSON.stringify(r.j), r.status === 200 && r.j.subs >= 1 && r.j.errors === 0 && prem(A).status === 'active' && pays(A) === 1 && !!prem(A).xp_gift_at);
r = await call('sync'); ok('relecture appelée en boucle : rien à refaire', r.j.subs === 0);
due(); G.subs[T('s1')].subscriptionState = 'SUBSCRIPTION_STATE_CANCELED'; G.subs[T('s1')].lineItems[0].autoRenewingPlan.autoRenewEnabled = false;
await call('sync'); ok('renouvellement arrêté : ouvert jusqu’au bout', prem(A).status === 'active' && prem(A).cancel_at_period_end === true);
due(); G.subs[T('s1')].subscriptionState = 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD';
await call('sync'); ok('paiement refusé, délai de grâce : « past_due », pas de nouveau paiement', prem(A).status === 'past_due' && pays(A) === 1);
due(); G.subs[T('s1')].subscriptionState = 'SUBSCRIPTION_STATE_EXPIRED';
await call('sync'); ok('expiré ou remboursé : DropiPass éteint', prem(A).status === 'canceled' && sql('select public._premium_on(' + lit(A) + ')') === 'f');
due(); G.calls.length = 0; await call('sync'); ok('abonnement terminé : plus relu', !G.calls.some(c => c.includes(T('s1'))));
G.subs[T('s2')] = sub({ subscriptionState: 'SUBSCRIPTION_STATE_PENDING' });
r = await call('verify', { token: T('s2'), kind: 'sub' }, 'tok-a'); ok('paiement en attente : 409, rien d’ouvert', r.status === 409 && prem(A).status === 'canceled');
ok('suspendu : past_due ; état inconnu : éteint', subState({ subscriptionState: 'SUBSCRIPTION_STATE_ON_HOLD', lineItems: [{ expiryTime: at(-1) }] }).st === 'past_due' && subState({ subscriptionState: 'AUTRE', lineItems: [] }).st === 'canceled');
// 3. Recharges de PA.
const b0 = pa(B); G.pa[T('p1')] = pack(1500); G.orders['GPA.pa.' + R + 1500] = EUR(999);
r = await call('verify', { token: T('p1'), kind: 'pa' }, 'tok-b');
ok('1re recharge : 3 000 PA, pack « consommé » chez Google, montant gardé', r.j.pa_given === 3000 && r.j.first && pa(B) === b0 + 3000 && G.pa[T('p1')].productLineItem[0].productOfferDetails.consumptionState === 'CONSUMPTION_STATE_CONSUMED' && sql('select amount_cents || currency from public.google_pa where token = ' + lit(T('p1'))) === '999eur');
r = await call('verify', { token: T('p1'), kind: 'pa' }, 'tok-b'); ok('même achat renvoyé : rien de plus', r.j.already && pa(B) === b0 + 3000);
G.pa[T('p2')] = pack(500, { obfuscatedExternalAccountId: undefined }); G.failConfirm = true;
r = await call('verify', { token: T('p2'), kind: 'pa' }, 'tok-b'); ok('confirmation à Google ratée, commande illisible : PA crédités quand même', r.status === 200 && r.j.pa_given === 500 && pa(B) === b0 + 3500);
G.failConfirm = false; r = await call('verify', { token: T('p2'), kind: 'pa' }, 'tok-b');
ok('renvoyé ensuite : confirmé, pas recrédité', r.j.already && pa(B) === b0 + 3500 && G.pa[T('p2')].productLineItem[0].productOfferDetails.consumptionState === 'CONSUMPTION_STATE_CONSUMED');
ok('même achat, autre compte : 409', (await call('verify', { token: T('p2'), kind: 'pa' }, 'tok-a')).status === 409);
G.pa[T('p3')] = pack(500, { purchaseStateContext: { purchaseState: 'PENDING' } });
ok('paiement en attente : 409, rien crédité', (await call('verify', { token: T('p3'), kind: 'pa' }, 'tok-b')).status === 409 && pa(B) === b0 + 3500);
G.voided = [{ purchaseToken: T('p1') }, { purchaseToken: T('p2') }, { purchaseToken: T('inconnu') }]; due();
r = await call('sync'); ok('remboursements (2 pages) : 3 500 PA repris', r.j.refunds === 2 && pa(B) === b0);
due(); r = await call('sync'); ok('même liste relue : rien de plus', r.j.refunds === 0 && pa(B) === b0);
// 4. Test du serveur et droits manquants.
ok('route de test : réservée au serveur, puis ok', (await call('test', {}, 'tok-a')).status === 401 && (await call('test', {}, 'service-key')).j.ok === true);
G.deny = 403; r = await call('test', {}, 'service-key'); ok('droits manquants dans la Play Console : dit clairement', r.status === 503 && /droits du compte de service/.test(r.j.error)); G.deny = 0;
ok('jeton d’accès Google gardé entre les appels', G.oauth <= 3);
sql('update public.google_voided set done_at = null');
console.log(res.join('\n'));
const bad = res.filter(x => x.startsWith('✗')).length;
console.log(bad ? bad + ' échec(s)' : 'OK : ' + res.length + ' vérifications');
process.exit(bad ? 1 : 0);
