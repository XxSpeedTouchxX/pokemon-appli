  // ——— Fiche d'une carte ou d'un produit scellé (2026-10-21, vidéos du porteur) ———
  // Panneau qui monte du bas, ouvert depuis « Mon classeur » (cartes et scellé) et le catalogue du scellé :
  // grand visuel, nom, numéro et logo de l'extension, cote Cardmarket ; ajouter, vendre ou retirer ; prix du marché
  // Cardmarket (tendance, moyennes 7 et 30 jours, veille, plus bas demandé) ; acheter sur Cardmarket, ventes réussies
  // eBay (lien) ; historique du prix ; prix selon l'état ; prix gradés estimés (2026-10-31).
  // Retirés le 2026-10-31 (porteur) : investi et plus-value, « Mes exemplaires », « Marquer comme vendu », « Voir la fiche
  // complète ». Pas de ventes réelles de cartes gradées, de population PSA ni de dernière vente eBay : aucune source ouverte.
  // Les calculs viennent de la fiche complète (vItem) ; ce module ne fait que les présenter.
  // Ce module partage la portée des autres : ses noms commencent par FI_ ou fi.
  const fiProto = Component.prototype;
  // Périodes de l'historique (2026-10-31, photo du porteur) : 1S, 1M, 6M, 1A, MAX (MAX par défaut) ; 3M retiré le
  // 2026-11-13 (porteur) ; puis (même jour, porteur) : 3 bulles seulement, 1S, 1M et COMPLET (l'ancien « MAX », par
  // défaut) ; 6M et 1A retirées.
  const FI_PER = [['1S', 7, '1 semaine'], ['1M', 30, '1 mois'], ['COMPLET', 0, 'historique complet']];
  const FI_W = 300, FI_H = 120;

  // Historique complet (bulle « COMPLET ») : avantage du DropiPass (2026-11-15, porteur) ; ouvert aussi en mode Admin.
  fiProto.fiHistFull = function (s) {
    return !!(this.premOn && this.premOn()) || (typeof admOf === 'function' && !!admOf(s || this.st()).on);
  };
  // Ouvrir la fiche : l'article rejoint le catalogue de l'app s'il n'y est pas (comme openTcg).
  // opts.from === 'binder' : ouverte depuis « Mon classeur », dont la pastille montre la valeur de mon exemplaire.
  // opts.nav : { list: [{ id, gr, sealed }], i } (classeur, dans son ordre de tri) pour les flèches de la carte agrandie.
  let FI_NAV = null;
  fiProto.fiOpen = function (id, opts) {
    const nv = opts && opts.nav;
    FI_NAV = nv && Array.isArray(nv.list) && nv.list.length > 1 && nv.i >= 0 && nv.list[nv.i] && nv.list[nv.i].id === id ? { list: nv.list, i: nv.i } : null;
    const ex = this.st().extra || [], p = this.catalog().find(q => q.id === id);
    this.setState(Object.assign({ fiId: id, fiPer: 'COMPLET', fiCond: false, fiZoom: false, fiEtat: null, fiLang: (opts && opts.from === 'binder' && p && p.tcg && { EN: 'en', JP: 'ja' }[edL(opts.lang)]) || 'fr', fiEbOpen: false, fiFrom: opts && opts.from || '' }, p ? {} : { extra: ex.indexOf(id) >= 0 ? ex : ex.concat([id]) }));
  };
  fiProto.fiClose = function () { FI_NAV = null; this.setState({ fiId: null, fiZoom: false, fiEtat: null }); };

  // ——— Carte agrandie : flèches gauche et droite (2026-11-28, porteur : « quand l'utilisateur appuie sur une carte de son
  // classeur et rappuie dessus pour l'agrandir, une flèche à gauche et à droite de la carte pour faire défiler ses cartes
  // du classeur, en avant ou en arrière ») ———
  // Ordre : celui du classeur (tri choisi : prix, nom, série ou numéro), onglet de la carte (cartes ou produits scellés),
  // chaque exemplaire gradé à sa place. Flèche grisée à la première et à la dernière carte ; la fiche derrière suit.
  fiProto.fiNavView = function (s) {
    const n = FI_NAV, cur = n && n.list[n.i];
    // Zoom au doigt (2026-12-12, porteur : « pouvoir bien zoomer dessus ») : pincer à deux doigts, toucher deux fois,
    // déplacer la carte zoomée ; vaut depuis le classeur comme depuis une série. Un simple toucher ne ferme plus la
    // carte (la croix ou le fond la ferment).
    const pz = { touch: 'none', tStart: e => fiPzStart(e), tMove: e => fiPzMove(e), tEnd: e => fiPzEnd(e, this), imgTap: e => fiPzTap(e),
      bgTap: e => { if (e && e.target === e.currentTarget && Date.now() >= FI_PZ.until && FI_PZ.s <= 1.01) this.setState({ fiZoom: false }); },
      hasHint: true, hint: 'Pince à deux doigts ou touche deux fois la carte pour zoomer' };
    if (!cur || cur.id !== s.fiId) return Object.assign({ hasNav: false, imgMax: '100%', pos: '', prevOff: true, nextOff: true, prevDim: 1, nextDim: 1, prevLabel: '', nextLabel: '', prev: null, next: null }, pz);
    const first = n.i === 0, last = n.i === n.list.length - 1, sealed = !!cur.sealed;
    const what = sealed ? 'produit' : 'carte';
    return {
      hasNav: true, imgMax: '100%', pos: (n.i + 1) + ' / ' + n.list.length,
      prevOff: first, nextOff: last, prevDim: first ? 0.3 : 1, nextDim: last ? 0.3 : 1,
      prevLabel: first ? 'Première ' + what + ' du classeur' : (sealed ? 'Produit précédent' : 'Carte précédente') + ' du classeur',
      nextLabel: last ? 'Dernière ' + what + ' du classeur' : (sealed ? 'Produit suivant' : 'Carte suivante') + ' du classeur',
      prev: () => this.fiStep(-1), next: () => this.fiStep(1),
      // Glisser la carte au doigt (2026-11-28, porteur : « la possibilité de slider en plus des flèches ») : la carte suit
      // le doigt ; vers la gauche, carte suivante, vers la droite, précédente ; au-delà de la première ou de la dernière,
      // elle résiste puis revient. Un glissement ne ferme pas la carte agrandie (le « clic » qui le suit est ignoré).
      touch: pz.touch, tStart: pz.tStart, tMove: pz.tMove, tEnd: pz.tEnd, imgTap: pz.imgTap, bgTap: pz.bgTap, hasHint: true, hint: pz.hint,
      close: () => { if (Date.now() < FI_SW.until) return; this.setState({ fiZoom: false }); }
    };
  };
  // ——— Pincer, toucher deux fois, déplacer (2026-12-12) ———
  // La carte grandit de 1 à 6 fois autour du point pincé ; on la déplace à un doigt tant qu'elle est zoomée ; revenue
  // à sa taille, le glissement à un doigt change de carte (classeur). Rien n'est rendu par l'app pendant le geste :
  // seule la transformation de l'image bouge (fluide sur téléphone).
  const FI_PZ = { s: 1, tx: 0, ty: 0, mode: '', src: '', d0: 1, s0: 1, qx: 0, qy: 0, cx: 0, cy: 0, sx: 0, sy: 0, t0x: 0, t0y: 0, until: 0, lastTap: 0, lx: 0, ly: 0, moved: false };
  const FI_PZ_MAX = 6;
  const fiPzImg = () => { const im = fiSwImg(); if (im && hdKey(im.currentSrc) !== FI_PZ.src) { FI_PZ.src = hdKey(im.currentSrc); Object.assign(FI_PZ, { s: 1, tx: 0, ty: 0, mode: '' }); } return im; };
  const fiPzSet = (im, anim) => {
    if (!im) return;
    im.style.transition = anim ? 'transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1)' : 'none';
    im.style.transformOrigin = '50% 50%';
    im.style.transform = FI_PZ.s > 1.001 ? 'translate(' + FI_PZ.tx.toFixed(1) + 'px, ' + FI_PZ.ty.toFixed(1) + 'px) scale(' + FI_PZ.s.toFixed(3) + ')' : '';
    im.style.cursor = FI_PZ.s > 1.001 ? 'grab' : '';
  };
  const fiPzClamp = im => {
    const mx = Math.max(0, im.offsetWidth * (FI_PZ.s - 1) / 2), my = Math.max(0, im.offsetHeight * (FI_PZ.s - 1) / 2);
    FI_PZ.tx = Math.max(-mx, Math.min(mx, FI_PZ.tx)); FI_PZ.ty = Math.max(-my, Math.min(my, FI_PZ.ty));
  };
  // Centre de l'image au repos (le zoom se fait autour du centre, il ne le déplace pas).
  const fiPzRest = im => { const r = im.getBoundingClientRect(); return { x: r.left + r.width / 2 - FI_PZ.tx, y: r.top + r.height / 2 - FI_PZ.ty }; };
  const fiPzPinch = (e, im) => {
    const a = e.touches[0], b = e.touches[1], c = fiPzRest(im);
    const mx = (a.clientX + b.clientX) / 2 - c.x, my = (a.clientY + b.clientY) / 2 - c.y;
    Object.assign(FI_PZ, { mode: 'pinch', d0: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)), s0: FI_PZ.s,
      cx: c.x, cy: c.y, qx: (mx - FI_PZ.tx) / FI_PZ.s, qy: (my - FI_PZ.ty) / FI_PZ.s });
  };
  const fiPzStart = e => {
    const im = fiPzImg(), n = e.touches ? e.touches.length : 0;
    if (!im || !n) return;
    if (n >= 2) {
      if (FI_SW.on) { FI_SW.on = false; im.style.transform = ''; }
      fiPzPinch(e, im); return;
    }
    if (FI_PZ.s > 1.01) { const t = e.touches[0]; Object.assign(FI_PZ, { mode: 'pan', moved: false, sx: t.clientX, sy: t.clientY, t0x: FI_PZ.tx, t0y: FI_PZ.ty }); return; }
    FI_PZ.mode = '';
    fiSwStart(e);
  };
  const fiPzMove = e => {
    const im = fiSwImg();
    if (!im) return;
    if (FI_PZ.mode === 'pinch' && e.touches && e.touches.length >= 2) {
      const a = e.touches[0], b = e.touches[1], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const s = Math.max(0.85, Math.min(FI_PZ_MAX, FI_PZ.s0 * d / FI_PZ.d0));
      const mx = (a.clientX + b.clientX) / 2 - FI_PZ.cx, my = (a.clientY + b.clientY) / 2 - FI_PZ.cy;
      Object.assign(FI_PZ, { s: s, tx: mx - FI_PZ.qx * s, ty: my - FI_PZ.qy * s });
      fiPzSet(im, false); return;
    }
    if (FI_PZ.mode === 'pan' && e.touches && e.touches[0]) {
      const t = e.touches[0];
      if (!FI_PZ.moved && Math.hypot(t.clientX - FI_PZ.sx, t.clientY - FI_PZ.sy) < 6) return;
      FI_PZ.moved = true;
      FI_PZ.tx = FI_PZ.t0x + t.clientX - FI_PZ.sx; FI_PZ.ty = FI_PZ.t0y + t.clientY - FI_PZ.sy;
      fiPzClamp(im); fiPzSet(im, false); return;
    }
    if (FI_PZ.mode) return;
    fiSwMove(e);
  };
  const fiPzEnd = (e, inst) => {
    const im = fiSwImg(), left = e && e.touches ? e.touches.length : 0;
    if (FI_PZ.mode === 'pinch' || FI_PZ.mode === 'pan') {
      // Un simple toucher sur la carte zoomée reste un toucher (toucher deux fois) ; un vrai geste avale le clic qui suit.
      if (FI_PZ.mode === 'pinch' || FI_PZ.moved) FI_PZ.until = Date.now() + 350;
      if (!im) return;
      if (left === 1 && FI_PZ.s > 1.01) { const t = e.touches[0]; Object.assign(FI_PZ, { mode: 'pan', moved: true, sx: t.clientX, sy: t.clientY, t0x: FI_PZ.tx, t0y: FI_PZ.ty }); return; }
      if (left >= 2) { fiPzPinch(e, im); return; }
      FI_PZ.mode = '';
      if (FI_PZ.s < 1.05) Object.assign(FI_PZ, { s: 1, tx: 0, ty: 0 }); else fiPzClamp(im);
      fiPzSet(im, true); return;
    }
    fiSwEnd(inst);
  };
  // Toucher deux fois : zoom × 2,5 sur le point touché, ou retour à la taille normale.
  const fiPzTap = e => {
    const im = fiPzImg(), now = Date.now();
    if (!im || now < FI_PZ.until || now < FI_SW.until) return;
    const x = e && e.clientX || 0, y = e && e.clientY || 0;
    if (now - FI_PZ.lastTap < 320 && Math.hypot(x - FI_PZ.lx, y - FI_PZ.ly) < 40) {
      FI_PZ.lastTap = 0;
      if (FI_PZ.s > 1.01) Object.assign(FI_PZ, { s: 1, tx: 0, ty: 0 });
      else { const c = fiPzRest(im), s = 2.5; Object.assign(FI_PZ, { s: s, tx: -(x - c.x) * (s - 1), ty: -(y - c.y) * (s - 1) }); fiPzClamp(im); }
      fiPzSet(im, true); return;
    }
    Object.assign(FI_PZ, { lastTap: now, lx: x, ly: y });
  };
  const FI_SW = { on: false, x: 0, y: 0, dx: 0, lock: '', until: 0 };
  const fiSwImg = () => document.querySelector('#pkm-zoom img');
  const fiSwStart = e => {
    const t = e.touches && e.touches[0];
    if (!t || e.touches.length > 1 || !FI_NAV) { FI_SW.on = false; return; }
    Object.assign(FI_SW, { on: true, x: t.clientX, y: t.clientY, dx: 0, lock: '' });
  };
  const fiSwMove = e => {
    const t = e.touches && e.touches[0], n = FI_NAV;
    if (!FI_SW.on || !t || !n) return;
    const dx = t.clientX - FI_SW.x, dy = t.clientY - FI_SW.y;
    if (!FI_SW.lock) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      FI_SW.lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (FI_SW.lock !== 'x') return;
    const edge = (dx > 0 && n.i === 0) || (dx < 0 && n.i === n.list.length - 1);
    FI_SW.dx = edge ? dx / 3 : dx;
    const im = fiSwImg();
    if (im) im.style.transform = 'translateX(' + FI_SW.dx + 'px) rotate(' + (FI_SW.dx / 45).toFixed(2) + 'deg)';
  };
  const fiSwEnd = inst => {
    if (!FI_SW.on) return;
    FI_SW.on = false;
    if (FI_SW.lock !== 'x') return;
    FI_SW.until = Date.now() + 450;
    const n = FI_NAV, dx = FI_SW.dx, d = dx < 0 ? 1 : -1, im = fiSwImg();
    const can = !!n && n.i + d >= 0 && n.i + d < n.list.length;
    if (!im) return;
    const from = im.style.transform || 'none';
    if (can && Math.abs(dx) > 50) {
      // La carte part du côté du glissement, la suivante arrive de l'autre (fiStep).
      const out = im.animate ? im.animate([{ transform: from }, { transform: 'translateX(' + (-d * 220) + 'px) rotate(' + (-d * 6) + 'deg)', opacity: 0 }], { duration: 150, easing: 'ease-in', fill: 'forwards' }) : null;
      const go = () => { im.style.opacity = '0'; if (out) out.cancel(); im.style.transform = ''; inst.fiStep(d); };
      if (out) out.onfinish = go; else go();
      return;
    }
    im.style.transform = '';
    if (im.animate) im.animate([{ transform: from }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
  };
  // Cartes voisines du classeur préparées à l'avance, pour qu'un glissement montre tout de suite la carte nette.
  fiProto.fiHdNext = function () {
    const n = FI_NAV;
    if (!n) return;
    [n.i + 1, n.i - 1].forEach(j => {
      const t = n.list[j], p = t && !t.sealed && this.catalog().find(q => q.id === t.id);
      if (p && edL(t.lang) === 'FR') hdAsk(this, hdClean(p.imgHi || p.img || ''), false);
    });
  };
  fiProto.fiStep = function (d) {
    const n = FI_NAV, j = n ? n.i + d : -1;
    if (!n || j < 0 || j >= n.list.length) return;
    const t = n.list[j], from = this.st().fiFrom || 'binder';
    this.fiOpen(t.id, { gr: t.gr, lang: t.lang, from: from, nav: { list: n.list, i: j } });
    this.setState({ fiZoom: true });
    // La nouvelle carte arrive du côté de la flèche touchée (sauf « mouvements réduits »), une fois son visuel prêt :
    // l'ancienne disparaît tout de suite, jamais de mélange des deux pendant le chargement.
    requestAnimationFrame(() => {
      const im = document.querySelector('#pkm-zoom img');
      if (!im) return;
      let calm = false, shown = false;
      try { calm = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* sans effet */ }
      im.style.opacity = '0'; im.style.transform = '';
      const show = () => {
        if (shown) return;
        shown = true; im.style.opacity = '';
        if (im.animate && !calm) im.animate([{ transform: 'translateX(' + (d * 48) + 'px) scale(0.96)', opacity: 0.15 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
      };
      (im.decode ? im.decode() : Promise.resolve()).then(show, show);
      setTimeout(show, 900);
    });
  };

  // Résultats de recherche (2026-11-15, porteur : « la même interface que pour les cartes et items, avec la cote selon
  // eBay, Vinted… ») : une carte ou un produit touché s'ouvre dans cette fiche en panneau, plus dans l'ancienne page.
  // fiRouted(fn) lance fn en détournant l'ouverture de la page « item » vers fiOpen, le temps de l'appel.
  fiProto.fiRouted = function (fn) {
    return () => {
      const me = this;
      me.push = function (screen, extra) { return screen === 'item' && extra && extra.itemId ? me.fiOpen(extra.itemId) : fiProto.push.call(me, screen, extra); };
      try { fn(); } finally { delete me.push; }
    };
  };
  // ——— Ajout au classeur animé (2026-11-15, porteur : « une petite animation à la place de la petite coche verte avec
  // l'écriture en bas de l'écran », pour une carte comme pour un produit scellé) ———
  // La carte (ou le produit) apparaît, s'envole dans le classeur de l'accueil, qui l'avale en rebondissant ; puis la
  // valeur ajoutée et la nouvelle valeur de « Mes cartes » (ou « Mes produits scellés ») s'affichent, comptée de l'ancienne
  // à la nouvelle. L'ajout est déjà enregistré : à la fin, l'article est dans le classeur et sa valeur comptée.
  // Valeur d'un onglet du classeur (cartes ou scellé) pour un état donné : cote × coefficient de l'état, comme le classeur.
  fiProto.fiBinderVal = function (st, sealed) {
    const keep = this.__valS;
    this.__valS = st;
    try {
      const c = this.compute(st);
      return this.catalog().reduce((n, p) => ((p.type === 'sealed') === sealed && c.stock[p.id] ? n + (this.unitVal(p, st.valuation) || 0) * c.stock[p.id].qty : n), 0);
    } finally { this.__valS = keep; }
  };
  // 3,3 s (2026-11-15, porteur : « 1 seconde de plus, qu'on ait bien le temps de voir ») ; games.css suit.
  const FI_AFX_MS = 3300, FI_AFX_SPARKS = 10;
  // out (2026-11-20, porteur : « l'animation inverse, la carte sort du classeur avec le solde qui descend ») : retrait.
  // undo : bouton « Annuler » dans l'animation (retrait seulement), qui remet l'exemplaire.
  // many (2026-12-03, porteur : multi-scan « on voit un panel de toutes les cartes qui s'ajoutent, pas une seule ; les 9
  // arrivent très rapidement dans le classeur, pareil pour 12 ») : { items: [cartes], cols } ; toutes les cartes de la page
  // apparaissent en grille (3 × 3 ou 4 × 3), puis plongent l'une après l'autre (55 ms d'écart) dans le classeur.
  // gr (2026-12-04, porteur : « la carte + le boîtier ») : note de l'exemplaire (« PSA-10 ») ; une carte gradée voyage
  // dans son étui de gradation (étiquette de l'entreprise et note), à l'entrée comme à la sortie du classeur.
  fiProto.addFx = function (p, before, after, out, undo, many, gr) {
    if (typeof document === 'undefined' || !p) return;
    // Ajout d'une carte gradée : l'animation attend la fin de l'étui de gradation (graded.js), puis la joue.
    if (this.__afxHold && !out) { this.__afxHold.push([p, before, after, out, undo, many, gr]); return; }
    const list = many && many.items && many.items.length > 1 ? many.items.slice(0, 12) : null;
    const host = document.getElementById('app') || document.body, old = document.querySelector('.pkm-afx');
    if (old) old.remove();
    const sealed = p.type === 'sealed', l = this.look(p), src = sealed ? (l.photo || l.logo || '') : (l.img || '');
    const G = !list && !sealed && gr && typeof this.gradeInfo === 'function' ? this.gradeInfo(gr) : null;
    const hide = !!this.st().masked, money = v => (hide ? '•••• €' : this.eur(v));
    const el = document.createElement('div');
    el.className = 'pkm-afx' + (sealed ? ' pkm-afx-sealed' : '') + (out ? ' pkm-afx-out' : '') + (list ? ' pkm-afx-many' : '')
      + (G ? ' pkm-afx-slab pkm-afx-slab-' + G.co.toLowerCase() + (G.lab ? ' pkm-afx-slab-' + (G.lab === 'Black Label' ? 'bl' : 'gl') : '') : '');
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    const sparks = Array.from({ length: FI_AFX_SPARKS }, (_, i) => '<i style="--a: ' + Math.round(i * 360 / FI_AFX_SPARKS) + 'deg"></i>').join('');
    el.innerHTML = '<div class="pkm-afx-veil"></div><div class="pkm-afx-stage"><div class="pkm-afx-sparks" aria-hidden="true">' + sparks + '</div>'
      // Produit scellé (2026-12-28, porteur : « l'item va se ranger dans sa vitrine ») : la vitrine en verre de « Mes
      // produits scellés » à la place du classeur ; l'item se pose sur la tablette et les portes se referment.
      + (sealed ? '<div class="pkm-afx-case" aria-hidden="true"><i class="pkm-afx-shelf"></i></div>' : '<div class="pkm-afx-binder" aria-hidden="true"><img src="img/brand/classeur.svg" alt=""></div>')
      + (list ? '<div class="pkm-afx-panel" aria-hidden="true"></div>'
        : G ? '<div class="pkm-afx-item" aria-hidden="true"><span class="pkm-afx-slab-lab"><img class="pkm-afx-slab-logo" alt=""><b class="pkm-fg-' + G.tone + '">' + String(G.g).replace(/[&<>]/g, '') + '</b></span><span class="pkm-afx-slab-win"><img class="pkm-afx-pic" alt=""></span></div>'
        : src ? '<div class="pkm-afx-item" aria-hidden="true"><img class="pkm-afx-pic" alt=""></div>' : '')
      + (sealed ? '<div class="pkm-afx-doors" aria-hidden="true"><i></i><i></i></div>' : '')
      + '<p class="pkm-afx-gain"></p><p class="pkm-afx-what"></p><p class="pkm-afx-total"><span></span><b class="pkm-strict-text"></b></p>'
      + (out && undo ? '<button type="button" class="pkm-afx-undo">Annuler</button>' : '') + '</div>';
    if (list) {
      // Grille centrée au-dessus du classeur ; chaque carte connaît le chemin jusqu'au classeur (--dx, --dy).
      const cols = Math.max(1, Math.min(4, many.cols || 3)), rows = Math.ceil(list.length / cols), W = cols === 4 ? 54 : 62, H = W * 88 / 63, G = 6;
      const pw = cols * W + (cols - 1) * G, ph = rows * H + (rows - 1) * G, top = 150 - ph, bx = 130, by = 214;
      const panel = el.querySelector('.pkm-afx-panel');
      panel.style.cssText = 'width: ' + pw + 'px; height: ' + ph + 'px; margin-left: ' + (-pw / 2) + 'px; top: ' + top + 'px';
      list.forEach((q, i) => {
        const lq = this.look(q), c = i % cols, r = Math.floor(i / cols), x = c * (W + G), y = r * (H + G);
        const d = document.createElement('div');
        d.className = 'pkm-afx-mini';
        d.style.cssText = 'left: ' + x + 'px; top: ' + y + 'px; width: ' + W + 'px; height: ' + H + 'px; --dx: ' + Math.round(bx - (130 - pw / 2 + x + W / 2)) + 'px; --dy: ' + Math.round(by - (top + y + H / 2)) + 'px; animation-delay: ' + (i * 55) + 'ms, ' + (750 + i * 55) + 'ms';
        const im = document.createElement('img');
        im.alt = '';
        im.onerror = () => { if (lq.fallback && im.src.indexOf(lq.fallback) < 0) im.src = lq.fallback; else im.style.visibility = 'hidden'; };
        im.src = lq.img || '';
        d.appendChild(im);
        panel.appendChild(d);
      });
    }
    if (src && !list) {
      const im = el.querySelector('.pkm-afx-item img.pkm-afx-pic');
      if (G) el.querySelector('.pkm-afx-slab-logo').src = G.mark;
      im.onerror = () => { if (l.fallback && im.src.indexOf(l.fallback) < 0) im.src = l.fallback; else im.style.visibility = 'hidden'; };
      im.src = src;
    }
    const gain = Math.max(0, out ? before - after : after - before), label = sealed ? 'Valeur de mes produits scellés' : 'Valeur de mes cartes';
    const what = list ? list.length + ' cartes ajoutées à Mes cartes' : out ? (sealed ? 'Retiré de Mes produits scellés' : 'Retirée de Mes cartes') : (sealed ? 'Ajouté à Mes produits scellés' : 'Ajoutée à Mes cartes');
    el.querySelector('.pkm-afx-gain').textContent = (out ? '−' : '+') + money(gain);
    el.querySelector('.pkm-afx-what').textContent = what;
    el.querySelector('.pkm-afx-total span').textContent = label;
    const b = el.querySelector('.pkm-afx-total b');
    b.textContent = money(before);
    el.setAttribute('aria-label', list ? what + ' · ' + label + ' : ' + money(after) : p.name + ' ' + what.charAt(0).toLowerCase() + what.slice(1) + ' · ' + label + ' : ' + money(after));
    const ub = el.querySelector('.pkm-afx-undo');
    if (ub) ub.onclick = () => { el.remove(); undo(); };
    host.appendChild(el);
    // La valeur du classeur monte (ajout) ou descend (retrait) de l'ancienne à la nouvelle quand l'article passe.
    const t0 = Date.now() + (out ? 1250 : 1520), dur = list ? 900 + (list.length - 1) * 55 : 900, raf = window.requestAnimationFrame || (f => setTimeout(f, 16));
    const tick = () => {
      if (!el.isConnected) return;
      const k = Math.min(1, Math.max(0, (Date.now() - t0) / dur)), e = 1 - Math.pow(1 - k, 3);
      b.textContent = money(before + (after - before) * e);
      if (k < 1) raf(tick);
    };
    raf(tick);
    setTimeout(() => el.remove(), FI_AFX_MS);
  };
  // ——— « Retirer de ma collection » animé (2026-11-20, porteur : « je ne veux plus voir la page “Modifier l'ajout”
  // lorsque l'on clique sur “Retirer de ma collection”, je veux l'animation inverse : la carte sort du classeur avec le
  // solde qui descend ») ———
  // Un appui retire un exemplaire, celui du dernier ajout (sa quantité baisse de 1, ou l'ajout disparaît ; dans un lot, le
  // prix du lot baisse de la part de l'exemplaire). Une vente déjà saisie qui n'aurait plus d'exemplaire bloque le retrait,
  // comme dans « Modifier l'ajout ». « Annuler », dans l'animation, remet l'exemplaire.
  fiProto.fiRemoveOne = function (p, cp) {
    const s = this.st(), a = p && cp && s.purchases.find(x => x.id === cp.aid), k = cp ? cp.lk : -1, l = a && a.lines[k];
    if (!l || l.pid !== p.id) return;
    const al = this.compute(s).buys[a.id], part = al ? al[k] || 0 : 0;
    const cut = v => (v === null || v === undefined ? v : this.r2(Math.max(0, v - (l.qty > 1 ? part / l.qty : part))));
    let purchases;
    if (l.qty > 1) purchases = s.purchases.map(x => (x.id === a.id ? Object.assign({}, a, { lines: a.lines.map((y, i) => (i === k ? Object.assign({}, y, { qty: y.qty - 1 }) : y)), total: cut(a.total) }) : x));
    else if (a.lines.length === 1) purchases = s.purchases.filter(x => x.id !== a.id);
    else purchases = s.purchases.map(x => (x.id === a.id ? Object.assign({}, a, { lines: a.lines.filter((y, i) => i !== k), total: cut(a.total) }) : x));
    const left = l.qty - 1, need = s.sales.reduce((n, v) => n + (v.from === a.id && v.pid === p.id ? v.qty : 0), 0);
    if (edDeficit(purchases, s.sales, p.id).miss > edDeficit(s.purchases, s.sales, p.id).miss || need > left)
      return this.setState({ toast: 'Impossible : une vente déjà saisie utilise cet exemplaire. Modifie ou supprime d’abord la vente.' });
    const sealed = p.type === 'sealed', before = this.fiBinderVal(s, sealed), prev = s.purchases;
    const still = purchases.some(x => x.lines.some(y => y.pid === p.id)), wasOpen = s.fiId === p.id, from = s.fiFrom;
    if (this._tt) { clearTimeout(this._tt); this._tt = null; }
    // Plus aucun exemplaire et fiche ouverte depuis le classeur : la fiche se ferme, la carte a quitté le classeur.
    this.setState(Object.assign({ purchases: purchases, toast: null }, !still && from === 'binder' ? { fiId: null, fiZoom: false, fiEtat: null } : {}));
    this.addFx(p, before, this.fiBinderVal(this.st(), sealed), true, () => {
      this.setState({ purchases: prev });
      if (wasOpen && !this.st().fiId) this.fiOpen(p.id, { from: from });
    }, null, l.gr || ''); // carte gradée : elle sort du classeur dans son étui (2026-12-04, porteur)
  };
  // « Ajouter » du formulaire d'ajout (fiche d'une carte ou d'un produit, catalogue du scellé…) : l'animation à la place
  // du message du bas. Rien n'est joué si rien n'a été ajouté (classeur plein au grade actuel, quantité nulle).
  const fiBaseSaveBuy = fiProto.saveBuy;
  fiProto.saveBuy = function () {
    const s = this.st(), f = s.f || {}, p = this.catalog().find(q => q.id === f.pid), prev = s.purchases;
    const sealed = !!(p && p.type === 'sealed'), before = p ? this.fiBinderVal(s, sealed) : 0;
    const r = fiBaseSaveBuy.call(this), s2 = this.st();
    if (!p || s2.purchases === prev) return r;
    if (this._tt) { clearTimeout(this._tt); this._tt = null; }
    this.setState({ toast: null });
    this.addFx(p, before, this.fiBinderVal(this.st(), sealed));
    return r;
  };
  // « Ajouter à ma collection » du scan (2026-11-19, porteur) : la même animation que l'ajout depuis une fiche (la carte
  // s'envole dans le classeur, « +X € », nouvelle valeur), puis retour à la caméra pour la carte suivante.
  const fiBaseSaveScan = fiProto.saveScan;
  fiProto.saveScan = function () {
    const s = this.st(), pid = this.scanTarget(s), p = pid ? this.catalog().find(q => q.id === pid) : null, prev = s.purchases;
    const sealed = !!(p && p.type === 'sealed'), before = p ? this.fiBinderVal(s, sealed) : 0;
    const r = fiBaseSaveScan.call(this), s2 = this.st();
    if (!p || s2.purchases === prev) return r;
    if (this._tt) { clearTimeout(this._tt); this._tt = null; }
    this.setState({ toast: null });
    this.addFx(p, before, this.fiBinderVal(this.st(), sealed));
    return r;
  };

  const fiBaseMarket = fiProto.vMarket;
  fiProto.vMarket = function (x) {
    const r = fiBaseMarket.call(this, x);
    (r.list || []).forEach(l => { if (typeof l.open === 'function') l.open = this.fiRouted(l.open); });
    return r;
  };

  // État de ma carte (2026-10-31, porteur : « si par erreur l'utilisateur avait mis Near Mint alors que c'est une Mint,
  // il peut modifier l'état de sa carte à tout moment ») : les exemplaires de cette langue et de cet état passent au
  // nouvel état ; la valeur (cote × coefficient de l'état) et la collection suivent. « Annuler » dans le message.
  fiProto.fiSetCond = function (pid, lang, from, to) {
    const s = this.st(), p = this.catalog().find(q => q.id === pid);
    if (!p || from === to) { this.setState({ fiEtat: null }); return; }
    const purchases = (s.purchases || []).map(a => {
      let hit = false;
      const lines = (a.lines || []).map(l => {
        if (l.pid !== pid || l.gr || edLang(l) !== lang || (l.cond || copyDef(p)) !== from) return l; // exemplaires gradés : leur note ne change pas ici
        hit = true;
        return Object.assign({}, l, { cond: to });
      });
      return hit ? Object.assign({}, a, { lines: lines }) : a;
    });
    const msg = 'État modifié : ' + copyLabel(p, to) + ' · collection à ' + this.eur(this.snap(s, { purchases: purchases }).total);
    this.setState({ purchases: purchases, fiEtat: null, toast: msg, edUndo: { msg: msg, purchases: s.purchases } });
    if (this._tt) clearTimeout(this._tt);
    this._tt = setTimeout(() => { this._tt = null; this.setState({ toast: null, edUndo: null }); }, ED_UNDO_MS);
  };
  // Tampon « Édition 1 » des exemplaires ouverts depuis le classeur (même langue, même note) ; « Annuler » dans le message.
  fiProto.fiSetEd = function (p, key, gr, ed) {
    const s = this.st(), to = edKey(p, edL(key), ed);
    if (to === key) return;
    const purchases = (s.purchases || []).map(a => ((a.lines || []).some(l => l.pid === p.id && edLang(l) === key && (gradeOf(l.gr) ? l.gr : '') === gr)
      ? Object.assign({}, a, { lines: a.lines.map(l => { if (l.pid !== p.id || edLang(l) !== key || (gradeOf(l.gr) ? l.gr : '') !== gr) return l; const n = Object.assign({}, l); if (ed === null || ed === undefined) delete n.ed; else n.ed = ed; return n; }) }) : a));
    const on = ed === null || ed === undefined ? edDef(p, key) : ed, msg = (on ? 'Édition 1' : 'Sans tampon Édition 1') + ' · collection à ' + this.eur(this.snap(s, { purchases: purchases }).total);
    if (FI_NAV && FI_NAV.list[FI_NAV.i]) FI_NAV.list = FI_NAV.list.map((o, i) => (i === FI_NAV.i ? Object.assign({}, o, { lang: to }) : o));
    this.setState({ purchases: purchases, fiMy: to, fiEd: edOfKey(to), fiEtat: null, toast: msg, edUndo: { msg: msg, purchases: s.purchases } });
    if (this._tt) clearTimeout(this._tt);
    this._tt = setTimeout(() => { this._tt = null; this.setState({ toast: null, edUndo: null }); }, ED_UNDO_MS);
  };
  // Exemplaires restants d'une carte, par langue et état (ventes déduites), du plus nombreux au moins nombreux.
  const fiGroups = (s, p) => {
    const g = new Map();
    (valLeft(s)[p.id] || []).filter(c => c.left > 0).forEach(c => {
      const k = (c.lang || 'FR') + '|' + (c.cond || copyDef(p)) + '|' + (gradeOf(c.gr) ? c.gr : '');
      g.set(k, (g.get(k) || 0) + c.left);
    });
    return [...g.entries()].map(([k, qty]) => { const [lang, cond, gr] = k.split('|'); return { key: k, lang: lang, cond: cond, gr: gr, qty: qty }; })
      .sort((a, b) => b.qty - a.qty);
  };

  // Contexte de la dernière fiche calculée : la fiche du panneau reprend les mêmes calculs pour son article.
  let fiX = null;
  const fiBaseItem = fiProto.vItem;
  fiProto.vItem = function (x) {
    fiX = x;
    const r = fiBaseItem.call(this, x), m = r && /^×(\d+) dans ta collection$/.exec(r.ownedBadge || '');
    // Page complète d'une carte : « Déjà possédée ×2 », comme la fiche du classeur (2026-10-31, porteur).
    if (m) { const p = x.P && x.P[x.s.itemId]; r.ownedBadge = (p && p.type === 'sealed' ? 'Déjà possédé ×' : 'Déjà possédée ×') + m[1]; }
    return r;
  };

  // ——— Historique du prix (2026-10-31, porteur : « une variation de prix de la carte depuis sa sortie », d'après sa photo) ———
  // Aucune source ouverte ne donne l'historique depuis la sortie : Dropicards archive chaque jour la cote de chaque carte
  // depuis le 3 octobre 2026 (web/data/hist, tools/tcgdex/history.py), une fiche par extension, chargée à l'ouverture.
  const FI_HIST = {};
  const fiFile = sid => 'data/hist/' + String(sid).replace(/[^A-Za-z0-9._-]/g, '_') + '.json';
  fiProto.fiHistDoc = function (sid) {
    if (FI_HIST[sid]) return FI_HIST[sid];
    FI_HIST[sid] = { state: 'load' };
    const done = doc => {
      FI_HIST[sid] = doc && Array.isArray(doc.days) && doc.c ? { state: 'ok', doc: doc } : { state: 'none' };
      if (this.st().fiId || this.st().screen === 'home') this.setState({ fiHistTick: (this.st().fiHistTick || 0) + 1 });
    };
    try { fetch(fiFile(sid)).then(r => (r.ok ? r.json() : null)).catch(() => null).then(done); } catch (e) { done(null); }
    return FI_HIST[sid];
  };
  // Prix d'avant l'archive et versions anglaise et japonaise (2027-01-01, porteur : « que l'historique suive aussi, depuis la
  // sortie de la carte ») : web/data/hist0 (tools/history/build_before.py), une fiche par extension.
  const FI_HIST0 = {};
  fiProto.fiHist0Doc = function (sid) {
    if (FI_HIST0[sid]) return FI_HIST0[sid];
    FI_HIST0[sid] = { state: 'load' };
    const done = doc => { FI_HIST0[sid] = doc && Array.isArray(doc.d) ? { state: 'ok', doc: doc } : { state: 'none' }; if (this.st().fiId) this.setState({ fiHistTick: (this.st().fiHistTick || 0) + 1 }); };
    try { fetch(fiFile(sid).replace('data/hist/', 'data/hist0/')).then(r => (r.ok ? r.json() : null)).catch(() => null).then(done); } catch (e) { done(null); }
    return FI_HIST0[sid];
  };
  // Vrais relevés ou estimation (« ≈ ») : Cardmarket connu ces jours-là, TCGplayer depuis le 8 février 2024.
  const FI_REAL = ['2024-12-30', '2026-06-17'];
  const fiEst = (lang, d) => (lang === 'en' ? d < '2024-02-08' : d < '2026-09-09' && FI_REAL.indexOf(d) < 0);
  const fiBefore = (doc, lang, id) => {
    const a = doc && (doc[{ fr: 'f', en: 'e', ja: 'j' }[lang]] || {})[id];
    return Array.isArray(a) ? a.slice(1).map((v, i) => ({ d: doc.d[a[0] + i], v: v / 100, est: fiEst(lang, doc.d[a[0] + i]) })).filter(q => q.v > 0) : [];
  };
  const fiAgo = (d, n) => new Date(Date.parse(d) - n * 86400000).toISOString().slice(0, 10);
  // Points quotidiens { d, v } de la cote (Near Mint), du plus ancien au plus récent, et leur source.
  fiProto.fiPoints = function (p, x, k, lang, now) {
    const demo = x.hist[p.id], days = SEALED.doc && SEALED.doc.days;
    if (Array.isArray(demo) && demo.length > 1 && k) {
      const n = demo.length;
      return { pts: demo.map((v, i) => ({ d: this.histDate(i, n), v: v })), src: 'Cote archivée chaque jour (démo)' };
    }
    if (p.real && Array.isArray(p.hist) && Array.isArray(days)) {
      const pts = days.map((d, i) => ({ d: d, v: p.hist[i] })).filter(q => typeof q.v === 'number' && q.v > 0);
      if (pts.length > 1) return { pts: pts, src: 'Tendance Cardmarket archivée chaque jour par Dropicards', since: pts[0].d };
    }
    if (!p.tcg) return { pts: [] };
    if (p.set) {
      const h = this.fiHistDoc(p.set), h0 = this.fiHist0Doc(p.set), cat = TCG.doc && String(TCG.doc.generated || '').slice(0, 10);
      if (h0.state === 'load') return { loading: true, pts: [] };
      const sets = TCG.doc && TCG.doc.sets[p.set], out = (sets && sets[2]) || '';
      // Anglais sans vraie vente TCGplayer : la courbe suit Cardmarket, comme le prix (2027-01-01).
      if (((lang === 'en' && p.tcp > 0) || lang === 'ja') && h0.state === 'ok') {
        const pts = fiBefore(h0.doc, lang, p.id);
        if (now > 0 && /^\d{4}-\d{2}-\d{2}$/.test(cat || '')) { while (pts.length && pts[pts.length - 1].d >= cat) pts.pop(); pts.push({ d: cat, v: now }); }
        if (pts.length > 1) return { pts: pts, out: out, src: lang === 'en' ? 'Prix TCGplayer, version anglaise' : 'Tendance Cardmarket, version japonaise' };
      }
      if (h.state === 'load') return { loading: true, pts: [] };
      const arr = h.state === 'ok' && h.doc.c[p.id];
      if (Array.isArray(arr)) {
        // Cote d'après les ventes eBay (coteEbay, catalog.js) : la courbe garde les mouvements archivés, remis au niveau de
        // la nouvelle cote, sinon un faux bond apparaîtrait le jour du relevé.
        const eb = TCG.coteEbay(p.id), base = eb ? this.coteRef(p) * TCG.COTE_MULT : 0, f = base > 0 ? eb / base : 1;
        const pts = h.doc.days.map((d, i) => ({ d: d, v: typeof arr[i] === 'number' ? arr[i] / 100 * f : null })).filter(q => q.v > 0);
        // Cote du jour, si l'archive n'a pas encore le jour du catalogue chargé.
        if (k && /^\d{4}-\d{2}-\d{2}$/.test(cat || '') && (!pts.length || pts[pts.length - 1].d < cat)) pts.push({ d: cat, v: k });
        // Avant l'archive : jusqu'à la sortie de la carte, ou jusqu'au plus ancien relevé connu.
        const old = fiBefore(h0.doc, 'fr', p.id).filter(q => !pts.length || q.d < pts[0].d).map(q => Object.assign(q, { v: q.v * f }));
        const all = old.concat(pts);
        // Carte sans relevés dans cette langue : mouvement de la version française, au niveau du prix de cette langue.
        if (lang !== 'fr' && now > 0 && k > 0) all.forEach(q => { q.v *= now / k; q.est = q.d < cat; });
        if (all.length > 1) return { pts: all, out: out, fromFr: lang !== 'fr', src: 'Tendance Cardmarket' + (lang !== 'fr' ? ' de la version française, au niveau du prix de cette langue' : eb ? ', au niveau des ventes eBay' : '') };
      }
    }
    return { pts: [] };
  };
  const fiDay = d => { const t = new Date(Date.parse(d)); return (t.getUTCDate() === 1 ? '1er' : t.getUTCDate()) + ' ' + ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][t.getUTCMonth()]; };
  const fiMoney = v => (v >= 100 ? Math.round(v).toLocaleString('fr-FR') : (Math.round(v * 100) / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })) + ' €';
  // Courbe lissée sans dépassement (monotone, Fritsch-Carlson) passant par chaque point : pentes, tracé et échantillons.
  const fiSlopes = P => {
    const n = P.length, dx = [], m = [], t = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0] || 1e-6; m[i] = (P[i + 1][1] - P[i][1]) / dx[i]; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
    return { dx: dx, t: t };
  };
  const fiSmooth = P => {
    const n = P.length;
    if (n < 3) return 'M' + P.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L');
    const { dx, t } = fiSlopes(P);
    let d = 'M' + P[0][0].toFixed(1) + ' ' + P[0][1].toFixed(1);
    for (let i = 0; i < n - 1; i++) {
      const h = dx[i] / 3;
      d += ' C' + (P[i][0] + h).toFixed(1) + ' ' + (P[i][1] + t[i] * h).toFixed(1) + ' ' + (P[i + 1][0] - h).toFixed(1) + ' ' + (P[i + 1][1] - t[i + 1] * h).toFixed(1) + ' ' + P[i + 1][0].toFixed(1) + ' ' + P[i + 1][1].toFixed(1);
    }
    return d;
  };
  // Hauteur de la courbe lissée en FI_N abscisses régulières (0 → FI_W) : base du glissement d'une période à l'autre.
  const FI_N = 72;
  const fiSample = P => {
    const n = P.length, sl = n > 2 ? fiSlopes(P) : null, out = [];
    for (let i = 0, j = 0; i < FI_N; i++) {
      const xx = i / (FI_N - 1) * FI_W;
      // Avant la première cote (partie hachurée d'une période plus longue que l'archive) : pas de courbe.
      if (xx < P[0][0] - 0.5) { out.push(null); continue; }
      while (j < n - 2 && P[j + 1][0] < xx) j++;
      const a = P[j], b = P[Math.min(j + 1, n - 1)], h = b[0] - a[0], u = h > 0 ? Math.max(0, Math.min(1, (xx - a[0]) / h)) : 0;
      if (!sl) { out.push(a[1] + (b[1] - a[1]) * u); continue; }
      const u2 = u * u, u3 = u2 * u;
      out.push((2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * sl.t[j] + (-2 * u3 + 3 * u2) * b[1] + (u3 - u2) * h * sl.t[j + 1]);
    }
    return out;
  };
  const fiYear = d => fiDay(d) + ' ' + String(d).slice(0, 4);
  // Historique façon photo : valeur, variation sur la période, axe des montants, dates, ligne du prix d'achat.
  // f : coefficient de l'état des exemplaires possédés (la courbe suit alors la valeur affichée en haut de la fiche).
  // Toutes les périodes se choisissent (2026-11-13, porteur : « 6M et 1A en gris, il faudrait qu'elles soient
  // fonctionnelles ») : une période plus longue que l'archive (commencée le 3 octobre 2026, aucune source ouverte avant)
  // garde sa vraie longueur sur l'axe des dates ; la partie sans cote est hachurée et dit depuis quand la cote est
  // archivée, et la variation est calculée depuis la première cote connue.
  fiProto.fiHistory = function (p, x, k, per, f, buy, lang, now) {
    const H = this.fiPoints(p, x, k, lang || 'fr', now);
    if (H.loading) return { has: true, loading: true, periods: [] };
    if (H.pts.length < 2) return { has: false, periods: [] };
    const P = FI_PER.find(q => q[0] === per) || FI_PER[FI_PER.length - 1];
    per = P[0];
    const end = H.pts[H.pts.length - 1].d, cut = P[1] ? fiAgo(end, P[1]) : '';
    let pts = H.pts.filter(q => !cut || q.d >= cut);
    if (pts.length < 2) pts = H.pts.slice(-2);
    const axis0 = cut && cut < pts[0].d ? cut : pts[0].d, gap = axis0 < pts[0].d;
    const V = pts.map(q => cardVal(p, q.v * f)), first = V[0], last = V[V.length - 1], d = last - first, pct = first > 0 ? d / first * 100 : 0;
    const showBuy = buy > 0, T = HomeCore.ticks(Math.min(...V, showBuy ? buy : Infinity), Math.max(...V, showBuy ? buy : -Infinity));
    const lo = T[0], hi = T[T.length - 1], y = v => FI_H - (v - lo) / (hi - lo || 1) * FI_H;
    const t0 = Date.parse(axis0), t1 = Date.parse(end), X = d2 => (t1 > t0 ? (Date.parse(d2) - t0) / (t1 - t0) : 1) * FI_W;
    const XY = pts.map((q, i) => [X(q.d), y(V[i])]), line = fiSmooth(XY), col = x.col(d);
    const x0 = XY[0][0], xN = XY[XY.length - 1][0], close = ' L' + xN.toFixed(1) + ' ' + FI_H + ' L' + x0.toFixed(1) + ' ' + FI_H + ' Z';
    const key = p.id + '|' + per + '|' + line + '|' + buy;
    // Dates sous l'axe : début de la période, première cote (s'il y a une partie hachurée) ou milieu, puis fin.
    const midD = gap ? pts[0].d : pts[Math.floor((pts.length - 1) / 2)].d;
    const xl = [[axis0, 0], [midD, X(midD) / FI_W * 100], [end, 100]].filter((q, i, all) => i !== 1 || (q[1] > 22 && q[1] < 78 && q[0] !== all[0][0]));
    const since = pts[0].d, perLab = gap ? 'depuis le ' + fiDay(since) : P[2];
    const label = x.mask(this.signed(d)) + ' (' + this.chg(pct) + ') · ' + perLab;
        const masked = !!x.s.masked;
    return {
      has: true, loading: false, ready: true, line: line, area: line + close, color: col,
      fx: { id: p.id, key: key, line: line, close: close, samp: fiSample(XY), buyY: showBuy ? y(buy) : null,
        // Lecture au doigt : position et valeur de chaque cote (2026-11-13, porteur).
        pts: pts.map((q, i) => ({ x: XY[i][0] / FI_W, y: XY[i][1] / FI_H, d: fiYear(q.d), v: (q.est ? '≈ ' : '') + x.mask(this.eur(V[i])) })) },
      value: x.mask(this.eur(last)), change: label, w: FI_W, h: FI_H,
      dotX: (XY[XY.length - 1][0] / FI_W * 100).toFixed(2) + '%', dotY: (XY[XY.length - 1][1] / FI_H * 100).toFixed(2) + '%',
      hasGap: gap, gapW: (x0 / FI_W * 100).toFixed(2) + '%', gapLabel: x0 / FI_W > 0.34 ? 'Cote archivée depuis le ' + fiDay(since) : '',
      yl: T.map(t => ({ label: masked ? '•••' : fiMoney(t), top: (y(t) / FI_H * 100).toFixed(2) + '%' })),
      grid: T.map(t => ({ d: 'M0 ' + y(t).toFixed(1) + ' H' + FI_W })),
      xl: xl.map(([dd, left], i, all) => ({ label: t1 - t0 > 300 * 864e5 ? fiDay(dd).replace(/^\S+ /, '') + ' ' + dd.slice(0, 4) : i === 0 && dd.slice(0, 4) !== end.slice(0, 4) ? fiYear(dd) : fiDay(dd), left: left.toFixed(1) + '%', tx: i === 0 ? 'none' : i === all.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' })),
      hasBuy: showBuy, buyD: showBuy ? 'M0 ' + y(buy).toFixed(1) + ' H' + FI_W : '', buyTop: showBuy ? (y(buy) / FI_H * 100).toFixed(2) + '%' : '0%',
      buyLabel: showBuy ? '🛒 ' + x.mask(this.eur(buy)) : '',
      aria: 'Historique du prix, ' + P[2] + ' : de ' + x.mask(this.eur(first)) + ' (' + fiYear(since) + ') à ' + x.mask(this.eur(last)),
      // D'où viennent les prix, et jusqu'où ils remontent (2027-01-01).
      source: H.src + (H.since ? ' depuis le ' + fiYear(H.since) : '') + (f !== 1 ? ' · selon ta carte' : '') + (pts.some(q => q.est)
? (H.fromFr ? '. ≈ : estimation.' : lang === 'en' ? '. ≈ : moyenne du mois.' : '. ≈ : estimation d’après TCGplayer, calée sur les vrais prix Cardmarket.') : ''),
      since: gap ? 'Aucune source ouverte ne donne la cote de cette carte avant le ' + fiYear(since) + '.'
        : !P[1] && H.out ? (Date.parse(H.pts[0].d) - Date.parse(H.out) < 45 * 864e5 ? 'Depuis la sortie de la carte (' + fiYear(H.out) + ').' : 'Carte sortie le ' + fiYear(H.out) + ' : aucune source ouverte avant le ' + fiYear(H.pts[0].d) + '.') : '',
      hint: 'Pose le doigt sur la courbe pour voir le prix à une date.',
      periods: FI_PER.map(q => {
        const [v, , lab] = q, on = per === v, lock = v === 'COMPLET' && !this.fiHistFull(this.st());
        return Object.assign({ label: v, aria: lab + (lock ? ', réservé au DropiPass' : ''), on: on, dis: false, cls: '', lock: lock,
          pick: () => (lock ? this.dpLock('hist') : this.setState({ fiPer: v })) }, this.chip(on));
      })
    };
  };

  // ——— Prix gradés (2026-10-31, porteur : « les côtes avec les entreprises de gradation selon chaque état », d'après sa
  // vidéo ; PCA, CCC et PSA uniquement) ———
  // Aucune source ouverte des ventes de cartes gradées : chaque note est une estimation Dropicards, cote Cardmarket
  // (Near Mint) × coefficient de la note, signalée « ≈ … · estimation ». Coefficients validés par le porteur (2026-11-01).
  // 2026-11-01 (porteur) : logo de chaque entreprise ; notes 10 à 6, une nuance par note (10 or, 9,5 vert très foncé,
  // 9 vert foncé, 8 vert, 7 vert-jaune, 6 jaune-orangé) ; chez CCC, 10 Black Label (note parfaite) et 10 Gold Label
  // (« Pristine », une imperfection), en plus du 10. PSA n'a pas de 9,5. Notes 8,5 retirées. Logo PSA rouge et bleu
  // (Wikipédia, 2026-11-01).
  // Valeur d'une carte gradée (2027-01-01, porteur ; remplace les coefficients seuls du 2026-11-16) :
  // 1. des ventes réussies eBay relevées pour cette carte et cette note, même une seule (porteur, 2027-01-01) : leur moyenne,
  //    avec leur nombre à côté (web/data/graded-sold.json) ;
  // 2. sinon, estimation = montant fixe + cote × coefficient, réglée sur les 876 ventes de cartes gradées lues dans les
  //    pages eBay collées par le porteur (août à décembre 2026). Le montant fixe compte : une carte à 10 € en PSA 10
  //    se vend autour de 75 €, pas 25 €. Notes presque sans vente (par prudence, sous la cote) : 8, 7 et 6 ; et CCC
  //    Black Label, un peu au-dessus du Gold Label.
  // Chaque note : [note, montant fixe en €, coefficient, label].
  const FI_GRADERS = [
    ['PCA', 'img/grading/pca.png', [['10', 30, 1.52], ['9.5', 12, 1.16], ['9', 6, 0.92], ['8', 0, 0.8], ['7', 0, 0.7], ['6', 0, 0.6]]],
    ['CCC', 'img/grading/ccc.svg', [['10', 50, 2.05, 'Black Label'], ['10', 40, 1.64, 'Gold Label'], ['10', 25, 1.48], ['9.5', 15, 1.08], ['9', 2, 1.04], ['8', 0, 0.85], ['7', 0, 0.75], ['6', 0, 0.65]]],
    ['PSA', 'img/grading/psa-color.png', [['10', 55, 2.16], ['9', 10, 1.04], ['8', 0, 0.85], ['7', 0, 0.75], ['6', 0, 0.65]]]
  ];
  const GRADED_SOLD = __GRADED_SOLD__; // { carte: { 'PSA-10': [moyenne, nombre de ventes] } }
  // Cartes réglées à la main (2027-01-01, porteur, Pikachu-ex 276/217) : { carte: { min, est: { 'PSA-8': € } } }. Leurs ventes
  // récentes comptent davantage ; « est » remplace l'estimation générale ; les notes sous « min » ne sont plus affichées
  // dans la fiche (un exemplaire déjà noté plus bas garde une valeur).
  const GRADED_TUNED = __GRADED_TUNED__;
  const fiSoldN = n => n + (n > 1 ? ' ventes eBay réussies' : ' vente eBay réussie');
  // Ligne verte (2027-01-02, choix du porteur parmi 4 maquettes) : logo eBay, coche et « Moyenne de N ventes ».
  const fiSoldLbl = n => (n > 1 ? 'Moyenne de ' + n + ' ventes' : '1 vente réussie');
  const fiGradeKey = (co, g, lab) => co + '-' + g + (lab === 'Black Label' ? 'BL' : lab === 'Gold Label' ? 'GL' : '');
  // Valeurs (version française) de toutes les notes d'une entreprise, de la plus haute à la plus basse :
  // [{ key, v, n }] ; n = nombre de ventes réelles, 0 pour une estimation. Une estimation voisine d'une vraie moyenne
  // reste du bon côté (un PSA 9 estimé ne dépasse jamais un PSA 10 vendu). Sous 5 €, le montant fixe diminue avec la
  // cote : une commune à 0,05 € ne vaut pas 75 € dans le classeur.
  const fiGradeLadder = (co, raw, id) => {
    const real = GRADED_SOLD[id] || {}, est = (GRADED_TUNED[id] || {}).est || {}, fix = Math.min(1, raw / 5);
    const l = FI_GRADERS.find(c => c[0] === co)[2].map(([g, a, b, lab]) => {
      const key = fiGradeKey(co, g, lab), r = real[key];
      return r ? { key: key, v: r[0], n: r[1] } : { key: key, v: est[key] || a * fix + b * raw, n: 0 };
    });
    for (let i = 1; i < l.length; i++) if (!l[i].n) l[i].v = Math.min(l[i].v, l[i - 1].v * 0.96);
    for (let i = l.length - 2; i >= 0; i--) if (!l[i].n) l[i].v = Math.max(l[i].v, l[i + 1].v * 1.04);
    return l;
  };
  const FI_GRADE_CLS = { '10': 'g10', '9.5': 'g95', '9': 'g9', '8': 'g8', '7': 'g7', '6': 'g6', 'Black Label': 'black', 'Gold Label': 'gold' };
  // Pas de prix gradés pour une carte cotée moins de 5 € (2026-11-01, porteur) : la gradation coûterait plus que la carte.
  const FI_GRADED_MIN = 5;
  fiProto.fiGraded = function (p, x, k) {
    if (p.type === 'sealed' || !(k >= FI_GRADED_MIN || (k > 0 && GRADED_SOLD[p.id]))) return { has: false, companies: [] };
    const tuned = GRADED_TUNED[p.id], min = tuned ? tuned.min : 0;
    return {
      has: true,
      companies: FI_GRADERS.map(([name, logo, grades]) => ({
        name: name, mark: logo, nameCls: 'pkm-fg-name pkm-fg-name-' + name.toLowerCase(), aria: 'Prix gradés ' + name,
        grades: fiGradeLadder(name, k, p.id).map((e, i) => {
          const [g, , , lab] = grades[i], t = g.replace('.', ','), v = x.mask(this.eur(cardVal(p, e.v)));
          return { g: t, label: lab || '', hasLabel: !!lab, value: (e.n ? '' : '≈ ') + v, est: e.n ? fiSoldLbl(e.n) : 'Estimation', sold: !!e.n, rowCls: 'pkm-fg-row' + (e.n ? ' pkm-fg-sold' : ''), cls: 'pkm-fg-pill pkm-fg-' + FI_GRADE_CLS[lab || g],
            aria: name + ' ' + t + (lab ? ' ' + lab : '') + ' : ' + (e.n ? v + ', ' + (e.n > 1 ? (tuned ? 'moyenne récente de ' : 'moyenne de ') : '') + fiSoldN(e.n) : 'environ ' + v + ', estimation') };
        }).filter((g, i) => Number(grades[i][0]) >= min)
      })),
      chip: GRADED_SOLD[p.id] ? 'Ventes et estimations' : 'Estimation',
      note: tuned ? 'En vert : moyenne des ventes réussies relevées sur eBay pour cette note, en français ; les plus récentes comptent davantage. ≈ : estimation Dropicards d’après ces ventes.' : (GRADED_SOLD[p.id] ? 'En vert : vente réussie relevée sur eBay pour cette note, ou leur moyenne s’il y en a plusieurs. ' : '') + '≈ : estimation Dropicards d’après la cote de la carte et plus de 800 ventes eBay de cartes gradées. Sous 5 €, affichés seulement s’il existe une vente : la gradation coûterait plus que la carte.'
    };
  };

  // Bloc « Prix du marché » sur le modèle de PokéItem (2026-11-14, porteur : « que ça reprenne bien les logos de chaque
  // site ») : une ligne par source avec son logo (web/img/market, Simple Icons CC0), la cote Dropicards et son niveau de
  // confiance, Cardmarket (tendance) et son détail, eBay et Vinted en liens seulement : aucune vente eBay ni annonce
  // Vinted n'est lue (pas d'accès officiel, docs/42), donc aucun chiffre inventé pour ces deux sites.
  // Confiance (règle Dropicards, affichée telle quelle) : « bonne » = les 3 indicateurs Cardmarket (tendance, moyennes
  // 7 et 30 jours) existent et s'écartent de moins de 1,5 fois ; « moyenne » = au moins 2 indicateurs, écart ≤ 2,5 fois
  // (COTE_SPREAD, catalog.js) ; sinon, ou cote signalée douteuse (doubt, c30), « à confirmer ». Règle validée par le
  // porteur le 2026-11-14, « avec un % également » : pourcentage dans la tranche de son niveau, selon l'écart (s = plus
  // haut ÷ plus bas des indicateurs) : bonne 100 % (s = 1) à 75 % (s = 1,5) ; moyenne 74 % (s = 1) à 50 % (s = 2,5),
  // 4 points de moins avec 2 indicateurs seulement ; à confirmer : 49 % au plus, 40 % avec un seul indicateur, 30 % pour
  // une cote signalée douteuse, et 8 points de moins par unité d'écart au-delà de 2,5 (10 % au moins).
  const FM_CONF = { ok: ['Confiance bonne', 'pkm-fm-conf pkm-fm-conf-ok'], mid: ['Confiance moyenne', 'pkm-fm-conf pkm-fm-conf-mid'], low: ['Cote à confirmer', 'pkm-fm-conf pkm-fm-conf-low'] };
  // Estimations eBay et Vinted (2026-11-14, porteur : « sur les prix du marché pour Vinted et eBay fais-moi également
  // une estimation des tendances du marché ») : aucune vente eBay ni annonce Vinted n'est relevée (pas d'accès officiel à
  // eBay, Vinted bloque les robots : docs/42), donc estimation Dropicards = cote Cardmarket × coefficient, toujours
  // marquée « ≈ » et « estimation », jamais comptée dans la cote. Coefficients validés par le porteur le 2026-11-14 :
  // eBay × 1,10 (ventes réussies en général un peu au-dessus de Cardmarket : frais des vendeurs répercutés, acheteurs
  // de plusieurs pays), Vinted × 0,90 (vendeurs particuliers sans commission, prix négociés).
  // Nouveaux coefficients (2026-12-02, porteur : « × 1,15 sur les valeurs Vinted et × 1,30 pour les valeurs eBay ») :
  // appliqués à la cote (tendance Cardmarket depuis le 2027-01-01).
  // Vinted : plus aucun prix, ni estimation (2027-01-01, porteur), seulement « Annonces en ligne » et « Voir sur Vinted ».
  const CM_AVG = 'Tendance';
  const FM_EST = { ebay: 1.30 };
  // Langue de la carte (2026-11-14, porteur) : drapeau et flèche à droite de « Prix du marché », 3 choix (français par
  // défaut à chaque fiche, japonais, anglais) ; les liens « Voir sur » cherchent la carte dans cette langue
  // (Cardmarket : offres filtrées par langue, idLanguage 2 = français, 1 = anglais ; japonais : produits japonais à part
  // chez Cardmarket, recherche par le nom anglais ; eBay : mots de la langue ; Vinted : mot de la langue).
  // Prix par langue (2026-12-29, porteur : « un menu déroulant avec les 3 drapeaux, et en fonction de ce que l'utilisateur
  // choisit le prix de la carte change ») :
  //   français  la cote de l'app (Cardmarket, toutes langues d'Europe confondues), inchangée ;
  //   anglais   prix du marché américain TCGplayer (tcp, donné chaque jour par TCGdex, converti en euros), à la place de la ligne
  //             Cardmarket (2027-01-01, porteur) ; sans vraie vente TCGplayer, tendance Cardmarket marquée « Estimation » ; eBay reste estimé d'après les ventes européennes ;
  //   japonais  produit japonais de Cardmarket (data/cards-jp.json, tools/cardmarket/jp_prices.py), même règle que la cote.
  // Le choix change ce bloc et le grand prix de la fiche ; la cote du classeur reste la même. Sans prix dans une langue : estimation marquée « ≈ » et « Estimation » (2027-01-01).
  // 3 drapeaux à la suite, sans menu (2027-01-01, porteur) : français, anglais, japonais, juste à droite de « Prix du marché ».
  const FM_LANGS = [['fr', 'Français', 'FR'], ['en', 'Anglais', 'EN'], ['ja', 'Japonais', 'JP']];
  // Numéro imprimé japonais d'après le visuel (2027-01-01, porteur : « nom du Pokémon + son numéro/numéro dans la série + Japanese », Pikachu
  // forêt : « 764/742 ») : total imprimé de chaque extension japonaise (TCGdex japonais, 2027-01-01), ou marque des promos
  // (« 323/S-P »). Avant 2001 (et Diamant et Perle), les cartes japonaises n'ont pas ce numéro : la recherche s'en passe.
  const FI_JP_TOTAL = { mc: 742, swsh4a: 190, l1hg: 70, l1ss: 70, l2: 80, l3: 80, pcg1: 82, pcg2: 82, pcg3: 84, pcg4: 106, pcg5: 86, pcg6: 86, pcg7: 52, pcg8: 75, pcg9: 68, pcg10: 108,
    ecard1: 128, ecard2: 92, ecard3: 87, ecard4: 88, ecard5: 88, adv2: 53, adv3: 54, adv4: 80, adv5: 83, dp6: 92, bw1b: 53, bw1w: 53, bw3h: 52, bw3p: 52, bw4: 69, bw5s: 50, bw5d: 50, bw6c: 59, bw6f: 59,
    bw7: 70, bw9: 76, swsh1a: 70, swsh1h: 60, swsh1w: 60, swsh2: 96, swsh8a: 28, swsh10b: 71, cp2: 27, cp5: 36, sm1p: 51, sm4p: 114, mf: 40, mbg: 21, vs1: 141, web1: 48,
    swshp: 'S-P', smp: 'SM-P', bwp: 'BW-P', xyp: 'XY-P', svp: 'SV-P', dpp: 'DP-P', pcgp: 'PCG-P', advp: 'ADV-P', mp: 'M-P', lp: 'L-P' };
  const fiJpNum = v => {
    const m = /^(.+)-(\d+)$/.exec(v || ''), t = m && FI_JP_TOTAL[m[1]];
    return t ? m[2].padStart(3, '0') + '/' + (typeof t === 'number' ? String(t).padStart(3, '0') : t) : '';
  };
  let FI_JP = null, fiJpAsk = false;
  const fiJp = (app, id) => {
    if (!fiJpAsk) {
      fiJpAsk = true;
      fetch('data/cards-jp.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : Promise.reject(r.status))).then(j => { FI_JP = j; })
        .catch(() => { FI_JP = { prices: {}, fail: true }; setTimeout(() => { fiJpAsk = false; }, 4000); })
        .then(() => { if (app && app.setState) app.setState({ fiTick: Date.now() }); });
    }
    return FI_JP;
  };
  // Visuel de la carte dans la langue choisie (2027-01-01, porteur : « lorsque je choisis le drapeau japonais, la carte change de
  // visuel, que l'on ait vraiment la carte japonaise ; pareil pour les anglaises »). Listes data/img-ja.json et data/img-en.json
  // (tools/visuels/lang_match.mjs, chaque lundi, dessins comparés), demandées au premier choix de la langue. Sans visuel
  // dans la langue, la fiche garde le visuel français et le dit.
  // La carte est plus haut que le menu des langues : la fiche remonte jusqu'à elle pour qu'on la voie changer.
  // Visuels les plus nets (2027-01-01, porteur : « la qualité la plus optimale, la japonaise est floue ») : la fiche chargeait le
  // petit visuel japonais (245 points de large) ; elle prend le grand (731 × 1024). Anglais : TCGdex (600 × 825) dans la
  // fiche, et le scan de Scrydex (734 × 1024) pour la carte agrandie, dans les 68 extensions où il est vraiment plus fin
  // (noms et numéros vérifiés carte par carte ; tailles et finesse : workflow « Taille des visuels »).
  const FI_HD = {};
  'me06:me6 me05:me5 me02.5:me2pt5 sv10.5w:rsv10pt5 sv10 sv09:sv9 sv08.5:sv8pt5 sv08:sv8 sv06:sv6 sv05:sv5 sv04.5:sv4pt5 sv04:sv4 sv03.5:sv3pt5 sv03:sv3 sv02:sv2 sv01:sv1 swsh12.5:swsh12pt5 swsh12 swsh11 swsh10 swsh9 swsh8 cel25 swsh7 swsh6 swsh5 swsh4.5:swsh45 swsh4 swsh3.5:swsh35 swsh3 swsh2 swsh1 sm10 sm8 sm5 sm4 sm2 sm1 xy12 xy11 xy10 g1 xy9 xy8 xy7 xy6 dc1 xy5 xy4 xy3 xy2 xy1 xy0 bw10 bw9 bw8 bw7 dv1 bw6 bw4 bw3 bw2 bw1 hgss4 hgss2 hgss1 ex6 ex3'.split(' ').forEach(t => { const q = t.split(':'); FI_HD[q[0]] = q[1] || q[0]; });
  const fiBigSet = v => (/(scrydex\.com|pokemontcg\.io)\//.test(v.img || '') && v.hi && v.hi !== v.img ? v.img + ' 245w, ' + v.hi + ' 731w' : v.srcset || '');
  const fiShowArt = () => setTimeout(() => {
    const box = document.querySelector('section.pkm-fi'), card = box && box.querySelector('.pkm-fi-visual');
    if (!card) return;
    if (box.scrollTop > 2) box.scrollTo({ top: 0, behavior: fiStill() ? 'auto' : 'smooth' });
  }, 60);
  const FI_LGI = {};
  const fiLangImgs = (app, lang) => {
    if (FI_LGI[lang] === undefined) {
      FI_LGI[lang] = null;
      fetch('data/img-' + lang + '.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : r.status === 404 ? { none: true } : Promise.reject(r.status))).then(j => { FI_LGI[lang] = j; })
        .catch(() => { FI_LGI[lang] = { fail: true }; setTimeout(() => { delete FI_LGI[lang]; }, 4000); })
        .then(() => { if (app && app.setState) app.setState({ fiTick: Date.now() }); });
    }
    return FI_LGI[lang];
  };
  // { v: adresses du visuel, note: message sans visuel } ; null tant que la liste n'est pas lue (le visuel français reste).
  const fiLangArt = (app, p, lang) => {
    const d = fiLangImgs(app, lang), r = TCG.byId && TCG.byId[p.id] && TCG.byId[p.id].r, own = String(r && r[TCG.F.img] || '');
    if (!d) return null;
    let path = '';
    if (lang === 'ja') { const j = d.p && d.p[p.id]; path = j ? 'sdx:' + j.replace(/-([^-]+)$/, '_ja-$1') : ''; }
    else if (d.alt && d.alt[p.id]) path = d.alt[p.id];
    else if (/^(en\/|ptcg:|sdx:)/.test(own)) path = own;
    else if (d.no && own && d.no.indexOf(p.id) < 0) path = own.replace(/^[a-z-]+\//, 'en/');
    const v = path ? Object.assign({}, TCG.visual(path)) : null;
    if (v) {
      v.srcset = fiBigSet(v); v.big = v.hi;
      const m = lang === 'en' && /^en\/[^/]+\/([^/]+)\/([^/]+)$/.exec(path);
      if (m && FI_HD[m[1]]) { v.big = 'https://images.scrydex.com/pokemon/' + FI_HD[m[1]] + '-' + m[2].replace(/(^|\D)0+(?=\d)/g, '$1').toUpperCase() + '/large'; v.back = v.hi; v.credit = 'Scrydex · haute définition (734 × 1024)'; }
    }
    return { v: v, note: v || d.none ? '' : d.fail ? 'Visuel ' + (lang === 'ja' ? 'japonais' : 'anglais') + ' indisponible : vérifie ta connexion.'
      : 'Visuel ' + (lang === 'ja' ? 'japonais' : 'anglais') + ' pas encore disponible pour cette carte : version française affichée.' };
  };
  // Visuels anglais et japonais demandés dès l'ouverture du menu des langues : la carte peut tourner sans attendre.
  const fiPreArt = (app, p, n) => {
    if (!p.tcg) return;
    ['fr', 'ja'].forEach(l => { new Image().src = fiBack(l); });
    ['en', 'ja'].forEach(l => {
      const a = fiLangArt(app, p, l);
      if (!a) { if (!n) { let k = 0; const t = setInterval(() => { const b = fiLangArt(app, p, l); if (b || ++k > 30) { clearInterval(t); if (b && b.v) { const im = new Image(); im.srcset = b.v.srcset; im.src = b.v.img; } } }, 100); } return; }
      if (a.v) { const im = new Image(); im.srcset = a.v.srcset; im.src = a.v.img; }
    });
  };
  // Changement de langue (2027-01-01, porteur : « en tournant sur elle-même et en changeant juste après de langue, une
  // transition fluide ») : la carte se soulève, fait un tour complet et revient dans sa nouvelle langue ; le visuel change
  // quand on voit le dos : le vrai dos des cartes Pokémon (porteur, même jour), celui des cartes japonaises pour le japonais. Visuel pas encore arrivé : elle attend de dos. Une carte posée par-dessus la vraie
  // tourne (fiSpin) ; la vraie, dessous, a déjà le bon visuel à la fin. Sens du tour : celui du menu (Français → Anglais → Japonais).
  const FI_SPIN_MS = 1200, fiBack = l => 'img/card-back' + (l === 'ja' ? '-ja' : '') + '.webp';
  let fiSpinOff = null;
  // at : { box, img } d'une autre fiche (carte scannée) ; sans at, la fiche d'une carte.
  const fiSpin = (p, from, to, at) => {
    if (fiSpinOff) fiSpinOff();
    const IMG = at ? at.img : 'img.pkm-fi-card', box = document.querySelector(at ? at.box : 'section.pkm-fi .pkm-fi-cardbox'), old = box && box.querySelector(IMG);
    if (from === to || !old || !old.animate || fiStill()) return;
    const el = (c, up) => { const e = document.createElement('span'); e.className = c; if (up) up.appendChild(e); return e; };
    const pic = (src, up) => { const i = new Image(); i.alt = ''; i.src = src; if (up) up.appendChild(i); return i; };
    const ov = el('pkm-fi-spin'), turn = el('pkm-fi-spin-in', ov), front = el('pkm-fi-spin-f', turn), back = el('pkm-fi-spin-f pkm-fi-spin-b', turn);
    const was = old.getAttribute('src'); // fiche du scan : une seule image, dont l'adresse change
    ov.setAttribute('aria-hidden', 'true');
    const mark = () => { const m = box.querySelector('.pkm-ed'); return m && m.cloneNode(true); }, m0 = mark();
    pic(old.currentSrc || old.src, front); if (m0) front.appendChild(m0); pic(fiBack(to), back);
    box.appendChild(ov); box.classList.add('pkm-fi-spinning');
    let on = true;
    const off = () => { if (!on) return; on = false; fiSpinOff = null; ov.remove(); box.classList.remove('pkm-fi-spinning'); };
    fiSpinOff = off;
    const wait = (test, ms) => new Promise(ok => { const t0 = Date.now(), go = () => (!on || test() || Date.now() - t0 > ms ? ok() : setTimeout(go, 30)); go(); });
    const sec = box.closest(at ? 'section.pkm-sheet, section' : 'section.pkm-fi'), key = () => box.getAttribute('data-art') || '', seen = () => !sec || sec.scrollTop < 4;
    (async () => {
      await new Promise(ok => setTimeout(ok, 60));
      await wait(() => key() === p.id + ':' + to, 3000);
      if (!on) return;
      const cur = box.querySelector(IMG);
      if (!box.isConnected || !cur || key().indexOf(p.id + ':') !== 0) return off();
      if (cur === old && cur.getAttribute('src') === was) return off(); // pas de visuel dans cette langue : rien ne tourne
      const nu = new Image(); nu.alt = ''; if (cur.getAttribute('srcset')) nu.srcset = cur.getAttribute('srcset'); nu.src = cur.getAttribute('src');
      let ready = false; const set = () => { ready = true; }; nu.decode().then(set, set);
      await wait(seen, 900); await wait(() => ready, 450);
      if (!on) return;
      const way = ['fr', 'en', 'ja'].indexOf(to) > ['fr', 'en', 'ja'].indexOf(from) ? 1 : -1;
      const A = turn.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(' + way * 360 + 'deg)' }], { duration: FI_SPIN_MS, easing: 'cubic-bezier(.42,.02,.16,1)', fill: 'both' });
      ov.animate([{ transform: 'none' }, { transform: 'translateY(-9px) scale(1.07)', offset: 0.34 }, { transform: 'none' }], { duration: FI_SPIN_MS, easing: 'ease-in-out' });
      box.classList.add('pkm-fi-spun');
      let half = false;
      const step = () => {
        if (!on) return;
        if (!box.isConnected || key().indexOf(p.id + ':') !== 0) return off();
        const q = A.effect.getComputedTiming().progress;
        if (!half && q >= 0.42) {
          if (!ready) { A.pause(); wait(() => ready, 4000).then(() => { ready = true; if (on) A.play(); }); }
          else { half = true; front.textContent = ''; front.appendChild(nu); const m1 = mark(); if (m1) front.appendChild(m1); el('pkm-fi-spin-sh', front).style.setProperty('--way', String(way)); try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) { /* pas de vibreur */ } }
        }
        requestAnimationFrame(step);
      };
      step();
      A.finished.then(() => (cur.decode ? cur.decode().catch(() => 0) : 0)).then(off, off);
    })();
  };
  // Numéro imprimé japonais d'une carte ('' s'il est inconnu).
  const fiJnum = (app, p) => { const d = fiLangImgs(app, 'ja') || {}, j = (fiJp(app, p.id) || {}).prices; return (d.n || {})[p.id] || (j && j[p.id] && j[p.id][4]) || fiJpNum((d.p || {})[p.id]) || ''; };
  // Fond de la carte selon la langue : 3 styles proposés le 2027-01-01 (tools/brand/langues/make.mjs, img/lang/) ; choix du
  // porteur : 2 « Nuit » pour le japonais ; français et anglais : 4, le drapeau seul et sobre, sans monument (même jour).
  // 1er janvier 2027, 23 h 35 : fonds retirés pour l'instant à la demande du porteur (0 par défaut) ; pour les remettre : 4 à la
  // place des deux 0 ci-dessous. La carte tourne toujours.
  // Les fonds pour essai (?lgfond=4 dernier choix, 1 Drapeau, 2 Nuit, 3 Estampe ; a à f : fonds sobres proposés, make_sobre.mjs ; g à j : au niveau du japonais, qui reste « Nuit » ; k à n : moins chargés, carte agrandie).
  const FI_SCENE = (() => { try { const v = new URLSearchParams(location.search).get('lgfond'); return /^[a-n]$/.test(v || '') ? v : /^[0-4]$/.test(v || '') ? Number(v) : 0; } catch (e) { return 0; } })();
  const FM_CM_LANG = { fr: 2, en: 1 };
  const fmLinks = (p, lang, sealed, jnum) => {
    const frName = p.name || '';
    let cm = p.tcg ? cmLink(p) : 'https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=' + encodeURIComponent(frName);
    if (/[?&]idProduct=/.test(cm) && lang !== 'ja') cm += '&language=' + FM_CM_LANG[lang];
    else if (lang !== 'fr') cm = 'https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=' + encodeURIComponent(cmName(p.en || p.name));
    // Carte en français (2026-12-03, porteur) : exactement « nom imprimé + numéro/total » sur eBay et Vinted (cardSearch) ; anglais
    // et japonais (2026-12-29) : « nom anglais numéro/total English » ou « … Japanese » (langSearch).
    const q = sealed ? ebayWords(frName) : lang === 'fr' ? cardSearch(p) : langSearch(p, lang, jnum);
    // Vinted en japonais (2027-01-01, porteur : « le lien japonais ne marche pas ») : les annonces françaises portent le nom français et
    // le numéro japonais (« Dracaufeu ex 201/165 »), avec « japonais », « JP » ou rien : ce numéro suffit, aucun mot de langue.
    // Sans numéro imprimé : « nom français japonais ».
    const vq = cardSearch({ name: frName, numShort: jnum || 'japonais' });
    return { cm: cm, ebay: 'https://www.ebay.fr/sch/i.html?_nkw=' + encodeURIComponent(q) + '&LH_Sold=1&LH_Complete=1', vinted: vintedLink(sealed ? frName : lang === 'ja' ? vq : q) };
  };
  // Premier prix Near Mint en français (2026-12-06, porteur) : API officielle de Cardmarket, fichier quotidien
  // data/cards-nmfr.json (tools/cardmarket/nm_fr.py) ; [prix, nombre d'offres, jour]. Lu une fois, à la 1re fiche.
  let FI_NMFR = null, fiNmfrAsk = false;
  const fiNmfr = (app, id) => {
    if (!fiNmfrAsk) {
      fiNmfrAsk = true;
      fetch('data/cards-nmfr.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).then(j => {
        FI_NMFR = (j && j.prices) || {}; if (app && app.setState) app.setState({ fiTick: Date.now() });
      }).catch(() => { FI_NMFR = {}; });
    }
    const v = FI_NMFR && FI_NMFR[id];
    return v && typeof v[0] === 'number' && v[0] > 0 ? v : null;
  };
  // Ventes réussies eBay relevées à la main (2026-12-27, porteur : « Go affichage fiche ») : data/ebay-sold.json. La ligne
  // eBay montre alors le prix moyen de vraies ventes à la place de l'estimation ; × coef, il devient la cote (coteEbay). Sans
  // limite de durée ni date affichée (porteur, 2026-12-31) : retirer la carte du fichier pour revenir à l'estimation.
  // Version japonaise (2027-01-01, porteur : « fais pareil en prenant les ventes réussies d'eBay pour la version japonaise ») : rubrique
  // « ja » du même fichier, affichée sur la ligne eBay seulement (cote : tendance Cardmarket, 2027-01-01).
  let FI_SOLD = null, FI_SOLD_JA = {}, fiSoldAsk = false;
  const fiSoldJa = id => { const e = FI_SOLD_JA[id]; return e && e.avg > 0 ? { avg: e.avg, n: e.n } : null; };
  const fiSold = (app, id) => {
    if (!fiSoldAsk) {
      fiSoldAsk = true;
      fetch('data/ebay-sold.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).then(j => {
        FI_SOLD = (j && j.cards) || {}; FI_SOLD_JA = (j && j.ja) || {}; if (app && app.setState) app.setState({ fiTick: Date.now() });
      }).catch(() => { FI_SOLD = {}; });
    }
    const v = FI_SOLD && FI_SOLD[id];
    return v && v.avg > 0 && v.last > 0 && v.n > 0 ? v : null;
  };
  const fmLevel = (n, spread, doubt) => (doubt || n < 2 || spread > COTE_SPREAD ? 'low' : n === 3 && spread < 1.5 ? 'ok' : 'mid');
  const fmPct = (lvl, n, spread, doubt) => (!lvl ? 0 : lvl === 'ok' ? Math.max(75, 100 - (spread - 1) / 0.5 * 25)
    : lvl === 'mid' ? Math.max(50, Math.min(74, 74 - (spread - 1) / 1.5 * 24 - (n === 2 ? 4 : 0)))
    : Math.min(49, doubt ? 30 : 49, n < 2 ? 40 : 49, spread > COTE_SPREAD ? Math.max(10, 49 - (spread - COTE_SPREAD) * 8) : 49));
  function fiMarket(p, k, rows, sealed, day, s) {
    const num = v => typeof v === 'number' && v > 0, n = [p.cm, p.avg7, p.avg30].filter(num).length;
    const spread = n > 1 ? coteSpread(p.cm, p.avg30, p.avg7) : 1;
    const lvl = k === null ? '' : fmLevel(n, spread, p.doubt || p.c30), pct = fmPct(lvl, n, spread, p.doubt || p.c30);
    const main = num(p.cm) ? 'cm' : num(p.low) ? 'low' : '';
    const detail = rows.filter(r => r.key !== main).map(r => ({ label: r.label, value: r.value, tag: r.tag === 'demandé' ? 'prix demandé' : r.tag === 'vendu' ? 'ventes conclues' : r.tag, tagFg: r.tagFg }));
    const nm = sealed ? '' : ' · Near Mint';
    const name = (p.name || '') + (sealed || !p.numShort ? '' : ' ' + p.numShort), set = sealed ? '' : p.setName || '';
    const body = 'Bonjour,\n\nLe prix de cette ' + (sealed ? 'référence' : 'carte') + ' me semble faux :\n- ' + name + (set ? ' (' + set + ')' : '') +
      '\n- Cote affichée : ' + (k !== null ? this.eur(k) : 'aucune') + (day ? ' (' + this.d2(day) + ')' : '') + '\n- Prix qui me semble juste et où je l’ai vu : \n\nMerci !';
    // Choix de la langue (2026-12-29, porteur) : cartes seulement ; un produit scellé garde le drapeau français.
    const L = (!sealed && p.tcg && FM_LANGS.find(l => l[0] === s.fiLang)) || FM_LANGS[0], lang = L[0], jl = lang === 'ja' || (lang === 'en' && !num(p.tcp)) ? fiJp(this, p.id) : null, enEb = lang === 'en' && !!TCG.coteEbay(p.id), isEst = !!p.est && !(p.tcg && TCG.coteEbay(p.id)), jr = lang === 'ja' && jl && jl.prices && jl.prices[p.id], jn = lang === 'ja' ? (((fiLangImgs(this, 'ja') || {}).n || {})[p.id] || (jr && jr[4]) || fiJpNum(((fiLangImgs(this, 'ja') || {}).p || {})[p.id])) : '', links = fmLinks(p, lang, sealed, jn);
    // Version anglaise d'une carte relevée sur eBay : ventes françaises, donc jamais leur cote.
    if (enEb && this.coteRef(p)) k = cardVal(p, this.coteRef(p));
    // Lignes Cardmarket et Dropicards : la tendance Cardmarket (porteur, 2027-01-01).
    const ref = k !== null ? ((p.tcg || p.real) && this.coteRef(p) || k) : null;
    const nf = sealed || lang !== 'fr' ? null : fiNmfr(this, p.id), sold = sealed || lang !== 'fr' ? null : fiSold(this, p.id);
    const cmV = ref, ebV = ref !== null ? cardVal(p, ref * FM_EST.ebay) : null, dp = k;
    const view = {
      hasLang: !sealed && !!p.tcg, fixed: sealed || !p.tcg,
      lang: lang, srcCm: true, srcUs: false, srcName: 'Cardmarket',
      langs: FM_LANGS.map(l => ({ code: l[0], label: l[1], flag: this.flag(l[2]), on: l[0] === lang ? 'true' : 'false', cls: 'pkm-fm-fl' + (l[0] === lang ? ' pkm-fm-fl-on' : ''),
        pick: () => { if (l[0] === lang) return; fiPreArt(this, p); if (l[0] === 'ja') fiJp(this, p.id); fiSpin(p, lang, l[0]); this.setState({ fiLang: l[0], fiEbOpen: false }); fiShowArt(); } })),
      dpVal: dp !== null ? this.eur(dp) : '—',
      dpSub: dp === null ? (p.dup ? 'Cote à confirmer' : 'Pas encore de cote') : lang === 'en' ? (isEst ? 'Estimation · version anglaise' : 'Cote de la version anglaise') : isEst ? 'Estimation Dropicards' : 'Cote Dropicards' + (p.tcg && !enEb && TCG.coteEbay(p.id) && !TCG.coteSet(p.id) ? ' · ventes eBay' : ''), // « Cardmarket × 1,25 » retiré (porteur, 2026-12-03)
      // Confiance = accord des prix Cardmarket : sans objet quand la cote vient des ventes eBay.
      hasConf: !!lvl && !isEst && !(p.tcg && !enEb && TCG.coteEbay(p.id)), conf: lvl ? FM_CONF[lvl][0] + ' · ' + Math.round(pct) + '\u00a0%' : '', confPct: lvl ? Math.round(pct) : 0, confCls: lvl ? FM_CONF[lvl][1] : '',
      cmVal: nf ? this.eur(nf[0]) : cmV !== null ? (isEst ? '≈ ' : '') + this.eur(cmV) : '—',
      cmSub: isEst && !nf ? 'Estimation' : nf ? '1er prix Near Mint · français · au ' + this.d2(nf[2]) : cmV === null ? 'Pas encore de prix' : (p.ed1 ? 'Édition 1 · ' : '') + CM_AVG + (day ? ' · au ' + this.d2(day) : ''),
      // Set de Base (2026-11-20) : prix du tirage illimité sous la cote du premier tirage, affiché, jamais compté.
      hasCmAlt: !!p.ed1 && typeof p.cmh === 'number' && cmV !== null, cmAlt: p.ed1 && typeof p.cmh === 'number' ? 'Tirage illimité : ' + this.eur(p.cmh) : '',
      ebVal: sold ? this.eur(sold.avg) : ebV !== null ? '≈ ' + this.eur(ebV) : '—',
      ebEst: k !== null && !sold, hasSold: !!sold, ebCls: 'pkm-fm-v' + (sold ? '' : ' pkm-fm-est'),
      ebLast: sold ? 'Prix moyen' : '',
      ebSub: sold ? sold.n + ' vente' + (sold.n > 1 ? 's réussies' : ' réussie') : 'Ventes réussies', vtSub: 'Annonces en ligne',
      cmUrl: links.cm, ebayUrl: links.ebay, vintedUrl: links.vinted,
      detail: detail, hasDetail: detail.length > 0, hasDate: !!day,
      report: 'mailto:' + PF_MAIL + '?subject=' + encodeURIComponent('Erreur de prix · ' + name) + '&body=' + encodeURIComponent(body)
    };
    if (lang === 'fr') return view;
    // Anglais (2027-01-01, porteur : « pour le prix du Cardmarket en langue anglaise uniquement, tu mets le prix référencé sur TCGplayer ») :
    // la ligne Cardmarket devient la ligne TCGplayer (nom, logo et lien suivent la source) ; la cote anglaise est ce prix, arrondi.
    if (lang === 'en') {
      // Set de Base sans prix TCGplayer : tirage illimité de Cardmarket, comme dans le classeur (valLang2), jamais le premier tirage.
      const g = num(p.tcp) ? 0 : p.ed1 && num(p.cmh) ? p.cmh : num(p.cm) && !p.dup ? p.cm : (((jl || {}).est || {}).en || {})[p.id] || 0, us = num(p.tcp) ? p.tcp : g, a = g ? '≈ ' : '';
      const no = !num(p.tcp) && !jl ? 'Chargement…' : jl && jl.fail ? 'Prix indisponibles : vérifie ta connexion' : 'Pas encore de prix anglais';
      // Confiance : accord du prix américain avec la tendance et la moyenne 30 jours Cardmarket.
      const iv = [p.tcp, p.ed1 ? 0 : p.cm, p.ed1 ? 0 : p.avg30].filter(num), w = iv.length > 1 ? Math.max(...iv) / Math.min(...iv) : 1;
      const lc = us > 0 && !g ? fmLevel(iv.length, w, false) : '', cp = Math.round(fmPct(lc, iv.length, w, false)), read = TCG.doc && /^\d{4}-\d{2}-\d{2}/.test(TCG.doc.generated || '') ? 'Prix au ' + this.d2(TCG.doc.generated.slice(0, 10)) : '';
      return Object.assign(view, {
        num: us > 0 ? cardVal(p, us) : 0,
        srcCm: !!g, srcUs: !g, srcName: g ? 'Cardmarket' : 'TCGplayer',
        dpVal: us > 0 ? a + this.eur(cardVal(p, us)) : '—', dpSub: us > 0 ? (g ? 'Estimation · version anglaise' : 'Cote de la version anglaise') : no,
        hasConf: !!lc, conf: lc ? FM_CONF[lc][0] + ' · ' + cp + '\u00a0%' : '', confPct: cp, confCls: lc ? FM_CONF[lc][1] : '',
        cmVal: us > 0 ? a + this.eur(us) : '—', cmSub: us > 0 ? (g ? [p.ed1 && g === p.cmh ? 'Tirage illimité' : g === p.cm ? CM_AVG : '', 'Estimation'].filter(Boolean).join(' · ') : [p.ed1 ? 'Tirage illimité' : '', read].filter(Boolean).join(' · ')) : no, hasCmAlt: false,
        cmUrl: g ? links.cm : 'https://www.tcgplayer.com/search/pokemon/product?productLineName=pokemon&q=' + encodeURIComponent(langSearch(p, 'en').replace(/ English$/, ''))
      });
    }
    const all = jl, j = jr;
    // Sans prix dans la langue (2027-01-01, porteur : « toutes les cartes qui n'ont pas de prix dans toutes les langues ») : prix estimé
    // d'après l'écart habituel entre les deux marchés (tools/cardmarket/estimate.py), marqué « ≈ » et « Estimation ».
    const wait = !all, jreal = j ? coteBase(j[1], j[2], j[3]) : 0;
    const guess = (((all || {}).est || {}).ja || {})[p.id] || 0, est = !(jreal > 0) && guess > 0, jref = jreal || (est ? guess : 0), ap = est ? '≈ ' : '';
    const js = fiSoldJa(p.id);
    const lk = jref > 0 ? cardVal(p, jref * TCG.COTE_MULT) : null, base = lk !== null ? jref : null;
    const none = wait ? 'Chargement…' : all && all.fail ? 'Prix indisponibles : vérifie ta connexion' : 'Pas encore de prix japonais';
    // Confiance : la même règle que la cote.
    const ind = (j ? [j[1], j[2], j[3]] : []).filter(num), sp = ind.length > 1 ? Math.max(...ind) / Math.min(...ind) : 1;
    const lv = lk === null || est ? '' : fmLevel(ind.length, sp, false), pc = Math.round(fmPct(lv, ind.length, sp, false));
    return Object.assign(view, {
      jnum: jn, num: lk || 0,
      dpVal: lk !== null ? ap + this.eur(lk) : '—',
      dpSub: lk === null ? none : est ? 'Estimation · version japonaise' : 'Cote de la version japonaise',
      hasConf: !!lv, conf: lv ? FM_CONF[lv][0] + ' · ' + pc + '\u00a0%' : '', confPct: pc, confCls: lv ? FM_CONF[lv][1] : '',
      cmVal: jref > 0 ? ap + this.eur(jref) : '—',
      cmSub: est ? 'Estimation' : jref > 0 ? CM_AVG + ' · au ' + this.d2(all.day) : none,
      cmUrl: j ? 'https://www.cardmarket.com/fr/Pokemon/Products?idProduct=' + j[0] : links.cm,
      hasCmAlt: false, ebEst: lk !== null && !js, hasSold: !!js, ebCls: 'pkm-fm-v' + (js ? '' : ' pkm-fm-est'), ebLast: js ? 'Prix moyen' : '', ebSub: js ? js.n + ' vente' + (js.n > 1 ? 's réussies' : ' réussie') : 'Ventes réussies',
      ebVal: js ? this.eur(js.avg) : base !== null ? '≈ ' + this.eur(cardVal(p, base * FM_EST.ebay)) : '—'
    });
  }

  fiProto.fiView = function (s) {
    const off = { open: false };
    if (!s.fiId || !fiX) return off;
    const x = Object.assign({}, fiX, { s: Object.assign({}, fiX.s, { itemId: s.fiId }) });
    const p = x.P[s.fiId];
    if (!p) return off;
    const it = fiBaseItem.call(this, x), st = x.c.stock[p.id] || { qty: 0, unk: 0, cost: 0 }, k = this.cote(p);
    const sealed = p.type === 'sealed', owned = st.qty > 0, eur = v => x.mask(this.eur(v));
    const tset = TCG.doc && p.set && TCG.doc.sets[p.set], setL = tset ? setLogo(p.set, tset[3]) : (sealed && it.logo && !it.sealedArt ? it.logo : '');
    const day = (p.real && SEALED.doc && /^\d{4}-\d{2}-\d{2}/.test(SEALED.doc.prices || '')) ? SEALED.doc.prices.slice(0, 10) : (p.upd || '');
    // Prix du marché : Cardmarket seulement (décision du porteur, 2026-10-18).
    const rows = [
      ['cm', 'Tendance', 'calculé'], ['avg7', 'Moyenne 7 jours', 'vendu'], ['avg30', 'Moyenne 30 jours', 'vendu'],
      ['avg1', 'Moyenne de la veille', 'vendu'], ['low', 'Plus bas en vente', 'demandé']
    ].filter(r => typeof p[r[0]] === 'number' && p[r[0]] > 0).map((r, i) => ({
      key: r[0], label: r[1], tag: r[2], value: this.eur(p[r[0]]), border: x.line(i),
      tagBg: r[2] === 'demandé' ? 'rgba(245, 177, 76, 0.16)' : r[2] === 'vendu' ? 'rgba(61, 220, 132, 0.14)' : 'rgba(168, 182, 255, 0.14)',
      tagFg: r[2] === 'demandé' ? 'var(--pkm-orange)' : r[2] === 'vendu' ? 'var(--pkm-up)' : 'var(--pkm-link)'
    }));
    // Prix selon l'état : cote × coefficient d'estimation (value.js), exemplaire FR ou EN.
    // Bulle illustrée de chaque état à côté de son nom (2026-10-31, porteur) ; le scellé garde ses deux états en texte.
    const conds = copyConds(p).map(([c, label]) => ({ label: label, value: k ? eur(cardVal(p, k * (VAL_COND[c] || 1))) : '—',
      hasIcon: !sealed, icon: sealed ? '' : 'img/conds/' + c.toLowerCase() + '.svg' }));
    const q = encodeURIComponent(p.name + (sealed || !p.numShort ? '' : ' ' + String(p.numShort).split('/')[0]));
    // Exemplaire de la langue (et de la note) ouverte depuis le classeur : c'est lui qu'on retire.
    const last = (s.fiFrom === 'binder' && s.fiMy && (it.copies || []).find(c => (c.lang || 'FR') === s.fiMy && (c.gr || '') === (s.fiGrSel || ''))) || (it.copies || [])[0];
    // Grand prix de la fiche = celui de la carte touchée (2026-11-08, porteur : « le prix de base affiché sur toutes les
    // cartes de l'extension = le prix du marché en Near Mint », sans différence avec la fiche) : depuis une extension,
    // le Pokédex ou une recherche, la cote Cardmarket Near Mint ; depuis « Mon classeur », la valeur de mes exemplaires
    // selon leur état (comme sa pastille). Chaque état possédé garde sa bulle et sa valeur (2026-10-31, porteur).
    const fromBinder = s.fiFrom === 'binder';
    const ent = fromBinder && owned && !sealed && k !== null && s.fiMy ? this.gradeEntries(s, p, x.val(p), st.qty).find(e => e.lang === s.fiMy && (e.gr ? e.gr.key : '') === (s.fiGrSel || '')) : null;
    const mine = ent ? ent.v : fromBinder && owned && !sealed && k !== null ? x.val(p) : null, adj = mine !== null && Math.abs(mine - k) > 0.004;
    const groups = (owned && !sealed ? fiGroups(s, p) : []).filter((g, i, a) => !ent || !a.some(z => z.lang === s.fiMy) || g.lang === s.fiMy), myQ = ent ? groups.reduce((t, g) => t + g.qty, 0) : st.qty;
    const etats = groups.map(g => {
      // Exemplaires gradés (graded.js) : logo de l'entreprise et note ; leur note ne se modifie pas ici.
      const G = gradeOf(g.gr);
      if (G) {
        const gc = this.valOn() ? valCoefG(g.lang, g.cond, g.gr, k, p.id) : 1, gv = k !== null ? this.eur(cardVal(p, k * gc)) : '—';
        return { icon: G.mark, label: gradeName(G), ab: '', value: gv, open: false,
          sub: (groups.length > 1 || g.qty > 1 ? '×' + g.qty + ' · ' : '') + g.lang + (gradeSold(G, p.id) && edL(g.lang) !== 'JP' ? ' · carte gradée, ventes eBay' : ' · carte gradée, estimation'),
          cls: 'pkm-fi-etat pkm-fi-etat-gr pkm-fi-etat-gr-' + G.co.toLowerCase(), aria: 'Carte gradée ' + gradeName(G) + ', ' + gv, toggle: () => {} };
      }
      const coef = this.valOn() ? valCoef(g.lang, g.cond, k, p.id) : 1, label = copyLabel(p, g.cond), value = k !== null ? this.eur(cardVal(p, k * coef)) : '—', on = s.fiEtat === g.key;
      return { icon: 'img/conds/' + g.cond.toLowerCase() + '.svg', label: label, ab: HOME_COND_AB[g.cond] || '', value: value, open: on,
        sub: (groups.length > 1 || g.qty > 1 ? '×' + g.qty + ' · ' : '') + g.lang + (edL(g.lang) === 'EN' && valUs(p.id) ? ' · cote anglaise' : ''),
        cls: 'pkm-fi-etat' + (on ? ' pkm-fi-etat-on' : ''), aria: 'État de ta carte : ' + label + ', ' + value + '. Modifier l’état',
        toggle: () => this.setState({ fiEtat: on ? null : g.key }) };
    });
    // Courbe : valeur de mes exemplaires (selon leur état) ; ligne du prix d'achat moyen s'il est connu.
    // Historique complet réservé au DropiPass (2026-11-15, porteur) : sans abonnement, la fiche s'ouvre sur 1M.
    const full = this.fiHistFull(s), want = FI_PER.some(q => q[0] === s.fiPer) ? s.fiPer : 'COMPLET';
    const per = want === 'COMPLET' && !full ? '1M' : want, known = st.qty - st.unk;
    const eg = groups.find(g => g.key === s.fiEtat);
    const etatPick = eg ? {
      open: true, title: 'Quel est l’état de ' + (eg.qty > 1 ? 'tes ' + eg.qty + ' exemplaires' : 'ta carte') + ' ?',
      note: 'La valeur suit l’état : cote en Near Mint, ajustée à l’état.',
      list: copyConds(p).map(c => Object.assign(copyChip(this, p, c, c[0] === eg.cond, () => this.fiSetCond(p.id, eg.lang, eg.cond, c[0])),
        k !== null ? { hasPct: true, pct: this.eur(cardVal(p, k * (this.valOn() ? valCoef(eg.lang, c[0], k, p.id) : 1))) } : {}))
    } : { open: false, list: [] };
    const mkt = fiMarket.call(this, p, k, rows, sealed, day, s);
    const myLg = !!ent && (({ EN: 'en', JP: 'ja' })[edL(s.fiMy)] || 'fr') === mkt.lang; // prix affiché = mon exemplaire, dans sa langue
    const art = !sealed && p.tcg && mkt.lang !== 'fr' ? fiLangArt(this, p, mkt.lang) : null, av = art && art.v;
    // Tampon « Édition 1 » (edition.js) : case à cocher ; depuis le classeur, elle change l'exemplaire ouvert.
    const lg = { fr: 'FR', en: 'EN', ja: 'JP' }[mkt.lang], edIn = myLg, edN = edIn ? edOfKey(s.fiMy) : s.fiEd === undefined ? null : s.fiEd, edV = sealed ? { can: false, over: false, st: '' } : edView(this, p, lg, edN), edC = edV.can && edN !== null && edN !== edDef(p, lg);
    const edBx = sealed ? { show: false } : edBox(this, p, lg, edN, n => { if (edIn) this.fiSetEd(p, s.fiMy, s.fiGrSel || '', n); else this.setState({ fiEd: n }); });
    const edVal = edC && k !== null && !edIn ? cardVal(p, k * valLang(edKey(p, lg, edN), k, p.id)) : null;
    // Même montant dans « Prix du marché » (les lignes des sites gardent leur prix, sans tampon).
    if (edC && k !== null) Object.assign(mkt, { dpVal: this.eur(cardVal(p, k * valLang(edKey(p, lg, edN), k, p.id))), dpSub: edNote(p, lg, edN), hasConf: false });
    // La courbe suit la langue choisie dans « Prix du marché » et finit sur le prix affiché en haut de la fiche (2027-01-01, porteur).
    const hl = mkt.lang && mkt.lang !== 'fr' && !sealed && p.tcg ? mkt.lang : 'fr', hb = hl === 'fr' ? k : mkt.num || 0;
    const hv = edVal !== null ? edVal : hl !== 'fr' ? (myLg && mine !== null ? cardVal(p, mine) : hb) : adj ? mine : k, hf = hb > 0 && hv > 0 ? hv / hb : 1;
    const hist = this.fiHistory(p, x, k, per, Math.abs(hf - 1) < 0.002 ? 1 : hf, owned && known > 0 && st.cost > 0 ? st.cost / known : 0, hl, hb);
    // Tout l'historique flouté sans DropiPass (2026-11-16, porteur : « que tout l'historique du prix soit flouté, et pas
    // que le complet ») : courbe, montants, dates et bulles sous un voile ; un appui ouvre « Accès verrouillé ».
    const histLock = !full && !!(hist && hist.ready), store = typeof storeApp !== 'undefined' && storeApp;
    if (hist && hist.ready) Object.assign(hist, histLock ? {
      locked: true, wrapCls: 'pkm-fh-body pkm-fh-blur', hide: 'true', unlock: () => this.dpLock('hist'),
      lockTitle: 'Historique du prix', lockSub: store ? 'Bientôt disponible dans cette version' : 'Réservé au DropiPass', lockDp: !store, lockGrade: false, lockBtn: store ? 'En savoir plus' : 'Débloquer',
      lockAria: store ? 'Historique du prix : bientôt disponible' : 'Historique du prix réservé au DropiPass : en savoir plus',
      periods: (hist.periods || []).map(q => Object.assign({}, q, { lock: true, pick: () => this.dpLock('hist') }))
    } : { locked: false, wrapCls: 'pkm-fh-body', hide: 'false' });
    if (s.fiZoom) edZoom(edV);
    return {
      ed: edBx, edOver: edV.over, edSt: edV.st,
      // Une image par langue : une image neuve à chaque changement (les nouveaux essais de l'ancienne adresse ne la remplacent pas).
      artFr: !sealed && !av, artEn: !!av && mkt.lang === 'en', artJa: !!av && mkt.lang === 'ja',
      cardCls: 'pkm-fi-card' + (av ? ' pkm-fi-lg-' + mkt.lang : ''), artKey: p.id + ':' + (mkt.lang === 'fr' || art ? mkt.lang : ''),
      visCls: 'pkm-fi-visual' + (FI_SCENE && !sealed ? ' pkm-fi-sced' + (/^[k-n]$/.test(FI_SCENE) ? ' pkm-fi-sceb' : '') : ''), hasScene: !!FI_SCENE && !sealed,
      scenes: FI_SCENE && !sealed ? ['fr', 'en', 'ja'].map(l => ({ cls: 'pkm-fi-scn' + (l === mkt.lang ? ' pkm-fi-scn-on' : ''), src: 'img/lang/' + l + '-' + (l === 'ja' && (FI_SCENE === 4 || /^[g-j]$/.test(FI_SCENE)) ? 2 : FI_SCENE) + '.svg' })) : [],
      open: true, close: () => this.fiClose(), isCard: !sealed, isSealed: sealed,
      title: p.name, num: sealed ? (it.sub || '').split(' · ')[0] : (mkt.jnum || p.numShort || ''),
      setLogo: setL, hasSetLogo: !!setL, setName: p.setName || '',
      img: av ? av.img : it.img, srcset: av ? av.srcset : fiBigSet({ img: it.img, hi: it.zoomImg, srcset: it.srcset }), fallback: av ? it.img : it.fallback || '', photo: it.photo, hasPhoto: !!it.hasPhoto, sealedArt: !!it.sealedArt,
      logo: it.logo, bg: it.bg, zoom: () => this.setState({ fiZoom: true }), zoomLabel: it.zoomLabel,
      // Agrandissement du visuel (même écran que la fiche complète).
      big: { img: av ? av.big : it.zoomImg || it.img || it.photo || '', name: p.name, sub: it.sub, label: (sealed ? 'Photo de ' : 'Carte ') + p.name + ' en grand',
        edOver: edV.over, edSt: edV.bg || '', credit: av ? 'Version ' + (mkt.lang === 'ja' ? 'japonaise' : 'anglaise') + ' · ' + av.credit : (it.zoomCredit || '') + (it.zoomVersion ? ' · version ' + it.zoomVersion : ''), fallback: av ? av.back || av.img : it.fallbackHi || '', close: () => this.setState({ fiZoom: false }) },
      rar: svRarLine(p),
      // Langue et origine du visuel (carte en anglais, scan d'une autre version, réimpression) : comme la fiche complète.
      imgNote: art ? art.note : it.imgNote || '', hasImgNote: !sealed && (art ? !!art.note : !!it.hasImgNote),
      // Grand prix : suit la langue choisie dans « Prix du marché » (2026-12-29) ; l'exemplaire et le classeur ne changent pas.
      cote: edVal !== null ? this.coteTxt(edVal) : mkt.lang !== 'fr' && myLg && mine !== null && mkt.dpVal !== '—' ? this.coteTxt(cardVal(p, mine)) : mkt.lang !== 'fr' ? (mkt.dpVal === '—' ? 'Pas encore de cote' : mkt.dpVal) : mine !== null ? this.coteTxt(cardVal(p, mine)) : k !== null ? this.coteTxt(k) : p.dup ? 'Cote à confirmer' : (typeof p.low === 'number' ? '~' + this.eur(p.low) : 'Pas encore de cote'),
      topFlag: mkt.lang !== 'fr' ? mkt.flag : this.flag(p.lang || 'FR'),
      coteSrc: edC && k !== null ? edNote(p, lg, edN) + (edIn && mine !== null && groups.some(g => gradeOf(g.gr) || VAL_COND[g.cond] !== 1) ? (s.fiGrSel ? ' · selon la note' : ' · selon l’état') : '') : mkt.lang !== 'fr' ? mkt.dpSub + (myLg && mine !== null && mkt.dpVal !== '—' && groups.some(g => gradeOf(g.gr) || VAL_COND[g.cond] !== 1) ? (s.fiGrSel ? ' · selon la note' : ' · selon l’état') : '') : p.est && mkt.dpSub === 'Estimation Dropicards' ? 'Estimation · pas encore de prix du marché' : adj ? 'Moyenne sur le prix du marché · ' + (groups.some(g => !gradeOf(g.gr) && Math.abs(valLang(g.lang, k, p.id) - 1) > 1e-9) ? (groups.every(g => !gradeOf(g.gr) && VAL_COND[g.cond] === 1) ? 'selon la langue' : groups.some(g => gradeOf(g.gr)) ? 'selon la langue et la note' : 'selon la langue et l’état') : groups.some(g => gradeOf(g.gr)) ? (groups.every(g => gradeOf(g.gr)) ? 'selon la note' : 'selon l’état et la note') : 'selon l’état') : k !== null ? (sealed ? 'Moyenne sur le prix du marché' : 'Moyenne sur le prix du marché en Near Mint') : p.dup ? 'Même prix Cardmarket que d’autres cartes de l’extension : non compté' : (typeof p.low === 'number' ? 'Prix demandé' : ''), flag: this.flag(p.lang || 'FR'),
      // « Déjà possédée ×2 » (2026-10-31, porteur) à la place de « ×2 dans ta collection ».
      owned: owned, ownedText: owned ? (sealed ? 'Déjà possédé ×' : 'Déjà possédée ×') + myQ : '',
      etats: etats, hasEtats: etats.length > 0, etatPick: etatPick,
      addLabel: sealed ? 'Ajouter à mes produits scellés' : (owned ? 'Ajouter un exemplaire' : 'Ajouter à ma collection'),
      add: () => { this.openSheet('buy', p.id); if (!sealed && (lg !== 'FR' || edC)) this.setF({ lang: lg, ed: edC ? edN : null }); }, canAdd: !p.release,
      remove: () => this.fiRemoveOne(p, last), canRemove: owned && !!(last && last.aid),
      rows: rows, hasRows: rows.length > 0, marketDate: day ? 'Dernière mise à jour : ' + this.d2(day) : '',
      mkt: mkt,
      // Annonces eBay en cours (2026-12-13, ebay.js) : bloc à part, jamais mêlé aux prix du marché ni à la cote.
      // Depuis le 2026-12-17 (porteur) : bloc toujours ouvert, sous l'historique du prix.
      // Depuis le 2026-12-14 (porteur) : rangé sous la ligne eBay du prix du marché, ouvert par une petite flèche ;
      // les annonces ne sont demandées au serveur qu'à l'ouverture.
      ebl: Object.assign(EB.view(this, p, sealed, !!s.fiEbOpen, mkt.lang, mkt.jnum), { toggle: () => this.setState({ fiEbOpen: !s.fiEbOpen }) }),
      // Vinted : seulement la ligne « Voir sur Vinted » du prix du marché (2026-12-31, porteur : bloc déroulant retiré).
      // Carte du catalogue : page du produit Cardmarket (cmLink, catalog.js) ; scellé et démo : recherche par le nom.
      cmUrl: p.tcg ? cmLink(p) : 'https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=' + q,
      ebayUrl: it.ebayUrl || 'https://www.ebay.fr/sch/i.html?_nkw=' + q + '&LH_Sold=1&LH_Complete=1',
      // Vinted (2026-11-14, porteur) : recherche des annonces récentes, la même qu'eBay (vintedLink, catalog.js).
      vintedUrl: it.vintedUrl || vintedLink(p.tcg ? cardSearch(p) : p.name),
      hist: hist,
      conds: conds, condOpen: !!s.fiCond, toggleCond: () => this.setState({ fiCond: !s.fiCond }),
      condNote: 'Estimation Dropicards : cote × coefficient de l’état (les cotes Cardmarket sont celles d’un exemplaire ' + (sealed ? 'scellé d’origine' : 'Near Mint') + ').',
      graded: this.fiGraded(p, x, k)
    };
  };

  // Changement de période de l'historique (2026-11-01, porteur : « la transition entre graph doit être plus
  // satisfaisante, là c'est trop direct ») : la courbe et son aire glissent de l'ancienne forme à la nouvelle (650 ms,
  // FI_N points), la ligne du prix d'achat et le point du jour suivent, l'axe, les dates et la variation réapparaissent
  // en fondu ; le tracé exact est posé à la fin. Rien ne bouge si l'utilisateur limite les animations.
  const fiAnim = { id: '', key: '', samp: null, buyY: null, cur: null, raf: 0 };
  const fiStill = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const fiEase = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const fiMorph = fx => {
    const same = fiAnim.id === fx.id, from = fiAnim.cur || fiAnim.samp, fromBuy = fiAnim.buyY;
    Object.assign(fiAnim, { id: fx.id, key: fx.key, samp: fx.samp, buyY: fx.buyY });
    cancelAnimationFrame(fiAnim.raf);
    const box = document.querySelector('.pkm-fh'), line = box && box.querySelector('.pkm-fh-line'), area = box && box.querySelector('.pkm-fh-area');
    if (!same || !from || !line || !area || fiStill()) { fiAnim.cur = null; return; }
    const buy = box.querySelector('.pkm-fh-buy'), close = ' L' + FI_W + ' ' + FI_H + ' L0 ' + FI_H + ' Z', t0 = performance.now();
    fiScrubHide();
    const b0 = fromBuy === null ? fx.buyY : fromBuy;
    const step = now => {
      const k = Math.min(1, (now - t0) / 650), e = fiEase(k);
      if (k >= 1) {
        fiAnim.cur = null; line.setAttribute('d', fx.line); area.setAttribute('d', fx.line + (fx.close || close));
        if (buy && fx.buyY !== null) buy.setAttribute('d', 'M0 ' + fx.buyY.toFixed(1) + ' H' + FI_W);
        return;
      }
      const P = from.map((v, i) => { const to = fx.samp[i]; return to === null ? null : v === null ? to : v + (to - v) * e; });
      const xy = P.map((v, i) => [i / (FI_N - 1) * FI_W, v]).filter(q => q[1] !== null);
      if (xy.length < 2) { fiAnim.raf = requestAnimationFrame(step); return; }
      const d = 'M' + xy.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L');
      fiAnim.cur = P; line.setAttribute('d', d);
      area.setAttribute('d', d + ' L' + xy[xy.length - 1][0].toFixed(1) + ' ' + FI_H + ' L' + xy[0][0].toFixed(1) + ' ' + FI_H + ' Z');
      if (buy && fx.buyY !== null) buy.setAttribute('d', 'M0 ' + (b0 + (fx.buyY - b0) * e).toFixed(1) + ' H' + FI_W);
      fiAnim.raf = requestAnimationFrame(step);
    };
    step(t0);
    box.querySelectorAll('.pkm-fh-y, .pkm-fh-grid, .pkm-fh-x').forEach(el => { if (el.animate) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 480, easing: 'ease-out' }); });
    box.querySelectorAll('.pkm-fh-top').forEach(el => { if (el.animate) el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }); });
  };

  // Lecture de la courbe au doigt (2026-11-13, porteur : « quand on passe le doigt sur un endroit de la courbe, cela
  // indique exactement le prix de la carte à ce moment précis, selon la date ») : un trait vertical, un point et une
  // bulle « prix · date » suivent le doigt (ou la souris) et se calent sur la cote du jour la plus proche. Le défilement
  // vertical de la fiche reste possible (touch-action: pan-y) ; la bulle s'efface peu après qu'on lève le doigt.
  const fiScrub = { pts: [], color: '', box: null, el: null, timer: 0 };
  const fiScrubHide = () => { clearTimeout(fiScrub.timer); if (fiScrub.el) fiScrub.el.classList.remove('pkm-fh-on'); };
  const fiScrubEls = box => {
    let el = box.querySelector('.pkm-fh-scrub');
    if (!el) {
      el = document.createElement('div');
      el.className = 'pkm-fh-scrub'; el.setAttribute('aria-hidden', 'true');
      el.innerHTML = '<i class="pkm-fh-cur"></i><i class="pkm-fh-cdot"></i><span class="pkm-fh-tip"><b></b><small></small></span>';
      box.appendChild(el);
    }
    fiScrub.el = el;
    return el;
  };
  const fiScrubAt = (box, clientX) => {
    const pts = fiScrub.pts;
    if (!pts.length) return;
    const R = box.getBoundingClientRect(), fx = (clientX - R.left) / (R.width || 1);
    let best = pts[0];
    pts.forEach(q => { if (Math.abs(q.x - fx) < Math.abs(best.x - fx)) best = q; });
    // Tout au bord droit, toujours le prix affiché : sur plusieurs années, un pixel vaut plusieurs jours.
    if (fx > 0.985) best = pts[pts.length - 1];
    const el = fiScrubEls(box), cur = el.querySelector('.pkm-fh-cur'), dot = el.querySelector('.pkm-fh-cdot'), tip = el.querySelector('.pkm-fh-tip');
    const col = (box.querySelector('.pkm-fh-line') || {}).style ? box.querySelector('.pkm-fh-line').style.stroke : '';
    cur.style.left = (best.x * 100) + '%';
    dot.style.left = (best.x * 100) + '%'; dot.style.top = (best.y * 100) + '%'; dot.style.background = col || '#FFD60A';
    tip.querySelector('b').textContent = best.v; tip.querySelector('small').textContent = best.d;
    el.classList.add('pkm-fh-on');
    // Bulle au-dessus du point, gardée dans le cadre.
    const w = tip.offsetWidth || 90, px = best.x * R.width, left = Math.max(0, Math.min(R.width - w, px - w / 2));
    tip.style.left = left + 'px';
    tip.style.top = Math.max(-34, best.y * R.height - 48) + 'px';
  };
  const fiScrubBind = box => {
    if (!box || box.__fhScrub) return;
    box.__fhScrub = true;
    let down = false;
    box.addEventListener('pointerdown', e => { down = true; clearTimeout(fiScrub.timer); try { box.setPointerCapture(e.pointerId); } catch (er) { /* rien */ } fiScrubAt(box, e.clientX); });
    box.addEventListener('pointermove', e => { if (down || e.pointerType === 'mouse') fiScrubAt(box, e.clientX); });
    const up = e => { down = false; clearTimeout(fiScrub.timer); fiScrub.timer = setTimeout(fiScrubHide, e && e.pointerType === 'mouse' ? 0 : 1600); };
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    box.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') up(e); });
  };

  const fiBaseRender = fiProto.renderVals;
  fiProto.renderVals = function () {
    const r = fiBaseRender.call(this);
    const s = this.st();
    r.fi = this.fiView(s);
    if (r.fi.open && r.fi.hist && r.fi.hist.fx) {
      fiScrub.pts = r.fi.hist.fx.pts || [];
      queueMicrotask(() => fiScrubBind(document.querySelector('.pkm-fh-box')));
    }
    // La courbe affichée change (autre période, autre état, archive arrivée) → glissement, après la mise à jour de la page.
    const fx = r.fi.open && r.fi.hist && r.fi.hist.fx;
    if (fx && fx.key !== fiAnim.key) queueMicrotask(() => fiMorph(fx));
    else if (!r.fi.open) { fiAnim.id = ''; fiAnim.key = ''; }
    if (r.fi.open && s.fiZoom && r.fi.big.img) { r.ui.zoomOpen = true; r.zoom = Object.assign({ full: '' }, r.fi.big, this.fiNavView(s)); }
    // Carte en grand : visuel net (hd.js) ; un produit scellé garde sa photo.
    if (r.ui.zoomOpen && r.zoom && !(r.fi.open && r.fi.isSealed)) { r.zoom = Object.assign({}, r.zoom, { img: hdView(this, r.zoom.img), full: '1' }); if (r.zoom.hasNav) this.fiHdNext(); }
    return r;
  };

  // Ajout d'un article (2026-10-21 pour le scellé, 2026-10-22 pour les cartes, demandes du porteur) : seul l'article
  // choisi, centré et agrandi, sans onglet « Vente » ni prix payé ; restent la langue, la quantité, l'état (cartes
  // seulement : Mint à Poor) et la valeur Cardmarket ajoutée, qui suit l'état et la langue.
  const fiBaseSheet = fiProto.vSheet;
  fiProto.vSheet = function (x) {
    const sh = fiBaseSheet.call(this, x), f = x.s.f || {}, p = x.P[f.pid];
    const simple = !!(sh.isBuy && p);
    Object.assign(sh, { showKind: !simple, hideKind: simple, showPrice: !simple, showCond: !(simple && p.type === 'sealed') });
    sh.artCls = simple ? 'pkm-art-one' : '';
    sh.hasCondNote = false;
    if (simple) {
      sh.products = (sh.products || []).filter(po => po.sel);
      sh.hasPriceHint = false;
      sh.lines = (sh.lines || []).filter(l => !/Plus-value/.test(l.label));
      // Valeur selon l'état et la langue choisis (2026-10-22, demande du porteur) : cote Cardmarket (Near Mint) × coefficient,
      // comme dans la valeur de la collection ; cote brute si Réglages › « Selon l'état et la langue » est désactivé.
      const sealed = p.type === 'sealed', lang = edKey(p, f.lang || 'FR', f.ed), cond = copyCode(p, f.cond), raw = this.rawVal(p, x.s.valuation);
      // Carte gradée (graded.js) : la note remplace l'état dans la valeur.
      const G = !sealed && f.grOn ? gradeOf(f.gr) : null;
      const coef = this.valOn() ? valCoefG(lang, cond, G ? G.key : '', raw, p.id) : 1, unit = raw ? cardVal(p, raw * coef) : 0, add = unit * (f.qty || 1);
      const tag = G ? ' (' + gradeName(G) + (lang !== 'FR' ? ', ' + lang : '') + ')' : coef !== 1 ? ' (' + (sealed ? lang : copyLabel(p, cond) + (lang !== 'FR' ? ', ' + lang : '')) + ')' : '';
      if (raw) {
        sh.big = this.signed(add);
        sh.products.forEach(po => { po.right = (String(po.right).match(/^×\d+ · /) || [''])[0] + this.eur(unit); });
      }
      sh.lines.forEach(l => {
        if (/^Cote Dropicards unitaire/.test(l.label)) { l.label = 'Valeur à l’unité' + tag; if (raw) l.value = this.eur(unit); }
        else if (l.label === 'Collection' && raw) l.value = this.eur(x.total) + ' → ' + this.eur(x.total + add);
      });
      if (!sealed && !G) {
        sh.hasCondNote = true;
        sh.condNote = copyLabel(p, cond) + '. ' + COPY.notes[cond];
      }
    }
    return sh;
  };
