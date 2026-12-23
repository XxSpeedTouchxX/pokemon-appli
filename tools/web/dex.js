  // ——— Pokédex v2 (2026-10-28, demande du porteur) ———
  // Remplace le choix du compagnon et l'ancien jeu d'évolution : chaque Pokémon (les 156 compagnons et les 15
  // méga-évolutions de Kanto) se débloque avec des PA, au prix de son stade (pk.js, pkPriceOf ; méga : PA_MEGA), une
  // fois sa forme précédente débloquée ; un Pokémon débloqué se choisit comme compagnon et apparaît en haut à droite de
  // « Valeur de toute ma collection ».
  // - Route d'évolution (d'après la vidéo Digimon du porteur) : la famille du Pokémon touché, de la forme de base aux
  //   méga-évolutions, au bout de la ligne ; une branche (Évoli, Méga-Dracaufeu X et Y) part en pointillés dessous.
  // - Fiche : n°, catégorie, types, taille, poids, talents, habitat, capture, rareté, description du Pokédex
  //   (tools/sprites/dex.json, DEX_DATA), cachée tant que le Pokémon n'est pas débloqué. Statistiques, puissance et
  //   niveaux d'évolution retirés le 2026-10-29 (porteur : trop chargé, surtout sur téléphone).
  // - « Tous les Pokémon » : la liste complète (recherche, filtres), un appui ouvre la route et la fiche.
  // État : dexSel (Pokémon touché), dexList (liste ouverte), dexF (filtre), dexQ (recherche) ; non enregistrés.
  // Ce module partage la portée des autres : ses noms commencent par DEX_ ou dex.
  const DEX = {};
  DEX_DATA.forEach(e => { DEX[e.n] = e; });
  // Centre du corps corrigé à la main (2026-11-01, porteur : « Nosferalto est décalé par rapport à son socle ») : le
  // calcul automatique (dex_boxes.py) prenait l'aile droite pour le corps ; 0,48 = colonnes opaques sur 80 % des images
  // du GIF. Vaut partout (route, fiche, compagnon, évolution).
  const DEX_GC_FIX = { 42: 0.48 };
  Object.keys(DEX_GC_FIX).forEach(n => { if (DEX[n]) DEX[n].gc = DEX_GC_FIX[n]; });
  const DEX_IDS = HOME_BUDDIES.map(([n]) => n);
  // Tout le Pokédex (2026-11-07, porteur : « 171 Pokémon en tout ») : les 156 Pokémon et les 15 méga-évolutions, pour
  // les compteurs « débloqués » (avant : sur 156, sans les méga-évolutions).
  const dexAllIds = () => DEX_IDS.concat(DEX_DATA.filter(e => e.mega).map(e => e.n));
  const DEX_NUMS = DEX_IDS.slice().sort((a, b) => a - b);
  const DEX_FORMS = ['Forme de base', '1ʳᵉ évolution', '2ᵉ évolution'];
  const DEX_COLS = ['Base', 'Évolution 1', 'Évolution 2'];
  // Couleurs des types (pastilles) ; le texte passe en sombre sur les couleurs claires.
  const DEX_TYPE = { Plante: '#3FA34D', Poison: '#9B4FC4', Feu: '#E8662F', Eau: '#3D7FD9', Vol: '#7F96E8', Insecte: '#8FAE1B', Normal: '#9A9480',
    Électrik: '#F4C430', Sol: '#D3A84F', Fée: '#EE90C8', Combat: '#C03028', Psy: '#F0507E', Roche: '#B09A3A', Acier: '#8C9CB0',
    Glace: '#6CC9D2', Spectre: '#6A5498', Dragon: '#6A3CEB', Ténèbres: '#5E4A3C' };
  // Texte de la pastille : blanc ou bleu nuit, celui qui contraste le plus avec la couleur du type (WCAG).
  const dexLum = hex => { const v = parseInt(hex.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255].map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0); };
  const dexLight = hex => { const L = dexLum(hex); return (L + 0.05) / (dexLum('#0B1120') + 0.05) > 1.05 / (L + 0.05); };
  const dexNo = e => '#' + String(e.mega ? e.from : e.n).padStart(3, '0') + (e.mega ? ' Méga' : '');
  const dexStage = n => { let k = 0, e = DEX[n]; while (e && !e.mega && e.from && k < 3) { k++; e = DEX[e.from]; } return k; };
  const dexOwn = (s, n) => (DEX[n] && DEX[n].mega ? (Array.isArray(s.megas) ? s.megas : []).indexOf(n) >= 0 : pkOwns(s, n));
  const dexPrice = n => (DEX[n] && DEX[n].mega ? (PK_SHOP[n] !== undefined ? PK_SHOP[n] : PA_PRICES[n] !== undefined ? PA_PRICES[n] : PA_MEGA) : (PK_SHOP[n] || 0));
  const dexStill = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };
  const dexSprite = (n, still) => 'img/pokemon/' + n + (still ? '.png' : '.gif');
  const dexNum = n => Number(n).toLocaleString('fr-FR');
  const dexProto = Component.prototype;
  // Tailles proportionnelles (2026-10-28, demande du porteur) : dans une famille, chaque Pokémon est dessiné à la
  // hauteur de sa taille réelle (fiche du Pokédex), le plus grand à DEX_PX px ; une méga-évolution est toujours un peu
  // plus grande que sa forme de base (au moins 10 %), même quand le Pokédex leur donne la même taille. Plancher de
  // DEX_PX_MIN px pour qu'un tout petit Pokémon reste visible (Magicarpe à côté de Léviator).
  const DEX_PX = 84, DEX_PX_MIN = 26, DEX_CAPW = 140;
  // Fiche (2026-10-30, porteur) : le Pokémon touché est montré en grand, comme mis en avant, quelle que soit sa taille
  // sur la route (Salamèche y reste petit à côté de Dracaufeu) ; jamais plus large que 136 px.
  const DEX_PX_FOCUS = 120, DEX_CAPW_FOCUS = 136;
  // Ordre croissant le long de l'évolution (2026-10-29, porteur) : chaque forme est au moins 10 % plus grande que la
  // précédente, même quand le Pokédex la donne plus petite (Ectoplasma 1,5 m après Spectrum 1,6 m, Dracolosse 2,2 m après
  // Draco 4,0 m) ; les méga-évolutions suivent la même règle. La taille affichée dans la fiche reste la vraie.
  const DEX_HEFF = {};
  const dexH = e => {
    if (DEX_HEFF[e.n]) return DEX_HEFF[e.n];
    const prev = e.from && DEX[e.from] ? DEX[e.from] : null;
    return (DEX_HEFF[e.n] = prev ? Math.max(e.h, Math.ceil(dexH(prev) * 1.1)) : e.h);
  };
  const dexFam = n => DEX_DATA.filter(e => e.fam === DEX[n].fam && (e.mega || DEX_IDS.indexOf(e.n) >= 0));
  const dexFamMax = n => Math.max(...dexFam(n).map(dexH));
  // Largeur du Pokémon pour 1 px de hauteur : GIF animé (cadre serré), ou boîte du Pokémon dans l'image fixe de 96 px
  // (tools/sprites/dex_boxes.py). Un sprite très large (Méga-Roucarnage) réduit toute sa famille d'autant : les
  // proportions restent justes et rien ne déborde de plus d'une colonne.
  const dexAsp = (e, still) => (still ? (e.box[2] - e.box[0]) / Math.max(1, e.box[3] - e.box[1]) : e.gif[0] / Math.max(1, e.gif[1]));
  const dexFamFit = (n, max, top, cap, still) => Math.min(1, ...dexFam(n).map(e => cap * (DEX_BOOST[e.n] || 1) / Math.max(1, top * dexH(e) / max * dexAsp(e, still))));
  // Style de l'image : hauteur voulue du Pokémon ; image fixe agrandie d'après sa boîte, pieds recalés (décalage en px
  // par « translate », jamais en %). La fiche ne déborde pas de sa colonne de 128 px (DEX_CAPW_BIG).
  // Centrage (2026-10-29, porteur) : c'est le centre d'équilibre du Pokémon (corps et pieds, tools/sprites/dex_boxes.py :
  // « gc » pour le GIF, « pc » pour l'image fixe) qui se pose au milieu du socle, pas le milieu de son cadre : la queue de
  // Reptincel ne le décale plus ; décalage limité à 22 % de la largeur. Depuis le 2026-10-30, ce centre est celui du corps
  // seul (queue, flamme et ailes effacées par érosion, tools/sprites/dex_boxes.py) : Reptincel était encore à gauche.
  // Hauteur en px sur la route : proportionnelle à la taille, au moins DEX_PX_MIN ; et toujours au moins 25 % de plus que
  // la forme précédente (2026-10-31, porteur : « Herbizarre est de la même taille que Bulbizarre », tous deux ramenés au
  // minimum à côté de Méga-Florizarre).
  // Un peu plus grands (2026-11-01, porteur) : Herbizarre (2) et Dracaufeu (6), +20 % après la règle des 25 % ; leurs
  // évolutions gardent leur taille ; la famille entière reste dans la largeur de l'écran.
  // Puis (2026-11-01, soir, porteur) : Roucoups plus grand (entre Roucool et Roucarnage ; son GIF qui vole le montrait
  // petit), Rattatac, Mélodelfe et Triopikeur un peu plus petits (seuls à leur stade, ils prenaient toute la hauteur).
  // Encore (même soir, porteur) : Triopikeur plus petit (0,82 → 0,7), Roucoups un peu plus grand (1,3 → 1,36).
  const DEX_BOOST = { 2: 1.2, 6: 1.2, 17: 1.36, 20: 0.85, 36: 0.85, 51: 0.7 };
  const dexPx0 = (e, max, top, fit) => {
    const p = Math.max(DEX_PX_MIN, Math.round(top * fit * dexH(e) / max)), prev = e.from && DEX[e.from] && DEX[e.from].fam === e.fam ? DEX[e.from] : null;
    return prev ? Math.max(p, Math.round(dexPx0(prev, max, top, fit) * 1.25)) : p;
  };
  // Agrandissement à l'affichage seulement : les formes suivantes gardent leur taille (Méga-Dracaufeu reste plus grand).
  // Route seulement (top = DEX_PX) : la fiche montre chaque Pokémon à la même taille de mise en avant.
  const dexPx = (e, max, top, fit) => Math.round(dexPx0(e, max, top, fit) * (top === DEX_PX ? DEX_BOOST[e.n] || 1 : 1));
  const dexShift = (px, w) => Math.round(Math.max(-0.22 * w, Math.min(0.22 * w, px)));
  // Retouche à l'œil, en part de la largeur de l'image, après le centrage calculé (2026-11-13, porteur : « Reptincel est
  // décalé trop à gauche sur l'écran du Pokédex, recentre-le un peu vers la droite ») : sa grande queue enflammée
  // tirait encore le centre de son corps vers la gauche.
  const DEX_NUDGE = { 5: 0.09 };
  const dexNudge = (n, w) => Math.round((DEX_NUDGE[n] || 0) * w);
  const dexSize = (e, max, top, still, fit) => {
    const p = dexPx(e, max, top, fit);
    if (!still) {
      const w = p * e.gif[0] / Math.max(1, e.gif[1]);
      // Un Pokémon qui vole ou rebondit est posé d'après l'image médiane de son animation (« gb »).
      return 'height: ' + p + 'px; margin-bottom: -' + Math.round((e.gb || 0) * p) + 'px; translate: ' + (dexShift((0.5 - (e.gc || 0.5)) * w, w) + dexNudge(e.n, w)) + 'px 0';
    }
    const [, y0, , y1] = e.box, H = Math.round(p * 96 / Math.max(1, y1 - y0)), bw = (e.box[2] - e.box[0]) * H / 96;
    return 'height: ' + H + 'px; width: ' + H + 'px; margin-bottom: -' + Math.round((96 - y1) * H / 96) + 'px; translate: ' + (dexShift((48 - (e.pc || 48)) * H / 96, bw) + dexNudge(e.n, bw)) + 'px 0';
  };
  // Nom court sur la route : « Méga X », « Méga Y » ou « Méga » (le nom complet est dans la fiche).
  const dexShort = e => (e.mega ? 'Méga' + ((/ ([XY])$/.exec(e.name) || [])[1] ? ' ' + / ([XY])$/.exec(e.name)[1] : '') : e.name);

  // ——— Cartes de chaque Pokémon (2026-10-29, proposition 1 validée par le porteur) ———
  // Une carte appartient à un Pokémon quand son nom contient le nom français ou anglais du Pokémon, mot pour mot
  // (« Dracaufeu-ex », « Reshiram et Dracaufeu GX », « Blaine's Charizard ») ; « Méga-… » ou « M-… » devant le nom la
  // range dans la méga-évolution (X ou Y d'après la lettre qui suit, les deux sans lettre : « M-Dracaufeu EX »). Les
  // objets qui portent un nom de Pokémon (Poupée Ronflex, Fossile Dôme Kabuto, Lien Spirituel Dracaufeu) sont écartés,
  // ainsi que Porygon-Z (pas un Porygon). Index construit une fois par catalogue chargé (≈ 0,3 s pour 21 000 cartes).
  const dexNorm = t => fold(t).replace(/[.'’]/g, ' ').replace(/\s*([♀♂])/g, '$1').replace(/\s+/g, ' ').trim();
  const DEX_FIRST = {}, DEX_MEGAS = {};
  DEX_DATA.forEach(e => {
    if (e.mega) { (DEX_MEGAS[e.from] = DEX_MEGAS[e.from] || []).push(e); return; }
    [e.name, e.en].filter(Boolean).map(dexNorm).filter((v, i, a) => a.indexOf(v) === i).forEach(v => {
      const t = v.split(' ');
      (DEX_FIRST[t[0]] = DEX_FIRST[t[0]] || []).push({ n: e.n, t: t });
    });
  });
  Object.keys(DEX_FIRST).forEach(k => DEX_FIRST[k].sort((a, b) => b.t.length - a.t.length));
  const DEX_NOT_AFTER = { 137: 'z' }, DEX_NOT_BEFORE = ['poupee', 'peluche', 'tour', 'dome', 'nautile', 'ambre', 'spirituel', 'doll'];
  const dexMatch = name => {
    const t = dexNorm(name).split(' '), out = [];
    for (let i = 0; i < t.length;) {
      const hit = (DEX_FIRST[t[i]] || []).find(c => c.t.every((w, j) => t[i + j] === w));
      if (!hit) { i++; continue; }
      const after = t[i + hit.t.length] || '', before = i > 0 ? t[i - 1] : '', megas = DEX_MEGAS[hit.n];
      if (DEX_NOT_AFTER[hit.n] === after || DEX_NOT_BEFORE.indexOf(before) >= 0) { i += hit.t.length; continue; }
      if (megas && (before === 'mega' || before === 'm')) {
        const xy = megas.filter(m => dexNorm(m.name).split(' ').pop() === after);
        (xy.length ? xy : megas).forEach(m => out.push(m.n));
      } else out.push(hit.n);
      i += hit.t.length;
    }
    return out.filter((n, k) => out.indexOf(n) === k);
  };
  // Cartes « M-… EX » de l'époque XY, dont le nom ne dit pas X ou Y (2026-11-01, porteur : « Méga-Mewtwo X et Y ont
  // exactement les mêmes cartes ») : forme d'après le type et l'illustration de la carte. BREAKthrough : 63 et 159 Psy
  // (Méga-Mewtwo Y), 64 et 160 Combat (Méga-Mewtwo X). Étincelles : 13 et 107 Feu (Méga-Dracaufeu Y), 69 et 108 Dragon
  // (Méga-Dracaufeu X) ; Évolutions 13 et 101 reprennent la carte Feu (Y). Les autres restent dans les deux formes.
  const DEX_MEGA_CARD = { 'xy8-63': 'Y', 'xy8-159': 'Y', 'xy8-64': 'X', 'xy8-160': 'X', 'xy2-13': 'Y', 'xy2-107': 'Y', 'xy2-69': 'X', 'xy2-108': 'X', 'xy12-13': 'Y', 'xy12-101': 'Y' };
  const dexMegaPick = (id, k) => { const xy = DEX_MEGA_CARD[id], e = DEX[k]; return !xy || !e || !e.mega || !/ [XY]$/.test(e.name) || e.name.slice(-1) === xy; };
  const DEX_CARDS = { doc: null, by: {} };
  const dexCardIds = n => {
    if (TCG.status !== 'ready') return null;
    if (DEX_CARDS.doc !== TCG.doc) {
      const F = TCG.F, by = {};
      TCG.rows.forEach(x => dexMatch(x.r[F.name]).filter(k => dexMegaPick(x.r[F.id], k)).forEach(k => { (by[k] = by[k] || []).push(x.r[F.id]); }));
      DEX_CARDS.doc = TCG.doc; DEX_CARDS.by = by;
    }
    return DEX_CARDS.by[n] || [];
  };
  // « Ses cartes » de la fiche : les miennes (exemplaires, valeur selon l'état et la langue, comme le classeur), les
  // 3 plus cotées du catalogue (cote Cardmarket régulière), et « Voir ses N cartes » (recherche limitée à ces cartes).
  dexProto.vDexCards = function (s, n) {
    const e = DEX[n], ids = dexCardIds(n), name = e.name;
    const out = { name: name, loading: ids === null, ready: ids !== null, mine: [], hasMine: false, noMine: false, top: [], hasTop: false, all: () => {}, allLabel: '', hasAll: false };
    if (ids === null) { out.note = TCG.status === 'error' ? 'Catalogue des cartes indisponible pour le moment.' : 'Chargement des cartes…'; return out; }
    const c = this.compute(s), F = TCG.F;
    // Une carte s'ouvre dans la fiche en panneau, la même que dans les séries et le classeur (2026-11-01, porteur) :
    // état, carte gradée, prix gradés, historique.
    const open = p => this.fiOpen(p.id);
    const mine = this.catalog().filter(p => p.type === 'card' && c.stock[p.id] && c.stock[p.id].qty > 0 && dexMatch(p.name).indexOf(n) >= 0)
      .map(p => ({ p: p, q: c.stock[p.id].qty, v: (this.unitVal(p, s.valuation) || 0) * c.stock[p.id].qty }))
      .sort((a, b) => b.v - a.v);
    const copies = mine.reduce((t, m) => t + m.q, 0), value = mine.reduce((t, m) => t + m.v, 0);
    out.mineTitle = 'Mes cartes de ' + name;
    out.mineText = mine.length ? copies + (copies > 1 ? ' exemplaires' : ' exemplaire') + (mine.length !== copies ? ' · ' + mine.length + ' cartes différentes' : '') : 'Pas encore de carte de ' + name + ' dans ta collection.';
    out.mineValue = mine.length ? this.eur(value) : '';
    out.hasMine = mine.length > 0; out.noMine = !mine.length;
    out.mine = mine.slice(0, 6).map(m => Object.assign(this.look(m.p), { name: m.p.name, qty: '×' + m.q, aria: m.p.name + ', ' + m.q + (m.q > 1 ? ' exemplaires' : ' exemplaire') + ', ' + this.eur(m.v), open: () => open(m.p) }));
    out.more = mine.length > 6 ? '+ ' + (mine.length - 6) + ' autres' : ''; out.hasMore = mine.length > 6;
    const top = ids.map(id => TCG.byId[id]).filter(x => x && coteOf(x.r, F) > 0 && (coteSteady(x.r, F) || coteConfirmed(x.r, F))).sort((a, b) => coteOf(b.r, F) - coteOf(a.r, F)).slice(0, 3);
    out.top = top.map((x, i) => {
      const p = TCG.item(x.r[F.id]), k = this.cote(p);
      return Object.assign(this.look(p), { rank: String(i + 1), name: p.name, set: p.setName + ' · ' + p.numLabel, cote: k !== null ? this.coteTxt(k) : '—',
        aria: (i + 1) + 'ᵉ plus chère : ' + p.name + ', ' + p.setName + ', ' + (k !== null ? this.eur(k) : 'sans cote'), open: () => open(p) });
    });
    out.hasTop = out.top.length > 0;
    out.hasAll = ids.length > 0;
    out.allLabel = 'Voir ses ' + ids.length.toLocaleString('fr-FR') + (ids.length > 1 ? ' cartes' : ' carte');
    out.none = !ids.length; out.noneText = 'Aucune carte de ' + name + ' dans le catalogue pour l’instant.';
    out.all = () => { this.setState({ mq: name, mIds: ids, mIdsQ: name, mDex: n, mfilter: 'dexCards' }); this.push('search'); };
    return out;
  };

  // « Voir ses cartes » (2026-10-31, porteur) : la recherche ne montre que ce Pokémon, avec deux bulles à la place de
  // Tendances, Hausses, Baisses et Sorties : « Cartes » (ses cartes seulement, sans les produits) et « Items » (les
  // produits scellés et autres articles à son nom, reconnus comme ses cartes par dexMatch) ; sans item :
  // « Pas d'items disponibles ». Dès que la recherche change, l'écran redevient la recherche normale.
  const dexBaseMarket = dexProto.vMarket;
  dexProto.vMarket = function (x) {
    const s = x.s, q = String(s.mq || '').trim(), n = s.mDex;
    const dexMode = !!(s.mIds && s.mIdsQ === q && DEX[n]);
    if (!dexMode) {
      const plain = /^dex/.test(s.mfilter || '') ? Object.assign({}, x, { s: Object.assign({}, s, { mfilter: 'trend' }) }) : x;
      return Object.assign(dexBaseMarket.call(this, plain), { emptyText: 'Aucun produit ne correspond.' });
    }
    const name = DEX[n].name, items = s.mfilter === 'dexItems';
    // Items : produits scellés et autres articles à son nom, ou à celui de ses méga-évolutions (« Boîte Méga-Dracaufeu »
    // pour Dracaufeu) : les 61 produits scellés réels et les articles de l'app, sans doublon.
    const want = [n].concat((DEX_MEGAS[n] || []).map(m => m.n)), seen = new Set();
    const its = (typeof SEALED !== 'undefined' && SEALED.status === 'ready' ? SEALED.list() : []).concat(this.catalog())
      .filter(p => p && p.type !== 'card' && !seen.has(p.id) && seen.add(p.id) && dexMatch(p.name).some(k => want.indexOf(k) >= 0));
    const r = dexBaseMarket.call(this, Object.assign({}, x, { cat: [], s: Object.assign({}, s, { mfilter: 'trend' }) }));
    const on = items ? 'dexItems' : 'dexCards';
    r.filters = [['dexCards', 'Cartes'], ['dexItems', 'Items']].map(([k, label]) => Object.assign({ label: label, on: on === k, pick: () => this.setState({ mfilter: k }) }, this.chip(on === k)));
    const row = (p, i, open) => {
      const k = this.cote(p), st = x.c.stock[p.id];
      return Object.assign(this.look(p), {
        name: p.name, sub: p.sub, border: x.line(i), owned: !!(st && st.qty > 0),
        cote: k !== null ? this.coteTxt(k) : (typeof p.low === 'number' ? '~' + this.eur(p.low) : '—'), coteLabel: k !== null ? 'cote PKM' : 'sans prix',
        right: p.release ? 'Sortie le ' + this.d2(p.release) : (k !== null ? 'cote PKM' : 'sans prix'), rightColor: p.release ? '#F5B14C' : 'var(--pkm-t3)', open: open
      });
    };
    if (items) {
      r.list = its.map((p, i) => row(p, i, () => this.fiOpen(p.id)));
      r.count = its.length ? its.length + (its.length > 1 ? ' items liés à ' : ' item lié à ') + name : '';
      r.emptyText = 'Pas d’items disponibles';
    } else {
      // Cartes : ses cartes du catalogue seulement (la liste exacte du Pokédex), sans les produits.
      const res = TCG.pick(s.mIds, LIMIT);
      r.list = res.items.map((p, i) => row(p, i, () => this.fiOpen(p.id)));
      r.count = res.total + (res.total > 1 ? ' cartes de ' : ' carte de ') + name + (res.total > LIMIT ? ' · les ' + LIMIT + ' premières' : '') + ' · catalogue TCGdex';
      r.emptyText = 'Aucune carte de ' + name + ' pour l’instant.';
    }
    r.empty = !r.list.length;
    r.total = r.list.length;
    r.browse = { show: false, fan: [], sub: '', open: null };
    return r;
  };

  // ——— Vu, puis attrapé (2026-10-29) : retiré le 2026-10-31 ———
  // Plus de Pokémon « vus » (2026-10-31, porteur) : un Pokémon est en couleur une fois débloqué, en silhouette avant ;
  // le scan ne change plus le Pokédex (la liste dexSeen d'avant reste enregistrée, sans effet).
  const dexSeen = (s, n) => dexOwn(s, n);
  // ——— Progression (2026-10-29, proposition 4 validée par le porteur) ———
  // Débloqués sur les 156 Pokémon (sans les méga-évolutions, 2026-10-31), par stade, et par type sur les 156 de « Tous les
  // Pokémon » (un Pokémon à deux types compte dans les deux) ; un type ouvre cette liste filtrée sur lui.
  const DEX_STAGES = [['Forme de base', e => !e.mega && !e.leg && dexStage(e.n) === 0], ['1ʳᵉ évolution', e => !e.mega && !e.leg && dexStage(e.n) === 1],
    ['2ᵉ évolution', e => !e.mega && !e.leg && dexStage(e.n) >= 2], ['Méga-évolution', e => !!e.mega], ['Légendaire', e => !e.mega && !!e.leg]];
  // « Par stade et par type » (2026-11-01, soir, porteur) : Forme de base, 1ʳᵉ évolution, 2ᵉ évolution, Méga-évolution
  // (les 15 méga-évolutions, à part du total des 156), Légendaire.
  const dexPct = (a, b) => 'width: ' + (b ? Math.round(a / b * 100) : 0) + '%';
  dexProto.vDexProgress = function (s) {
    // Débloqués sur les 171 (156 Pokémon et 15 méga-évolutions, 2026-11-07, porteur) ; plus de « vus » (2026-10-31).
    const all = dexAllIds().map(n => DEX[n]).filter(Boolean), own = all.filter(e => dexOwn(s, e.n)).length, N = all.length;
    const types = Object.keys(DEX_TYPE).map(t => {
      const list = dexAllIds().map(n => DEX[n]).filter(e => e && e.types.indexOf(t) >= 0), got = list.filter(e => dexOwn(s, e.n)).length, c = DEX_TYPE[t];
      return { t: t, n: got + '/' + list.length, total: list.length, style: 'background: ' + c + '; color: ' + (dexLight(c) ? '#0B1120' : '#FFFFFF'),
        aria: t + ' : ' + got + ' débloqués sur ' + list.length + ', voir la liste', go: () => { this.setState({ dexList: true, dexQ: '', dexF: 'type:' + t }); dexListKeys(this); } };
    }).filter(x => x.total > 0);
    return {
      own: own + ' / ' + N, ownW: dexPct(own, N), pct: Math.round(own / N * 100) + ' % débloqués',
      stages: DEX_STAGES.map(([l, f]) => { const list = DEX_DATA.filter(e => e.mega || DEX_IDS.indexOf(e.n) >= 0).filter(f), got = list.filter(e => dexOwn(s, e.n)).length; return { label: l, n: got + ' / ' + list.length, w: dexPct(got, list.length) }; }),
      types: types, tip: 'Débloque les Pokémon avec tes PA, en suivant leurs évolutions.'
    };
  };

  // Ouvrir le Pokédex (compagnon de l'accueil, « Mes PK », didacticiel) : onglet Jeux, Pokémon choisi, liste au besoin.
  dexProto.dexOpen = function (n, list) {
    const go = () => { const el = document.querySelector('section[aria-label="Pokédex"]'); if (el && !list) el.scrollIntoView({ block: 'start', behavior: dexStill() ? 'auto' : 'smooth' }); };
    const patch = { dexSel: DEX[n] ? n : this.st().buddy, dexList: !!list, megaAsk: null, gameTab: 'dex' };
    if (this.st().screen !== 'market') { this.tab('market'); this.setState(patch); setTimeout(go, 520); } else { this.setState(patch); setTimeout(go, 60); }
    if (list) dexListKeys(this);
  };
  // Débloquer un Pokémon avec des PA : il devient le compagnon ; évolution animée si sa forme précédente est à toi.
  dexProto.dexUnlock = function (n) {
    const s = this.st(), e = DEX[n], price = dexPrice(n), pa = Number(s.pa) || 0;
    if (!e || s.paFx || dexOwn(s, n) || (e.from && !dexOwn(s, e.from)) || pa < price) return;
    const patch = { pa: pa - price, buddy: n, dexSel: n, megaAsk: null, gameTab: 'dex' }; // l'évolution s'affiche dans la rubrique « Pokédex » (2026-11-10)
    if (e.mega) patch.megas = (Array.isArray(s.megas) ? s.megas : []).concat([n]);
    else patch.pkOwn = (s.pkOwn || []).concat([n]);
    // Lignée du starter : le stade suit (didacticiel, anciens écrans).
    if (s.evo && PA_LINES[s.evo.line] && PA_LINES[s.evo.line].indexOf(n) > s.evo.stage) patch.evo = { line: s.evo.line, stage: PA_LINES[s.evo.line].indexOf(n) };
    this.setState(patch);
    const done = () => { this.setState({ toast: (e.from ? 'Félicitations ! ' + paName(e.from) + (e.mega ? ' méga-évolue en ' : ' a évolué en ') : '') + (e.from ? e.name : e.name + ' rejoint ton Pokédex') + ' · il te reste ' + dexNum(pa - price) + ' PA' }); this.flash(); };
    if (e.from) this.paFxRun(e.from, n, done);
    else { this.pkUnlockShow(n); done(); }
  };
  // « Choisir comme compagnon » animé (2026-11-20, porteur : « une petite animation de 2 s qui montre le Pokémon qui est
  // OK comme compagnon, propose-moi des choses ») : 4 propositions, ?compvis=1 à 4 ; **la 2 « Halo d'amitié » choisie par
  // le porteur le 2026-11-21** (par défaut ; les autres pour essai) :
  //   1 Saut de joie : le Pokémon arrive, fait deux bonds, un cœur jaillit, badge vert « ✓ Compagnon ».
  //   2 Halo d'amitié : anneaux dorés et étincelles derrière le Pokémon qui brille, coche verte qui se dessine.
  //   3 Cœurs : un grand cœur se dessine derrière lui, il se dandine, des petits cœurs montent.
  //   4 Direction l'accueil : il salue, puis file vers le bouton Accueil de la barre du bas (sa place), qui rebondit.
  // Texte « X t’accompagne » (« · thème … » pour Kyogre, Groudon, Rayquaza) dans l'animation, à la place du message du bas.
  const DEX_CMP_MS = 2000, DEX_CMP_BOX = 170;
  const DEX_CMP_VIS = (() => { try { const v = Number(new URLSearchParams(location.search).get('compvis')); return v >= 1 && v <= 4 ? v : 2; } catch (e) { return 2; } })();
  dexProto.dexChooseFx = function (n, text) {
    if (typeof document === 'undefined') return;
    const host = document.getElementById('app') || document.body, old = document.querySelector('.pkm-cmp');
    if (old) old.remove();
    const e = DEX[n], b = e && e.box ? e.box : [16, 16, 80, 80];
    const sc = Math.min(3.4, DEX_CMP_BOX / Math.max(1, b[2] - b[0], b[3] - b[1])), px = Math.round(96 * sc);
    const left = Math.round(DEX_CMP_BOX / 2 - (b[0] + b[2]) / 2 * sc), top = Math.round(DEX_CMP_BOX / 2 - (b[1] + b[3]) / 2 * sc);
    const v = DEX_CMP_VIS, still = (() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (x) { return false; } })();
    const rays = Array.from({ length: 10 }, (_, i) => '<i style="--a: ' + (i * 36) + 'deg"></i>').join('');
    const hearts = Array.from({ length: 6 }, (_, i) => '<i style="--x: ' + [-78, 70, -46, 48, -88, 86][i] + 'px; animation-delay: ' + (0.55 + i * 0.14).toFixed(2) + 's">♥</i>').join('');
    const deco = v === 1 ? '<i class="pkm-cmp-shadow"></i><b class="pkm-cmp-heart">♥</b>'
      : v === 2 ? '<i class="pkm-cmp-ring"></i><i class="pkm-cmp-ring pkm-cmp-ring2"></i><span class="pkm-cmp-rays">' + rays + '</span>'
        + '<svg class="pkm-cmp-check" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"></circle><path d="M11.5 20.5l6 6 11-12"></path></svg>'
        : v === 3 ? '<svg class="pkm-cmp-bigheart" viewBox="0 0 100 92"><path d="M50 86C22 64 6 48 6 28 6 14 17 5 29 5c9 0 16 5 21 12 5-7 12-12 21-12 12 0 23 9 23 23 0 20-16 36-44 58z"></path></svg><span class="pkm-cmp-hearts">' + hearts + '</span>'
          : '<i class="pkm-cmp-shadow"></i><span class="pkm-cmp-rays">' + rays + '</span>';
    const el = document.createElement('div');
    el.className = 'pkm-cmp pkm-cmp-v' + v + (still ? ' pkm-cmp-still' : '');
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<div class="pkm-cmp-veil"></div><div class="pkm-cmp-stage"><div class="pkm-cmp-mon" aria-hidden="true">' + deco
      + '<span class="pkm-cmp-img"><img alt="" src="img/pokemon/' + n + '.png" style="width: ' + px + 'px; height: ' + px + 'px; left: ' + left + 'px; top: ' + top + 'px"></span></div>'
      + '<p class="pkm-cmp-txt"></p>' + (v === 1 ? '<p class="pkm-cmp-badge">✓ Compagnon</p>' : v === 4 ? '<p class="pkm-cmp-badge">Il t’attend sur l’accueil</p>' : '') + '</div>';
    el.querySelector('.pkm-cmp-txt').textContent = text;
    // 4 : vol vers le bouton Accueil de la barre du bas (place du compagnon), mesuré au moment de l'animation.
    if (v === 4 && !still) {
      const nav = document.querySelector('nav[aria-label="Navigation principale"]'), hb = nav && (nav.querySelector('button[aria-label="Accueil"]') || nav.querySelector('button'));
      const stage = el.querySelector('.pkm-cmp-stage');
      host.appendChild(el);
      const r = hb && hb.getBoundingClientRect(), m = el.querySelector('.pkm-cmp-mon').getBoundingClientRect();
      if (r && r.width) {
        stage.style.setProperty('--fx', Math.round(r.left + r.width / 2 - (m.left + m.width / 2)) + 'px');
        stage.style.setProperty('--fy', Math.round(r.top + r.height / 2 - (m.top + m.height / 2)) + 'px');
        hb.classList.remove('pkm-cmp-home'); void hb.offsetWidth; hb.classList.add('pkm-cmp-home');
        setTimeout(() => hb.classList.remove('pkm-cmp-home'), DEX_CMP_MS + 200);
      }
    } else host.appendChild(el);
    setTimeout(() => el.remove(), DEX_CMP_MS);
  };
  dexProto.dexChoose = function (n) {
    const s = this.st();
    if (!dexOwn(s, n) || s.buddy === n) return;
    const text = paName(n) + ' t’accompagne' + (HOME_THEMES[n] ? ' · thème ' + HOME_THEMES[n].name : ' !');
    this.setState({ buddy: n });
    this.dexChooseFx(n, text);
    this.flash();
  };

  // Route d'évolution de la famille de n : colonnes par stade, méga-évolutions dans la dernière colonne ; la première
  // branche suit la ligne du haut, les autres partent dessous. Mesures en px (nœud de 78 × 134 ; socle à 88 px du haut).
  const DEX_TOP = 44, DEX_ROW = 148, DEX_PED = 88, DEX_GAP = 6, DEX_ON = 1.08;
  // Largeur de l'arbre (2026-11-13, porteur : textes coupés) : celle de la colonne de l'app (et non de la fenêtre :
  // sur ordinateur l'app est une colonne de 390 px), 240 px au moins (téléphone de 320 px).
  const dexAppW = () => { const a = typeof document !== 'undefined' && document.getElementById('app'); const w = a && a.clientWidth; return w > 0 ? w : (typeof innerWidth === 'number' && innerWidth > 0 ? innerWidth : 390); };
  const dexRouteW = () => Math.max(240, Math.min(380, Math.min(dexAppW(), 560) - 76));
  const dexRoute = n => {
    const fam = DEX[n].fam, nodes = DEX_DATA.filter(e => e.fam === fam && (e.mega || DEX_IDS.indexOf(e.n) >= 0)).map(e => ({ e: e, n: e.n }));
    const by = {}; nodes.forEach(x => { by[x.n] = x; });
    const depth = x => (x.e.mega ? -1 : dexStage(x.n));
    const maxD = Math.max(0, ...nodes.map(depth));
    nodes.forEach(x => { x.col = x.e.mega ? maxD + 1 : depth(x); });
    let next = 0;
    const place = (x, row) => {
      x.row = row;
      const kids = nodes.filter(k => k.e.from === x.n).sort((a, b) => (a.e.mega || 0) - (b.e.mega || 0) || a.n - b.n);
      kids.forEach((k, i) => place(k, i === 0 ? row : ++next));
    };
    nodes.filter(x => !x.e.from || !by[x.e.from]).sort((a, b) => a.n - b.n).forEach((x, i) => place(x, i === 0 ? 0 : ++next));
    const cols = Math.max(...nodes.map(x => x.col)) + 1, rows = next + 1;
    const hasMega = nodes.some(x => x.e.mega);
    return { nodes: nodes, by: by, cols: cols, rows: rows, h: DEX_TOP + rows * DEX_ROW + 4, ty: r => DEX_TOP + r * DEX_ROW,
      labels: Array.from({ length: cols }, (_, i) => (hasMega && i === cols - 1 ? 'Méga' : DEX_COLS[i] || 'Évolution ' + i)) };
  };

  // Étendue horizontale du Pokémon dessiné (par rapport au centre de son socle), animé ou fixe, pour une taille donnée.
  const dexExt = (e, max, fit, still) => {
    const p = dexPx(e, max, DEX_PX, fit);
    if (!still) { const w = p * e.gif[0] / Math.max(1, e.gif[1]), sh = dexShift((0.5 - (e.gc || 0.5)) * w, w); return [sh - w / 2, sh + w / 2]; }
    const [x0, y0, x1, y1] = e.box, H = Math.round(p * 96 / Math.max(1, y1 - y0)), bw = (x1 - x0) * H / 96, sh = dexShift((48 - (e.pc || 48)) * H / 96, bw);
    return [sh - H / 2 + x0 * H / 96, sh - H / 2 + x1 * H / 96];
  };
  // Haut de la tête du Pokémon touché (agrandi de DEX_ON autour de son centre, posé à 46 px du bas du nœud de 134 px),
  // par rapport au haut du nœud. Étiquette : DEX_TAG_H px de haut.
  const DEX_TAG_H = 20, DEX_TAG_GAP = 5;
  const dexHead = (e, max, fit, still) => {
    const p = dexPx(e, max, DEX_PX, fit);
    if (!still) return 88 + Math.round((e.gb || 0) * p) - p - (DEX_ON - 1) / 2 * p;
    const [, y0, , y1] = e.box, H = Math.round(p * 96 / Math.max(1, y1 - y0));
    return 88 + Math.round((96 - y1) * H / 96) - H - (DEX_ON - 1) / 2 * H + y0 * H / 96 * DEX_ON;
  };
  // Mise en page de la route (2026-10-31, porteur : « Méga-Tortank touche Tortank », puis « Dracaufeu est trop petit ») :
  // chaque colonne prend la largeur de ses Pokémon (au moins DEX_NAME_W pour le nom et le prix), les petites formes
  // laissent la place aux grandes, sur toute la largeur de l'écran ; la famille ne rapetisse que si la somme dépasse
  // l'écran. Deux Pokémon voisins restent à 6 px au moins l'un de l'autre, même agrandis quand ils sont touchés.
  const DEX_NAME_W = 60;
  const dexGeom = (route, max, fit0, still) => {
    const W = Math.min(dexRouteW(), route.cols * 100);
    const halves = f => Array.from({ length: route.cols }, (_, c) => Math.max(DEX_NAME_W / 2, ...route.nodes.filter(x => x.col === c)
      .map(x => { const e = dexExt(x.e, max, f, still); return Math.max(-e[0], e[1]) * DEX_ON + DEX_GAP / 2; })));
    let f = fit0, h = halves(f);
    for (let k = 0; k < 80 && h.reduce((t, v) => t + 2 * v, 0) > W; k++) { f *= 0.97; h = halves(f); }
    const extra = Math.max(0, (W - h.reduce((t, v) => t + 2 * v, 0)) / route.cols), ws = h.map(v => 2 * v + extra), xs = [];
    let acc = 0;
    ws.forEach(w => { xs.push(acc + w / 2); acc += w; });
    // Étiquette verte au-dessus de la tête (2026-11-01, soir, porteur : « l'encadré avec son nom cache le visage de
    // Nidoqueen », puis Nidoking, Mélodelfe, Feunard…) : l'étiquette du Pokémon touché monte au-dessus de sa tête, à
    // DEX_TAG_GAP px au moins ; la route se donne la place nécessaire (en haut sous les étapes, et entre deux lignes),
    // la même quel que soit le Pokémon touché. Le Pokémon touché ne remonte plus (seulement agrandi).
    route.nodes.forEach(x => { x.tagTop = Math.min(-6, Math.floor(dexHead(x.e, max, f, still) - DEX_TAG_GAP - DEX_TAG_H)); });
    const need = r => Math.max(6, ...route.nodes.filter(x => x.row === r).map(x => -x.tagTop)), tops = [];
    for (let r = 0; r < route.rows; r++) tops.push(r ? Math.max(tops[r - 1] + DEX_ROW, tops[r - 1] + 136 + need(r)) : Math.max(DEX_TOP, 30 + need(0)));
    route.ty = r => tops[r]; route.h = tops[route.rows - 1] + DEX_ROW + 4;
    const cx = c => xs[c], ty = route.ty;
    let solid = '', dots = '';
    route.nodes.forEach(x => {
      const p = route.by[x.e.from];
      if (!p) return;
      if (p.row === x.row) solid += 'M' + cx(p.col) + ' ' + (ty(x.row) + DEX_PED) + 'H' + cx(x.col);
      else dots += 'M' + cx(p.col) + ' ' + (ty(p.row) + DEX_PED + 12) + 'V' + (ty(x.row) + DEX_PED) + 'H' + (cx(x.col) - 32);
    });
    return { f: f, ws: ws, xs: xs, w: Math.round(acc), cx: cx, solid: solid, dots: dots };
  };
  dexProto.dexRouteGaps = function (n, still) {
    const route = dexRoute(n), hmax = dexFamMax(n), g = dexGeom(route, hmax, dexFamFit(n, hmax, DEX_PX, DEX_CAPW, !!still), !!still);
    return route.nodes.filter(a => route.nodes.some(b => b.row === a.row && b.col === a.col + 1)).map(a => {
      const b = route.nodes.find(x => x.row === a.row && x.col === a.col + 1);
      return { a: a.n, b: b.n, gap: Math.round(g.cx(b.col) - g.cx(a.col) + dexExt(b.e, hmax, g.f, !!still)[0] * DEX_ON - dexExt(a.e, hmax, g.f, !!still)[1] * DEX_ON) };
    });
  };
  dexProto.vDex = function (s) {
    const still = dexStill(), pa = Number(s.pa) || 0, b = DEX[s.buddy] ? s.buddy : 25;
    const sel = DEX[s.dexSel] ? s.dexSel : b, e = DEX[sel], route = dexRoute(sel), hmax = dexFamMax(sel);
    const geo = dexGeom(route, hmax, dexFamFit(sel, hmax, DEX_PX, DEX_CAPW, still), still), fit = geo.f, fitFocus = Math.min(1, DEX_CAPW_FOCUS / Math.max(1, DEX_PX_FOCUS * dexAsp(e, still)));
    const owned = dexAllIds().filter(k => dexOwn(s, k)).length;
    const status = x => {
      if (dexOwn(s, x.n)) return s.buddy === x.n ? 'Compagnon' : 'Débloqué';
      return dexPrice(x.n) ? dexNum(dexPrice(x.n)) + ' PA' : 'Offert';
    };
    const can = x => !dexOwn(s, x.n) && (!x.e.from || dexOwn(s, x.e.from)) && pa >= dexPrice(x.n);
    const v = {
      count: owned + ' / ' + dexAllIds().length, all: () => { this.setState({ dexList: true, dexQ: '', dexF: 'all' }); dexListKeys(this); },
      allLabel: 'Tous les Pokémon',
      routeW: geo.w + 'px', routeH: route.h + 'px', routeBox: '0 0 ' + geo.w + ' ' + route.h, solid: geo.solid || 'M0 0', dots: geo.dots || 'M0 0',
      // Étiquettes de colonne : « Évolution 1 » en entier si toutes les colonnes le permettent, sinon « Évol. 1 » partout.
      cols: route.labels.map((l, i) => ({ label: geo.ws.some(w => w < 74) ? l.replace(/^Évolution /, 'Évol. ') : l, pos: 'left: ' + Math.round(geo.xs[i] - geo.ws[i] / 2 + 4) + 'px; width: ' + Math.round(geo.ws[i] - 8) + 'px' })),
      nodes: route.nodes.map(x => {
        const own = dexOwn(s, x.n), on = x.n === sel;
        return {
          img: dexSprite(x.n, still), sz: dexSize(x.e, hmax, DEX_PX, still, fit), name: dexShort(x.e), status: status(x), on: on, tag: on, tagPos: 'top: ' + x.tagTop + 'px',
          sc: own ? '#9FF5C0' : can(x) ? '#FFE27A' : '#C9D3EA',
          cls: 'pkm-dex-node' + (own ? '' : ' pkm-dex-lock') + (!own && dexSeen(s, x.n) ? ' pkm-dex-seen' : '') + (x.row > 0 ? ' pkm-dex-alt' : '') + (s.buddy === x.n ? ' pkm-dex-now' : '') + (on ? ' pkm-dex-on' : '') + (still ? ' pkm-dex-still' : ''),
          pos: 'left: ' + Math.round(geo.cx(x.col) - geo.ws[x.col] / 2) + 'px; top: ' + route.ty(x.row) + 'px; width: ' + Math.round(geo.ws[x.col]) + 'px',
          aria: x.e.name + ', ' + (x.e.mega ? 'méga-évolution' : DEX_FORMS[Math.min(dexStage(x.n), 2)]) + ', ' + status(x),
          pick: () => this.setState({ dexSel: x.n, megaAsk: null })
        };
      }),
      buddy: { icon: 'img/pokemon/icon/' + b + '.png', name: DEX[b].name, no: dexNo(DEX[b]), types: DEX[b].types.join(' · ') }
    };
    // Fiche du Pokémon touché.
    const own = dexOwn(s, sel), price = dexPrice(sel), from = e.from && DEX[e.from];
    const stage = e.mega ? 'Méga-évolution' : DEX_FORMS[Math.min(dexStage(sel), 2)];
    let act, actOn = false, actGo = () => {}, actEvo = false;
    if (own) {
      if (s.buddy === sel) act = 'C’est ton compagnon';
      else { act = 'Choisir comme compagnon'; actOn = true; actGo = () => this.dexChoose(sel); }
    } else if (from && !dexOwn(s, from.n)) act = 'Débloque d’abord ' + from.name;
    else if (pa < price) act = 'Encore ' + dexNum(price - pa) + ' PA pour le débloquer';
    else if (s.paFx) act = 'Évolution en cours…';
    else { act = (from ? (e.mega ? 'Méga-évoluer' : 'Faire évoluer') : 'Débloquer') + ' · ' + dexNum(price) + ' PA'; actOn = true; actEvo = true; actGo = () => this.dexUnlock(sel); }
    // Méga-évolution sans confirmation (2026-10-31, porteur : la confirmation s'ouvrait tout en bas de la fiche, hors de
    // l'écran, d'où « je n'arrive pas à méga-évoluer » et « un bouton en trop ») : un seul bouton, comme une évolution.
    v.sel = {
      isTheme: [382, 383, 384].indexOf(sel) >= 0,
      img: dexSprite(sel, still), sz: dexSize(e, dexH(e), DEX_PX_FOCUS, still, fitFocus), size: (e.h / 10).toLocaleString('fr-FR') + ' m', cls: 'pkm-dex-big' + (dexSeen(s, sel) ? '' : ' pkm-dex-sil'), name: e.name, no: dexNo(e), genus: e.genus, own: own, lock: !own,
      secret: '🔒 Débloque-le avec tes PA pour découvrir sa description.',
      types: e.types.map(t => ({ t: t, style: 'background: ' + (DEX_TYPE[t] || '#5A6B8C') + '; color: ' + (dexLight(DEX_TYPE[t] || '#5A6B8C') ? '#0B1120' : '#FFFFFF') })),
      // Fiche allégée (2026-10-30, porteur) : talents, capture, rareté, prix et état dans le Pokédex retirés.
      rows: [
        ['Stade', stage], ['Taille', (e.h / 10).toLocaleString('fr-FR') + ' m'], ['Poids', (e.w / 10).toLocaleString('fr-FR') + ' kg'],
        ['Habitat', e.hab ? e.hab.charAt(0).toUpperCase() + e.hab.slice(1) : '—']
      ].map(([k, x]) => ({ k: k, v: x })),
      text: e.text, hasText: !!e.text,
      // « C'est ton compagnon » n'est plus affiché en bas de la fiche (2026-10-31, porteur).
      act: act, actOn: actOn, actDis: !actOn, actGo: actGo, actCls: 'pkm-dex-act-btn' + (actOn ? '' : ' pkm-dex-act-off'), hasAct: !(own && s.buddy === sel)
    };
    v.sel.cards = this.vDexCards(s, sel);
    // Pokédex dessiné cliquable (2026-10-29, proposition 3 validée par le porteur) : le petit écran de gauche montre le
    // Pokémon touché (silhouette s'il est à débloquer) ; la croix fait défiler sa famille (gauche, droite, dans l'ordre
    // de la route) ou le Pokédex par numéro (haut, bas) ; le bouton vert fait l'action de la fiche (débloquer, faire
    // évoluer, choisir comme compagnon), sinon dit pourquoi elle n'est pas possible.
    const order = route.nodes.slice().sort((a, b) => a.col - b.col || a.row - b.row).map(x => x.n);
    const fi = order.indexOf(sel), ni = DEX_NUMS.indexOf(e.mega ? e.from : sel), L = DEX_NUMS.length;
    v.dexImg = dexSprite(sel, still); v.dexCls = (dexSeen(s, sel) ? '' : 'pkm-dex-sil ') + 'pkm-lcd-in pkm-lcd-' + (s.dexDir || 'none'); v.dexName = e.name; v.dexKey = sel + '-' + (s.dexTick || 0);
    v.dexSay = 'Pokédex : ' + e.name + ', ' + dexNo(e) + (own ? '' : ', à débloquer');
    v.prog = this.vDexProgress(s);
    // Première utilisation (2026-10-29, demande du porteur : « pas du tout intuitif ») : un doigt animé tape sur la
    // croix, les flèches s'allument à tour de rôle et une bulle explique ; après un premier appui sur la croix, le doigt
    // passe au bouton vert ; « Compris » ou un appui sur le bouton vert termine (dexTips, enregistré). Rien pendant le
    // didacticiel.
    const tips = Number(s.dexTips) || 0, tipOn = tips < 2 && !(s.tutoStep >= 0);
    const go = (n, dir) => { this.dexPadGo(n, dir); if (tips < 1) this.setState({ dexTips: 1 }); };
    const pressA = () => {
      this.dexBip(actOn ? 2 : 0);
      this.setState({ dexTick: (Number(s.dexTick) || 0) + 1, dexTips: 2 });
      if (actOn) actGo(); else { this.setState({ toast: act }); this.flash(); }
    };
    const keyMap = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
    v.pad = {
      left: () => go(order[(fi - 1 + order.length) % order.length], 'left'),
      right: () => go(order[(fi + 1) % order.length], 'right'),
      up: () => go(DEX_NUMS[(ni - 1 + L) % L], 'up'),
      down: () => go(DEX_NUMS[(ni + 1) % L], 'down'),
      a: pressA,
      key: ev => { const k = keyMap[ev.key]; if (k) { ev.preventDefault(); v.pad[k](); } },
      aLabel: 'Bouton vert OK : ' + act, aShort: actOn ? act.replace(/ · .*$/, '') : 'Valider (débloquer ou choisir)',
      // Assez de PA pour débloquer ou faire évoluer le Pokémon affiché : le bouton « OK » bondit et brille.
      aCls: 'pkm-dex-k pkm-dex-k-a' + (actEvo && !still ? ' pkm-dex-a-go' : actOn ? ' pkm-dex-a-on' : ''),
      cls: 'pkm-dex-pad' + (tipOn ? ' pkm-dex-pad-tip' + tips : '') + (still ? ' pkm-dex-pad-still' : ''), tick: 'p' + (Number(s.dexTick) || 0),
      tip: tipOn, tipCls: 'pkm-dex-hand pkm-dex-hand-' + (tips ? 'a' : 'cross'),
      tipTitle: tips ? 'Le bouton vert « OK »' : 'Ton Pokédex se pilote !',
      tipText: tips ? 'Il fait l’action du Pokémon affiché : le débloquer avec tes PA, le faire évoluer ou le choisir comme compagnon.'
        : 'Touche les flèches de la croix : ◀ ▶ pour ses évolutions, ▲ ▼ pour passer au Pokémon suivant du Pokédex.',
      tipBtn: tips ? 'Compris !' : 'Plus tard', tipOk: () => this.setState({ dexTips: 2 })
    };
    return v;
  };

  // Croix du Pokédex dessiné : le Pokémon suivant s'affiche sur le petit écran et dans la route et la fiche.
  dexProto.dexPadGo = function (n, dir) {
    if (!DEX[n]) return;
    this.dexBip(1);
    this.setState({ dexSel: n, megaAsk: null, dexDir: dir || 'none', dexTick: (Number(this.st().dexTick) || 0) + 1 });
  };
  // Pas de menu d'image au toucher prolongé dans le Pokédex (Android : « Ouvrir l'image » montrait le Pokémon sous sa
  // silhouette, 2026-11-01).
  try {
    document.addEventListener('contextmenu', ev => {
      const t = ev.target;
      if (t && t.closest && t.closest('section[aria-label="Pokédex"], section[aria-label="Mon Pokédex"], .pkm-dex-sil, .pkm-dex-lock')) ev.preventDefault();
    });
  } catch (e) { /* pas de document (tests) */ }
  // Petit bip de console à chaque touche (Web Audio, très court) ; coupé avec le son du didacticiel.
  let dexAc = null;
  dexProto.dexBip = function (kind) {
    try {
      if (localStorage.getItem('pkm-tuto-sound') === 'off') return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!dexAc) dexAc = new AC();
      if (dexAc.state === 'suspended') dexAc.resume();
      const t = dexAc.currentTime, o = dexAc.createOscillator(), g = dexAc.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(kind === 2 ? 880 : kind === 1 ? 660 : 220, t);
      if (kind === 2) o.frequency.setValueAtTime(1320, t + 0.06);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 2 ? 0.14 : 0.07));
      o.connect(g); g.connect(dexAc.destination); o.start(t); o.stop(t + 0.16);
    } catch (e) { /* son indisponible */ }
  };

  // « Mon Pokédex » au clavier : focus sur la croix, jamais sur la recherche (2026-12-23, porteur : le clavier du
  // téléphone s'ouvrait tout seul ; il ne vient que si on touche la recherche), Tab reste dans la fenêtre, Échap la ferme, le focus revient
  // au bouton « Tous les Pokémon ».
  const dexListKeys = comp => {
    setTimeout(() => { const x = document.querySelector('section[aria-label="Mon Pokédex"] .pkm-dexl-x'); if (x) x.focus({ preventScroll: true }); }, 60);
    const back = () => setTimeout(() => { const b = document.querySelector('.pkm-dex-all'); if (b) b.focus({ preventScroll: true }); }, 60);
    const key = ev => {
      if (!comp.st().dexList) { document.removeEventListener('keydown', key); return; }
      if (ev.key === 'Escape') { comp.setState({ dexList: false }); document.removeEventListener('keydown', key); back(); return; }
      if (ev.key !== 'Tab') return;
      const els = [...document.querySelectorAll('section[aria-label="Mon Pokédex"] input, section[aria-label="Mon Pokédex"] button')];
      if (!els.length) return;
      const i = els.indexOf(document.activeElement);
      if (i < 0 || (ev.shiftKey && i === 0) || (!ev.shiftKey && i === els.length - 1)) { ev.preventDefault(); els[ev.shiftKey ? els.length - 1 : 0].focus(); }
    };
    document.addEventListener('keydown', key);
  };
  // Liste complète : recherche par nom ou n°, filtres, grille de 3 ; un appui ouvre la route et la fiche.
  // Kyogre, Groudon et Rayquaza changent le fond de l'app quand on les choisit : badge « Nouveau thème » (2026-11-07, porteur).
  const DEX_THEMED = [382, 383, 384];
  // Fermeture de « Mon Pokédex » (2026-11-07, porteur : « qu'il se ferme de manière satisfaisante, vers le bas ») : la
  // feuille descend et le voile s'efface, puis la liste se ferme. L'ouverture la fait monter du bas (dex.css).
  let dexListClosing = false;
  const dexListSlide = done => {
    const sheet = document.querySelector('.pkm-dexl'), wrap = document.querySelector('.pkm-dexl-wrap');
    if (dexListClosing) return;
    if (!sheet || !sheet.animate || dexStill()) { done(); return; }
    dexListClosing = true;
    const ease = 'cubic-bezier(0.32, 0.72, 0, 1)';
    sheet.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(105%)' }], { duration: 380, easing: ease, fill: 'forwards' });
    if (wrap) wrap.animate([{ backgroundColor: 'rgba(3, 6, 14, 0.7)' }, { backgroundColor: 'rgba(3, 6, 14, 0)' }], { duration: 380, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => { dexListClosing = false; done(); }, 360);
  };
  const DEX_FILTERS = [['all', 'Tous'], ['own', 'Débloqués'], ['lock', 'À débloquer'], ['leg', 'Légendaires']];
  dexProto.vDexList = function (s) {
    if (!s.dexList) return { open: false, items: [], filters: [] };
    const f = s.dexF || 'all', q = fold(String(s.dexQ || '').trim()), qn = q.replace(/^(n°|no|#)?\s*0*/, ''), pa = Number(s.pa) || 0;
    // Les 171 : les 156 Pokémon, puis les 15 méga-évolutions (2026-11-07, porteur).
    const items = dexAllIds().map(n => DEX[n]).filter(Boolean).filter(e => {
      const own = dexOwn(s, e.n);
      if (f === 'own' && !own) return false;
      if (f === 'lock' && own) return false;
      if (f === 'leg' && !e.leg) return false;
      if (f.indexOf('type:') === 0 && e.types.indexOf(f.slice(5)) < 0) return false;
      return !q || fold(e.name).indexOf(q) >= 0 || (qn !== '' && String(e.n) === qn);
    }).map(e => {
      const own = dexOwn(s, e.n), price = dexPrice(e.n), ok = !own && (!e.from || dexOwn(s, e.from)) && pa >= price;
      return { no: e.mega ? dexNo(e) : '#' + String(e.n).padStart(3, '0'), name: e.name, isTheme: DEX_THEMED.indexOf(e.n) >= 0, img: 'img/pokemon/icon/' + e.n + '.png', imgCls: dexSeen(s, e.n) ? '' : 'pkm-dex-sil',
        status: own ? (s.buddy === e.n ? 'Compagnon' : 'Débloqué') : (price ? dexNum(price) + ' PA' : 'Offert'),
        // Prix avec le logo des PA (2026-11-01, porteur : « que le logo PA apparaisse avec la somme à côté »).
        hasPrice: !own && price > 0, noPrice: own || !price, amount: dexNum(price),
        cls: 'pkm-dexl-item' + (own ? ' pkm-dexl-own' : '') + (ok ? ' pkm-dexl-can' : '') + (s.buddy === e.n ? ' pkm-dexl-buddy' : '') + (DEX_THEMED.indexOf(e.n) >= 0 ? ' pkm-dexl-theme' : ''),
        aria: e.name + ', n° ' + e.n + ', ' + (own ? 'débloqué' : 'à débloquer pour ' + price + ' PA'),
        go: () => dexListSlide(() => { if (this.st().screen !== 'market') this.tab('market'); this.setState({ dexList: false, dexSel: e.n }); setTimeout(() => { const el = document.querySelector('[aria-label="Route d’évolution"]'); if (el) el.scrollIntoView({ block: 'start', behavior: dexStill() ? 'auto' : 'smooth' }); }, 80); }) };
    });
    return {
      open: true, close: () => dexListSlide(() => { this.setState({ dexList: false }); setTimeout(() => { const b = document.querySelector('.pkm-dex-all'); if (b) b.focus({ preventScroll: true }); }, 60); }), q: s.dexQ || '', onQ: ev => this.setState({ dexQ: ev.target.value }),
      count: dexAllIds().filter(k => dexOwn(s, k)).length + ' / ' + dexAllIds().length + ' débloqués · ' + dexNum(pa) + ' PA',
      // Filtre d'un type (depuis « Progression du Pokédex ») : une bulle de plus, qui le retire au toucher.
      filters: DEX_FILTERS.map(([k, l]) => Object.assign({ label: l, on: f === k, pick: () => this.setState({ dexF: k }) }, this.chip(f === k)))
        .concat(f.indexOf('type:') === 0 ? [Object.assign({ label: f.slice(5) + ' ✕', on: true, pick: () => this.setState({ dexF: 'all' }) }, this.chip(true))] : []),
      items: items, empty: !items.length
    };
  };

  const dexBaseRender = dexProto.renderVals;
  dexProto.renderVals = function () {
    const s = this.st(), r = dexBaseRender.call(this);
    if (r.ui.isGames && s.evo) Object.assign(r.evo, this.vDex(s));
    r.dexl = this.vDexList(s);
    return r;
  };
