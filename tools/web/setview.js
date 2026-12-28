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
  const SV_SIZES = [['s', 'Petit', 4], ['m', 'Moyen', 3], ['l', 'Grand', 2]];
  const SV_EAGER = 12;
  const SV_SORTS = [['num', 'numéro'], ['cote', 'prix'], ['name', 'nom']];
  const SV_TABS = [['cards', 'Cartes'], ['items', 'Items']];
  const SV_EMPTY = { v2: false, dateText: '', setFlag: '', hasDate: false, progLabel: '', sortAria: '', hasRing: false, ringLabel: '', ringCls: 'pkm-vr', ringPct: '', ringDash: '0 302', ringTotal: '', ringMine: '', ringMiss: '', ringTitle: '', hasProg: false, progText: '', pct: '', progW: '0%', tabs: [], hasTabs: false, onCards: true, onItems: false, items: [], itemsEmpty: false, itemsCount: '', sizes: [], q: '', onQ: null,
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
    const tab = !top && s.setFilter === 'items' ? 'items' : 'cards';
    const size = SV_SIZES.find(z => z[0] === s.setSize) || SV_SIZES[1];
    const big = size[0] === 'l';
    const sort = SV_SORTS.find(z => z[0] === s.setSort) || (top ? SV_SORTS[1] : SV_SORTS[0]);
    const setHere = patch => this.setState(Object.assign({ setKey: s.setId }, here ? {} : { setQ: '', setRar: [] }, patch));
    // Raretés de l'extension, dans l'ordre où elles apparaissent (des communes aux plus rares).
    // Avec la valeur totale de chaque rareté (2026-12-27, porteur) : somme des cotes affichées sous les cartes.
    const rarCount = new Map(), rarSum = new Map();
    all.forEach(p => { const r = p.rarity || '', k = this.cote(p); rarCount.set(r, (rarCount.get(r) || 0) + 1); if (k !== null) rarSum.set(r, (rarSum.get(r) || 0) + k); });
    const rarTwin = name => { const k = svRar(name, s.setId).k; return [...rarCount.keys()].some(x => x !== name && svRar(x, s.setId).k === k); };
    const rarNamed = [...rarCount.keys()].some(r => rarTwin(r) && svRar(r, s.setId).tag);
    const rarVal = r => (rarSum.has(r) ? this.eur(coteRound(rarSum.get(r))) : '—');
    const words = fold(q).split(/\s+/).filter(Boolean);
    const match = p => !words.length || words.every(w => fold([p.name, p.num, p.numShort].join(' ')).indexOf(w) >= 0);
    const shown = all.filter(p => match(p) && (!rarOn.length || rarOn.indexOf(p.rarity || '') >= 0));
    const order = { num: (a, b) => rank.get(a.id) - rank.get(b.id), cote: (a, b) => (this.cote(b) || 0) - (this.cote(a) || 0) || rank.get(a.id) - rank.get(b.id),
      name: (a, b) => String(a.name).localeCompare(String(b.name), 'fr') || rank.get(a.id) - rank.get(b.id) }[sort[0]];
    shown.sort(order);
    // Anneau de la valeur (2026-12-28, porteur : « un truc plus visuel sur la valeur totale en euro de la série et ce que
    // toi tu as ») : un exemplaire de chaque carte, à la cote affichée dessous ; les doublons ne remplissent pas l'anneau.
    const sumOf = l => l.reduce((t, p) => t + (this.cote(p) || 0), 0), valAll = sumOf(all), valMine = sumOf(mine);
    const ringT = coteRound(valAll), ringM = valMine > 0 ? coteRound(valMine) : 0, ringLeft = Math.max(0, valAll - valMine), ringL = ringLeft > 0.005 ? coteRound(ringLeft) : 0;
    const ratio = valAll > 0 ? valMine / valAll : 0, full = all.length > 0 && mine.length === all.length;
    const ringP = full ? '100 %' : ratio > 0 && ratio < 0.01 ? '< 1 %' : Math.min(99, Math.floor(ratio * 100)) + ' %';
    const pct = all.length ? Math.round(mine.length / all.length * 100) : 0;
    // Les 3 cartes les plus chères de l'extension (2026-11-19, porteur : propositions de la frise du calendrier JCC),
    // en tête de l'onglet « Cartes » ; un appui ouvre leur fiche.
    // Items de l'extension : produits scellés rattachés à cette extension (setId), le plus récent d'abord.
    const items = top || SEALED.status !== 'ready' ? [] : SEALED.list().filter(p => p.setId === e.id).sort((a, b) => (relKey(a) < relKey(b) ? 1 : relKey(a) > relKey(b) ? -1 : 0));
    // Autres items de la série (2026-11-15, porteur : « tous les items par série et par extension ») : produits sans
    // extension précise (coffrets, boîtes, decks, calendriers…) sortis pendant la série de l'extension (de la première
    // sortie de la série à celle de la série suivante).
    const serStart = {};
    TCG.setList.forEach(z => { if (z.serie && z.date && (!serStart[z.serie] || z.date < serStart[z.serie])) serStart[z.serie] = z.date; });
    const serieAt = d => Object.keys(serStart).filter(k => serStart[k] <= d).sort((a, b) => (serStart[a] < serStart[b] ? 1 : -1))[0] || '';
    const others = top || !e.serie || SEALED.status !== 'ready' ? [] : SEALED.list().filter(p => !p.setId && serieAt(relKey(p)) === e.serie)
      .sort((a, b) => (relKey(a) < relKey(b) ? 1 : relKey(a) > relKey(b) ? -1 : 0));
    const plural = (n, one, many) => n + ' ' + (n > 1 ? many : one);
    return Object.assign({}, base, {
      v2: true,
      dateText: top ? '' : [setDateText(e.date), e.serie ? 'Série ' + e.serie : ''].filter(Boolean).join(' · '),
      setFlag: top ? '' : this.flag(e.lang === 'EN' ? 'EN' : 'FR'), hasDate: !top,
      valueText: valAll > 0 ? '' : base.valueText,
      hasRing: valAll > 0, ringPct: ringP, ringCls: 'pkm-vr' + (full ? ' pkm-vr-full' : ''),
      ringDash: (ratio > 0 ? Math.max(3, ratio * 301.6).toFixed(1) : '0') + ' 302',
      ringTitle: top ? 'Valeur des ' + all.length + ' cartes' : 'Valeur de la série', ringTotal: this.eur(ringT), ringMine: this.eur(ringM), ringMiss: this.eur(ringL),
      ringLabel: 'Valeur totale : ' + this.eur(ringT) + '. Tu as ' + this.eur(ringM) + ', soit ' + ringP.replace('< 1', 'moins de 1') + '. Il te manque ' + this.eur(ringL) + '.',
      hasProg: true, progText: mine.length + ' / ' + plural(all.length, 'carte possédée', 'cartes possédées'), pct: pct + ' %', progW: pct + '%',
      progLabel: mine.length + ' cartes possédées sur ' + all.length + ', ' + pct + ' pour cent',
      tabs: SV_TABS.map(([k, label]) => Object.assign({ label: label + ' (' + (k === 'items' ? items.length + others.length : all.length) + ')', on: tab === k,
        pick: () => this.setState({ setFilter: k }) }, this.chip(tab === k))),
      hasTabs: !top, onCards: tab === 'cards', onItems: tab === 'items',
      items: tab === 'items' ? items.map(p => this.slTile(p, c)) : [], itemsEmpty: tab === 'items' && !items.length && !others.length,
      hasOthers: tab === 'items' && others.length > 0, others: tab === 'items' ? others.map(p => this.slTile(p, c)) : [],
      othersTitle: 'Autres items de la série ' + (e && e.serie || ''),
      othersNote: plural(others.length, 'produit', 'produits') + ' de la série, sans extension précise',
      itemsCount: items.length ? plural(items.length, 'produit', 'produits') + ' · du plus récent au plus ancien' : '',
      itemsNote: SEALED.status === 'ready' ? 'Pas d’items sortis pour cette extension.' : 'Chargement des produits scellés…',
      sizes: SV_SIZES.map(([k, label]) => ({ label: label, on: size[0] === k, cls: 'pkm-sv-size' + (size[0] === k ? ' pkm-sv-size-on' : ''), pick: () => this.setState({ setSize: k }) })),
      q: q, onQ: ev => setHere({ setQ: ev.target.value }),
      sortLabel: 'Tri : ' + sort[1], sortAria: 'Trier les cartes, actuellement par ' + sort[1] + '. Toucher pour changer',
      sortNext: () => this.setState({ setSort: SV_SORTS[(SV_SORTS.indexOf(sort) + 1) % SV_SORTS.length][0] }),
      rars: [...rarCount.entries()].map(([name, n]) => {
        const on = rarOn.indexOf(name) >= 0, ic = svRar(name, s.setId), v = rarVal(name), twin = rarTwin(name);
        return Object.assign({ glyph: ic.glyph, cls: ic.cls, tag: twin ? ic.tag : '', hasTag: twin && ic.tag !== '', n: '×' + n, val: v, on: on, label: (name || 'Sans rareté') + ', ' + plural(n, 'carte', 'cartes') + (v === '—' ? ', sans prix' : ', valeur totale ' + v) + (on ? ', filtre actif' : ''),
          pick: () => setHere({ setRar: on ? rarOn.filter(x => x !== name) : rarOn.concat([name]) }) }, this.chip(on));
      }),
      hasRars: !top && rarCount.size > 0, // 2026-11-15 (porteur) : pas de pastilles de rareté dans « Les plus chères »
      rarsCls: 'pkm-rps' + (rarCount.size > 9 ? ' pkm-rps-st pkm-rps-q' : rarNamed ? ' pkm-rps-st' : ''),
      hasRarClear: rarOn.length > 0, rarClear: () => setHere({ setRar: [] }),
      cols: 'repeat(' + size[2] + ', minmax(0, 1fr))', gridCls: 'pkm-sv-grid pkm-sv-' + size[0],
      // Une rareté choisie : son nom en toutes lettres, pour savoir ce que veut dire le symbole.
      count: plural(shown.length, 'carte', 'cartes') + (rarOn.length ? ' · ' + rarOn.map(r => r || 'Sans rareté').join(', ') : '') + ' · par ' + sort[1],
      empty: tab === 'cards' && shown.length === 0,
      emptyText: words.length || rarOn.length ? 'Aucune carte ne correspond.' : 'Aucune carte.',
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
          label: p.name + ', ' + (top ? setName + ' ' : '') + p.numLabel + (ic.none ? '' : ', ' + p.rarity) + (k !== null ? ', cote ' + this.eur(k) : ', sans prix') + (n ? ', ' + n + ' dans ta collection' : ', pas encore dans ta collection'),
          // Un appui ouvre la fiche en panneau, la même que dans « Mon classeur » (2026-11-01, porteur) ; le cœur (favori)
          // est retiré, seul le « + » reste pour l'ajout immédiat.
          open: () => this.fiOpen(p.id),
          // Cœur « Je la cherche » (2026-12-04, porteur) : la carte suivie se voit tout de suite.
          // 2026-12-27 (porteur) : le cœur est un raccourci, même fonction et même animation que « Je la cherche » dans la
          // fiche (vtWant), aux mêmes conditions : connecté, carte pas encore dans le classeur (ou déjà suivie, pour la retirer).
          wanted: wants.has(p.id), hasHeart: vtOnline() && (n === 0 || wants.has(p.id)), heart: () => this.vtWant(p.id),
          heartCls: 'pkm-sv-heart' + (wants.has(p.id) ? ' pkm-sv-heart-on' : ''),
          heartLabel: wants.has(p.id) ? 'Retirer ' + p.name + ' de « Je cherche »' : 'Je la cherche : ajouter ' + p.name + ' à mes favoris',
          addLabel: 'Ajouter un exemplaire de ' + p.name + ' à ma collection' + (k !== null ? ', au prix de sa cote, ' + this.eur(k) : ''), add: () => this.svQuickAdd(p)
        };
      })
    });
  };
