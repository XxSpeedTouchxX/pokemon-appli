  // ——— Statistiques de ma collection (2027-01-02, porteur, point C3 : « feu vert ») ———
  // Bouton « Statistiques » sous la valeur de l'onglet, dans « Mon classeur » : nombre de cartes, cartes différentes, valeur
  // moyenne, carte la plus chère, puis répartition par rareté, par extension et par langue, et extensions complètes.
  // Mêmes articles et mêmes valeurs que le classeur (état, langue, note) ; tout est calculé sur le téléphone.
  // Ce module partage la portée des autres : ses noms commencent par STA_ ou sta.
  const STA_NONE = { open: false }, STA_FEW = 6;
  const staPl = (n, one, many) => n.toLocaleString('fr-FR') + ' ' + (n > 1 ? many : one);
  const STA_LANG = { FR: 'Français', EN: 'Anglais', JP: 'Japonais' };
  // Groupes d'entrées du classeur { p, q, v } par clé : nombre d'exemplaires et valeur, du plus grand nombre au plus petit.
  const staGroup = (list, keyOf) => {
    const m = new Map();
    list.forEach(e => { const k = keyOf(e), g = m.get(k) || { key: k, first: e, n: 0, v: 0 }; g.n += e.q; g.v += e.v * e.q; m.set(k, g); });
    return [...m.values()];
  };
  // Pourcentage entier, « < 1 % » plutôt que « 0 % ».
  const staPct = (n, t) => { const r = t > 0 ? n / t * 100 : 0; return r > 0 && r < 1 ? '< 1 %' : r > 99 && r < 100 ? '99 %' : Math.round(r) + ' %'; };
  // Progression de chaque extension : cartes différentes possédées sur le total (Collection Classique à part du 30ᵉ).
  const staSets = cards => {
    const own = new Map();
    cards.forEach(e => { if (e.p.tcg && e.p.set) { if (!own.has(e.p.set)) own.set(e.p.set, new Set()); own.get(e.p.set).add(e.p.id); } });
    return [...own].map(([id, ids]) => { const all = TCG.bySet && TCG.bySet[id]; return { id: id, n: ids.size, t: all ? all.length : 0 }; }).filter(x => x.t > 0);
  };
  proto.staView = function (s, cards, sealed, money, g) {
    if (!s.hbStats) return STA_NONE;
    const n = cards.reduce((t, e) => t + e.q, 0), V = cards.reduce((t, e) => t + e.v * e.q, 0), priced = cards.reduce((t, e) => t + (e.v > 0 ? e.q : 0), 0);
    const nS = sealed.reduce((t, e) => t + e.q, 0), VS = sealed.reduce((t, e) => t + e.v * e.q, 0), kinds = new Set(cards.map(e => e.p.id)).size;
    const top = cards.reduce((b, e) => (e.v > 0 && (!b || e.v > b.v) ? e : b), null), topT = top ? g.tile(top) : null;
    const row = (o, G, i) => Object.assign({ hasIc: false, icCls: '', glyph: '', hasLogo: false, logo: '', hasFlag: false, flag: '', color: SV_COLORS[i] || '#9AA8C3', pct: staPct(G.n, n), bar: (n ? Math.max(1, G.n / n * 100) : 0).toFixed(1) + '%',
      sub: staPl(G.n, 'carte', 'cartes') + ' · ' + (G.v > 0 ? money(G.v) : 'sans prix') }, o);
    const byN = (a, b) => b.n - a.n || b.v - a.v;
    const rar = staGroup(cards, e => svRarName(e.p.rarity || '')).sort(byN).map((G, i) => {
      const p = G.first.p, ic = p.tcg ? svRar(p.rarity, p.set, String(p.numShort || '').split('/')[0]) : { none: true, cls: '', glyph: '' };
      return row({ name: G.key, hasIc: !ic.none, icCls: ic.cls, glyph: ic.glyph }, G, i);
    });
    const ext = staGroup(cards, e => g.key(e.p)).sort(byN), all = !!s.hbStatsAll;
    const extRows = (all ? ext : ext.slice(0, STA_FEW)).map((G, i) => { const m = g.mark(G.key); return row({ name: m.name, hasLogo: m.hasLogo, logo: m.logo }, G, i); });
    const lang = staGroup(cards, e => edL(e.lang || e.p.lang || 'FR')).sort(byN).map((G, i) => row({ name: STA_LANG[G.key] || G.key, hasFlag: true, flag: this.flag(G.key) }, G, i));
    const P = staSets(cards), done = P.filter(x => x.n >= x.t), near = P.filter(x => x.n < x.t).sort((a, b) => b.n / b.t - a.n / a.t || b.n - a.n).slice(0, 3);
    const setRow = x => { const m = g.mark(x.id), full = x.n >= x.t; return { name: m.name, hasLogo: m.hasLogo, logo: m.logo, sub: x.n + ' sur ' + staPl(x.t, 'carte', 'cartes'), pct: full ? '✓' : staPct(x.n, x.t), bar: (x.n / x.t * 100).toFixed(1) + '%', color: full ? '#3DDC97' : '#FFD60A' }; };
    const box = (k, v, sub) => ({ k: k, v: v, sub: sub || '' });
    return {
      open: true, close: () => this.setState({ hbStats: false, hbStatsAll: false }),
      boxes: [box('Cartes', n.toLocaleString('fr-FR'), staPl(kinds, 'carte différente', 'cartes différentes')), box('Valeur des cartes', money(V)),
        box('Valeur moyenne', priced ? money(coteRound(V / priced)) : '—', 'par carte'), box('Produits scellés', nS.toLocaleString('fr-FR'), nS ? money(VS) : '')],
      hasTop: !!top, top: top ? { name: top.p.name, sub: [top.p.setName || '', top.p.numShort ? 'n° ' + top.p.numShort : ''].filter(Boolean).join(' · '), value: money(cardVal(top.p, top.v)), img: topT.photo || topT.img || '', srcset: topT.srcset || '', fallback: topT.fallback || '',
        open: () => { this.setState({ hbStats: false, hbStatsAll: false }); topT.open(); } } : { name: '', sub: '', value: '', img: '', srcset: '', fallback: '', open: null },
      rar: rar, lang: lang, ext: extRows, hasCards: n > 0, moreExt: !all && ext.length > STA_FEW, moreExtLabel: 'Voir les ' + ext.length + ' extensions', showExt: () => this.setState({ hbStatsAll: true }),
      doneText: done.length ? staPl(done.length, 'extension complète', 'extensions complètes') : 'Aucune extension complète pour l’instant', done: done.map(setRow), hasNear: near.length > 0, near: near.map(setRow), nearTitle: 'Les plus avancées'
    };
  };
