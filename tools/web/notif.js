  // ——— Notifications (2026-10-29, demande du porteur) ———
  // Mon profil › « Notifications » : l'utilisateur coche ce qui le prévient. Par défaut tout est coché :
  // - PA du jour prêts à récupérer (pa.js) ;
  // - Booster PK prêt à ouvrir, pièce prête à lancer (games.js, selon les délais du grade) ;
  // - sorties et boutiques suivies (alertes de start.js, déjà calculées à l'ouverture de l'app).
  // Les rappels sont calculés sur l'appareil : à l'ouverture de l'app, puis chaque minute tant qu'elle est ouverte ou en
  // arrière-plan, et au retour dessus ; depuis le 2026-11-22, jamais de notification du téléphone quand l'app est à
  // l'écran (voir notifTick). Chaque rappel n'est montré qu'une fois par cycle (« notifDone », enregistré) :
  // une fois par jour pour les PA, une fois par booster ou lancer pour les jeux. Notification du téléphone si
  // l'utilisateur l'a autorisée (bouton dans la rubrique), par le service worker quand il est là (iPhone : app ajoutée
  // à l'écran d'accueil, iOS 16.4 et plus), et pastille avec le nombre de rappels sur l'icône de l'app (Badging API).
  // App fermée : envoi par le serveur (Web Push, 2026-11-20, porteur : « je veux que l'utilisateur reçoive une notif sur
  // son téléphone dès que les jeux sont de nouveau disponibles ») : le téléphone autorisé et connecté s'inscrit (pushSync,
  // fonction « push » et 036_notifications_push.sql), ses cases partent au serveur (push_prefs_set) ; le serveur envoie
  // jeux prêts, PA du jour et relances d'absence (72 h, 7 jours), rien entre 22 h et 9 h. Les rappels calculés ici restent
  // quand l'app est ouverte, avec les mêmes étiquettes (« pkm-booster »…) : le téléphone remplace, il ne double pas.
  // Apps iPhone et Android (2027-01-02, porteur : « toute notification Android et Apple ») : module natif
  // PushNotifications (iPhone 1.5, Android 1.2.0) ; le jeton du téléphone est enregistré comme une adresse d'envoi
  // (api.push.apple.com/3/device/…, fcm.googleapis.com/native/…) et la fonction « push » écrit à Apple ou à Google. App plus
  // ancienne, ou Android fabriquée sans Firebase (module « Widget », infos().push) : texte « avec la prochaine mise à jour ».
  // Ce module partage la portée des autres : ses noms commencent par NT_ ou nt.
  const NT_KINDS = [
    { k: 'pa', label: 'PA à récupérer', sub: 'Chaque jour dès minuit, quand tes points d’Aura t’attendent' },
    { k: 'booster', label: 'Booster PK prêt', sub: 'Quand ton Booster PK gratuit peut être ouvert' },
    { k: 'coin', label: 'Cartes éclair prêt', sub: 'Quand tu peux rejouer pour gagner des PK' },
    // Safari éclair (2026-11-14, porteur) : quand une nouvelle partie est possible (délai du grade, safari.js).
    { k: 'safari', label: 'Safari éclair prêt', sub: 'Quand tu peux rejouer au Safari éclair' },
    // Récapitulatif du dimanche (2027-01-02, porteur) : recap.js et 090 ; la case part avec la valeur (recap_set).
    { k: 'recap', label: 'Récapitulatif du dimanche', sub: 'Le dimanche soir : ta collection sur la semaine et ta carte star' },
    { k: 'alerts', label: 'Sorties et boutiques suivies', sub: 'Le jour d’une sortie que tu suis, la veille pour tes boutiques' },
    // Alerte « Je la cherche » (2026-12-04, porteur) : envoyée par le serveur (047) quand une carte de ma liste arrive
    // dans la vitrine d'un dresseur (Pour trade ou à vendre).
    { k: 'wants', label: 'Une carte que je cherche est dispo', sub: 'Quand une carte de « Je cherche » arrive dans la vitrine d’un dresseur' }
  ].filter(x => x.k !== 'wants' || VIT_ON); // « Ma vitrine » mise de côté (catalog.js, VIT_ON)
  const ntProto = Component.prototype;
  const ntOn = (s, k) => !(s.notif && s.notif[k] === false);
  const ntCan = () => typeof Notification !== 'undefined';
  // État du module natif : autorisation lue au démarrage, jeton du téléphone, attente de l'enregistrement.
  const NTN = { perm: 'default', ready: false, token: '', wait: null, test: 0, init: false };
  const ntPlugin = () => {
    try { const p = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications; return typeof storeNative !== 'undefined' && storeNative && p && typeof p.register === 'function' ? p : null; } catch (e) { return null; }
  };
  const ntNat = () => (NTN.ready ? ntPlugin() : null);
  const ntRead = r => { const v = r && r.receive; NTN.perm = v === 'granted' || v === 'denied' ? v : 'default'; return NTN.perm; };
  const ntEndpoint = t => (storeIos ? 'https://api.push.apple.com/3/device/' : 'https://fcm.googleapis.com/native/') + t;
  const ntPerm = () => { if (ntNat()) return NTN.perm; try { return ntCan() ? Notification.permission : 'unsupported'; } catch (e) { return 'unsupported'; } };
  // Web Push : iPhone seulement depuis l'app ajoutée à l'écran d'accueil (iOS 16.4 et plus) ; app Android du Play Store
  // (WebView) pas encore (Firebase à venir, store.js).
  const ntIos = () => { try { return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); } catch (e) { return false; } };
  const ntStandalone = () => { try { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; } catch (e) { return false; } };
  const ntStore = () => typeof storeNative !== 'undefined' && !!storeNative; // app Android ou iPhone : pas de Web Push dans la vue de l'app
  const ntPushCan = () => { try { return !!ntNat() || !ntStore() && !!navigator.serviceWorker && 'PushManager' in window && ntCan(); } catch (e) { return false; } };
  const ntCloud = () => typeof Cloud !== 'undefined' && Cloud.on() && Cloud.signedIn();
  const ntKey = k => { const t = String(k).replace(/-/g, '+').replace(/_/g, '/'); const b = atob(t + '='.repeat((4 - (t.length % 4)) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
  const ntPrefs = s => NT_KINDS.filter(x => x.k !== 'recap').reduce((o, x) => { o[x.k] = ntOn(s, x.k); return o; }, {});
  // Rappels prêts maintenant : [{ key, cycle, title, text }] ; « cycle » change à chaque nouveau rappel.
  ntProto.notifDue = function (s) {
    const out = [];
    if (ntOn(s, 'pa')) {
      const n = paPending(s);
      if (n) out.push({ key: 'pa', cycle: paToday(), title: 'PA dispo aujourd’hui', text: '+' + n.gain + ' PA à récupérer dans Dropicards' });
    }
    const g = s.games || {}, P = this.perks();
    if (ntOn(s, 'booster') && g.boosterAt && gmWait(g.boosterAt, gmBoosterMs(this)) === 0)
      out.push({ key: 'booster', cycle: g.boosterAt, title: 'Booster PK prêt', text: 'Ton Booster PK gratuit peut être ouvert' });
    if (ntOn(s, 'coin') && P.coinH && g.coinAt && gmWait(g.coinAt, gmCoinMs(this)) === 0)
      out.push({ key: 'coin', cycle: g.coinAt, title: 'Cartes éclair prêt', text: 'Tu peux rejouer à Cartes éclair pour gagner des PK' });
    if (ntOn(s, 'safari') && g.safariAt && this.sfHours && this.sfHours() && !this.sfLocked() && this.sfWaitMs() === 0)
      out.push({ key: 'safari', cycle: g.safariAt, title: 'Safari éclair prêt', text: 'Tu peux rejouer au Safari éclair pour gagner des PK' });
    return out;
  };
  const ntShow = (title, body, tag) => {
    if (ntStore()) return; // apps : seul le serveur prévient
    const opt = { body: body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: tag };
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
        navigator.serviceWorker.getRegistration().then(reg => { if (reg && reg.showNotification) reg.showNotification(title, opt); else new Notification(title, opt); })
          .catch(() => { try { new Notification(title, opt); } catch (e) { /* refusée */ } });
      } else new Notification(title, opt);
    } catch (e) { /* notifications indisponibles */ }
  };
  // Vérifie les rappels : pastille de l'icône (nombre de rappels prêts) et notification des nouveaux.
  // Plus de notification du téléphone quand l'app est à l'écran (2026-11-22, porteur : « j'ai les notifs dès que je me
  // connecte et je ne veux pas ça ») : à l'ouverture, les rappels déjà prêts sont seulement notés comme vus (pastilles
  // dans l'app et sur l'icône). App en arrière-plan : notification calculée ici seulement si ce téléphone ne reçoit pas
  // encore celles du serveur (pushOn) ; sinon c'est le serveur qui prévient, app fermée.
  const ntVisible = () => { try { return document.visibilityState === 'visible'; } catch (e) { return true; } };
  ntProto.notifTick = function () {
    const s = this.st(), due = this.notifDue(s);
    try {
      if (due.length && navigator.setAppBadge) navigator.setAppBadge(due.length).catch(() => {});
      else if (!due.length && navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {});
    } catch (e) { /* pastille indisponible */ }
    const done = s.notifDone || {}, fresh = due.filter(d => done[d.key] !== d.cycle);
    if (!fresh.length) return;
    if (ntPerm() === 'granted' && !ntVisible() && !s.pushOn) fresh.forEach(d => ntShow(d.title, d.text, 'pkm-' + d.key));
    const next = Object.assign({}, done);
    fresh.forEach(d => { next[d.key] = d.cycle; });
    this.setState({ notifDone: next });
  };
  // Inscription de ce téléphone pour l'envoi par le serveur (une fois par ouverture, puis à chaque autorisation) :
  // clé publique du serveur, abonnement du navigateur, adresse d'envoi et cases cochées enregistrées (push_subscribe).
  ntProto.pushSync = function (opt) {
    opt = opt || {};
    if (!ntPushCan() || ntPerm() !== 'granted' || !ntCloud()) return Promise.resolve(null);
    if (this._pushBusy) return this._pushBusy;
    const s = this.st();
    this._pushBusy = (ntNat() ? this.ntToken().then(t => ({ toJSON: () => ({ endpoint: ntEndpoint(t), keys: { p256dh: 'A'.repeat(87), auth: 'A'.repeat(22) } }) })) : navigator.serviceWorker.ready
      .then(reg => reg.pushManager.getSubscription().then(sub => sub || fetch(Cloud.url + '/functions/v1/push/key', { headers: { apikey: Cloud.key, Authorization: 'Bearer ' + Cloud.key } })
        .then(r => (r.ok ? r.json() : Promise.reject(new Error('clé'))))
        .then(k => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: ntKey(k.key) })))))
      .then(sub => {
        const j = sub.toJSON();
        return Cloud.rpc('push_subscribe', { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, ua: String(navigator.userAgent || '').slice(0, 300), prefs: ntPrefs(s) });
      })
      .then(() => { this.setState({ pushOn: true }); if (opt.test) this.pushTest(true); return true; })
      .catch(() => { this.setState({ pushOn: false }); return null; })
      .then(v => { this._pushBusy = null; return v; });
    return this._pushBusy;
  };
  // Apps : jeton donné par Apple ou Google (événement « registration » du module), 20 secondes au plus.
  ntProto.ntToken = function () {
    return new Promise((done, fail) => {
      const t = setTimeout(() => fail(new Error('jeton')), 20000);
      NTN.wait = v => { clearTimeout(t); NTN.wait = null; if (v) done(v); else fail(new Error('jeton')); };
      Promise.resolve(ntPlugin().register()).catch(() => NTN.wait && NTN.wait(''));
    });
  };
  // Apps : écoute du module, puis autorisation actuelle. Firebase absent (Android) : le module n'est jamais appelé, il ferme
  // l'app sinon.
  ntProto.ntNative = async function () {
    const p = ntPlugin();
    if (!p || NTN.init) return;
    NTN.init = true;
    try {
      const w = window.Capacitor.Plugins.Widget, i = w && typeof w.infos === 'function' ? await w.infos() : null;
      if (!i || i.push !== true) return;
      p.addListener('registration', r => { NTN.token = String((r && r.value) || ''); if (NTN.wait) NTN.wait(NTN.token); });
      p.addListener('registrationError', () => { if (NTN.wait) NTN.wait(''); });
      // App à l'écran : rien ne s'affiche (règle du 2026-11-22) ; l'essai est confirmé par un message dans l'app.
      p.addListener('pushNotificationReceived', () => { if (Date.now() - NTN.test < 60000) { NTN.test = 0; this.setState({ toast: 'Ça marche : ce téléphone reçoit les notifications' }); } });
      p.addListener('pushNotificationActionPerformed', a => this.ntOpenUrl(((a && a.notification && a.notification.data) || {}).u));
      if (!storeIos && p.createChannel) await p.createChannel({ id: 'rappels', name: 'Rappels', description: 'Jeux prêts, sorties suivies, récapitulatif du dimanche', importance: 4 });
      ntRead(await p.checkPermissions());
      NTN.ready = true;
      this.setState({ ntPerm: NTN.perm });
    } catch (e) { /* module indisponible */ }
  };
  // Déconnexion (cloud.js) : adresse de ce téléphone à retirer du compte.
  const ntLeave = () => (NTN.token ? ntEndpoint(NTN.token) : '');
  // Alerte créée (sortie, boutique, calendrier) : autorisation demandée à ce moment-là si elle ne l'a jamais été.
  const ntAskQuiet = app => {
    try {
      if (ntPerm() !== 'default') return;
      const p = ntNat();
      if (p) p.requestPermissions().then(r => { if (ntRead(r) === 'granted') app.pushSync(); app.setState({ ntPerm: NTN.perm }); }).catch(() => {});
      else if (ntCan()) Promise.resolve(Notification.requestPermission()).then(v => { if (v === 'granted') app.pushSync(); }).catch(() => {});
    } catch (e) { /* rien */ }
  };
  // Notification de test envoyée par le serveur vers mes appareils (une toutes les 10 minutes au plus).
  ntProto.pushTest = function (quiet) {
    if (!ntCloud()) return Promise.resolve(null);
    NTN.test = Date.now();
    return Cloud.token().then(tk => fetch(Cloud.url + '/functions/v1/push/test', { method: 'POST', headers: { apikey: Cloud.key, Authorization: 'Bearer ' + tk } }))
      .then(r => r.json().catch(() => ({})).then(j => {
        if (!quiet || !r.ok) this.setState({ toast: r.ok ? 'Notification de test envoyée : elle arrive dans quelques secondes' : (j && j.error) || 'Envoi impossible pour le moment' });
        return r.ok;
      }))
      .catch(() => { if (!quiet) this.setState({ toast: 'Envoi impossible pour le moment' }); return false; });
  };
  ntProto.notifInit = function () {
    if (this.ntTimer) return;
    const tick = () => { try { this.notifTick(); } catch (e) { /* rien */ } };
    this.ntTimer = setInterval(tick, 60000);
    try { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); }); } catch (e) { /* rien */ }
    setTimeout(tick, 2500);
    this.ntNative();
    setTimeout(() => { this.pushSync(); }, 3500);
    // Retour dans l'app après un passage par les réglages du téléphone : autorisation relue.
    try {
      document.addEventListener('visibilitychange', () => {
        const p = ntNat(), was = NTN.perm;
        if (!p || document.visibilityState !== 'visible') return;
        Promise.resolve(p.checkPermissions()).then(r => { if (ntRead(r) !== was) { this.setState({ ntPerm: NTN.perm }); this.pushSync(); } }).catch(() => {});
      });
    } catch (e) { /* rien */ }
    // Toucher une notification du serveur, app déjà ouverte : le service worker dit où aller (Jeux ou accueil).
    try {
      if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => {
        const d = e.data || {};
        if (d.type === 'pkm-open') this.ntOpenUrl(d.url);
      });
    } catch (e) { /* rien */ }
  };
  ntProto.ntOpenUrl = function (url) {
    const m = /[?&]cherche=([A-Za-z0-9._-]{1,60})/.exec(String(url || ''));
    if (m && typeof this.vtWantOpen === 'function') { this.vtWantOpen(m[1]); return; }
    this.setState({ screen: /#marche/.test(String(url || '')) ? 'market' : 'home', stack: [] });
  };
  ntProto.notifSet = function (k, on) {
    const s = this.st(), n = Object.assign({}, s.notif || {});
    n[k] = on;
    // Rappel déjà prêt au moment où on le recoche : pas de notification tout de suite (il reste sur l'icône).
    const done = Object.assign({}, s.notifDone || {});
    if (on) this.notifDue(Object.assign({}, s, { notif: n })).filter(d => d.key === k).forEach(d => { done[d.key] = d.cycle; });
    this.setState({ notif: n, notifDone: done, toast: (on ? 'Activé : ' : 'Désactivé : ') + NT_KINDS.find(x => x.k === k).label });
    if (k !== 'recap' && ntCloud()) { const p = {}; p[k] = on; Cloud.rpc('push_prefs_set', { prefs: p }).catch(() => {}); }
  };
  ntProto.notifAsk = function () {
    const nat = ntNat();
    if (!nat && !ntCan()) return;
    try {
      Promise.resolve(nat ? nat.requestPermissions().then(ntRead) : Notification.requestPermission()).then(p => {
        this.setState({ ntPerm: p, toast: p === 'granted' ? 'Notifications autorisées sur ce téléphone' : 'Notifications refusées : tu peux les autoriser dans les réglages du ' + (nat ? 'téléphone' : 'navigateur') });
        if (p === 'granted') { this.notifTick(); this.pushSync({ test: true }); }
      }).catch(() => {});
    } catch (e) { /* rien */ }
  };
  ntProto.vNotif = function (s) {
    const perm = ntPerm(), soon = ntStore() && !ntNat(); // app sans le module, ou pas encore reliée à Firebase
    const nOn = NT_KINDS.filter(x => ntOn(s, x.k)).length;
    return {
      // Fenêtre glissée ouverte depuis la ligne « Notifications » de Mon profil (2026-11-14, porteur).
      open: !!s.ntOpen, openSheet: () => this.setState({ ntOpen: true }), close: () => this.setState({ ntOpen: false }),
      summary: nOn === NT_KINDS.length ? 'Toutes activées' : nOn === 0 ? 'Toutes désactivées' : nOn + ' sur ' + NT_KINDS.length + ' activées',
      entryLabel: 'Notifications, ' + (nOn === NT_KINDS.length ? 'toutes activées' : nOn === 0 ? 'toutes désactivées' : nOn + ' sur ' + NT_KINDS.length + ' activées'),
      items: NT_KINDS.map(x => {
        const on = ntOn(s, x.k);
        return { label: x.label, sub: x.sub, on: on ? 'true' : 'false', cls: 'pkm-nt-sw' + (on ? ' pkm-nt-on' : ''), toggle: () => this.notifSet(x.k, !on) };
      }),
      ask: perm === 'default' && !soon && (!!ntNat() || !(ntIos() && !ntStandalone())), askGo: () => this.notifAsk(),
      state: soon ? 'Les notifications arrivent avec la prochaine mise à jour de l’app. En attendant, elles marchent sur dropicards.fr avec Chrome.'
        : !ntNat() && ntIos() && !ntStandalone() ? 'Sur iPhone, ajoute d’abord Dropicards à ton écran d’accueil (Partager › Sur l’écran d’accueil), puis ouvre l’app depuis cette icône et autorise les notifications.'
        : perm === 'granted' ? (s.pushOn ? 'Notifications actives sur ce téléphone, même quand l’app est fermée.'
          : !ntPushCan() ? 'Notifications autorisées, quand l’app est ouverte : ce navigateur ne reçoit pas celles envoyées app fermée.'
          : ntCloud() ? 'Notifications autorisées sur ce téléphone.' : 'Notifications autorisées. Connecte-toi à ton compte pour les recevoir aussi quand l’app est fermée.')
        : perm === 'denied' ? 'Notifications bloquées : autorise-les dans les réglages du téléphone pour Dropicards.'
        : perm === 'unsupported' ? 'Ce navigateur n’affiche pas de notifications.' : 'Autorise les notifications pour être prévenu même quand l’app est fermée.',
      stateColor: perm === 'granted' && !soon ? '#3DDC84' : perm === 'denied' ? '#F7C77E' : '#C9D3EA',
      canTest: !!s.pushOn && perm === 'granted', test: () => this.pushTest(),
      note: soon ? 'En attendant, les rappels s’affichent quand l’app est ouverte.' : 'Tu es prévenu même quand l’app est fermée, jamais entre 22 h et 9 h. Si tu n’ouvres pas Dropicards pendant 3 jours, puis pendant une semaine, un petit rappel t’est aussi envoyé. Tout se coupe dans les réglages des notifications du téléphone.'
    };
  };
  const ntBaseRender = ntProto.renderVals;
  ntProto.renderVals = function () {
    const r = ntBaseRender.call(this), st = this.st();
    r.nt = this.vNotif(st);
    // Tout message en bas de l'écran s'efface seul (2026-10-30, porteur : « Notifications refusées… » restait affiché
    // pour toujours) : un message posé sans minuteur reçoit celui des autres (flash, 2,8 s).
    if (st.toast && !this._tt) this.flash();
    return r;
  };
