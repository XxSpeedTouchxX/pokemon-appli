  // ——— Classeur gardé avec le compte (2026-12-28, « go » du porteur) ———
  // Constat : un joueur perdait toutes ses cartes à chaque ouverture. Le classeur n'existait que sur le téléphone, et une
  // écriture refusée (espace de l'app plein) passait inaperçue. Désormais :
  //   - joueur connecté : achats, ventes et cartes citées partent sur le serveur quelques secondes après chaque changement
  //     (tools/supabase/063_classeur_en_ligne.sql) et reviennent à l'ouverture, à la connexion et au retour sur l'app ;
  //   - deux téléphones : les ajouts, modifications et retraits de chacun sont réunis (binder-core.js) ;
  //   - si le téléphone n'enregistre plus, le joueur est prévenu (message, puis encadré sur l'accueil).
  // La marque « binder » (compte, version, empreintes) est enregistrée DANS la collection (persist.js), donc toujours
  // d'accord avec elle : une vieille collection relue ne passe jamais pour une suppression de cartes.
  // Sans 065 sur le serveur, ou hors connexion : tout reste sur le téléphone, comme avant. Noms en BN_ ou bn.
  const bnProto = Component.prototype;
  const BN_WAIT = 'pkm-binder-wait-'; // changements pas encore envoyés d'un autre compte du même téléphone
  const BN = { off: false, busy: null, again: false, timer: null, retry: 0, uid: '', at: 0, state: '', warned: false, later: false, started: false };
  const bnPlural = n => n.toLocaleString('fr-FR') + (n > 1 ? ' cartes ou items' : ' carte ou item');
  const bnCount = b => (b.purchases || []).reduce((t, a) => t + (a.lines || []).reduce((u, l) => u + (Number(l.qty) || 0), 0), 0);
  const bnOn = () => DEVICE.enabled && !BN.off && Cloud.on() && Cloud.signedIn();
  const bnMark = s => (s.binder && s.binder.uid ? s.binder : null);

  // Classeur complet du téléphone : les lignes mises de côté (article introuvable, persist.js) y retrouvent leur achat.
  const bnLocal = s => {
    const o = s.orphans || {}, side = new Map((o.purchases || []).map(a => [String(a.id), a]));
    const purchases = (s.purchases || []).map(a => { const x = side.get(String(a.id)); if (!x) return a; side.delete(String(a.id)); return Object.assign({}, a, { lines: a.lines.concat(x.lines) }); });
    return { purchases: purchases.concat(Array.from(side.values())), sales: (s.sales || []).concat(o.sales || []), seq: s.seq };
  };
  // Du nouveau à envoyer ? Calcul refait seulement quand la collection a changé.
  let bnMemo = null;
  const bnDirty = s => {
    const m = bnMark(s), ses = Cloud.session(), k = [s.purchases, s.sales, s.orphans, s.binder];
    if (!ses) return false;
    if (!m || m.uid !== ses.uid) return true;
    if (!bnMemo || k.some((v, i) => v !== bnMemo.k[i])) bnMemo = { k: k, v: !BinderCore.same(BinderCore.map(bnLocal(s)), m.base || {}) };
    return bnMemo.v;
  };
  // Retraits voulus (2027-01-02, C1) : quelques lignes à la fois, ou un geste qui remplace tout le classeur (bnWipeOk).
  // Ils sont comptés dans la marque (« cut ») et repartent de zéro à chaque synchronisation. Une disparition massive qui
  // ne vient d'aucun geste n'est pas comptée : BinderCore.guard la répare depuis le serveur.
  const bnWipeOk = () => { BN.allow = true; };
  const bnTrack = s => {
    const ref = [s.purchases, s.sales, s.orphans];
    if (BN.ref && ref.every((v, i) => v === BN.ref[i])) return;
    const b = bnLocal(s), ids = new Set(b.purchases.map(a => 'p:' + a.id).concat(b.sales.map(v => 's:' + v.id))), mk = bnMark(s);
    if (BN.ids && mk) {
      let gone = 0;
      BN.ids.forEach(k => { if (!ids.has(k) && mk.base && mk.base[k]) gone++; });
      if (gone && (BN.allow || gone < BinderCore.LOST)) mk.cut = (mk.cut || 0) + gone;
    }
    BN.ids = ids; BN.ref = ref; BN.allow = false;
  };
  bnProto.bnData = function (b) {
    const cards = {};
    const add = id => { if (cards[id]) return; const raw = TCG.raw(id); if (raw) cards[id] = raw; };
    b.purchases.forEach(a => (a.lines || []).forEach(l => add(l.pid)));
    b.sales.forEach(v => add(v.pid));
    return { v: 1, purchases: b.purchases, sales: b.sales, seq: b.seq, cards: cards };
  };
  // Classeur reçu ou réuni : affiché et enregistré avec sa marque.
  bnProto.bnApply = function (b, cards, mark) {
    bnWipeOk();
    TCG.saved = Object.assign({}, cards || {}, TCG.saved || {});
    const s = this.st(), have = new Set(s.extra || []), ids = [];
    b.purchases.forEach(a => (a.lines || []).forEach(l => ids.push(l.pid)));
    b.sales.forEach(v => ids.push(v.pid));
    const more = Array.from(new Set(ids)).filter(id => !have.has(id) && TCG.raw(id));
    if (more.length) this.setState({ extra: (s.extra || []).concat(more) });
    const p = this.splitKnown(b.purchases, b.sales);
    const patch = { purchases: p.purchases, sales: p.sales, orphans: p.orphans, seq: Math.max(Number(s.seq) || 100, Number(b.seq) || 100), binder: mark };
    // Cartes revenues : déjà récompensées, comme pour un import.
    if (Array.isArray(s.pkSeen)) patch.pkSeen = Array.from(new Set(s.pkSeen.concat(ids)));
    this.setState(patch);
    bnTrack(this.st());
  };

  bnProto.binderSync = function () {
    if (!bnOn()) return Promise.resolve(null);
    if (BN.busy) { BN.again = true; return BN.busy; }
    clearTimeout(BN.timer); BN.timer = null;
    BN.busy = this.bnRun().then(() => { BN.state = 'ok'; BN.retry = 0; BN.at = Date.now(); }, e => {
      BN.state = 'wait';
      if (e && e.code === 'not_installed') { BN.off = true; BN.state = ''; return; }
      // Réseau coupé ou serveur occupé : nouvel essai de plus en plus espacé, et à chaque retour sur l'app.
      if (e && e.code !== 'login') this.bnLater([15000, 60000, 300000][Math.min(BN.retry++, 2)]);
      if (e && e.code !== 'network') console.warn('Dropicards : classeur en ligne indisponible', e.message);
    }).then(() => { BN.busy = null; if (BN.again) { BN.again = false; if (BN.state === 'ok' && bnDirty(this.st())) this.bnLater(500); } });
    return BN.busy;
  };
  bnProto.bnLater = function (ms) {
    if (BN.off) return;
    clearTimeout(BN.timer);
    BN.timer = setTimeout(() => { BN.timer = null; this.binderSync(); }, ms);
  };
  bnProto.bnRun = async function () {
    const uid = (Cloud.session() || {}).uid;
    if (!uid) return;
    const still = () => DEVICE.enabled && (Cloud.session() || {}).uid === uid;
    const m0 = bnMark(this.st());
    let got = await Cloud.rpc('binder_get', { p_rev: m0 && m0.uid === uid ? m0.rev : 0 });
    for (let i = 0; i < 5; i++) {
      if (!still() || !got) return;
      // Aucune attente entre ici et l'envoi : l'état lu est celui du moment.
      bnTrack(this.st());
      const s = this.st(), mk = bnMark(s), rev = Number(got.rev) || 0, key = BN_WAIT + uid;
      let mine = bnLocal(s), base = mk && mk.uid === uid ? mk.base || {} : {}, cut = (mk && mk.cut) || 0, waited = false;
      if (mk && mk.uid !== uid) {
        // Autre compte sur ce téléphone : son classeur est à lui. Ce qui n'est pas encore en ligne est gardé pour son retour.
        if (!BinderCore.same(BinderCore.map(mine), mk.base || {})) {
          try { localStorage.setItem(BN_WAIT + mk.uid, JSON.stringify(Object.assign(this.bnData(mine), { base: mk.base || {}, cut: mk.cut || 0 }))); } catch (e) { const x = new Error('Espace plein'); x.code = 'full'; throw x; }
        }
        mine = { purchases: [], sales: [], seq: 100 }; base = {}; cut = 0;
        try {
          const w = JSON.parse(localStorage.getItem(key) || 'null');
          if (w && Array.isArray(w.purchases) && Array.isArray(w.sales)) { mine = w; base = w.base || {}; cut = w.cut || 0; waited = true; TCG.saved = Object.assign({}, w.cards || {}, TCG.saved || {}); }
        } catch (e) { /* illisible : la version du serveur suffit */ }
      }
      // Pas de classeur sur le serveur : rien n'a pu y être retiré.
      const srv = got.data && Array.isArray(got.data.purchases) ? got.data : rev ? null : { purchases: [], sales: [] };
      if (!rev) base = {};
      const G = BinderCore.guard(base, mine, cut); base = G.base;
      if (G.lost && !srv) { got = await Cloud.rpc('binder_get', { p_rev: 0 }); continue; } // il faut la version du serveur pour réparer
      if (srv) {
        const all = BinderCore.merge(base, mine, srv), theirs = BinderCore.map(srv);
        const before = BinderCore.map(bnLocal(s)), back = bnCount(all);
        const mark = { uid: uid, rev: rev, base: theirs };
        if (!BinderCore.same(BinderCore.map(all), before)) {
          this.bnApply(all, srv.cards, mark);
          if ((!Object.keys(before).length || G.lost) && back) { this.setState({ toast: 'Ton classeur est de retour : ' + bnPlural(back) }); this.flash(); }
        } else this.setState({ binder: mark });
      }
      const now = this.st(), out = bnLocal(now), map = BinderCore.map(out), cur = bnMark(now);
      const done = () => { if (waited) { try { localStorage.removeItem(key); } catch (e) { /* rien */ } } };
      if (!cur || BinderCore.same(map, cur.base || {})) { done(); return; }
      const r = await Cloud.rpc('binder_save', { p_rev: cur.rev, p_data: this.bnData(out) });
      if (!still()) return;
      if (r && r.ok) { this.setState({ binder: { uid: uid, rev: Number(r.rev) || 0, base: map } }); done(); return; }
      got = r; // un autre téléphone est passé entre-temps : on réunit, puis on renvoie
    }
    throw new Error('Classeur modifié sans arrêt sur un autre appareil');
  };

  // Chaque enregistrement sur le téléphone : envoi 2,5 s plus tard s'il y a du nouveau, et alerte si l'écriture échoue.
  const bnBaseSave = bnProto.saveNow;
  bnProto.saveNow = function () {
    if (DEVICE.enabled) bnTrack(this.st());
    bnBaseSave.call(this);
    if (!DEVICE.enabled) return;
    if (DEVICE.ok === false && !BN.warned) {
      BN.warned = true;
      setTimeout(() => { this.setState({ toast: 'Ton téléphone n’enregistre plus ton classeur' }); this.flash(); }, 0);
    } else if (DEVICE.ok) { if (BN.warned) { BN.warned = false; BN.later = false; } }
    if (bnOn() && !BN.busy && (!BN.timer || !DEVICE.ok) && bnDirty(this.st())) this.bnLater(DEVICE.ok ? 2500 : 300); // téléphone qui n'enregistre plus : tout de suite
    else if (BN.busy) BN.again = true;
  };
  // Encadré de l'accueil (à la place du rappel de sauvegarde, backup.js).
  const bnBaseReminder = bnProto.bkReminder;
  bnProto.bkReminder = function (s) {
    if (!DEVICE.enabled || DEVICE.ok !== false) return bnBaseReminder.call(this, s);
    if (BN.later) return null;
    const safe = bnOn() && !!bnMark(s) && !bnDirty(s);
    return {
      text: safe ? 'Ton téléphone n’enregistre plus ton classeur : l’espace réservé à l’app est plein. Tes cartes sont gardées avec ton compte et reviennent à chaque connexion.'
        : 'Attention : ton téléphone n’enregistre plus ton classeur, et tes dernières cartes ne sont pas encore gardées en ligne. Vérifie ta connexion internet, puis touche « Sauvegarder » avant de fermer l’app.',
      save: () => {
        this.saveNow();
        this.binderSync().then(() => {
          const ok = bnOn() && !bnDirty(this.st());
          this.setState({ toast: ok ? 'Classeur gardé avec ton compte' : DEVICE.ok ? 'Classeur enregistré sur ce téléphone' : 'Sauvegarde impossible pour l’instant : réessaie avec internet' });
          this.flash();
        });
      },
      later: () => { BN.later = true; this.setState({}); }
    };
  };

  // Démarrage, connexion (nouveau compte sur l'appareil), retour sur l'app, réseau revenu.
  const bnReady = () => TCG.status !== 'loading' && SEALED.status !== 'loading';
  bnProto.bnStart = function () {
    if (!bnOn()) return;
    if (!bnReady()) { setTimeout(() => this.bnStart(), 700); return; } // catalogue lu d'abord : tous les articles sont reconnus
    this.binderSync();
  };
  const bnBaseRender = bnProto.renderVals;
  bnProto.renderVals = function () {
    const r = bnBaseRender.call(this), uid = Cloud.on() ? (Cloud.session() || {}).uid || '' : '';
    if (uid !== BN.uid) { BN.uid = uid; if (uid) setTimeout(() => this.bnStart(), 0); }
    if (!BN.started) {
      BN.started = true;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') { if (Date.now() - BN.at > 20000) this.bnStart(); }
        else if (BN.timer && bnReady()) this.binderSync(); // départ : envoi tout de suite de ce qui attendait
      });
      window.addEventListener('online', () => this.bnStart());
    }
    if (r.pf && r.pf.trainer && r.pf.trainer.cloudOn && uid && BN.state) {
      r.pf.trainer.note = 'Ton compte Dropicards (adresse, pseudo, âge, compagnon) et ton classeur sont gardés sur notre serveur : tu les retrouves en te connectant. '
        + (BN.state === 'ok' && !bnDirty(this.st()) ? 'Classeur à jour en ligne.' : 'Dernières modifications du classeur en attente d’envoi.');
    }
    return r;
  };
  // Déconnexion : les derniers changements partent d'abord (4 s au plus).
  const bnBaseOut = Cloud.signOut;
  Cloud.signOut = async function () {
    const inst = bnProto._bnInst;
    if (inst && bnOn() && bnReady() && bnDirty(inst.st())) { try { await Promise.race([inst.binderSync(), new Promise(r => setTimeout(r, 4000))]); } catch (e) { /* gardé sur le téléphone */ } }
    return bnBaseOut.call(this);
  };
  const bnBaseBoot = bnProto.scheduleSave;
  bnProto.scheduleSave = function () { bnProto._bnInst = this; return bnBaseBoot.call(this); };
