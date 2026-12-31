// Fonction « google » du serveur Supabase de Dropicards (2026-12-31, porteur : « que tout soit similaire à ce qui se passe
// sur Apple, mais sur Android »). Achats Google Play de l'app Android : DropiPass et recharges de PA. Guide : docs/60.
// Adresse : https://api.dropicards.fr/functions/v1/google/…
//   POST /google/verify  (joueur connecté) { token, kind: 'sub' | 'pa' } : achat fait dans l'app Android (ou « Restaurer mes
//                        achats »). L'achat est relu chez Google (Google Play Developer API), jamais cru sur parole : bonne
//                        app, produit connu, payé, fait pour ce compte. Puis le DropiPass est activé, ou les PA sont crédités
//                        (une seule fois), et seulement alors l'achat est confirmé à Google (« acknowledge » pour un
//                        abonnement, « consume » pour des PA). Sans confirmation sous 3 jours, Google rembourse le joueur.
//   POST /google/sync    appelée toutes les heures par la base (071) : abonnements en cours relus (renouvellement, arrêt,
//                        échec de paiement, fin, remboursement) et recharges remboursées reprises. Sans risque si quelqu'un
//                        d'autre l'appelle : la base ne donne chaque abonnement qu'une fois par heure.
//   POST /google/test    réservée au serveur (clé service_role) : la clé Google marche-t-elle ? (install-google.sh)
// Pas de messages « temps réel » de Google (Pub/Sub) : la relecture horaire suffit et évite un réglage de plus.
// Secret, dans les variables du serveur (Coolify), jamais dans le dépôt ni dans l'app :
//   GOOGLE_PLAY_KEY      contenu entier du fichier .json de la clé du compte de service (ou ce contenu en base64)
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY : déjà fournis par Supabase.
// Facultatif : GOOGLE_PACKAGE (fr.dropicards.app par défaut).
// Aucune bibliothèque ; testé sous Node avec un faux Google et la base locale (test.mjs).

const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/';
const OAUTH = 'https://oauth2.googleapis.com/token';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
const fail = (status, msg) => json(status, { error: msg });
const TOKEN = /^[A-Za-z0-9._:-]{20,1500}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const err = (status, msg) => Object.assign(new Error(msg), { status });

const b64u = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uText = (t: string) => b64u(new TextEncoder().encode(t));
// Clé collée dans Coolify : texte JSON (retours à la ligne abîmés acceptés) ou base64.
export function readKey(raw: string): { client_email: string; private_key: string } | null {
  let t = String(raw || '').trim();
  if (!t) return null;
  if (t[0] !== '{') { try { t = atob(t.replace(/\s+/g, '')); } catch (e) { return null; } }
  for (const v of [t, t.replace(/\r?\n/g, '\\n').replace(/^\{(\\n|\s)*/, '{').replace(/,(\\n|\s)*"/g, ',"').replace(/(\\n|\s)*\}$/, '}')]) {
    try { const k = JSON.parse(v); if (k && k.client_email && k.private_key) return k; } catch (e) { /* essai suivant */ }
  }
  return null;
}
export async function googleJwt(email: string, pem: string, nowS = Math.floor(Date.now() / 1000)) {
  const bin = atob(pem.replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''));
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(bin, c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const t = b64uText(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64uText(JSON.stringify({ iss: email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: OAUTH, iat: nowS, exp: nowS + 3600 }));
  return t + '.' + b64u(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(t))));
}
const money = m => (m && m.currencyCode ? { cents: Math.round(Number(m.units || 0) * 100 + Number(m.nanos || 0) / 1e7), cur: String(m.currencyCode) } : null);
// État Google → état rangé dans la base. null : pas encore payé.
export function subState(s: Record<string, any>) {
  const it = (s.lineItems || [])[0] || {}, ends = it.expiryTime || null, nowIso = new Date().toISOString();
  const auto = !!(it.autoRenewingPlan && it.autoRenewingPlan.autoRenewEnabled), trial = !!(it.offerPhase && it.offerPhase.freeTrial);
  const over = { st: 'canceled', ends: ends && Date.parse(ends) < Date.now() ? ends : nowIso, auto: false };
  switch (s.subscriptionState) {
    case 'SUBSCRIPTION_STATE_ACTIVE': return { st: trial ? 'trialing' : 'active', ends, auto };
    // Renouvellement arrêté : tout reste ouvert jusqu'à la fin de la période.
    case 'SUBSCRIPTION_STATE_CANCELED': return ends && Date.parse(ends) > Date.now() ? { st: trial ? 'trialing' : 'active', ends, auto: false } : over;
    // Paiement refusé : Google réessaie (délai de grâce : encore ouvert ; suspension ou pause : la fin est déjà passée).
    case 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD': case 'SUBSCRIPTION_STATE_ON_HOLD': case 'SUBSCRIPTION_STATE_PAUSED': return { st: 'past_due', ends, auto };
    case 'SUBSCRIPTION_STATE_PENDING': return null;
    default: return over;
  }
}

export function makeHandler(env, fetchImpl = fetch) {
  const E = k => (env(k) || '').trim();
  const SB = E('SUPABASE_URL').replace(/\/+$/, '');
  const APP = API + encodeURIComponent(E('GOOGLE_PACKAGE') || 'fr.dropicards.app') + '/';
  let tok = { v: '', until: 0 };

  async function access() {
    if (tok.v && Date.now() < tok.until) return tok.v;
    if (!E('GOOGLE_PLAY_KEY')) throw err(503, 'Les achats Google Play ne sont pas encore configurés sur le serveur.');
    const k = readKey(E('GOOGLE_PLAY_KEY'));
    if (!k) throw err(503, 'Clé Google illisible : recolle tout le fichier .json dans GOOGLE_PLAY_KEY.');
    const jwt = await googleJwt(k.client_email, k.private_key).catch(() => { throw err(503, 'Clé Google illisible : recolle tout le fichier .json dans GOOGLE_PLAY_KEY.'); });
    const res = await fetchImpl(OAUTH, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + jwt });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || !j.access_token) { console.error('Google jeton', res.status, j && j.error); throw err(503, 'Clé Google refusée : crée une nouvelle clé et recolle-la dans GOOGLE_PLAY_KEY.'); }
    tok = { v: j.access_token, until: Date.now() + (Number(j.expires_in || 3600) - 300) * 1000 };
    return tok.v;
  }
  // Appel de l'API de Google. null : achat inconnu (400 jeton invalide, 404, 410 trop ancien).
  async function google(path: string, post = false) {
    const res = await fetchImpl(APP + path, { method: post ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + await access(), ...(post ? { 'Content-Type': 'application/json' } : {}) }, ...(post ? { body: '{}' } : {}) });
    if (!post && [400, 404, 410].includes(res.status)) return null;
    if (!res.ok) {
      console.error('Google', res.status, path.replace(/tokens\/[^:]+/, 'tokens/…'), (await res.text().catch(() => '')).slice(0, 300));
      if (res.status === 401) tok = { v: '', until: 0 };
      if (res.status === 401 || res.status === 403) throw err(503, 'Google refuse l’accès : vérifie les droits du compte de service dans la Play Console (docs/60).');
      throw err(502, 'Google ne répond pas comme prévu. Réessaie dans un instant.');
    }
    const t = await res.text();
    return t ? JSON.parse(t) : {};
  }
  async function rpc(name, args) {
    const k = E('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetchImpl(SB + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    const txt = await res.text();
    if (!res.ok) {
      console.error('rpc', name, res.status, txt);
      if (/function .* does not exist|Could not find the function/i.test(txt)) throw err(503, 'Les achats Google Play ne sont pas encore installés sur le serveur (071).');
      throw err(500, 'Base de données indisponible.');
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
  // Compte noté par l'app au moment de l'achat ; refusé si ce n'est pas celui du joueur connecté.
  const owner = (uid, noted) => {
    const n = noted && UUID.test(String(noted)) ? String(noted).toLowerCase() : null;
    if (uid && n && n !== uid.toLowerCase()) throw err(403, 'Cet achat a été fait avec un autre compte Dropicards.');
    return uid || n;
  };
  // Confirmation à Google : en cas d'échec l'achat reste ouvert et l'app le renvoie à la prochaine ouverture.
  const confirm = path => google(path, true).catch(e => console.error('confirmation Google', e && e.message));

  async function applySub(token: string, uid: string | null) {
    const s = await google('purchases/subscriptionsv2/tokens/' + encodeURIComponent(token));
    if (!s) throw err(404, 'Google ne connaît pas cet achat.');
    const it = (s.lineItems || [])[0];
    if (!it || !it.productId) throw err(502, 'Réponse de Google illisible.');
    const st = subState(s);
    if (!st) throw err(409, 'Paiement en attente chez Google. Le DropiPass s’ouvrira dès qu’il sera accepté.');
    const who = owner(uid, s.externalAccountIdentifiers && s.externalAccountIdentifiers.obfuscatedExternalAccountId);
    const price = money(it.autoRenewingPlan && it.autoRenewingPlan.recurringPrice);
    const r = await rpc('google_sub_apply', { uid: who, tok: token, product: it.productId, order_ref: it.latestSuccessfulOrderId || null, st: st.st, ends_at: st.ends,
      auto_renew: st.auto, price_cents: price && price.cents, cur: price && price.cur, paid: new Date().toISOString(),
      next_price: st.st === 'trialing' && price ? price.cents : null, next_cur: st.st === 'trialing' && price ? price.cur : null,
      linked: s.linkedPurchaseToken && TOKEN.test(s.linkedPurchaseToken) ? s.linkedPurchaseToken : null, is_test: !!s.testPurchase });
    if (!r || !r.ok) {
      if (r && r.other) throw err(409, 'Cet abonnement Google Play est déjà lié à un autre compte Dropicards.');
      throw err(r && r.msg === 'compte introuvable' ? 404 : 400, 'Abonnement non enregistré : écris-nous à contact@dropicards.fr.');
    }
    if (s.acknowledgementState !== 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' && st.st !== 'canceled') await confirm('purchases/subscriptions/' + encodeURIComponent(it.productId) + '/tokens/' + encodeURIComponent(token) + ':acknowledge');
    return { ok: true, kind: 'sub', premium: !!r.premium, plan: r.plan, trial: !!r.trial };
  }
  async function applyPa(token: string, uid: string) {
    const p = await google('purchases/productsv2/tokens/' + encodeURIComponent(token));
    if (!p) throw err(404, 'Google ne connaît pas cet achat.');
    const it = (p.productLineItem || [])[0], state = p.purchaseStateContext && p.purchaseStateContext.purchaseState;
    if (!it || !it.productId) throw err(502, 'Réponse de Google illisible.');
    if (state === 'PENDING') throw err(409, 'Paiement en attente chez Google. Tes PA arriveront dès qu’il sera accepté.');
    if (state !== 'PURCHASED') { await rpc('google_pa_revoke', { tok: token }); throw err(410, 'Cet achat a été annulé ou remboursé par Google.'); }
    const who = owner(uid, p.obfuscatedExternalAccountId);
    // Montant réellement payé (devise du joueur) : pour les comptes seulement, jamais bloquant.
    const o = p.orderId ? await google('orders/' + encodeURIComponent(p.orderId)).catch(() => null) : null, paid = money(o && o.total);
    const r = await rpc('google_pa_credit', { uid: who, tok: token, product: it.productId, order_ref: p.orderId || null, price_cents: paid && paid.cents, cur: paid && paid.cur,
      paid: p.purchaseCompletionTime || null, is_test: !!p.testPurchaseContext });
    if (!r || !r.ok) {
      if (r && r.other) throw err(409, 'Cet achat a déjà été ajouté à un autre compte Dropicards.');
      throw err(400, 'Achat non crédité : écris-nous à contact@dropicards.fr.');
    }
    // « consume » : le même pack peut être racheté.
    if (!it.productOfferDetails || it.productOfferDetails.consumptionState !== 'CONSUMPTION_STATE_CONSUMED') await confirm('purchases/products/' + encodeURIComponent(it.productId) + '/tokens/' + encodeURIComponent(token) + ':consume');
    return { ok: true, kind: 'pa', pa_given: r.pa_given, first: !!r.first, already: !!r.already };
  }

  async function verify(req) {
    const u = await userOf(req);
    if (!u) return fail(401, 'Connecte-toi à ton compte Dropicards.');
    const b = await req.json().catch(() => ({})), token = String(b && b.token || '');
    if (!TOKEN.test(token) || (b.kind !== 'sub' && b.kind !== 'pa')) return fail(400, 'Achat illisible.');
    return json(200, b.kind === 'sub' ? await applySub(token, String(u.id)) : await applyPa(token, String(u.id)));
  }
  async function sync() {
    await access(); // clé absente ou refusée : on s'arrête avant de marquer les abonnements comme relus
    const list = (await rpc('google_sync_claim', { lim: 200 })) || [], out = { subs: list.length, refunds: 0, errors: 0 };
    const queue = list.slice(), work = async () => { for (let t; (t = queue.shift());) { try { await applySub(t, null); } catch (e) { out.errors++; console.error('sync', e && e.message); } } };
    await Promise.all([work(), work(), work(), work()]);
    const since = await rpc('google_voided_since', {});
    if (since) {
      let page = '';
      do {
        const v = await google('purchases/voidedpurchases?type=0&maxResults=1000&startTime=' + Date.parse(since) + (page ? '&token=' + encodeURIComponent(page) : ''));
        if (!v) throw err(502, 'Google ne donne pas la liste des remboursements.');
        for (const x of v.voidedPurchases || []) { const r = await rpc('google_pa_revoke', { tok: String(x.purchaseToken) }); if (r && r.ok && !r.already) out.refunds++; }
        page = v.tokenPagination && v.tokenPagination.nextPageToken || '';
      } while (page);
      await rpc('google_voided_done', {});
    }
    return json(200, { ok: true, ...out });
  }
  async function test(req) {
    const k = E('SUPABASE_SERVICE_ROLE_KEY');
    if (!k || (req.headers.get('authorization') || '') !== 'Bearer ' + k) return fail(401, 'Réservé au serveur.');
    if (!(await google('purchases/voidedpurchases?maxResults=1'))) throw err(502, 'Google ne connaît pas encore cette app.');
    await rpc('google_voided_since', {});
    return json(200, { ok: true });
  }

  return async function handle(req) {
    const path = new URL(req.url).pathname.replace(/\/+$/, ''), route = path.slice(path.lastIndexOf('/') + 1);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'POST') return fail(405, 'Méthode non permise');
    try {
      if (route === 'verify') return await verify(req);
      if (route === 'sync') return await sync();
      if (route === 'test') return await test(req);
      return fail(404, 'Chemin inconnu');
    } catch (e) {
      console.error(route, e && e.message);
      return fail(e && e.status || 500, e && e.status ? e.message : 'Erreur du serveur. Réessaie dans un instant.');
    }
  };
}

// Dans Supabase (Deno) : la fonction démarre. Sous Node (tests) : rien ne démarre.
if (typeof Deno !== 'undefined') Deno.serve(makeHandler(k => Deno.env.get(k)));
