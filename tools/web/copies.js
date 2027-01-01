  // ——— Exemplaires : langue et état de chaque ajout ———
  // La maquette n'enregistrait que l'article et la quantité de chaque ajout (lignes { pid, qty }) : la langue et l'état
  // choisis dans la fiche du scan étaient perdus. Chaque ligne d'achat garde désormais sa langue (FR, JP, EN) et son
  // état (cartes : Near Mint, Excellent, Joué ; scellé : Scellé d'origine, Boîte abîmée), choisis au scan ou dans
  // « Ajout », et enregistrés sur l'appareil avec le reste. Les ajouts plus anciens comptent comme FR et Near Mint (ou
  // Scellé d'origine).
  // États des cartes (2026-10-22, liste du porteur) : Mint, Near Mint, Excellent, Good, Played, Poor, du meilleur au
  // moins bon ; l'état par défaut reste Near Mint (celui des cotes Cardmarket). Les anciens « Joué » (PL) deviennent Played.
  const COPY = {
    langs: ['FR', 'EN', 'JP'], // ordre du porteur (2027-01-01)
    conds: {
      card: [['MT', 'Mint'], ['NM', 'Near Mint'], ['EX', 'Excellent'], ['GD', 'Good'], ['PL', 'Played'], ['PO', 'Poor']],
      sealed: [['SO', 'Scellé d’origine'], ['AB', 'Boîte abîmée']]
    },
    notes: {
      MT: 'Neuve, tout juste sortie du booster, sans aucun défaut visible à l’œil nu (coins parfaits, surface intacte, centrage optimal).',
      NM: 'Quasi neuve : de très légères imperfections de fabrication (un tout petit point blanc, une micro-rayure quasi invisible).',
      EX: 'Usure légère mais visible : petits points blancs sur les bords ou les coins, légères micro-rayures sur l’illustration ou l’holo.',
      GD: 'Usure marquée, visible sans effort : bords et coins blanchis, rayures plus nettes, légers coups ou pressions.',
      PL: 'Usure avancée, défauts importants : pliures visibles, creux, rayures profondes, surface ternie.',
      PO: 'État très dégradé : pliures majeures, déchirures, dégâts liés à l’humidité, morceaux manquants.'
    }
  };
  const copyConds = p => COPY.conds[p && p.type === 'sealed' ? 'sealed' : 'card'];
  // État par défaut : Near Mint pour une carte, Scellé d'origine pour le scellé.
  const copyDef = p => (p && p.type === 'sealed' ? 'SO' : 'NM');
  // Rang de l'état choisi dans un formulaire (null ou absent : l'état par défaut).
  const copyIdx = (p, v) => { const l = copyConds(p); return typeof v === 'number' && v >= 0 && v < l.length ? v : Math.max(0, l.findIndex(c => c[0] === copyDef(p))); };
  const copyCode = (p, i) => copyConds(p)[copyIdx(p, i)][0];
  // Bouton d'état : bulle illustrée pour une carte (plus de pourcentage sous l'état, porteur, 2027-01-01) ; texte seul pour le scellé.
  const copyChip = (self, p, c, on, pick) => {
    const card = !(p && p.type === 'sealed');
    return Object.assign({ label: c[1], on: on, pick: pick, hasIcon: card, icon: card ? 'img/conds/' + c[0].toLowerCase() + '.svg' : '', pct: '', hasPct: false,
      aria: c[1] }, self.choice(on));
  };
  const copyLabel = (p, code) => { const l = copyConds(p), f = l.find(c => c[0] === code) || l.find(c => c[0] === copyDef(p)); return f[1]; };
  // Sous-titre d'un article sans sa langue ni son état (« Ultra rare · FR · Near Mint » → « Ultra rare »).
  const copyBase = sub => String(sub || '').replace(/ · (FR|EN|JP)( · (Mint|Near Mint|Excellent|Good|Played|Poor|Joué))?$/, '');
  // Exemplaires ajoutés d'un article, par langue et état, du groupe le plus nombreux au moins nombreux.
  function copiesOf(purchases, p) {
    const g = new Map();
    (purchases || []).forEach(a => (a.lines || []).forEach(l => {
      if (l.pid !== p.id) return;
      const k = (l.lang || 'FR') + '|' + (l.cond || copyDef(p)) + '|' + (l.gr || '');
      g.set(k, (g.get(k) || 0) + (l.qty || 0));
    }));
    return [...g.entries()].map(([k, qty]) => { const [lang, cond, gr] = k.split('|'), G = gradeOf(gr); return { lang: lang, cond: cond, gr: G ? gr : '', label: G ? gradeName(G) : copyLabel(p, cond), qty: qty }; })
      .sort((a, b) => b.qty - a.qty);
  }
  const copyProto = Component.prototype;
  // Liste « Ma collection » et grille de la Collection : « FR · Near Mint », ou « FR, EN · 2 états ».
  copyProto.copySub = function (p, s) {
    const g = copiesOf(s.purchases, p);
    if (!g.length) return p.sub;
    const langs = [...new Set(g.map(c => c.lang))], conds = [...new Set(g.map(c => c.cond))];
    return copyBase(p.sub) + ' · ' + langs.join(', ') + ' · ' + (conds.length > 1 ? conds.length + ' états' : g[0].label);
  };
  // Historique d'achat de la fiche : langue et état de la ligne.
  copyProto.copyMeta = function (p, l) { return l ? ' · ' + (l.lang || 'FR') + ' · ' + copyLabel(p, l.cond) : ''; };

  // Enregistrement : la ligne ajoutée reçoit la langue et l'état préparés par saveScan ou saveBuy.
  const baseCopyRecord = copyProto.addRecord;
  copyProto.addRecord = function (s, pid, qty, price, where, by) {
    const r = baseCopyRecord.call(this, s, pid, qty, price, where, by), meta = this.__copy;
    if (meta && r.purchases && r.purchases.length && r.purchases !== s.purchases) {
      // Nouvelle liste (2026-12-04, porteur : carte gradée ajoutée au prix non gradé) : modifier l'ajout en place gardait
      // la même liste, et la valeur du classeur, déjà calculée et mise en mémoire sans la note, n'était pas refaite.
      const list = r.purchases.slice(), rec = list[list.length - 1];
      list[list.length - 1] = Object.assign({}, rec, { lines: rec.lines.map(l => (l.pid === pid ? Object.assign({}, l, meta) : l)) });
      r.purchases = list;
    }
    return r;
  };
  const copyItemOf = (inst, id) => inst.catalog().find(q => q.id === id);
  const baseCopySaveScan = copyProto.saveScan;
  copyProto.saveScan = function () {
    const s = this.st(), sf = s.sf || {};
    this.__copy = Object.assign({ lang: sf.lang || 'FR', cond: copyCode(copyItemOf(this, this.scanTarget(s)), sf.cond) }, sf.ed === 0 || sf.ed === 1 ? { ed: sf.ed } : {});
    try { baseCopySaveScan.call(this); } finally { this.__copy = null; }
  };
  const baseCopySaveBuy = copyProto.saveBuy;
  copyProto.saveBuy = function () {
    const s = this.st(), f = s.f || {};
    this.__copy = { lang: f.lang || 'FR', cond: copyCode(copyItemOf(this, f.pid), f.cond) };
    if (f.ed === 0 || f.ed === 1) this.__copy.ed = f.ed; // tampon « Édition 1 » (edition.js)
    if (f.grOn && gradeOf(f.gr)) this.__copy.gr = f.gr; // carte gradée (graded.js) : note de l'exemplaire
    try { baseCopySaveBuy.call(this); } finally { this.__copy = null; }
  };
  const baseCopySeed = copyProto.formSeed;
  copyProto.formSeed = function (p) { return Object.assign(baseCopySeed.call(this, p), { lang: 'FR', cond: null, ed: null }); };

  // Fiche du scan : mêmes états que le formulaire « Ajout » (Near Mint par défaut).
  const baseCopyScanSeed = copyProto.scanFormSeed;
  copyProto.scanFormSeed = function () { return Object.assign(baseCopyScanSeed.call(this), { cond: null, ed: null }); };
  const baseCopyScanResult = copyProto.vScanResult;
  copyProto.vScanResult = function (x) {
    const r = baseCopyScanResult.call(this, x), sf = x.s.sf || {}, p = x.P[this.scanTarget(x.s)], ci = copyIdx(p, sf.cond);
    r.conds = copyConds(p).map((c, i) => copyChip(this, p, c, ci === i, () => this.setSF({ cond: i })));
    return r;
  };

  // Formulaire « Ajout » : langue et état, comme dans la fiche du scan.
  const baseCopySheet = copyProto.vSheet;
  copyProto.vSheet = function (x) {
    const sh = baseCopySheet.call(this, x), f = x.s.f || {};
    if (!sh.isBuy) return Object.assign(sh, { showCopy: false, ed: { show: false }, copyLangs: [], copyConds: [] });
    const lang = f.lang || 'FR', list = copyConds(x.P[f.pid]), ci = copyIdx(x.P[f.pid], f.cond);
    return Object.assign(sh, {
      showCopy: true, ed: edBox(this, x.P[f.pid], lang, f.ed, n => this.setF({ ed: n })),
      copyLangs: COPY.langs.map(l => Object.assign({ label: l, flag: this.flag(l), on: lang === l, pick: () => this.setF({ lang: l, ed: null }) }, this.chip(lang === l))),
      copyConds: list.map((c, i) => copyChip(this, x.P[f.pid], c, ci === i, () => this.setF({ cond: i })))
    });
  };
  // Fiche : résumé des exemplaires ajoutés ; drapeau de la langue la plus présente.
  const baseCopyItem = copyProto.vItem;
  copyProto.vItem = function (x) {
    const it = baseCopyItem.call(this, x), p = x.P[x.s.itemId] || x.cat[0];
    const g = p ? copiesOf(x.s.purchases, p) : [];
    it.copyText = g.length ? 'Tes ajouts : ' + g.map(c => c.qty + ' × ' + c.lang + ' · ' + c.label).join(', ') : '';
    if (g.length) it.flag = this.flag(g[0].lang);
    return it;
  };
