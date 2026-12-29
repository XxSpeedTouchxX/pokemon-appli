  // ——— Produits scellés : catalogue réel, vraies photos ———
  // web/data/sealed.json (GitHub Actions, chaque jour) : produits sortis en France depuis l'automne 2025 ou
  // annoncés (galerie officielle Pokémon France), et tous ceux des séries d'avant, du Set de Base à Épée et Bouclier
  // (2026-12-29, porteur ; tools/sealed/archive.py, presque tous sans visuel officiel), avec la cote Cardmarket du jour (guide des prix public).
  // Visuels officiels dans web/img/products/ ; sans visuel (displays…), logo de l'extension sur son fond.
  // - Marché : recherche dans le scellé, prochains produits dans « Sorties », écran « Produits scellés ».
  // - Produits de la démo (p1…m4) : vraie photo et vrai prix quand le produit est au catalogue.
  // - Un produit ouvert ou ajouté rejoint le catalogue de l'app (état « extra », identifiant « sp-… »).
  const SEALED = { status: 'loading', doc: null, F: null, rows: [], byId: {}, items: {} };
  const SP = 'sp-';
  const TYPE_LABEL = { ETB: 'Coffret Dresseur d’élite', UPC: 'Collection Ultra-Premium', DSP: 'Display', BDL: 'Lot de boosters',
    TIN: 'Boîte', BST: 'Booster', DCK: 'Deck', CFT: 'Coffret', BLI: 'Blister' };
  // Fond (setArt de la maquette) et logo de démo des extensions connues de la maquette.
  const SET_ART = { me05: 'nuit', me04: 'chaos', '30th': 'anniv', me01: 'megaEvo', me06: 'delta' };
  const SET_NAMES = { me06: 'Règne Delta' };
  // Photo de démo gardée si le visuel officiel manque.
  const DEMO_PHOTOS = { p2: 'img/products/etb-30e-anniversaire.webp' };
  const TODAY = realToday(); // sorties « à venir » d'après la date réelle

  SEALED.load = function (doc) {
    const F = {};
    doc.fields.forEach((k, i) => { F[k] = i; });
    SEALED.doc = doc; SEALED.F = F; SEALED.items = {}; SEALED.byId = {}; SEALED.sorted = null;
    SEALED.rows = doc.products.map(r => ({ r: r, hay: fold([r[F.name], TYPE_LABEL[r[F.type]] || '', r[F.type], setLabel(r[F.set])].join(' ')) }));
    SEALED.rows.forEach(x => { SEALED.byId[SP + x.r[F.id]] = x; });
    SEALED.status = 'ready';
  };
  function setLabel(set) {
    if (!set) return '';
    if (SET_NAMES[set]) return SET_NAMES[set];
    return TCG.doc && TCG.doc.sets[set] ? TCG.doc.sets[set][0] : '';
  }
  // Produit du catalogue scellé au format des articles de la maquette (mêmes champs de prix).
  function sealedItem(id, r, F) {
    const set = r[F.set] || '', setName = setLabel(set), code = r[F.type], rel = r[F.release] || '';
    const tset = TCG.doc && TCG.doc.sets[set], logo = tset ? setLogo(set, tset[3]) : SET_ART[set] ? IMG[SET_ART[set]] : '';
    const upcoming = rel > TODAY, trend = r[F.trend], low = r[F.low];
    // Extension jamais sortie en français (Gym Heroes, Skyridge…) : produit en anglais.
    const lang = tset && String(tset[5]).toLowerCase() === 'en' ? 'EN' : 'FR';
    let seed = 0;
    for (let i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) % 9973;
    return {
      id: id, real: true, type: 'sealed', code: code, name: r[F.name], rarity: '', ur: false,
      sub: [TYPE_LABEL[code] || 'Produit scellé', setName].filter(Boolean).join(' · ') + ' · ' + lang,
      img: '', logo: logo, set: SET_ART[set] || set, setId: set, setName: setName, serie: r[F.serie] || (tset ? tset[1] : ''), lang: lang, grade: null,
      // Avant la sortie, pas de cote : le prix Cardmarket des précommandes est affiché comme prix demandé.
      cm: upcoming ? null : trend, low: upcoming ? (low || trend) : low, avg30: upcoming ? null : r[F.avg30], avg7: upcoming || F.avg7 === undefined ? null : r[F.avg7], ebay: null, tcp: null, seed: seed,
      release: upcoming ? rel : null, released: rel, releaseText: r[F.releaseText] || '', year: r[F.year],
      // Sans visuel enregistré : visuel officiel affiché directement depuis le site de Pokémon (imgUrl, 2026-11-15 ;
      // si lui aussi manque, le logo de l'extension, comme avant).
      photo: r[F.photo] ? 'img/products/' + r[F.id] + '.webp' : (F.imgUrl !== undefined && /^https:\/\/(d1i787aglh9bmb\.cloudfront\.net|www\.pokemon\.com\/static-assets)\//.test(r[F.imgUrl] || '') ? r[F.imgUrl] : ''), variants: r[F.variants] || 0,
      // Page Sorties (absents des fichiers plus anciens) : ASIN Amazon, prix de lancement constaté, recherche, sources.
      amazon: r[F.amazon] || '', msrp: r[F.msrp] || null, msrpSource: r[F.msrpSource] || '', q: r[F.q] || '', dateSource: r[F.dateSource] || '',
      // Tendance archivée chaque jour (sealed.json : « days » en en-tête, « hist » alignée) : tendance sur l'accueil.
      hist: Array.isArray(r[F.hist]) ? r[F.hist] : null
    };
  }
  SEALED.item = function (id) {
    if (SEALED.items[id]) return SEALED.items[id];
    const x = SEALED.byId[id], sv = TCG.saved[id];
    let p = null;
    if (x) p = sealedItem(id, x.r, SEALED.F);
    else if (sv && sv.s && sv.f) { const F = {}; sv.f.forEach((k, i) => { F[k] = i; }); p = sealedItem(id, sv.s, F); }
    if (p && x) SEALED.items[id] = p;
    return p;
  };
  // Les identifiants « sp-… » passent par le catalogue scellé (affichage et enregistrement sur l'appareil).
  const tcgItem = TCG.item, tcgRaw = TCG.raw, tcgLoad = TCG.load;
  TCG.item = function (id) { return String(id).indexOf(SP) === 0 ? SEALED.item(id) : tcgItem(id); };
  TCG.raw = function (id) {
    if (String(id).indexOf(SP) !== 0) return tcgRaw(id);
    const x = SEALED.byId[id];
    return x ? { s: x.r, f: SEALED.doc.fields } : (TCG.saved[id] && TCG.saved[id].s ? TCG.saved[id] : null);
  };
  TCG.load = function (doc) { tcgLoad(doc); SEALED.items = {}; SEALED.sorted = null; }; // logos des extensions désormais connus
  // Produits triés : à venir d'abord, puis du plus récent au plus ancien.
  const relKey = p => p.released || (p.releaseText ? String(p.year) + '-12-31' : String(p.year) + '-06-30');
  // Près de 2 000 produits (2026-12-29) : liste triée une seule fois, copie à chaque appel.
  SEALED.list = function () { return (SEALED.sorted = SEALED.sorted || SEALED.rows.map(x => SEALED.item(SP + x.r[SEALED.F.id])).sort((a, b) => (relKey(a) < relKey(b) ? 1 : relKey(a) > relKey(b) ? -1 : 0))).slice(); };
  SEALED.search = function (q) {
    const words = fold(q).split(/\s+/).filter(Boolean);
    return words.length ? SEALED.rows.filter(x => words.every(w => x.hay.indexOf(w) >= 0)).map(x => SEALED.item(SP + x.r[SEALED.F.id])) : [];
  };
  // Plaque dessinée, dernier repli sans photo ni logo : nom de l'extension (sinon du produit) en blanc, sur fond
  // transparent. Elle prend la place du logo, sur le fond de l'extension, avec le symbole et le code du produit.
  const PLAQUES = {};
  function plaque(p) {
    const text = p.setName || p.name || 'Produit scellé';
    if (PLAQUES[text]) return PLAQUES[text];
    const lines = [];
    String(text).split(/\s+/).filter(Boolean).forEach(w => {
      const cur = lines[lines.length - 1];
      if (cur !== undefined && (cur + ' ' + w).length <= 16) lines[lines.length - 1] = cur + ' ' + w; else lines.push(w);
    });
    if (lines.length > 3) { lines.length = 3; lines[2] += '…'; }
    const longest = Math.max.apply(null, lines.map(l => l.length));
    const size = Math.min([38, 30, 24][lines.length - 1], 224 / (longest * 0.62)), dy = size * 1.15, y0 = 60 - (lines.length - 1) * dy / 2 + size * 0.36;
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120" font-family="Helvetica, Arial, sans-serif">'
      + lines.map((l, i) => '<text x="120" y="' + (y0 + i * dy).toFixed(1) + '" text-anchor="middle" font-size="' + size.toFixed(1)
        + '" font-weight="800" fill="#FFFFFF" stroke="#000000" stroke-opacity="0.3" stroke-width="3" paint-order="stroke">' + esc(l) + '</text>').join('')
      + '</svg>';
    return (PLAQUES[text] = 'data:image/svg+xml,' + encodeURIComponent(svg));
  }
  SEALED.plaque = plaque;

  // Démo : vraie photo et vrai prix des produits de la maquette présents au catalogue.
  const baseSealedCatalog = proto.catalog;
  proto.catalog = function () {
    const list = baseSealedCatalog.call(this), demo = SEALED.doc ? SEALED.doc.demo || {} : {};
    list.forEach(p => {
      if (p.type !== 'sealed' || p.real) return;
      const real = demo[p.id] ? SEALED.item(SP + demo[p.id]) : null;
      if (real) {
        p.realId = real.id;
        if (real.photo) p.photo = real.photo;
        if (real.release) { p.cm = null; p.low = real.low; } // à venir : précommandes seulement
        else {
          if (p.release) p.release = null; // sorti pour de vrai : plus « à venir » dans la démo
          if (typeof real.cm === 'number') { p.cm = real.cm; p.low = real.low; p.avg30 = real.avg30 || p.avg30; p.ebay = null; }
        }
      }
      if (!p.photo && DEMO_PHOTOS[p.id]) p.photo = DEMO_PHOTOS[p.id];
    });
    return list;
  };
  // Pas d'historique inventé pour les produits réels : la courbe viendra de l'archive quotidienne.
  const baseSealedHistory = proto.history;
  proto.history = function (p) { return p.real ? null : baseSealedHistory.call(this, p); };
  // Visuel d'un produit : sa photo ; sinon (ou si elle ne charge pas) le logo de l'extension sur son fond ; sinon
  // la plaque dessinée.
  const baseSealedLook = proto.look;
  proto.look = function (p) {
    const l = baseSealedLook.call(this, p);
    if (p.type !== 'sealed') return Object.assign(l, { photo: '', hasPhoto: false, sealedArt: false });
    const photo = p.photo && !BROKEN.has(p.photo) ? p.photo : '';
    // Sans photo officielle : forme du produit dessinée (booster, display, coffret…, tools/brand/sealed), logo dessus.
    if (!photo && TYPE_LABEL[p.code]) l.bg = 'url(img/sealed/' + p.code.toLowerCase() + '.svg) center / contain no-repeat, ' + (l.bg || '#16213A');
    return Object.assign(l, { photo: photo, hasPhoto: !!photo, sealedArt: !photo, logo: l.logo && !BROKEN.has(l.logo) ? l.logo : plaque(p) });
  };
  const baseSealedParent = proto.parentOf;
  proto.parentOf = function (sc) { return sc === 'sealed' ? 'market' : baseSealedParent.call(this, sc); };
  const baseSealedSt = proto.st;
  proto.st = function () {
    const d = baseSealedSt.call(this), pr = this.props || {};
    if (!(this.state && this.state.screen) && pr.start === 'sealed') d.screen = 'sealed';
    if (d.sfilter === undefined) d.sfilter = 'all';
    if (d.smode !== 'serie') d.smode = 'type';
    return d;
  };
  proto.openSealedList = function () { this.push('sealed', { sfilter: 'all', sset: null }); };
  // Retour depuis une extension du scellé (2026-10-22, demande du porteur) : on revient à la liste des séries, pas à
  // l'écran d'avant le catalogue.
  const baseSealedPop = proto.pop;
  proto.pop = function () {
    const s = this.st();
    if (s.screen === 'sealed' && s.smode === 'serie' && s.sset !== undefined && s.sset !== null) { this.setState({ sset: null, sfilter: 'all' }); return; }
    return baseSealedPop.call(this);
  };
  const pricesDay = () => (SEALED.doc && /^\d{4}-\d{2}-\d{2}/.test(SEALED.doc.prices || '') ? SEALED.doc.prices.slice(0, 10) : '');

  // Fiche d'un produit : photo agrandissable, sources de prix du jour, pas de courbe inventée.
  const baseSealedItem = proto.vItem;
  proto.vItem = function (x) {
    const it = baseSealedItem.call(this, x), p = x.P[x.s.itemId] || x.cat[0];
    if (it.hasPhoto) {
      it.zoomImg = it.photo;
      it.fallbackHi = '';
      it.zoomLabel = 'Agrandir la photo : ' + p.name;
      it.zoomCredit = 'Visuel officiel du produit · galerie Pokémon';
      it.zoomVersion = '';
    }
    const real = p.real ? p : (p.realId ? SEALED.item(p.realId) : null);
    if (real) {
      const day = pricesDay() ? ' du ' + this.d2(pricesDay()) : '';
      it.sources.forEach(so => { so.sub = so.sub.replace(' · fichier public du 03/10', ' · guide des prix public' + day).replace(' · annonces du 03/10', ' · guide des prix' + day); });
      const notes = [];
      if (real.variants > 1) notes.push('Plusieurs versions de ce produit : la cote est la médiane des ' + real.variants + ' versions vendues sur Cardmarket.');
      if (!real.variants) notes.push('Pas encore de prix Cardmarket pour ce produit.');
      if (!real.photo) notes.push('Pas de visuel officiel pour ce produit : dessin de Dropicards au logo de l’extension.');
      if (!real.release && real.releaseText) notes.push('Sortie : ' + real.releaseText + ' (galerie officielle Pokémon France).');
      if (p.real) {
        if (it.hasCote) it.change = 'Courbe après quelques jours d’archivage';
        it.imgNote = notes.join(' ');
        it.hasImgNote = it.imgNote !== '';
      }
    }
    return it;
  };

  // Marché : produits scellés trouvés en tête de la recherche, prochaines sorties, entrée « Produits scellés ».
  const baseSealedMarket = proto.vMarket;
  proto.vMarket = function (x) {
    const r = baseSealedMarket.call(this, x), s = x.s, q = String(s.mq || '').trim();
    r.sealedBrowse = { show: false, fan: [], sub: '', open: null };
    if (SEALED.status !== 'ready') return r;
    const row = (p, i) => {
      const k = this.cote(p), st = x.c.stock[p.id];
      return Object.assign(this.look(p), {
        name: p.name, sub: p.sub, border: x.line(i), owned: !!(st && st.qty > 0),
        cote: k !== null ? this.eur(k) : (typeof p.low === 'number' ? '~' + this.eur(p.low) : '—'), coteLabel: k !== null ? 'cote PKM' : (typeof p.low === 'number' ? 'demandé' : 'sans prix'),
        right: p.release ? 'Sortie le ' + this.d2(p.release) : (k !== null ? 'cote PKM' : 'prix à venir'), rightColor: p.release ? 'var(--pkm-orange)' : 'var(--pkm-t3)',
        open: () => this.openTcg(p.id)
      });
    };
    // Produits de la démo rattachés au catalogue (déjà listés sous leur nom de démo) ; produits ouverts ou
    // ajoutés (déjà dans les « Sorties » de la maquette s'ils sont à venir).
    const mapped = new Set(x.cat.filter(p => p.realId).map(p => p.realId));
    const inCat = new Set(x.cat.filter(p => p.real).map(p => p.id));
    if (!q) {
      // Éventail : trois produits avec photo ; une photo qui ne charge pas laisse place au logo, sur le fond de l'extension.
      const all = SEALED.list(), photos = all.filter(p => p.photo).slice(0, 3);
      r.sealedBrowse = {
        show: true, open: () => this.openSealedList(),
        sub: all.length + ' produits · cote Cardmarket',
        fan: photos.map((p, i) => {
          const l = this.look(p);
          return { photo: l.hasPhoto ? l.photo : l.logo, bg: l.hasPhoto ? 'var(--pkm-photo-mat)' : l.bg, top: ['10px', '4px', '10px'][i], left: ['0px', '16px', '32px'][i], rot: ['-9deg', '0deg', '9deg'][i] };
        })
      };
    }
    if (s.mfilter === 'soon') {
      const soon = SEALED.list().filter(p => p.release && !mapped.has(p.id) && !inCat.has(p.id)).sort((a, b) => (a.release < b.release ? -1 : 1));
      r.list = r.list.concat(soon.map((p, i) => row(p, r.list.length + i)));
      r.empty = r.list.length === 0;
      return r;
    }
    if (q.length < 2) return r;
    const hits = SEALED.search(q).filter(p => !mapped.has(p.id));
    if (hits.length) {
      // Un nom de Pokémon trouve aussi des dizaines de vieux coffrets (2026-12-29) : 4 produits d'abord, puis les cartes,
      // puis les autres produits ; tous d'abord si la recherche nomme un produit (display, coffret, deck…).
      const cut = SL_WORDS.test(fold(q)) || !r.list.length ? hits.length : 4, rows = hits.map((p, i) => row(p, i));
      r.list = rows.slice(0, cut).concat(r.list, rows.slice(cut)).map((l, i) => Object.assign(l, { border: x.line(i) }));
      r.empty = false;
      r.count = hits.length + (hits.length > 1 ? ' produits scellés · ' : ' produit scellé · ') + r.count;
      if (typeof r.total === 'number') r.total += hits.length;
    }
    return r;
  };

  // « Toutes les cartes » : le scellé en tête.
  const baseSealedSets = proto.vSets;
  proto.vSets = function (s) {
    const res = baseSealedSets.call(this, s);
    if (SEALED.status !== 'ready' || (s.eq && s.eq.trim())) return res;
    const all = SEALED.list(), top = all.find(p => p.photo), first = top && !BROKEN.has(top.photo) ? top : null;
    res.groups = [{
      name: 'Produits scellés', hasNote: false, note: '',
      sets: [{
        name: 'Produits scellés', sub: all.length + ' produits, du Set de Base à aujourd’hui', logo: first ? first.photo : '', hasLogo: !!first, noLogo: !first,
        code: 'SCELLÉ', owned: false, ownedText: '', border: 'none', label: 'Produits scellés, ' + all.length + ' produits', open: () => this.openSealedList()
      }]
    }].concat(res.groups);
    return res;
  };

  // Écran « Produits scellés » (refait le 2026-10-21, vidéo du porteur) : « Par type » ou « Par série ».
  // Par type : Tout, ETB, Display, UPC, Boosters, Pokébox (coffrets), Mini tin (boîtes), Bundle (lots de boosters) ;
  // les decks ne sont que dans « Tout ». Par série : séries et extensions avec leur logo et leur nombre de produits ;
  // une extension ouvre ses produits, filtrables par type. Grille de 3 : photo, nom, prix Cardmarket, « + Ajouter »
  // (formulaire d'ajout : quantité, prix, date) et « Détails » (fiche avec prix du marché et historique, fiche.js).
  // « Autres items » (2026-10-22, demande du porteur ; « Pokébox » avant) : tout ce qui n'est pas dans les autres types
  // (Pokébox, coffrets, collections, classeurs, decks…).
  const SL_TYPES = [['all', 'Tout'], ['ETB', 'ETB'], ['DSP', 'Display'], ['UPC', 'UPC'], ['BST', 'Boosters'], ['TIN', 'Mini tin'], ['BDL', 'Bundle'], ['BLI', 'Blisters'], ['other', 'Autres items']];
  const SL_MAIN = new Set(['ETB', 'DSP', 'UPC', 'BST', 'TIN', 'BDL', 'BLI']);
  const slIs = (p, f) => f === 'all' || (f === 'other' ? !SL_MAIN.has(p.code) : p.code === f);
  // Sous-ensembles sans produit à eux (2026-12-29, porteur : « toutes les extensions où il y a 0 item ») : leurs cartes
  // sortent des boosters d'une autre extension, dont ils montrent les items. Un kit du dresseur
  // réunit deux decks : le même produit pour les deux.
  const SL_SAME = { exu: ['ex10'], rc: ['bw11'], sma: ['sm115'], 'swsh4.5sv': ['swsh4.5'], cel25cc: ['cel25'], swsh9tg: ['swsh9'], swsh10tg: ['swsh10'],
    swsh11tg: ['swsh11'], swsh12tg: ['swsh12'], 'swsh12.5gg': ['swsh12.5'], '30th-c': ['30th'], '2018sm-fr': ['2018sm'], '2019sm-fr': ['2019sm'], sve: ['sv01'], mee: ['me01'],
    'tk-ex-latio': ['tk-ex-latia'], 'tk-ex-p': ['tk-ex-m'], 'tk-dp-m': ['tk-dp-l'], 'tk-hs-r': ['tk-hs-g'], 'tk-bw-z': ['tk-bw-e'], 'tk-xy-sy': ['tk-xy-n'],
    'tk-xy-w': ['tk-xy-b'], 'tk-xy-latio': ['tk-xy-latia'], 'tk-xy-su': ['tk-xy-p'], 'tk-sm-r': ['tk-sm-l'] };
  const SL_STEP = 60;
  const SL_WORDS = /\b(etb|upc|display|demi|boosters?|coffrets?|boites?|boitier|pokebox|mini|decks?|blisters?|collections?|lots?|kits?|packs?|tins?|bundle|elite|premium|scelles?)\b/;
  const SL_OTHER = 'Autres produits';
  const EMPTY_SEALED = { ready: false, status: '', modes: [], byType: true, bySerie: false, q: '', onQ: null, hasQ: false, clear: null, types: [], showTypes: false,
    groups: [], showSeries: false, hasSet: false, set: {}, count: '', empty: false, showGrid: false, items: [], hasMore: false, moreText: '', more: null, note: '' };
  proto.slAdd = function (id) {
    const ex = this.st().extra || [];
    if (!this.catalog().some(q => q.id === id)) this.setState({ extra: ex.indexOf(id) >= 0 ? ex : ex.concat([id]) });
    this.openSheet('buy', id);
  };
  // Tuile d'un produit scellé (grille de 3) : aussi dans l'onglet « Items » d'une extension (setview.js, 2026-11-14).
  proto.slTile = function (p, c) {
    const l = this.look(p), k = this.cote(p), st = c.stock[p.id], n = st ? st.qty : 0;
    return Object.assign(l, {
      name: p.name, sub: TYPE_LABEL[p.code] || 'Produit scellé', flag: this.flag(p.lang === 'EN' ? 'EN' : 'FR'),
      price: k !== null ? this.eur(k) : (typeof p.low === 'number' ? '~' + this.eur(p.low) : p.release ? 'Prix à venir' : 'Sans prix'),
      owned: n > 0, qty: '×' + n, soon: !!p.release, canAdd: !p.release, soonText: p.release ? 'Sortie le ' + this.d2(p.release) : '',
      label: p.name + (k !== null ? ', cote ' + this.eur(k) : '') + (n ? ', ' + n + ' dans ta collection' : ''),
      add: () => this.slAdd(p.id), addLabel: 'Ajouter ' + p.name + ' à mes produits scellés',
      details: () => this.fiOpen(p.id), detailsLabel: 'Détails de ' + p.name
    }, slLaunchOf(this, p));
  };
  // Prix de sortie en France et évolution jusqu'à la cote du jour (2026-11-19, porteur : frise du calendrier JCC ;
  // calLaunch, coin.js). Rien sans prix de sortie sourcé (sealed.json, msrp).
  const slLaunchOf = (inst, p) => {
    const L = inst.calLaunch ? inst.calLaunch(p) : null;
    return L ? { hasLaunch: true, launchText: 'Sortie ' + L.msrpText, launchPct: L.pctText, launchCls: 'pkm-launch ' + (L.up ? 'pkm-launch-up' : 'pkm-launch-down'),
      launchAria: 'Prix de sortie ' + L.msrpText + ', ' + L.pctText + ' depuis la sortie' + (L.source ? ', source ' + L.source : '') } : { hasLaunch: false };
  };
  proto.vSealedList = function (s) {
    if (SEALED.status !== 'ready') return Object.assign({}, EMPTY_SEALED, { status: SEALED.status === 'error' ? 'Catalogue scellé indisponible pour le moment · nouvel essai automatique.' : 'Chargement du catalogue scellé…' });
    const c = this.compute(s), all = SEALED.list(), mode = s.smode === 'serie' ? 'serie' : 'type';
    const f = SL_TYPES.some(d => d[0] === s.sfilter) ? s.sfilter : 'all', q = String(s.sq || '').trim();
    // Produits d'une série sans extension précise (coffrets, Pokébox…, 2026-12-29) : rangés dans leur série, « Autres items ».
    const setOf = p => p.setId || (p.serie ? '~' + p.serie : ''), setName = id => (id[0] === '~' ? 'Autres items' : id ? setLabel(id) || id : SL_OTHER);
    const set = mode === 'serie' && s.sset !== undefined && s.sset !== null && all.some(p => setOf(p) === s.sset) ? s.sset : null;
    const words = fold(q).split(/\s+/).filter(Boolean);
    let shown = all.filter(p => slIs(p, f) && (set === null || setOf(p) === set));
    if (words.length) { const hit = new Set(SEALED.search(q).map(p => p.id)); shown = shown.filter(p => hit.has(p.id)); }
    const logoOf = id => { const t = TCG.doc && TCG.doc.sets[id]; return t ? setLogo(id, t[3]) : (SET_ART[id] ? IMG[SET_ART[id]] : ''); };
    // Séries : extensions du scellé rangées sous leur série (cards.json), la plus récente d'abord.
    const sets = {};
    all.forEach(p => { const k = setOf(p); (sets[k] = sets[k] || []).push(p); });
    const groupsMap = {};
    Object.keys(sets).forEach(k => {
      const t = TCG.doc && TCG.doc.sets[k], serie = k[0] === '~' ? k.slice(1) : k ? (t ? t[1] : 'Méga-Évolution') : SL_OTHER;
      const latest = sets[k].reduce((m, p) => (relKey(p) > m ? relKey(p) : m), '');
      (groupsMap[serie] = groupsMap[serie] || []).push({ k: k, latest: latest });
    });
    const groups = Object.keys(groupsMap).map(name => ({ name: name, list: groupsMap[name].sort((a, b) => (a.latest < b.latest ? 1 : -1)) }))
      .sort((a, b) => (a.name === SL_OTHER) - (b.name === SL_OTHER) || (a.list[0].latest < b.list[0].latest ? 1 : -1))
      .map(g => ({
        name: g.name, count: g.list.reduce((t, e) => t + sets[e.k].length, 0) + ' produits',
        sets: g.list.map(e => {
          const logo = e.k ? logoOf(e.k) : '', n = sets[e.k].length;
          return { name: setName(e.k), logo: logo, hasLogo: !!logo, noLogo: !logo, initials: setName(e.k).slice(0, 2).toUpperCase(),
            count: n + (n > 1 ? ' produits' : ' produit'), label: setName(e.k) + ', ' + n + (n > 1 ? ' produits' : ' produit'),
            pick: () => this.setState({ sset: e.k, sfilter: 'all' }) };
        })
      }));
    const typeDefs = SL_TYPES.filter(d => d[0] === 'all' || all.some(p => slIs(p, d[0]) && (set === null || setOf(p) === set)));
    const tile = p => this.slTile(p, c);
    const showGrid = mode === 'type' || set !== null || words.length > 0;
    const setLogoImg = set !== null && set ? logoOf(set) : '';
    // Grille par tranches de 60 (2026-12-29) : « Tout » compte près de 2 000 produits.
    const gridKey = [mode, f, set, q].join('|'), max = s.slMore && s.slMore.k === gridKey ? s.slMore.n : SL_STEP;
    return {
      ready: true, status: '',
      modes: [['type', 'Par type'], ['serie', 'Par série']].map(([k, label]) => Object.assign({ label: label, on: mode === k, pick: () => this.setState({ smode: k, sset: null }) }, this.chip(mode === k))),
      byType: mode === 'type', bySerie: mode === 'serie',
      q: s.sq || '', onQ: e => this.setState({ sq: e.target.value }), hasQ: !!q, clear: () => this.setState({ sq: '' }),
      types: typeDefs.map(([k, label]) => Object.assign({ label: label, on: f === k, pick: () => this.setState({ sfilter: k }) }, this.chip(f === k))),
      showTypes: showGrid,
      groups: groups, showSeries: mode === 'serie' && set === null && !words.length,
      hasSet: set !== null,
      set: set !== null ? { name: setName(set), logo: setLogoImg, hasLogo: !!setLogoImg, back: () => this.setState({ sset: null, sfilter: 'all' }) } : {},
      count: showGrid ? shown.length + (shown.length > 1 ? ' produits' : ' produit') + ' · du plus récent au plus ancien' : groups.length + ' séries · ' + all.length + ' produits',
      empty: showGrid && shown.length === 0, showGrid: showGrid,
      items: showGrid ? shown.slice(0, max).map(tile) : [],
      hasMore: showGrid && shown.length > max, moreText: 'Afficher plus (' + (shown.length - max) + ')', more: () => this.setState({ slMore: { k: gridKey, n: max + SL_STEP } }),
      note: 'Visuels : galerie officielle Pokémon France ; sans photo officielle, dessin de Dropicards. Prix = cote Cardmarket' + (pricesDay() ? ' du ' + this.d2(pricesDay()) : '') + '.'
    };
  };

  const baseSealedRender = proto.renderVals;
  proto.renderVals = function () {
    const r = baseSealedRender.call(this), s = this.st(), ui = r.ui;
    if (r.it.hasPhoto && s.zoom && s.zoom === s.itemId && ui.isItem) ui.zoomOpen = true;
    ui.isSealedList = s.screen === 'sealed';
    r.sl = ui.isSealedList ? this.vSealedList(s) : EMPTY_SEALED;
    if (ui.isSealedList) {
      const day = pricesDay();
      Object.assign(ui, {
        headerHome: false, headerBig: false, headerDetail: true, hasSubRow: true, title: 'Produits scellés',
        subtitle: SEALED.status === 'ready' ? SEALED.rows.length + ' produits, du Set de Base à aujourd’hui' : '',
        syncText: day ? 'Prix Cardmarket · mis à jour le ' + this.d2(day) : 'Prix Cardmarket'
      });
      ui.hasSubtitle = ui.subtitle !== '';
    }
    return r;
  };
