  // ——— Deuxième copie du classeur sur le téléphone (2027-01-02, C1, porteur : « que l'utilisateur ne perde pas tout son
  // classeur, quoi qu'il arrive ») ———
  // Trois protections s'ajoutent à l'enregistrement habituel (persist.js) et au compte (binder.js) :
  //   - chaque enregistrement est aussi écrit dans une deuxième mémoire du téléphone (IndexedDB), bien plus grande : elle
  //     marche encore quand la première est pleine, effacée ou illisible, et sert alors toute seule à l'ouverture ;
  //   - la version la plus complète de chaque jour est gardée 7 jours ;
  //   - Réglages › « Il me manque des cartes » : ces copies et celles du serveur (085), à remettre d'un appui. Remettre
  //     ajoute ce qui manque et ne retire jamais rien.
  // La suppression du compte efface aussi cette mémoire (profile.js, pfWipe). Noms en RS_ ou rs.
  const rsProto = Component.prototype;
  const RS_DB = 'pkm-rescue', RS_DAYS = 7, RS_WAIT = 4000;
  const RS = { db: null, ready: false, timer: null, at: 0, day: null };
  const rsReq = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const rsOpen = () => RS.db || (RS.db = new Promise((ok, ko) => {
    const r = window.indexedDB.open(RS_DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('copies');
    r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ko(r.error || new Error('IndexedDB'));
  }));
  const rsStore = mode => rsOpen().then(db => db.transaction('copies', mode).objectStore('copies'));
  const rsGet = k => rsStore('readonly').then(st => rsReq(st.get(k)));
  const rsPut = (k, v) => rsStore('readwrite').then(st => rsReq(st.put(v, k)));
  const rsCount = d => bnCount(d) + bnCount(d.orphans || {});
  const rsUid = s => (bnMark(s) || {}).uid || '';
  const rsRead = c => { try { const d = JSON.parse(c.text); return d && Array.isArray(d.purchases) && Array.isArray(d.sales) ? d : null; } catch (e) { return null; } };

  // Copie du dernier enregistrement, et de la version la plus complète du jour (par compte).
  const rsWrite = async () => {
    clearTimeout(RS.timer); RS.timer = null; RS.at = Date.now();
    if (!DEVICE.enabled || !DEVICE.text) return;
    // Nombre et compte lus dans ce qui est enregistré, jamais à l'écran : entre deux enregistrements, les deux peuvent différer.
    const c = { at: DEVICE.at, n: rsCount(DEVICE.data), uid: rsUid(DEVICE.data), text: DEVICE.text };
    try {
      await rsPut('last', c);
      if (!c.n) return;
      const key = 'd-' + realToday() + '-' + c.uid;
      if (!RS.day || RS.day.key !== key) { const old = await rsGet(key); RS.day = { key: key, n: old ? old.n : 0 }; }
      if (c.n < RS.day.n) return;
      RS.day.n = c.n;
      await rsPut(key, c);
      const keys = (await rsReq((await rsStore('readonly')).getAllKeys())).filter(k => /^d-/.test(k) && k.slice(13) === c.uid).sort();
      for (const k of keys.slice(0, -RS_DAYS)) await rsReq((await rsStore('readwrite')).delete(k));
    } catch (e) { /* deuxième mémoire refusée (navigation privée) : les autres protections restent */ }
  };
  const rsBaseSave = rsProto.saveNow;
  rsProto.saveNow = function () {
    rsBaseSave.call(this);
    if (!DEVICE.enabled || !RS.ready) return;
    if (DEVICE.ok === false || document.visibilityState === 'hidden') { rsWrite(); return; }
    if (!RS.timer) RS.timer = setTimeout(() => rsWrite(), Math.max(0, RS.at + RS_WAIT - Date.now()));
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && RS.timer) rsWrite(); });

  // Ouverture : la première mémoire est vide, illisible ou en retard (elle était pleine) → la copie prend sa place.
  rsProto.rescueBoot = function (restored) {
    const done = () => { RS.ready = true; if (DEVICE.text && DEVICE.enabled) rsWrite(); };
    if (!DEVICE.enabled || !window.indexedDB) return;
    const local = restored ? storage.read() : null;
    // Tests automatiques sans ?first=1 : la démo reste le point de départ, comme à la première visite (build.mjs).
    if (!restored && navigator.webdriver && !/[?&]first=1(&|$)/.test(location.search)) { RS.ready = true; return; }
    rsGet('last').then(c => {
      const d = c && c.n > 0 ? rsRead(c) : null;
      if (!d || (local && (c.n < rsCount(local) || Date.parse(c.at) <= Date.parse(local.savedAt || 0) + 500))) return;
      const o = d.orphans || {};
      this.bnApply({ purchases: d.purchases.concat(o.purchases || []), sales: d.sales.concat(o.sales || []), seq: d.seq }, d.cards, d.binder);
      this.setState({ toast: 'Ton classeur est de retour : ' + bnPlural(c.n) }); this.flash();
    }).catch(() => {}).then(done);
    // Demande au téléphone de ne pas effacer les données de l'app quand la place manque (jamais de question posée).
    try { if (!/firefox/i.test(navigator.userAgent) && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* sans effet */ }
  };

  // Réglages › « Il me manque des cartes ».
  const rsDay = d => (d === realToday() ? 'Aujourd’hui' : new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, x => x.toUpperCase()));
  rsProto.rescueOpen = async function () {
    this.setState({ rs: { busy: true, rows: [] } });
    const uid = rsUid(this.st()) || (Cloud.on() && Cloud.signedIn() ? (Cloud.session() || {}).uid || '' : ''), rows = [];
    try {
      const st = await rsStore('readonly'), keys = await rsReq(st.getAllKeys());
      for (const k of keys.filter(x => /^d-/.test(x) && (x.slice(13) === uid || x.length === 13))) { const c = await rsGet(k); if (c && c.n) rows.push({ day: k.slice(2, 12), n: c.n, where: 'sur ce téléphone', key: k }); }
    } catch (e) { /* pas de deuxième mémoire */ }
    if (bnOn()) { try { ((await Cloud.rpc('binder_history', {})) || []).forEach(h => { if (h.n > 0) rows.push({ day: h.day, n: h.n, where: 'gardée avec ton compte', online: true }); }); } catch (e) { /* 085 pas installé ou pas de réseau */ } }
    rows.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.n - a.n));
    this.setState({ rs: { busy: false, rows: rows } });
  };
  rsProto.rescuePut = async function (row) {
    let d = null;
    try { d = row.online ? await Cloud.rpc('binder_history_get', { p_day: row.day }) : rsRead(await rsGet(row.key)); } catch (e) { d = null; }
    if (!d || !Array.isArray(d.purchases)) { this.setState({ toast: 'Copie illisible pour l’instant : réessaie avec internet' }); this.flash(); return; }
    const o = d.orphans || {}, all = BinderCore.add(bnLocal(this.st()), { purchases: d.purchases.concat(o.purchases || []), sales: (d.sales || []).concat(o.sales || []), seq: d.seq });
    if (all.n) {
      // Ce qui revient compte comme un ajout : oublié du repère du compte, sinon un retrait déjà en ligne l'effacerait de nouveau.
      const mk = this.st().binder, here = BinderCore.map(bnLocal(this.st()));
      this.bnApply(all, d.cards, mk && mk.base ? { uid: mk.uid, rev: mk.rev, base: Object.fromEntries(Object.entries(mk.base).filter(([k]) => here[k] !== undefined)) } : mk);
    }
    this.setState({ toast: all.n ? 'Classeur complété : ' + bnPlural(bnCount(all)) + ' en tout' : 'Rien ne manque : ton classeur contient déjà tout ce qu’il y a dans cette copie' });
    this.flash();
  };
  const rsBaseRender = rsProto.renderVals;
  rsProto.renderVals = function () {
    const r = rsBaseRender.call(this), v = this.st().rs, rows = (v && v.rows) || [];
    r.rs = {
      intro: 'Il est enregistré deux fois sur ce téléphone et gardé avec ton compte. Une copie de chaque jour est aussi conservée une semaine.',
      closed: !v, isOpen: !!v, open: () => this.rescueOpen(),
      note: v && v.busy ? 'Recherche des copies…' : rows.length ? 'Choisis un jour : les cartes qui manquent reviennent. Rien n’est retiré de ton classeur actuel.' : 'Pas encore de copie : la première se fait dès que tu ajoutes une carte.',
      rows: rows.map(x => ({ day: rsDay(x.day), sub: bnPlural(x.n) + ' · ' + x.where, label: 'Remettre la copie du ' + rsDay(x.day).toLowerCase() + ', ' + x.where, go: () => this.rescuePut(x) }))
    };
    return r;
  };
