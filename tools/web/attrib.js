  // ——— Attribution Apple Ads de l'app iPhone (2026-12-17, porteur : « savoir quels utilisateurs iOS viennent d'Apple Ads,
  // et quel mot-clé / campagne, pour calculer le coût par abonné DropiPass et par achat de PA ») ———
  // Seulement dans l'app iPhone (storeIos) à partir de la version 1.2, qui contient le module natif AdAttribution
  // (mobile/ios/App/App/AdAttributionPlugin.swift). Au premier lancement après l'installation, et une seule fois, le
  // téléphone donne un jeton d'attribution (framework AdServices d'Apple : aucun identifiant publicitaire, aucune
  // demande de suivi). Il est envoyé avec un numéro d'installation tiré au hasard sur le téléphone à la fonction
  // « attribution » du serveur (tools/supabase/functions/attribution), qui le donne à Apple et range la réponse
  // (054_attribution_apple_ads.sql). Joueur pas encore connecté : le numéro d'installation est gardé, et l'installation
  // est reliée au compte dès la connexion ou la création du compte.
  // Le jeton vaut 24 h. Tant qu'Apple n'a pas répondu, l'app réessaie de plus en plus rarement (ADS.WAIT), avec un nouveau
  // jeton quand l'ancien a expiré, pendant 30 jours (2026-12-28 : avant, 6 essais en quelques minutes puis abandon définitif ;
  // les installations perdues ainsi sont reprises une fois).
  // Rien n'est affiché au joueur. Mémoire sur l'appareil : pkm-ads-v1.
  // Ce module partage la portée des autres : ses noms commencent par ADS ou ads.
  const ADS = { busy: false, timer: 0, K: 'pkm-ads-v1', TTL: 23 * 3600e3, LIFE: 30 * 24 * 3600e3, INV: 3, V: 2,
    WAIT: [60e3, 5 * 60e3, 30 * 60e3, 2 * 3600e3, 6 * 3600e3, 24 * 3600e3] };
  const adsLoad = () => { try { const v = JSON.parse(localStorage.getItem(ADS.K) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
  const adsSave = v => { try { localStorage.setItem(ADS.K, JSON.stringify(v)); } catch (e) { /* stockage plein ou interdit */ } };
  const adsPlugin = () => {
    const c = window.Capacitor;
    return (c && c.Plugins && c.Plugins.AdAttribution && typeof c.Plugins.AdAttribution.token === 'function') ? c.Plugins.AdAttribution : null;
  };
  const adsUuid = () => {
    try { if (crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* ancien navigateur */ }
    const b = new Uint8Array(16);
    try { crypto.getRandomValues(b); } catch (e) { for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256); }
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  const ADS_FINAL = { attributed: 1, organic: 1, invalid: 1 };
  // Jeton du compte connecté, sinon null (jamais d'erreur : un échec se rattrape à la prochaine ouverture).
  const adsUser = async () => {
    if (typeof Cloud === 'undefined' || !Cloud.on() || !Cloud.signedIn()) return null;
    try { return await Cloud.token(); } catch (e) { return null; }
  };
  const adsPost = async (route, body, tok) => {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 40000) : 0; // Apple peut faire attendre 15 s (3 essais à 5 s)
    try {
      const res = await fetch(Cloud.url + '/functions/v1/attribution/' + route, { method: 'POST', cache: 'no-store',
        headers: { apikey: Cloud.key, Authorization: 'Bearer ' + (tok || Cloud.key), 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined });
      const j = await res.json().catch(() => null);
      return res.ok && j && j.ok ? j : null;
    } catch (e) { return null; } finally { if (timer) clearTimeout(timer); }
  };
  const adsTick = async () => {
    if (ADS.busy || typeof storeIos === 'undefined' || !storeIos || typeof Cloud === 'undefined' || !Cloud.on()) return;
    let s = adsLoad();
    const plugin = adsPlugin();
    if (!s && !plugin) return; // app 1.0 ou 1.1 : pas de module AdAttribution
    ADS.busy = true;
    try {
      if (!s) { s = { id: adsUuid(), st: 'new', linked: false, n: 0, v: ADS.V, t0: Date.now() }; adsSave(s); }
      // Installations abandonnées trop tôt par l'ancienne version : une nouvelle chance, avec un nouveau jeton.
      if (s.v !== ADS.V) {
        s.v = ADS.V; s.t0 = Date.now(); s.n = 0; delete s.asked;
        if (s.st === 'gone' || s.st === 'invalid') { s.st = 'new'; delete s.tok; }
        adsSave(s);
      }
      if (s.st === 'gone') return;
      if (!ADS_FINAL[s.st]) {
        if (Date.now() - s.t0 > ADS.LIFE) { delete s.tok; s.st = 'gone'; adsSave(s); return; }
        if (s.next && Date.now() < s.next) return;
        // Prochain essai noté avant l'envoi : une app fermée pendant l'essai ne le refait pas en boucle.
        s.next = Date.now() + ADS.WAIT[Math.min(s.n || 0, ADS.WAIT.length - 1)];
        s.n = (s.n || 0) + 1; adsSave(s);
        // 1. Le jeton, demandé au téléphone quand il n'y en a pas, ou plus de valable.
        if (!s.tok || Date.now() - (s.at || 0) > ADS.TTL) {
          delete s.tok;
          try { const r = plugin && await plugin.token(); if (r && r.token) { s.tok = String(r.token); s.at = Date.now(); } } catch (e) { /* simulateur, iOS trop ancien, réseau absent */ }
          adsSave(s);
          if (!s.tok) return;
        }
        // 2. Envoi au serveur.
        const j = await adsPost('token', { installId: s.id, token: s.tok }, await adsUser());
        if (!j) return;
        s.st = j.status || 'pending';
        s.linked = !!j.linked;
        // Jeton refusé : un autre est demandé au prochain essai, 3 fois au plus.
        if (s.st === 'invalid') { delete s.tok; s.inv = (s.inv || 0) + 1; if (s.inv < ADS.INV) s.st = 'pending'; }
        if (ADS_FINAL[s.st]) { delete s.tok; delete s.next; } // le jeton ne sert plus
        adsSave(s);
      }
      // 3. Installation rangée mais pas encore reliée : rattachement dès qu'un compte est connecté.
      if (ADS_FINAL[s.st] && !s.linked) {
        const tok = await adsUser();
        if (!tok) return;
        const j = await adsPost('link', { installId: s.id }, tok);
        if (!j) return;
        if (j.known === false) { s.st = 'new'; s.n = 0; delete s.next; adsSave(s); return; } // le serveur ne la connaît pas : tout reprendre
        s.linked = true; // relié à ce compte, ou déjà relié à un autre (une installation ne change jamais de compte)
        adsSave(s);
      }
    } finally { ADS.busy = false; }
  };
  // Au lancement (après le chargement de l'app), au retour dans l'app, et chaque minute quand un essai est dû ou qu'un
  // rattachement attend un compte connecté.
  const adsNeedsWork = () => {
    const s = adsLoad();
    if (!s || (s.st === 'gone' && s.v === ADS.V)) return false;
    if (s.v !== ADS.V) return true;
    return ADS_FINAL[s.st] ? !s.linked && typeof Cloud !== 'undefined' && Cloud.signedIn() : !(s.next && Date.now() < s.next);
  };
  if (typeof storeIos !== 'undefined' && storeIos) {
    setTimeout(() => { adsTick(); }, 4000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && adsNeedsWork()) adsTick(); });
    ADS.timer = setInterval(() => { if (document.visibilityState === 'visible' && adsNeedsWork()) adsTick(); }, 60000);
  }
  try { if (/[?&]debug\b/.test(location.search)) window.__pkmAds = { tick: adsTick, load: adsLoad, ADS: ADS }; } catch (e) { /* adresse sans paramètres */ }
