// Fonction « ebay » du serveur Supabase de Dropicards (2026-12-13, « go » du porteur : fil d'annonces eBay officiel).
// Elle tourne dans le service « Edge Functions » de Supabase (Coolify), à l'adresse
//   https://api.dropicards.fr/functions/v1/ebay/search?kind=card&q=Pikachu%20ex%20132/191
// GET /ebay/search : annonces eBay France EN COURS pour une carte ou un produit scellé, par l'API officielle
// « Browse » d'eBay (item_summary/search, place de marché EBAY_FR). Rien n'est scrapé.
// GET /ebay (ou /ebay/etat) : diagnostic pour le porteur (clés présentes, campagne d'affiliation, appels du jour), sans
// jamais montrer une clé ; « ?test=1 » demande en plus un jeton à eBay pour vérifier les clés.
//
// Règles de la licence eBay tenues ici (déclaration « je ne stocke aucune donnée eBay » faite le 2026-12-13) :
//   - aucune annonce n'est enregistrée en base : seulement un cache en mémoire de 15 minutes (perdu au redémarrage) ;
//   - aucun nom, pseudo ni note de vendeur n'est renvoyé à l'app ;
//   - les annonces ne servent JAMAIS à calculer ou suggérer une cote (§9.5) ni ne sont mêlées à d'autres prix (§8.1) :
//     l'app les montre dans un bloc séparé « Annonces eBay », avec un lien vers eBay pour chacune ;
//   - l'ordre d'eBay (meilleure correspondance) est gardé tel quel.
// Affiliation eBay Partner Network : si EBAY_CAMPAIGN_ID est réglé (chiffres seulement), l'en-tête
// X-EBAY-C-ENDUSERCTX: affiliateCampaignId=… fait renvoyer à eBay des liens affiliés (itemAffiliateWebUrl) ; si eBay ne
// le renvoie pas, le lien normal (itemWebUrl) reçoit les mêmes paramètres (format officiel : developer.ebay.com,
// « Creating an EPN Tracking Link »). Sans campagne : liens normaux. ATTENTION : eBay exige son accord écrit AVANT toute
// affiliation dans une app mobile (formulaire « Mobile Apps ») : ne régler EBAY_CAMPAIGN_ID qu'après cet accord.
// Variables (Coolify, service supabase-edge-functions) : EBAY_CLIENT_ID, EBAY_CLIENT_SECRET (obligatoires),
// EBAY_CAMPAIGN_ID (facultatif). Jamais dans le dépôt ni dans l'app.
// Testée sous Node avec un faux eBay (tools/supabase/functions/ebay/test.mjs).

export const API = 'https://api.ebay.com';
export const MARKET = 'EBAY_FR';
// Catégories eBay : 183454 = cartes à l'unité de jeux de cartes à collectionner ; 2536 = jeux de cartes à collectionner
// (parent, pour le scellé). Si eBay refuse la catégorie ou ne trouve rien, une 2ᵉ recherche se fait sans catégorie.
export const CATEGORY = { card: '183454', sealed: '2536' };
// Rotation eBay Partner Network de ebay.fr (pour le lien « Voir toutes les annonces »).
const EPN_ROT = '709-53476-19255-0';
const SCOPE = 'https://api.ebay.com/oauth/api_scope';
const LIMIT = 50, KEEP = 12, CACHE_MS = 15 * 60e3, CACHE_MAX = 400, IP_MAX = 40, FETCH_MS = 8000, DAY_MAX_DEFAULT = 4500;

const HDR = { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' };
const json = (status, body, cache) => new Response(JSON.stringify(body), { status, headers: Object.assign({ 'Cache-Control': cache || 'no-store' }, HDR) });

// Texte de recherche envoyé par l'app : nom imprimé (+ numéro) ; nettoyé, 2 à 100 caractères, « pokemon » ajouté.
export function cleanQuery(q, kind) {
  let t = String(q || '').normalize('NFC').replace(/[\u0000-\u001f\u007f<>{}[\]\\^`|"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
  if (t.replace(/[^\p{L}\p{N}]/gu, '').length < 2) return '';
  if (!/pok[eé]mon/i.test(t)) t += ' pokemon';
  return t;
}

// Tri des annonces (2026-12-13, porteur : « certaines cartes ne sont pas parfaitement calibrées », Mew RGB du 30ᵉ qui
// montrait un Mew-EX N&B et un Mew 120/124) : eBay renvoie aussi des cartes voisines. L'app envoie des règles et le
// serveur ne garde que les annonces dont le titre les respecte :
//   num  : numéro imprimé (« 138/103 », « TG05/TG30 », « 105 ») : le titre doit le contenir (zéros de tête ignorés) ;
//   all  : groupes séparés par « ; », chaque groupe = alternatives séparées par « | » : un mot ou une expression de
//          chaque groupe doit être dans le titre (nom du Pokémon en français ou en anglais, couleur d'un Mew RGB…) ;
//   none : alternatives séparées par « | » : aucune ne doit être dans le titre (réimpressions, boîtes vides…) ;
//   fr=1 : annonces marquées dans une autre langue (japonais, anglais…) écartées, sauf si le titre dit aussi « FR ».
// Titre et règles comparés sans accents ni majuscules, ponctuation changée en espaces (« / » gardé, sans espaces autour).
export const norm = t => ' ' + String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9/]+/g, ' ').replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ').trim() + ' ';
const LANG_OTHER = /\s(jp|jap|japonais|japonaise|japanese|japan|japon|eng|anglais|anglaise|english|kr|coreen|coreenne|korean|chinois|chinoise|chinese|simplified|allemand|allemande|german|deutsch|italien|italienne|italian|italiano|espagnol|espagnole|spanish|portugais|thai|indonesien|indonesian)\s/;
const LANG_FR = /\s(fr|vf|francais|francaise|french)\s/;
const phrase = t => norm(t).trim();
const numPart = s => { const m = /^([a-z]*)0*(\d+)([a-z]*)$/.exec(s); return m ? m[1] + '0*' + m[2] + m[3] : s.replace(/[^a-z0-9]/g, ''); };
export function numRegex(num) {
  const n = phrase(num).replace(/\s+/g, '');
  if (!n || n.length > 20) return null;
  const parts = n.split('/').filter(Boolean);
  if (parts.length === 2) return new RegExp('(^|[^a-z0-9])' + numPart(parts[0]) + '/' + numPart(parts[1]) + '($|[^a-z0-9])');
  if (parts.length === 1) return new RegExp('(^|[^a-z0-9/])' + numPart(parts[0]) + '($|[^a-z0-9/])');
  return null;
}
export function readRules(sp) {
  const cut = (v, n) => String(v || '').slice(0, n);
  const groups = cut(sp.get('all'), 400).split(';').map(g => g.split('|').map(phrase).filter(Boolean).slice(0, 12)).filter(g => g.length).slice(0, 6);
  const none = cut(sp.get('none'), 400).split('|').map(phrase).filter(Boolean).slice(0, 20);
  const num = cut(sp.get('num'), 24).trim();
  const r = { num: num, all: groups, none: none, fr: sp.get('fr') === '1' };
  r.key = [num, groups.map(g => g.join('|')).join(';'), none.join('|'), r.fr ? 1 : 0].join('#');
  r.any = !!(num || groups.length || none.length || r.fr);
  return r;
}
export function keep(title, r) {
  if (!r || !r.any) return true;
  const t = norm(title), t2 = t.replace(/\//g, ' '), has = w => t.includes(' ' + w + ' ') || t2.includes(' ' + w + ' ');
  if (r.num) { const re = numRegex(r.num); if (re && !re.test(t.trim())) return false; }
  for (const g of r.all) if (!g.some(has)) return false;
  if (r.none.some(has)) return false;
  if (r.fr && LANG_OTHER.test(t) && !LANG_FR.test(t)) return false;
  return true;
}

const money = v => {
  const n = Number(v && typeof v === 'object' ? v.value : v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
};
const isEbay = u => /^https:\/\/([a-z0-9-]+\.)*ebay\.[a-z.]{2,6}\//i.test(String(u || ''));
const isImg = u => /^https:\/\/([a-z0-9-]+\.)*ebayimg\.com\//i.test(String(u || ''));

// Lien eBay.fr → lien suivi par eBay Partner Network (rien à faire s'il porte déjà une campagne).
export function affLink(u, campaign) {
  if (!campaign || !isEbay(u) || /[?&]campid=/.test(u)) return u;
  const [base, hash] = String(u).split('#');
  return base + (base.includes('?') ? '&' : '?') + 'mkevt=1&mkcid=1&mkrid=' + EPN_ROT + '&siteid=71&campid=' + campaign + '&toolid=10001&customid=dropicards' + (hash ? '#' + hash : '');
}

// Une annonce de l'API Browse → ce que l'app affiche. Rien sur le vendeur.
export function fromEbay(it, campaign = '') {
  if (!it || typeof it !== 'object') return null;
  const id = String(it.itemId || '').slice(0, 80);
  const title = String(it.title || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const price = money(it.price);
  const url = isEbay(it.itemAffiliateWebUrl) ? it.itemAffiliateWebUrl : isEbay(it.itemWebUrl) ? affLink(it.itemWebUrl, campaign) : '';
  if (!id || !title || price === null || price <= 0 || !url) return null;
  const im = (it.image && it.image.imageUrl) || (Array.isArray(it.thumbnailImages) && it.thumbnailImages[0] && it.thumbnailImages[0].imageUrl) || '';
  const so = Array.isArray(it.shippingOptions) ? it.shippingOptions.find(o => o && o.shippingCost) : null;
  const loc = it.itemLocation && /^[A-Z]{2}$/.test(String(it.itemLocation.country || '')) ? it.itemLocation.country : '';
  return {
    id: id, title: title, price: price, cur: /^[A-Z]{3}$/.test(String(it.price && it.price.currency || '')) ? it.price.currency : 'EUR',
    ship: so ? money(so.shippingCost) : null, img: isImg(im) ? String(im).replace(/\/s-l\d+\./, '/s-l500.') : '',
    url: url, cond: String(it.condition || '').slice(0, 40), loc: loc
  };
}

// Lien de recherche ebay.fr (annonces en cours), affilié si une campagne est réglée.
export function searchUrl(q, campaign) {
  return affLink('https://www.ebay.fr/sch/i.html?_nkw=' + encodeURIComponent(q), campaign);
}

export function makeHandler(env, fetchImpl = fetch, now = () => Date.now()) {
  const tok = { v: '', exp: 0, wait: null };
  const cache = new Map(), flight = new Map(), ips = new Map();
  const day = { d: '', n: 0 };
  const campaign = () => { const c = String(env('EBAY_CAMPAIGN_ID') || '').trim(); return /^\d{5,15}$/.test(c) ? c : ''; };
  const hasKeys = () => !!(env('EBAY_CLIENT_ID') && env('EBAY_CLIENT_SECRET'));
  const dayMax = () => Number(env('EBAY_DAILY_MAX')) > 0 ? Number(env('EBAY_DAILY_MAX')) : DAY_MAX_DEFAULT;
  const count = () => {
    const d = new Date(now()).toISOString().slice(0, 10);
    if (day.d !== d) { day.d = d; day.n = 0; }
    return day;
  };

  async function get(url, init) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), FETCH_MS);
    try { return await fetchImpl(url, Object.assign({ signal: ctl.signal }, init)); } finally { clearTimeout(t); }
  }

  // Jeton d'application (client_credentials), gardé jusqu'à 2 minutes avant son expiration (2 h chez eBay).
  async function token(force) {
    if (!force && tok.v && now() < tok.exp) return tok.v;
    if (tok.wait) return tok.wait;
    tok.wait = (async () => {
      const basic = btoa(String(env('EBAY_CLIENT_ID')) + ':' + String(env('EBAY_CLIENT_SECRET')));
      count().n++;
      const r = await get(API + '/identity/v1/oauth2/token', { method: 'POST', headers: { Authorization: 'Basic ' + basic, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials&scope=' + encodeURIComponent(SCOPE) });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || !j.access_token) throw Object.assign(new Error('eBay refuse les clés de l’application (code ' + r.status + ').'), { status: 502, code: 'ebay_auth' });
      tok.v = j.access_token; tok.exp = now() + Math.max(60, (Number(j.expires_in) || 7200) - 120) * 1000;
      return tok.v;
    })();
    try { return await tok.wait; } finally { tok.wait = null; }
  }

  async function browse(q, filter, cat) {
    const p = new URLSearchParams({ q: q, limit: String(LIMIT), filter: filter });
    if (cat) p.set('category_ids', cat);
    const c = campaign();
    for (let i = 0; i < 2; i++) {
      const h = { Authorization: 'Bearer ' + await token(i > 0), 'X-EBAY-C-MARKETPLACE-ID': MARKET, 'Accept-Language': 'fr-FR', Accept: 'application/json' };
      if (c) h['X-EBAY-C-ENDUSERCTX'] = 'affiliateCampaignId=' + c + ',affiliateReferenceId=dropicards';
      count().n++;
      const r = await get(API + '/buy/browse/v1/item_summary/search?' + p.toString(), { headers: h });
      if (r.status === 401 && i === 0) { tok.v = ''; continue; }
      const j = await r.json().catch(() => null);
      if (r.status === 400 && cat) return null; // catégorie refusée : la recherche se refait sans elle
      if (r.status === 429) throw Object.assign(new Error('eBay limite les recherches pour le moment.'), { status: 503, code: 'ebay_busy' });
      if (!r.ok || !j) throw Object.assign(new Error('eBay ne répond pas normalement (code ' + r.status + ').'), { status: 502, code: 'ebay_error' });
      return { items: (Array.isArray(j.itemSummaries) ? j.itemSummaries : []).map(it => fromEbay(it, c)).filter(Boolean), total: Number(j.total) || 0 };
    }
    throw Object.assign(new Error('eBay refuse le jeton de l’application.'), { status: 502, code: 'ebay_auth' });
  }

  // Recherche : vendeurs en France d'abord ; si rien, annonces livrables en France. Prix fixe seulement.
  async function search(q, kind, rules) {
    const cat = CATEGORY[kind] || CATEGORY.card;
    const tries = [['buyingOptions:{FIXED_PRICE},itemLocationCountry:FR', cat, true], ['buyingOptions:{FIXED_PRICE},itemLocationCountry:FR', '', true],
      ['buyingOptions:{FIXED_PRICE},deliveryCountry:FR', cat, false]];
    let res = null, fr = true;
    for (const [f, c, isFr] of tries) {
      const r = await browse(q, f, c);
      if (r) { r.raw = r.items.length; r.items = r.items.filter(it => keep(it.title, rules)); }
      if (r && r.items.length) { res = r; fr = isFr; break; }
      if (r && !res) res = r;
    }
    const c = campaign();
    return { ok: true, q: q, kind: kind, items: res ? res.items.slice(0, KEEP) : [], total: res ? (rules && rules.any ? res.items.length : res.total) : 0, checked: !!(rules && rules.any), fr: fr && !!(res && res.items.length), affiliate: !!c, more: searchUrl(q, c), at: new Date(now()).toISOString() };
  }

  async function onSearch(req, url) {
    if (!hasKeys()) return json(503, { ok: false, code: 'no_keys', error: 'Les clés eBay ne sont pas encore réglées sur le serveur.' });
    const kind = url.searchParams.get('kind') === 'sealed' ? 'sealed' : 'card';
    const q = cleanQuery(url.searchParams.get('q'), kind);
    if (!q) return json(400, { ok: false, code: 'bad_query', error: 'Recherche vide.' });
    const ip = String(req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || '?').split(',')[0].trim();
    const t = now(), w = ips.get(ip) || { t: t, n: 0 };
    if (t - w.t > 60e3) { w.t = t; w.n = 0; }
    w.n++; ips.set(ip, w);
    if (ips.size > 5000) ips.clear();
    if (w.n > IP_MAX) return json(429, { ok: false, code: 'too_many', error: 'Trop de recherches, réessaie dans une minute.' });
    const rules = readRules(url.searchParams);
    const key = kind + '|' + q.toLowerCase() + '|' + rules.key;
    const hit = cache.get(key);
    if (hit && t - hit.at < CACHE_MS) return json(200, Object.assign({ cached: true }, hit.body), 'public, max-age=300');
    if (count().n >= dayMax()) return json(503, { ok: false, code: 'ebay_busy', error: 'Le nombre de recherches eBay du jour est atteint. Réessaie demain.' });
    let p = flight.get(key);
    if (!p) {
      p = search(q, kind, rules);
      flight.set(key, p);
      p.finally(() => flight.delete(key)).catch(() => {});
    }
    const body = await p;
    cache.set(key, { at: now(), body: body });
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return json(200, body, 'public, max-age=300');
  }

  async function onState(url) {
    const out = { ok: hasKeys(), cles: hasKeys() ? 'présentes' : 'absentes (EBAY_CLIENT_ID, EBAY_CLIENT_SECRET)', campagne: campaign() ? 'réglée : liens affiliés' : 'aucune : liens normaux',
      appels_du_jour: count().n, limite_du_jour: dayMax(), recherches_en_cache: cache.size };
    if (url.searchParams.get('test') === '1' && hasKeys()) {
      try { await token(true); out.jeton = 'OK : eBay accepte les clés.'; } catch (e) { out.ok = false; out.jeton = (e && e.message) || 'échec'; }
    }
    return json(200, out);
  }

  return async req => {
    try {
      const url = new URL(req.url), path = url.pathname.replace(/\/+$/, '');
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, OPTIONS' } });
      if (req.method === 'GET' && /\/ebay\/search$/.test(path)) return await onSearch(req, url);
      if (req.method === 'GET' && /\/ebay(\/etat)?$/.test(path)) return await onState(url);
      return json(404, { ok: false, error: 'Chemin inconnu' });
    } catch (e) {
      const msg = e && e.name === 'AbortError' ? 'eBay n’a pas répondu à temps.' : (e && e.message) || 'Erreur du serveur.';
      return json(e && e.status ? e.status : 500, { ok: false, code: (e && e.code) || 'error', error: msg });
    }
  };
}

if (typeof Deno !== 'undefined') Deno.serve(makeHandler(k => Deno.env.get(k)));
