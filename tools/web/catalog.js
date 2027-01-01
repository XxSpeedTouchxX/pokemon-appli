  // « Ma vitrine » (échanges, Je cherche, messages) mise de côté le 2026-12-30 (porteur : « peut-être plus tard dans l'année ») :
  // rien n'est supprimé (cartes en vitrine et listes gardées sur l'appareil et le serveur), mais plus rien n'est montré ni
  // envoyé. Pour la rouvrir : VIT_OPEN = true. Clé « pkm-vitrine-on » : tests automatiques seulement.
  const VIT_OPEN = false;
  const VIT_ON = VIT_OPEN || (() => { try { return !!navigator.webdriver && localStorage.getItem('pkm-vitrine-on') === '1'; } catch (e) { return false; } })();
  // ——— Catalogue complet TCGdex ———
  // web/data/cards.json est reconstruit chaque jour par GitHub Actions (.github/workflows/tcgdex.yml) :
  // catalogue français, complété par le catalogue anglais (visuels manquants, extensions jamais sorties
  // en français). Les cartes de la maquette restent la collection de démo.
  // - Marché : recherche dans tout le catalogue, et entrée « Toutes les cartes » (extensions, puis grille).
  // - Une carte ouverte ou ajoutée rejoint le catalogue de l'app (état « extra »).
  // - Images : CDN TCGdex (assets.tcgdex.net), jamais stockées chez nous. Vignettes en low.webp
  //   (245 × 337) ; grilles en low ou high.webp selon l'écran (srcset) ; fiche et zoom en high.png
  //   (600 × 825, sans perte), la meilleure qualité que publie TCGdex.
  // - Cartes sans scan TCGdex dans aucune langue : scan anglais pokemontcg.io (chemin « ptcg: », ou « sdx: » pour ses
  //   visuels hébergés chez Scrydex ; petit visuel
  //   dans les grilles, 734 × 1024 sur la fiche) ; sinon une carte « visuel à venir » dessinée par l'app.
  //   Si une image ne charge plus, data-fallback (« drawn:<id> ») affiche la carte dessinée, créée à la demande.
  const TCG = { status: 'loading', doc: null, F: null, rows: [], byId: {}, bySet: {}, setList: [], items: {}, saved: {}, fan: [], dup: new Set() };
  // Sans accents ni casse ; « Pikachu-ex » se trouve aussi avec « pikachu ex ».
  const fold = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[-‐–]/g, ' ').toLowerCase();
  // Raretés comptées comme « ultra rares » pour le profil automatique (ultra rare et au-dessus).
  const UR_RARITY = /^(ultra rare|chromatique ultra rare|illustration spéciale rare|magnifique rare|hyper rare|méga hyper rare|couronne|rare secrète)$/i;
  // Drapeau du Royaume-Uni (2026-12-29, porteur) : image, les bandes diagonales ne se dessinent pas bien en dégradés.
  const FLAG_EN = '#012169 url(img/brand/flag-uk.svg) center / cover no-repeat';
  const LIMIT = 40;
  // Adresses d'images qui n'ont pas chargé (photos et logos) : l'app affiche alors le visuel suivant.
  const BROKEN = new Set();
  // Logo suivant de la cascade d'un logo d'extension (setLogo) : en cas d'échec, l'image passe directement au suivant,
  // sans nouveau rendu de toute l'app (2026-11-20, porteur : frise saccadée quand on remonte vers les anciennes séries).
  const LOGO_NEXT = new Map();
  // Date du jour réelle (heure locale) pour le scellé, le Radar et les Sorties ; ?today=AAAA-MM-JJ pour les tests,
  // ou date simulée par le mode Admin.
  // La collection de démo garde sa date fixe (today() de la maquette).
  // Date simulée par le mode Admin (admin.js) : lue dans la collection enregistrée, avant tout calcul.
  const ADMIN_TODAY = (function () {
    try {
      const a = (JSON.parse(window.localStorage.getItem('pkm-collection-v1') || '{}') || {}).admin || {};
      // Avec le serveur, seul un compte admin garde sa date simulée (cloud.js, admAllowed ; tests automatiques : comme avant).
      const ses = JSON.parse(window.localStorage.getItem('pkm-cloud-session') || 'null');
      if (!navigator.webdriver && !(ses && ses.role === 'admin')) return '';
      return a.on && /^\d{4}-\d{2}-\d{2}$/.test(a.today || '') ? a.today : '';
    } catch (e) { return ''; }
  })();
  const realToday = function () {
    try { const t = new URLSearchParams(location.search).get('today'); if (/^\d{4}-\d{2}-\d{2}$/.test(t || '')) return t; } catch (e) { /* adresse sans paramètres */ }
    if (ADMIN_TODAY) return ADMIN_TODAY;
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  // Langue d'un visuel de repli (même dessin officiel, texte dans une autre langue).
  const VERSION = { FR: 'française', EN: 'anglaise', DE: 'allemande', IT: 'italienne', ES: 'espagnole', PT: 'portugaise', 'PT-BR': 'brésilienne', NL: 'néerlandaise', PL: 'polonaise' };
  const PTCG = 'https://images.pokemontcg.io/', SDX = 'https://images.scrydex.com/pokemon/', ASSETS = 'https://assets.tcgdex.net/';
  // Adresses d'un visuel selon sa source (chemin de cards.json).
  // plain : sans le tampon « Édition 1 » posé par Dropicards (réimpressions des 30 ans, qui reprennent le visuel d'origine).
  function visual(path, plain) {
    if (!path) return null;
    if (path.indexOf('ptcg:') === 0) {
      // Grilles : le petit visuel seulement (le grand pèse jusqu'à 1 Mo) ; fiche et zoom : le grand.
      const b = PTCG + path.slice(5);
      return { img: b + '.png', hi: b + '_hires.png', srcset: '', lang: 'EN', credit: 'pokemontcg.io · haute définition (734 × 1024)' };
    }
    if (path.indexOf('sdx:') === 0) {
      // Nouveaux visuels de pokemontcg.io, hébergés chez Scrydex (2026-11-12) : Règne Delta, Mew RGB des 30 ans.
      const b = SDX + path.slice(4);
      return { img: b + '/small', hi: b + '/large', srcset: '', lang: 'EN', credit: 'pokemontcg.io (Scrydex) · haute définition' };
    }
    // Copie locale (2026-11-20, porteur : visuels du Set de Base ; tools/visuels/mirror_set.py, web/img/local/) : le même
    // visuel TCGdex, servi par dropicards.fr quand le CDN de TCGdex refuse des visuels par rafales. Passe avant le visuel
    // redressé : une copie locale d'une carte redressée n'existe que pour lui poser le tampon « Édition 1 » (2026-11-20,
    // porteur, tools/visuels/stamp_ed1.py).
    const lc = TCG.local && TCG.local[path];
    const rs = TCG.fixR && TCG.fixR.has(path); // restauré d'après le scan anglais (tools/visuels/restore.py) : passe avant la copie locale
    if (lc && !rs && !(plain && TCG.ed1 && TCG.ed1[path])) {
      const k = 'img/local/' + path.replace(/\//g, '_'), lo = k + '-low.webp?v=' + lc, hi = k + '.webp?v=' + lc;
      return { img: lo, hi: hi, srcset: lo + ' 245w, ' + hi + ' 600w',
        lang: (/^([a-z]{2}(?:-[a-z]{2})?)\//.exec(path) || [0, 'fr'])[1].toUpperCase(),
        credit: TCG.ed1 && TCG.ed1[path] ? 'TCGdex · tampon « Édition 1 » posé par Dropicards (scan du tirage illimité)' : 'TCGdex · copie hébergée par Dropicards (600 × 825)' };
    }
    // Photo de travers redressée et recadrée (2026-11-13, porteur : « certaines cartes sont tordues, arrange cela dans
    // le cadrage » ; tools/cadrage/redresse.py, web/img/fix/) : même format que les visuels TCGdex.
    const fx = TCG.fix && TCG.fix[path];
    if (fx && !(rs && plain && TCG.ed1 && TCG.ed1[path])) {
      const k = 'img/fix/' + path.replace(/\//g, '_'), lo = k + '-low.webp?v=' + fx, hi = k + '.webp?v=' + fx;
      return { img: lo, hi: hi, srcset: lo + ' 245w, ' + hi + ' 600w', fixed: true,
        lang: (/^([a-z]{2}(?:-[a-z]{2})?)\//.exec(path) || [0, 'fr'])[1].toUpperCase(), credit: rs ? 'TCGdex · photo française restaurée par Dropicards d’après le scan anglais' : 'TCGdex · photo de la carte redressée et recadrée par Dropicards' };
    }
    const b = /^https?:/.test(path) ? path : ((TCG.doc && TCG.doc.img) || ASSETS) + path;
    return { img: b + '/low.webp', hi: b + '/high.png', srcset: b + '/low.webp 245w, ' + b + '/high.webp 600w',
      lang: (/^([a-z]{2}(?:-[a-z]{2})?)\//.exec(path) || [0, 'fr'])[1].toUpperCase(), credit: 'TCGdex · qualité maximale (PNG 600 × 825)' };
  }
  TCG.visual = visual; // visuel de la carte dans une autre langue (fiche.js, fiLangArt)
  // Carte dessinée en attendant un scan officiel : nom, extension, numéro et rareté, aux couleurs PKM.
  const esc = t => String(t || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const wrap = (t, n) => {
    const lines = [''];
    String(t || '').split(/\s+/).forEach(w => {
      const cur = lines[lines.length - 1];
      if (cur && (cur + ' ' + w).length > n) lines.push(w); else lines[lines.length - 1] = (cur + ' ' + w).trim();
    });
    return lines.slice(0, 2);
  };
  function drawnCard(p) {
    const edge = p.ur ? '#FFD66B' : '#A8B6FF';
    const text = (lines, y, dy, size, attrs) => lines.map((l, i) => '<text x="56" y="' + (y + i * dy) + '" font-size="' + size + '" ' + attrs + '>' + esc(l) + '</text>').join('');
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 825" font-family="Helvetica, Arial, sans-serif">'
      + '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A3B66"/><stop offset="1" stop-color="#0E1729"/></linearGradient></defs>'
      + '<rect width="600" height="825" rx="28" fill="#0B1120"/>'
      + '<rect x="16" y="16" width="568" height="793" rx="22" fill="url(#g)" stroke="' + edge + '" stroke-opacity="0.55" stroke-width="5"/>'
      + text(wrap(p.name, 16), 104, 54, 46, 'font-weight="700" fill="#F3F6FC"')
      + '<rect x="56" y="230" width="488" height="320" rx="18" fill="#0B1120" fill-opacity="0.55" stroke="' + edge + '" stroke-opacity="0.4" stroke-width="3" stroke-dasharray="14 10"/>'
      + '<text x="300" y="380" text-anchor="middle" font-size="36" font-weight="700" fill="#C9D3EA">Visuel à venir</text>'
      + '<text x="300" y="428" text-anchor="middle" font-size="25" fill="#9AA8C3">scan officiel pas encore publié</text>'
      + text(wrap(p.setName, 28), 618, 40, 30, 'font-weight="700" fill="#F3F6FC"')
      + text(['n° ' + p.numShort + (p.rarity ? ' · ' + p.rarity : '')], 708, 0, 26, 'fill="#9AA8C3"')
      + '<text x="544" y="772" text-anchor="end" font-size="34" font-weight="800" fill="' + edge + '">PKM</text></svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }
  const setOf = id => (TCG.doc && TCG.doc.sets[id]) || [id, '', '', '', '', 'fr'];
  // Liens de la fiche vers la bonne carte (2026-11-11, porteur : Groudon ☆ d'EX Espèces Delta, 111/113, « le lien des
  // ventes réussies eBay ouvre une mauvaise carte »).
  // - eBay (jusqu'au 2026-12-02, remplacé par cardSearch ci-dessous) : nom anglais de la carte et numéro imprimé
  //   (« Groudon Star 111/113 »). ☆ devient « Star » (annonces « Groudon Star » et « Groudon Gold Star »), ◇ « Prism »,
  //   δ et les autres symboles sont retirés (eBay ne les lit pas). Plus de « FR » : absent de la plupart des annonces, il
  //   faisait élargir la recherche par eBay à d'autres cartes. Numéro sans total (promos « 045 ») : « Promo » en plus.
  //   Réimpression de la Collection Classique (30 ans) : la recherche d'avant (nom, numéro d'origine, « 30 ans », « FR »).
  const ebayWords = t => String(t || '').replace(/☆/g, ' Star ').replace(/◇/g, ' Prism ')
    .replace(/[^0-9A-Za-zÀ-ÖØ-öø-ÿ'’./ -]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Nom de la rareté écrit dans l'app (2027-01-01, porteur) : « Illustration spéciale rare (ALT) », « Illustration rare (AR) » ;
  // les autres gardent leur nom. Le symbole imprimé sur la carte est donné par svRar (setview.js).
  const rarName = n => { const t = String(n || ''); return /^illustration spéciale rare$/i.test(t) ? t + ' (ALT)' : /^illustration rare$/i.test(t) ? t + ' (AR)' : t; };
  // Recherche eBay et Vinted des fiches (2026-12-03, porteur : « nom du Pokémon sur le haut de la carte + numéro/numéro de
  // la série », ex. « Mega Rayquaza ex 138/103 ») : nom français imprimé, sans accents ni traits d'union, et numéro
  // imprimé ; rien d'autre (plus de mots de langue, d'« Édition 1 » ni de « Promo »). ☆ devient « Star » (ebayWords).
  const cardSearch = p => [ebayWords(String(p.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-\u2010-\u2015]/g, ' ')),
    String(p.numShort || '')].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  // Carte anglaise ou japonaise (2026-12-29, porteur) : « nom anglais numéro/total English » ou « … Japanese ». jnum : numéro
  // imprimé japonais (data/cards-jp.json), différent du français ; inconnu (cartes d'avant 2001), la recherche s'en passe.
  const langSearch = (p, lang, jnum) => [cardSearch({ name: p.en || p.name, numShort: lang === 'ja' ? jnum || '' : p.numShort }),
    lang === 'ja' ? 'Japanese' : 'English'].join(' ').trim();
  // - Vinted (2026-11-14, « go » du porteur) : le fil d'annonces Vinted est bloqué par Vinted (403 anti-robot, docs/42),
  //   on ne contourne pas ce blocage ; à la place, un lien vers la recherche Vinted. Même recherche qu'eBay (carte) ou le
  //   nom (scellé), annonces les plus récentes d'abord. Lien sortant simple : pas d'affiliation, Dropicards ne vend rien.
  //   « pokemon » n'est plus ajouté à la recherche (2026-12-02, porteur : « cela fausse la recherche »).
  const vintedLink = q => {
    const s = String(q || '').replace(/\s+/g, ' ').trim();
    // Adresse en caractères simples (2026-12-29, porteur : « il charge mais la page Vinted ne s'ouvre pas ») : mots séparés
    // par des tirets et « / » écrit %2F, comme Vinted l'écrit lui-même. Vérifié chez Vinted : mêmes annonces qu'avec des
    // espaces (« Charizard-ex-199/165-English », « Mega-Rayquaza-ex-138/103 »). Ni espace (l'app Vinted de l'iPhone les change
    // en « + », et Vinted ne trouve alors plus rien), ni espace insécable (essayé du 3 au 29 décembre).
    return 'https://www.vinted.fr/catalog?search_text=' + encodeURIComponent(s.replace(/[\s\u00A0-]+/g, '-'));
  };
  const vintedQuery = url => { try { return (new URL(url, location.href).searchParams.get('search_text') || '').replace(/-/g, ' '); } catch (e) { return ''; } };
  // - Cardmarket : page du produit quand le catalogue connaît son identifiant (cmid : celui de TCGdex ou des fichiers
  //   publics de Cardmarket ; lien officiel « Products?idProduct= », qui renvoie vers la page de la carte) ; sinon la
  //   recherche Cardmarket par le nom anglais (noms des produits Cardmarket : « Groudon Gold Star »).
  const cmName = t => {
    const s = String(t || '').replace(/\s*☆\s*/g, ' Gold Star ').replace(/\s+/g, ' ').trim();
    return / Star$/.test(s) && !/ (Gold|Prism) Star$/.test(s) ? s.replace(/ Star$/, ' Gold Star') : s;
  };
  const cmLink = p => (p && p.cmid ? 'https://www.cardmarket.com/fr/Pokemon/Products?idProduct=' + encodeURIComponent(p.cmid)
    : 'https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=' + encodeURIComponent(cmName(p && (p.en || p.name))));
  // Collections rattachées à leur extension (2026-10-09, demande du porteur) : la Collection Classique du
  // 30ᵉ Anniversaire s'affiche avec le 30ᵉ Anniversaire, comme sur le site officiel et les autres applis.
  const SET_PARENT = { '30th-c': '30th', cel25cc: 'cel25' };
  const setHome = id => (SET_PARENT[id] && TCG.doc && TCG.doc.sets[SET_PARENT[id]] ? SET_PARENT[id] : id);
  // Cote PKM d'une ligne du catalogue : la même règle que cote().
  // Cote Dropicards = Cardmarket uniquement (2026-10-18, décision du porteur : « uniquement les prix Cardmarket et les
  // ventes réussies eBay », plus TCGplayer ni TCGCSV). Médiane de la tendance et des moyennes 7 et 30 jours Cardmarket
  // de la bonne version : une médiane écarte un pic isolé (Ectoplasma Skyridge : tendance 4 356 €, moyenne 30 jours
  // 2 270 €). Sans prix Cardmarket, pas de cote. Les ventes réussies eBay s'ajouteront dès qu'un accès officiel existe.
  // Une cote recopiée sur plusieurs cartes d'une même extension (erreur de rattachement chez TCGdex, ex. promos XY à
  // 5 550 €) n'est pas comptée : « cote à confirmer ». Les cartes dont les indicateurs Cardmarket divergent de plus de
  // 2,5 fois (marché trop mince) gardent leur cote mais sortent de « Les plus chères ».
  // Nouvelle cote (2026-12-02, porteur : « prends le montant le plus haut et multiplie par 1,25 pour toutes les valeurs
  // Cardmarket ») : le plus haut des 3 prix Cardmarket (tendance, moyennes 7 et 30 jours) × 1,25, pour les cartes et le
  // scellé ; une cote « à confirmer » trop haute (c30) part de la moyenne 30 jours, × 1,25 aussi. La ligne « Cardmarket »
  // du « Prix du marché » garde le vrai prix (choix du porteur) ; eBay et Vinted partent du même prix le plus haut
  // (fiche.js, FM_EST). Remplace la médiane du 2026-10-16.
  // Cote du 2027-01-01 (porteur : « ne prends plus en compte les ajouts de pourcentage ; prends la cote Cardmarket "moyenne des
  // 30 jours" pour toutes les cartes de toutes les langues ») : moyenne des ventes Cardmarket sur 30 jours, telle quelle (sans × 1,25),
  // sinon moyenne 7 jours, sinon tendance. Remplace les règles ci-dessus, sauf pour les cartes relevées sur eBay (COTE_EBAY_ON).
  // Le même jour (porteur : « tu m'enlèves la moyenne des 30 j pour mettre la tendance sur toutes les cartes ») : tendance Cardmarket,
  // telle quelle, sinon moyenne 7 jours, sinon moyenne 30 jours ; les cotes « à confirmer » (c30) aussi. Relevés eBay inchangés.
  const COTE_SPREAD = 2.5, COTE_MULT = 1;
  const coteNum = v => typeof v === 'number' && v > 0;
  function coteBase(cm, a30, a7) {
    return [cm, a7, a30].find(coteNum) || 0;
  }
  const coteMed = (cm, a30, a7) => coteBase(cm, a30, a7) * COTE_MULT;
  // Cote arrondie (2026-12-27, porteur) : à l'euro le plus proche dès 20 € (449,40 → 449, 449,50 → 450), au dixième en
  // dessous (16,76 → 16,80) ; sous 5 centimes, le centime est gardé (sinon 0 €). Cartes (valeurs selon l'état
  // et la note comprises) et produits scellés ; les vrais prix relevés (Cardmarket, eBay) gardent leurs centimes.
  function coteRound(v) { const c = Math.round(v * 100) / 100; return c >= 20 ? Math.round(c) : c < 0.05 ? c : Math.round(c * 10 + 1e-9) / 10; }
  function cardVal(p, v) { return p && typeof v === 'number' && v > 0 ? coteRound(v) : v; }
  const coteSpread = (cm, a30, a7) => { const k = [cm, a30, a7].filter(coteNum); return k.length > 1 ? Math.max(...k) / Math.min(...k) : 1; };
  // Cote « à confirmer » plus de 3 fois au-dessus de TCGplayer (c30 = 1, tools/tcgdex/build_index.py, cap_doubtful ;
  // 2026-11-13) : seulement signalée dans la fiche depuis le 2027-01-01 (la moyenne 30 jours la remplaçait avant).
  // Cote d'après les ventes eBay relevées (2026-12-27, porteur : prix moyen eBay × 0,95 pour toutes les cartes relevées) :
  // toutes les cartes de web/data/ebay-sold.json, × son « coef », mises par le build, sans limite de durée (porteur, 2026-12-31) : retirer la carte du fichier pour revenir à
  // celle de Cardmarket. La ligne Cardmarket du « Prix du marché » garde son vrai prix (coteRef).
  const COTE_EBAY = __COTE_EBAY__;
  // Gardées le 2027-01-01 (porteur : « sur les 248 cartes, tu gardes les cotes eBay ») ; toutes les autres cartes : tendance
  // Cardmarket. false : ces cartes passent aussi à Cardmarket.
  const COTE_EBAY_ON = true;
  const coteEbay = id => { const v = COTE_EBAY_ON && COTE_EBAY[id]; return v ? v[0] : 0; };
  // Carte sans prix Cardmarket (2027-01-01, porteur : « corrige-moi toutes les cartes qui n'ont pas de prix ») : prix estimé (est,
  // tools/cardmarket/estimate.py), toujours affiché « Estimation » dans la fiche, jamais dans « Les plus chères ».
  const coteEst = (r, F) => F.est !== undefined && coteNum(r[F.est]) ? r[F.est] : 0;
  function coteOf(r, F) { return coteEbay(r[F.id]) || (coteEst(r, F) ? r[F.est] * COTE_MULT : TCG.dup.has(r[F.id]) ? 0 : coteMed(r[F.cm], r[F.avg30], r[F.avg7])); }
  // Marché assez régulier pour figurer dans « Les plus chères ».
  const coteSteady = (r, F) => coteSpread(r[F.cm], r[F.avg30], r[F.avg7]) <= COTE_SPREAD;
  // Cote confirmée (2026-11-01, porteur : « il en manque dans Les plus chères ») : marché mince (cote douteuse ou
  // écart entre les prix), mais la cote Cardmarket est à moins de 2 fois du prix TCGplayer de la même carte. Ex. :
  // Latias et Latios GX sm9-170, 2 525 € (TCGplayer 3 506 €). TCGplayer ne sert que de repère : la cote reste Cardmarket.
  const COTE_CONFIRM = 2;
  const coteConfirmed = (r, F) => { const k = coteOf(r, F), t = r[F.tcp]; return k > 0 && coteNum(t) && k <= COTE_CONFIRM * t && t <= COTE_CONFIRM * k; };
  // Carte retenue dans les classements (« Les plus chères », cartes d'un Pokémon) : cote sûre, ou confirmée.
  const coteRanked = (r, F) => !coteEst(r, F) && (!(F.q !== undefined && r[F.q] === 1) && coteSteady(r, F) || coteConfirmed(r, F));

  TCG.load = function (doc) {
    const F = {};
    doc.fields.forEach((k, i) => { F[k] = i; });
    TCG.doc = doc; TCG.F = F; TCG.items = {}; TCG.byId = {}; TCG.bySet = {};
    TCG.rows = doc.cards.map(r => {
      const set = setOf(r[F.set]);
      return { r: r, name: fold(r[F.name]), hay: fold([r[F.name], set[0], set[1], r[F.num], r[F.rarity]].join(' ')) };
    });
    TCG.rows.forEach(x => {
      TCG.byId[x.r[F.id]] = x;
      const sid = setHome(x.r[F.set]);
      (TCG.bySet[sid] = TCG.bySet[sid] || []).push(x);
    });
    // Extension regroupée : ses propres cartes d'abord, puis celles de la collection rattachée.
    Object.keys(TCG.bySet).forEach(sid => {
      const list = TCG.bySet[sid];
      if (list.some(x => x.r[F.set] !== sid)) TCG.bySet[sid] = list.filter(x => x.r[F.set] === sid).concat(list.filter(x => x.r[F.set] !== sid));
    });
    // Extensions, des plus récentes aux plus anciennes.
    TCG.setList = Object.keys(doc.sets).filter(id => TCG.bySet[id]).map(id => {
      const s = doc.sets[id];
      return { id: id, name: s[0], serie: s[1], date: FR_DATES[id] || s[2], dateUs: s[2], dateFr: !!FR_DATES[id], logo: s[3], official: s[4] || '', lang: String(s[5] || 'fr').toUpperCase(), n: TCG.bySet[id].length, key: fold([s[0], s[1], id].join(' ')) };
    }).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    // Bandeau du Marché : les trois cartes les plus cotées de la dernière extension française.
    const last = TCG.setList.find(e => e.lang === 'FR' && TCG.bySet[e.id].some(x => x.r[F.img]));
    TCG.fan = last ? TCG.bySet[last.id].filter(x => x.r[F.img]).sort((a, b) => coteOf(b.r, F) - coteOf(a.r, F)).slice(0, 3).map(x => x.r[F.id]) : [];
    // Même cote Cardmarket (tendance, moyennes 30 j et 7 j) sur plusieurs cartes d'une extension : rattachement erroné.
    TCG.dup = new Set();
    const seen = {};
    doc.cards.forEach(r => {
      if (!(r[F.cm] >= 20)) return;
      const k = [r[F.set], r[F.cm], r[F.avg30], r[F.avg7]].join('|');
      (seen[k] = seen[k] || []).push(r[F.id]);
    });
    Object.keys(seen).forEach(k => { if (seen[k].length > 1) seen[k].forEach(id => TCG.dup.add(id)); });
    TCG.status = 'ready';
  };
  // Carte TCGdex au format des articles de la maquette (mêmes champs de prix : cm, low, ebay, tcp, avg30),
  // construite à partir d'une ligne de cards.json (champs F, extension set).
  // Collection Classique du 30ᵉ Anniversaire (2026-10-17, demande du porteur) : TCGdex n'a aucun scan de ces 30
  // réimpressions. Chacune reprend exactement une carte d'origine (même dessin, même numéro imprimé, seul le logo des
  // 30 ans change) : la liste officielle, dans l'ordre TCGdex 30th-c-001 à 030, donne la carte d'origine, dont on
  // affiche le visuel et le numéro (« 4/102 »). Source : liste officielle relayée par Cardrake et TCG Collector.
  const CLASSIC_30 = ['base1-4', 'ex1-5', 'ex11-11', 'bw10-11', 'gym1-18', 'ex7-19', 'neo1-25', 'sm9-33', 'xy9-41', 'dp6-43',
    'pl1-47', 'swsh4-50', 'sm4-57', 'base1-58', 'gym2-69', 'bw6-85', 'sm1-89', 'hgss4-94', 'hgss4-99', 'hgss4-100',
    'bw3-101', 'dp4-106', 'xy5-106', 'neo4-106', 'ex10-108', 'swsh8-114', 'swsh9-123', 'swsh1-138', 'ecard2-149', 'sv02-203'];
  // Bord doré des vraies réimpressions (2026-11-08, porteur, d'après sa photo) : visuel d'origine au bord redessiné
  // (web/img/c30/, tools/c30/gold.mjs), liste mise par le build.
  const C30_GOLD = new Set(__C30_GOLD__);
  // Date de sortie en France de chaque extension (calendrier JCC, mise par le build) ; « 2001-03 » = mois seulement.
  const FR_DATES = __FR_DATES__;
  const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const setDateText = d => !d ? '' : d.length === 7 ? MOIS_FR[Number(d.slice(5, 7)) - 1] + ' ' + d.slice(0, 4) : d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
  const reprintOf = id => { const m = /^30th-c-(\d{3})$/.exec(id); return m ? CLASSIC_30[Number(m[1]) - 1] || null : null; };
  function buildItem(id, r, F, set) {
    // Collection Classique (30ᵉ) : la carte d'origine donne visuel, numéro et rareté, même si le catalogue a trouvé un
    // visuel de réimpression (imgFrom, 2026-11-01) ; un vrai scan TCGdex de la réimpression passe avant.
    // Un scan anglais pokemontcg.io (« ptcg: », « sdx: », ajoutés le 2026-11-12) n'est pas un scan TCGdex : la carte
    // d'origine garde la main (numéro « 4/102 », rareté, bord doré), comme décidé le 2026-10-17.
    const fromCat = !!(TCG.doc && TCG.doc.imgFrom && TCG.doc.imgFrom[id]) || /^(ptcg|sdx):/.test(String(r[F.img] || ''));
    const orig = reprintOf(id), ox = orig && (!r[F.img] || fromCat) && TCG.byId ? TCG.byId[orig] : null;
    const ov = ox ? { r: ox.r, set: setOf(ox.r[TCG.F.set]) } : null;
    const v = visual((ov ? ov.r[TCG.F.img] : '') || r[F.img] || '', !!ov), num = String(r[F.num] || ''), official = set[4] || '';
    const rarity = ov && (!r[F.rarity] || r[F.rarity] === 'Sans Rareté') ? 'Collection Classique' : r[F.rarity] || '';
    // Carte en anglais : extension sans version française, ou carte ajoutée depuis la version anglaise (champ lang).
    const lang = F.lang !== undefined && r[F.lang] ? String(r[F.lang]).toUpperCase() : String(set[5] || 'fr').toUpperCase();
    const onum = ov ? String(ov.r[TCG.F.num] || '') : '';
    const numShort = ov ? onum + (ov.set[4] && /^\d+$/.test(onum) ? '/' + ov.set[4] : '') : num + (official && /^\d+$/.test(num) ? '/' + official : '');
    let seed = 0;
    for (let i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) % 9973;
    const p = {
      id: id, tcg: true, type: 'card', code: 'CRT', name: r[F.name], rarity: rarity, ur: UR_RARITY.test(rarity),
      num: num, numShort: numShort, numLabel: 'n° ' + numShort,
      sub: [rarName(rarity) || 'Rareté non renseignée', set[0], 'n° ' + numShort].join(' · ') + (lang === 'EN' ? ' · EN' : ''),
      setName: set[0], set: r[F.set], lang: lang, imgLang: v ? v.lang : '', credit: v ? v.credit : 'Carte dessinée par PKM en attendant le scan officiel',
      img: v ? v.img : '', imgHi: v ? v.hi : '', srcset: v ? v.srcset : '',
      fallback: 'drawn:' + id, fallbackHi: 'drawn:' + id,
      logo: '', grade: null, release: null,
      cm: r[F.cm], low: r[F.low], ebay: null, tcp: r[F.tcp], avg30: r[F.avg30], upd: r[F.upd], seed: seed,
      // Moyennes Cardmarket 7 jours et 1 jour (absentes des fichiers plus anciens) : tendance sur l'accueil.
      avg7: typeof r[F.avg7] === 'number' ? r[F.avg7] : null, avg1: typeof r[F.avg1] === 'number' ? r[F.avg1] : null,
      // Cote selon la version (2026-10-11) : cmv = groupe de prix de cm (« n » normal, « h » holo), cmh = tendance de
      // l'autre version (reverse, normale ou holo), doubt = cote douteuse (écart anormal, voir tools/tcgdex/README.md).
      cmh: typeof r[F.cmh] === 'number' ? r[F.cmh] : null, cmv: F.cmv !== undefined ? r[F.cmv] || '' : '', doubt: F.q !== undefined && r[F.q] === 1 && !coteConfirmed(r, F),
      est: coteEst(r, F) || null, dup: !!(TCG.dup && TCG.dup.has(id)) && !coteEst(r, F), c30: (F.c30 !== undefined && r[F.c30] === 1),
      // Premier tirage (2026-11-20, Set de Base) : cote de la fiche « V2 » de Cardmarket (Édition 1 et sans ombre) ;
      // cmh = tendance du tirage illimité (champ ed1, absent des catalogues plus anciens).
      ed1: F.ed1 !== undefined && r[F.ed1] === 1,
      // Produit Cardmarket (lien direct de la fiche) et nom anglais (recherche eBay) : 2026-11-11, champs cmid et en
      // du catalogue (absents des catalogues plus anciens).
      cmid: F.cmid !== undefined && r[F.cmid] ? r[F.cmid] : null, en: F.en !== undefined && r[F.en] ? String(r[F.en]) : '',
      // Réimpression : carte et extension d'origine (visuel et numéro repris).
      reprintOf: ov ? orig : '', reprintSet: ov ? ov.set[0] : '',
      // Visuel pris sur une réimpression du même dessin (catalogue, imgFrom, 2026-11-01).
      imgFrom: !ov && r[F.img] && TCG.doc && TCG.doc.imgFrom && TCG.doc.imgFrom[id] || ''
    };
    if (ov && v) p.credit = 'Visuel de la carte d’origine (' + ov.set[0] + ', ' + numShort + ') via TCGdex';
    if (ov && C30_GOLD.has(id)) {
      const lo = 'img/c30/' + id + '-low.webp', hi = 'img/c30/' + id + '.webp';
      Object.assign(p, { img: lo, imgHi: hi, srcset: lo + ' 245w, ' + hi + ' 600w', credit: 'Visuel de la carte d’origine (' + ov.set[0] + ', ' + numShort + ') via TCGdex, bord doré des 30 ans redessiné' });
    }
    if (!v) { p.img = p.imgHi = drawnCard(p); p.fallback = p.fallbackHi = ''; }
    return p;
  }
  const fieldIndex = fields => { const F = {}; fields.forEach((k, i) => { F[k] = i; }); return F; };
  TCG.item = function (id) {
    if (TCG.items[id]) return TCG.items[id];
    const x = TCG.byId[id], sv = TCG.saved[id];
    let p = null;
    if (x) p = buildItem(id, x.r, TCG.F, setOf(x.r[TCG.F.set]));
    else if (sv && sv.r && sv.f) p = buildItem(id, sv.r, fieldIndex(sv.f), sv.set || [sv.r[2], '', '', '', '', 'fr']);
    else return sv || null; // enregistrement d'une version précédente : l'article complet
    TCG.items[id] = p;
    return p;
  };
  // Ligne brute d'une carte, pour l'enregistrer sur l'appareil (quelques centaines d'octets).
  TCG.raw = function (id) {
    const x = TCG.byId[id];
    if (x) return { r: x.r, f: TCG.doc.fields, set: setOf(x.r[TCG.F.set]) };
    const sv = TCG.saved[id];
    return sv && sv.r ? sv : null;
  };
  // Carte dessinée d'une carte, créée seulement quand une image ne charge pas.
  TCG.drawnFor = function (id) { const p = TCG.item(id); return p ? drawnCard(p) : ''; };
  // Recherche sans accents ni casse, tous les mots doivent apparaître (nom, extension, série, numéro, rareté).
  // Ordre : nom exact, puis nom qui commence par la recherche, puis cote décroissante.
  TCG.search = function (q, limit) {
    const words = fold(q).split(/\s+/).filter(Boolean), fq = fold(q).trim(), F = TCG.F;
    if (!words.length) return { total: 0, items: [] };
    const hits = [];
    for (const x of TCG.rows) {
      if (words.every(w => x.hay.indexOf(w) >= 0)) hits.push({ x: x, rank: x.name === fq ? 0 : x.name.indexOf(fq) === 0 ? 1 : 2, v: coteOf(x.r, F) });
    }
    hits.sort((a, b) => a.rank - b.rank || b.v - a.v);
    return { total: hits.length, items: hits.slice(0, limit).map(h => TCG.item(h.x.r[F.id])) };
  };
  // Cartes dont le nom correspond à une recherche, pour « Ma vitrine » (2026-11-21, porteur : « si l'utilisateur cherche
  // un Groudon Star, celui-ci sort ») : nom français, nom anglais, extension, numéro ; « ☆ » ou « ★ » se tape « star »,
  // « δ » « delta ». Identifiants seulement (le serveur dit ensuite qui les propose), nom exact d'abord, puis cote.
  const foldCard = t => fold(String(t || '').replace(/[☆★]/g, ' star ').replace(/δ/g, ' delta '));
  TCG.findIds = function (q, limit) {
    const F = TCG.F, fq = foldCard(q).replace(/\s+/g, ' ').trim(), all = fq.split(' ').filter(Boolean);
    if (!all.length || !F) return [];
    // « 4/102 » (2027-01-01) : numéro imprimé exact, zéros de tête ignorés.
    const bare = t => String(t).replace(/(^|[^0-9a-z])([a-z]*)0+(?=\d)/g, '$1$2'), nb = all.filter(w => /^[a-z]*\d+\/[a-z]*\d+$/.test(w)).map(bare), words = all.filter(w => !/^[a-z]*\d+\/[a-z]*\d+$/.test(w));
    const hits = [];
    for (const x of TCG.rows) {
      const r = x.r;
      if (nb.length && (bare(fold(r[F.num])) !== nb[0].split('/')[0] || bare(fold((TCG.item(r[F.id]) || {}).numShort || '')) !== nb[0])) continue;
      if (!x.nm) { x.fn = foldCard(r[F.name]).replace(/\s+/g, ' ').trim(); x.nm = x.fn + ' | ' + foldCard(F.en != null ? r[F.en] : '') + ' | ' + x.hay; }
      if (words.every(w => x.nm.indexOf(w) >= 0)) hits.push({ id: r[F.id], rank: x.fn === fq ? 0 : x.fn.indexOf(fq) === 0 ? 1 : 2, v: coteOf(r, F) });
    }
    hits.sort((a, b) => a.rank - b.rank || b.v - a.v);
    return hits.slice(0, limit || 300).map(h => h.id);
  };
  // Cartes données (Pokédex) : celles du catalogue, de la plus cotée à la moins cotée.
  TCG.pick = function (ids, limit) {
    const F = TCG.F, rows = ids.map(id => TCG.byId[id]).filter(Boolean).sort((a, b) => coteOf(b.r, F) - coteOf(a.r, F));
    return { total: rows.length, items: rows.slice(0, limit).map(x => TCG.item(x.r[F.id])) };
  };
  // Visuel en qualité maximale : high.png pour les cartes TCGdex (y compris celles de la démo).
  const hiOf = p => p.imgHi || (typeof p.img === 'string' && /\/high\.webp$/.test(p.img) ? p.img.replace(/high\.webp$/, 'high.png') : p.img);
  // Logo d'une extension : premier visuel qui charge, dans l'ordre TCGdex (webp, puis png), puis logo gardé avec
  // la page ; '' si aucun (l'app montre alors une icône). Certains logos n'existent qu'en png (Nuit Noire),
  // d'autres nulle part sur TCGdex (30ᵉ Anniversaire). Le chemin vient déjà de la langue qui a un logo (build_index.py).
  const SET_LOGO_LOCAL = { '30th': 'logo-30-anniversaire', '30th-c': 'logo-30-anniversaire', me05: 'logo-nuit-noire', me04: 'logo-chaos-ascendant', me01: 'logo-mega-evolution', me06: 'logo-regne-delta' }; // me06 : TCGdex sans logo (2026-11-13, porteur)
  // Copie gardée sur dropicards.fr (web/img/logos/, web/data/logos-local.json, workflow « Logos des extensions »,
  // 2026-11-20, porteur : logos absents du bandeau des séries quand TCGdex refuse des images) : essayée en premier.
  function setLogo(id, path) {
    const out = [], loc = path && TCG.logos && TCG.logos[path];
    if (loc && loc[0]) out.push('img/logos/' + loc[0] + '?v=' + (loc[1] || ''));
    if (path && /^https?:/.test(path)) out.push(path + '.webp');
    else if (path) {
      out.push(TCG.doc.img + path + '.webp', TCG.doc.img + path + '.png');
    }
    if (SET_LOGO_LOCAL[id]) out.push('img/' + SET_LOGO_LOCAL[id] + '.webp');
    if (moreLogo(id)) out.push('img/' + moreLogo(id) + '.webp');
    const ok = out.filter(u => !BROKEN.has(u));
    if (ok.length && !LOGO_NEXT.has(ok[0])) { const badge = setBadge(id); ok.forEach((u, i) => LOGO_NEXT.set(u, ok[i + 1] || badge)); }
    return ok[0] || setBadge(id);
  }
  // Logos absents de TCGdex (2026-10-11, signalés par le porteur) : repris du dépôt GitHub 1niceroli/ptcg-assets et
  // gardés avec la page (web/img) ; sinon un nom de série dessiné par l'app.
  const SET_LOGO_MORE = { mcd: 'logo-mcdonalds', '2022swsh': 'logo-mcdonalds-match-battle', svp: 'logo-promo-black-star', mep: 'logo-promo-black-star',
    sma: 'logo-destinees-occultes', sve: 'logo-pokemon-jcc', mee: 'logo-pokemon-jcc', mfb: 'logo-pokemon-jcc' };
  const moreLogo = id => SET_LOGO_MORE[id] || (/^20\d\d(bw|xy|sm|swsh|sv)(-fr)?$/.test(id) ? SET_LOGO_MORE.mcd : '');
  const BADGES = {};
  function setBadge(id) {
    if (BADGES[id]) return BADGES[id];
    const name = String(((TCG.doc && TCG.doc.sets[id]) || [id])[0] || id).replace(/^Collection /, '');
    const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, '&#39;');
    let lines = [name];
    const year = name.match(/^(.*\S)\s+(\d{4})$/);
    if (year) lines = [year[1], year[2]];
    else if (name.length > 14) {
      const w = name.split(' '); let best = 1, gap = 1e9;
      for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (d < gap) { gap = d; best = i; } }
      lines = [w.slice(0, best).join(' '), w.slice(best).join(' ')];
    }
    const size = Math.min(52, Math.floor(560 / Math.max(...lines.map(l => l.length)) * 1.15));
    const y0 = lines.length === 1 ? 100 + size * 0.35 : 100 - size * 0.2;
    const text = lines.map((l, i) => '<text x="200" y="' + (y0 + i * size * 1.05).toFixed(0) + '" text-anchor="middle" font-family="Sora,Arial,sans-serif" font-weight="800" font-size="' + (i && year ? size * 1.15 : size).toFixed(0)
      + '" fill="#FFD60A" stroke="#0B1120" stroke-width="7" paint-order="stroke" stroke-linejoin="round">' + esc(l) + '</text>').join('');
    return (BADGES[id] = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200">' + text + '</svg>'));
  }

  const proto = Component.prototype;
  // Cote d'une carte du catalogue et d'un produit scellé réel : tendance Cardmarket (voir coteBase) ;
  // les articles de démo gardent la règle de la maquette. coteRef : le prix Cardmarket de départ (sans les 25 %).
  const baseCote = proto.cote;
  proto.coteRef = function (p) {
    if (!p || p.dup) return null;
    if (p.tcg && p.est) return p.est;
    const v = coteBase(p.cm, p.avg30, p.avg7);
    return v > 0 ? v : null;
  };
  proto.cote = function (p) {
    if (!p || !(p.tcg || (p.real && p.type === 'sealed'))) return cardVal(p, baseCote.call(this, p));
    const eb = p.tcg ? coteEbay(p.id) : 0;
    if (eb) return coteRound(eb);
    const v = this.coteRef(p);
    return v ? cardVal(p, v * COTE_MULT) : null;
  };
  // Montant sans centimes inutiles : « 449 € », « 16,80 € » (2026-12-27).
  const baseEur = proto.eur;
  proto.eur = function (n) { return Number.isInteger(this.r2(n)) ? this.r2(n).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 }) : baseEur.call(this, n); };
  TCG.COTE_MULT = COTE_MULT;
  TCG.coteEbay = coteEbay;
  TCG.coteSet = id => !!coteEbay(id) && !!COTE_EBAY[id][2]; // cote fixée par le porteur (« cote », ebay-sold.json) : pas étiquetée « ventes eBay »
  // Date du jour (2026-10-11) : la logique de la maquette comptait depuis le 3 octobre 2026 (today() figé), d'où des
  // périodes de ventes, une marge sur 30 jours, des semaines actives et des comptes à rebours faux. Date réelle
  // désormais (?today= et la date simulée de l'Admin compris) ; les liens de démonstration gardent celle de la maquette.
  // Prix affiché d'une carte (2026-11-08, porteur : « pas de différence entre la somme en bas de la carte et celle qui
  // sort quand on clique dessus ») : un seul format partout (vignettes d'extension, classeur, fiche) ; au centime près,
  // à l'euro près dès 1 000 € (place sur les petites vignettes).
  proto.coteTxt = function (v) { return v >= 1000 ? this.eur0(v) : this.eur(v); };
  const baseToday = proto.today;
  proto.today = function () { return (this.props || {}).demo ? baseToday.call(this) : realToday(); };
  // Historique simulé des articles de démo : ses jours vont jusqu'à aujourd'hui.
  proto.histDate = function (i, n) { return new Date(Date.parse(this.today()) - (n - 1 - i) * 86400000).toISOString().slice(0, 10); };
  const baseCatalog = proto.catalog;
  proto.catalog = function () {
    const base = baseCatalog.call(this), extra = (this.state && this.state.extra) || [];
    return extra.length ? base.concat(extra.map(TCG.item).filter(Boolean)) : base;
  };
  // Pas d'historique inventé pour les vraies cartes : la courbe viendra de l'archive quotidienne.
  const baseHistory = proto.history;
  proto.history = function (p) { return p.tcg ? null : baseHistory.call(this, p); };
  const baseLook = proto.look;
  proto.look = function (p) { return Object.assign(baseLook.call(this, p), { srcset: p.srcset || '', fallback: p.fallback || '' }); };
  const baseFlag = proto.flag;
  proto.flag = function (lang) { return lang === 'EN' ? FLAG_EN : baseFlag.call(this, lang); };
  // « Toutes les cartes » vient du Marché ; une extension, de « Toutes les cartes ».
  const baseParent = proto.parentOf;
  proto.parentOf = function (sc) { return sc === 'sets' ? 'market' : sc === 'set' ? 'sets' : baseParent.call(this, sc); };
  // Liens directs : #extensions ou ?start=set&setId=sv08.
  const baseSt = proto.st;
  proto.st = function () {
    const d = baseSt.call(this), p = this.props || {};
    if (!(this.state && this.state.screen) && (p.start === 'sets' || p.start === 'set')) d.screen = p.start;
    if (d.setId === undefined) d.setId = p.setId || '';
    if (d.setFilter === undefined) d.setFilter = 'all';
    if (d.eq === undefined) d.eq = '';
    return d;
  };
  proto.openTcg = function (id) {
    const ex = this.st().extra || [];
    this.push('item', { itemId: id, extra: ex.indexOf(id) >= 0 ? ex : ex.concat([id]) });
  };
  proto.openSets = function () { this.push('sets', { eq: '' }); };
  // Nombre de cartes différentes de chaque extension dans la collection.
  proto.ownedBySet = function (s) {
    const c = this.compute(s), own = {};
    ((this.state && this.state.extra) || []).forEach(id => {
      const p = TCG.item(id), st = c.stock[id];
      if (p && st && st.qty > 0) own[setHome(p.set)] = (own[setHome(p.set)] || 0) + 1;
    });
    return own;
  };

  const baseMarket = proto.vMarket;
  proto.vMarket = function (x) {
    const r = baseMarket.call(this, x), s = x.s, q = String(s.mq || '').trim();
    r.browse = { show: false, fan: [], sub: '', open: null };
    if (TCG.status === 'loading') { r.count = q ? 'Chargement du catalogue complet…' : r.count; return r; }
    if (TCG.status === 'error') { r.count = r.count + ' · catalogue complet indisponible, nouvel essai automatique'; return r; }
    const total = TCG.rows.length.toLocaleString('fr-FR');
    if (!q) {
      r.browse = {
        show: true, sub: total + ' cartes · ' + TCG.setList.length + ' extensions · visuels officiels', open: () => this.openSets(),
        fan: TCG.fan.map((id, i) => ({ img: TCG.item(id).img, fallback: TCG.item(id).fallback, top: ['9px', '2px', '9px'][i], left: ['0px', '17px', '34px'][i], rot: ['-10deg', '0deg', '10deg'][i] }))
      };
    }
    if (q.length < 2 || s.mfilter === 'soon') { r.count = r.count + ' · cherche parmi ' + total + ' cartes'; return r; }
    // Cartes d'un Pokémon (Pokédex, « Voir ses cartes ») : la liste exacte tant que la recherche n'a pas changé.
    const res = s.mIds && s.mIdsQ === q ? TCG.pick(s.mIds, LIMIT) : TCG.search(q, LIMIT), start = r.list.length;
    r.list = r.list.concat(res.items.map((p, i) => {
      const k = this.cote(p), st = x.c.stock[p.id];
      return Object.assign(this.look(p), {
        name: p.name, sub: p.sub, border: x.line(start + i), owned: !!(st && st.qty > 0), wanted: VIT_ON && (s.wants || []).indexOf(p.id) >= 0,
        cote: k !== null ? this.eur(k) : '—', coteLabel: k !== null ? 'cote PKM' : 'sans prix',
        right: k !== null ? 'cote PKM' : 'sans prix', rightColor: 'var(--pkm-t3)',
        open: () => this.openTcg(p.id)
      });
    }));
    r.empty = r.list.length === 0;
    r.total = start + res.total; // nombre de résultats, cartes au-delà des 40 affichées comprises (recherche de l'accueil)
    r.count = res.total === 0 ? 'Aucune carte trouvée parmi ' + total
      : (res.total > LIMIT ? LIMIT + ' premières cartes sur ' + res.total.toLocaleString('fr-FR') : res.total + (res.total > 1 ? ' cartes trouvées' : ' carte trouvée')) + ' · catalogue TCGdex';
    return r;
  };

  // « Toutes les cartes » : extensions groupées par série, les plus récentes d'abord ; celles jamais
  // sorties en français à la fin.
  proto.vSets = function (s) {
    const res = { q: s.eq || '', onQ: e => this.setState({ eq: e.target.value }), count: '', subtitle: '', empty: false, groups: [] };
    if (TCG.status !== 'ready') {
      res.count = TCG.status === 'error' ? 'Catalogue complet indisponible pour le moment · nouvel essai automatique dès que le réseau revient.' : 'Chargement du catalogue…';
      return res;
    }
    const own = this.ownedBySet(s), words = fold(s.eq || '').split(/\s+/).filter(Boolean);
    const list = TCG.setList.filter(e => words.every(w => e.key.indexOf(w) >= 0));
    const groups = [], byName = {};
    list.forEach(e => {
      const en = e.lang === 'EN', name = en ? 'Sans version française' : (e.serie || 'Autres extensions');
      if (!byName[name]) { byName[name] = { name: name, en: en, sets: [] }; groups.push(byName[name]); }
      byName[name].sets.push(e);
    });
    groups.sort((a, b) => a.en - b.en);
    res.groups = groups.map(g => ({
      name: g.name, hasNote: g.en, note: g.en ? 'Cartes en anglais : ces extensions n’ont pas de version française dans le catalogue TCGdex.' : '',
      sets: g.sets.map((e, i) => {
        const k = own[e.id] || 0, cards = e.n + (e.n > 1 ? ' cartes' : ' carte'), logo = setLogo(e.id, e.logo), hasLogo = !!logo;
        return {
          name: e.name, sub: (e.date ? this.d3(e.date) + ' · ' : '') + cards, logo: logo, hasLogo: hasLogo, noLogo: !hasLogo,
          code: e.id.toUpperCase(), owned: k > 0, ownedText: k + ' à toi', border: i === 0 ? 'none' : '1px solid var(--pkm-line)',
          label: e.name + ', ' + cards + (k ? ', ' + k + ' à toi' : ''), open: () => this.push('set', { setId: e.id, setFilter: 'all' })
        };
      })
    }));
    const n = list.reduce((t, e) => t + e.n, 0);
    res.count = list.length + (list.length > 1 ? ' extensions · ' : ' extension · ') + n.toLocaleString('fr-FR') + (n > 1 ? ' cartes' : ' carte');
    res.subtitle = TCG.rows.length.toLocaleString('fr-FR') + ' cartes · ' + TCG.setList.length + ' extensions';
    res.empty = list.length === 0;
    return res;
  };

  // Une extension : toutes ses cartes en grille, visuels officiels.
  const EMPTY_SET = { title: '', subtitle: '', hasLogo: false, logo: '', countText: '', valueText: '', hasNote: false, note: '', filters: [], count: '', empty: false, emptyText: '', cards: [] };
  proto.vSet = function (s) {
    if (TCG.status !== 'ready') {
      return Object.assign({}, EMPTY_SET, { title: 'Extension', count: TCG.status === 'error' ? 'Catalogue complet indisponible pour le moment · nouvel essai automatique dès que le réseau revient.' : 'Chargement du catalogue…' });
    }
    const e = TCG.setList.find(z => z.id === s.setId);
    if (!e) return Object.assign({}, EMPTY_SET, { title: 'Extension introuvable', empty: true, emptyText: 'Cette extension n’est pas dans le catalogue.' });
    const c = this.compute(s), F = TCG.F, all = TCG.bySet[e.id].map(x => TCG.item(x.r[F.id]));
    const qty = p => (c.stock[p.id] ? c.stock[p.id].qty : 0), mine = all.filter(p => qty(p) > 0), nUr = all.filter(p => p.ur).length;
    const f = ['all', 'top', 'ur', 'own'].indexOf(s.setFilter) >= 0 ? s.setFilter : 'all';
    const shown = f === 'ur' ? all.filter(p => p.ur) : f === 'own' ? mine
      : f === 'top' ? all.filter(p => this.cote(p) !== null).sort((a, b) => this.cote(b) - this.cote(a)) : all;
    const priced = all.filter(p => this.cote(p) !== null), full = priced.reduce((t, p) => t + this.cote(p), 0);
    const foreign = all.filter(p => p.imgLang && p.imgLang !== p.lang && !p.reprintOf), noImgs = all.filter(p => !p.imgLang).length;
    const versions = foreign.map(p => VERSION[p.imgLang] || p.imgLang).filter((v, i, a) => a.indexOf(v) === i);
    const notes = [], enCards = e.lang === 'EN' ? [] : all.filter(p => p.lang === 'EN');
    if (e.lang === 'EN') notes.push('Cartes en anglais : cette extension n’a pas de version française dans le catalogue TCGdex.');
    // 30ᵉ Anniversaire (extension avec une collection rattachée) : plus de description sous l'en-tête (2026-11-15, porteur :
    // « Dont 30 cartes de la Collection Classique… ça ne sert à rien »).
    const attached = all.some(p => p.set !== e.id);
    if (enCards.length) notes.push(enCards.length + (enCards.length > 1 ? ' cartes sont en anglais : absentes' : ' carte est en anglais : absente') + ' de la version française du catalogue TCGdex.');
    if (foreign.length) {
      notes.push(foreign.length + (foreign.length > 1 ? ' visuels viennent de la version ' : ' visuel vient de la version ') + versions.join(', ')
        + ' : même dessin officiel, le scan ' + (e.lang === 'EN' ? 'anglais' : 'français') + ' n’est pas encore disponible.');
    }
    if (noImgs) notes.push(noImgs + (noImgs > 1 ? ' cartes n’ont' : ' carte n’a') + ' pas encore de scan officiel : PKM les dessine en attendant.');
    const defs = [['all', 'Toutes · ' + all.length], ['top', 'Les plus chères'], ['ur', 'Ultra rares · ' + nUr], ['own', 'À toi · ' + mine.length]];
    return {
      title: e.name, subtitle: [e.serie, setDateText(e.date), e.lang === 'EN' ? 'EN' : ''].filter(Boolean).join(' · '),
      hasLogo: !!setLogo(e.id, e.logo), logo: setLogo(e.id, e.logo),
      countText: all.length + (all.length > 1 ? ' cartes' : ' carte') + (e.official && Number(e.official) !== all.length ? ' · ' + e.official + ' officielles' : ''),
      valueText: priced.length ? 'Série complète ≈ ' + this.eur0(full) + ' (cote PKM de ' + priced.length + ' cartes)' : 'Pas encore de prix pour cette extension',
      hasNote: notes.length > 0 && !attached, note: attached ? '' : notes.join(' '),
      filters: defs.map(([k, label]) => Object.assign({ label: label, on: f === k, pick: () => this.setState({ setFilter: k }) }, this.chip(f === k))),
      count: shown.length + (shown.length > 1 ? ' cartes' : ' carte') + (f === 'top' ? ' · par cote décroissante' : ' · par numéro'),
      empty: shown.length === 0, emptyText: f === 'own' ? 'Aucune carte de cette extension dans ta collection.' : 'Aucune carte.',
      cards: shown.map(p => {
        const k = this.cote(p), q = qty(p);
        return {
          img: p.img, srcset: p.srcset, fallback: p.fallback || '', name: p.name, num: (p.set !== e.id ? 'CC ' : '') + p.numShort, owned: q > 0, qty: '×' + q,
          cote: k === null ? '—' : this.coteTxt(k), coteColor: k === null ? 'var(--pkm-t4)' : 'var(--pkm-t1)',
          label: p.name + ', ' + p.numLabel + (k !== null ? ', cote ' + this.eur(k) : ', sans prix') + (q ? ', ' + q + ' dans ta collection' : ''),
          open: () => this.openTcg(p.id)
        };
      })
    };
  };

  const baseItem = proto.vItem;
  proto.vItem = function (x) {
    const it = baseItem.call(this, x), p = x.P[x.s.itemId] || x.cat[0];
    it.hasChart = it.hasCote && !!x.hist[p.id];
    it.canAdd = it.hasCote || !!p.tcg;
    it.upcoming = it.noCote && !p.tcg;
    // Carte entière en qualité maximale, agrandissable.
    it.zoomImg = hiOf(p);
    it.fallbackHi = p.fallbackHi || '';
    it.zoomCredit = p.tcg ? (p.imgLang ? 'Visuel officiel via ' + p.credit : p.credit) : 'Visuel officiel via TCGdex · qualité maximale (PNG 600 × 825)';
    if (it.plainCard) it.img = it.zoomImg;
    it.zoom = () => this.setState({ zoom: p.id });
    it.zoomLabel = 'Agrandir la carte ' + p.name;
    it.zoomVersion = p.tcg && p.imgLang && p.imgLang !== p.lang ? VERSION[p.imgLang] || p.imgLang : '';
    it.hasImgNote = false;
    it.imgNote = '';
    if (p.tcg) {
      const day = p.upd ? ', prix du ' + this.d2(p.upd) : '';
      it.sources.forEach(so => { so.sub = so.sub.replace(' · fichier public du 03/10', ' · via TCGdex' + day).replace(' · annonces du 03/10', ' · via TCGdex' + day); });
      // Cardmarket uniquement (2026-10-18) : plus de ligne TCGplayer dans la fiche.
      it.sources = it.sources.filter(so => so.label !== 'TCGplayer');
      it.sources.forEach((so, i) => { so.border = x.line(i); });
      it.coteRule = p.est ? 'Estimation : Cardmarket n’a pas encore de prix pour cette carte. Montant calculé d’après son prix américain ou les cartes de la même extension et de la même rareté.' : p.dup ? 'Cote à confirmer : TCGdex donne la même cote Cardmarket à plusieurs cartes de cette extension (rattachement erroné). Aucune cote n’est comptée pour cette carte.'
        : p.c30 ? 'Cote à confirmer : la tendance Cardmarket de cette carte est plus de 3 fois au-dessus de son prix TCGplayer (quelques ventes très chères, souvent des cartes gradées).'
        : typeof p.cm === 'number' ? 'Cote Dropicards : tendance Cardmarket pour cette version de la carte. Le prix demandé est affiché, jamais compté.' + (coteSpread(p.cm, p.avg30, p.avg7) > COTE_SPREAD ? ' Marché peu actif : les prix Cardmarket varient fortement, cote à confirmer.' : '')
          : 'Pas encore de prix Cardmarket pour cette carte : pas de cote pour l’instant.';
      if (p.ed1 && typeof p.cm === 'number') it.coteRule += ' Set de Base : cote du premier tirage (Édition 1 et sans ombre, toutes langues), d’après la fiche « V2 » de Cardmarket ; le tirage illimité est affiché à côté, jamais compté.';
      if (it.noCote) it.release = 'Pas encore de prix Cardmarket pour cette carte. Tu peux quand même l’ajouter à ta collection.';
      if (it.hasCote) it.change = 'Courbe après quelques jours d’archivage';
      // Deuxième prix Cardmarket : l'autre version de la carte (reverse, normale ou holo), affiché, jamais compté.
      if (typeof p.cmh === 'number' && typeof p.cm === 'number') {
        const other = p.ed1 ? 'tirage illimité' : p.cmv === 'h' ? 'version normale' : /holo|rare/i.test(p.rarity) && !/reverse/i.test(p.rarity) ? 'version reverse ou holo' : 'version reverse';
        it.sources.splice(1, 0, Object.assign({}, it.sources[0], { sub: 'Tendance · ' + other + ' · via TCGdex' + day, tag: p.ed1 ? 'autre tirage' : 'autre version', value: this.eur(p.cmh), weight: '500', fg: '#C9D3EA' }));
        it.sources[0] = Object.assign({}, it.sources[0], { sub: 'Tendance · ' + (p.ed1 ? 'Édition 1 (premier tirage)' : p.cmv === 'h' ? 'version holo' : 'version normale') + (p.ed1 ? ' · fichier public Cardmarket' : ' · via TCGdex') + day });
        it.sources.forEach((so, i) => { so.border = x.line(i); });
      }
      it.doubt = !!p.doubt;
      it.doubtText = p.c30 ? 'Cote à confirmer : la tendance Cardmarket est plus de 3 fois au-dessus du prix TCGplayer (quelques ventes très chères).'
        : 'Cote à confirmer : les prix Cardmarket de cette carte s’écartent anormalement (peu de ventes ou annonce isolée). Vérifie les ventes réussies avant de te fier au chiffre.';
      const soon = (((TCG.doc || {}).stats || {}).setsPriceSoon || []);
      if (it.noCote && soon.some(z => (z.id || z) === p.set)) it.release = 'Cote à venir : extension sortie récemment, pas encore de prix Cardmarket pour cette carte. Tu peux déjà l’ajouter à ta collection.';
      const notes = [];
      if (p.lang === 'EN') notes.push(String(setOf(p.set)[5] || 'fr') === 'en' ? 'Carte en anglais : cette extension n’a pas de version française dans le catalogue TCGdex.'
        : 'Carte en anglais : absente de la version française du catalogue TCGdex, elle vient de la version anglaise.');
      const fromRow = p.imgFrom && TCG.byId ? TCG.byId[p.imgFrom] : null;
      if (fromRow) { const fs = setOf(fromRow.r[TCG.F.set]) || []; notes.push('Visuel de la carte d’origine (' + (fs[0] || 'autre extension') + ', n° ' + fromRow.r[TCG.F.num] + '), même dessin : le scan de cette réimpression n’est pas encore disponible.'); }
      else if (p.reprintOf) notes.push('Réimpression de la carte ' + p.reprintSet + ' n° ' + p.numShort + ' : visuel de la carte d’origine, même dessin. La réimpression porte en plus le logo des 30 ans.');
      else if (!p.imgLang) notes.push('Pas encore de scan officiel pour cette carte : PKM affiche une carte dessinée en attendant.');
      else if (p.imgLang !== p.lang) notes.push('Visuel de la version ' + (VERSION[p.imgLang] || p.imgLang) + ' (même dessin officiel) : le scan ' + (p.lang === 'EN' ? 'anglais' : 'français') + ' de cette carte n’est pas encore disponible.');
      it.imgNote = notes.join(' ');
      it.hasImgNote = it.imgNote !== '';
    }
    // Ventes réussies eBay : pas d'API ouverte ni de scraping autorisé, donc un lien vers la recherche eBay
    // (annonces terminées et vendues) au lieu d'un chiffre inventé.
    const q = p.tcg ? cardSearch(p) : p.name;
    it.ebayUrl = 'https://www.ebay.fr/sch/i.html?_nkw=' + encodeURIComponent(q) + '&LH_Sold=1&LH_Complete=1';
    it.ebayText = 'Ventes réussies eBay pour « ' + q + ' »';
    it.vintedUrl = vintedLink(q);
    return it;
  };

  // Écrans « Toutes les cartes » et « Extension », zoom de la carte.
  const baseRender = proto.renderVals;
  proto.renderVals = function () {
    const r = baseRender.call(this), s = this.st(), ui = r.ui;
    ui.isSets = s.screen === 'sets';
    ui.isSet = s.screen === 'set';
    r.exts = ui.isSets ? this.vSets(s) : { q: '', onQ: null, count: '', subtitle: '', empty: false, groups: [] };
    r.cset = ui.isSet ? this.vSet(s) : EMPTY_SET;
    if (ui.isSets || ui.isSet) {
      Object.assign(ui, {
        headerHome: false, headerBig: false, headerDetail: true, hasSubRow: true,
        title: ui.isSets ? 'Toutes les cartes' : r.cset.title, subtitle: ui.isSets ? r.exts.subtitle : r.cset.subtitle,
        syncText: TCG.doc && TCG.doc.generated ? 'Catalogue TCGdex · mis à jour le ' + this.d2(TCG.doc.generated.slice(0, 10)) : 'Catalogue TCGdex'
      });
      ui.hasSubtitle = ui.subtitle !== '';
    }
    ui.zoomOpen = !!s.zoom && s.zoom === s.itemId && ui.isItem && !!r.it.plainCard;
    r.zoom = {
      img: r.it.zoomImg || '', name: r.it.name, sub: r.it.sub, label: 'Carte ' + r.it.name + ' en grand',
      credit: (r.it.zoomCredit || '') + (r.it.zoomVersion ? ' · version ' + r.it.zoomVersion : ''), fallback: r.it.fallbackHi || '',
      close: () => this.setState({ zoom: null }),
      // Flèches de la carte agrandie : seulement depuis la fiche d'une carte du classeur (fiche.js, fiNavView).
      hasNav: false, imgMax: '100%', pos: '', prev: null, next: null, prevOff: true, nextOff: true, prevDim: 1, nextDim: 1, prevLabel: '', nextLabel: '',
      touch: 'auto', tStart: null, tMove: null, tEnd: null, imgTap: () => this.setState({ zoom: null }), bgTap: null, hasHint: false, hint: ''
    };
    return r;
  };

  // Fiche « Ajouter » : l'article choisi passe en tête de la liste.
  const baseSheet = proto.vSheet;
  proto.vSheet = function (x) {
    const sh = baseSheet.call(this, x);
    if (sh.isBuy && sh.products) {
      const i = sh.products.findIndex(t => t.sel);
      if (i > 0) sh.products = [sh.products[i]].concat(sh.products.slice(0, i), sh.products.slice(i + 1));
    }
    return sh;
  };

  // Scan : « Ce n'est pas le bon article ? » revient à la caméra (2026-11-29, porteur : plus de recherche du Marché ;
  // scan.js le remplace par le retour aux propositions quand il y en a).
  const baseScanResult = proto.vScanResult;
  proto.vScanResult = function (x) {
    const r = baseScanResult.call(this, x);
    r.wrong = () => { this.setState({ scanSheet: false, hi: null }); };
    return r;
  };

  // Réglages : sources de prix telles qu'elles sont branchées dans cette démo.
  const baseSettingsSources = proto.vSettings;
  proto.vSettings = function (x) {
    const r = baseSettingsSources.call(this, x);
    const sub = { Cardmarket: 'Tendance, plus bas et moyenne 30 jours · via TCGdex, chaque jour', TCGdex: 'Catalogue FR (complété en anglais), visuels et prix Cardmarket',
      'Archive maison': 'Un relevé par jour (historique du catalogue) depuis le 03/10/2026' };
    r.sources.forEach(so => { if (sub[so.label]) so.sub = sub[so.label]; });
    return r;
  };
