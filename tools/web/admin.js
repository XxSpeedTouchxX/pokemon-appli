  // ——— Mode Admin de la démo (2026-10-09, demande du porteur) ———
  // Accès : 7 appuis rapides sur « Version » (Réglages › À propos), puis un code à 6 chiffres. La première fois, le porteur
  // choisit son code (gardé sur l'appareil sous forme d'empreinte, jamais en clair, jamais dans le dépôt).
  // Panneau : PK et prix des compagnons, profil et palier forcés, date simulée, interrupteurs de fonctions, état des
  // données, collections types, diagnostic. Un bouton « Admin » s'affiche dans l'en-tête tant que le mode est actif.
  // Limite : sans serveur, tout se passe sur cet appareil et le code de l'app est lisible ; ce n'est pas une protection
  // forte, seulement une porte pour ne pas ouvrir le panneau par hasard (P2 du document des propositions pour la suite).
  // Ce module partage la portée des autres : ses noms commencent par ADM_ ou adm.
  // Version affichée dans Réglages › À propos : celle du cache hors ligne (web/sw.js), écrite par le build ; elle permet
  // de vérifier que le téléphone a bien la dernière mise en ligne (2026-10-29).
  const ADM_VERSION = '__BUILD_VERSION__';
  const ADM_TAPS = 7, ADM_TAP_MS = 3000;
  const ADM_FLAGS = [['scan', 'Bouton Scan'], ['territory', 'Onglet Territoire'], ['pk', 'Monnaie PK'], ['partners', 'Partenaires fictifs (Territoire)'], ['motion', 'Animations']];
  const ADM_CATS = [['', 'Auto'], ['novice', 'Novice'], ['regular', 'Régulier'], ['passion', 'Passionné']];
  const admDefault = () => ({ on: false, hash: '', salt: '', today: '', cat: '', tier: -1, paFree: false, prices: {}, flags: { scan: true, territory: true, pk: true, partners: true, motion: true } });
  // Compte non admin (admAllowed, cloud.js) : réglages enregistrés ignorés, mode Admin éteint.
  const admOf = s => {
    const a = s.admin || {}, d = admDefault();
    if (!admAllowed()) return d;
    // Avec le serveur : mode Admin actif seulement après le mot de passe des admins, pour 24 h (007, game-cloud.js).
    const cg = s.cloudGame || {};
    if (Cloud.on() && !(cg.adminUntil && Date.parse(cg.adminUntil) > Date.now())) return Object.assign(d, { hash: a.hash || '', salt: a.salt || '' });
    return Object.assign(d, a, { flags: Object.assign(d.flags, a.flags || {}), prices: Object.assign({}, a.prices || {}) });
  };
  // Empreinte du code (FNV-1a sur sel + code) : évite de garder le code en clair sur l'appareil.
  const admHash = (salt, code) => {
    let h = 0x811c9dc5;
    const t = salt + ':' + code;
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16);
  };
  const admErrors = [];
  window.addEventListener('error', e => { admErrors.unshift({ at: new Date().toLocaleTimeString('fr-FR'), msg: String(e.message || e.error || 'Erreur') }); admErrors.length = Math.min(admErrors.length, 20); });
  let admTaps = [];

  // Effets du mode Admin hors rendu : prix des PK, animations calmes.
  const admApply = a => {
    // Avec le serveur, les prix sont ceux du serveur (game_pokemon) : pas de prix modifiés ni de PK désactivés.
    pkApplyPrices(a.on && !Cloud.on() ? a.prices : null, a.on && !a.flags.pk && !Cloud.on());
    try { document.documentElement.classList.toggle('pkm-calm', a.on && !a.flags.motion); } catch (e) { /* pas de document */ }
  };
  proto.setAdmin = function (patch, extra) {
    const a = Object.assign(admOf(this.st()), patch);
    admApply(a);
    this.setState(Object.assign({ admin: a }, extra || {}));
    if (patch && ('tier' in patch || 'on' in patch)) this.admGradeSync(true);
  };
  // Grade choisi aussi sur le serveur (045, 2026-11-28, porteur : « en mode admin en Grand maître Pokémon, je ne peux
  // pas relancer la pièce ; c'est marqué réservé au grade Collectionneur, pareil pour le Safari »). Sans lui, le serveur
  // gardait le vrai grade du compte et refusait la pièce et le Safari. Envoyé au choix d'un grade, à « Auto », à la
  // sortie du mode Admin, et à chaque relecture de l'état du serveur (game-cloud.js) quand il ne suit pas le choix.
  let admGradeSent = null;
  proto.admGradeSync = function (force, srv) {
    if (!Cloud.on() || !Cloud.signedIn() || !Cloud.isAdmin()) return;
    const a = admOf(this.st()), want = a.on && a.tier >= 0 ? a.tier : -1;
    if (!force && (want < 0 || srv === want || admGradeSent === want)) return;
    admGradeSent = want;
    Cloud.rpc('admin_force_grade', { g: want >= 0 ? want : null }).then(() => {
      if (this.gcSync) this.gcSync();
      if (this.sfSync) this.sfSync(true);
    }, e => {
      if (want < 0 || !e) return;
      this.setState({ toast: e.code === 'not_installed' ? 'Grade choisi dans l’app seulement : installe install_043_a_047.sql dans Studio pour la pièce et le Safari' : (e.message || 'Grade non envoyé au serveur') });
      this.flash();
    });
  };
  proto.adminInit = function () { admApply(admOf(this.st())); };

  // Profil et palier forcés (pour voir chaque version des écrans).
  const admBaseCat = proto.effCat;
  proto.effCat = function (s, prof) {
    const a = admOf(s);
    return a.on && a.cat ? a.cat : admBaseCat.call(this, s, prof);
  };
  const admBaseTier = proto.tierOf;
  proto.tierOf = function (total) {
    const a = admOf(this.st()), T = this.tiers();
    if (!a.on || !(a.tier >= 0) || !T[a.tier]) return admBaseTier.call(this, total);
    // Grade forcé (conditions du 2026-10-28) : à mi-chemin du suivant, avec ses avantages (proto.perks).
    const next = T[a.tier + 1] || null;
    return { i: a.tier, cur: T[a.tier], next: next, pct: next ? 50 : 100, remaining: next ? Math.ceil((next.min - T[a.tier].min) / 2) : 0, compMissing: 0, megaMissing: 0 };
  };

  proto.admTap = function () {
    const now = Date.now();
    admTaps = admTaps.filter(t => now - t < ADM_TAP_MS).concat([now]);
    if (admTaps.length < ADM_TAPS) return;
    admTaps = [];
    if (!admAllowed()) { this.setState({ toast: 'Mode Admin réservé aux comptes admin de Dropicards' }); return; }
    const a = admOf(this.st());
    if (a.on) { this.setState({ admSheet: true }); return; }
    this.setState({ admLock: a.hash ? 'enter' : 'create', admCode: '', admCode1: '', admMsg: '' });
  };
  proto.admSubmit = function () {
    if (!admAllowed()) { this.setState({ admLock: '', admCode: '', admCode1: '' }); return; }
    const s = this.st(), a = admOf(s), code = String(s.admCode || '').trim();
    if (!/^\d{6}$/.test(code)) { this.setState({ admMsg: 'Le code fait 6 chiffres.' }); return; }
    if (s.admLock === 'create') {
      if (!s.admCode1) { this.setState({ admCode1: code, admCode: '', admMsg: 'Tape le même code une seconde fois.' }); return; }
      if (s.admCode1 !== code) { this.setState({ admCode1: '', admCode: '', admMsg: 'Les deux codes sont différents. Recommence.' }); return; }
      const salt = Math.random().toString(36).slice(2, 10);
      this.setAdmin({ on: true, salt: salt, hash: admHash(salt, code) }, { admLock: '', admCode: '', admCode1: '', admSheet: true, toast: 'Mode Admin activé sur cet appareil' });
      this.flash();
      return;
    }
    if (admHash(a.salt, code) !== a.hash) { this.setState({ admCode: '', admMsg: 'Code incorrect.' }); return; }
    this.setAdmin({ on: true }, { admLock: '', admCode: '', admSheet: true, toast: 'Mode Admin activé' });
    this.flash();
  };

  const admDate = d => (d ? d.split('-').reverse().join('/') : '—');
  const admNum = n => Number(n || 0).toLocaleString('fr-FR');
  proto.admView = function (s) {
    const a = admOf(s), self = this;
    const chip = (on, extra) => Object.assign({ on: on }, this.chip(on), extra);
    const r = {
      on: a.on, can: admAllowed(), version: ADM_VERSION, versionLabel: 'Version ' + ADM_VERSION, tapVersion: () => this.admTap(),
      open: () => this.setState({ admSheet: true }),
      // Entrée « Mode Admin · paramétrage » des Réglages (2026-10-11, demande du porteur) : code, puis panneau
      // (solde de PK en premier). Les 7 appuis sur « Version » restent possibles.
      menu: () => (a.on ? this.setState({ admSheet: true }) : this.setState({ admLock: a.hash ? 'enter' : 'create', admCode: '', admCode1: '', admMsg: '' })),
      menuLabel: a.on ? 'Panneau Admin · paramétrage' : 'Mode Admin · paramétrage', close: () => this.setState({ admSheet: false }), sheet: a.on && !!s.admSheet,
      lock: !!s.admLock, lockTitle: s.admLock === 'create' ? (s.admCode1 ? 'Confirme ton code Admin' : 'Choisis ton code Admin') : 'Code Admin',
      lockText: s.admLock === 'create' ? 'Un code à 6 chiffres, gardé sur cet appareil seulement. Il te sera demandé pour rouvrir le panneau.' : 'Tape ton code à 6 chiffres.',
      code: s.admCode || '', onCode: e => this.setState({ admCode: String(e.target.value || '').replace(/\D/g, '').slice(0, 6) }),
      submit: () => this.admSubmit(), cancel: () => this.setState({ admLock: '', admCode: '', admCode1: '', admMsg: '' }),
      hasMsg: !!s.admMsg, msg: s.admMsg || '',
      codeMode: 'numeric', codeAuto: 'one-time-code', codeMax: '6', codeLabel: 'Code à 6 chiffres'
    };
    if (!r.sheet) return r;
    // PK et compagnons.
    const pk = Number(s.pk) || 0;
    r.pkText = 'Solde actuel : ' + admNum(pk) + ' PK · ' + HOME_BUDDIES.filter(([k]) => PK_SHOP[k] && (s.pkOwn || []).indexOf(k) >= 0).length + ' compagnons payants débloqués';
    r.bal = s.admBal === undefined ? String(pk) : s.admBal;
    r.onBal = e => this.setState({ admBal: String(e.target.value || '').replace(/\D/g, '').slice(0, 7) });
    r.setBal = () => { const v = Number(r.bal) || 0; this.setState({ pk: v, admBal: undefined, toast: 'Solde fixé à ' + admNum(v) + ' PK' }); this.flash(); };
    r.pkActions = [
      ['+100 PK', () => this.setState({ pk: pk + 100, admBal: undefined })],
      ['+500 PK', () => this.setState({ pk: pk + 500, admBal: undefined })],
      ['Tout débloquer', () => { this.setState({ pkOwn: HOME_BUDDIES.map(([k]) => k), toast: 'Tous les compagnons sont débloqués' }); this.flash(); }],
      ['Tout reverrouiller', () => { this.setState({ pkOwn: [], buddy: 25, toast: 'Compagnons reverrouillés (Pikachu remis)' }); this.flash(); }],
      ['Rejouer les jeux (booster, duel, mémo)', () => { this.setState({ games: Object.assign({}, s.games || {}, { boosterAt: '', coinAt: '', memoAt: '', bPhase: 'idle', cPhase: '' }), toast: 'Booster, « Plus ou moins cher ? » et Mémo de nouveau disponibles' }); this.flash(); }],
      // +10 000 PA d'un coup (2026-11-01, porteur ; +500 avant) pour débloquer le Pokédex sans attendre.
      ['+10 000 PA (Pokédex)', () => { this.setState({ pa: (Number(s.pa) || 0) + 10000, toast: '+10 000 PA' }); this.flash(); }],
      // PA à volonté (2026-11-01, porteur) : chaque appui sur le solde de PA ouvre « Récupérer mes PA », sans attendre 24 h.
      [a.paFree ? 'PA à volonté : activé (désactiver)' : 'PA à volonté : désactivé (activer)', () => { this.setAdmin({ paFree: !a.paFree }); this.setState({ toast: a.paFree ? 'PA à volonté désactivé : de nouveau toutes les 24 h' : 'PA à volonté : touche ton solde de PA pour les récupérer autant de fois que tu veux' }); this.flash(); }],
      ['Rejouer bonus du jour et partage', () => { this.setState({ pkDay: '2000-01-01', pkShared: '', toast: 'Bonus du jour au prochain lancement ; partage de nouveau récompensé' }); this.flash(); }]
    ].map(([label, go]) => ({ label: label, go: go }));
    // Prix des compagnons : recherche, puis prix modifiable (vide = règle des stades).
    const q = fold(String(s.admPq || '').trim());
    r.pq = s.admPq || ''; r.onPq = e => this.setState({ admPq: e.target.value });
    r.prices = !q ? [] : HOME_BUDDIES.filter(([k, nom]) => fold(nom).indexOf(q) >= 0 || String(k) === q).slice(0, 6).map(([k, nom]) => {
      const set = a.prices[k] !== undefined;
      return {
        name: nom + ' (n° ' + k + ')', value: String(set ? a.prices[k] : pkPriceOf(k)), label: 'Prix de ' + nom + ' en PA', note: set ? 'fixé' : 'règle',
        onValue: e => { const v = String(e.target.value || '').replace(/\D/g, '').slice(0, 5), p = Object.assign({}, a.prices); if (v === '') delete p[k]; else p[k] = Number(v); self.setAdmin({ prices: p }); },
        reset: () => { const p = Object.assign({}, a.prices); delete p[k]; self.setAdmin({ prices: p }); }
      };
    });
    r.hasPrices = r.prices.length > 0;
    r.pricesNote = Object.keys(a.prices).length ? Object.keys(a.prices).length + ' prix fixés ici · ' : '';
    // Profil et palier.
    r.cats = ADM_CATS.map(([k, label]) => chip(a.cat === k, { label: label, pick: () => this.setAdmin({ cat: k }) }));
    r.tiers = [[-1, 'Auto']].concat(this.tiers().map((t, i) => [i, t.name])).map(([i, label]) => chip(a.tier === i, { label: label, pick: () => this.setAdmin({ tier: i }) }));
    // Date simulée.
    r.date = s.admDate === undefined ? (a.today || realToday()) : s.admDate;
    r.onDate = e => this.setState({ admDate: e.target.value });
    r.dateText = a.today ? 'Date simulée : ' + admDate(a.today) + ' (date réelle ignorée)' : 'Date réelle : ' + admDate(realToday());
    r.setDate = () => { if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return; this.setAdmin({ today: r.date }); this.saveNow(); location.reload(); };
    r.realDate = () => { this.setAdmin({ today: '' }); this.saveNow(); location.reload(); };
    // Interrupteurs.
    r.flags = ADM_FLAGS.map(([k, label]) => chip(!!a.flags[k], {
      label: label + (a.flags[k] ? ' : affiché' : ' : masqué'),
      pick: () => this.setAdmin({ flags: Object.assign({}, a.flags, { [k]: !a.flags[k] }) })
    }));
    // Données.
    const tcg = TCG.doc ? 'Catalogue : ' + admNum(TCG.rows.length) + ' cartes, généré le ' + admDate(String(TCG.doc.generated || '').slice(0, 10)) : 'Catalogue : pas encore chargé';
    const sealed = SEALED.doc ? 'Scellé : ' + admNum(SEALED.rows.length) + ' produits' + (SEALED.doc.generated ? ', du ' + admDate(String(SEALED.doc.generated).slice(0, 10)) : '') : 'Scellé : pas encore chargé';
    const shops = RADAR.status === 'ready' ? 'Boutiques : ' + admNum(RADAR.stores.length) + ' (OpenStreetMap)' : 'Boutiques : chargées à la première position';
    r.data = [tcg, sealed, shops].map(t => ({ text: t }));
    r.reload = () => location.reload();
    r.clearCache = () => {
      const done = () => location.reload();
      try {
        Promise.all([
          window.caches ? caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))) : null,
          navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then(rs => Promise.all(rs.map(x => x.unregister()))) : null
        ]).then(done, done);
      } catch (e) { done(); }
    };
    // Démo.
    r.demos = [
      ['Collection vide', () => ({ purchases: [], sales: [], extra: [] })],
      ['Collection Novice', () => ({ purchases: this.purchasesSeed('novice'), sales: this.salesSeed('novice'), extra: [] })],
      ['Collection complète', () => ({ purchases: this.purchasesSeed('full'), sales: this.salesSeed('full'), extra: [] })]
    ].map(([label, mk]) => ({ label: label, go: () => { this.setState(Object.assign(mk(), { toast: label + ' chargée' })); this.flash(); } }));
    // Sauvegarde de la collection (rubrique retirée des Réglages le 2026-11-06, porteur).
    r.demos.push({ label: 'Sauvegarder ou restaurer', go: () => { this.setState({ admSheet: false }); this.push('io'); } });
    r.replayOnb = () => this.setState({ admSheet: false, onb: 1 });
    r.replayIntro = () => { try { window.localStorage.removeItem('pkm-intro'); } catch (e) { /* stockage indisponible */ } location.href = location.pathname + '?intro=1'; };
    // Diagnostic.
    r.errors = admErrors.slice(0, 5).map(e => ({ text: e.at + ' · ' + e.msg }));
    r.hasErrors = r.errors.length > 0;
    r.scanDebug = () => { location.href = location.pathname + '?debug=scan#scan'; };
    r.exportState = () => {
      try {
        const blob = new Blob([window.localStorage.getItem('pkm-collection-v1') || '{}'], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob); link.download = 'dropicards-etat-' + realToday() + '.json';
        document.body.appendChild(link); link.click(); link.remove();
      } catch (e) { this.say('Export impossible sur ce navigateur'); }
    };
    r.quit = () => { this.setAdmin({ on: false }, { admSheet: false, toast: 'Mode Admin désactivé' }); this.flash(); };
    return r;
  };

  const admBaseRender = proto.renderVals;
  proto.renderVals = function () {
    const r = admBaseRender.call(this), s = this.st(), a = admOf(s);
    r.adm = this.admView(s);
    r.admv = { scan: a.on && !a.flags.scan ? 'hidden' : 'visible', ter: a.on && !a.flags.territory ? 'hidden' : 'visible' };
    if (r.pk) r.pk.show = !(a.on && !a.flags.pk);
    if (r.tx) r.tx.demoAllowed = !(a.on && !a.flags.partners);
    return r;
  };
