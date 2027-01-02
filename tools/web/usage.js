  // ——— Temps passé sur chaque page, par joueur (2026-12-26, porteur : « du tracking sur combien de temps chaque
  // utilisateur passe sur chaque page exactement et optimiser ça par la suite » ; « Go version par joueur ») ———
  // 1. Accord : question posée à l'inscription (page de l'âge, start.js, depuis le 2027-01-02), sinon une seule
  //    fois sur l'accueil, après le didacticiel ; « Oui » et « Non merci » au même
  //    niveau. Jamais avant 15 ans. La réponse se change dans Réglages › Mesure d'utilisation (« Non » efface tout).
  // 2. Mesure (seulement après un « oui ») : deux fois par seconde, le temps s'ajoute à la page affichée si l'app est
  //    visible et si l'écran a été touché il y a moins d'une minute (5 minutes au scan et en pré-gradation, où l'on
  //    tient le téléphone sans le toucher). Envoi toutes les 30 s et au passage en arrière-plan (page_track, 059).
  //    Seul le nom de la page part : jamais la carte, la recherche ni la position.
  // 3. Admin : section « Temps par page » et bouton « Voir ses pages » de chaque joueur.
  // Sans 059 sur le serveur : aucune question, aucune mesure. Noms de ce module : UG_, UG ou ug.
  // 4. Pages vues (2027-01-02, porteur : « que ce soit automatique »), voir UGC plus bas : totaux anonymes de tout le
  //    monde, sans question, envoyés sans le compte (page_count, 075). Rien à voir avec 1 à 3, qui ne changent pas.
  const ugProto = Component.prototype;
  const UG_PAGES = {
    home: 'Accueil', series: 'Toutes les séries', extension: 'Une extension', fiche: 'Fiche d’une carte ou d’un produit', recherche: 'Recherche',
    scan: 'Scan', scelle: 'Catalogue du scellé', 'pre-gradation': 'Pré-gradation', jeux: 'Jeux à PK', safari: 'Safari éclair (partie)',
    'cartes-eclair': 'Cartes éclair (partie)', pokedex: 'Pokédex', pkshop: 'PK shop', dropipass: 'Offre DropiPass', 'recharge-pa': 'Recharger mes PA',
    ligue: 'Ma ligue', vitrine: 'Vitrine des partenaires', parrainage: 'Parrainer un ami', calendrier: 'Calendrier JCC', radar: 'Radar', points: 'Mes points',
    profil: 'Mon profil', avatar: 'Mon avatar', grades: 'Information sur les grades', reglages: 'Réglages', 'infos-legales': 'Informations légales',
    messages: 'Mes messages', dresseur: 'Carte d’un dresseur', didacticiel: 'Didacticiel', sorties: 'Sorties', boutiques: 'Boutiques', annonces: 'Annonces', classeur: 'Classeur en grand', statistiques: 'Statistiques de ma collection', partage: 'Image à partager'
  };
  const UG_SCREENS = { home: 'home', sets: 'series', collection: 'series', set: 'extension', item: 'fiche', product: 'fiche', search: 'recherche', scan: 'scan', sealed: 'scelle',
    pregrade: 'pre-gradation', pkshop: 'pkshop', radar: 'radar', territory: 'boutiques', store: 'boutiques', profile: 'profil', avatar: 'avatar', grade: 'grades', tiers: 'grades',
    settings: 'reglages', releases: 'sorties', annonces: 'annonces' };
  // Page affichée, fenêtres par-dessus comprises (la plus haute d'abord) ; '' : rien à compter (accueil d'inscription, Admin).
  const ugPage = s => {
    if (!s || s.onb > 0 || s.admSheet) return '';
    if (s.tutoStep >= 0) return 'didacticiel';
    if (s.legal) return 'infos-legales';
    if (s.premOpen) return 'dropipass';
    if (s.paStore) return 'recharge-pa'; // pas paShop : c'est l'état de la 1re recharge, toujours présent dans l'app iPhone
    if (s.points) return 'points';
    if (s.sfOpen) return 'safari';
    if (s.skOpen === 'memo') return 'cartes-eclair';
    if (s.qmOpen) return 'messages';
    if (s.fiId) return 'fiche';
    if (s.hbStats) return 'statistiques';
    if (s.hbShare) return 'partage';
    if (s.pcCard) return 'dresseur';
    if (s.screen === 'market') return s.gameTab === 'dex' ? 'pokedex' : 'jeux';
    if (s.screen === 'coin') return { vit: 'vitrine', par: 'parrainage', cal: 'calendrier' }[s.coinTab] || 'ligue';
    return UG_SCREENS[s.screen] || 'autre';
  };
  const UG_TICK = 500, UG_SEND = 30000, UG_IDLE = 60000, UG_IDLE_CAM = 300000, UG_AWAY = 300000;
  const UG = { app: null, uid: '', state: null, asked: 0, busy: false, off: false, ans: 0, last: 0, act: Date.now(), sess: '', n: 0, cur: null, q: {}, sentAt: 0, away: 0 };
  const ugSid = () => { const a = new Uint8Array(8); crypto.getRandomValues(a); return Array.from(a, x => x.toString(16).padStart(2, '0')).join(''); };
  const ugReset = () => { UG.sess = ''; UG.n = 0; UG.cur = null; UG.q = {}; };
  const ugOnline = () => typeof Cloud !== 'undefined' && Cloud.on() && Cloud.signedIn();
  const ugSet = st => { UG.state = st && typeof st === 'object' ? { allowed: !!st.allowed, ok: st.ok === true ? true : st.ok === false ? false : null } : null; if (UG.app) UG.app.setState({ ugAt: Date.now() }); };
  const ugLoad = () => {
    if (UG.busy || UG.off || Date.now() - UG.asked < 60000) return;
    UG.busy = true; UG.asked = Date.now();
    const uid = UG.uid, ans = UG.ans;
    Cloud.rpc('usage_state').then(st => { UG.busy = false; if (uid === UG.uid && ans === UG.ans && st) ugSet(st); }, e => { UG.busy = false; if (!e || e.code !== 'network') UG.off = true; });
  };
  const ugSend = keep => {
    UG.sentAt = Date.now();
    const list = Object.values(UG.q).filter(v => Math.round(v.ms / 1000) >= 1 && Math.round(v.ms / 1000) !== v.sent).slice(-200);
    if (!list.length || !ugOnline()) return;
    const out = list.map(v => ({ n: v.n, p: v.p, s: Math.round(v.ms / 1000) })), sess = UG.sess;
    Cloud.rpc('page_track', { sid: sess, visits: out }, { keepalive: !!keep }).then(ok => {
      // Accord retiré depuis un autre appareil : on arrête.
      if (ok === false) { ugReset(); if (UG.state) ugSet({ allowed: UG.state.allowed, ok: false }); return; }
      if (sess !== UG.sess) return;
      list.forEach((v, i) => { v.sent = Math.max(v.sent, out[i].s); if (v !== UG.cur && Math.round(v.ms / 1000) === v.sent) delete UG.q[v.n]; });
    }, () => { /* gardé, renvoyé au prochain envoi */ });
  };
  const ugVisible = () => document.visibilityState !== 'hidden';
  // Question : accueil tranquille (aucune fenêtre, didacticiel fini).
  const ugQuiet = s => ugPage(s) === 'home' && s.tuto === 'done' && !(s.tutoStep >= -1) && !s.zoom && !s.sheet && !document.querySelector('[aria-modal="true"], .pkm-ty, .pkm-pas-scrim, #pkm-intro');
  const ugTick = () => {
    const app = UG.app, now = Date.now(), dt = Math.min(1500, now - UG.last);
    UG.last = now;
    if (!app || UG.off) return;
    if (!ugOnline()) { if (UG.uid) { UG.uid = ''; UG.state = null; ugReset(); } return; }
    const uid = (Cloud.session() || {}).uid || '';
    if (uid !== UG.uid) { UG.uid = uid; UG.state = null; UG.asked = 0; ugReset(); }
    if (!ugVisible()) return;
    if (!UG.state) { ugLoad(); return; }
    const s = app.st();
    if (!UG.state.allowed) return;
    if (UG.state.ok === null) {
      if (s.ugAsk) return;
      if (!ugQuiet(s)) { UG.calm = 0; return; }
      UG.calm = (UG.calm || 0) + dt;
      if (UG.calm > 4000) app.setState({ ugAsk: true });
      return;
    }
    if (UG.state.ok !== true) return;
    const p = ugPage(s);
    if (!p) { UG.cur = null; return; }
    if (now - UG.act > (p === 'scan' || p === 'pre-gradation' ? UG_IDLE_CAM : UG_IDLE)) return;
    if (!UG.sess) { UG.sess = ugSid(); UG.n = 0; UG.q = {}; UG.cur = null; }
    if (!UG.cur || UG.cur.p !== p) { UG.cur = { n: UG.n++, p: p, ms: 0, sent: 0 }; UG.q[UG.cur.n] = UG.cur; }
    UG.cur.ms += dt;
    if (now - UG.sentAt > UG_SEND) ugSend(false);
  };
  // ——— Pages vues : totaux anonymes ———
  // Nombre d'ouvertures et secondes par page, additionnés dans la mémoire de l'app puis envoyés chaque minute et au
  // passage en arrière-plan, SANS le jeton du compte, sans numéro de séance, ni heure, ni ordre des pages : le serveur
  // ajoute aux totaux du jour et ne sait pas qui envoie. Rien n'est écrit sur le téléphone. Pas comptés :
  //   - un joueur qui a répondu « Non » à la mesure : son refus vaut aussi ici ;
  //   - l'app iPhone sans « Oui » : Apple demande l'accord même pour des mesures anonymes (App Review 5.1.1 ii) ;
  //   - les comptes admin, l'app montrée dans la page /decouvrir/, et toute autre adresse que dropicards.fr (essais).
  const UGC_SEND = 60000, UGC_OPEN = 1000; // une page affichée moins d'une seconde n'est pas « ouverte »
  const UGC = { q: {}, cur: null, last: Date.now(), sentAt: Date.now(), off: false };
  const ugcHere = () => { try { return window.self === window.top && (Cloud.url !== CLOUD_URL || /^(www\.)?dropicards\.fr$/.test(location.hostname)); } catch (e) { return false; } };
  // true : compter et envoyer ; null : compter en attendant la réponse du serveur sur l'accord ; false : ne rien compter.
  const ugcMay = () => {
    if (UGC.off || typeof Cloud === 'undefined' || !Cloud.on() || !ugcHere()) return false;
    if (!Cloud.signedIn()) return !storeIos;
    if (Cloud.isAdmin() || UG.off) return false;
    if (!UG.state || UG.uid !== (Cloud.session() || {}).uid) return null;
    return UG.state.ok === true || (UG.state.ok === null && !storeIos);
  };
  const ugcSend = keep => {
    UGC.sentAt = Date.now();
    const may = ugcMay();
    if (may === false) UGC.q = {};
    if (!may) return;
    const out = Object.keys(UGC.q).map(p => ({ p: p, o: UGC.q[p].o, s: Math.floor(UGC.q[p].ms / 1000) })).filter(x => x.o || x.s).slice(0, 60);
    if (!out.length) return;
    // Retiré de la file dès l'envoi (jamais compté deux fois), remis seulement si le réseau a manqué.
    const add = k => out.forEach(x => { const v = UGC.q[x.p] || (UGC.q[x.p] = { o: 0, ms: 0 }); v.o += k * x.o; v.ms += k * x.s * 1000; });
    add(-1);
    Cloud.rpcPublic('page_count', { pages: out }, { keepalive: !!keep }).catch(e => { if (e && e.code === 'network') add(1); else if (e && e.code === 'not_installed') { UGC.off = true; UGC.q = {}; } });
  };
  const ugcTick = () => {
    const now = Date.now(), dt = Math.max(0, Math.min(1500, now - UGC.last));
    UGC.last = now;
    if (!UG.app || !ugVisible()) return;
    if (ugcMay() === false) { UGC.q = {}; UGC.cur = null; return; }
    const p = ugPage(UG.app.st());
    if (!p) { UGC.cur = null; return; }
    if (now - UG.act > (p === 'scan' || p === 'pre-gradation' ? UG_IDLE_CAM : UG_IDLE)) return;
    if (!UGC.cur || UGC.cur.p !== p) UGC.cur = { p: p, ms: 0, seen: false };
    const c = UGC.cur;
    c.ms += dt;
    if (!c.seen && c.ms < UGC_OPEN) return;
    const v = UGC.q[p] || (UGC.q[p] = { o: 0, ms: 0 });
    if (c.seen) v.ms += dt; else { c.seen = true; v.o++; v.ms += c.ms; }
    if (now - UGC.sentAt > UGC_SEND) ugcSend(false);
  };
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    ['pointerdown', 'touchmove', 'wheel', 'keydown'].forEach(t => window.addEventListener(t, () => { UG.act = Date.now(); }, { passive: true, capture: true }));
    const hide = () => { if (UG.sess) ugSend(true); ugcSend(true); if (!UG.away) UG.away = Date.now(); };
    document.addEventListener('visibilitychange', () => {
      if (!ugVisible()) { hide(); return; }
      // Retour après plus de 5 minutes : nouvelle séance.
      if (UG.away && Date.now() - UG.away > UG_AWAY) { ugReset(); UGC.cur = null; }
      UG.away = 0; UG.last = UGC.last = UG.act = Date.now();
    });
    window.addEventListener('pagehide', hide);
    UG.last = UG.sentAt = Date.now();
    setInterval(() => { ugTick(); ugcTick(); }, UG_TICK);
  }
  // Réponse du joueur. Refus : la mesure s'arrête tout de suite, même si le serveur ne répond pas encore.
  ugProto.ugAnswer = function (yes) {
    const before = UG.state;
    UG.ans++;
    if (!yes) { ugReset(); UGC.q = {}; UGC.cur = null; }
    this.setState({ ugAsk: false });
    UG.state = { allowed: true, ok: !!yes };
    return Cloud.rpc('usage_consent', { yes: !!yes }).then(st => { if (st) ugSet(st); }, () => {
      // Réponse pas enregistrée : on garde un refus pour cette séance, sinon rien ne change.
      if (yes) { ugReset(); UG.state = before; }
      this.setState({ ugAt: Date.now(), toast: 'Ton choix n’a pas pu être enregistré. Réessaie dans les Réglages.' });
    });
  };
  // Inscription : la question est-elle encore sans réponse ?
  const ugUnanswered = () => !UG.off && !(UG.state && UG.state.ok !== null && UG.uid === (Cloud.session() || {}).uid);
  // Réponse donnée à l'inscription. Pas enregistrée (réseau) : un refus vaut pour cette séance ; un « oui » n'active
  // rien et la question reviendra une fois sur l'accueil.
  ugProto.ugSignup = function (yes) {
    const uid = (Cloud.session() || {}).uid || '';
    if (!uid || UG.off) return;
    if (UG.uid !== uid) { UG.uid = uid; ugReset(); }
    UG.ans++; UG.state = yes ? null : { allowed: true, ok: false }; UG.asked = Date.now();
    if (!yes) { UGC.q = {}; UGC.cur = null; }
    Cloud.rpc('usage_consent', { yes: !!yes }).then(st => { if (st) ugSet(st); }, e => { if (e && e.code === 'not_installed') UG.off = true; else if (yes) UG.asked = 0; });
  };
  const ugDur = x => { const v = Math.max(0, Math.round(Number(x) || 0)); return v < 60 ? v + ' s' : v < 3600 ? Math.floor(v / 60) + ' min ' + String(v % 60).padStart(2, '0') : plyDur(v); };
  const ugName = p => UG_PAGES[p] || (p === 'autre' ? 'Autres pages' : String(p || ''));
  const ugPct = (a, b) => (b > 0 ? Math.round(100 * a / b) : 0) + ' %';

  // Admin : chiffres de toutes les pages.
  ugProto.ugpLoad = function (days) {
    if (!ugOnline()) return Promise.resolve(null);
    const d = days || this.st().ugpDays || 7;
    return Cloud.rpc('admin_pages', { days: d }).then(j => { if ((this.st().ugpDays || 7) === d) this.setState({ ugpData: j || null, ugpErr: '', ugpAt: Date.now() }); }, e => {
      this.setState({ ugpAt: Date.now(), ugpErr: e && e.code === 'not_installed'
        ? 'La mesure par page n’est pas encore installée sur le serveur : colle tools/supabase/install_055_a_060.sql dans Studio (SQL Editor › Run).'
        : 'Chiffres indisponibles : rouvre le mode Admin avec le mot de passe des admins (' + ((e && e.message) || 'erreur') + ').' });
    });
  };
  // Admin : pages vues par tout le monde (totaux anonymes, 075).
  ugProto.ugcLoad = function (days) {
    if (!ugOnline()) return Promise.resolve(null);
    const d = days || this.st().ugcDays || 7;
    return Cloud.rpc('admin_page_totals', { days: d }).then(j => { if ((this.st().ugcDays || 7) === d) this.setState({ ugcData: j || null, ugcErr: '', ugcAt: Date.now() }); }, e => {
      this.setState({ ugcAt: Date.now(), ugcErr: e && e.code === 'not_installed'
        ? 'Les pages vues ne sont pas encore installées sur le serveur : colle tools/supabase/075_pages_vues.sql dans Studio (SQL Editor › Run).'
        : 'Chiffres indisponibles : rouvre le mode Admin avec le mot de passe des admins (' + ((e && e.message) || 'erreur') + ').' });
    });
  };
  ugProto.ugcView = function (s) {
    if (ugOnline() && !this.__ugcAsked) { this.__ugcAsked = true; setTimeout(() => this.ugcLoad(), 0); }
    const d = s.ugcData || {}, pages = Array.isArray(d.pages) ? d.pages : [], days = s.ugcDays || 7, n = Math.max(1, Number(d.n) || 1);
    const num = v => Number(v) || 0, opens = pages.reduce((t, p) => t + num(p.opens), 0), secs = pages.reduce((t, p) => t + num(p.secs), 0), max = pages.reduce((m, p) => Math.max(m, num(p.opens)), 0);
    const perDay = v => { const x = v / n; return x >= 10 ? plyNum(Math.round(x)) : x.toLocaleString('fr-FR', { maximumFractionDigits: 1 }); };
    return {
      online: ugOnline(), hasErr: !!s.ugcErr, err: s.ugcErr || '',
      live: !s.ugcAt ? 'Chargement…' : 'Totaux anonymes, sans les comptes admin ni les refus. App iPhone : seulement les joueurs qui ont accepté la mesure.',
      stats: [
        { n: plyNum(opens), label: 'pages ouvertes' }, { n: perDay(opens), label: 'par jour en moyenne' },
        { n: secs < 60 ? ugDur(secs) : plyDur(secs), label: 'temps total' }, { n: ugDur(opens ? secs / opens : 0), label: 'par ouverture' }
      ],
      periods: [[1, 'Aujourd’hui'], [7, '7 jours'], [30, '30 jours'], [90, '90 jours']].map(([k, label]) => ({ label: label, on: days === k, cls: 'pkm-ply-chip' + (days === k ? ' pkm-ply-on' : ''), pick: () => { this.setState({ ugcDays: k }); this.ugcLoad(k); } })),
      refresh: () => this.ugcLoad(),
      empty: !!s.ugcAt && !s.ugcErr && !pages.length, hasList: pages.length > 0,
      list: pages.map(p => ({
        name: ugName(p.p), opens: plyNum(p.opens), avg: ugDur(num(p.opens) ? num(p.secs) / num(p.opens) : 0), bar: ugBar(num(p.opens), max),
        line: (days > 1 ? perDay(num(p.opens)) + ' par jour · ' : '') + ugPct(num(p.opens), opens) + ' des pages ouvertes · temps total ' + ugDur(p.secs)
      }))
    };
  };
  // Admin : pages d'un joueur, ouvertes et fermées par le même bouton.
  ugProto.ugpPlayer = function (id) {
    if (this.st().ugpWho === id) { this.setState({ ugpWho: '' }); return; }
    this.setState({ ugpWho: id, ugpOne: null, ugpOneErr: '' });
    Cloud.rpc('admin_player_pages', { uid: id, days: 30 }).then(j => { if (this.st().ugpWho === id) this.setState({ ugpOne: j || { pages: [] } }); }, e => {
      if (this.st().ugpWho === id) this.setState({ ugpOneErr: e && e.code === 'not_installed' ? 'Mesure par page pas encore installée sur le serveur.' : 'Pages indisponibles.' });
    });
  };
  const ugBar = (v, max) => 'width: ' + (max > 0 ? Math.max(2, Math.round(100 * v / max)) : 0) + '%';
  ugProto.ugpView = function (s) {
    if (ugOnline() && !this.__ugpAsked) { this.__ugpAsked = true; setTimeout(() => this.ugpLoad(), 0); }
    const d = s.ugpData || {}, pages = Array.isArray(d.pages) ? d.pages : [], days = s.ugpDays || 7, max = pages.reduce((m, p) => Math.max(m, Number(p.total) || 0), 0);
    const flow = (arr, visits) => (arr || []).map(x => ugName(x.p) + ' ' + ugPct(x.n, visits)).join(' · ');
    return {
      online: ugOnline(), hasErr: !!s.ugpErr, err: s.ugpErr || '',
      live: s.ugpAt ? 'Sans les comptes admin. Seulement les joueurs qui ont accepté.' : 'Chargement…',
      stats: [
        { n: plyNum(d.users), label: 'joueurs mesurés' }, { n: plyNum(d.sessions), label: 'ouvertures de l’app' },
        { n: plyNum(d.yes), label: 'ont accepté' }, { n: plyNum(d.no), label: 'ont refusé' }
      ],
      periods: [[7, '7 jours'], [30, '30 jours'], [90, '90 jours']].map(([k, label]) => ({ label: label, on: days === k, cls: 'pkm-ply-chip' + (days === k ? ' pkm-ply-on' : ''), pick: () => { this.setState({ ugpDays: k }); this.ugpLoad(k); } })),
      refresh: () => this.ugpLoad(),
      empty: !!s.ugpAt && !s.ugpErr && !pages.length, hasList: pages.length > 0,
      list: pages.map(p => ({
        name: ugName(p.p), med: ugDur(p.med), total: ugDur(p.total), bar: ugBar(Number(p.total) || 0, max),
        line: plyNum(p.visits) + ' visite' + (p.visits > 1 ? 's' : '') + ' · ' + plyNum(p.users) + ' joueur' + (p.users > 1 ? 's' : '') + ' · ' + ugPct(p.exits, p.visits) + ' quittent l’app ici',
        next: flow(p.next, p.visits), hasNext: !!(p.next || []).length, prev: flow(p.prev, p.visits), hasPrev: !!(p.prev || []).length
      }))
    };
  };
  const ugBaseAdm = ugProto.admView;
  ugProto.admView = function (s) {
    const r = ugBaseAdm.call(this, s);
    if (!r.sheet) this.__ugpAsked = this.__ugcAsked = false;
    r.ugc = r.sheet ? this.ugcView(s) : { stats: [], periods: [], list: [] };
    r.ugp = r.sheet ? this.ugpView(s) : { stats: [], periods: [], list: [] };
    return r;
  };
  const ugBasePly = ugProto.plyView;
  ugProto.plyView = function (s) {
    const r = ugBasePly.call(this, s), one = s.ugpOne, pages = (one && one.pages) || [], max = pages.reduce((m, p) => Math.max(m, Number(p.total) || 0), 0);
    r.list.forEach(x => {
      const on = !!x.id && s.ugpWho === x.id;
      x.pagesOn = on; x.pagesLabel = on ? 'Masquer ses pages' : 'Voir ses pages'; x.pagesGo = () => this.ugpPlayer(x.id);
      x.pages = on ? pages.map(p => ({ name: ugName(p.p), t: ugDur(p.total), n: plyNum(p.visits) + ' visite' + (p.visits > 1 ? 's' : ''), bar: ugBar(Number(p.total) || 0, max) })) : [];
      x.pagesNote = !on ? '' : s.ugpOneErr ? s.ugpOneErr : !one ? 'Chargement…' : one.ok === false ? 'Ce joueur a refusé la mesure.' : one.ok !== true ? 'Ce joueur n’a pas encore répondu à la question.' : pages.length ? 'Sur 30 jours, de la page la plus regardée à la moins regardée.' : 'Rien de mesuré sur 30 jours.';
    });
    return r;
  };

  const ugBaseRender = ugProto.renderVals;
  ugProto.renderVals = function () {
    UG.app = this;
    const r = ugBaseRender.call(this), s = this.st(), st = UG.state;
    r.ug = { ask: !!s.ugAsk && !!st && st.allowed && st.ok === null, yes: () => this.ugAnswer(true), no: () => this.ugAnswer(false), more: () => this.legalOpen('privacy') };
    // La politique de confidentialité s'ouvre par-dessus la question : la question revient quand on la ferme.
    if (s.legal) r.ug.ask = false;
    if (r.set) {
      const ok = !!(st && st.ok);
      r.set.use = {
        show: !!(st && st.allowed),
        modes: [[true, 'Oui'], [false, 'Non']].map(([k, label]) => Object.assign({ label: label, on: ok === k, pick: () => { if (ok !== k || !st || st.ok === null) this.ugAnswer(k); } }, this.chip(ok === k))),
        help: ok ? 'Dropicards mesure le temps que tu passes sur chaque page, pour améliorer l’app. Choisis « Non » pour arrêter : tout ce qui a été mesuré est effacé.' : st && st.ok === false ? 'Le temps que tu passes sur chaque page n’est pas mesuré, et tes visites ne comptent pas dans les totaux anonymes.' : 'Le temps que tu passes sur chaque page n’est pas relié à ton compte. Choisis « Non » pour ne pas compter non plus dans les totaux anonymes.'
      };
    }
    return r;
  };
