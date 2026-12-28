// Fonction « attribution » du serveur Supabase de Dropicards (2026-12-17, porteur : « savoir quels utilisateurs iOS
// viennent d'Apple Ads, et quel mot-clé / campagne »). Table et rangement : tools/supabase/054_attribution_apple_ads.sql.
// Adresse : https://api.dropicards.fr/functions/v1/attribution/…
// Deux chemins, appelés seulement par l'app iPhone :
//   POST /attribution/token  { installId, token }   (joueur connecté ou non)
//        Le jeton AdServices du téléphone (AAAttribution.attributionToken) est donné à Apple
//        (POST https://api-adservices.apple.com/api/v1/, corps = le jeton en texte brut). Réponses d'Apple :
//          200 : rangé « attributed » (pub Apple Ads : campagne, groupe, mot-clé, pays, date du clic) ou « organic » ;
//          404 : Apple n'a pas encore le résultat : 3 nouveaux essais à 5 s d'intervalle, puis « pending » (l'app
//                renverra le jeton à la prochaine ouverture, tant qu'il a moins de 24 h) ;
//          400 : jeton invalide : rangé « invalid » ; l'app en redemande un nouveau au téléphone (060) ;
//          autre : « pending », l'app réessaiera.
//        Le jeton n'est jamais gardé (ni en base, ni dans les journaux). Si le joueur est connecté, l'installation est
//        reliée à son compte.
//   POST /attribution/link   { installId }          (joueur connecté)
//        Relie une installation déjà rangée au compte qui vient de se créer ou de se connecter.
// Aucun secret : l'API d'attribution d'Apple ne demande aucune clé. SUPABASE_URL, SUPABASE_ANON_KEY et
// SUPABASE_SERVICE_ROLE_KEY sont déjà fournis par Supabase au service des fonctions.
// Le même fichier est testé sous Node (tools/supabase/functions/attribution/test.mjs) avec un faux Apple et la base locale.

const APPLE = 'https://api-adservices.apple.com/api/v1/';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
const fail = (status, msg) => json(status, { ok: false, error: msg });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Jeton AdServices : base64 de quelques centaines d'octets (Apple ne promet pas de longueur : 4 096 caractères au plus ici).
const TOKEN = /^[A-Za-z0-9+/=_\-\s]{16,4096}$/;

export function makeHandler(env, fetchImpl = fetch, sleep = (ms: number) => new Promise(r => setTimeout(r, ms))) {
  const E = k => (env(k) || '').trim();
  const SB = E('SUPABASE_URL').replace(/\/+$/, '');
  // Limite simple par adresse (mémoire du service) : 20 envois par minute.
  const hits = new Map<string, { n: number, at: number }>();
  const limited = (req) => {
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
    const now = Date.now(), h = hits.get(ip);
    if (!h || now - h.at > 60e3) { hits.set(ip, { n: 1, at: now }); if (hits.size > 5000) hits.clear(); return false; }
    h.n++;
    return h.n > 20;
  };
  async function rpc(name, args) {
    const k = E('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetchImpl(SB + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    const txt = await res.text();
    if (!res.ok) {
      console.error('rpc', name, res.status, txt.slice(0, 300));
      if (/function .* does not exist|Could not find the function/i.test(txt)) throw Object.assign(new Error('L’attribution Apple Ads n’est pas encore installée sur le serveur (054).'), { status: 503 });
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
  async function body(req) {
    const t = await req.text();
    if (t.length > 8192) throw Object.assign(new Error('Demande trop longue.'), { status: 413 });
    try { return JSON.parse(t || '{}'); } catch (e) { throw Object.assign(new Error('Demande illisible.'), { status: 400 }); }
  }
  // Une demande à Apple. 404 : 3 nouveaux essais à 5 s d'intervalle (documentation d'Apple).
  async function askApple(token: string) {
    for (let i = 0; i <= 3; i++) {
      if (i) await sleep(5000);
      let res;
      try { res = await fetchImpl(APPLE, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: token }); }
      catch (e) { console.error('Apple AdServices injoignable', e && e.message); return { kind: 'pending' }; }
      if (res.status === 200) {
        const j = await res.json().catch(() => null);
        if (!j || typeof j !== 'object') return { kind: 'pending' };
        return { kind: j.attribution === true ? 'attributed' : 'organic', data: j };
      }
      if (res.status === 400) return { kind: 'invalid' };
      if (res.status !== 404) { console.error('Apple AdServices', res.status); return { kind: 'pending' }; }
    }
    return { kind: 'pending' };
  }

  async function token(req) {
    if (limited(req)) return fail(429, 'Trop de demandes. Réessaie dans une minute.');
    const b = await body(req);
    const install = String(b.installId || '').toLowerCase(), tok = String(b.token || '').trim();
    if (!UUID.test(install)) return fail(400, 'Numéro d’installation invalide.');
    if (!TOKEN.test(tok)) return fail(400, 'Jeton d’attribution invalide.');
    const u = await userOf(req);
    const r = await askApple(tok);
    const data = r.data ? {
      orgId: r.data.orgId, campaignId: r.data.campaignId, adGroupId: r.data.adGroupId, keywordId: r.data.keywordId, adId: r.data.adId,
      countryOrRegion: r.data.countryOrRegion, clickDate: r.data.clickDate, impressionDate: r.data.impressionDate, conversionType: r.data.conversionType,
      claimType: r.data.claimType, supplyPlacement: r.data.supplyPlacement // 060 : clic ou simple vue, endroit de l'App Store
    } : {};
    const saved = await rpc('ad_attr_record', { p_install: install, p_user: u ? u.id : null, p_status: r.kind, p_data: data });
    return json(200, { ok: true, status: saved && saved.status || r.kind, linked: !!(saved && saved.linked) });
  }
  async function link(req) {
    if (limited(req)) return fail(429, 'Trop de demandes. Réessaie dans une minute.');
    const b = await body(req);
    const install = String(b.installId || '').toLowerCase();
    if (!UUID.test(install)) return fail(400, 'Numéro d’installation invalide.');
    const u = await userOf(req);
    if (!u) return fail(401, 'Connecte-toi à ton compte Dropicards.');
    const r = await rpc('ad_attr_link', { p_install: install, p_user: u.id });
    return json(200, { ok: true, known: !!(r && r.known), linked: !!(r && r.linked), status: r && r.status || null });
  }

  return async function handle(req) {
    const path = new URL(req.url).pathname.replace(/\/+$/, '');
    const route = path.slice(path.lastIndexOf('/') + 1);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method === 'GET' && route === 'attribution') return json(200, { ok: true, service: 'attribution', version: 2, base: !!SB });
    if (req.method !== 'POST') return fail(405, 'Méthode non permise');
    try {
      if (route === 'token') return await token(req);
      if (route === 'link') return await link(req);
      return fail(404, 'Chemin inconnu');
    } catch (e) {
      console.error(route, e && e.message);
      return fail(e && e.status || 500, e && e.status ? e.message : 'Erreur du serveur. Réessaie dans un instant.');
    }
  };
}

// Dans Supabase (Deno) : la fonction démarre. Sous Node (tests) : rien ne démarre, makeHandler est importé.
if (typeof Deno !== 'undefined') Deno.serve(makeHandler(k => Deno.env.get(k)));
