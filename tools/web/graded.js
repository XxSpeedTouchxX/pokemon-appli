  // ——— Cartes gradées (2026-11-01, porteur : « une rubrique où on peut rentrer qu'elle est gradée, de quelle
  // entreprise et quelle note elle a eue ; le prix sera mis à jour et il apparaîtra sur la carte le logo de la marque
  // avec la note, pour la dissocier des autres cartes non gradées ») ———
  // - Ajout d'une carte : « Carte gradée » Non / Oui ; si Oui, l'entreprise (PCA, CCC, PSA, avec leur logo) et la note
  //   (10 à 6 ; CCC : 10 Black Label et 10 Gold Label en plus ; PSA sans 9,5), comme « Prix gradés » de la fiche.
  //   L'état (Mint à Poor) ne se choisit plus : la note le remplace.
  // - La ligne d'achat garde la note (champ gr : « PSA-10 », « CCC-10BL »…), enregistrée sur l'appareil avec le reste.
  // - Valeur d'un exemplaire gradé (2027-01-01) : moyenne des ventes réussies eBay de cette note dès la première, sinon estimation = montant fixe + cote × coefficient (fiGradeLadder, fiche.js) ; puis coefficient de la langue.
  // - Classeur : chaque note a sa propre carte, avec le logo de l'entreprise et la note, à côté des exemplaires non
  //   gradés de la même carte ; « Tout afficher › Gradées » les retrouve.
  // Ce module partage la portée des autres : ses noms commencent par GRADE_ ou grade.
  const GRADE_LIST = FI_GRADERS.flatMap(([co, mark, gs]) => gs.map(([g, , , lab]) => ({
    key: fiGradeKey(co, g, lab), co: co, g: g.replace('.', ','), lab: lab || '',
    mark: mark, tone: FI_GRADE_CLS[lab || g]
  })));
  const gradeOf = key => (key ? GRADE_LIST.find(x => x.key === key) || null : null);
  const gradeName = G => G.co + ' ' + G.g + (G.lab ? ' ' + G.lab : '');
  // Note courte sur la carte du classeur : « 10 », « 9,5 », « 10 BL », « 10 GL ».
  const gradeShort = G => G.g + (G.lab ? ' ' + G.lab.split(' ').map(w => w[0]).join('') : '');
  // Coefficient d'un exemplaire : la note remplace l'état ; la langue compte toujours.
  // raw : cote Near Mint de la carte, id : la carte (la valeur d'une note n'est plus un simple multiple de la cote).
  const gradeVal = (G, raw, id) => (raw > 0 ? fiGradeLadder(G.co, raw, id).find(e => e.key === G.key).v : 0);
  const gradeSold = (G, id) => ((GRADED_SOLD[id] || {})[G.key] || [0, 0])[1]; // nombre de ventes réelles, 0 = estimation
  const valCoefG = (lang, cond, gr, raw, id) => { const G = gradeOf(gr); if (!G) return valCoef(lang, cond, raw, id); if (!(raw > 0)) return 1;
    // Carte anglaise (2027-01-01) : vraies ventes eBay de la note telles quelles ; l'estimation part du prix anglais.
    return lang === 'EN' ? gradeVal(G, raw * valLang(lang, raw, id), id) / raw : valLang(lang, raw, id) * gradeVal(G, raw, id) / raw; };
  const gradeSrc = (G, id, lang) => { const n = lang === 'JP' ? 0 : gradeSold(G, id); return n ? (n > 1 ? 'Moyenne de ' + n + ' ventes réussies' : 'D’après 1 vente réussie') + ' sur eBay pour cette note.' : 'Estimation Dropicards, d’après la cote de la carte et les ventes eBay de cartes gradées.'; };
  const gradeProto = Component.prototype;

  // Exemplaires restants d'une carte pour le classeur : une entrée pour les non gradés, une par note.
  gradeProto.gradeEntries = function (s, p, v, q) {
    const list = p.type === 'sealed' ? [] : (valLeft(s)[p.id] || []).filter(g => g.left > 0);
    // Une case par langue (2027-01-01, porteur : « la même carte dans toutes les langues, visible 3 fois avec un drapeau
    // différent ; ×3 seulement si je la possède 3 fois dans la même langue »), et une par note comme avant.
    if (!list.length) return [{ p: p, gr: null, q: q, v: v }];
    if (new Set(list.map(g => g.lang || 'FR')).size < 2 && !list.some(g => gradeOf(g.gr))) return [{ p: p, gr: null, q: q, v: v, lang: list[0].lang || 'FR' }];
    const raw = this.rawVal(p, s.valuation) || 0, on = this.valOn(), m = new Map();
    list.forEach(g => {
      const G = gradeOf(g.gr), l = g.lang || 'FR', k = l + '|' + (G ? G.key : ''), e = m.get(k) || { p: p, gr: G, lang: l, conds: {}, q: 0, w: 0 };
      e.q += g.left;
      const c = g.cond || copyDef(p); e.conds[c] = (e.conds[c] || 0) + g.left;
      e.w += g.left * cardVal(p, raw * (on ? valCoefG(g.lang, g.cond, g.gr, raw, p.id) : 1));
      m.set(k, e);
    });
    return [...m.values()].map(e => ({ p: p, gr: e.gr, lang: e.lang, cond: Object.keys(e.conds).sort((a, b) => e.conds[b] - e.conds[a])[0], q: e.q, v: e.w / e.q }));
  };
  // Pastille de la note sur une carte : logo de l'entreprise et note, nuance de la note (comme « Prix gradés »).
  gradeProto.gradeBadge = function (G) {
    return { graded: true, grade: gradeShort(G), gradeMark: G.mark, gradeHasMark: true, gradeCls: 'pkm-gr-badge pkm-gr-badge-' + G.co.toLowerCase(),
      gradeTone: 'pkm-gr-badge-g pkm-fg-' + G.tone, gradeName: gradeName(G) };
  };

  // Formulaire « Ajout » d'une carte : Carte gradée, entreprise, note.
  const gradeBaseSeed = gradeProto.formSeed;
  gradeProto.formSeed = function (p) { return Object.assign(gradeBaseSeed.call(this, p), { grOn: false, grCo: 'PSA', gr: '' }); };
  const gradeBaseSheet = gradeProto.vSheet;
  gradeProto.vSheet = function (x) {
    const sh = gradeBaseSheet.call(this, x), f = x.s.f || {}, p = x.P[f.pid];
    const card = !!(sh.isBuy && sh.showCopy && p && p.type !== 'sealed');
    if (!card) return Object.assign(sh, { showGrade: false, gradeOn: false, gradeYN: [], gradeCos: [], gradeNotes: [], gradeNote: '' });
    const on = !!f.grOn, co = FI_GRADERS.some(c => c[0] === f.grCo) ? f.grCo : 'PSA', G = gradeOf(f.gr);
    const pickCo = c => { const first = GRADE_LIST.find(z => z.co === c); this.setF({ grCo: c, gr: G && G.co === c ? G.key : first.key }); };
    const yn = [['Non', false], ['Oui', true]].map(([label, v]) => ({ label: label, on: on === v, cls: 'pkm-gr-yn-b' + (on === v ? ' pkm-gr-on' : ''),
      pick: () => this.setF(v ? { grOn: true, grCo: co, gr: G ? G.key : GRADE_LIST.find(z => z.co === co).key } : { grOn: false }) }));
    const raw = this.rawVal(p, x.s.valuation) || 0, lang = f.lang || 'FR';
    Object.assign(sh, {
      showGrade: true, gradeOn: on, gradeYN: yn,
      gradeCos: FI_GRADERS.map(([name, mark]) => ({ name: name, mark: mark, on: co === name, cls: 'pkm-gr-co pkm-gr-co-' + name.toLowerCase() + (co === name ? ' pkm-gr-on' : ''), pick: () => pickCo(name) })),
      gradeNotes: GRADE_LIST.filter(z => z.co === co).map(z => ({ g: z.g, label: z.lab, hasLabel: !!z.lab, on: G && G.key === z.key,
        cls: 'pkm-fg-pill pkm-fg-' + z.tone + ' pkm-gr-pill' + (G && G.key === z.key ? ' pkm-gr-on' : ''), aria: gradeName(z) + (raw ? ', environ ' + this.eur(cardVal(p, gradeVal(z, raw, p.id))) : ''),
        pick: () => this.setF({ grCo: co, gr: z.key }) })),
      gradeNote: on && G ? gradeName(G) + ' : ' + (raw ? 'environ ' + this.eur(cardVal(p, raw * (this.valOn() ? valCoefG(lang, 'NM', G.key, raw, p.id) : 1))) + '. ' : '')
        + gradeSrc(G, p.id, lang) : ''
    });
    // Carte gradée : la note remplace l'état.
    if (on) Object.assign(sh, { showCond: false, hasCondNote: false });
    return sh;
  };

  // ——— Grader une carte déjà dans le classeur (2026-11-01, porteur : « quand on sélectionne sa carte dans son classeur,
  // rajoute le bouton de gradation pour grader ta carte ; le logo de l'entreprise sur la carte avec la note associée ») ———
  // - Fiche d'une carte possédée : bouton « Grader ma carte » ; il ouvre le choix de l'entreprise et de la note (comme à
  //   l'ajout) pour un exemplaire non gradé ; « Enregistrer » gradue un exemplaire (une ligne de plusieurs exemplaires
  //   est coupée en deux : les autres restent non gradés). Toast avec « Annuler ».
  // - Un exemplaire déjà gradé (ligne de « État de ma carte » avec son logo) : changer sa note ou « Retirer la note ».
  // - Le visuel de la fiche porte le logo et la note de l'exemplaire gradé ouvert depuis le classeur (ou de l'unique
  //   note quand tous les exemplaires restants sont gradés de la même façon).
  const gradeBaseOpen = gradeProto.fiOpen;
  gradeProto.fiOpen = function (id, opts) {
    gradeBaseOpen.call(this, id, opts);
    this.setState({ fiEd: opts && opts.lang ? edOfKey(opts.lang) : null, fiMy: (opts && opts.from === 'binder' && opts.lang) || '', fiGr: null, fiGrSel: opts && gradeOf(opts.gr) ? opts.gr : '' });
  };
  const gradeBaseClose = gradeProto.fiClose;
  gradeProto.fiClose = function () { gradeBaseClose.call(this); this.setState({ fiGr: null, fiGrSel: '' }); };
  // Un exemplaire du groupe key (« langue|état|note ») reçoit la note to ('' : note retirée).
  gradeProto.fiSetGrade = function (pid, key, to) {
    const s = this.st(), p = this.catalog().find(q => q.id === pid), [lang, cond, from] = String(key).split('|');
    if (!p || (from || '') === (to || '')) { this.setState({ fiGr: null }); return; }
    // L'exemplaire pris : sur un ajout dont il reste des exemplaires (les ventes déduites).
    const src = (valLeft(s)[pid] || []).find(g => g.left > 0 && (g.lang || 'FR') === lang && (g.cond || copyDef(p)) === cond && (gradeOf(g.gr) ? g.gr : '') === (from || ''));
    if (!src) { this.setState({ fiGr: null }); return; }
    const purchases = (s.purchases || []).map(a => {
      if (a.id !== src.aid) return a;
      const lines = [];
      (a.lines || []).forEach((l, k) => {
        if (k !== src.k) { lines.push(l); return; }
        const moved = Object.assign({}, l, { qty: 1 });
        if (to) moved.gr = to; else delete moved.gr;
        if ((l.qty || 1) > 1) lines.push(Object.assign({}, l, { qty: l.qty - 1 }));
        lines.push(moved);
      });
      return Object.assign({}, a, { lines: lines });
    });
    const G = gradeOf(to), msg = (G ? 'Carte gradée : ' + gradeName(G) : 'Note retirée') + ' · collection à ' + this.eur(this.snap(s, { purchases: purchases }).total);
    // Le grand prix de la fiche devient celui de l'exemplaire (2026-12-04, porteur : « que ce soit bien le prix gradé »).
    this.setState({ purchases: purchases, fiGr: null, fiEtat: null, fiGrSel: to || '', fiFrom: 'binder', toast: msg, edUndo: { msg: msg, purchases: s.purchases } });
    // Carte qui entre dans son étui de gradation (2026-12-04, porteur : « une petite animation, comme quoi la carte rentre
    // dans une sorte d'étui de gradation »).
    if (G) {
      const raw = this.rawVal(p, s.valuation) || 0, on = this.valOn();
      this.gradeSlabFx(p, G, raw ? cardVal(p, raw * (on ? valCoefG(lang, cond, from || '', raw, p.id) : 1)) : 0, raw ? cardVal(p, raw * (on ? valCoefG(lang, cond, G.key, raw, p.id) : 1)) : 0, !!from);
    }
    if (this._tt) clearTimeout(this._tt);
    this._tt = setTimeout(() => { this._tt = null; this.setState({ toast: null, edUndo: null }); }, ED_UNDO_MS);
  };
  // Ajout d'une carte gradée (2026-12-04, porteur : « que lorsqu'on rajoute une gradation on ait le nouveau prix, de 250
  // on passe à 500, et que ce soit bien 500 qui rentre dans notre classeur ») : le classeur comptait déjà la note, mais la
  // fiche restée ouverte affichait encore la cote Near Mint. Elle montre désormais la valeur de l'exemplaire gradé ajouté.
  const gradeBaseSaveBuy = gradeProto.saveBuy;
  gradeProto.saveBuy = function () {
    const s = this.st(), f = s.f || {}, gr = f.grOn && gradeOf(f.gr) ? f.gr : '', prev = s.purchases;
    // Carte gradée ajoutée (2026-12-04, porteur : « dès que l'utilisateur dit qu'elle a été gradée et rentre la note, cette
    // animation prend effet ») : l'étui de gradation remplace l'envol dans le classeur.
    // 2026-12-04 (porteur, 2ᵉ demande) : « une fois l'animation de la carte dans le boîtier, qu'il y ait l'animation de
    // la carte dans le boîtier qui arrive dans l'animation actuelle pour la faire rentrer dans mon classeur » : l'envol
    // dans le classeur (fiche.js, addFx) est gardé de côté, puis joué à la fin de l'étui, la carte dans son étui.
    const hold = gr ? [] : null;
    if (hold) this.__afxHold = hold;
    let r;
    try { r = gradeBaseSaveBuy.call(this); } finally { if (hold) this.__afxHold = null; }
    const s2 = this.st();
    if (gr && s2.purchases !== prev) {
      if (s2.fiId === f.pid) this.setState({ fiFrom: 'binder', fiGrSel: gr });
      const p = this.catalog().find(q => q.id === f.pid), G = gradeOf(gr);
      if (p && G) {
        const raw = this.rawVal(p, s.valuation) || 0, on = this.valOn(), rec = (s2.purchases || []).slice(-1)[0], ln = (rec && rec.lines || []).find(x => x.pid === f.pid) || {};
        const lang = ln.lang || f.lang || 'FR', cond = ln.cond || copyDef(p);
        const next = hold.length ? () => { const a = hold[0].slice(); a[5] = gr; this.addFx.apply(this, a); } : null;
        this.gradeSlabFx(p, G, raw ? cardVal(p, raw * (on ? valCoefG(lang, cond, '', raw, p.id) : 1)) : 0, raw ? cardVal(p, raw * (on ? valCoefG(lang, cond, G.key, raw, p.id) : 1)) : 0, false, '', next);
      }
    } else if (hold && hold.length) hold.forEach(a => this.addFx.apply(this, a));
    return r;
  };

  // Animation de l'étui (2026-12-04) : la carte monte dans un étui transparent, l'étui se referme (clic, éclat), l'étiquette
  // de l'entreprise et la note s'impriment, un reflet passe sur le plastique, puis l'ancienne et la nouvelle valeur. 3,6 s ;
  // un appui la ferme ; animations réduites : simple apparition.
  const GRADE_SLAB_MS = 3600;
  gradeProto.gradeInfo = key => gradeOf(key) || null; // pour fiche.js (addFx : carte gradée dans son étui)
  gradeProto.gradeSlabFx = function (p, G, before, after, change, note, then) {
    if (typeof document === 'undefined' || !p || !G) return;
    const old = document.querySelector('.pkm-slfx');
    if (old) old.remove();
    const host = document.getElementById('app') || document.body, l = this.look(p);
    // Le visuel déjà affiché par la fiche (repli compris), sinon celui du catalogue.
    const shown = document.querySelector('section.pkm-fi .pkm-fi-cardbox img'), img = (shown && shown.complete && shown.naturalWidth && (shown.currentSrc || shown.src)) || l.img || '';
    const hide = !!this.st().masked, money = v => (hide ? '•••• €' : this.eur(v));
    const el = document.createElement('div');
    el.className = 'pkm-slfx pkm-slfx-' + G.co.toLowerCase() + (G.lab ? ' pkm-slfx-' + (G.lab === 'Black Label' ? 'bl' : 'gl') : '');
    el.setAttribute('aria-hidden', 'true'); // le message du bas annonce déjà la note et la collection
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    el.innerHTML = '<div class="pkm-slfx-veil"></div><div class="pkm-slfx-stage" aria-hidden="true">'
      + '<div class="pkm-slfx-back"></div>'
      + (img ? '<div class="pkm-slfx-card"><img alt=""></div>' : '')
      + '<div class="pkm-slfx-front"><div class="pkm-slfx-label"><img class="pkm-slfx-logo" alt=""><span class="pkm-slfx-name"><b>' + esc(p.name) + '</b><small>' + esc(p.numShort || '') + '</small></span>'
      + '<span class="pkm-slfx-grade pkm-fg-' + G.tone + '"><b>' + esc(G.g) + '</b>' + (G.lab ? '<small>' + esc(G.lab) + '</small>' : '') + '</span></div><i class="pkm-slfx-shine"></i></div>'
      + '<div class="pkm-slfx-flash"></div></div>'
      + '<p class="pkm-slfx-title">' + (change ? 'Nouvelle note · ' : 'Carte gradée · ') + esc(gradeName(G)) + '</p>'
      + (before && after ? '<p class="pkm-slfx-val"><s>' + money(before) + '</s><span>→</span><b>' + money(after) + '</b></p>' : '')
      + (note ? '<p class="pkm-slfx-note">' + esc(note) + '</p>' : '');
    const ci = el.querySelector('.pkm-slfx-card img');
    if (ci) { ci.onerror = () => { if (l.fallback && ci.src !== l.fallback) ci.src = l.fallback; else ci.style.visibility = 'hidden'; }; ci.src = img; }
    el.querySelector('.pkm-slfx-logo').src = G.mark;
    let gone = false;
    // then : la suite (l'étui qui entre dans le classeur), lancée à la fin de l'étui ou au toucher.
    const end = () => { if (gone) return; gone = true; el.remove(); if (typeof then === 'function') then(); };
    el.addEventListener('click', end);
    host.appendChild(el);
    try { if (navigator.vibrate) setTimeout(() => { try { navigator.vibrate([18, 30, 26]); } catch (e) { /* pas de vibreur */ } }, 1000); } catch (e) { /* pas de vibreur */ }
    if (typeof this.sfxSlab === 'function') this.sfxSlab();
    // L'étui commence à s'effacer quand la suite démarre dessous : les deux se fondent l'un dans l'autre.
    setTimeout(() => { if (!gone && typeof then === 'function') { const t = then; then = null; t(); } }, GRADE_SLAB_MS - 420);
    setTimeout(end, GRADE_SLAB_MS);
  };

  const gradeBaseFiView = gradeProto.fiView;
  gradeProto.fiView = function (s) {
    const v = gradeBaseFiView.call(this, s);
    const none = { gradeBtn: { show: false }, gradePick: { open: false, cos: [], notes: [] }, hasGradeBadge: false, gb: {} };
    if (!v.open || !v.isCard) return Object.assign(v, none);
    const p = this.catalog().find(q => q.id === s.fiId);
    if (!p) return Object.assign(v, none);
    const groups = v.owned ? fiGroups(s, p) : [], plain = groups.filter(g => !gradeOf(g.gr)), graded = groups.filter(g => gradeOf(g.gr));
    const raw = this.rawVal(p, s.valuation) || 0;
    // Visuel : logo et note de l'exemplaire ouvert depuis le classeur, ou de l'unique note de mes exemplaires.
    const shown = gradeOf(s.fiGrSel && graded.some(g => g.gr === s.fiGrSel) ? s.fiGrSel : (!plain.length && graded.length && graded.every(g => g.gr === graded[0].gr) ? graded[0].gr : ''));
    const gb = shown ? this.gradeBadge(shown) : {};
    if (shown) gb.gradeCls += ' pkm-fi-gbadge';
    Object.assign(v, { hasGradeBadge: !!shown, gb: gb });
    // Ouverte depuis la carte gradée du classeur : le grand prix est celui de cet exemplaire (pas la moyenne avec les autres).
    // Ouverte depuis les exemplaires non gradés d'une carte qui en a aussi de gradés : leur valeur seule (comme la pastille).
    const fromBinder = s.fiFrom === 'binder', sel = fromBinder && s.fiGrSel && groups.length > 1 && graded.find(g => g.gr === s.fiGrSel);
    if (sel && raw && this.valOn()) Object.assign(v, { cote: this.coteTxt(cardVal(p, raw * valCoefG(sel.lang, sel.cond, sel.gr, raw, p.id))), coteSrc: 'Moyenne sur le prix du marché · selon la note' });
    else if (fromBinder && !s.fiGrSel && plain.length && graded.length && raw && this.valOn()) {
      const n = plain.reduce((t, g) => t + g.qty, 0), w = plain.reduce((t, g) => t + g.qty * cardVal(p, raw * valCoef(g.lang, g.cond, raw, p.id)), 0);
      Object.assign(v, { cote: this.coteTxt(cardVal(p, w / n)), coteSrc: 'Moyenne sur le prix du marché · selon l’état' });
    }
    // Lignes gradées de « État de ma carte » : un appui ouvre le changement de note.
    v.etats.forEach((e, i) => {
      const g = groups[i];
      if (g && gradeOf(g.gr)) { e.toggle = () => this.setState({ fiGr: { key: g.key, co: gradeOf(g.gr).co, gr: g.gr }, fiEtat: null }); e.aria += '. Modifier la note'; e.open = !!(s.fiGr && s.fiGr.key === g.key); }
    });
    v.gradeBtn = { show: plain.length > 0 && !s.fiGr, label: 'Grader ma carte',
      sub: !plain.length ? '' : plain.length > 1 || plain[0].qty > 1 ? 'Un exemplaire ' + plain[0].lang + ' · ' + copyLabel(p, plain[0].cond) : 'Entreprise de gradation et note',
      go: () => { if (plain.length) this.setState({ fiGr: { key: plain[0].key, co: 'PSA', gr: 'PSA-10' }, fiEtat: null }); } };
    const gp = s.fiGr, grp = gp && groups.find(g => g.key === gp.key);
    if (!gp || !grp) { v.gradePick = { open: false, cos: [], notes: [] }; return v; }
    const co = FI_GRADERS.some(c => c[0] === gp.co) ? gp.co : 'PSA', G = gradeOf(gp.gr), was = gradeOf(grp.gr);
    v.gradePick = {
      open: true, title: was ? 'Note de ta carte gradée' : 'Grader ta carte',
      sub: (grp.qty > 1 ? 'Un de tes ' + grp.qty + ' exemplaires ' : 'Ton exemplaire ') + grp.lang + (was ? ' · ' + gradeName(was) : ' · ' + copyLabel(p, grp.cond)),
      cos: FI_GRADERS.map(([name, mark]) => ({ name: name, mark: mark, on: co === name, cls: 'pkm-gr-co pkm-gr-co-' + name.toLowerCase() + (co === name ? ' pkm-gr-on' : ''),
        pick: () => { const first = GRADE_LIST.find(z => z.co === name); this.setState({ fiGr: Object.assign({}, gp, { co: name, gr: G && G.co === name ? G.key : first.key }) }); } })),
      notes: GRADE_LIST.filter(z => z.co === co).map(z => ({ g: z.g, label: z.lab, hasLabel: !!z.lab, on: !!(G && G.key === z.key),
        cls: 'pkm-fg-pill pkm-fg-' + z.tone + ' pkm-gr-pill' + (G && G.key === z.key ? ' pkm-gr-on' : ''), aria: gradeName(z) + (raw ? ', environ ' + this.eur(cardVal(p, gradeVal(z, raw, p.id))) : ''),
        pick: () => this.setState({ fiGr: Object.assign({}, gp, { co: co, gr: z.key }) }) })),
      note: G ? gradeName(G) + (raw ? ' : environ ' + this.eur(cardVal(p, raw * (this.valOn() ? valCoefG(grp.lang, grp.cond, G.key, raw, p.id) : 1))) : '') + '. ' + gradeSrc(G, p.id, grp.lang) : '',
      save: () => this.fiSetGrade(p.id, grp.key, G ? G.key : ''), saveLabel: G ? 'Enregistrer · ' + gradeName(G) : 'Enregistrer',
      canRemove: !!was, remove: () => this.fiSetGrade(p.id, grp.key, ''), cancel: () => this.setState({ fiGr: null })
    };
    return v;
  };
