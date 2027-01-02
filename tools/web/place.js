  // ——— « Où est rangée ma carte ? » (2027-01-02, porteur, point C10 : « rajoute une barre de recherche pour savoir où est
  // rangée ma carte, très simplement, lorsqu'on clique sur “Tout afficher” ») ———
  // Barre de recherche en haut de « Tout afficher » (cartes ou produits scellés) : nom français ou anglais, numéro
  // (« 138 », « 138/103 ») ou extension. Chaque résultat dit la page du classeur, la rangée et la place, dans l'ordre choisi
  // (Prix, Nom, Par extension, Numéro). Un appui ouvre le classeur à cette page et fait briller la carte.
  // Ce module partage la portée des autres : ses noms commencent par PLC_ ou plc.
  const PLC_MAX = 40, PLC_ORD = ['à gauche', 'au milieu', 'à droite'], PLC_ROW = ['en haut', 'au milieu', 'en bas'];
  // Rangée et colonne du i-ème article d'une page : en « Par extension », chaque extension commence une nouvelle rangée.
  const plcCell = (i, per, starts) => {
    let row = 0, col = -1;
    for (let j = i - i % per; j <= i; j++) { if (col === 2 || (col >= 0 && starts(j))) { row++; col = 0; } else col++; }
    return { page: Math.floor(i / per) + 1, row: row, col: col };
  };
  const plcText = c => 'Page ' + c.page + ' · ' + (c.row < 3 ? (c.row === 1 ? 'rangée du milieu' : PLC_ROW[c.row]) : (c.row + 1) + 'ᵉ rangée') + ', ' + PLC_ORD[c.col];
  const plcWords = q => fold(q).split(/\s+/).filter(Boolean);
  // Un mot « 138/103 » ou « 138 » doit être le numéro de la carte (zéros de tête ignorés) ; les autres mots, dans le nom ou l'extension.
  const plcHit = (p, words) => {
    const num = String(p.num || '').split('/')[0].replace(/^0+(?=.)/, '').toLowerCase(), hay = fold([p.name, p.en, p.setName, p.sub, p.num].join(' '));
    return words.every(w => { const m = /^#?0*(\d+)(?:\/\w+)?$/.exec(w); return m && p.type !== 'sealed' ? num === m[1] || (m[1].length > 2 && hay.indexOf(w) >= 0 && !num) : hay.indexOf(w) >= 0; });
  };
  // list : articles du classeur dans leur ordre ; starts(j) : l'article j commence une extension ; tile : vignette.
  Component.prototype.binderFind = function (s, list, sealed, per, starts, tile) {
    const q = String(s.hbq || ''), words = plcWords(q), on = words.length > 0;
    const hits = on ? list.map((e, i) => ({ e: e, i: i })).filter(h => plcHit(h.e.p, words)) : [];
    const go = (i, label) => {
      const page = Math.floor(i / per);
      this.setState({ hbFull: null, hbq: '', hbTurn: null, [sealed ? 'hbsp' : 'hbcp']: page });
      // La page du classeur peut mettre un moment à s'afficher sur un téléphone lent : plusieurs essais.
      let tries = 0;
      const find = () => {
        const sec = document.querySelector('section[aria-label="Mon classeur"]');
        const el = sec && [...sec.querySelectorAll('[role="tabpanel"] .pkm-hk-grid button, [role="tabpanel"] .pkm-vit button')][i - page * per];
        if (!el || document.querySelector('section.pkm-hf')) { if (++tries < 30) setTimeout(find, 120); return; }
        el.scrollIntoView({ block: 'center' });
        el.classList.add('pkm-plc-here');
        el.focus({ preventScroll: true });
        setTimeout(() => el.classList.remove('pkm-plc-here'), 3600);
      };
      setTimeout(find, 200);
    };
    return {
      q: q, on: on, off: !on, holder: sealed ? 'Où est mon produit ? Nom, extension…' : 'Où est ma carte ? Nom, numéro…',
      label: sealed ? 'Chercher un produit dans mon classeur' : 'Chercher une carte dans mon classeur',
      onQ: e => this.setState({ hbq: e.target.value }), clear: () => this.setState({ hbq: '' }),
      status: !on ? '' : !hits.length ? (sealed ? 'Ce produit n’est pas dans ton classeur.' : 'Cette carte n’est pas dans ton classeur.')
        : hits.length > PLC_MAX ? 'Les ' + PLC_MAX + ' premiers résultats sur ' + hits.length + ' : précise ta recherche.' : hits.length + (hits.length > 1 ? ' résultats' : ' résultat') + ' · touche pour y aller',
      rows: hits.slice(0, PLC_MAX).map(h => {
        const t = tile(h.e), where = plcText(plcCell(h.i, per, starts));
        return { img: t.photo || t.img || t.logo || '', srcset: t.photo ? '' : t.srcset || '', name: h.e.p.name, flag: t.flag, graded: !!t.graded, grade: t.gradeName || '', qty: h.e.q > 1 ? t.qty : '',
          sub: [h.e.p.setName || '', h.e.p.numShort ? 'n° ' + h.e.p.numShort : ''].filter(Boolean).join(' · ') || t.sub, where: where,
          aria: h.e.p.name + ', ' + where + '. Voir cette page du classeur', go: () => go(h.i) };
      })
    };
  };
