  // ——— Cote selon l'état et la langue (B1), vendre un exemplaire précis (B2) ; 2026-10-09 ———
  // B1 : la valeur de la collection compte chaque exemplaire restant avec un coefficient d'estimation, affiché avec sa
  // règle : état (Mint 108 % depuis le 2027-01-01, porteur ; 115 % avant ; Near Mint 100 %, Excellent 85 %, Good 70 %, Played 55 %, Poor 30 % depuis le 2026-10-22, validés par le porteur ;
  // Boîte abîmée 85 %) et langue (valLang). La cote d'une carte (fiche, Marché) reste celle d'un
  // exemplaire Near Mint. Réglages › « Selon l'état et la langue » permet de revenir à la cote brute.
  // B2 : à la vente, on choisit l'ajout d'où vient l'exemplaire ; la marge prend son prix d'achat (margin-patch.mjs).
  // Exemplaires restants : une vente désignée retire de son ajout ; les autres retirent les plus anciens d'abord.
  // Ce module partage la portée des autres : ses noms commencent par VAL_ ou val.
  const VAL_COND = { MT: 1.08, NM: 1, EX: 0.85, GD: 0.7, PL: 0.55, PO: 0.3, SO: 1, AB: 0.85 };
  // Langue (2027-01-01, porteur : plus de pourcentage selon la langue) : FR à la cote Cardmarket ; une carte
  // japonaise à la tendance de sa version japonaise (data/cards-jp.json), sinon à la cote ; une carte anglaise au prix TCGplayer
  // (porteur, même jour : « mets aussi le prix TCGplayer dans le classeur »), sinon à la cote.
  // Garde-fou : TCGplayer et Cardmarket à plus de 5 fois l'un de l'autre, pour une carte d'au moins 5 €, c'est presque toujours le prix
  // d'une autre version (Mew ex ex12-88 : 1,37 € contre 226 €) ; la cote Cardmarket reste alors comptée.
  const VAL_US_GAP = 5, VAL_US_MIN = 5;
  const valUs = id => {
    const p = TCG.item(id), t = p && p.tcp, b = p ? coteBase(p.cm, p.avg30, p.avg7) : 0;
    if (!(t > 0)) return 0;
    return b > 0 && Math.max(t, b) >= VAL_US_MIN && Math.max(t, b) > VAL_US_GAP * Math.min(t, b) ? 0 : t;
  };
  let valApp = null;
  // lang : « FR », « EN », « JP », suivi de l'édition (« FR Éd. 1 », edition.js).
  const valLang = (key, raw, id) => {
    if (!(raw > 0) || !id) return 1;
    const lang = edL(key), ed = edOfKey(key), p = ed === null ? null : TCG.item(id);
    return valLang2(lang, raw, id) * (p ? edFactor(p, lang, ed, raw * valLang2(lang, raw, id)) : 1);
  };
  const valLang2 = (lang, raw, id) => {
    // Set de Base anglais sans prix TCGplayer : tirage illimité de Cardmarket (la cote française est celle du premier tirage).
    if (lang === 'EN' && !valUs(id)) { const b = TCG.item(id); if (b && b.ed1 && b.cmh > 0) return b.cmh / raw; }
    if (lang === 'EN') return (valUs(id) || raw) / raw;
    if (lang !== 'JP') return 1;
    const d = fiJp(valApp, id), j = d && d.prices && d.prices[id], e = d && d.est && d.est.ja && d.est.ja[id];
    return ((j && coteBase(j[1], j[2], j[3])) || e || raw) / raw;
  };
  const valPct = n => Math.round(n * 100) + ' %';
  const valCoef = (lang, cond, raw, id) => valLang(lang, raw, id) * (cond in VAL_COND ? VAL_COND[cond] : 1);
  const valProto = Component.prototype;

  // Exemplaires restants de chaque ajout, par article : { pid: [{ aid, k, date, where, lang, cond, qty, left }] }.
  function valLeftAll(purchases, sales) {
    const ev = [];
    purchases.forEach(a => ev.push({ t: 0, date: a.date, seq: a.seq || 0, a: a }));
    sales.forEach(v => ev.push({ t: 1, date: v.date, seq: v.seq || 0, v: v }));
    ev.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0) || (x.seq - y.seq) || (x.t - y.t));
    const out = {};
    ev.forEach(e => {
      if (e.t === 0) {
        e.a.lines.forEach((l, k) => {
          (out[l.pid] = out[l.pid] || []).push({ aid: e.a.id, k: k, date: e.a.date, where: e.a.where || '', lang: edLang(l), cond: l.cond || '', gr: l.gr || '', qty: l.qty, left: l.qty });
        });
        return;
      }
      const v = e.v, list = out[v.pid] || [];
      let q = v.qty;
      const take = g => { const n = Math.min(q, g.left); g.left -= n; q -= n; };
      if (v.from) list.filter(g => g.aid === v.from).forEach(take);
      list.forEach(g => { if (q > 0) take(g); });
    });
    return out;
  }
  let valMemo = { p: null, s: null, left: {} };
  const valLeft = s => {
    if (valMemo.p !== s.purchases || valMemo.s !== s.sales) valMemo = { p: s.purchases, s: s.sales, left: valLeftAll(s.purchases || [], s.sales || []) };
    return valMemo.left;
  };
  // Valeur moyenne d'un exemplaire : chaque exemplaire d'une carte est arrondi comme la cote (cardVal, catalog.js).
  const valUnit = (s, p, u) => {
    const list = (valLeft(s)[p.id] || []).filter(g => g.left > 0), n = list.reduce((t, g) => t + g.left, 0);
    return n ? list.reduce((t, g) => t + g.left * cardVal(p, u * valCoefG(g.lang, g.cond, g.gr, u, p.id)), 0) / n : u; // note d'une carte gradée : graded.js
  };
  valProto.valOn = function () { valApp = this; return !this.state || this.state.valAdj !== false; };

  // Valeur d'un exemplaire de la collection : cote × coefficient moyen des exemplaires restants.
  // snap() (messages « collection à … ») évalue un état hypothétique : les coefficients suivent cet état.
  const valBaseUnit = valProto.unitVal;
  valProto.unitVal = function (p, valuation) {
    const u = valBaseUnit.call(this, p, valuation), s = this.__valS || this.state;
    return u && s && this.valOn() ? valUnit(s, p, u) : u;
  };
  const valBaseSnap = valProto.snap;
  valProto.snap = function (s, patch) {
    const keep = this.__valS;
    this.__valS = Object.assign({}, s, patch);
    try { return valBaseSnap.call(this, s, patch); } finally { this.__valS = keep; }
  };
  // Cote brute (Near Mint), pour la fiche.
  valProto.rawVal = function (p, valuation) { return valBaseUnit.call(this, p, valuation); };

  // Fiche : valeur de tes exemplaires et règle appliquée.
  const valBaseItem = valProto.vItem;
  valProto.vItem = function (x) {
    const it = valBaseItem.call(this, x), s = x.s, p = x.P[s.itemId] || x.cat[0];
    const list = p ? (valLeft(s)[p.id] || []).filter(g => g.left > 0) : [];
    const groups = new Map();
    list.forEach(g => { const key = g.lang + '|' + (g.cond || copyDef(p)); groups.set(key, (groups.get(key) || 0) + g.left); });
    const raw = p ? this.rawVal(p, s.valuation) : 0, n = list.reduce((t, g) => t + g.left, 0);
    const adj = [...groups.keys()].some(k => { const [l, c] = k.split('|'); return valCoef(l, c, raw, p.id) !== 1; });
    it.hasValNote = !!(raw && n && adj);
    it.valNote = it.hasValNote
      ? 'Valeur de tes exemplaires : ' + [...groups.entries()].map(([k, q]) => { const [l, c] = k.split('|'); return q + ' × ' + l + ' ' + copyLabel(p, c) + ' (' + valPct(valCoef(l, c, raw, p.id)) + ')'; }).join(', ')
        + (this.valOn() ? ' = ' + x.mask(this.eur(valUnit(s, p, raw) * n)) + ' au lieu de ' + x.mask(this.eur(raw * n)) + ' en Near Mint.' : '. Non compté : Réglages › « Selon l’état et la langue ».')
      : '';
    return it;
  };

  // Réglages : interrupteur et règle.
  const valBaseSettings = valProto.vSettings;
  valProto.vSettings = function (x) {
    const r = valBaseSettings.call(this, x), on = this.valOn();
    r.valAdj = {
      on: on, label: 'Selon l’état et la langue', state: on ? 'Activé' : 'Désactivé',
      toggle: () => this.setState({ valAdj: !on }),
      rule: 'Estimation : Mint 108 %, Near Mint 100 %, Excellent 85 %, Good 70 %, Played 55 %, Poor 30 %, Boîte abîmée 85 % ; carte japonaise au prix de sa version japonaise, carte anglaise au prix TCGplayer. La fiche de chaque carte garde la cote Near Mint.',
      bg: on ? 'var(--pkm-accent)' : 'transparent', fg: on ? 'var(--pkm-on-accent)' : 'var(--pkm-t2)'
    };
    return r;
  };

  // ——— B2 : choix de l'exemplaire vendu ———
  const valBaseSeed = valProto.formSeed;
  valProto.formSeed = function (p) { return Object.assign(valBaseSeed.call(this, p), { from: null }); };
  // Ajout désigné, s'il contient bien l'article vendu.
  const valFromOf = (s, f) => {
    const a = f && f.from ? s.purchases.find(q => q.id === f.from) : null;
    return a && a.lines.some(l => l.pid === f.pid) ? a.id : null;
  };
  const valBaseDraft = valProto.draftSale;
  valProto.draftSale = function (s) {
    const d = valBaseDraft.call(this, s);
    d.from = valFromOf(s, s.f);
    return d;
  };
  // Exemplaires restants des ajouts d'un article, sans la vente en cours de modification.
  valProto.valChoices = function (s, pid, editId) {
    const sales = s.sales.filter(v => v.id !== editId), left = valLeftAll(s.purchases, sales)[pid] || [];
    const c = this.compute(Object.assign({}, s, { sales: sales })), p = this.catalog().find(q => q.id === pid);
    return left.filter(g => g.left > 0).map(g => {
      const al = c.buys[g.aid], unit = al ? al[g.k] / g.qty : null;
      return Object.assign({}, g, { unit: unit, label: g.lang + ' · ' + copyLabel(p, g.cond) + ' · ' + this.d2(g.date) + (g.where ? ' · ' + g.where : '') });
    });
  };
  const valBaseSheet = valProto.vSheet;
  valProto.vSheet = function (x) {
    const sh = valBaseSheet.call(this, x), s = x.s, f = s.f || {};
    if (!sh.isSell) return Object.assign(sh, { showFrom: false, fromOpts: [] });
    const list = this.valChoices(s, f.pid, f.editId), from = valFromOf(s, f), cur = list.find(g => g.aid === from);
    const opt = (on, label, right, pick) => Object.assign({ label: label, right: right, on: on, pick: pick }, this.choice(on));
    sh.showFrom = list.length > 0;
    sh.fromOpts = [opt(!from, 'Peu importe', 'coût moyen', () => this.setF({ from: null }))]
      .concat(list.map(g => opt(from === g.aid, g.label, (g.unit === null ? 'prix inconnu' : this.eur(g.unit) + ' / u') + ' · reste ' + g.left, () => this.setF({ from: g.aid }))));
    if (from && sh.lines && sh.lines[2]) {
      const d = this.draftSale(s), r = this.compute(Object.assign({}, s, { sales: s.sales.filter(v => v.id !== d.id).concat([d]) })).sales[d.id];
      sh.lines[2].label = 'Coût d’achat de cet exemplaire' + (r && !r.costUnknown ? ' (' + this.eur(r.pru) + (f.qty > 1 ? ' × ' + f.qty : '') + ')' : ' (prix inconnu)');
    }
    if (from && cur && f.qty > cur.left && !sh.hasError) {
      sh.error = 'Il ne reste que ' + cur.left + ' exemplaire' + (cur.left > 1 ? 's' : '') + ' de cet ajout.';
      Object.assign(sh, { hasError: true, disabled: true, saveOpacity: '0.45' });
    }
    return sh;
  };
  const valBaseSaveSell = valProto.saveSell;
  valProto.saveSell = function () {
    const s = this.st(), f = s.f || {}, from = valFromOf(s, f);
    if (from) {
      const cur = this.valChoices(s, f.pid, f.editId).find(g => g.aid === from);
      if (!cur || f.qty > cur.left) return;
    }
    valBaseSaveSell.call(this);
  };
