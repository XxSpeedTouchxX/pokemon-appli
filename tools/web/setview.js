  // ——— Écran d'une extension, d'après la vidéo du porteur (2026-10-17) ———
  // Même modèle pour toutes les extensions et pour « Les plus chères » :
  // - en tête, le logo, la date et la série, puis la progression (« 46 / 191 cartes possédées », barre et %) ;
  // - onglets « Cartes » et « Items » (2026-11-14, porteur ; à la place de Toutes, Possédées, Manquantes, Doublons) :
  //   « Items » = les produits scellés sortis pour cette extension (sealed.js, même tuile que « Produits scellés ») ;
  // - taille de la grille Petit (4 par ligne), Moyen (3), Grand (2) ; recherche par nom ou numéro ; tri par numéro,
  //   prix (« cote » avant le 2026-11-14, porteur) ou nom ;
  // - filtres de rareté avec leur symbole et leur nombre de cartes, cumulables ;
  // - grille : toutes les cartes en couleur (2026-10-17, porteur ; en gris avant), pastille ×N sur celles possédées ;
  //   sur chaque carte, un cœur (favori, gardé sur l'appareil) et, en haut à droite, un « + » qui ajoute un exemplaire
  //   tout de suite avec sa cote du jour comme prix (FR, ou EN pour une carte anglaise, Near Mint ; « Annuler » pendant
  //   quelques secondes) ; le numéro sur le visuel, le nom, le drapeau et la cote dessous.
  // La recherche et les filtres de rareté valent pour l'extension ouverte (setKey) ; la taille et le tri sont gardés.
  // Ce module partage la portée des autres : ses noms commencent par SV_ ou sv.
  const svProto = Component.prototype;
  // Symbole de chaque rareté, redessiné d'après celui imprimé sur les cartes (rarity.css, écrit par
  // tools/brand/rarity/make_rarity.mjs). 3ᵉ valeur : petit nom écrit dans le filtre quand deux raretés de la même
  // extension portent le même symbole (V, VMAX et secrètes : une étoile blanche).
  const SV_RAR = [
    [/^commune$/i, 'c'], [/^peu commune$/i, 'u'], [/^rare$/i, 'r'], [/^double rare$/i, 'rr'], [/^ultra rare$/i, 'ur', 'Ultra'],
    [/^illustration rare$/i, 'ir'], [/^illustration spéciale rare$/i, 'sir'], [/^méga hyper rare$/i, 'mhr'], [/hyper rare/i, 'hr'],
    [/^pikachu rare$/i, 'pk'], [/^rgb rare$/i, 'rgb'], [/^futuristic/i, 'fu'], [/^mega attack/i, 'ma'], [/noir blanc/i, 'bw'],
    [/^chromatique ultra/i, 'ssh'], [/^shiny rare vmax/i, 'w', 'Shiny VMAX'], [/^shiny rare v/i, 'w', 'Shiny V'], [/^shiny/i, 'sh', 'Shiny'],
    [/^high-tech/i, 'ace'], [/^magnifique$/i, 'am'], [/^radieux/i, 'w', 'Radieux'], [/^magnifique rare$|secrète/i, 'w', 'Secrète'],
    [/vmax$/i, 'w', 'VMAX'], [/vstar$/i, 'w', 'VSTAR'], [/ v$/i, 'w', 'V'], [/full art/i, 'w', 'Full Art'], [/lv\.x$/i, 'w', 'LV.X'],
    [/prime$/i, 'w', 'Prime'], [/^légende$/i, 'leg'], [/^collection classique$/i, 'c30'], [/^promo$/i, 'promo'],
    [/holo/i, 'r', 'Holo'], [/^(sans rareté)?$/i, 'none'], [/./, 'r']
  ];
  // Même rareté, symbole différent selon l'époque : deux étoiles blanches seulement depuis Écarlate et Violet, une étoile
  // blanche de Noir & Blanc à Épée et Bouclier, une étoile noire avant ; chromatiques de Destinées Occultes (SL) en noir.
  const svRar = (name, set, num) => {
    const m = SV_RAR.find(x => x[0].test(name || '')), id = String(set || ''), sv = /^(sv|me|30th)/.test(id), white = /^(bw|xy|g1|dc|sm|swsh|det|cel)/.test(id);
    let k = m[1], glyph = '';
    if (k === 'ur' && !sv) k = white ? 'w' : 'r';
    else if (k === 'w' && m[2] === 'Secrète' && !white) k = 'r';
    else if (k === 'sh' && !sv) k = /^swsh/.test(id) ? 'w' : 'r';
    else if (k === 'c30' && id === 'cel25cc') k = 'c25';
    else if (k === 'fu' && Number(num) === 158) k = 'fu2';
    else if (k === 'pk' && num) glyph = String(Number(num) - 22).padStart(2, '0') + '/30';
    else if (k === 'none') glyph = '—';
    return { none: k === 'none', k: k, tag: m[2] || '', glyph: glyph, cls: 'pkm-rs pkm-rs-' + k };
  };
  // Couleurs des parts de l'anneau détaillé, de la plus grosse part à la plus petite (gris au-delà de huit).
  const SV_COLORS = ['#FFD60A', '#5CC8FF', '#FF7AB6', '#3DDC97', '#B794FF', '#FF9F45', '#4FD1C5', '#F87171'];
  const svRarName = n => (/^collection classique$/i.test(n) ? 'Réimpressions' : rarName(n) || 'Sans rareté');
  // Ligne de rareté d'une carte (fiche, scan ; 2027-01-01, porteur) : symbole imprimé sur la carte, puis nom de la rareté.
  const svRarLine = p => {
    const on = !!p && p.type !== 'sealed' && !!p.tcg, ic = on ? svRar(p.rarity, p.set, String(p.numShort || '').split('/')[0]) : { none: true };
    return { has: on, sym: on && !ic.none, cls: ic.cls || '', glyph: ic.none ? '' : ic.glyph, name: on ? (ic.none ? 'Sans rareté' : /^collection classique$/i.test(p.rarity) ? 'Réimpression (Collection Classique)' : rarName(p.rarity)) : '' };
  };
  const SVP_NONE = { open: false, segs: [], rows: [], rest: [] };
  const SV_SIZES = [['s', 'Petit', 4], ['m', 'Moyen', 3], ['l', 'Grand', 2]];
  const SV_EAGER = 12;
  const SV_SORTS = [['num', 'numéro'], ['cote', 'prix'], ['name', 'nom']];
  const SV_TABS = [['cards', 'Cartes'], ['items', 'Items']];
  const SV_EMPTY = { v2: false, dateText: '', setFlag: '', hasDate: false, progLabel: '', sortAria: '', hasRing: false, rings: [], ringsCls: 'pkm-vrs', ringDuo: false, ringSum: '', hasItemsBar: false, itemsLabel: '', itemsCls: 'pkm-sv-sort', itemsAria: '', menuItems: [], menuOpen: false, menuClose: null, menuShow: [], menuSort: [], sortCls: 'pkm-sv-sort', barCls: 'pkm-sv-bar', hasProg: false, progText: '', pct: '', progW: '0%', tabs: [], hasTabs: false, onCards: true, onItems: false, items: [], itemsEmpty: false, itemsCount: '', sizes: [], q: '', onQ: null,
    sortLabel: '', sortNext: null, rars: [], rarsCls: 'pkm-rps', hasRars: false, hasRarClear: false, rarClear: null, cols: 'repeat(3, minmax(0, 1fr))', gridCls: 'pkm-sv-grid pkm-sv-m', cards: [] };

  // Cœur (favori) retiré le 2026-11-01 (porteur) : seul le « + » reste sur chaque carte.
  // « + » : un exemplaire ajouté tout de suite, au prix de sa cote du jour (rien si la carte n'a pas encore de cote).
  // La carte entre d'abord au catalogue de l'app (extra), comme au scan.
  svProto.svQuickAdd = function (p) {
    const s0 = this.st();
    if ((s0.extra || []).indexOf(p.id) < 0) this.setState({ extra: (s0.extra || []).concat([p.id]) });
    const s = this.st();
    this.__copy = { lang: p.lang === 'EN' ? 'EN' : 'FR', cond: copyDef(p) };
    let r;
    const k = this.cote(p);
    try { r = this.addRecord(s, p.id, 1, k || 0, 'Ajout rapide', 'toi'); } finally { this.__copy = null; }
    if (r.blocked) return; // classeur plein au grade actuel (pkshop.js)
    // Ajout animé (2026-11-15, porteur) : la carte s'envole dans le classeur et sa valeur s'ajoute à « Mes cartes »,
    // à la place du message du bas (fiche.js, addFx). « Retirer de ma collection », dans sa fiche, défait l'ajout.
    const sealed = p.type === 'sealed', before = this.fiBinderVal(s, sealed);
    if (this._tt) { clearTimeout(this._tt); this._tt = null; }
    this.setState({ purchases: r.purchases, seq: s.seq + 1, toast: null, edUndo: null });
    this.addFx(p, before, this.fiBinderVal(this.st(), sealed));
  };

  const svBaseSet = svProto.vSet;
  svProto.vSet = function (s) {
    const base = svBaseSet.call(this, s);
    if (TCG.status !== 'ready') return Object.assign({}, SV_EMPTY, base);
    const top = s.setId === SER_TOP_ID, e = top ? null : TCG.setList.find(z => z.id === s.setId);
    if (!top && !e) return Object.assign({}, SV_EMPTY, base);
    const c = this.compute(s), qty = p => (c.stock[p.id] ? c.stock[p.id].qty : 0);
    const all = top ? serTopIds().map(id => TCG.item(id)).filter(p => p && this.cote(p) !== null).sort((a, b) => this.cote(b) - this.cote(a))
      : TCG.bySet[e.id].map(x => TCG.item(x.r[TCG.F.id]));
    const rank = new Map(all.map((p, i) => [p.id, i]));
    const mine = all.filter(p => qty(p) > 0), wants = new Set(s.wants || []);
    // Réglages propres à l'extension ouverte : recherche et raretés repartent de zéro sur une autre extension.
    const here = s.setKey === s.setId, q = here ? String(s.setQ || '') : '', rarOn = here && !top && Array.isArray(s.setRar) ? s.setRar : [];
    // « Possédées » (2026-12-28, porteur) : filtre du menu, propre à l'extension ouverte comme la recherche.
    const ownOn = here && s.setOwn === true, ownI = here && s.setOwnI === true;
    const tab = !top && s.setFilter === 'items' ? 'items' : 'cards';
    const size = SV_SIZES.find(z => z[0] === s.setSize) || SV_SIZES[1];
    const big = size[0] === 'l';
    const sort = SV_SORTS.find(z => z[0] === s.setSort) || (top ? SV_SORTS[1] : SV_SORTS[0]);
    const setHere = patch => this.setState(Object.assign({ setKey: s.setId }, here ? {} : { setQ: '', setQI: '', setRar: [], setOwn: false, setOwnI: false }, patch));
    // Raretés de l'extension, dans l'ordre où elles apparaissent (des communes aux plus rares).
    // Avec la valeur totale de chaque rareté (2026-12-27, porteur) : somme des cotes affichées sous les cartes.
    const rarCount = new Map(), rarSum = new Map();
    all.forEach(p => { const r = p.rarity || '', k = this.cote(p); rarCount.set(r, (rarCount.get(r) || 0) + 1); if (k !== null) rarSum.set(r, (rarSum.get(r) || 0) + k); });
    const rarTwin = name => { const k = svRar(name, s.setId).k; return [...rarCount.keys()].some(x => x !== name && svRar(x, s.setId).k === k); };
    const rarNamed = [...rarCount.keys()].some(r => rarTwin(r) && svRar(r, s.setId).tag);
    const rarVal = r => (rarSum.has(r) ? this.eur(coteRound(rarSum.get(r))) : '—');
    const words = fold(q).split(/\s+/).filter(Boolean);
    const match = p => !words.length || words.every(w => fold([p.name, p.num, p.numShort].join(' ')).indexOf(w) >= 0);
    const shown = all.filter(p => match(p) && (!ownOn || qty(p) > 0) && (!rarOn.length || rarOn.indexOf(p.rarity || '') >= 0));
    const order = { num: (a, b) => rank.get(a.id) - rank.get(b.id), cote: (a, b) => (this.cote(b) || 0) - (this.cote(a) || 0) || rank.get(a.id) - rank.get(b.id),
      name: (a, b) => String(a.name).localeCompare(String(b.name), 'fr') || rank.get(a.id) - rank.get(b.id) }[sort[0]];
    shown.sort(order);
    const pct = all.length ? Math.round(mine.length / all.length * 100) : 0;
    // Les 3 cartes les plus chères de l'extension (2026-11-19, porteur : propositions de la frise du calendrier JCC),
    // en tête de l'onglet « Cartes » ; un appui ouvre leur fiche.
    // Items de l'extension : produits scellés rattachés à cette extension (setId), le plus récent d'abord.
    const items = top || SEALED.status !== 'ready' ? [] : SEALED.list().filter(p => p.setId === e.id || (SL_SAME[e.id] || []).indexOf(p.setId) >= 0).sort((a, b) => (relKey(a) < relKey(b) ? 1 : relKey(a) > relKey(b) ? -1 : 0));
    // Autres items de la série (2026-11-15, porteur : « tous les items par série et par extension ») : produits sans
    // extension précise (coffrets, boîtes, decks, calendriers…) sortis pendant la série de l'extension (de la première
    // sortie de la série à celle de la série suivante).
    const serStart = {};
    TCG.setList.forEach(z => { if (z.serie && z.date && (!serStart[z.serie] || z.date < serStart[z.serie])) serStart[z.serie] = z.date; });
    const serieAt = d => Object.keys(serStart).filter(k => serStart[k] <= d).sort((a, b) => (serStart[a] < serStart[b] ? 1 : -1))[0] || '';
    const others = top || !e.serie || SEALED.status !== 'ready' ? [] : SEALED.list().filter(p => !p.setId && (p.serie || serieAt(relKey(p))) === e.serie)
      .sort((a, b) => (relKey(a) < relKey(b) ? 1 : relKey(a) > relKey(b) ? -1 : 0));
    // Anneaux de la valeur (2026-12-28, porteur : « un truc plus visuel sur la valeur totale en euro de la série et ce que
    // toi tu as », puis « la séparation entre cartes et items scellés, un camembert pour chaque partie ») : un exemplaire
    // de chaque article, au prix affiché dessous ; les doublons ne remplissent pas l'anneau. Un article sans prix ne compte
    // pas ; une extension sans item coté garde le seul anneau des cartes.
    const ringOf = (list, title, name, sealed) => {
      const own = list.filter(p => qty(p) > 0), sum = l => l.reduce((t, p) => t + (this.cote(p) || 0), 0), T = sum(list), M = sum(own);
      if (!(T > 0)) return null;
      const left = Math.max(0, T - M), t = coteRound(T), m = M > 0 ? coteRound(M) : 0, l = left > 0.005 ? coteRound(left) : 0;
      // 100 % : tout est possédé (un item pas encore sorti ne peut pas l'être, il n'empêche pas le vert).
      const full = own.length > 0 && list.every(p => qty(p) > 0 || (sealed && p.release)), ratio = M / T, pc = full ? '100 %' : ratio > 0 && ratio < 0.01 ? '< 1 %' : Math.min(99, Math.floor(ratio * 100)) + ' %';
      return { t: t, kind: sealed ? 'items' : 'cards', T: T, M: M, list: list, open: () => this.setState({ svPart: s.setId + '|' + (sealed ? 'items' : 'cards') }), title: title, pct: pc, full: full,
        // Onglet ouvert mis en avant (2026-12-28, porteur) : halo de la couleur de l'anneau, l'autre côté en retrait.
        cls: 'pkm-vr' + (sealed ? ' pkm-vr-sealed' : '') + (full ? ' pkm-vr-full' : '') + ((tab === 'items') === !!sealed ? ' pkm-vr-act' : ' pkm-vr-dim'), dash: (ratio > 0 ? Math.max(3, ratio * 301.6).toFixed(1) : '0') + ' 302',
        total: this.eur(t), mine: this.eur(m), miss: this.eur(l),
        label: name + ', valeur totale : ' + this.eur(t) + '. Tu as ' + this.eur(m) + ', soit ' + pc.replace('< 1', 'moins de 1') + '. Il te manque ' + this.eur(l) + '. Toucher pour voir le détail.' };
    };
    const ringI = ringOf(items, 'Items scellés', 'Items scellés', true);
    const ringC = ringOf(all, ringI ? 'Cartes' : top ? 'Valeur des ' + all.length + ' cartes' : 'Valeur totale de l’extension', 'Cartes', false);
    const rings = [ringC, ringI].filter(Boolean), duo = rings.length > 1;
    const plural = (n, one, many) => n + ' ' + (n > 1 ? many : one);
    // Onglet « Items » : filtre « Possédés » (2026-12-28, porteur) et « + » avec le classeur en haut à droite, comme les
    // cartes ; l'item se range tout de suite dans la vitrine (svQuickAdd, addFx). « + Ajouter » et son formulaire retirés.
    const nItems = items.length + others.length, ownN = items.concat(others).filter(p => qty(p) > 0).length, keepI = l => (ownI ? l.filter(p => qty(p) > 0) : l);
    // Recherche des items (2026-12-29, porteur) : mots du nom, du type ou de l'extension, sans accents.
    const qi = here ? String(s.setQI || '') : '', wordsI = fold(qi).split(/\s+/).filter(Boolean);
    const hitI = l => (wordsI.length ? l.filter(p => { const h = fold([p.name, p.sub, p.setName, p.code].join(' ')); return wordsI.every(w => h.indexOf(w) >= 0); }) : l);
    const itemsS = hitI(keepI(items)), othersS = hitI(keepI(others)), othMax = s.svOth && s.svOth.k === s.setId ? s.svOth.n : 24;
    const itemTile = p => Object.assign(this.slTile(p, c), { quick: () => this.svQuickAdd(p), quickLabel: 'Ranger ' + p.name + ' dans ma vitrine' + (this.cote(p) !== null ? ', au prix de sa cote, ' + this.eur(this.cote(p)) : '') });
    // Détail d'un anneau touché (2026-12-28, porteur : « dans les x % que l'on a, combien concernent les ALT, les AR… ») :
    // part de chaque rareté (ou de chaque type de produit) dans la valeur possédée ; les parts font 100 %.
    const partOf = r => {
      const groups = new Map(), sealed = r.kind === 'items';
      r.list.forEach(p => {
        const key = sealed ? String(p.sub || '').split(' · ')[0] || 'Produit scellé' : p.rarity || '', k = this.cote(p) || 0, n = qty(p) > 0;
        const g = groups.get(key) || { key: key, first: p, n: 0, own: 0, T: 0, M: 0 };
        g.n++; g.T += k; if (n) { g.own++; g.M += k; } groups.set(key, g);
      });
      const L = [...groups.values()], mineG = L.filter(g => g.own > 0).sort((a, b) => b.M - a.M || b.own - a.own), rest = L.filter(g => !g.own).sort((a, b) => b.T - a.T);
      // Pourcentages entiers dont la somme fait 100 (les plus grands restes prennent les points manquants).
      const raw = mineG.map(g => (r.M > 0 ? g.M / r.M * 100 : 0)), pcs = raw.map(Math.floor);
      if (r.M > 0) raw.map((v, i) => [v - pcs[i], i]).sort((a, b) => b[0] - a[0]).slice(0, 100 - pcs.reduce((t, v) => t + v, 0)).forEach(x => { pcs[x[1]]++; });
      let at = 0;
      const row = (g, i) => {
        const ic = sealed ? { none: true, cls: '', glyph: '' } : svRar(g.key, g.first.set, String(g.first.numShort || '').split('/')[0]), pc = i < 0 ? 0 : pcs[i], color = i < 0 ? '#5B6A90' : SV_COLORS[i] || '#9AA8C3';
        const len = i < 0 ? 0 : raw[i] / 100 * 301.6, gap = mineG.length > 1 && len > 4 ? 1.6 : 0;
        const o = { name: sealed ? g.key : svRarName(g.key), color: color, hasIc: !ic.none, icCls: ic.cls, glyph: ic.glyph, hasPhoto: sealed && !!g.first.photo, photo: sealed ? g.first.photo || '' : '',
          pct: i >= 0 && pc === 0 && g.M > 0 ? '< 1 %' : pc + ' %', cls: 'pkm-vp-row' + (i < 0 ? ' pkm-vp-off' : ''),
          sub: g.own + ' sur ' + plural(g.n, sealed ? 'item' : 'carte', sealed ? 'items' : 'cartes') + ' · ' + (g.T > 0 ? (g.own ? this.eur(coteRound(g.M)) + ' sur ' : '') + this.eur(coteRound(g.T)) : 'sans prix'),
          bar: g.T > 0 ? Math.round(g.M / g.T * 100) + '%' : '0%', dash: Math.max(0.6, len - gap).toFixed(2) + ' 302', off: (-at).toFixed(2) };
        at += len;
        return o;
      };
      const rows = mineG.map(row);
      return { open: true, close: () => this.setState({ svPart: null }), topCls: 'pkm-vp-top' + (r.full ? ' pkm-vr-full' : ''), title: sealed ? 'Tes items scellés' : 'Tes cartes', setName: base.title, pct: r.pct, mine: r.mine, total: r.total, miss: r.miss,
        aria: r.label.replace(' Toucher pour voir le détail.', ''), rows: rows, segs: rows.filter((x, i) => mineG[i].M > 0), hasRows: rows.length > 0, none: rows.length === 0,
        noneText: sealed ? 'Tu n’as pas encore d’item scellé de cette série.' : 'Tu n’as pas encore de carte de cette série.',
        lead: 'De quoi sont faits tes ' + this.eur(r.M > 0 ? coteRound(r.M) : 0), rest: rest.map(g => row(g, -1)), hasRest: rest.length > 0, restTitle: rows.length ? 'Pas encore dans ta collection' : 'Ce que contient la série' };
    };
    const partR = rings.find(r => s.svPart === s.setId + '|' + r.kind);
    return Object.assign({}, base, {
      v2: true,
      dateText: top ? '' : [setDateText(e.date), e.serie ? 'Série ' + e.serie : ''].filter(Boolean).join(' · '),
      setFlag: top ? '' : this.flag(e.lang === 'EN' ? 'EN' : 'FR'), hasDate: !top,
      valueText: rings.length ? '' : base.valueText,
      part: partR ? partOf(partR) : SVP_NONE, hasRing: rings.length > 0, rings: rings, ringsCls: 'pkm-vrs' + (duo ? ' pkm-vrs-duo' : ''), ringDuo: duo, ringSum: this.eur(rings.reduce((t, r) => t + r.t, 0)),
      barCls: 'pkm-sv-bar' + (mine.length && mine.length === all.length ? ' pkm-sv-bar-full' : ''), hasProg: true, progText: mine.length + ' / ' + plural(all.length, 'carte possédée', 'cartes possédées'), pct: pct + ' %', progW: pct + '%',
      progLabel: mine.length + ' cartes possédées sur ' + all.length + ', ' + pct + ' pour cent',
      tabs: SV_TABS.map(([k, label]) => Object.assign({ label: label + ' (' + (k === 'items' ? items.length + others.length : all.length) + ')', on: tab === k,
        pick: () => this.setState({ setFilter: k, svMenu: null }) }, this.chip(tab === k))),
      hasTabs: !top, onCards: tab === 'cards', onItems: tab === 'items',
      items: tab === 'items' ? itemsS.map(itemTile) : [], itemsEmpty: tab === 'items' && !itemsS.length && !othersS.length,
      hasOthers: tab === 'items' && othersS.length > 0, others: tab === 'items' ? othersS.slice(0, othMax).map(itemTile) : [],
      othersTitle: 'Autres items de la série ' + (e && e.serie || ''),
      othersNote: plural(othersS.length, 'produit', 'produits') + ' de la série, sans extension précise',
      itemsCount: itemsS.length ? plural(itemsS.length, 'produit', 'produits') + (ownI ? (itemsS.length > 1 ? ' possédés' : ' possédé') : ' · du plus récent au plus ancien') : '',
      // Par tranches de 24 (2026-12-29) : jusqu'à 180 produits pour une série.
      hasOthersMore: tab === 'items' && othersS.length > othMax, othersMoreText: 'Afficher plus (' + (othersS.length - othMax) + ')', othersMore: () => this.setState({ svOth: { k: s.setId, n: othMax + 24 } }),
      itemsNote: SEALED.status !== 'ready' ? 'Chargement des produits scellés…' : wordsI.length ? 'Aucun item ne correspond à « ' + qi.trim() + ' ».' : ownI ? 'Tu n’as pas encore d’item de cette extension.' : 'Pas d’items connus pour cette extension.',
      qi: qi, onQI: ev => setHere({ setQI: ev.target.value }), hasQI: qi !== '', clearQI: () => setHere({ setQI: '' }),
      hasItemsBar: tab === 'items' && nItems > 0, itemsLabel: ownI ? 'Possédés' : 'Tous les items', itemsCls: 'pkm-sv-sort' + (ownI ? ' pkm-sv-sort-on' : ''), itemsAria: 'Filtrer les items : ' + (ownI ? 'possédés' : 'tous'),
      menuItems: [[false, 'Tous les items', nItems], [true, 'Possédés', ownN]].map(([k, label, n]) => ({ label: label, n: String(n), on: ownI === k, cls: 'pkm-sv-mi' + (ownI === k ? ' pkm-sv-mi-on' : ''), pick: () => setHere({ setOwnI: k, svMenu: null }) })),
      sizes: SV_SIZES.map(([k, label]) => ({ label: label, on: size[0] === k, cls: 'pkm-sv-size' + (size[0] === k ? ' pkm-sv-size-on' : ''), pick: () => this.setState({ setSize: k }) })),
      q: q, onQ: ev => setHere({ setQ: ev.target.value }),
      // Menu déroulant (2026-12-28, porteur ; avant, chaque appui passait au tri suivant) : cartes à afficher et tri.
      sortLabel: ownOn ? 'Possédées' : 'Tri : ' + sort[1], sortCls: 'pkm-sv-sort' + (ownOn ? ' pkm-sv-sort-on' : ''),
      sortAria: 'Filtrer et trier : ' + (ownOn ? 'cartes possédées' : 'toutes les cartes') + ', par ' + sort[1],
      menuOpen: s.svMenu === s.setId, menuCls: 'pkm-sv-menu pkm-dark' + (s.svMenuUp ? ' pkm-sv-menu-up' : ''),
      // Pas la place sous le bouton (barre du bas) : le menu s'ouvre vers le haut.
      sortNext: ev => { const b = ev && ev.currentTarget && ev.currentTarget.getBoundingClientRect ? ev.currentTarget.getBoundingClientRect() : null;
        this.setState({ svMenu: this.st().svMenu === s.setId ? null : s.setId, svMenuUp: !!b && b.bottom + 310 > innerHeight - 84 && b.top > 320 }); }, menuClose: () => this.setState({ svMenu: null }),
      menuShow: [[false, 'Toutes les cartes', all.length], [true, 'Possédées', mine.length]].map(([k, label, n]) => ({ label: label, n: String(n), on: ownOn === k, cls: 'pkm-sv-mi' + (ownOn === k ? ' pkm-sv-mi-on' : ''), pick: () => setHere({ setOwn: k, svMenu: null }) })),
      menuSort: SV_SORTS.map(z => ({ label: { num: 'Numéro', cote: 'Prix', name: 'Nom' }[z[0]], on: sort === z, cls: 'pkm-sv-mi' + (sort === z ? ' pkm-sv-mi-on' : ''), pick: () => this.setState({ setSort: z[0], svMenu: null }) })),
      rars: [...rarCount.entries()].map(([name, n]) => {
        const on = rarOn.indexOf(name) >= 0, ic = svRar(name, s.setId), v = rarVal(name), twin = rarTwin(name);
        return Object.assign({ glyph: ic.glyph, cls: ic.cls, tag: twin ? ic.tag : '', hasTag: twin && ic.tag !== '', n: '×' + n, val: v, on: on, label: (rarName(name) || 'Sans rareté') + ', ' + plural(n, 'carte', 'cartes') + (v === '—' ? ', sans prix' : ', valeur totale ' + v) + (on ? ', filtre actif' : ''),
          pick: () => setHere({ setRar: on ? rarOn.filter(x => x !== name) : rarOn.concat([name]) }) }, this.chip(on));
      }),
      hasRars: !top && rarCount.size > 0, // 2026-11-15 (porteur) : pas de pastilles de rareté dans « Les plus chères »
      rarsCls: 'pkm-rps' + (rarCount.size > 9 ? ' pkm-rps-st pkm-rps-q' : rarNamed ? ' pkm-rps-st' : ''),
      hasRarClear: rarOn.length > 0 || ownOn, rarClear: () => setHere({ setRar: [], setOwn: false }),
      cols: 'repeat(' + size[2] + ', minmax(0, 1fr))', gridCls: 'pkm-sv-grid pkm-sv-' + size[0],
      // Une rareté choisie : son nom en toutes lettres, pour savoir ce que veut dire le symbole.
      count: plural(shown.length, 'carte', 'cartes') + (ownOn ? (shown.length > 1 ? ' possédées' : ' possédée') : '') + (rarOn.length ? ' · ' + rarOn.map(r => rarName(r) || 'Sans rareté').join(', ') : '') + ' · par ' + sort[1],
      empty: tab === 'cards' && shown.length === 0,
      emptyText: ownOn && !mine.length ? 'Tu n’as pas encore de carte de cette extension.' : words.length || rarOn.length ? 'Aucune carte ne correspond.' : 'Aucune carte.',
      cards: shown.map((p, i) => {
        const k = this.cote(p), n = qty(p), ic = svRar(p.rarity, p.set, p.numShort.split('/')[0]), setName = top ? (setOf(p.set) || [])[0] || '' : '';
        return {
          // Visuels affichés d'un coup (2026-11-01, porteur : 5,6 s d'attente) : en Petit et Moyen, la vignette TCGdex
          // (low.webp, 245 px, ~15 Ko) au lieu du grand visuel (600 px, ~100 Ko) que les écrans très fins choisissaient ;
          // le grand visuel reste pour « Grand » (2 par ligne), la fiche et le zoom. Les 12 premières cartes passent en tête.
          img: p.img, srcset: big ? p.srcset : '', sizes: big ? '(max-width: 520px) 46vw, 180px' : '', loading: i < SV_EAGER ? 'eager' : 'lazy', prio: i < SV_EAGER ? 'high' : 'auto',
          fallback: p.fallback || '', name: p.name,
          num: top ? '#' + (rank.get(p.id) + 1) : /^[RGB]$/.test(p.numShort) && p.set === '30th' ? p.numShort + '/RGB' : p.numShort, hasRar: !ic.none, rarCls: ic.cls, rarGlyph: ic.glyph, owned: n > 0, many: n > 1, qty: '×' + n,
          cls: 'pkm-sv-card' + (n > 0 ? '' : ' pkm-sv-miss'), flag: this.flag(p.lang === 'EN' ? 'EN' : 'FR'),
          cote: k === null ? '—' : this.coteTxt(k), sub: setName,
          label: p.name + ', ' + (top ? setName + ' ' : '') + p.numLabel + (ic.none ? '' : ', ' + rarName(p.rarity)) + (k !== null ? ', cote ' + this.eur(k) : ', sans prix') + (n ? ', ' + n + ' dans ta collection' : ', pas encore dans ta collection'),
          // Un appui ouvre la fiche en panneau, la même que dans « Mon classeur » (2026-11-01, porteur) ; le cœur (favori)
          // est retiré, seul le « + » reste pour l'ajout immédiat.
          open: () => this.fiOpen(p.id),
          // Cœur « Je la cherche » (2026-12-04, porteur) : la carte suivie se voit tout de suite.
          // 2026-12-27 (porteur) : le cœur est un raccourci, même fonction et même animation que « Je la cherche » dans la
          // fiche (vtWant), aux mêmes conditions : connecté, carte pas encore dans le classeur (ou déjà suivie, pour la retirer).
          wanted: VIT_ON && wants.has(p.id), hasHeart: vtOnline() && (n === 0 || wants.has(p.id)), heart: () => this.vtWant(p.id),
          heartCls: 'pkm-sv-heart' + (wants.has(p.id) ? ' pkm-sv-heart-on' : ''),
          heartLabel: wants.has(p.id) ? 'Retirer ' + p.name + ' de « Je cherche »' : 'Je la cherche : ajouter ' + p.name + ' à mes favoris',
          addLabel: 'Ajouter un exemplaire de ' + p.name + ' à ma collection' + (k !== null ? ', au prix de sa cote, ' + this.eur(k) : ''), add: () => this.svQuickAdd(p)
        };
      })
    });
  };
  const svBaseRender = svProto.renderVals;
  svProto.renderVals = function () {
    const r = svBaseRender.call(this);
    r.svp = r.ui && r.ui.isSet && r.cset && r.cset.part || SVP_NONE;
    return r;
  };
