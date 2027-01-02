  // ——— Boutiques : « J'en ai trouvé ici », favorites, « Ouvert maintenant » (2027-01-02, porteur : points L1, L2, L3) ———
  // - « J'en ai trouvé ici » : un joueur connecté signale qu'il a trouvé du Pokémon dans une boutique (produit choisi dans
  //   une liste, aucun texte libre). Visible 24 h par tous les joueurs connectés, sans dire qui l'a envoyé (script 076).
  //   L'app demande la liste de toute la France : le serveur ne sait pas autour de quelle boutique le joueur se trouve.
  //   Script pas installé, ou joueur non connecté : le bouton ne s'affiche pas.
  // - Boutiques favorites : gardées sur l'appareil (shopFavs).
  // - Couleurs : vert = ouvert, rouge = fermé, partout (fndNowColor).
  // - Estimation : le pourcentage est précédé de « ≈ » et accompagné d'un avertissement visible (FND_WARN).
  // Ce module partage la portée des autres : ses noms commencent par fnd ou FND.
  const FND = { at: 0, busy: false, state: '', by: {} };
  const FND_PRODS = [['BST', 'Booster'], ['ETB', 'ETB'], ['DSP', 'Display'], ['UPC', 'UPC'], ['other', 'Autre produit']];
  const FND_FRESH = 180000, FND_DAY = 86400;
  const FND_WARN = 'Ce n’est qu’une estimation, pas fiable à 100 %. Dropicards ne connaît pas le stock des boutiques : appelle avant de te déplacer.';
  const fndPct = n => '≈\u00a0' + n + '\u00a0%';
  const fndNowColor = now => (now ? (now.open ? 'var(--pkm-green)' : 'var(--pkm-red)') : 'var(--pkm-t2)');
  const fndNow = st => RadarCore.openState(RadarCore.parseHours(st.hours), new Date());
  const fndOnline = () => typeof Cloud !== 'undefined' && Cloud.on() && Cloud.signedIn();
  const fndProd = p => (FND_PRODS.find(x => x[0] === p) || FND_PRODS[4])[1];
  const fndAgo = at => {
    const m = Math.max(0, Math.round(Date.now() / 60000 - at / 60));
    return m < 2 ? 'à l’instant' : m < 60 ? 'il y a ' + m + ' min' : 'il y a ' + Math.round(m / 60) + ' h';
  };
  const fndIsFav = (s, id) => !!(s.shopFavs || {})[id];
  // Signalements d'une boutique encore valables (24 h), du plus récent au plus ancien.
  const fndOf = id => (FND.by[id] || []).filter(x => Date.now() / 1000 - x.at < FND_DAY);
  const fndShort = id => { const l = fndOf(id)[0]; return l ? 'Trouvé ici ' + fndAgo(l.at) + ' · ' + fndProd(l.p) : ''; };
  const fndKeep = list => {
    const by = {};
    (Array.isArray(list) ? list : []).forEach(x => { if (x && x.s && x.at) (by[x.s] = by[x.s] || []).push({ p: x.p, at: Number(x.at), n: Number(x.n) || 1, me: !!x.me }); });
    Object.keys(by).forEach(k => by[k].sort((a, b) => b.at - a.at));
    return by;
  };
  // Filtres communs à Territoire et au Radar. « keep » : boutique dont la fiche est ouverte, jamais retirée sous les yeux.
  const fndPass = (s, st, open, fav, keep) => {
    if (st.id === keep) return true;
    if (fav && !fndIsFav(s, st.id)) return false;
    if (!open) return true;
    const n = fndNow(st);
    return !!n && n.open;
  };
  const fndKey = (s, open, fav, keep) => (open || fav ? [open ? 'o' + Math.floor(Date.now() / 300000) : '', fav ? Object.keys(s.shopFavs || {}).join(',') : '', keep || ''].join('/') : '');
  const fndEmpty = (open, fav) => (fav && open ? 'Aucune de tes favorites n’est ouverte en ce moment.' : fav ? 'Aucune boutique favorite ici : touche l’étoile sur la fiche d’une boutique pour l’ajouter.'
    : open ? 'Aucune boutique ouverte ici en ce moment. Celles sans horaires connus ne sont pas affichées.' : '');

  proto.fndLoad = function (force) {
    if (!fndOnline()) { if (FND.state) { FND.state = ''; FND.by = {}; FND.at = 0; } return; }
    if (FND.busy || (!force && Date.now() - FND.at < FND_FRESH)) return;
    FND.busy = true;
    Cloud.rpc('shop_finds', {}).then(r => { FND.by = fndKeep(r); FND.state = 'ok'; }, e => { if (e && e.code === 'not_installed') FND.state = 'old'; })
      .then(() => { FND.busy = false; FND.at = Date.now(); this.setState({ fndTick: Date.now() }); });
  };
  const fndErr = e => (e && e.code === 'network' ? 'Pas de réseau : réessaie dans un instant.' : e && e.code === 'not_installed' ? 'Bientôt disponible.' : (e && e.message) || 'Une erreur est survenue. Réessaie dans un instant.');
  proto.fndSend = function (id, prod) {
    if (this.__fndBusy) return;
    this.__fndBusy = true;
    Cloud.rpc(prod ? 'shop_find_add' : 'shop_find_undo', prod ? { shop: id, prod: prod } : { shop: id }).then(r => {
      FND.by = fndKeep(r); FND.at = Date.now(); FND.state = 'ok';
      this.setState({ fndPick: '', toast: prod ? 'Merci ! Les autres joueurs le voient pendant 24 heures.' : 'Ton signalement est retiré.' });
    }, e => this.setState({ toast: fndErr(e) })).then(() => { this.__fndBusy = false; this.flash(); });
  };
  proto.fndFav = function (id) {
    const f = Object.assign({}, this.st().shopFavs || {}), on = !f[id];
    if (on) f[id] = 1; else delete f[id];
    this.setState({ shopFavs: f, toast: on ? 'Boutique ajoutée à tes favorites' : 'Boutique retirée de tes favorites' });
    this.flash();
  };

  // Fiche d'une boutique (Territoire, Radar) : avertissement, dernier signalement, bouton, étoile.
  const fndBaseInfo = proto.shopInfo;
  proto.shopInfo = function (st, c, dist, opts) {
    const r = fndBaseInfo.call(this, st, c, dist, opts), s = this.st(), list = fndOf(st.id), mine = list.some(x => x.me), fav = fndIsFav(s, st.id);
    const players = list.reduce((a, x) => a + x.n, 0), can = FND.state === 'ok', pick = can && !mine && s.fndPick === st.id;
    return Object.assign(r, {
      warn: FND_WARN, hasFind: list.length > 0, findText: fndShort(st.id),
      findSub: list.length ? (players > 1 ? players + ' signalements de joueurs' : 'Signalé par un joueur') + ', pas vérifié : le stock a pu partir depuis.' : '',
      canFind: can, findOn: mine, findLabel: mine ? 'Signalé, annuler ?' : 'J’en ai trouvé ici', findOpen: pick,
      find: () => (mine ? this.fndSend(st.id, '') : this.setState({ fndPick: pick ? '' : st.id })),
      findBg: mine ? 'transparent' : 'var(--pkm-green)', findFg: mine ? 'var(--pkm-green)' : 'var(--pkm-on-accent)',
      picks: pick ? FND_PRODS.map(([k, label]) => ({ label: label, pick: () => this.fndSend(st.id, k) })) : [],
      fav: fav, favFill: fav ? 'currentColor' : 'none', favColor: fav ? 'var(--pkm-gold)' : 'var(--pkm-t1)', favText: fav ? 'Favorite' : 'Favori',
      favLabel: (fav ? 'Retirer ' + st.name + ' de' : 'Ajouter ' + st.name + ' à') + ' mes boutiques favorites', toggleFav: () => this.fndFav(st.id)
    });
  };
  const fndBaseRender = proto.renderVals;
  proto.renderVals = function () {
    const r = fndBaseRender.call(this), ui = r.ui;
    if (ui.isTerritory || ui.isShop || ui.isRadar) setTimeout(() => this.fndLoad(), 0);
    return r;
  };

