// Fonction « apple » du serveur Supabase de Dropicards (2026-12-04, porteur : « tous les paiements de l'app iPhone
// passent par les achats intégrés Apple (StoreKit) » ; option A : Stripe reste pour le site web). Guide : docs/50.
// Elle tourne dans le service « Edge Functions » de Supabase (Coolify), à l'adresse
//   https://api.dropicards.fr/functions/v1/apple/…
// Deux chemins :
//   POST /apple/verify         (joueur connecté) { transactionId } : achat fait dans l'app iPhone (ou « Restaurer mes
//                              achats »). La transaction est relue chez Apple (App Store Server API), jamais crue sur
//                              parole : bon bundle, produit connu, achat fait pour ce compte (appAccountToken). Puis le
//                              DropiPass est activé, ou les PA sont crédités (une seule fois par transaction). L'app ne
//                              termine l'achat (finish) qu'après la réponse « ok » de ce chemin.
//   POST /apple/notifications  (Apple seulement) : App Store Server Notifications V2 (renouvellement, expiration,
//                              remboursement, échec de facturation, délai de grâce, arrêt du renouvellement…). L'adresse
//                              à coller dans App Store Connect est https://api.dropicards.fr/functions/v1/apple/notifications.
//                              Le message n'est jamais cru tel quel : seul son numéro de transaction sert, et la
//                              transaction (et l'état de l'abonnement) sont relus chez Apple avec notre clé. Un faux
//                              message ne peut donc rien changer d'autre que remettre à jour un état exact.
// Sandbox et production : chaque appel essaie l'App Store de production, puis le bac à sable (Sandbox) si Apple ne
// connaît pas la transaction (les achats de test de TestFlight et des comptes Sandbox y sont).
// Les secrets restent dans les variables du serveur (Coolify), jamais dans le dépôt ni dans l'app :
//   APPLE_ISSUER_ID     identifiant de l'émetteur (App Store Connect › Utilisateurs et accès › Intégrations)
//   APPLE_KEY_ID        identifiant de la clé « In-App Purchase »
//   APPLE_PRIVATE_KEY   contenu du fichier .p8 de cette clé (-----BEGIN PRIVATE KEY----- … ; les « \n » sont acceptés)
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY : déjà fournis par Supabase au service.
// Facultatif : APPLE_BUNDLE_ID (fr.dropicards.app par défaut), APPLE_ENV (« Production », « Sandbox » ou vide pour les
// deux, dans cet ordre).
// Aucune bibliothèque : le jeton de l'API (JWT ES256) est signé avec WebCrypto.
// Le même fichier est testé sous Node (tools/supabase/functions/apple/test.mjs) avec un faux Apple et la base locale.

const HOSTS: Record<string, string> = { Production: 'https://api.storekit.itunes.apple.com', Sandbox: 'https://api.storekit-sandbox.itunes.apple.com' };
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
const fail = (status, msg) => json(status, { error: msg });
const TX = /^[0-9]{1,30}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const b64u = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uText = (t: string) => b64u(new TextEncoder().encode(t));
function fromB64u(s: string): string {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}
// Partie centrale d'un JWS (signedTransactionInfo, signedRenewalInfo, signedPayload) : lue sans vérifier la signature.
// N'est utilisée que sur des réponses de l'API d'Apple (TLS, notre clé) ou pour trouver le numéro de transaction d'une
// notification, aussitôt relue chez Apple.
export function jwsPayload(jws: string): Record<string, any> | null {
  const p = String(jws || '').split('.');
  if (p.length !== 3) return null;
  try { return JSON.parse(fromB64u(p[1])); } catch (e) { return null; }
}
function pemBody(pem: string): Uint8Array {
  const t = String(pem || '').replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const bin = atob(t);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}
// Jeton de l'App Store Server API : ES256, valable 20 minutes.
export async function appleToken(issuer: string, keyId: string, pem: string, bundle: string, nowS = Math.floor(Date.now() / 1000)) {
  const key = await crypto.subtle.importKey('pkcs8', pemBody(pem), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64uText(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
  const body = b64uText(JSON.stringify({ iss: issuer, iat: nowS, exp: nowS + 1200, aud: 'appstoreconnect-v1', bid: bundle }));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(head + '.' + body)));
  return head + '.' + body + '.' + b64u(sig);
}
const isTrial = (tx: Record<string, any> | null) => !!tx && (tx.offerDiscountType === 'FREE_TRIAL' || (Number(tx.offerType) === 1 && Number(tx.price) === 0));
// État d'un abonnement chez Apple (status 1 actif, 2 expiré, 3 nouvel essai de prélèvement, 4 délai de grâce,
// 5 remboursé ou retiré) → état rangé dans la base, fin des avantages, renouvellement automatique.
export function subState(status: number, tx: Record<string, any>, renewal: Record<string, any> | null) {
  const exp = tx && tx.expiresDate ? new Date(Number(tx.expiresDate)).toISOString() : null;
  const auto = renewal ? Number(renewal.autoRenewStatus) === 1 : true;
  if (tx && tx.revocationDate) return { st: 'canceled', ends: new Date(Number(tx.revocationDate)).toISOString(), auto: false };
  // Essai gratuit (offre de lancement à 0 €, 061) : tout est ouvert, mais ce n'est pas encore un paiement.
  if (status === 1) return { st: isTrial(tx) ? 'trialing' : 'active', ends: exp, auto };
  if (status === 4) return { st: 'active', ends: renewal && renewal.gracePeriodExpiresDate ? new Date(Number(renewal.gracePeriodExpiresDate)).toISOString() : exp, auto };
  if (status === 3) return { st: 'past_due', ends: exp, auto };
  // Expiré ou retiré : la fin des avantages ne peut pas être dans le futur.
  const nowIso = new Date().toISOString();
  return { st: 'canceled', ends: exp && exp < nowIso ? exp : nowIso, auto: false };
}

export function makeHandler(env, fetchImpl = fetch) {
  const E = k => (env(k) || '').trim();
  const SB = E('SUPABASE_URL').replace(/\/+$/, '');
  const BUNDLE = E('APPLE_BUNDLE_ID') || 'fr.dropicards.app';
  const ENVS = E('APPLE_ENV') === 'Sandbox' ? ['Sandbox'] : E('APPLE_ENV') === 'Production' ? ['Production'] : ['Production', 'Sandbox'];
  let tok = { v: '', at: 0 };

  async function token() {
    const iss = E('APPLE_ISSUER_ID'), kid = E('APPLE_KEY_ID'), pem = env('APPLE_PRIVATE_KEY') || '';
    if (!iss || !kid || !pem) throw Object.assign(new Error('Les achats Apple ne sont pas encore configurés sur le serveur.'), { status: 503 });
    const now = Math.floor(Date.now() / 1000);
    if (!tok.v || now - tok.at > 900) tok = { v: await appleToken(iss, kid, pem, BUNDLE, now), at: now };
    return tok.v;
  }
  // GET sur l'API d'Apple, production puis Sandbox. Renvoie { env, j } ou null si aucun ne connaît la ressource.
  // 2026-12-05 (porteur) : tant qu'aucune version de l'app n'est en ligne, la production d'Apple répond 401 à tous les
  // appels ; un 401 sur un environnement passe donc au suivant (Sandbox : achats TestFlight), et la clé n'est déclarée
  // refusée que si tous les environnements essayés l'ont refusée.
  async function apple(path: string, only?: string) {
    let refused = 0;
    const list = only ? [only] : ENVS;
    for (const ev of list) {
      const res = await fetchImpl(HOSTS[ev] + path, { headers: { Authorization: 'Bearer ' + await token() } });
      if (res.status === 404) continue;
      if (res.status === 401) { refused++; console.error('Apple', ev, path, 401); continue; }
      if (!res.ok) { console.error('Apple', ev, path, res.status); throw Object.assign(new Error('Apple ne répond pas comme prévu. Réessaie dans un instant.'), { status: 502 }); }
      return { env: ev, j: await res.json() };
    }
    if (refused && refused === list.length) { tok = { v: '', at: 0 }; throw Object.assign(new Error('Clé Apple refusée : vérifie APPLE_ISSUER_ID, APPLE_KEY_ID et APPLE_PRIVATE_KEY.'), { status: 503 }); }
    return null;
  }
  async function rpc(name, args) {
    const k = E('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetchImpl(SB + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    const txt = await res.text();
    if (!res.ok) {
      console.error('rpc', name, res.status, txt);
      if (/function .* does not exist|Could not find the function/i.test(txt)) throw Object.assign(new Error('Les achats Apple ne sont pas encore installés sur le serveur (048).'), { status: 503 });
      throw Object.assign(new Error('Base de données indisponible.'), { status: 500 });
    }
    return txt ? JSON.parse(txt) : null;
  }
  async function userOf(req) {
    const auth = req.headers.get('authorization') || '';
    if (!/^Bearer\s+\S+$/.test(auth)) return null;
    const res = await fetchImpl(SB + '/auth/v1/user', { headers: { apikey: E('SUPABASE_ANON_KEY'), Authorization: auth } });
    if (!res.ok) return null;
    const u = await res.json().catch(() => null);
    return u && u.id ? u : null;
  }
  const cents = (t: Record<string, any>) => (Number.isFinite(Number(t.price)) ? Math.round(Number(t.price) / 10) : null); // Apple : prix × 1000

  // Une transaction relue chez Apple → base. uid : joueur connecté (verify) ou null (notification).
  async function apply(txId: string, uid: string | null, only?: string) {
    const got = await apple('/inApps/v1/transactions/' + txId, only);
    if (!got) return { ok: false, status: 404, msg: 'Apple ne connaît pas cet achat.' };
    const t = jwsPayload(got.j.signedTransactionInfo);
    if (!t || String(t.transactionId) !== txId) return { ok: false, status: 502, msg: 'Réponse d’Apple illisible.' };
    if (t.bundleId !== BUNDLE) return { ok: false, status: 400, msg: 'Cet achat ne vient pas de l’app Dropicards.' };
    const tokenUid = t.appAccountToken && UUID.test(String(t.appAccountToken)) ? String(t.appAccountToken).toLowerCase() : null;
    if (uid && tokenUid && tokenUid !== uid.toLowerCase()) return { ok: false, status: 403, msg: 'Cet achat a été fait avec un autre compte Dropicards.' };
    const who = uid || tokenUid;
    const env = got.env;
    if (t.type === 'Consumable') {
      if (t.revocationDate) {
        const r = await rpc('apple_pa_revoke', { tx: txId });
        return { ok: true, kind: 'pa', revoked: true, user_id: r && r.user_id };
      }
      if (!who) return { ok: false, status: 400, msg: 'Achat sans compte Dropicards.' };
      const r = await rpc('apple_pa_credit', { uid: who, tx: txId, product: t.productId, env, price_cents: cents(t), cur: t.currency || null,
        paid: t.purchaseDate ? new Date(Number(t.purchaseDate)).toISOString() : null });
      if (!r || !r.ok) return { ok: false, status: 400, msg: r && r.msg === 'produit inconnu' ? 'Produit inconnu.' : 'Achat non crédité : écris-nous à contact@dropicards.fr.' };
      return { ok: true, kind: 'pa', pa_given: r.pa_given, first: !!r.first, already: !!r.already, user_id: r.user_id };
    }
    if (t.type !== 'Auto-Renewable Subscription') return { ok: false, status: 400, msg: 'Type d’achat inconnu.' };
    // Abonnement : son état actuel (renouvellement, grâce, arrêt) chez Apple, sur la dernière transaction.
    const otx = String(t.originalTransactionId);
    const st = await apple('/inApps/v1/subscriptions/' + otx, env);
    let last = t, renewal = null, status = t.expiresDate && Number(t.expiresDate) > Date.now() ? 1 : 2;
    const groups = st && st.j && st.j.data || [];
    for (const g of groups) for (const it of g.lastTransactions || []) {
      if (String(it.originalTransactionId) !== otx) continue;
      const lt = jwsPayload(it.signedTransactionInfo);
      if (lt) last = lt;
      renewal = jwsPayload(it.signedRenewalInfo);
      status = Number(it.status);
    }
    const s = subState(status, last, renewal);
    const args: Record<string, unknown> = { uid: who, otx, tx: String(last.transactionId || txId), product: last.productId || t.productId, env, st: s.st,
      ends_at: s.ends, auto_renew: s.auto, price_cents: cents(last), cur: last.currency || null,
      paid: last.purchaseDate ? new Date(Number(last.purchaseDate)).toISOString() : null };
    // Prix du premier paiement après l'essai (e-mail de rappel) : seulement pendant un essai, donc jamais avant 061.
    if (s.st === 'trialing' && renewal && Number(renewal.renewalPrice) > 0) {
      args.next_price = Math.round(Number(renewal.renewalPrice) / 10);
      args.next_cur = renewal.currency || last.currency || null;
    }
    const r = await rpc('apple_sub_apply', args);
    if (!r || !r.ok) {
      if (r && r.other) return { ok: false, status: 409, msg: 'Cet abonnement Apple est déjà lié à un autre compte Dropicards.' };
      return { ok: false, status: r && r.msg === 'compte introuvable' ? 404 : 400, msg: 'Abonnement non enregistré : écris-nous à contact@dropicards.fr.' };
    }
    return { ok: true, kind: 'sub', premium: !!r.premium, plan: r.plan, trial: !!r.trial, user_id: r.user_id };
  }

  async function verify(req) {
    const u = await userOf(req);
    if (!u) return fail(401, 'Connecte-toi à ton compte Dropicards.');
    const b = await req.json().catch(() => ({}));
    const id = String(b && b.transactionId || '');
    if (!TX.test(id)) return fail(400, 'Achat illisible.');
    const r = await apply(id, String(u.id));
    if (!r.ok) return fail(r.status || 400, r.msg);
    const { user_id, ...rest } = r;
    return json(200, rest);
  }

  async function notifications(req) {
    const b = await req.json().catch(() => null);
    const n = b && jwsPayload(b.signedPayload);
    if (!n || !n.notificationUUID || !UUID.test(String(n.notificationUUID))) return fail(400, 'Notification illisible.');
    const d = n.data || {};
    if (d.bundleId && d.bundleId !== BUNDLE) return json(200, { ignored: 'bundle' });
    const t = jwsPayload(d.signedTransactionInfo);
    const env = d.environment === 'Sandbox' ? 'Sandbox' : d.environment === 'Production' ? 'Production' : undefined;
    let uid = null;
    if (t && TX.test(String(t.transactionId))) {
      const r = await apply(String(t.transactionId), null, env);
      uid = r && r.user_id || null;
      if (!r.ok && r.status === 404 && r.msg === 'Apple ne connaît pas cet achat.') return json(200, { ignored: 'inconnu' });
    }
    await rpc('apple_log_notification', { nid: String(n.notificationUUID), ntype: String(n.notificationType || ''), nsub: n.subtype ? String(n.subtype) : null,
      nenv: env || null, tx: t ? String(t.transactionId) : null, uid });
    return json(200, { received: true });
  }

  // Notification de test (2026-12-04, porteur : App Store Connect n'a pas de bouton de test). Réservée au serveur :
  // la clé « service_role » de Supabase est demandée (script tools/supabase/functions/test-apple.sh, terminal de Coolify).
  // Apple envoie alors une notification « TEST » à l'adresse réglée pour chaque environnement ; l'état de l'envoi est relu
  // quelques secondes plus tard (« SUCCESS » = le serveur l'a reçue).
  async function testNotif(req) {
    const k = E('SUPABASE_SERVICE_ROLE_KEY');
    if (!k || (req.headers.get('authorization') || '') !== 'Bearer ' + k) return fail(401, 'Réservé au serveur.');
    const out: Record<string, any> = {};
    for (const ev of ENVS) {
      const r = await fetchImpl(HOSTS[ev] + '/inApps/v1/notifications/test', { method: 'POST', headers: { Authorization: 'Bearer ' + await token() } });
      // Chaque environnement à part : la production refuse (401) tant que l'app n'est pas publiée, la Sandbox est testée quand même.
      if (r.status === 401) { out[ev] = { error: ev === 'Production' ? 'Apple a répondu 401 (normal tant qu’aucune version de l’app n’est en ligne)' : 'Clé Apple refusée (401) : vérifie APPLE_ISSUER_ID, APPLE_KEY_ID et APPLE_PRIVATE_KEY' }; continue; }
      const j = await r.json().catch(() => ({}));
      out[ev] = r.ok && j.testNotificationToken ? { token: String(j.testNotificationToken) } : { error: 'Apple a répondu ' + r.status };
    }
    await new Promise(res => setTimeout(res, Number(E('APPLE_TEST_WAIT_MS') || 6000)));
    for (const ev of Object.keys(out)) {
      if (!out[ev].token) continue;
      const g = await apple('/inApps/v1/notifications/test/' + encodeURIComponent(out[ev].token), ev).catch(() => null);
      const at = g && g.j && Array.isArray(g.j.sendAttempts) ? g.j.sendAttempts : [];
      out[ev].envoi = at.length ? String(at[at.length - 1].sendAttemptResult || '') : 'pas encore envoyée';
    }
    return json(200, { ok: true, ...out });
  }

  return async function handle(req) {
    const path = new URL(req.url).pathname.replace(/\/+$/, '');
    const route = path.slice(path.lastIndexOf('/') + 1);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'POST') return fail(405, 'Méthode non permise');
    try {
      if (route === 'verify') return await verify(req);
      if (route === 'notifications') return await notifications(req);
      if (route === 'test') return await testNotif(req);
      return fail(404, 'Chemin inconnu');
    } catch (e) {
      console.error(route, e && e.message);
      return fail(e && e.status || 500, e && e.status ? e.message : 'Erreur du serveur. Réessaie dans un instant.');
    }
  };
}

// Dans Supabase (Deno) : la fonction démarre. Sous Node (tests) : rien ne démarre, makeHandler est importé.
if (typeof Deno !== 'undefined') Deno.serve(makeHandler(k => Deno.env.get(k)));
