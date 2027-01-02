  // ——— Récapitulatif du dimanche et widget (2027-01-02, porteur : points I2 et I4 de la liste du 2 janvier) ———
  // La valeur affichée sur l'accueil part au serveur (recap_set, 090_recap_dimanche.sql) avec les articles de la
  // collection : chaque matin, le serveur la recalcule avec les cotes du jour, écrit le dimanche soir « Ta collection :
  // +34 € cette semaine, ta carte star : Pikachu-ex », et donne sa valeur au widget même si l'app n'est pas ouverte.
  // Envoyé seulement si le téléphone reçoit les notifications ou si l'app contient le widget, et seulement quand quelque
  // chose a changé. Déconnexion : le widget est vidé.
  // Rappels des sorties et boutiques suivies : le calendrier à venir (start.js, alertsPlan) part aussi (push_alerts_set).
  // Widget : module natif « Widget » (WidgetPlugin.swift, WidgetPlugin.java), dans les versions de l'app qui l'ont.
  // Ce module partage la portée des autres : ses noms commencent par RC_ ou rc. Mémoire sur l'appareil : pkm-recap-v1.
  const RC = { K: 'pkm-recap-v1', MAX: 400, seen: null, off: false, busy: false, shown: '', hist: 0 };
  const rcLoad = () => { try { const v = JSON.parse(localStorage.getItem(RC.K) || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
  const rcSave = v => { try { localStorage.setItem(RC.K, JSON.stringify(v)); } catch (e) { /* stockage plein ou interdit */ } };
  const rcWidget = () => { try { const w = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Widget; return storeNative && w && typeof w.afficher === 'function' ? w : null; } catch (e) { return null; } };
  // Déconnexion (cloud.js) : le widget ne garde ni la valeur ni le code du compte.
  const rcLeave = () => { const w = rcWidget(); RC.shown = ''; RC.seen = null; try { localStorage.removeItem(RC.K); } catch (e) { /* rien */ } return w && typeof w.effacer === 'function' ? w.effacer().catch(() => {}) : null; };
  const rcHash = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36) + '.' + t.length; };
  const rcProto = Component.prototype;
  // Collection du moment, en centimes : { day, v, rest, items: [[extension, article, centimes, nom]], list }.
  rcProto.recapNow = function (s) {
    const c = this.compute(s), all = [];
    this.catalog().forEach(p => {
      const st = c.stock[p.id], v = st && st.qty > 0 ? Math.round((this.unitVal(p, s.valuation) || 0) * st.qty * 100) : 0;
      if (v > 0) all.push({ p: p, v: v, set: p.tcg && p.set ? String(p.set) : p.type === 'sealed' && (p.real || p.realId) ? '~s' : '' });
    });
    all.sort((a, b) => b.v - a.v);
    const known = all.filter(x => x.set).slice(0, RC.MAX), v = all.reduce((n, x) => n + x.v, 0);
    return { day: realToday(), v: v, rest: v - known.reduce((n, x) => n + x.v, 0), items: known.map(x => [x.set, x.p.realId || x.p.id, x.v, String(x.p.name || '').slice(0, 60)]), list: all };
  };
  // Valeur des 8 derniers jours avec les cartes d'aujourd'hui : les prix seulement, jamais les achats.
  rcProto.recapPts = function (r) {
    const arch = hvArch(this, { P: Object.fromEntries(r.list.map(x => [x.p.id, x.p])) }, r.list.map(x => x.p.id)), days = SEALED.doc && SEALED.doc.days;
    return [7, 6, 5, 4, 3, 2, 1, 0].map(a => Math.round(r.list.reduce((n, x) => n + (a && x.set ? x.v * ratio(x.p, a) : x.v), 0)));
    function ratio(p, a) { const q = HomeCore.unitAt(p, 1, null, null, days, realToday(), a, arch(p)); return q > 1 / 3 && q < 3 ? q : 1; }
  };
  rcProto.recapTick = async function (force) {
    const s = this.st(), w = rcWidget(), on = ntCloud();
    if (RC.busy || !DEVICE.enabled || s.onb > 0 || TCG.status !== 'ready' || SEALED.status !== 'ready' || !(w || (on && s.pushOn))) return;
    const uid = on ? (Cloud.session() || {}).uid || '' : '', now = [s.purchases, s.sales, !!s.masked, ntOn(s, 'recap'), ntOn(s, 'alerts'), s.alerts, s.alertsDone, realToday(), uid, !!s.pushOn, RC.hist];
    if (!force && RC.seen && now.every((x, i) => x === RC.seen[i])) return;
    RC.seen = now; RC.busy = true;
    try {
      const r = this.recapNow(s), m = rcLoad();
      if (m.uid !== uid) { m.uid = uid; m.sent = ''; m.al = ''; m.token = ''; }
      if (on && !RC.off) try {
        const body = { day: r.day, rest: r.rest, items: r.items, on: ntOn(s, 'recap'), masked: !!s.masked }, key = rcHash(JSON.stringify(body));
        if (m.sent !== key || !m.token) {
          const got = await Cloud.rpc('recap_set', { p: body });
          if (got && got.token) { m.sent = key; m.token = got.token; }
        }
        if (s.pushOn) {
          const plan = ntOn(s, 'alerts') ? this.alertsPlan(s) : [], k = plan && rcHash(JSON.stringify(plan));
          if (!plan) RC.seen = null; // calendrier pas encore lu : au prochain passage
          else if (m.al !== k) { await Cloud.rpc('push_alerts_set', { items: plan }); m.al = k; }
        }
        rcSave(m);
      } catch (e) {
        // Script 090 pas encore installé : rien jusqu'à la prochaine ouverture. Sinon, nouvel essai à la minute suivante.
        if (e && e.status === 404) RC.off = true; else RC.seen = null;
      }
      if (w) {
        const pts = this.recapPts(r);
        // Archives des prix encore en lecture : la courbe est refaite une fois au passage suivant.
        if (!RC.hist) setTimeout(() => { RC.hist = 1; this.recapTick(); }, 5000);
        const out = { v: r.v, d7: pts[7] - pts[0], pts: pts, masque: !!s.masked, jour: r.day, url: Cloud.url || '', cle: Cloud.key || '', jeton: on ? m.token || '' : '' }, key = JSON.stringify(out);
        if (RC.shown !== key) { await w.afficher(out); RC.shown = key; }
      }
    } catch (e) { RC.seen = null; } finally { RC.busy = false; }
  };
  const rcBaseInit = rcProto.notifInit;
  rcProto.notifInit = function () {
    const first = !this.ntTimer;
    rcBaseInit.call(this);
    if (!first) return;
    setTimeout(() => this.recapTick(), 6000);
    setInterval(() => this.recapTick(), 60000);
    // Quitter l'app : la valeur part tout de suite au widget.
    try { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.recapTick(); }); } catch (e) { /* rien */ }
  };
