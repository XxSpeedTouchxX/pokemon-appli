// Tests de la fonction « apple » (index.ts) sous Node, sans réseau : un faux App Store en mémoire, et la vraie base de
// test locale (PostgreSQL avec 001 à 048, voir tools/supabase/README.md). Jamais sur le vrai serveur ni le vrai Apple.
//   node tools/supabase/functions/apple/test.mjs        (PGPORT=5499, PGDB=t7 par défaut)
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, createVerify, randomUUID } from 'node:crypto';
import { makeHandler, appleToken, subState, jwsPayload } from './index.ts';

const PORT = process.env.PGPORT || '5499', DB = process.env.PGDB || 't7';
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
const sql = (q, role) => execFileSync('runuser', ['-u', 'postgres', '--', 'psql', '-h', '/tmp', '-p', PORT, '-d', DB, '-tAq', '-v', 'ON_ERROR_STOP=1',
  '-c', (role ? 'set role ' + role + '; ' : '') + q], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const lit = v => v === null || v === undefined ? 'null' : typeof v === 'boolean' || typeof v === 'number' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'";
const out = t => t === '' ? null : t === 't' ? true : t === 'f' ? false : /^[{[]/.test(t) ? JSON.parse(t) : t;
const R = String(Date.now()).slice(-8) + String(process.pid).slice(-4); // numéros de transaction uniques à chaque passage
const T = n => R + String(n).padStart(3, '0');

// Comptes de test neufs (gardés ensuite : le journal ne s'efface pas).
const mk = tag => {
  const email = 'apple-' + tag + '-' + R + '@test.fr';
  const id = sql("insert into auth.users (email, email_confirmed_at) values (" + lit(email) + ", now()) returning id");
  sql("update public.profiles set age_range = '25-35', status = 'active', pseudo = " + lit('Ap' + tag + R.slice(-5)) + " where id = " + lit(id));
  sql("update public.wallets set pa = 100 where user_id = " + lit(id));
  return id;
};
const A = mk('a'), B = mk('b');
const tokens = { 'tok-a': { id: A }, 'tok-b': { id: B } };
const pa = u => Number(sql('select pa from public.wallets where user_id = ' + lit(u)));

// ——— Faux App Store ———
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' });
const fakeJws = o => Buffer.from(JSON.stringify({ alg: 'ES256' })).toString('base64url') + '.' + Buffer.from(JSON.stringify(o)).toString('base64url') + '.sig';
const S = { tx: { Production: {}, Sandbox: {} }, subs: { Production: {}, Sandbox: {} }, calls: [], badToken: 0, prodLocked: false, allLocked: false };
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
function tokenOk(h) {
  const t = String(h.Authorization || '').replace(/^Bearer /, '').split('.');
  if (t.length !== 3) return false;
  const v = createVerify('SHA256'); v.update(t[0] + '.' + t[1]);
  const p = JSON.parse(Buffer.from(t[1], 'base64url').toString());
  return v.verify({ key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(t[2], 'base64url')) && p.aud === 'appstoreconnect-v1' && p.bid === 'fr.dropicards.app' && p.iss === 'iss-test';
}
async function fakeFetch(url, init = {}) {
  const u = new URL(url), h = init.headers || {};
  const env = u.hostname === 'api.storekit.itunes.apple.com' ? 'Production' : u.hostname === 'api.storekit-sandbox.itunes.apple.com' ? 'Sandbox' : null;
  if (env) {
    S.calls.push(env + ' ' + u.pathname);
    if (!tokenOk(h)) { S.badToken++; return reply(401, {}); }
    // App pas encore publiée (2026-12-05) : la production d'Apple refuse tout ; ou clé refusée partout.
    if (S.allLocked || (S.prodLocked && env === 'Production')) return reply(401, {});
    let m = u.pathname.match(/^\/inApps\/v1\/transactions\/(\d+)$/);
    if (m) return S.tx[env][m[1]] ? reply(200, { signedTransactionInfo: fakeJws(S.tx[env][m[1]]) }) : reply(404, { errorCode: 4040010 });
    m = u.pathname.match(/^\/inApps\/v1\/subscriptions\/(\d+)$/);
    if (m) {
      const s = S.subs[env][m[1]];
      if (!s) return reply(404, {});
      return reply(200, { data: [{ subscriptionGroupIdentifier: 'g', lastTransactions: [{ originalTransactionId: m[1], status: s.status, signedTransactionInfo: fakeJws(S.tx[env][s.last]), signedRenewalInfo: fakeJws(s.renewal) }] }] });
    }
    if (u.pathname === '/inApps/v1/notifications/test' && init.method === 'POST') return reply(200, { testNotificationToken: env + '-tok' });
    m = u.pathname.match(/^\/inApps\/v1\/notifications\/test\/(.+)$/);
    if (m) return reply(200, { signedPayload: 'x', sendAttempts: [{ attemptDate: now, sendAttemptResult: 'SUCCESS' }] });
    return reply(404, {});
  }
  if (u.pathname === '/auth/v1/user') { const t = String(h.Authorization || '').replace(/^Bearer /, ''); return tokens[t] ? reply(200, tokens[t]) : reply(401, {}); }
  if (h.Authorization !== 'Bearer service-key') return reply(401, { msg: 'not service' });
  const rpc = u.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
  if (rpc) {
    const a = JSON.parse(init.body || '{}');
    try { return new Response(JSON.stringify(out(sql('select public.' + rpc[1] + '(' + Object.keys(a).map(k => k + ' => ' + lit(a[k])).join(', ') + ')::text', 'service_role')))); }
    catch (e) { const t = String(e.stderr || e.message), m = t.match(/ERROR:\s+(.*)/); return reply(400, { code: 'P0001', message: m ? m[1].trim() : t }); }
  }
  return reply(404, {});
}
const ENV = { APPLE_ISSUER_ID: 'iss-test', APPLE_KEY_ID: 'KEY123', APPLE_PRIVATE_KEY: PEM.replace(/\n/g, '\\n'), SUPABASE_URL: 'http://kong:8000', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service-key', APPLE_TEST_WAIT_MS: '10' };
const handle = makeHandler(k => ENV[k], fakeFetch);
const call = async (route, body, tok) => {
  const r = await handle(new Request('https://api.dropicards.fr/functions/v1/apple/' + route, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) }));
  return { status: r.status, j: await r.json().catch(() => null) };
};
const now = Date.now(), DAY = 86400e3;
const txn = (id, o) => Object.assign({ transactionId: id, originalTransactionId: id, bundleId: 'fr.dropicards.app', purchaseDate: now, environment: 'Sandbox', currency: 'EUR' }, o);

// 1. Jeton de l'API : ES256 signé avec la clé .p8.
const jwt = await appleToken('iss-test', 'KEY123', PEM, 'fr.dropicards.app');
ok('jeton de l’API Apple : ES256, kid, aud appstoreconnect-v1, signature valide', tokenOk({ Authorization: 'Bearer ' + jwt }) && JSON.parse(Buffer.from(jwt.split('.')[0], 'base64url')).kid === 'KEY123');
ok('états d’abonnement : actif, grâce, nouvel essai, expiré, remboursé', subState(1, { expiresDate: now + DAY }, { autoRenewStatus: 1 }).st === 'active'
  && subState(4, { expiresDate: now - DAY }, { gracePeriodExpiresDate: now + 3 * DAY }).ends === new Date(now + 3 * DAY).toISOString()
  && subState(3, {}, null).st === 'past_due' && subState(2, {}, null).st === 'canceled' && subState(1, { revocationDate: now }, null).st === 'canceled');

// 2. Sans configuration : message clair (503).
const bare = makeHandler(k => (k.startsWith('APPLE') ? '' : ENV[k]), fakeFetch);
const r0 = await bare(new Request('https://x/functions/v1/apple/verify', { method: 'POST', headers: { Authorization: 'Bearer tok-a' }, body: JSON.stringify({ transactionId: T(1) }) }));
ok('clé Apple absente : 503 « pas encore configurés »', r0.status === 503 && /pas encore configurés/.test((await r0.json()).error));

// 3. Abonnement annuel acheté dans l'app (Sandbox : la production ne le connaît pas).
S.tx.Sandbox[T(1)] = txn(T(1), { productId: 'fr.dropicards.app.dropipass.annuel', type: 'Auto-Renewable Subscription', expiresDate: now + 365 * DAY, price: 69990, appAccountToken: A });
S.subs.Sandbox[T(1)] = { status: 1, last: T(1), renewal: { autoRenewStatus: 1 } };
ok('sans connexion : refusé (401)', (await call('verify', { transactionId: T(1) })).status === 401);
ok('numéro illisible : refusé (400)', (await call('verify', { transactionId: 'abc' }, 'tok-a')).status === 400);
let r = await call('verify', { transactionId: T(1) }, 'tok-a');
ok('achat DropiPass vérifié : ' + JSON.stringify(r.j), r.status === 200 && r.j.kind === 'sub' && r.j.premium === true && r.j.plan === 'year');
ok('production essayée d’abord, puis Sandbox', S.calls.includes('Production /inApps/v1/transactions/' + T(1)) && S.calls.includes('Sandbox /inApps/v1/transactions/' + T(1)));
const row = () => out(sql("select row_to_json(p)::text from public.premium p where user_id = " + lit(A)));
ok('ligne premium : Apple, annuel, actif, Sandbox, prix 69,99 €', row().store === 'apple' && row().plan === 'year' && row().apple_env === 'Sandbox'
  && out(sql("select amount_cents::text from public.premium_payments where invoice = " + lit('apple_' + T(1)))) === '6999');
ok('même achat renvoyé (Restaurer mes achats) : toujours ok, un seul paiement', (await call('verify', { transactionId: T(1) }, 'tok-a')).status === 200
  && out(sql("select count(*)::text from public.premium_payments where invoice = " + lit('apple_' + T(1)))) === '1');
// Achat d'un autre compte (appAccountToken différent) : refusé.
r = await call('verify', { transactionId: T(1) }, 'tok-b');
ok('achat fait avec un autre compte : refusé (403)', r.status === 403 && /autre compte/.test(r.j.error));
// Mauvaise app.
S.tx.Sandbox[T(2)] = txn(T(2), { productId: 'fr.dropicards.app.pa.500', type: 'Consumable', bundleId: 'com.autre.app', price: 4990 });
ok('achat d’une autre app : refusé (400)', (await call('verify', { transactionId: T(2) }, 'tok-b')).status === 400);
ok('achat inconnu d’Apple : 404', (await call('verify', { transactionId: T(999) }, 'tok-b')).status === 404);

// 4. Notifications : renouvellement, arrêt du renouvellement, échec de paiement, expiration.
const notif = (type, txo, sub) => call('notifications', { signedPayload: fakeJws({ notificationType: type, subtype: sub, notificationUUID: randomUUID(), data: { bundleId: 'fr.dropicards.app', environment: 'Sandbox', signedTransactionInfo: fakeJws(txo) } }) });
S.tx.Sandbox[T(3)] = txn(T(3), { originalTransactionId: T(1), productId: 'fr.dropicards.app.dropipass.annuel', type: 'Auto-Renewable Subscription', expiresDate: now + 730 * DAY, price: 69990, appAccountToken: A });
S.subs.Sandbox[T(1)] = { status: 1, last: T(3), renewal: { autoRenewStatus: 1 } };
r = await notif('DID_RENEW', S.tx.Sandbox[T(3)]);
ok('DID_RENEW : reçu, fin repoussée d’un an, 2e paiement', r.status === 200 && Math.abs(new Date(row().period_end).getTime() - (now + 730 * DAY)) < 2000
  && out(sql("select count(*)::text from public.premium_payments where invoice in (" + lit('apple_' + T(1)) + ',' + lit('apple_' + T(3)) + ')')) === '2');
S.subs.Sandbox[T(1)].renewal = { autoRenewStatus: 0 };
await notif('DID_CHANGE_RENEWAL_STATUS', S.tx.Sandbox[T(3)], 'AUTO_RENEW_DISABLED');
ok('renouvellement coupé : actif jusqu’au bout, arrêt noté', row().status === 'active' && row().cancel_at_period_end === true);
S.subs.Sandbox[T(1)] = { status: 3, last: T(3), renewal: { autoRenewStatus: 1 } };
await notif('DID_FAIL_TO_RENEW', S.tx.Sandbox[T(3)]);
ok('échec de facturation : « past_due » (Apple réessaie)', row().status === 'past_due');
S.subs.Sandbox[T(1)] = { status: 2, last: T(3), renewal: { autoRenewStatus: 0 } };
await notif('EXPIRED', S.tx.Sandbox[T(3)], 'VOLUNTARY');
ok('expiration : DropiPass éteint', row().status === 'canceled' && sql("select public._premium_on(" + lit(A) + ")::text") === 'false');
// Message forgé : l'état vient d'Apple, pas du message.
S.subs.Sandbox[T(1)] = { status: 2, last: T(3), renewal: { autoRenewStatus: 0 } };
await call('notifications', { signedPayload: fakeJws({ notificationType: 'SUBSCRIBED', notificationUUID: randomUUID(), data: { environment: 'Sandbox', signedTransactionInfo: fakeJws(Object.assign({}, S.tx.Sandbox[T(3)], { expiresDate: now + 9999 * DAY })) } }) });
ok('notification forgée (fin dans 27 ans) : rien ne change, Apple dit expiré', row().status === 'canceled');
const nid = randomUUID();
const one = () => call('notifications', { signedPayload: fakeJws({ notificationType: 'DID_RENEW', notificationUUID: nid, data: { environment: 'Sandbox', signedTransactionInfo: fakeJws(S.tx.Sandbox[T(3)]) } }) });
await one(); await one();
ok('notification reçue deux fois : journal une seule fois', out(sql("select count(*)::text from public.apple_notifications where id = " + lit(nid))) === '1');
ok('notification illisible : 400', (await call('notifications', { signedPayload: 'nimporte' })).status === 400);

// 5. Recharges de PA (production) : 1re doublée, double envoi, remboursement.
S.tx.Production[T(10)] = txn(T(10), { productId: 'fr.dropicards.app.pa.1500', type: 'Consumable', price: 9990, environment: 'Production', appAccountToken: B });
const before = pa(B);
r = await call('verify', { transactionId: T(10) }, 'tok-b');
ok('1re recharge (1 500 PA) : 3 000 PA crédités', r.status === 200 && r.j.kind === 'pa' && r.j.pa_given === 3000 && r.j.first === true && pa(B) === before + 3000);
r = await call('verify', { transactionId: T(10) }, 'tok-b');
ok('même achat envoyé deux fois : rien de plus', r.status === 200 && r.j.already === true && pa(B) === before + 3000);
S.tx.Production[T(11)] = txn(T(11), { productId: 'fr.dropicards.app.pa.500', type: 'Consumable', price: 4990, environment: 'Production' }); // sans appAccountToken : compte du joueur connecté
r = await call('verify', { transactionId: T(11) }, 'tok-b');
ok('2e recharge (500 PA) : pas doublée', r.j.pa_given === 500 && pa(B) === before + 3500);
S.tx.Production[T(11)].revocationDate = now;
r = await call('notifications', { signedPayload: fakeJws({ notificationType: 'REFUND', notificationUUID: randomUUID(), data: { environment: 'Production', signedTransactionInfo: fakeJws(S.tx.Production[T(11)]) } }) });
ok('REFUND : 500 PA repris', r.status === 200 && pa(B) === before + 3000);
await call('notifications', { signedPayload: fakeJws({ notificationType: 'REFUND', notificationUUID: randomUUID(), data: { environment: 'Production', signedTransactionInfo: fakeJws(S.tx.Production[T(11)]) } }) });
ok('REFUND reçu deux fois : repris une seule fois', pa(B) === before + 3000);
// Remboursement forgé : Apple ne montre aucun remboursement, rien n'est repris.
await call('notifications', { signedPayload: fakeJws({ notificationType: 'REFUND', notificationUUID: randomUUID(), data: { environment: 'Production', signedTransactionInfo: fakeJws(Object.assign({}, S.tx.Production[T(10)], { revocationDate: now })) } }) });
ok('REFUND forgé sur un achat non remboursé : rien repris', pa(B) === before + 3000);
ok('jeton de l’API toujours valide (aucun refus 401)', S.badToken === 0);
// Notification de test (2026-12-04) : réservée à la clé service_role ; production et Sandbox ; état « SUCCESS » relu.
ok('notification de test sans la clé du serveur : refusée (401)', (await call('test', {}, 'tok-a')).status === 401);
r = await call('test', {}, 'service-key');
ok('notification de test : demandée en production et Sandbox, envoi « SUCCESS » (' + JSON.stringify(r.j) + ')', r.status === 200 && r.j.Production && r.j.Production.envoi === 'SUCCESS' && r.j.Sandbox && r.j.Sandbox.envoi === 'SUCCESS'
  && S.calls.includes('Production /inApps/v1/notifications/test') && S.calls.includes('Sandbox /inApps/v1/notifications/test/Sandbox-tok'));
// App pas encore publiée (2026-12-05, porteur) : la production répond 401 à tout ; la Sandbox (TestFlight) marche quand même.
S.prodLocked = true;
r = await call('test', {}, 'service-key');
ok('app pas publiée : test en Sandbox « SUCCESS », production notée « normal » (' + JSON.stringify(r.j) + ')', r.status === 200 && r.j.Sandbox && r.j.Sandbox.envoi === 'SUCCESS'
  && r.j.Production && /401 \(normal/.test(r.j.Production.error));
S.tx.Sandbox[T(90)] = txn(T(90), { productId: 'fr.dropicards.app.pa.500', type: 'Consumable', price: 4990 });
const pa90 = pa(A);
r = await call('verify', { transactionId: T(90) }, 'tok-a');
ok('app pas publiée : achat TestFlight (Sandbox) vérifié malgré le 401 de la production (' + r.status + ')', r.status === 200 && pa(A) > pa90);
S.allLocked = true;
r = await call('test', {}, 'service-key');
ok('clé refusée partout : la Sandbox le dit (' + JSON.stringify(r.j) + ')', r.status === 200 && /Clé Apple refusée/.test(r.j.Sandbox.error || ''));
S.tx.Sandbox[T(91)] = txn(T(91), { productId: 'fr.dropicards.app.pa.500', type: 'Consumable', price: 4990 });
r = await call('verify', { transactionId: T(91) }, 'tok-a');
ok('clé refusée partout : achat refusé avec « Clé Apple refusée » (' + r.status + ')', r.status === 503 && /Clé Apple refusée/.test(r.j.error || ''));
S.prodLocked = false; S.allLocked = false;
r = await call('notifications', { signedPayload: fakeJws({ notificationType: 'TEST', notificationUUID: randomUUID(), data: { bundleId: 'fr.dropicards.app', environment: 'Sandbox' } }) });
ok('notification TEST d’Apple : reçue et notée au journal', r.status === 200 && out(sql("select count(*)::text from public.apple_notifications where type = 'TEST'")) !== '0');
ok('lecture d’un JWS', jwsPayload(fakeJws({ a: 1 })).a === 1 && jwsPayload('x') === null);

// Essai gratuit (061) : 14 jours à 0 €, puis premier paiement.
if (sql("select to_regprocedure('public.trial_reminders_claim(integer)') is not null") === 't') {
  const C = mk('c'); tokens['tok-c'] = { id: C };
  const prem = () => out(sql('select row_to_json(p)::text from public.premium p where user_id = ' + lit(C)));
  const pays = () => sql('select count(*) from public.premium_payments where user_id = ' + lit(C));
  const sub = { productId: 'fr.dropicards.app.dropipass.annuel', type: 'Auto-Renewable Subscription', appAccountToken: C };
  S.tx.Sandbox[T(200)] = txn(T(200), { ...sub, expiresDate: now + 14 * DAY, price: 0, offerType: 1, offerDiscountType: 'FREE_TRIAL' });
  S.subs.Sandbox[T(200)] = { status: 1, last: T(200), renewal: { autoRenewStatus: 1, renewalPrice: 69990, currency: 'EUR' } };
  const v = await call('verify', { transactionId: T(200) }, 'tok-c');
  ok('essai gratuit : DropiPass ouvert, « trial »', v.status === 200 && v.j.premium === true && v.j.trial === true && prem().status === 'trialing');
  ok('essai gratuit : ni paiement, ni 2XP PK, prix suivant 69,99 €', pays() === '0' && prem().xp_gift_at === null && prem().next_cents === 6999 && prem().next_currency === 'eur');
  S.subs.Sandbox[T(200)].renewal.autoRenewStatus = 0;
  await notif('DID_CHANGE_RENEWAL_STATUS', S.tx.Sandbox[T(200)], 'AUTO_RENEW_DISABLED');
  ok('essai arrêté : ouvert jusqu’au bout, arrêt noté', prem().status === 'trialing' && prem().cancel_at_period_end === true);
  S.tx.Sandbox[T(201)] = txn(T(201), { ...sub, originalTransactionId: T(200), expiresDate: now + 379 * DAY, price: 69990 });
  S.subs.Sandbox[T(200)] = { status: 1, last: T(201), renewal: { autoRenewStatus: 1 } };
  await notif('DID_RENEW', S.tx.Sandbox[T(201)]);
  ok('fin de l’essai : premier paiement rangé, 2XP PK offert', prem().status === 'active' && pays() === '1' && prem().xp_gift_at !== null);
}
console.log(res.join('\n'));
const bad = res.filter(x => x.startsWith('✗')).length;
console.log(bad ? bad + ' échec(s)' : 'OK : ' + res.length + ' vérifications');
process.exit(bad ? 1 : 0);
