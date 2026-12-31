// Fonction « stripe » du serveur Supabase de Dropicards (2026-11-07, « go » du porteur ; guide docs/28).
// Elle tourne dans le service « Edge Functions » de Supabase (Coolify), à l'adresse
//   https://api.dropicards.fr/functions/v1/stripe/…
// Trois chemins :
//   POST /stripe/checkout  (joueur connecté) → page de paiement Stripe pour la formule choisie (« month », « quarter »,
//                         « semester » ou « year » ; trimestrielle et semestrielle depuis le 2026-11-10, porteur)
//   POST /stripe/portal    (joueur connecté) → page Stripe pour gérer ou arrêter son abonnement
//   POST /stripe/webhook   (Stripe seulement) → message signé de Stripe : abonnement créé, renouvelé, arrêté, payé…
//   POST /stripe/cancel    (joueur connecté) → abonnement arrêté tout de suite, juste avant « Supprimer mon compte »
//                         (2026-11-14, porteur : la suppression du compte supprime aussi l'abonnement)
//   POST /stripe/pa        (joueur connecté) → page de paiement Stripe d'un pack « Recharger mes PA » (« pa_500 »,
//                         « pa_1500 », « pa_3000 » ou « pa_5000 » ; 2026-11-19, porteur : « des redirections Stripe pour
//                         tous les prix de l'application »). Prix et PA lus dans la base (035), jamais envoyés par l'app ;
//                         PA donnés par le message signé de Stripe, une seule fois par paiement.
// Les secrets restent dans les variables du serveur (Coolify), jamais dans le dépôt ni dans l'app :
//   STRIPE_SECRET_KEY      clé secrète ou restreinte de Stripe (sk_… ou rk_…)
//   STRIPE_WEBHOOK_SECRET  secret de signature du point de terminaison (whsec_…)
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY : déjà fournis par Supabase au service.
// Facultatif : APP_URL (https://dropicards.fr par défaut), STRIPE_PRICE_MONTH, STRIPE_PRICE_QUARTER, STRIPE_PRICE_SEMESTER
// et STRIPE_PRICE_YEAR (sinon les prix sont trouvés par leur clé de recherche : dropicards_premium_month, _quarter,
// _semester et _year ; packs de PA : dropicards_pa_500, _1500, _3000 et _5000).
// Prix affiché = prix payé (2026-11-19) : un prix trouvé dans Stripe n'est utilisé que s'il vaut exactement le prix de
// l'app (en euros, même rythme). Sinon, ou s'il n'existe pas encore, la page de paiement est créée avec le bon prix écrit
// directement dans la demande (« price_data ») : le paiement marche sans rien régler dans le catalogue de Stripe.
// Aucune bibliothèque : l'API de Stripe est appelée directement, la signature est vérifiée avec WebCrypto.
// Le même fichier est testé sous Node (tools/supabase/functions/stripe/test.mjs) avec un faux Stripe et la base locale.

const STRIPE_API = 'https://api.stripe.com/v1';
const LOOKUP: Record<string, string> = { month: 'dropicards_premium_month', quarter: 'dropicards_premium_quarter', semester: 'dropicards_premium_semester', year: 'dropicards_premium_year' };
const PRICE_ENV: Record<string, string> = { month: 'STRIPE_PRICE_MONTH', quarter: 'STRIPE_PRICE_QUARTER', semester: 'STRIPE_PRICE_SEMESTER', year: 'STRIPE_PRICE_YEAR' };
// Prix du DropiPass affichés dans l'app (tools/web/premium.js ; 9,99, 24,99, 39,99 et 69,99 € depuis le 2026-12-04, porteur :
// mêmes prix que l'App Store), en centimes, et leur rythme.
export const PLANS: Record<string, { cents: number, interval: string, count: number, name: string }> = {
  month: { cents: 999, interval: 'month', count: 1, name: 'DropiPass · formule mensuelle' },
  quarter: { cents: 2499, interval: 'month', count: 3, name: 'DropiPass · formule trimestrielle' },
  semester: { cents: 3999, interval: 'month', count: 6, name: 'DropiPass · formule semestrielle' },
  year: { cents: 6999, interval: 'year', count: 1, name: 'DropiPass · formule annuelle' }
};
const PA_PACK = /^pa_[0-9]{1,6}$/;
const TOLERANCE_S = 300;

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const fail = (status, msg) => json(status, { error: msg });

// Paramètres imbriqués de Stripe : { a: { b: 1 }, c: [{ d: 2 }] } → a[b]=1&c[0][d]=2
function formEncode(obj, prefix = '', out = new URLSearchParams()) {
  for (const k of Object.keys(obj)) {
    const v = obj[k];
    if (v === undefined || v === null) continue;
    const key = prefix ? prefix + '[' + k + ']' : k;
    if (typeof v === 'object') formEncode(v, key, out);
    else out.append(key, String(v));
  }
  return out;
}

const hex = buf => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
function sameText(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
// Signature d'un message de Stripe (en-tête Stripe-Signature : t=…,v1=…) : HMAC-SHA256 de « t.corps » avec le secret.
export async function verifySignature(raw, header, secret, nowS = Math.floor(Date.now() / 1000)) {
  if (!header || !secret) return false;
  let t = '';
  const v1 = [];
  for (const part of String(header).split(',')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
    if (k === 't') t = v; else if (k === 'v1') v1.push(v);
  }
  if (!/^\d+$/.test(t) || !v1.length || Math.abs(nowS - Number(t)) > TOLERANCE_S) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = hex(await crypto.subtle.sign('HMAC', key, enc.encode(t + '.' + raw)));
  return v1.some(s => sameText(s, expected));
}

// Fin de la période payée : sur l'abonnement (anciennes versions de l'API) ou sur sa ligne (versions récentes).
const periodEnd = sub => sub.current_period_end || (sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].current_period_end) || null;
function planOf(price) {
  if (!price) return null;
  for (const k of Object.keys(LOOKUP)) if (price.lookup_key === LOOKUP[k]) return k;
  const iv = price.recurring && price.recurring.interval, n = Number(price.recurring && price.recurring.interval_count) || 1;
  if (iv === 'year') return 'year';
  if (iv === 'month') return n === 12 ? 'year' : n === 6 ? 'semester' : n === 3 ? 'quarter' : n === 1 ? 'month' : null;
  return null;
}
const iso = s => (s ? new Date(Number(s) * 1000).toISOString() : null);

export function makeHandler(env, fetchImpl = fetch) {
  const E = k => (env(k) || '').trim();
  const APP = (E('APP_URL') || 'https://dropicards.fr').replace(/\/+$/, '');
  const SB = E('SUPABASE_URL').replace(/\/+$/, '');

  async function stripe(method, path, params, idem) {
    const key = E('STRIPE_SECRET_KEY');
    if (!key) throw Object.assign(new Error('Le paiement n’est pas encore configuré sur le serveur.'), { status: 503 });
    const h = { Authorization: 'Bearer ' + key };
    let url = STRIPE_API + path, body;
    if (method === 'GET' && params) url += '?' + formEncode(params).toString();
    else if (params) { body = formEncode(params).toString(); h['Content-Type'] = 'application/x-www-form-urlencoded'; }
    if (idem) h['Idempotency-Key'] = idem;
    const res = await fetchImpl(url, { method, headers: h, body });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error('Stripe', method, path, res.status, j && j.error && j.error.message);
      throw Object.assign(new Error('Stripe ne répond pas comme prévu. Réessaie dans un instant.'), { status: 502 });
    }
    return j;
  }
  // say : un refus écrit pour le joueur par la base (code P0001, ex. « réservé aux 18 ans et plus ») lui est montré.
  async function rpc(name, args, say = false) {
    const k = E('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetchImpl(SB + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    const txt = await res.text();
    if (!res.ok) {
      console.error('rpc', name, res.status, txt);
      let j = null; try { j = JSON.parse(txt); } catch (e) { j = null; }
      if (say && j && j.code === 'P0001' && j.message) throw Object.assign(new Error(String(j.message)), { status: 400 });
      if (/function .* does not exist|Could not find the function/i.test(txt)) throw Object.assign(new Error('Ce paiement n’est pas encore installé sur le serveur.'), { status: 503 });
      throw Object.assign(new Error('Base de données indisponible.'), { status: 500 });
    }
    return txt ? JSON.parse(txt) : null;
  }
  async function premiumSub(uid) {
    const k = E('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetchImpl(SB + '/rest/v1/premium?select=*&user_id=eq.' + encodeURIComponent(uid), { headers: { apikey: k, Authorization: 'Bearer ' + k } });
    const rows = res.ok ? await res.json() : [];
    return rows && rows[0] || null;
  }
  async function premiumRow(uid) {
    const k = E('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetchImpl(SB + '/rest/v1/premium?select=status,period_end&user_id=eq.' + encodeURIComponent(uid), { headers: { apikey: k, Authorization: 'Bearer ' + k } });
    const rows = res.ok ? await res.json() : [];
    return rows && rows[0] || null;
  }
  // Achats réservés aux admins tant que le Premium n'est pas ouvert à tous (2026-11-12, porteur : « je veux que tu me
  // bloques dès à présent toutes les possibilités d'achat des comptes utilisateur ») : variable PREMIUM_OPEN=true dans
  // Coolify pour l'ouvrir à tout le monde. La page client (gérer, arrêter) reste ouverte à tous les abonnés.
  async function isAdmin(uid) {
    const k = E('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetchImpl(SB + '/rest/v1/profiles?select=role,status&id=eq.' + encodeURIComponent(uid), { headers: { apikey: k, Authorization: 'Bearer ' + k } });
    const rows = res.ok ? await res.json() : [];
    return !!(rows && rows[0] && rows[0].role === 'admin' && rows[0].status !== 'suspended');
  }
  // Joueur connecté : son jeton est vérifié par le service des comptes de Supabase.
  async function userOf(req) {
    const auth = req.headers.get('authorization') || '';
    if (!/^Bearer\s+\S+$/.test(auth)) return null;
    const res = await fetchImpl(SB + '/auth/v1/user', { headers: { apikey: E('SUPABASE_ANON_KEY'), Authorization: auth } });
    if (!res.ok) return null;
    const u = await res.json().catch(() => null);
    return u && u.id ? u : null;
  }
  // Ligne de la page de paiement : le prix rangé dans Stripe s'il vaut exactement le prix attendu, sinon le prix écrit
  // dans la demande. want : { cents, interval?, count?, name }.
  const sameRhythm = (p, want) => !want.interval
    ? !p.recurring
    : !!p.recurring && p.recurring.interval === want.interval && (Number(p.recurring.interval_count) || 1) === want.count;
  async function lineOf(key, fixed, want) {
    try {
      let p = null;
      if (fixed) p = await stripe('GET', '/prices/' + encodeURIComponent(fixed));
      else { const j = await stripe('GET', '/prices', { 'lookup_keys': [key], active: 'true', limit: 1 }); p = j && j.data && j.data[0]; }
      if (p && p.id && p.active !== false && p.unit_amount === want.cents && String(p.currency).toLowerCase() === 'eur' && sameRhythm(p, want)) return { price: p.id, quantity: 1 };
      console.warn('prix Stripe', key, p ? 'différent du prix de l’app : prix écrit dans la demande' : 'absent : prix écrit dans la demande');
    } catch (e) {
      if (e && e.status === 503) throw e;
      console.warn('prix Stripe', key, 'illisible : prix écrit dans la demande');
    }
    const pd: Record<string, unknown> = { currency: 'eur', unit_amount: want.cents, product_data: { name: want.name } };
    if (want.interval) pd.recurring = { interval: want.interval, interval_count: want.count };
    return { price_data: pd, quantity: 1 };
  }
  // Achats réservés aux admins tant que PREMIUM_OPEN n'est pas réglée à true (DropiPass et recharges de PA).
  const buyOpen = async uid => String(E('PREMIUM_OPEN') || '').toLowerCase() === 'true' || await isAdmin(uid);
  async function customerOf(u) {
    let cust = await rpc('premium_customer', { uid: u.id });
    if (cust) return cust;
    const c = await stripe('POST', '/customers', { email: u.email || undefined, metadata: { user_id: u.id } }, 'dropicards-customer-' + u.id);
    await rpc('premium_set_customer', { uid: u.id, cust: c.id });
    cust = await rpc('premium_customer', { uid: u.id });
    return cust || c.id;
  }

  async function checkout(req) {
    const u = await userOf(req);
    if (!u) return fail(401, 'Connecte-toi à ton compte Dropicards pour prendre le DropiPass.');
    if (!(await buyOpen(u.id))) return fail(403, 'Le DropiPass n’est pas encore ouvert : il arrive très bientôt.');
    const b = await req.json().catch(() => ({}));
    const plan = b && typeof b.plan === 'string' && Object.prototype.hasOwnProperty.call(LOOKUP, b.plan) ? b.plan : '';
    if (!plan) return fail(400, 'Choisis une formule : mensuelle, trimestrielle, semestrielle ou annuelle.');
    const row = await premiumRow(u.id);
    if (row && ['active', 'trialing', 'past_due'].includes(row.status) && row.period_end && new Date(row.period_end).getTime() > Date.now()) {
      return fail(409, 'Tu as déjà le DropiPass : gère ton abonnement depuis Mon profil.');
    }
    const line = await lineOf(LOOKUP[plan], E(PRICE_ENV[plan]), PLANS[plan]);
    const cust = await customerOf(u);
    const s = await stripe('POST', '/checkout/sessions', {
      mode: 'subscription',
      customer: cust,
      client_reference_id: u.id,
      line_items: [line],
      subscription_data: { metadata: { user_id: u.id } },
      metadata: { user_id: u.id, plan: plan },
      success_url: APP + '/?premium=merci',
      cancel_url: APP + '/?premium=annule',
      locale: 'fr',
      custom_text: { submit: { message: 'Renouvellement automatique. Tu peux arrêter ton abonnement à tout moment depuis Mon profil.' } }
    });
    return json(200, { url: s.url });
  }

  // Recharge de PA : paiement unique. Le joueur a coché « J'ai 18 ans ou plus » et demandé la livraison immédiate de ses
  // PA en renonçant à son droit de rétractation (contenu numérique, article L221-28 du Code de la consommation) : ces
  // deux accords sont exigés ici et gardés dans la session de paiement (preuve, date comprise).
  async function payPa(req) {
    const u = await userOf(req);
    if (!u) return fail(401, 'Connecte-toi à ton compte Dropicards pour recharger tes PA.');
    if (!(await buyOpen(u.id))) return fail(403, 'Les recharges de PA ne sont pas encore ouvertes : elles arrivent très bientôt.');
    const b = await req.json().catch(() => ({}));
    const pack = b && typeof b.pack === 'string' && PA_PACK.test(b.pack) ? b.pack : '';
    if (!pack) return fail(400, 'Choisis un pack de PA.');
    if (!(b.adult === true && b.waive === true)) return fail(400, 'Coche les deux cases avant de payer : 18 ans ou plus, et livraison immédiate de tes PA.');
    const k = await rpc('pa_checkout_pack', { uid: u.id, pack_id: pack }, true);
    if (!k || !k.cents) return fail(400, 'Ce pack de PA n’existe pas.');
    const line = await lineOf('dropicards_pa_' + k.pa, '', { cents: k.cents, name: 'Dropicards · ' + k.label });
    const cust = await customerOf(u);
    const now = new Date().toISOString();
    const meta = { user_id: u.id, kind: 'pa', pack: k.id, adult: 'oui', waive: 'oui', agreed_at: now };
    const s = await stripe('POST', '/checkout/sessions', {
      mode: 'payment',
      customer: cust,
      client_reference_id: u.id,
      line_items: [line],
      metadata: meta,
      payment_intent_data: { metadata: meta, description: 'Dropicards · ' + k.label + ' · livraison immédiate demandée, renonciation au droit de rétractation acceptée' },
      success_url: APP + '/?pa=merci',
      cancel_url: APP + '/?pa=annule',
      locale: 'fr',
      custom_text: { submit: { message: 'Tes PA sont livrés dès le paiement : tu as demandé cette livraison immédiate et renoncé à ton droit de rétractation.' } }
    });
    return json(200, { url: s.url });
  }
  // Session de paiement d'un pack relue chez Stripe (source de vérité), puis PA donnés par la base une seule fois.
  async function creditPa(sessionId, live) {
    const s = await stripe('GET', '/checkout/sessions/' + encodeURIComponent(sessionId));
    const m = s && s.metadata || {};
    if (!s || s.mode !== 'payment' || m.kind !== 'pa' || s.payment_status !== 'paid') return null;
    const r = await rpc('pa_purchase_credit', {
      sess: s.id, uid: m.user_id || s.client_reference_id || null, pack_id: m.pack || '',
      amount: s.amount_total, cur: s.currency || '', pi: typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent && s.payment_intent.id || null,
      live: !!(live || s.livemode)
    });
    return r && r.user_id || null;
  }

  async function portal(req) {
    const u = await userOf(req);
    if (!u) return fail(401, 'Connecte-toi à ton compte Dropicards.');
    const cust = await rpc('premium_customer', { uid: u.id });
    if (!cust) return fail(404, 'Aucun abonnement DropiPass sur ce compte.');
    const s = await stripe('POST', '/billing_portal/sessions', { customer: cust, return_url: APP + '/?premium=retour', locale: 'fr' });
    return json(200, { url: s.url });
  }

  // Arrêt immédiat de l'abonnement avant la suppression du compte (2026-11-14, porteur) : plus aucun prélèvement, la
  // ligne « premium » passe à « canceled » (relue chez Stripe), et delete_my_account (017) accepte alors la suppression.
  // Sans abonnement en cours : rien à faire, réponse { ok: true, canceled: false }.
  async function cancelNow(req) {
    const u = await userOf(req);
    if (!u) return fail(401, 'Connecte-toi à ton compte Dropicards.');
    const row = await premiumSub(u.id);
    // Abonnement pris dans l'app iPhone (store « apple », 048) : seul le joueur peut l'arrêter chez Apple ; rien à faire ici.
    if (row && row.store === 'apple') return json(200, { ok: true, canceled: false, apple: true });
    if (row && row.store === 'google') return json(200, { ok: true, canceled: false, google: true }); // app Android (071) : même règle, chez Google
    const live = row && row.stripe_subscription && ['active', 'trialing', 'past_due', 'unpaid', 'paused', 'incomplete'].includes(row.status);
    if (!live) return json(200, { ok: true, canceled: false });
    await stripe('DELETE', '/subscriptions/' + encodeURIComponent(row.stripe_subscription), null, 'dropicards-cancel-' + row.stripe_subscription);
    await syncSubscription(row.stripe_subscription, u.id);
    return json(200, { ok: true, canceled: true });
  }

  // Abonnement relu chez Stripe (source de vérité, quel que soit l'ordre d'arrivée des messages), puis rangé.
  async function syncSubscription(subId, hintUid, live) {
    const sub = await stripe('GET', '/subscriptions/' + encodeURIComponent(subId));
    const item = sub.items && sub.items.data && sub.items.data[0];
    const r = await rpc('premium_apply', {
      uid: (sub.metadata && sub.metadata.user_id) || hintUid || null,
      cust: typeof sub.customer === 'string' ? sub.customer : sub.customer && sub.customer.id,
      sub: sub.id,
      plan_id: planOf(item && (item.price || item.plan)),
      sub_status: sub.status,
      ends_at: iso(periodEnd(sub)),
      cancel: !!(sub.cancel_at_period_end || sub.cancel_at),
      live: !!(live || sub.livemode)
    });
    return r && r.user_id || null;
  }
  const subOfInvoice = inv => inv.subscription || (inv.parent && inv.parent.subscription_details && inv.parent.subscription_details.subscription) || null;
  function invoicePlan(inv) {
    const l = inv.lines && inv.lines.data && inv.lines.data[0];
    if (!l) return null;
    const p = l.price || (l.pricing && l.pricing.price_details && { lookup_key: null, id: l.pricing.price_details.price, recurring: null }) || l.plan;
    const fromPrice = planOf(p);
    if (fromPrice) return fromPrice;
    const days = l.period && l.period.end && l.period.start ? (l.period.end - l.period.start) / 86400 : 0;
    return days > 300 ? 'year' : days > 150 ? 'semester' : days > 60 ? 'quarter' : days > 20 ? 'month' : null;
  }

  async function webhook(req) {
    const raw = await req.text();
    const ok = await verifySignature(raw, req.headers.get('stripe-signature'), E('STRIPE_WEBHOOK_SECRET'));
    if (!ok) return fail(400, 'Signature invalide');
    let ev;
    try { ev = JSON.parse(raw); } catch (e) { return fail(400, 'Message illisible'); }
    const o = ev && ev.data && ev.data.object || {};
    let uid = null;
    switch (ev.type) {
      case 'checkout.session.completed':
        if (o.mode === 'subscription' && o.subscription) uid = await syncSubscription(typeof o.subscription === 'string' ? o.subscription : o.subscription.id, o.client_reference_id, ev.livemode);
        else if (o.mode === 'payment' && o.metadata && o.metadata.kind === 'pa' && o.id) uid = await creditPa(o.id, ev.livemode);
        break;
      // Paiement différé (virement, prélèvement) : les PA arrivent quand Stripe confirme l'argent.
      case 'checkout.session.async_payment_succeeded':
        if (o.mode === 'payment' && o.metadata && o.metadata.kind === 'pa' && o.id) uid = await creditPa(o.id, ev.livemode);
        break;
      // Remboursement fait depuis Stripe : PA du pack repris au prorata (rien pour un paiement qui n'est pas un pack).
      case 'charge.refunded': {
        const pi = typeof o.payment_intent === 'string' ? o.payment_intent : o.payment_intent && o.payment_intent.id;
        if (pi) { const r = await rpc('pa_purchase_refund', { pi: pi, refunded: Number(o.amount_refunded) || 0, live: !!ev.livemode }); uid = r && r.user_id || null; }
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
      case 'customer.subscription.paused':
      case 'customer.subscription.resumed':
        uid = await syncSubscription(o.id, null, ev.livemode);
        break;
      case 'invoice.paid':
      case 'invoice.payment_succeeded': {
        const sid = subOfInvoice(o);
        if (sid) uid = await syncSubscription(typeof sid === 'string' ? sid : sid.id, null, ev.livemode);
        if (o.id && o.amount_paid > 0) {
          const r = await rpc('premium_payment', {
            invoice_id: o.id, cust: typeof o.customer === 'string' ? o.customer : o.customer && o.customer.id,
            amount: o.amount_paid, cur: o.currency || 'eur', plan_id: invoicePlan(o),
            paid: iso((o.status_transitions && o.status_transitions.paid_at) || o.created), live: !!ev.livemode
          });
          uid = uid || (r && r.user_id) || null;
        }
        break;
      }
      case 'invoice.payment_failed': {
        const sid = subOfInvoice(o);
        if (sid) uid = await syncSubscription(typeof sid === 'string' ? sid : sid.id, null, ev.livemode);
        break;
      }
      default:
        break;
    }
    if (ev.id) await rpc('premium_log_event', { ev_id: ev.id, ev_type: ev.type, uid: uid, live: !!ev.livemode });
    return json(200, { received: true });
  }

  return async function handle(req) {
    const path = new URL(req.url).pathname.replace(/\/+$/, '');
    const route = path.slice(path.lastIndexOf('/') + 1);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
    if (req.method !== 'POST') return fail(405, 'Méthode non permise');
    try {
      if (route === 'checkout') return await checkout(req);
      if (route === 'portal') return await portal(req);
      if (route === 'cancel') return await cancelNow(req);
      if (route === 'pa') return await payPa(req);
      if (route === 'webhook') return await webhook(req);
      return fail(404, 'Chemin inconnu');
    } catch (e) {
      console.error(route, e && e.message);
      return fail(e && e.status || 500, e && e.status ? e.message : 'Erreur du serveur. Réessaie dans un instant.');
    }
  };
}

// Dans Supabase (Deno) : la fonction démarre. Sous Node (tests) : rien ne démarre, makeHandler est importé.
if (typeof Deno !== 'undefined') Deno.serve(makeHandler(k => Deno.env.get(k)));
