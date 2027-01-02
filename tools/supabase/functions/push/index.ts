// Fonction « push » du serveur Supabase de Dropicards (2026-11-20, porteur : « je veux que l'utilisateur reçoive une notif
// sur son téléphone dès lors que les jeux sont de nouveau disponibles », relances après 72 h et 1 semaine ; guide docs/46).
// Elle tourne dans le service « Edge Functions » de Supabase (Coolify), à l'adresse https://api.dropicards.fr/functions/v1/push/…
//   GET  /push/key  : clé publique VAPID que l'app donne au navigateur pour s'abonner (créée au premier appel, puis gardée
//                     dans la base, table push_keys : aucune clé à régler dans Coolify).
//   POST /push/run  : lancé toutes les 5 minutes par la base (pg_cron, 036_notifications_push.sql) ; lit les rappels dus
//                     (push_due : jeux prêts, PA du jour, relances d'absence, heures calmes), les envoie, puis note le
//                     résultat (push_report : adresse refusée effacée). Deux passages à moins de 4 minutes : le 2ᵉ ne fait rien.
//   POST /push/test : joueur connecté ; notification de test vers ses appareils (une toutes les 10 minutes au plus).
// Envoi Web Push écrit ici avec WebCrypto, sans bibliothèque : signature VAPID ES256 (RFC 8292) et chiffrement aes128gcm
// (RFC 8291). Les services des navigateurs (Google, Apple, Mozilla, Microsoft) sont gratuits.
// Apps des stores (2027-01-02, porteur : notifications iPhone et Android) : leur adresse d'envoi est celle du service du
// téléphone, avec un jeton (https://api.push.apple.com/3/device/<jeton>, https://fcm.googleapis.com/native/<jeton>). Apple
// reçoit un jeton ES256 signé avec la clé APNs, Google l'API FCM v1 avec le compte de service. Secrets dans Coolify :
//   APNS_KEY (contenu du fichier AuthKey_….p8), APNS_KEY_ID ; facultatif : APNS_TEAM_ID, APNS_TOPIC ;
//   FCM_KEY (fichier .json du compte de service) ; sans elle, GOOGLE_PLAY_KEY, déjà réglée (docs/60), est utilisée.
// Sans ces clés, les téléphones concernés sont sautés, jamais effacés. POST /push/check (service_role) les essaie.
// Récapitulatif du dimanche et widget (090) : chaque passage recalcule d'abord la valeur des collections qui le demandent
// avec les cotes publiées (data/hist/<extension>.json, data/sealed.json), comme la courbe de l'accueil (home-core.js).
// Variables : SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (déjà fournies par Supabase au service).
// Testée sous Node (tools/supabase/functions/push/test.mjs) : vecteur de la RFC 8291, aller-retour, faux services d'envoi et
// base locale. Jamais sur le vrai serveur.

const SUBJECT = 'mailto:contact@dropicards.fr';
const TTL = 12 * 3600;  // un rappel non remis dans les 12 h n'a plus de sens
const BATCH = 25;
const enc = new TextEncoder();
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
const fail = (status, msg) => json(status, { error: msg });

export const b64u = (buf) => {
  let s = '';
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const unb64u = (s) => {
  const t = String(s).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

// Paire de clés VAPID : publique en « raw » (65 octets, base64url), privée en JWK (texte JSON).
export async function makeVapidKeys() {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const j = await crypto.subtle.exportKey('jwk', kp.privateKey);
  return { pub: b64u(pub), priv: JSON.stringify({ kty: j.kty, crv: j.crv, x: j.x, y: j.y, d: j.d }) };
}

// En-tête Authorization VAPID (RFC 8292) pour l'adresse d'envoi donnée.
export async function vapidAuth(endpoint, keys, now = Date.now()) {
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + TTL, sub: SUBJECT })));
  const key = await crypto.subtle.importKey('jwk', { ...JSON.parse(keys.priv), ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + body)));
  return 'vapid t=' + head + '.' + body + '.' + b64u(sig) + ', k=' + keys.pub;
}

async function hkdf(salt, ikm, info, len) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8));
}

// Chiffrement aes128gcm d'un message pour un appareil (RFC 8291) ; opts.asKeys et opts.salt seulement pour les tests.
export async function encryptPush(p256dh, authSecret, plaintext, opts = {}) {
  const ua = unb64u(p256dh), auth = unb64u(authSecret);
  const as = opts.asKeys || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const ikm = await hkdf(auth, secret, concat(enc.encode('WebPush: info\0'), ua, asPub), 32);
  const salt = opts.salt || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const data = concat(typeof plaintext === 'string' ? enc.encode(plaintext) : plaintext, new Uint8Array([2]));
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, data));
  const rs = 4096;
  return concat(salt, new Uint8Array([(rs >>> 24) & 255, (rs >>> 16) & 255, (rs >>> 8) & 255, rs & 255, asPub.length]), asPub, ct);
}

// ——— Apps iPhone et Android ———
const APNS = 'https://api.push.apple.com/3/device/', FCM = 'https://fcm.googleapis.com/native/', OAUTH = 'https://oauth2.googleapis.com/token';
const pemBytes = (pem) => Uint8Array.from(atob(String(pem).replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), c => c.charCodeAt(0));
const jwtPart = (o) => b64u(enc.encode(JSON.stringify(o)));
// Jeton Apple : même jeton gardé 50 minutes (Apple refuse un nouveau jeton à moins de 20 minutes, et un jeton de plus d'une heure).
export async function apnsJwt(pem, keyId, team, nowS = Math.floor(Date.now() / 1000)) {
  const key = await crypto.subtle.importKey('pkcs8', pemBytes(pem), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const t = jwtPart({ alg: 'ES256', kid: keyId }) + '.' + jwtPart({ iss: team, iat: nowS });
  return t + '.' + b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(t)));
}
// Clé collée dans Coolify : texte JSON (retours à la ligne abîmés acceptés) ou base64, comme la fonction « google ».
export function readKey(raw) {
  let t = String(raw || '').trim();
  if (!t) return null;
  if (t[0] !== '{') { try { t = atob(t.replace(/\s+/g, '')); } catch (e) { return null; } }
  for (const v of [t, t.replace(/\r?\n/g, '\\n').replace(/^\{(\\n|\s)*/, '{').replace(/,(\\n|\s)*"/g, ',"').replace(/(\\n|\s)*\}$/, '}')]) {
    try { const k = JSON.parse(v); if (k && k.client_email && k.private_key && k.project_id) return k; } catch (e) { /* essai suivant */ }
  }
  return null;
}
export async function fcmJwt(k, nowS = Math.floor(Date.now() / 1000)) {
  const key = await crypto.subtle.importKey('pkcs8', pemBytes(k.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const t = jwtPart({ alg: 'RS256', typ: 'JWT' }) + '.' + jwtPart({ iss: k.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: OAUTH, iat: nowS, exp: nowS + 3600 });
  return t + '.' + b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(t)));
}
export const apnsBody = (p) => ({ aps: { alert: { title: p.t, body: p.b }, sound: 'default', 'thread-id': p.g }, u: p.u });
export const fcmBody = (token, p) => ({ message: { token, notification: { title: p.t, body: p.b }, data: { u: p.u },
  android: { ttl: TTL + 's', collapse_key: p.g, notification: { tag: p.g, channel_id: 'rappels' } } } });

// Envoi d'une notification à une adresse d'envoi : { ok, gone, skip, status }. skip : clé absente ou refusée, l'adresse n'y
// est pour rien (elle n'est ni notée en échec ni effacée).
export async function sendPush(sub, payload, keys, fetchImpl = fetch, native = null) {
  const good = s => s >= 200 && s < 300;
  try {
    if (sub.endpoint.startsWith(APNS)) {
      const auth = native && await native.apns();
      if (!auth) return { ok: false, gone: false, skip: true, status: 0 };
      const res = await fetchImpl(sub.endpoint, { method: 'POST', body: JSON.stringify(apnsBody(payload)), headers: {
        authorization: 'bearer ' + auth, 'apns-topic': native.topic, 'apns-push-type': 'alert', 'apns-priority': '10',
        'apns-expiration': String(Math.floor(Date.now() / 1000) + TTL), 'apns-collapse-id': payload.g.slice(0, 64), 'content-type': 'application/json' } });
      const why = good(res.status) ? '' : String((await res.json().catch(() => ({}))).reason || '');
      if (why) console.error('APNs', res.status, why);
      return { ok: good(res.status), gone: res.status === 410 || /^(BadDeviceToken|DeviceTokenNotForTopic|Unregistered)$/.test(why), skip: res.status === 403 || res.status === 429 || res.status >= 500, status: res.status, why };
    }
    if (sub.endpoint.startsWith(FCM)) {
      const auth = native && await native.fcm();
      if (!auth) return { ok: false, gone: false, skip: true, status: 0 };
      const res = await fetchImpl('https://fcm.googleapis.com/v1/projects/' + auth.project + '/messages:send', { method: 'POST',
        body: JSON.stringify(Object.assign(fcmBody(sub.endpoint.slice(FCM.length), payload), native.dry ? { validate_only: true } : {})),
        headers: { Authorization: 'Bearer ' + auth.token, 'Content-Type': 'application/json' } });
      const why = good(res.status) ? '' : (await res.text().catch(() => '')).slice(0, 600);
      if (why) console.error('FCM', res.status, why);
      return { ok: good(res.status), gone: res.status === 404 && /UNREGISTERED/.test(why), skip: [401, 403, 429].includes(res.status) || res.status >= 500 || (res.status === 404 && !/UNREGISTERED/.test(why)), status: res.status, why };
    }
    const body = await encryptPush(sub.p256dh, sub.auth, JSON.stringify(payload));
    const res = await fetchImpl(sub.endpoint, { method: 'POST', body, headers: {
      Authorization: await vapidAuth(sub.endpoint, keys), TTL: String(TTL), Urgency: 'normal',
      'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream' } });
    return { ok: good(res.status), gone: res.status === 404 || res.status === 410, status: res.status };
  } catch (e) {
    return { ok: false, gone: false, status: 0 };
  }
}

// ——— Valeur de la collection avec les cotes du jour (090) ———
// Cote archivée « ago » jours avant today (HomeCore.archived) ; avant le premier jour connu : ce premier jour (HomeCore.past).
export const archived = (days, c, today, ago) => {
  const limit = Date.parse(today) - ago * 86400000;
  for (let i = Math.min(days.length, c.length) - 1; i >= 0; i--) if (Date.parse(days[i]) <= limit && c[i] > 0) return c[i];
  return 0;
};
// row : { day, rest, items: [[extension, article, centimes, nom]] } ; histOf(extension, article) → { days, c } ou null.
export function recapOf(row, histOf, today) {
  const pts = Array(8).fill(Number(row.rest) || 0);
  let star = '', starD = 0, top = '', topV = 0;
  for (const [set, id, cents, name] of row.items || []) {
    const h = histOf(set, id), at = ago => (h ? archived(h.days, h.c, today, ago) || h.c.find(x => x > 0) || 0 : 0);
    const base = h ? archived(h.days, h.c, row.day, 0) || h.c.find(x => x > 0) || 0 : 0;
    let v = pts.map((_, i) => (base && at(7 - i) ? cents * at(7 - i) / base : cents));
    // Cote multipliée ou divisée par plus de 3 en une semaine : presque toujours une fiche de prix corrigée, pas le marché.
    const r = v[0] > 0 ? v[7] / v[0] : 1;
    if (r > 3 || r < 1 / 3) v = v.map(() => v[7]);
    v.forEach((x, i) => { pts[i] += x; });
    if (set === '~s') continue; // produit scellé : compté, jamais « carte star »
    const d = Math.round(v[7] - v[0]);
    if (d > starD) { star = name; starD = d; }
    if (v[7] > topV) { top = name; topV = v[7]; }
  }
  const out = pts.map(x => Math.round(x));
  return { v: out[7], v7: out[0], pts: out, star: star || top, star_d: starD };
}

export function makeHandler(env, fetchImpl = fetch) {
  const E = k => (env(k) || '').trim();
  const SB = E('SUPABASE_URL').replace(/\/+$/, '');
  async function rpc(name, args) {
    const k = E('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetchImpl(SB + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) });
    const txt = await res.text();
    if (!res.ok) {
      let msg = 'Base de données indisponible.';
      try { const m = JSON.parse(txt).message; if (m && /10 minutes/.test(m)) msg = m; } catch (e) { /* texte brut */ }
      console.error('rpc', name, res.status, txt);
      throw Object.assign(new Error(msg), { status: /10 minutes/.test(msg) ? 429 : 500 });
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
  let cached = null;
  async function keys() {
    if (cached) return cached;
    let k = await rpc('push_keys_get', {});
    if (!k || !k.pub) { const fresh = await makeVapidKeys(); k = await rpc('push_keys_init', fresh); }
    cached = k;
    return k;
  }
  // Clés des apps : lues une fois, jetons gardés le temps permis.
  let aTok = { v: '', until: 0 }, gTok = { v: '', until: 0 };
  const native = (dry = false) => ({
    dry, topic: E('APNS_TOPIC') || 'fr.dropicards.app',
    async apns() {
      if (aTok.v && Date.now() < aTok.until) return aTok.v;
      if (!E('APNS_KEY') || !E('APNS_KEY_ID')) return null;
      try { aTok = { v: await apnsJwt(E('APNS_KEY'), E('APNS_KEY_ID'), E('APNS_TEAM_ID') || 'X2DVDTFV47'), until: Date.now() + 50 * 60000 }; } catch (e) { console.error('APNS_KEY illisible'); return null; }
      return aTok.v;
    },
    async fcm() {
      const k = readKey(E('FCM_KEY') || E('GOOGLE_PLAY_KEY'));
      if (!k) return null;
      if (gTok.v && Date.now() < gTok.until) return { token: gTok.v, project: k.project_id };
      try {
        const res = await fetchImpl(OAUTH, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + await fcmJwt(k) });
        const j = await res.json().catch(() => null);
        if (!res.ok || !j || !j.access_token) { console.error('Google jeton', res.status, j && j.error); return null; }
        gTok = { v: j.access_token, until: Date.now() + (Number(j.expires_in || 3600) - 300) * 1000 };
      } catch (e) { console.error('Clé Google illisible'); return null; }
      return { token: gTok.v, project: k.project_id };
    }
  });
  async function deliver(rows, payloadOf) {
    const k = await keys(), results = [], nat = native();
    await nat.apns(); await nat.fcm(); // une seule demande de jeton pour tout le passage
    for (let i = 0; i < rows.length; i += BATCH) {
      const part = rows.slice(i, i + BATCH);
      const done = await Promise.all(part.map(r => sendPush(r, payloadOf(r), k, fetchImpl, nat)));
      done.forEach((d, j) => results.push({ sub: part[j].sub_id, ok: d.ok, gone: d.gone, skip: !!d.skip && !d.gone }));
    }
    const told = results.filter(r => !r.skip).map(r => ({ sub: r.sub, ok: r.ok, gone: r.gone }));
    if (told.length) await rpc('push_report', { results: told });
    return results;
  }
  // Valeurs à recalculer (090). Une erreur ici n'empêche jamais les autres notifications de partir.
  async function recaps(now) {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(now), SITE = (E('SITE_URL') || 'https://dropicards.fr').replace(/\/+$/, ''), docs = new Map();
    const load = async path => {
      for (let i = 0; i < 2; i++) { const r = await fetchImpl(SITE + path); if (r.ok) return r.json(); if (r.status === 404) return null; }
      throw new Error('cotes indisponibles : ' + path);
    };
    for (let n = 0; n < 10; n++) {
      const rows = await rpc('recap_todo', { now_at: now.toISOString(), max_rows: 200 }) || [];
      if (!rows.length) return;
      const sets = [...new Set(rows.flatMap(r => r.items.map(x => String(x[0]))))].filter(s => s && !docs.has(s));
      for (let i = 0; i < sets.length; i += 8) await Promise.all(sets.slice(i, i + 8).map(async s => {
        if (s !== '~s') { docs.set(s, await load('/data/hist/' + s.replace(/[^A-Za-z0-9._-]/g, '_') + '.json')); return; }
        const d = await load('/data/sealed.json'), c = {};
        if (d) { const a = d.fields.indexOf('id'), b = d.fields.indexOf('hist'); d.products.forEach(p => { if (Array.isArray(p[b])) c['sp-' + p[a]] = p[b]; }); }
        docs.set(s, d && { days: d.days || [], c });
      }));
      const histOf = (s, id) => { const d = docs.get(s); return d && Array.isArray(d.days) && d.c && Array.isArray(d.c[id]) ? { days: d.days, c: d.c[id] } : null; };
      const stored = await rpc('recap_store', { results: rows.map(r => ({ uid: r.user_id, day: r.day, calc: today, ...recapOf(r, histOf, today) })) });
      if (rows.length < 200 || !stored) return;
    }
  }
  async function run() {
    const rid = await rpc('push_run_begin', { gap_sec: 240 });
    if (rid === null || rid === undefined) return json(200, { skipped: true });
    const args = { max_rows: 2000 };
    if (E('PUSH_TEST_NOW')) args.now_at = E('PUSH_TEST_NOW');  // tests seulement, jamais réglée sur le serveur
    await recaps(args.now_at ? new Date(args.now_at) : new Date()).catch(e => console.error('récapitulatif', e && e.message));
    const extra = await rpc('push_due_extra', args).catch(() => []) || []; // 090 pas encore installé : rien de plus
    // Le récapitulatif du dimanche remplace la relance d'absence du même passage.
    const told = new Set(extra.filter(r => r.kind === 'recap').map(r => r.user_id));
    const rows = (await rpc('push_due', args) || []).filter(r => !(/^away/.test(r.kind) && told.has(r.user_id))).concat(extra);
    const res = await deliver(rows, r => ({ t: r.title, b: r.body, u: r.url, g: 'pkm-' + r.kind }));
    const ok = res.filter(r => r.ok).length, gone = res.filter(r => r.gone).length;
    await rpc('push_run_end', { rid, due: rows.length, ok, gone, failed: res.length - ok - gone });
    return json(200, { due: rows.length, ok, gone, failed: res.length - ok - gone });
  }
  // Essai des clés (install-push.sh) : un jeton imaginaire. « Jeton inconnu » veut dire que la clé est acceptée.
  async function check(req) {
    if ((req.headers.get('authorization') || '') !== 'Bearer ' + E('SUPABASE_SERVICE_ROLE_KEY')) return fail(403, 'Réservé au serveur.');
    const nat = native(true), p = { t: 'Essai', b: 'Essai', u: './', g: 'pkm-essai' };
    const a = await sendPush({ endpoint: APNS + '0'.repeat(64) }, p, null, fetchImpl, nat), g = await sendPush({ endpoint: FCM + 'essai' }, p, null, fetchImpl, nat);
    const say = (r, good) => (r.status === 0 ? 'clé absente ou illisible' : good ? 'ok' : 'refusé (' + r.status + ' ' + String(r.why || '').replace(/\s+/g, ' ').slice(0, 300) + ')');
    return json(200, { apple: say(a, a.ok || /BadDeviceToken/.test(a.why || '')), google: say(g, g.ok || g.status === 400 || g.gone) });
  }
  async function test(req) {
    const u = await userOf(req);
    if (!u) return fail(401, 'Connecte-toi à ton compte Dropicards.');
    const rows = await rpc('push_test_claim', { uid: u.id }) || [];
    if (!rows.length) return fail(404, 'Aucun appareil enregistré : autorise d’abord les notifications.');
    const res = await deliver(rows, () => ({ t: 'Notifications activées', b: 'Tu seras prévenu ici dès que tes jeux sont prêts.', u: './', g: 'pkm-test' }));
    return json(200, { sent: res.filter(r => r.ok).length, devices: rows.length });
  }
  return async req => {
    try {
      const path = new URL(req.url).pathname.replace(/\/+$/, '');
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (req.method === 'GET' && /\/push\/key$/.test(path)) return json(200, { key: (await keys()).pub });
      if (req.method === 'POST' && /\/push\/run$/.test(path)) return await run();
      if (req.method === 'POST' && /\/push\/check$/.test(path)) return await check(req);
      if (req.method === 'POST' && /\/push\/test$/.test(path)) return await test(req);
      return fail(404, 'Chemin inconnu');
    } catch (e) {
      return fail(e && e.status ? e.status : 500, (e && e.message) || 'Erreur du serveur.');
    }
  };
}

if (typeof Deno !== 'undefined') Deno.serve(makeHandler(k => Deno.env.get(k)));
