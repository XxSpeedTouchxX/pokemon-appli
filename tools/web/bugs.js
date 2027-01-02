  // ——— Rapport de bug automatique (2027-01-02, porteur : « oui rapport de bug », point J2) ———
  // Quand l'app rencontre une erreur chez un joueur, elle envoie SANS le compte : le message nettoyé (bugs-core.js),
  // l'endroit du code, la page (son nom seulement), la version de l'app et la famille d'appareil. Jamais de pseudo,
  // d'e-mail, de carte, de recherche, de position, d'heure ni de numéro d'appareil. Le serveur (bug_count, 078) ajoute
  // aux totaux du jour. Mêmes règles que les pages vues (UGC, usage.js) : rien après un « Non », rien dans l'app iPhone
  // sans « Oui » (App Review 5.1.1 ii). Les comptes admin comptent ici : leurs bugs intéressent aussi.
  // Lecture : Admin › « Bugs repérés », et un e-mail à 8 h quand il y en a eu la veille (notify/bugs).
  // Noms de ce module : BUG_, BUG ou bug.
  const BUG_MAX = 20, BUG_HITS = 50, BUG_WAIT = 4000, BUG_SEND = 60000;
  const BUG = { q: {}, n: 0, off: false, timer: null, sentAt: 0, flag: '' };
  const bugMay = () => {
    if (BUG.off || typeof Cloud === 'undefined' || !Cloud.on() || !ugcHere()) return false;
    if (!Cloud.signedIn()) return !storeIos;
    if (UG.off) return false;
    if (!UG.state || UG.uid !== (Cloud.session() || {}).uid) return null;
    return UG.state.ok === true || (UG.state.ok === null && !storeIos);
  };
  const bugPage = () => {
    const s = UG.app && UG.app.st();
    return !s ? 'demarrage' : s.onb > 0 ? 'inscription' : s.admSheet ? 'admin' : ugPage(s) || 'autre';
  };
  const bugSend = keep => {
    clearTimeout(BUG.timer); BUG.timer = null;
    const may = bugMay();
    if (may === false) { BUG.q = {}; return; }
    const list = Object.values(BUG.q).filter(b => b.n > b.sent);
    if (!list.length) return;
    if (may === null) { if (!keep) BUG.timer = setTimeout(bugSend, BUG_SEND); return; }
    BUG.sentAt = Date.now();
    const out = list.map(b => ({ k: b.k, m: b.m, w: b.w, p: b.p, n: b.n - b.sent, o: b.sent ? 0 : 1 })), prev = list.map(b => b.sent);
    list.forEach(b => { b.sent = b.n; });
    Cloud.rpcPublic('bug_count', { v: ADM_VERSION, d: bugDevice(navigator.userAgent || '', navigator.maxTouchPoints || 0), bugs: out }, { keepalive: !!keep })
      .catch(e => { if (e && e.code === 'not_installed') { BUG.off = true; BUG.q = {}; } else if (e && e.code === 'network') list.forEach((b, i) => { b.sent = prev[i]; }); });
  };
  // k : 'js' (erreur), 'promesse' (réponse non gérée), 'affichage' (page qui ne se dessine pas).
  const bugSeen = (k, e, file, line, col) => {
    try {
      if (BUG.off || bugNoise(e && e.name, e && e.message)) return;
      const w = bugPlace(e && e.stack, file, line, col, location.origin);
      // Code glissé par le navigateur d'une autre app, une extension : pas à nous.
      if (!w && k !== 'affichage') return;
      const m = bugMsg(e), p = bugPage(), id = [k, m, w, p].join('|');
      let b = BUG.q[id];
      if (!b) { if (BUG.n >= BUG_MAX) return; BUG.n++; b = BUG.q[id] = { k: k, m: m, w: w, p: p, n: 0, sent: 0 }; }
      if (b.n >= BUG_HITS) return;
      b.n++;
      if (!BUG.timer) BUG.timer = setTimeout(bugSend, Math.max(BUG_WAIT, BUG.sentAt + BUG_SEND - Date.now()));
    } catch (x) { /* le rapport ne doit jamais faire tomber l'app */ }
  };
  // Vue avale les erreurs d'affichage (seulement écrites dans la console) : branché dans build.mjs (errorHandler).
  const bugVue = e => { try { console.error(e); } catch (x) { /* pas de console */ } bugSeen('affichage', e); };
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    window.addEventListener('error', e => { if (e.message || e.error) bugSeen('js', e.error || { name: '', message: e.message }, e.filename, e.lineno, e.colno); });
    window.addEventListener('unhandledrejection', e => { const r = e.reason; if (r && r.code !== 'network') bugSeen('promesse', r); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') bugSend(true); });
    window.addEventListener('pagehide', () => bugSend(true));
    // App qui ne démarre pas : le script du haut de la page (BUG_EARLY, build.mjs) ne connaît pas la réponse du joueur.
    // Elle lui est laissée ici : '1' envoyer, '0' ne rien envoyer.
    setInterval(() => {
      const may = bugMay(), f = may === null ? BUG.flag : may ? '1' : '0';
      if (f === BUG.flag) return;
      BUG.flag = f;
      try { localStorage.setItem('pkm-bugs', f); } catch (x) { /* stockage indisponible */ }
    }, 3000);
  }

  // Admin › « Bugs repérés ».
  const BUG_KINDS = { js: 'Erreur', promesse: 'Réponse non gérée', affichage: 'Page mal affichée', demarrage: 'App qui ne démarre pas' };
  const bugPageName = p => ({ demarrage: 'Démarrage', inscription: 'Inscription', admin: 'Admin' })[p] || ugName(p);
  const bugDay = d => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  ugProto.bugLoad = function (days) {
    if (!ugOnline()) return Promise.resolve(null);
    const d = days || this.st().bugDays || 7;
    return Cloud.rpc('admin_bugs', { days: d }).then(j => { if ((this.st().bugDays || 7) === d) this.setState({ bugData: j || null, bugErr: '', bugAt: Date.now() }); }, e => {
      this.setState({ bugAt: Date.now(), bugErr: e && e.code === 'not_installed'
        ? 'Le rapport de bug n’est pas encore installé sur le serveur : colle tools/supabase/078_rapport_bugs.sql dans Studio (SQL Editor › Run).'
        : 'Liste indisponible : rouvre le mode Admin avec le mot de passe des admins (' + ((e && e.message) || 'erreur') + ').' });
    });
  };
  const bugBaseAdm = ugProto.admView;
  ugProto.admView = function (s) {
    const r = bugBaseAdm.call(this, s);
    if (!r.sheet) { this.__bugAsked = false; r.bug = { periods: [], stats: [], list: [] }; return r; }
    if (ugOnline() && !this.__bugAsked) { this.__bugAsked = true; setTimeout(() => this.bugLoad(), 0); }
    const d = s.bugData || {}, bugs = Array.isArray(d.bugs) ? d.bugs : [], days = s.bugDays || 7, num = v => Number(v) || 0;
    r.bug = {
      online: ugOnline(), hasErr: !!s.bugErr, err: s.bugErr || '',
      live: !s.bugAt ? 'Chargement…' : 'Sans nom ni compte. Pas comptés : les joueurs qui ont refusé la mesure et, dans l’app iPhone, ceux qui n’ont pas dit « Oui ».',
      periods: [[1, 'Aujourd’hui'], [7, '7 jours'], [30, '30 jours'], [90, '90 jours']].map(([k, label]) => ({ label: label, on: days === k, cls: 'pkm-ply-chip' + (days === k ? ' pkm-ply-on' : ''), pick: () => { this.setState({ bugDays: k }); this.bugLoad(k); } })),
      stats: [{ n: plyNum(bugs.length), label: 'bugs différents' }, { n: plyNum(bugs.reduce((t, b) => t + num(b.opens), 0)), label: 'ouvertures touchées' }],
      refresh: () => this.bugLoad(),
      empty: !!s.bugAt && !s.bugErr && !bugs.length, hasList: bugs.length > 0,
      list: bugs.map(b => ({
        title: (BUG_KINDS[b.k] || 'Erreur') + ' · ' + (b.pages || []).map(bugPageName).join(', '), fresh: !!b.fresh, opens: plyNum(b.opens), hits: plyNum(b.hits),
        msg: b.m, line: (b.devices || []).join(', '), when: (b.first === b.last ? 'Le ' + bugDay(b.last) : 'Du ' + bugDay(b.first) + ' au ' + bugDay(b.last)) + ' · version ' + b.v + (b.w ? ' · ' + b.w : '')
      }))
    };
    return r;
  };
