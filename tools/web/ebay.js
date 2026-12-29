
  // ——— Annonces eBay de la fiche (2026-12-13, « go » du porteur : fil d'annonces eBay officiel) ———
  // Bloc « Annonces eBay » de la fiche d'une carte ou d'un produit scellé, sous « Prix du marché » : annonces eBay France
  // en cours (photo, titre, prix demandé, livraison), lues par la fonction du serveur « ebay » (API officielle Browse
  // d'eBay, tools/supabase/functions/ebay) ; aucun scraping, aucune clé dans l'app.
  // Licence eBay : ces annonces ne comptent JAMAIS dans la cote et ne sont mêlées à aucun autre prix (bloc séparé,
  // toujours « prix demandé ») ; rien n'est gardé sur l'appareil ni en base, seulement en mémoire le temps de la session
  // (10 minutes). Chaque annonce ouvre eBay ; liens affiliés eBay Partner Network quand la campagne est réglée sur le
  // serveur (mention « Liens affiliés » alors affichée).
  // Ce module partage la portée des autres : ses noms commencent par EB / eb.
  const EB = { memo: new Map(), busy: new Set(), TTL: 10 * 60e3, ERR_TTL: 60e3, MAX: 8 };
  const ebEur = (n, cur) => (cur && cur !== 'EUR' ? Number(n).toFixed(2).replace('.', ',') + ' ' + cur
    : (Math.round(Number(n) * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' €');
  // Recherche envoyée au serveur : carte = nom imprimé + numéro (cardSearch, catalog.js), scellé = son nom.
  // Règles de tri des annonces (2026-12-13, porteur : « certaines cartes ne sont pas parfaitement calibrées par rapport à
  // la carte d'origine », Mew B/RGB du 30ᵉ qui montrait un Mew-EX N&B et un Mew 120/124) : le serveur ne garde que les
  // titres qui portent le bon numéro imprimé, le nom du Pokémon (français ou anglais), les mots de la variante
  // (couleur d'un Mew RGB, « 30 ans » d'une réimpression…), sans mot interdit (autre réimpression, boîte vide…), et pas
  // dans une autre langue pour une carte française. Rien de sûr : « Aucune annonce correspondante » plutôt qu'une fausse.
  const EB_STOP = new Set(['mega', 'ex', 'gx', 'v', 'vmax', 'vstar', 'de', 'la', 'le', 'les', 'du', 'des', 'd', 'l', 'team', 'rocket', 'star',
    'prism', 'lv', 'x', 'y', 'break', 'obscur', 'radieux', 'radiant', 'dark', 'light', 'brillant', 'shining', 'alola', 'galar', 'hisui', 'paldea', 'of', 'the', 'and', 'et']);
  const ebNorm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  // Mot principal d'un nom (« Méga-Rayquaza-ex » → rayquaza, « Mewtwo-ex de la Team Rocket » → mewtwo).
  const ebMain = t => ebNorm(t).split(' ').filter(w => w.length > 1 && !EB_STOP.has(w)).sort((a, b) => b.length - a.length)[0] || '';
  const EB_REPRINT = ['celebrations', 'celebration', '25th', '25 ans', '25eme', '30 ans', '30th', '30e', '30eme', '30c', '30cfr', 'collection classique', 'classic collection'];
  const EB_30 = ['30 ans', '30th', '30e', '30eme', '30c', '30cfr', 'anniversaire', 'anniversary', 'classique', 'classic'];
  const EB_RGB = { R: ['r/rgb', 'rouge', 'red'], G: ['g/rgb', 'vert', 'verte', 'green'], B: ['b/rgb', 'bleu', 'blue'] };
  const EB_TYPE = {
    ETB: ['etb', 'coffret dresseur', 'dresseur d elite', 'elite trainer'], DSP: ['display', '36 boosters', 'booster box'],
    BDL: ['lot de boosters', 'bundle', '6 boosters'], TIN: ['tin', 'boite', 'mini boite', 'pokebox'], UPC: ['ultra premium', 'upc'],
    DCK: ['deck', 'boitier', 'strategies'], BST: ['booster', 'boosters']
  };
  const EB_EMPTY = ['vide', 'empty', 'sans booster', 'sans boosters', 'factice', 'boite seule', 'emballage'];
  EB.spec = function (p, sealed) {
    if (sealed) {
      const set = ebNorm(p.setName), name = String(p.name || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
      // Plusieurs exemplaires vendus ensemble (« Lot de 2 Bundle ») : prix d'un autre produit.
      const all = [], none = EB_EMPTY.concat(['lot de 2', 'lot de 3', 'lot de 4', 'lot de 5', 'x2', 'x3', 'x4', '2x', '3x', '4x']);
      if (EB_TYPE[p.code]) all.push(EB_TYPE[p.code]);
      if (/^30e? anniversaire$|^30 anniversaire$/.test(set) || /30.?anniversaire/.test(ebNorm(name))) all.push(EB_30);
      else if (set && ebNorm(name).includes(set)) all.push([set]);
      else { const m = ebMain(name.replace(/^(coffret|collection|boite|mini boite|deck|lot de boosters|display|booster)\s+/i, '')); if (m) all.push([m]); }
      // Produit à part entière : ni lot mêlé à autre chose, ni kit d'avant-première, ni booster vendu seul.
      if (p.code !== 'BDL' && p.code !== 'BST') none.push('lot', 'kit', 'avant premiere', '1 booster', '1x booster', 'booster seul');
      if (p.code === 'DSP') none.push('demi display', 'demi', 'half', '18 boosters');
      if (p.code === 'ETB') none.push('pokemon center');
      const q = p.code === 'ETB' && p.setName ? 'ETB ' + p.setName : name;
      return { q: q, all: all, none: none, fr: true, num: '' };
    }
    const fr = String(p.lang || 'FR').toUpperCase() === 'FR';
    const names = [ebMain(p.name), ebMain(p.en)].filter((w, i, a) => w && a.indexOf(w) === i);
    const all = names.length ? [names] : [], none = [];
    let q = cardSearch(p), num = String(p.numShort || '');
    const rgb = /^[RGB]$/.test(num) && p.set === '30th';
    if (rgb) { all.push(['rgb']); all.push(EB_RGB[num]); none.push(...EB_RGB[num === 'R' ? 'G' : 'R'].slice(0, 1), ...EB_RGB[num === 'B' ? 'G' : 'B'].slice(0, 1)); num = ''; q = (p.name || '') + ' RGB 30 ans'; }
    else if (p.reprintOf || /^30th-c-/.test(p.id || '')) { all.push(EB_30); q += ' 30 ans'; }
    else if (/^cel25c/.test(p.set || '')) { all.push(['celebrations', 'celebration', '25 ans', '25th', 'classique', 'classic']); q += ' Celebrations'; }
    // Cartes d'avant 2025 seulement (celles que le 30ᵉ et Célébrations ont réimprimées) : une promo récente vendue dans un
    // coffret des 30 ans (Mew MEP 105) garde ses annonces « 30 ans ».
    else if (p.set !== '30th' && !/^cel25/.test(p.set || '') && String((TCG.doc && TCG.doc.sets[p.set] || [])[2] || '9999') < '2025') none.push(...EB_REPRINT);
    // Numéro sans chiffre ni lettre utile (« ? ») : pas de règle de numéro.
    if (!/[0-9]/.test(num)) num = '';
    return { q: q, all: all, none: none, fr: fr, num: num };
  };
  // Carte anglaise ou japonaise (2026-12-29, porteur : même interface que le français) : numéro de cette version, nom du
  // Pokémon et mot de la langue exigés dans le titre. Le mot de la langue n'est pas envoyé à eBay (les vendeurs écrivent
  // « EN », « Anglais », « JAP »…) : il sert au tri. Numéro japonais inconnu : pas d'annonce au hasard, seulement le lien.
  const EB_LANG = { en: ['english', 'eng', 'en', 'anglais', 'anglaise', 'uk', 'us', 'usa'], ja: ['japanese', 'jap', 'jp', 'jpn', 'japonais', 'japonaise', 'japan', 'japon'] };
  EB.specLang = function (p, lang, jnum) {
    const s = EB.spec(Object.assign({}, p, lang === 'ja' ? { numShort: jnum || '', reprintOf: '', id: '', set: 'jp' } : {}), false);
    if (lang === 'ja') s.none = [];
    s.q = langSearch(p, lang, jnum).replace(/ (English|Japanese)$/, '');
    s.all = s.all.concat([EB_LANG[lang]]); s.none = s.none.concat(EB_LANG[lang === 'ja' ? 'en' : 'ja'].filter(w => w.length > 2)); s.fr = false;
    s.link = langSearch(p, lang, jnum); s.skip = lang === 'ja' && !jnum;
    return s;
  };
  EB.query = (p, sealed) => String(EB.spec(p, sealed).q || '').replace(/\s+/g, ' ').trim();
  EB.params = s => '&num=' + encodeURIComponent(s.num || '') + '&all=' + encodeURIComponent(s.all.map(g => g.join('|')).join(';'))
    + '&none=' + encodeURIComponent(s.none.join('|')) + (s.fr ? '&fr=1' : '');
  EB.load = function (app, key, kind, q, extra) {
    if (EB.busy.has(key) || typeof Cloud === 'undefined' || !Cloud.url || !Cloud.key) return;
    EB.busy.add(key);
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, t = ctl ? setTimeout(() => ctl.abort(), 15000) : 0;
    fetch(Cloud.url + '/functions/v1/ebay/search?kind=' + kind + '&q=' + encodeURIComponent(q) + (extra || ''), { headers: { apikey: Cloud.key, Authorization: 'Bearer ' + Cloud.key }, signal: ctl ? ctl.signal : undefined })
      .then(r => r.json().catch(() => null).then(j => {
        if (r.ok && j && j.ok && Array.isArray(j.items)) EB.memo.set(key, { at: Date.now(), items: j.items, aff: !!j.affiliate, more: j.more || '', fr: !!j.fr });
        else EB.memo.set(key, { at: Date.now(), err: (j && j.code === 'no_keys') ? 'Les annonces eBay arrivent très bientôt.' : (j && j.error) || 'Impossible de charger les annonces eBay.', off: !!(j && j.code === 'no_keys') || r.status === 404 });
      }))
      .catch(() => EB.memo.set(key, { at: Date.now(), err: 'Impossible de charger les annonces eBay. Vérifie ta connexion.' }))
      .finally(() => {
        clearTimeout(t); EB.busy.delete(key);
        if (EB.memo.size > 60) EB.memo.delete(EB.memo.keys().next().value);
        try { app.setState({ ebTick: Date.now() }); } catch (e) { /* fiche fermée */ }
      });
  };
  // Vue du bloc pour la fiche (fiView, fiche.js). Rien pour les articles de démo sans vraie référence.
  // open : bloc déplié sous la ligne eBay du prix du marché (2026-12-14). Fermé, rien n'est demandé au serveur.
  EB.view = function (app, p, sealed, open, lang, jnum) {
    const off = { show: false, items: [] };
    if (!p || (!sealed && !p.tcg) || (sealed && !p.real)) return off;
    const other = !sealed && (lang === 'en' || lang === 'ja'), spec = other ? EB.specLang(p, lang, jnum) : EB.spec(p, sealed), q = String(spec.q || '').replace(/\s+/g, ' ').trim(), extra = EB.params(spec);
    if (q.length < 2) return off;
    const kind = sealed ? 'sealed' : 'card', key = kind + '|' + q.toLowerCase() + extra;
    let m = EB.memo.get(key);
    if (m && Date.now() - m.at > (m.err ? EB.ERR_TTL : EB.TTL)) { EB.memo.delete(key); m = null; }
    // Demandé dès l'ouverture de la fiche, même replié (2026-12-18) : nombre d'annonces sur la flèche, bloc caché si la fonction manque.
    if (spec.skip) m = { items: [], at: Date.now() };
    else if (!m) EB.load(app, key, kind, q, extra);
    // Serveur sans la fonction « ebay » (pas encore installée) : bloc caché plutôt qu'une erreur.
    if (m && m.off) return off;
    const items = m && m.items ? m.items.slice(0, EB.MAX).map(it => ({
      key: it.id, title: it.title, price: ebEur(it.price, it.cur), href: it.url, img: it.img || '', hasImg: !!it.img,
      ship: it.ship === 0 ? 'Livraison gratuite' : typeof it.ship === 'number' ? '+ ' + ebEur(it.ship, it.cur) + ' de livraison' : '',
      hasShip: typeof it.ship === 'number', cond: it.cond || '', hasCond: !!it.cond,
      aria: 'Voir l’annonce ' + it.title + ' sur eBay, ' + ebEur(it.price, it.cur) + ' (nouvelle page)'
    })) : [];
    const loading = !m;
    const empty = spec.skip ? 'Numéro de la carte japonaise inconnu : ouvre la recherche eBay ci-dessous.' : loading ? 'Recherche des annonces eBay…' : m.err ? m.err : !items.length ? 'Aucune annonce eBay correspondant exactement à ' + (sealed ? 'ce produit' : other ? (lang === 'ja' ? 'la carte japonaise' : 'la carte anglaise') : 'cette carte') + ' en ce moment.' : '';
    const more = other ? 'https://www.ebay.fr/sch/i.html?_nkw=' + encodeURIComponent(spec.link) : (m && m.more) || 'https://www.ebay.fr/sch/i.html?_nkw=' + encodeURIComponent(q + (/pok[eé]mon/i.test(q) ? '' : ' pokemon'));
    const nb = m && m.items ? Math.min(m.items.length, EB.MAX) : -1;
    return {
      show: true, open: !!open, items: items, hasCount: nb > 0, count: nb + (nb > 1 ? ' annonces' : ' annonce'),
      togLabel: open ? 'Masquer les annonces eBay' : 'Voir les annonces eBay' + (nb > 0 ? ' (' + nb + ')' : ''),
      togCls: 'pkm-fm-tog pkm-fm-tog-eb' + (open ? ' pkm-fm-tog-on' : ''), hasItems: items.length > 0, loading: loading, isEmpty: !!empty, empty: empty,
      retry: !!(m && m.err), doRetry: () => { EB.memo.delete(key); try { app.setState({ ebTick: Date.now() }); } catch (e) { /* fiche fermée */ } },
      sub: items.length ? (m.fr ? 'Vendeurs en France · prix demandés' : 'Livrables en France · prix demandés') : 'Annonces en cours sur eBay.fr',
      moreUrl: more, moreLabel: 'Voir toutes les annonces sur eBay',
      foot: 'Prix demandés par les vendeurs eBay, jamais comptés dans la cote Dropicards. Dropicards ne vend rien : l’achat se fait sur eBay.',
      aff: !!(m && m.aff), affNote: 'Liens affiliés : Dropicards peut recevoir une commission d’eBay, sans frais en plus pour toi.'
    };
  };
  try { if (/[?&]debug\b/.test(location.search)) { window.__pkmEb = EB; EB.item = id => TCG.item(id); } } catch (e) { /* adresse sans paramètres */ }

  // ——— Bloc « Annonces Vinted » de la fiche (2026-12-14, porteur : « comme sur eBay, où on voit visuellement quelques
  // cartes avant d'appuyer et être redirigé ; juste une nouvelle interface de lien de redirection »). Vinted n'a pas d'API
  // publique et bloque les robots (403, docs/42) : on ne lit RIEN chez Vinted. Les vignettes montrent le visuel Dropicards
  // de la carte (ou du produit) et chacune ouvre une recherche exacte sur Vinted (vintedLink, catalog.js) : toutes les
  // annonces, puis, pour une carte, les versions gradées PSA, PCA et CCC (2 × 2). Aucun prix affiché : rien n'est mêlé à la cote.
  const VT = {};
  VT.view = function (p, sealed, img, open, lang, jnum) {
    const off = { show: false, tiles: [] };
    if (!p || (!sealed && !p.tcg) || (sealed && !p.real)) return off;
    const base = String(p.tcg ? (lang === 'en' || lang === 'ja' ? langSearch(p, lang, jnum) : cardSearch(p)) : p.name || '').replace(/\s+/g, ' ').trim();
    if (base.length < 2) return off;
    const what = sealed ? 'ce produit' : 'cette carte';
    const list = [{ k: 'all', label: 'Toutes', sub: 'Recherche exacte', q: base, badge: '' }];
    if (!sealed) {
      list.push({ k: 'psa', label: 'Gradées PSA', sub: 'Version en étui', q: base + ' PSA', badge: 'img/grading/psa-color.png' });
      list.push({ k: 'pca', label: 'Gradées PCA', sub: 'Version en étui', q: base + ' PCA', badge: 'img/grading/pca.png' });
      // CCC (2026-12-14, porteur) : logo blanc, posé sur une étiquette sombre.
      list.push({ k: 'ccc', label: 'Gradées CCC', sub: 'Version en étui', q: base + ' CCC', badge: 'img/grading/ccc.svg', dark: true });
    }
    const tiles = list.map(t => ({
      key: t.k, label: t.label, sub: t.sub, href: vintedLink(t.q), img: img || '', hasImg: !!img,
      badge: t.badge, hasBadge: !!t.badge, slab: !!t.badge,
      cls: 'pkm-vtl-card' + (t.badge ? ' pkm-vtl-graded' : '') + (t.dark ? ' pkm-vtl-dark' : '') + (sealed ? ' pkm-vtl-sealed' : ''),
      aria: t.label + ' de ' + (p.name || what) + ' sur Vinted (nouvelle page)'
    }));
    return {
      show: true, open: !!open, tiles: tiles,
      togLabel: open ? 'Masquer les annonces Vinted' : 'Voir les annonces Vinted',
      togCls: 'pkm-fm-tog pkm-fm-tog-vt' + (open ? ' pkm-fm-tog-on' : ''), sub: 'Recherche « ' + base + ' » sur Vinted.fr',
      moreUrl: tiles[0].href, moreLabel: 'Voir les annonces sur Vinted',
      foot: 'Les annonces s’ouvrent sur Vinted. Dropicards ne vend rien et ne compte jamais ces prix dans la cote.'
    };
  };
  try { if (/[?&]debug\b/.test(location.search)) window.__pkmVt = VT; } catch (e) { /* adresse sans paramètres */ }
