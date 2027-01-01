  // ——— Tampon « Édition 1 » (2027-01-01, porteur : « un Lugia sans édition 1 et un Lugia avec édition 1, c'est exactement la même
  // carte, mais ce petit tampon fait monter le prix : qu'il apparaisse sur le visuel, et qu'on puisse le cocher ou décocher
  // sur chaque carte, selon chaque langue ») ———
  // data/ed1.json (tools/visuels/ed1_scan.py, workflow « Tampon Édition 1 ») :
  //   fr, en, ja : { id: [tampon déjà sur le visuel (0/1), x, y, échelle, case] }, points d'une carte de 600 × 825 ;
  //   price : { id: [prix avec, prix sans] } TCGplayer, en euros ; med : { extension: rapport habituel avec / sans }.
  // Le visuel a le tampon et « Édition 1 » est décoché : le coin sans tampon (planche img/ed1/<langue>-<extension>.webp) est posé
  // dessus ; l'inverse : le tampon est posé. Le choix est gardé sur la ligne d'achat (ed : 1 ou 0), seulement s'il diffère du choix
  // par défaut : avec tampon pour le Set de Base français (sa cote est déjà celle du premier tirage), sans tampon ailleurs.
  // Dans les groupes d'exemplaires, l'édition suit la langue : « FR », « FR Éd. 1 », « FR sans tampon ».
  const ED = { d: null, ask: false, SETS: /^(base[1235]|gym[12]|neo[1-4]|ecard\d|ex\d+|dp\d|pl\d|hgss\d|col1|bw\d+|xy\d+|g1|dc1)$/, CW: 64, CH: 48, COLS: 10, TW: 52, TH: 42 };
  const ED_ON = ' Éd. 1', ED_OFF = ' sans tampon', edL = s => String(s || 'FR').slice(0, 2), edK = l => ({ EN: 'en', JP: 'ja' }[edL(l)] || 'fr');
  const edOfKey = s => (String(s).indexOf(ED_ON) > 0 ? 1 : String(s).indexOf(ED_OFF) > 0 ? 0 : null);
  const edLang = l => (l.lang || 'FR') + (l.ed === 1 ? ED_ON : l.ed === 0 ? ED_OFF : '');
  const edDef = (p, lang) => (p && p.set === 'base1' && edL(lang) === 'FR' ? 1 : 0);
  const edKey = (p, lang, ed) => { const l = edL(lang); return ed === null || ed === undefined || ed === edDef(p, l) ? l : l + (ed ? ED_ON : ED_OFF); };
  // Données demandées à la première carte d'une extension concernée.
  const edData = app => {
    if (!ED.d && !ED.ask) {
      ED.ask = true;
      fetch('data/ed1.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : Promise.reject(r.status))).then(j => { ED.d = j; })
        .catch(() => { setTimeout(() => { ED.ask = false; }, 8000); }).then(() => { if (app && app.setState) app.setState({ fiTick: Date.now() }); });
    }
    return ED.d;
  };
  const edRow = (app, p, lang) => { if (!p || !p.tcg || !ED.SETS.test(p.set || '')) return null; const d = edData(app); return (d && d[edK(lang)] && d[edK(lang)][p.id]) || null; };
  // Ce qu'il faut poser sur le visuel. ar : largeur / hauteur de la case (visuel rogné sur les côtés quand elle est plus étroite).
  const edView = (app, p, lang, ed, ar) => {
    const r = edRow(app, p, lang), on = ed === null || ed === undefined ? edDef(p, lang) : ed ? 1 : 0;
    if (!r) return { can: false, on: on, over: false, st: '' };
    const v = { can: true, on: on, over: false, st: '' };
    if (on === r[0]) return v;
    const f = ar ? Math.min(1, ar / (600 / 825)) : 1, pc = n => (n * 100).toFixed(3) + '%', k = r[3] || 1;
    const box = (x, y, w, h) => 'left: ' + pc((x / 600 - (1 - f) / 2) / f) + '; top: ' + pc(y / 825) + '; width: ' + pc(w / 600 / f) + '; height: ' + pc(h / 825) + '; ';
    v.over = true; v.x = r[1]; v.y = r[2];
    if (on) { const ja = edK(lang) === 'ja', ec = ja && /^ecard/.test(p.set), z = ec ? ED.d.te || [34, 30] : ja ? ED.d.tj || [28, 25] : [ED.TW, ED.TH]; v.w = z[0] * k; v.h = z[1] * k; v.bg = 'background: url(img/ed1/tampon' + (ec ? '-jae' : ja ? '-ja' : '') + '.png) center / 100% 100% no-repeat'; }
    else {
      const c = r[4], rows = (ED.d.rows || {})[edK(lang) + '-' + p.set] || 1, px = ED.COLS > 1 ? (c % ED.COLS) / (ED.COLS - 1) : 0, py = rows > 1 ? Math.floor(c / ED.COLS) / (rows - 1) : 0;
      v.x = r[5]; v.y = r[6]; v.w = ED.CW; v.h = ED.CH;
      v.bg = 'background: url(img/ed1/' + edK(lang) + '-' + p.set + '.webp?v=' + (ED.d.v || 1) + ') ' + pc(px) + ' ' + pc(py) + ' / ' + ED.COLS * 100 + '% ' + rows * 100 + '% no-repeat';
    }
    v.st = box(v.x, v.y, v.w, v.h) + v.bg;
    return v;
  };
  // Prix du tampon : rapport avec le prix de la même carte sans choix d'édition, dans la même langue.
  //   anglais : vrais prix TCGplayer avec et sans tampon ; français : la moitié de l'écart américain (les Éditions 1 françaises sont
  //   plus courantes), toujours annoncée comme une estimation ; japonais : aucun prix séparé. Set de Base : premier tirage ou illimité.
  const edRatio = p => { const d = ED.d || {}, q = (d.price || {})[p.id]; return Math.max(1, q && q[0] > 0 && q[1] > 0 ? q[0] / q[1] : (d.med || {})[p.set] || 1); };
  // Cotes « Édition 1 » fixées par le porteur, en euros, état Near Mint : elles remplacent l'estimation (Lugia, 2027-01-01).
  const ED_FIX = { FR: { 'neo1-9': 1546 } };
  const edFix = (p, lang) => (ED_FIX[edL(lang)] || {})[p && p.id] || 0;
  const edFactor = (p, lang, ed, raw) => {
    if (!p || ed === null || ed === edDef(p, lang) || !(raw > 0) || !edRow(valApp, p, lang)) return 1;
    const l = edL(lang);
    if (ed && edFix(p, l)) return edFix(p, l) / raw;
    // Set de Base : Cardmarket sépare le premier tirage (cm) du tirage illimité (cmh) ; en anglais, TCGplayer ne donne que l'illimité.
    if (p.set === 'base1') { const t = ed ? coteBase(p.cm, p.avg30, p.avg7) : typeof p.cmh === 'number' ? p.cmh : 0; return t > 0 ? t / raw : 1; }
    if (!ed || l === 'JP') return 1;
    return l === 'EN' ? edRatio(p) : 1 + (Math.min(4, edRatio(p)) - 1) / 2;
  };
  const edNote = (p, lang, ed) => {
    const l = edL(lang), b = p.set === 'base1';
    if (ed && edFix(p, l)) return 'Édition 1 · cote Dropicards';
    if (ed) return b ? 'Cote du premier tirage' : l === 'EN' ? (((ED.d || {}).price || {})[p.id] || [])[0] > 0 ? 'Édition 1 · TCGplayer' : 'Estimation · Édition 1' : l === 'JP' ? 'Édition 1 · pas de prix à part au Japon' : 'Estimation · Édition 1';
    return b ? 'Tirage illimité, sans tampon' : '';
  };
  // Case à cocher « Édition 1 », la même partout. set(ed) : nouveau choix (null quand c'est celui par défaut).
  const edBox = (app, p, lang, ed, set) => {
    const v = edView(app, p, lang, ed);
    return { show: v.can, on: !!v.on, cls: 'pkm-edb' + (v.on ? ' pkm-edb-on' : ''), sub: v.on ? 'Avec le tampon' : 'Sans le tampon',
      toggle: () => { const n = v.on ? 0 : 1; set(n === edDef(p, lang) ? null : n); } };
  };
  // Carte agrandie : le tampon (ou le coin sans tampon) suit le visuel, même pincé ou glissé.
  let edZ = 0;
  const edZoom = v => {
    if (!v.over) return;
    const my = ++edZ, step = () => {
      const el = document.querySelector('#pkm-zoom .pkm-ed-z'), im = document.querySelector('#pkm-zoom img');
      if (my !== edZ || !el || !im) return;
      const a = im.getBoundingClientRect(), b = el.offsetParent ? el.offsetParent.getBoundingClientRect() : { left: 0, top: 0 }, k = a.width / 600, o = getComputedStyle(im).opacity;
      el.style.cssText = 'left: ' + (a.left - b.left + v.x * k) + 'px; top: ' + (a.top - b.top + v.y * k) + 'px; width: ' + v.w * k + 'px; height: ' + v.h * k + 'px; opacity: ' + (im.complete ? o : 0) + '; ' + v.bg;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
