  // ——— PK shop (2026-10-12, demande du porteur) ———
  // Le 4ᵉ onglet (Territoire) devient « PK shop » : on y dépense ses PK. Premier article : un ticket de participation au
  // tirage au sort d'un booster Pokémon. Territoire reste accessible depuis l'accueil (« Boutiques près de toi »).
  // Le tirage lui-même n'est pas fait par l'app : il demande un règlement, l'identité de l'organisateur et un moyen de
  // contacter le gagnant (serveur, comptes). En attendant, les tickets sont gardés sur l'appareil et l'app l'affiche.
  // Ce module partage la portée des autres : ses noms commencent par SHOP_ ou shop.
  // Prix (2026-10-12, porteur) : ticket 2 000 PK ; lot « Booster 30 ans Pokémon » 15 000 PK (visuel officiel du booster).
  // Le lot s'échange directement (pas de tirage) ; son envoi demande un compte et une adresse : l'app l'enregistre sur
  // l'appareil et l'annonce, sans rien expédier pour l'instant.
  // Nouveau magasin (2026-11-06, porteur ; serveur : tools/supabase/007_admin_boutique.sql puis 008_shop_grades.sql) :
  // - 3 tickets : Bronze 500 PK, Argent 1 500 PK, Or 5 000 PK (tirages et lots revus le 2026-11-09, plus bas) ;
  // - 3 achats directs : booster de la série du moment 10 000 PK (7 500 avant le 2026-11-25), item rare au choix 25 000 PK,
  //   ETB 30 ans 50 000 PK ;
  // - accès (2026-12-29, porteur : « supprime tous les accès au PK shop grâce aux différents grades … accessible uniquement
  //   via DropiPass ») : tout le PK shop demande le DropiPass (shopOpen ; serveur 066), plus aucun grade ; mode Admin ouvert ;
  // - 7 jours après la confirmation de l'adresse, pièce d'identité vérifiée avant tout envoi.
  // Les 3 tickets sont réunis dans une seule rubrique ; un appui ouvre la fiche du ticket (lot, valeur, rythme, prochain
  // tirage, à quoi il sert) et l'achat.
  const SHOP_RARE = ['Coffret classeur', 'Poster', 'Coffret thématique', 'Collection', 'Pokébox', 'Mini tin', 'Bundle'];
  // Lots limités et tirage mensuel (2026-11-09, porteur ; serveur : tools/supabase/018_lots_limites.sql) :
  // - tickets toujours en vente ; un tirage par mois pour chacun, le 1er à 20 h (heure de Paris), avec 1 lot par
  //   tirage : Bronze = une carte ultra rare (double étoile argentée), Argent = une carte AR (une étoile dorée), Or = une
  //   carte ALT (deux étoiles dorées). Le porteur charge chaque mois une ou plusieurs cartes par ticket (panneau Admin) ;
  //   le joueur choisit sa carte dans la fiche du ticket avant d'acheter ; le gagnant reçoit la carte qu'il a choisie ;
  // - achats directs en quantité limitée, réassort le 1er du mois à 20 h : booster 10 par mois, item rare 3 par mois,
  //   ETB 30 ans 1 tous les 2 mois ; « Plus que N ce mois-ci », puis « Épuisé · retour le 1er … à 20 h » et un compte à
  //   rebours ; un seul achat direct par compte et par mois (« pour donner la chance à tout le monde »).
  // starsCls : symbole de rareté exact des cartes (rarity.css, comme dans « Toutes les séries » ; 2026-12-29, porteur),
  // dans la fiche du ticket ; la tuile n'a plus ni étoiles ni « chaque mois ».
  const SHOP_ITEMS = [
    // Tickets revus le 2026-12-30 (porteur ; serveur : 068_prix_shop.sql) : Bronze 3 000 PK, une AR (une étoile dorée) de 5 à
    // 15 € ; Argent 5 000 PK, une ALT de 15 à 30 € ; Or 10 000 PK, une ALT de 30 à 50 €. « Valeur de la carte » remplace « Lots ».
    { id: 'ticket-bronze', kind: 'ticket', tier: 'bronze', tag: 'BRONZE', name: 'Ticket Bronze', prize: 'Une carte AR', lot: 'une carte AR', rarity: 'Illustration rare', starsCls: 'pkm-rs pkm-rs-ir pkm-tks-rs',
      starsText: 'Une étoile dorée', price: 3000, worth: 'Entre 5 et 15 €', cycle: '1m', every: 'Chaque mois, le 1er à 20 h', everyShort: 'chaque mois', note: 'Carte AR, illustration rare (une étoile dorée). Les cartes à gagner changent chaque mois.' },
    { id: 'ticket-argent', kind: 'ticket', tier: 'argent', tag: 'ARGENT', name: 'Ticket Argent', prize: 'Une carte ALT', lot: 'une carte ALT', rarity: 'Illustration spéciale rare', starsCls: 'pkm-rs pkm-rs-sir pkm-tks-rs',
      starsText: 'Deux étoiles dorées', price: 5000, worth: 'Entre 15 et 30 €', cycle: '1m', every: 'Chaque mois, le 1er à 20 h', everyShort: 'chaque mois', note: 'Carte ALT, illustration spéciale rare (deux étoiles dorées). Les cartes à gagner changent chaque mois.' },
    { id: 'ticket-or', kind: 'ticket', tier: 'or', tag: 'OR', name: 'Ticket Or', prize: 'Une carte ALT', lot: 'une carte ALT', rarity: 'Illustration spéciale rare', starsCls: 'pkm-rs pkm-rs-sir pkm-tks-rs',
      starsText: 'Deux étoiles dorées', price: 10000, worth: 'Entre 30 et 50 €', cycle: '1m', every: 'Chaque mois, le 1er à 20 h', everyShort: 'chaque mois', note: 'Carte ALT, illustration spéciale rare (deux étoiles dorées). Les cartes à gagner changent chaque mois.' },
    // Prix depuis le 2026-12-30 (porteur ; serveur : 068) : booster 15 000 PK, item semi-rare 30 000 PK, item rare 60 000 PK
    // (10 000, 25 000 et 50 000 avant). Plus aucun texte sous la bulle « Réservé au DropiPass ».
    { id: 'achat-booster', kind: 'lot', name: 'Booster de la série du moment', prize: 'Booster Règne Delta, envoyé chez toi', value: 'Valeur : 5 à 15 €', price: 15000,
      // Booster Règne Delta au Méga-Rayquaza (2026-11-24, porteur) à la place du booster des 30 ans : visuel officiel du
      // kit presse de The Pokémon Company (version anglaise, comme l'ancien), fond rendu transparent.
      img: 'img/shop-booster-regne-delta.webp', imgAlt: 'Booster Méga-Évolution Règne Delta avec Méga-Rayquaza',
      head: 'Achat direct', headSub: 'Quantités limitées ; 1 achat direct par compte et par mois, pour donner sa chance à tout le monde. Envoi après vérification de ton identité.' },
    // Noms affichés (2026-12-29, porteur) : achat-rare = « Item semi-rare » (« Item au choix » avant), achat-etb-30 =
    // « Item rare » (« ETB 30 ans » avant). Les identifiants du serveur ne changent pas.
    // Item rare et ETB « Bientôt disponible » (2026-11-25, porteur : « remplace "Épuisé" sur l'item rare au choix et l'ETB
    // 30 ans par "Bientôt disponible" ») : plus d'achat ni de stock affiché, ni « Épuisé » ; le serveur les ferme aussi
    // (042_shop_bientot.sql : active = false). Rouvrir : retirer soon ici et passer active à true (requetes_boutique.sql).
    { id: 'achat-rare', kind: 'lot', soon: true, name: 'Item semi-rare', prize: 'Coffret, classeur… de la série du moment, envoyé chez toi', value: 'Valeur : 20 à 60 €', price: 30000,
      img: 'img/products/30th-celebration-binder-collection.webp', imgAlt: 'Coffret classeur 30ᵉ anniversaire Pokémon', wide: true, choices: SHOP_RARE },
    // ETB Règne Delta à la place de l'ETB 30 ans (2026-12-31, porteur) ; l'identifiant du serveur ne change pas.
    { id: 'achat-etb-30', kind: 'lot', soon: true, name: 'Item rare', prize: 'Coffret Dresseur d’élite Règne Delta, envoyé chez toi', value: 'Valeur : 60 à 200 €', price: 60000,
      img: 'img/products/coffret-dresseur-delite-regne-delta.webp', imgAlt: 'Coffret Dresseur d’élite Règne Delta avec Méga-Rayquaza', wide: true },
    // Item « Deluxe » retiré du shop le 2026-11-06 (porteur).
  ];
  // Stock des achats directs, comme le serveur (018) ; avec le serveur, ses chiffres font foi (shop_state).
  const SHOP_STOCK = { 'achat-booster': { qty: 5, months: 1 }, 'achat-rare': { qty: 3, months: 1 }, 'achat-etb-30': { qty: 1, months: 2 } };
  // Calendrier du PK shop, à l'heure de Paris : un mois va du 1er à 20 h au 1er suivant à 20 h ; les périodes de 2 mois
  // (ETB) commencent en novembre 2026, puis tous les 2 mois.
  const shopPart = (t, opt) => { try { const o = {}; new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: 'Europe/Paris' }, opt)).formatToParts(new Date(t)).forEach(x => { o[x.type] = x.value; }); return o; } catch (e) { return {}; } };
  const shopParis = (y, m, d, h) => {
    for (const off of [1, 2]) { const t = Date.UTC(y, m - 1, d, h - off); if (Number(shopPart(t, { hour: '2-digit', hourCycle: 'h23' }).hour) === h) return t; }
    return Date.UTC(y, m - 1, d, h - 1);
  };
  const shopAddM = (y, m, k) => { const z = y * 12 + (m - 1) + k; return { y: Math.floor(z / 12), m: (z % 12) + 1 }; };
  const shopPeriod = (now, months) => {
    const n = Math.max(1, months || 1), p = shopPart(now, { year: 'numeric', month: 'numeric' });
    let y = Number(p.year) || new Date(now).getUTCFullYear(), m = Number(p.month) || new Date(now).getUTCMonth() + 1;
    if (now < shopParis(y, m, 1, 20)) ({ y, m } = shopAddM(y, m, -1));
    if (n > 1) { const k = (y * 12 + m) - (2026 * 12 + 11); ({ y, m } = shopAddM(y, m, -(((k % n) + n) % n))); }
    const e = shopAddM(y, m, n);
    return { start: shopParis(y, m, 1, 20), end: shopParis(e.y, e.m, 1, 20) };
  };
  const shopNextDraw = now => new Date(shopPeriod(now, 1).end);
  const shopDrawOf = (cyc, now) => shopNextDraw(now);
  const SHOP_MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  // « le 1er décembre à 20 h »
  const shopWhen = t => { const p = shopPart(t, { day: 'numeric', month: 'numeric', hour: '2-digit', hourCycle: 'h23' }), d = Number(p.day); return 'le ' + (d === 1 ? '1er' : d) + ' ' + SHOP_MONTHS[Number(p.month) - 1] + ' à ' + Number(p.hour) + ' h'; };
  const shopDrawText = d => {
    try { return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }) + ' à 20 h'; } catch (e) { return ''; }
  };
  const shopProto = Component.prototype;
  // Grade de l'appareil (recopié du serveur) ; un admin déverrouillé (007) passe toujours.
  shopProto.shopGrade = function () {
    const s = this.st();
    if (s.cloudGame && s.cloudGame.unlimited && Cloud.on()) return 5;
    return this.tierOf().i;
  };
  const shopGradeName = i => (PF_GRADES[i] || PF_GRADES[0]).name;
  // Fenêtre « Accès verrouillé » bloquante (2026-11-08, porteur : « l'utilisateur ne doit pas pouvoir faire bouger l'écran
  // de derrière ; il doit d'abord répondre à la fenêtre ») : tant qu'elle est ouverte, aucun geste hors de la fenêtre
  // (défilement, glissement entre pages, retour par le bord) et le fond ne la ferme plus ; seuls ses boutons répondent.
  if (typeof window !== 'undefined' && !window.__pkmLockGuard) {
    window.__pkmLockGuard = true;
    const inWin = t => { const w = document.querySelector('.pkm-lockw'); return !!(w && t && t.nodeType === 1 && w.contains(t)); };
    const scrollsInside = t => { for (let n = t; n && n.nodeType === 1 && !n.classList.contains('pkm-lockw-wrap'); n = n.parentElement) { if (n.scrollHeight > n.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) return true; } return false; };
    const guard = e => {
      if (!document.querySelector('.pkm-lockw-wrap')) return;
      const t = e.target;
      if (inWin(t) && (e.type !== 'touchmove' && e.type !== 'wheel' || scrollsInside(t))) return;
      e.stopPropagation();
      if (e.cancelable && (e.type === 'touchmove' || e.type === 'wheel' || !inWin(t))) e.preventDefault();
    };
    // Écouteurs posés seulement pendant que la fenêtre est ouverte (2026-11-20, porteur : frise saccadée) : un écouteur
    // de toucher « non passif » toujours présent oblige le téléphone à attendre le JavaScript à chaque mouvement du doigt,
    // dans toute l'app.
    const KINDS = ['touchstart', 'touchmove', 'pointerdown', 'pointermove', 'wheel', 'mousedown', 'click'];
    let on = false;
    window.__pkmLockGuardSet = want => {
      if (want === on) return;
      on = want;
      KINDS.forEach(k => (want ? window.addEventListener : window.removeEventListener).call(window, k, guard, { capture: true, passive: false }));
    };
  }
  // Article du PK shop fermé : fenêtre « Accès verrouillé » du DropiPass, sans grade.
  shopProto.shopLockOpen = function (it) { this.dpLock(it.kind); };
  // Jeu fermé à ce grade (Safari éclair, pièce ; 2026-11-13, porteur : « exactement la même animation de blocage que
  // pour les autres icônes ») : même fenêtre « Accès verrouillé », qui arrive en tremblant et bloque l'écran derrière.
  // key : avantage du grade qui ouvre le jeu (safariH, coinH).
  shopProto.gameLockOpen = function (kind, key) {
    const g = PF_GRADES.findIndex(x => x[key]);
    this.setState({ shopLock: { g: g < 0 ? PF_GRADES.length - 1 : g, kind: kind }, toast: null });
  };
  // Avantages du DropiPass fermés sans abonnement (2026-11-15, porteur : « tout ce qui est compris dans le DropiPass ne
  // doit pas être dispo pour les gens qui ne l'ont pas pris », avec le même message que le Radar : atteindre tel grade,
  // ou prendre le DropiPass). Même fenêtre « Accès verrouillé » pour chacun : Radar et vitrine (DropiPass seulement, 2026-12-23), calendrier JCC (grade Collectionneur ou DropiPass), scans du
  // jour épuisés (grade suivant), classeur plein (grade suivant), pré-gradation gratuite déjà utilisée et historique
  // complet du prix (DropiPass seulement, sans grade). Texte du DropiPass (avec le bouton « Découvrir le DropiPass ») :
  const SHOP_DP = {
    radar: 'Avec le DropiPass, tu ouvres le Radar autant de fois que tu veux.',
    scan: 'Avec le DropiPass, tes scans sont illimités, tous les jours.',
    binder: 'Avec le DropiPass, ton classeur devient illimité.',
    pg: 'Avec le DropiPass, tu as 60 pré-gradations par mois.',
    cal: 'Tu peux aussi l’avoir tout de suite avec le DropiPass, qui inclut le calendrier JCC.',
    inv: 'Avec le DropiPass, tu crées autant d’inventaires PDF que tu veux.',
    ms: 'Avec le DropiPass, tu scannes une page de 9 ou 12 cartes d’un seul coup, autant que tu veux.',
    hist: 'Avec le DropiPass, tu vois toute l’évolution du prix de chaque carte.',
    vit: 'Avec le DropiPass, ta vitrine peut montrer 30 cartes.',
    gw: 'Avec le DropiPass, tu participes au giveaway en un appui.',
    ticket: 'Avec le DropiPass, tous les items du PK shop sont débloqués.',
    lot: 'Avec le DropiPass, tous les items du PK shop sont débloqués.',
    box: 'Avec le DropiPass, tous les items du PK shop sont débloqués.'
  };
  // Achats fermés aux joueurs (store.js, NOBUY_ON) : pas de bouton, mais la même information.
  const SHOP_DP_SOON = {
    radar: 'Le DropiPass arrive très bientôt. Le Radar des boutiques y sera inclus.',
    scan: 'Le DropiPass arrive très bientôt. Tes scans y seront illimités.',
    binder: 'Le DropiPass arrive très bientôt. Ton classeur y sera illimité.',
    pg: 'Le DropiPass arrive très bientôt. 60 pré-gradations par mois y seront incluses.',
    cal: 'Le DropiPass arrive très bientôt. Le calendrier JCC y sera inclus.',
    inv: 'Le DropiPass arrive très bientôt. L’inventaire pour l’assurance y sera inclus.',
    ms: 'Le DropiPass arrive très bientôt. Le multi-scan y sera inclus.',
    hist: 'Le DropiPass arrive très bientôt. L’historique du prix y sera inclus.',
    vit: 'Le DropiPass arrive très bientôt. Ta vitrine y sera débloquée.',
    gw: 'Le DropiPass arrive très bientôt. Le giveaway y sera inclus.',
    ticket: 'Le DropiPass arrive très bientôt. Tous les items du PK shop y seront débloqués.',
    lot: 'Le DropiPass arrive très bientôt. Tous les items du PK shop y seront débloqués.',
    box: 'Le DropiPass arrive très bientôt. Tous les items du PK shop y seront débloqués.'
  };
  // Typographie française (2026-12-04, porteur : « des ":" en début de ligne ») : espace insécable avant « : ; ! ? »
  // et à l'intérieur des guillemets, pour qu'un signe ne commence jamais une ligne.
  const shopNb = t => String(t || '').replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
  // Avantage du DropiPass ouvert : abonné, ou admin en mode Admin.
  shopProto.dpOpen = function () { const s = this.st(); return !!(this.premOn && this.premOn()) || !!(typeof admOf === 'function' && admOf(s).on) || !!(s.cloudGame && s.cloudGame.unlimited && Cloud.on()); };
  // Articles du PK shop et boîte mystère : DropiPass seulement (2026-12-29, porteur ; grade ou DropiPass avant).
  shopProto.shopOpen = function () { return this.dpOpen(); };
  // Bulle d'un article : rouge « Réservé au DropiPass », verte « Débloqué avec le DropiPass » ; app Android : jamais un
  // mot du DropiPass (« Bientôt disponible », « Débloqué »).
  const shopLockView = open => { const dp = !(typeof storeApp !== 'undefined' && storeApp), img = dp ? 'img/brand/dropipass-2b.svg' : 'img/brand/pkshop.svg';
    return { locked: !open, gradeOk: open, lockImg: img, lockDp: false, okDp: false, lockName: dp ? 'DropiPass' : 'Bientôt', okName: dp ? 'DropiPass' : 'Débloqué',
      lockLabel: dp ? 'Réservé au DropiPass' : 'Bientôt disponible', okLabel: dp ? 'Débloqué avec le DropiPass' : 'Débloqué' }; };
  shopProto.dpLock = function (kind, extra) { this.setState({ shopLock: Object.assign({ g: -1, kind: kind }, extra || {}), toast: null }); };
  // Fenêtre « Accès verrouillé », pour tout l'app (PK shop, Radar, classeur plein ; 2026-11-07).
  const shopLockText = lk => {
    const g = lk.g >= 0 ? shopGradeName(lk.g) : '', store = typeof storeApp !== 'undefined' && storeApp;
    if (lk.kind === 'scan') return 'Tes ' + lk.n + ' scans du jour sont utilisés.' + (lk.g >= 0 ? ' Atteins le grade « ' + g + ' » pour avoir ' + lk.next + ' scans par jour.' : ' Reviens demain.');
    if (lk.kind === 'pg') return store ? 'La pré-gradation n’est pas encore disponible dans cette version.'
      : 'La pré-gradation est réservée au DropiPass. Elle analyse le centrage, les coins, les bords et la surface de ta carte, puis estime la note qu’elle pourrait obtenir chez PSA, PCA et CCC.';
    if (lk.kind === 'cal') return 'Le calendrier JCC se débloque au grade « ' + g + ' »' + (store ? '' : ' ou avec le DropiPass') + '. Tu y retrouves toutes les sorties, de l’Édition 1 aux prochaines extensions, avec les rappels « Préviens-moi ».';
    if (lk.kind === 'inv') return store ? 'L’inventaire pour l’assurance n’est pas encore disponible dans cette version.'
      : 'L’inventaire pour l’assurance est réservé au DropiPass. Il réunit ta collection, sa valeur, tes photos et tes factures dans un dossier PDF à transmettre à ton assureur.';
    if (lk.kind === 'ms') return store ? 'Le multi-scan n’est pas encore disponible dans cette version.'
      : 'Le multi-scan est réservé au DropiPass. Il lit une page de classeur entière, de 9 ou 12 cartes, en une seule photo.';
    if (lk.kind === 'hist') return store ? 'L’historique du prix n’est pas encore disponible dans cette version.'
      : 'L’historique du prix est réservé au DropiPass. Tu y vois l’évolution de la cote sur 1 semaine, 1 mois et depuis le début.';
    if (lk.kind === 'vit') return store ? 'Ta vitrine n’est pas encore disponible dans cette version.'
      : 'Ta vitrine est réservée au DropiPass. Tu pourras y mettre tes cartes pour les échanger ou les vendre avec d’autres dresseurs de l’app.';
    if (lk.kind === 'radar') return store ? 'Le Radar des boutiques n’est pas encore disponible dans cette version.'
      : 'Le Radar des boutiques est réservé au DropiPass. Il te montre les boutiques autour de toi et leurs chances d’arrivage.';
    if (lk.kind === 'safari') return 'Tu ne peux pas jouer au Safari éclair tant que tu n’as pas atteint le grade « ' + g + ' ». Il reste ensuite ouvert à tous les grades au-dessus.';
    if (lk.kind === 'coin') return 'Tu ne peux pas jouer à « Cartes éclair » tant que tu n’as pas atteint le grade « ' + g + ' ». Le jeu reste ensuite ouvert à tous les grades au-dessus.';
    if (lk.kind === 'binder') return 'Ton classeur est plein. Au grade ' + shopGradeName(lk.cur) + ', il contient ' + lk.lim + ' ' + lk.what + ' au maximum. Tu dois d’abord déverrouiller le grade ' + g + ' pour en ajouter plus.';
    if (lk.kind === 'gw') return store ? 'Le giveaway n’est pas encore disponible dans cette version.'
      : 'Le giveaway est réservé au DropiPass. Toutes les 3 semaines, un gagnant est tiré au sort parmi les abonnés qui ont touché « Je participe ».';
    if (store) return (lk.kind === 'box' ? 'La boîte mystère n’est' : lk.kind === 'ticket' ? 'Les tickets ne sont' : 'Cet item n’est') + ' pas encore disponible' + (lk.kind === 'ticket' ? 's' : '') + ' dans cette version.';
    return (lk.kind === 'box' ? 'La boîte mystère est réservée' : lk.kind === 'ticket' ? 'Les tickets du tirage au sort sont réservés' : 'Cet item est réservé') + ' au DropiPass, comme tout le PK shop. Les prix en PK et en PA restent les mêmes.';
  };
  // Classeur limité selon le grade (2026-11-07, porteur) : cartes et items scellés comptés à part (exemplaires
  // possédés, ventes déduites) ; illimité dès Maître Pokémon et pour un admin déverrouillé. Un ajout de trop n'est pas
  // enregistré : la fenêtre « Accès verrouillé » s'ouvre. La collection déjà là n'est jamais retirée.
  shopProto.binderCounts = function (s) {
    const c = this.compute(s);
    let cards = 0, sealed = 0;
    this.catalog().forEach(p => { const q = c.stock[p.id] ? c.stock[p.id].qty : 0; if (q > 0) { if (p.type === 'sealed') sealed += q; else cards += q; } });
    return { cards: cards, sealed: sealed };
  };
  shopProto.binderRoom = function (s, pid, qty) {
    const gi = this.shopGrade(), g = PF_GRADES[gi];
    if (!g || !g.cards) return null;
    const p = this.catalog().find(x => x.id === pid);
    if (!p) return null;
    const sealed = p.type === 'sealed', lim = sealed ? g.sealed : g.cards, n = this.binderCounts(s), have = sealed ? n.sealed : n.cards;
    if (have + (qty || 1) <= lim) return null;
    const to = PF_GRADES.findIndex((x, i) => i > gi && (!x.cards || (sealed ? x.sealed : x.cards) >= have + (qty || 1)));
    return { g: to < 0 ? PF_GRADES.length - 1 : to, cur: gi, kind: 'binder', lim: lim, what: sealed ? 'items scellés' : 'cartes' };
  };
  // Compteur de places du classeur (2026-11-20, porteur : « le décompte des cartes que l'on a actuellement par rapport à ce
  // qui est autorisé en fonction de notre grade, à gauche du logo classeur pour les cartes et à droite pour les produits
  // scellés : l'utilisateur sait combien il lui reste de place avant d'être bloqué jusqu'au prochain grade »).
  // Illimité dès Maître Pokémon, avec le DropiPass et pour un admin déverrouillé.
  // Couleur de la barre (2026-11-20, porteur) : vert de 0 à 60 % des places, orange de 61 à 90 %, rouge de 91 à 100 %
  // (« Plein » à 100 %). Un nouveau grade agrandit le classeur : la barre redescend et change de couleur d'elle-même.
  // Part des places prise, en pour cent exact (sans arrondi : 61 % commence dès 60,1 %).
  const binderTone = (have, lim) => { const r = lim > 0 ? have / lim * 100 : 0; return r > 90 ? ' pkm-bdc-red' : r > 60 ? ' pkm-bdc-warn' : ''; };
  shopProto.binderCap = function (s) {
    const gi = this.shopGrade(), g = PF_GRADES[gi], n = this.binderCounts(s);
    const unl = !g || !g.cards || (typeof this.premOn === 'function' && this.premOn());
    const one = (have, lim, what, label) => {
      const left = unl ? 0 : Math.max(0, lim - have), full = !unl && have >= lim, pct = unl ? 100 : Math.min(100, Math.round(have / lim * 100));
      const sub = unl ? 'Illimité' : full ? 'Plein' : left + (left > 1 ? ' places' : ' place');
      return { label: label, num: unl ? pfNum(have) : pfNum(have) + '/' + pfNum(lim), sub: sub, bar: 'width: ' + pct + '%',
        cls: 'pkm-bdc' + (unl ? ' pkm-bdc-unl' : full ? ' pkm-bdc-full' : binderTone(have, lim)),
        aria: unl ? pfNum(have) + ' ' + what + ' dans ton classeur, places illimitées'
          : pfNum(have) + ' ' + what + ' sur ' + pfNum(lim) + ' autorisées au grade ' + shopGradeName(gi) + (full ? ' : classeur plein' : ' : encore ' + sub),
        open: () => this.push('grade', { gradeIx: gi }) };
    };
    return { cards: one(n.cards, g && g.cards, 'cartes', 'Cartes'), sealed: one(n.sealed, g && g.sealed, 'produits scellés', 'Scellés') };
  };
  const shopBaseHomeBinder = shopProto.homeBinder;
  shopProto.homeBinder = function (x) {
    const r = shopBaseHomeBinder.call(this, x);
    r.cap = this.binderCap(x.s);
    return r;
  };
  const shopBaseRecord = shopProto.addRecord;
  shopProto.addRecord = function (s, pid, qty, price, where, by) {
    const room = this.binderRoom(s, pid, qty);
    this.__binderBlocked = !!room;
    if (room) {
      setTimeout(() => this.setState({ shopLock: room, toast: null }), 0);
      return { purchases: s.purchases, msg: 'Classeur plein au grade ' + shopGradeName(room.cur), blocked: true };
    }
    return shopBaseRecord.call(this, s, pid, qty, price, where, by);
  };
  // Tickets possédés pour le prochain tirage (tous articles « ticket »), pour la barre sous le solde de PK.
  const shopTickets = s => SHOP_ITEMS.filter(x => x.kind === 'ticket').reduce((n, x) => n + ((s.tickets || {})[x.id] || 0), 0);
  const shopUnit = (it, n) => it.kind === 'ticket' ? (n > 1 ? n + ' tickets pour le prochain tirage' : n + ' ticket pour le prochain tirage') : (n > 1 ? n + ' achats' : n + ' achat');

  // État du PK shop : celui du serveur (shop_state, 018) avec un compte connecté, sinon calculé sur l'appareil (démo,
  // tests). Sur l'appareil, seuls les achats de cet appareil comptent dans le stock.
  const shopCloud = s => !!(s && s.cloudShop && typeof Cloud !== 'undefined' && Cloud.on() && Cloud.signedIn());
  const shopOnline = () => typeof Cloud !== 'undefined' && Cloud.on() && Cloud.signedIn();
  const shopFree = s => !!(s && s.cloudGame && s.cloudGame.unlimited && shopOnline());
  // Article « Bientôt disponible » (soon) ; ?shopsoon=0 les rouvre tous pour un essai (tests seulement).
  // Tickets affichés mais « Bientôt disponible » partout : app iPhone, puis site et Android (2026-12-28, porteur : « oui
  // partout »). Pour les ouvrir : SHOP_TK_SOON = false. ?tksoon=0 les rouvre pour les tests, sur l'ordinateur de test seulement.
  const SHOP_TK_SOON = true;
  const shopTkSoon = () => { try { return SHOP_TK_SOON && !(/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]tksoon=0(&|$)/.test(location.search)); } catch (e) { return SHOP_TK_SOON; } };
  // Tickets Bronze, Argent et Or retirés pour l'instant (2026-12-31, porteur : « enlève-moi les 3 tickets, on verra pour les
  // remettre plus tard, laisse uniquement les achats directs ») : plus affichés ni achetables nulle part ; rien n'est supprimé.
  // Pour les remettre : SHOP_TK_ON = true (puis SHOP_TK_SOON), et les phrases retirées de legal.js (CGU, CGV, règles).
  // Sur l'ordinateur de test, ?tksoon=0 les remet, ouverts.
  const SHOP_TK_ON = false;
  const shopTkOn = () => SHOP_TK_ON || !shopTkSoon();
  const shopList = () => SHOP_ITEMS.filter(x => x.kind !== 'ticket' || shopTkOn());
  const shopSoon = it => { if (it && it.kind === 'ticket' && shopTkSoon()) return true; if (!it || !it.soon) return false; try { return !/[?&]shopsoon=0(&|$)/.test(location.search); } catch (e) { return true; } };
  shopProto.shopSync = function () {
    if (!shopOnline()) return Promise.resolve(null);
    return Cloud.rpc('shop_state').then(r => { if (r) this.setState({ cloudShop: Object.assign({ at: Date.now() }, r) }); return r; },
      () => null); // 018 pas encore installé : rien ne change
  };
  shopProto.shopDrawAt = function (s) {
    const c = shopCloud(s) && Date.parse(s.cloudShop.draw_at);
    return c > Date.now() ? c : shopNextDraw(Date.now()).getTime();
  };
  const shopDrawKey = t => new Date(t).toISOString();
  // Cartes à gagner au prochain tirage d'un ticket.
  shopProto.shopPrizes = function (s, item) {
    if (shopCloud(s)) return ((s.cloudShop.prizes || {})[item] || []).slice();
    if (shopOnline()) return [];
    return (((s.shopPrizes || {})[shopDrawKey(this.shopDrawAt(s))] || {})[item] || []).slice();
  };
  // Mes tickets pour chaque carte du prochain tirage.
  shopProto.shopMine = function (s, item) {
    if (shopCloud(s)) return (s.cloudShop.mine || {})[item] || {};
    return (((s.shopPicks || {})[shopDrawKey(this.shopDrawAt(s))] || {})[item]) || {};
  };
  // Un ticket par catégorie et par tirage (2026-11-09, porteur : « on pourra acheter qu'un ticket de chaque catégorie
  // par mois ») : nombre de tickets de ce joueur pour le prochain tirage.
  shopProto.shopBought = function (s, item) { const m = this.shopMine(s, item); return Object.keys(m).reduce((t, k) => t + (m[k] | 0), 0) + (this.shopRedo(s, item) ? 1 : 0); };
  // Ticket du prochain tirage dont la carte a été retirée par un admin (2026-11-15, porteur : « laisse-moi changer les
  // cartes proposées même si des joueurs ont choisi des tickets », serveur 030) : le ticket reste valable, le joueur
  // rechoisit une carte du tirage (ticket_choose).
  shopProto.shopRedo = function (s, item) { return shopCloud(s) && Array.isArray(s.cloudShop.redo) && s.cloudShop.redo.indexOf(item) >= 0; };
  shopProto.shopRechoose = function (item, card) {
    if (!shopOnline() || !card) return;
    Cloud.rpc('ticket_choose', { item_id: item, card: card.id })
      .then(() => { this.setState({ toast: 'Carte choisie : ' + card.name + '. Ton ticket participe au tirage.', shopCard: null }); this.shopSync(); },
        e => this.setState({ toast: (e && e.message) || 'Choix impossible pour le moment' }));
  };
  // Stock restant d'un achat direct.
  shopProto.shopStock = function (s, id) {
    const lim = SHOP_STOCK[id];
    if (!lim) return null;
    const c = shopCloud(s) && s.cloudShop.stock && s.cloudShop.stock[id];
    // 5 boosters par mois (2026-12-31, porteur) : jamais plus que SHOP_STOCK, même si le serveur en a encore 10 (avant 070).
    const cut = c ? Math.max(0, (c.total | 0) - lim.qty) : 0;
    if (c) return { left: Math.max(0, (c.left | 0) - cut), total: (c.total | 0) - cut, months: c.months | 0 || 1, restock: Date.parse(c.restock) || shopPeriod(Date.now(), lim.months).end };
    const p = shopPeriod(Date.now(), lim.months), used = (s.shopLots || []).filter(x => x.id === id && Date.parse(x.at) >= p.start).length;
    return { left: Math.max(0, lim.qty - used), total: lim.qty, months: lim.months, restock: p.end };
  };
  // Achat direct déjà fait ce mois-ci (un par compte et par mois) : { id, at, next } ou null.
  shopProto.shopMonthBuy = function (s) {
    const p = shopPeriod(Date.now(), 1);
    if (shopCloud(s)) { const m = s.cloudShop.month_buy; return m && m.item ? { id: m.item, at: m.at, next: Date.parse(s.cloudShop.next_month) || p.end } : null; }
    const mine = (s.shopLots || []).filter(x => Date.parse(x.at) >= p.start);
    return mine.length ? { id: mine[mine.length - 1].id, at: mine[mine.length - 1].at, next: p.end } : null;
  };
  // Raison qui empêche un achat direct (épuisé, achat du mois fait), ou ''.
  // Mode Admin (2026-11-25, porteur : « quand on achète un booster, il se retire du stock ; j'en ai acheté un avec mon
  // compte admin et le stock est toujours de 10 ») : l'achat d'un admin retire lui aussi un article du stock (serveur
  // 040) et « Épuisé » vaut pour tout le monde ; seule la limite d'un achat direct par mois ne s'applique pas à l'admin.
  shopProto.shopLotBlock = function (s, id) {
    if (shopSoon(SHOP_ITEMS.find(x => x.id === id))) return 'Bientôt disponible';
    const st = this.shopStock(s, id), mb = this.shopMonthBuy(s);
    if (st && st.left <= 0) return 'Épuisé : retour ' + shopWhen(st.restock);
    if (shopFree(s)) return '';
    if (st && mb) return 'Tu as déjà fait ton achat du mois : prochain achat possible ' + shopWhen(mb.next);
    return '';
  };
  shopProto.shopBuy = function (id, choice) {
    const s = this.st(), item = SHOP_ITEMS.find(x => x.id === id), pk = Number(s.pk) || 0;
    if (!item || (item.kind === 'ticket' && !shopTkOn()) || shopSoon(item) || pk < item.price || !this.shopOpen(item) || (item.choices && item.choices.indexOf(choice) < 0)) return;
    const patch = {};
    if (item.kind === 'ticket') {
      if (!this.shopPrizes(s, id).some(c => c.id === choice)) return;
      if (this.shopBought(s, id)) { this.setState({ toast: SHOP_DRAW_SOON ? 'Ticket déjà acheté : prochain ticket disponible juste après le prochain tirage' : 'Ticket déjà acheté : prochain ticket disponible ' + shopWhen(this.shopDrawAt(s)), shopAsk: null }); return; }
      const key = shopDrawKey(this.shopDrawAt(s)), picks = Object.assign({}, s.shopPicks || {}), d = Object.assign({}, picks[key] || {}), mine = Object.assign({}, d[id] || {});
      mine[choice] = (mine[choice] || 0) + 1; d[id] = mine; picks[key] = d; patch.shopPicks = picks;
    } else {
      const why = this.shopLotBlock(s, id);
      if (why) { this.setState({ toast: why, shopAsk: null, shopChoice: null }); return; }
      patch.shopLots = (s.shopLots || []).concat([{ id: id, at: new Date().toISOString() }]).slice(-50);
    }
    const tickets = Object.assign({}, s.tickets || {});
    tickets[id] = (tickets[id] || 0) + 1;
    const left = (pk - item.price).toLocaleString('fr-FR');
    this.setState(Object.assign(patch, { pk: pk - item.price, tickets: tickets, shopAsk: null, shopChoice: null,
      toast: item.kind === 'ticket' ? item.name + ' ajouté · tu en as ' + tickets[id] + ' · il te reste ' + left + ' PK' : null }));
    this.flash();
    this.shopDone(id, choice, tickets[id]);
  };
  // ——— Après un achat (2026-11-07, porteur) ———
  // Série du moment, citée dans le message des achats directs (à changer avec les sorties). Le booster est celui de
  // Règne Delta depuis le 2026-11-24 (porteur) ; l'item rare et l'ETB restent ceux du 30ᵉ anniversaire.
  const SHOP_SERIES = '30ᵉ anniversaire', SHOP_BOOSTER_SERIES = 'Règne Delta';
  // Ticket acheté : le ticket apparaît avec un « +1 ». Trois propositions, à choisir par le porteur (?anitk=1, 2 ou 3) :
  //   1. Envol : le ticket surgit au centre, rebondit, « +1 » monte, puis il s'envole vers le ticket de la fiche ;
  //   2. Tampon : le ticket surgit, un tampon « VALIDÉ » s'abat (secousse), « +1 » rebondit, quelques étincelles, puis il
  //      s'envole vers le ticket de la fiche comme dans la 1 (choix du porteur, par défaut) ;
  //   3. Brillance : le ticket tourne sur lui-même (recto, verso), un reflet le traverse, « +1 » et une gerbe d'étoiles.
  // Choix du porteur (2026-11-07) : le tampon (2), avec l'envol final de la proposition 1. Les autres restent pour essai.
  const SHOP_TKFX = (() => { try { const m = /[?&]anitk=([123])\b/.exec(location.search); return m ? Number(m[1]) : 2; } catch (e) { return 2; } })();
  const shopStill = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };
  const shopEsc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const shopTicketFx = (it, n) => {
    const v = shopStill() ? 0 : SHOP_TKFX, ov = document.createElement('div');
    ov.className = 'pkm-tkfx pkm-tkfx-v' + v; ov.setAttribute('aria-hidden', 'true');
    let sparks = '';
    if (v >= 2) for (let k = 0; k < 12; k++) sparks += '<i class="pkm-tkfx-sp" style="--a: ' + (k * 30) + 'deg; animation-delay: ' + (v === 2 ? 0.55 : 0.9) + 's"></i>';
    ov.innerHTML = '<div class="pkm-tkfx-box"><span class="pkm-tkfx-tk"><span class="pkm-shop-ticket pkm-shop-ticket-xl pkm-shop-t-' + it.tier + '"><span class="pkm-shop-ticket-in">' + shopEsc(it.tag) + '</span></span>'
      + (v === 3 ? '<i class="pkm-tkfx-shine"></i>' : '') + (v === 2 ? '<b class="pkm-tkfx-stamp">VALIDÉ</b>' : '') + '</span>'
      // « +1 » remplacé par un badge « acheté » (coche) (2026-11-12, porteur).
      + '<b class="pkm-tkfx-plus pkm-tkfx-ok" role="img" aria-label="Acheté"><svg viewBox="0 0 24 24" width="34" height="34"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></b>' + sparks + '<span class="pkm-tkfx-cap">' + shopEsc(it.name) + ' · tu en as ' + (n || 1) + '</span></div>';
    document.body.appendChild(ov);
    if (v === 1 || v === 2) {
      // Vers le ticket de la fiche ouverte (ou vers le haut de l'écran) à la fin.
      setTimeout(() => {
        const box = ov.querySelector('.pkm-tkfx-tk'), to = document.querySelector('.pkm-tks-top .pkm-shop-ticket-xl');
        if (!box || !box.animate) return;
        const a = box.getBoundingClientRect(), b = to ? to.getBoundingClientRect() : { left: a.left, top: 40, width: a.width, height: a.height };
        const dx = (b.left + b.width / 2) - (a.left + a.width / 2), dy = (b.top + b.height / 2) - (a.top + a.height / 2);
        box.animate([{ transform: 'translate(0, 0) scale(1.7)', opacity: 1 }, { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(0.6)', opacity: 0 }], { duration: 520, easing: 'cubic-bezier(0.55, 0, 0.7, 0.4)', fill: 'forwards' });
      }, v === 2 ? 1600 : 1350);
    }
    setTimeout(() => ov.remove(), v === 0 ? 1600 : 2500);
  };
  // Achat direct : l'article apparaît, confettis et feu d'artifice (comme le Booster PK à 500 PK), et le message du porteur.
  const shopLotText = (it, choice) => {
    const mail = ' Tu vas recevoir très prochainement un e-mail t’indiquant la démarche à suivre pour réceptionner ';
    if (it.id === 'achat-booster') return 'Tu viens d’acheter un booster Pokémon ' + SHOP_BOOSTER_SERIES + '.' + mail + 'ton booster directement à ton domicile.';
    if (it.id === 'achat-rare') return 'Tu viens d’acheter un item semi-rare' + (choice ? ' : ' + choice : '') + ' de la série ' + SHOP_SERIES + '.' + mail + 'ton item directement à ton domicile.';
    if (it.id === 'achat-etb-30') return 'Tu viens d’acheter un item rare : le Coffret Dresseur d’élite ' + SHOP_SERIES + '.' + mail + 'ton item directement à ton domicile.';
    return 'Tu viens d’acheter ' + it.name + '.' + mail + 'ton article directement à ton domicile.';
  };
  const shopLotFx = (it, choice) => {
    const ov = document.createElement('div');
    ov.className = 'pkm-lotfx'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Achat confirmé');
    ov.innerHTML = '<div class="pkm-lotfx-card pkm-dark"><span class="pkm-lotfx-glow" aria-hidden="true"></span>'
      + (it.img ? '<img class="pkm-lotfx-img' + (it.wide ? ' pkm-lotfx-wide' : '') + '" src="' + shopEsc(it.img) + '" alt="' + shopEsc(it.imgAlt || it.name) + '">' : '')
      + '<h2>Bravo !</h2><p>' + shopEsc(shopLotText(it, choice)) + '</p><button type="button" class="pkm-lotfx-ok">Super !</button></div>';
    const close = () => {
      const card = ov.querySelector('.pkm-lotfx-card');
      if (card && card.animate && !shopStill()) { card.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(40px) scale(0.96)', opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' }); ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, fill: 'forwards' }); setTimeout(() => ov.remove(), 280); }
      else ov.remove();
    };
    ov.addEventListener('click', e => { if (e.target === ov || (e.target.closest && e.target.closest('.pkm-lotfx-ok'))) close(); });
    document.body.appendChild(ov);
    setTimeout(() => { const b = ov.querySelector('.pkm-lotfx-ok'); if (b) b.focus({ preventScroll: true }); }, 50);
    if (typeof gmParty === 'function') setTimeout(() => gmParty(500), 250);
  };
  shopProto.shopDone = function (id, choice, count) {
    const it = SHOP_ITEMS.find(x => x.id === id);
    if (!it) return;
    if (it.kind === 'ticket') shopTicketFx(it, count); else shopLotFx(it, choice);
    if (typeof this.shopNotify === 'function') this.shopNotify();
  };
  // Recharger mes PA (2026-11-01, demande du porteur : « une boutique de PA avec 4 tarifs », dans le PK shop, rubrique
  // « Recharger mes PA » à côté de « Magasin », comme la maquette docs/20). Prix TTC et détail fixés par le porteur le
  // 2026-11-01 au soir : 500 PA 4,99 € ; 1 500 PA 9,99 € (1 000 + 500 offerts) ; 3 000 PA 14,99 € (1 500 + 1 500
  // offerts, le plus populaire) ; 5 000 PA 19,99 € (2 000 + 3 000 offerts). Le « +X % offerts » est remplacé par ce détail.
  // 1ʳᵉ recharge doublée : toujours à valider.
  // Paiement Stripe branché le 2026-11-19 (porteur : « des redirections Stripe pour tous les prix de l'application ») :
  // « Payer » ouvre la page de paiement de Stripe (fonction « stripe », chemin « pa ») après deux cases cochées (18 ans ou
  // plus ; livraison immédiate des PA et renonciation au droit de rétractation). Le serveur prend le prix et les PA dans
  // la base (035_recharges_pa.sql), jamais ceux de l'app, et donne les PA quand Stripe confirme le paiement.
  // Sans serveur (démo hors ligne), le récapitulatif reste en lecture seule : rien n'est débité ni crédité.
  const SHOP_PA_PACKS = [
    { id: 'pa_500', pa: 500, cents: 499, base: 500, gift: 0, drops: 1 },
    { id: 'pa_1500', pa: 1500, cents: 999, base: 1000, gift: 500, drops: 2 },
    { id: 'pa_3000', pa: 3000, cents: 1499, base: 1500, gift: 1500, drops: 3, tag: 'Le plus populaire' },
    { id: 'pa_5000', pa: 5000, cents: 1999, base: 2000, gift: 3000, drops: 4, tag: 'Meilleure valeur', best: true }
  ].map(k => Object.assign(k, { eur: (k.cents / 100).toFixed(2).replace('.', ',') + ' €' }));
  // État des recharges sur le serveur (1ʳᵉ recharge encore doublée ?), relu à l'ouverture de « Recharger mes PA ».
  shopProto.paShopSync = function () {
    if (typeof Cloud === 'undefined' || !Cloud.on() || !Cloud.session()) return;
    Cloud.rpc('pa_shop_state').then(r => { if (r && typeof r === 'object') this.setState({ paShop: { first: !!r.first, bought: Number(r.bought) || 0 } }); }, () => { /* 035 pas encore installé : affichage de l'app */ });
  };
  const PA_LOGIN = 'Connecte-toi à ton compte Dropicards pour recharger tes PA (Mon profil › Me reconnecter).';
  shopProto.paPay = function (k) {
    const s = this.st();
    if (s.paBusy) return;
    if (!(s.paAdult && s.paWaive)) { this.setState({ paErr: 'Coche les deux cases pour continuer.' }); return; }
    this.setState({ paBusy: true, paErr: '' });
    this.premCall('pa', { pack: k.id, adult: true, waive: true }).then(url => {
      try { sessionStorage.setItem('pkm-pa-wait', JSON.stringify({ at: Date.now(), pa: Number(this.st().pa) || 0 })); } catch (e) { /* stockage indisponible */ }
      // Retour par le bouton « précédent » depuis Stripe (page gardée en mémoire) : le bouton redevient utilisable.
      try { window.addEventListener('pageshow', ev => { if (ev.persisted) this.setState({ paBusy: false }); }, { once: true }); } catch (e) { /* navigateur ancien */ }
      location.assign(url);
    }, e => this.setState({ paBusy: false, paErr: e && e.code === 'login' ? PA_LOGIN : String(e && e.message || 'Le paiement n’a pas pu s’ouvrir. Réessaie dans un instant.') }));
  };
  // Retour de Stripe (?pa=merci | annule) : message, solde relu jusqu'à l'arrivée des PA (le message de Stripe peut
  // arriver au serveur quelques secondes après le retour), adresse nettoyée.
  let paBack = false;
  shopProto.paReturn = function () {
    if (paBack) return;
    paBack = true;
    let q = '';
    try { q = new URLSearchParams(location.search).get('pa') || ''; } catch (e) { q = ''; }
    if (!/^(merci|annule)$/.test(q)) return;
    try { const u = new URL(location.href); u.searchParams.delete('pa'); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); } catch (e) { /* adresse gardée */ }
    let wait = null;
    try { wait = JSON.parse(sessionStorage.getItem('pkm-pa-wait') || 'null'); sessionStorage.removeItem('pkm-pa-wait'); } catch (e) { wait = null; }
    if (q === 'annule') { setTimeout(() => { this.setState({ toast: 'Paiement annulé : rien n’a été débité.' }); this.flash(); }, 400); return; }
    const was = wait && Number.isFinite(Number(wait.pa)) ? Number(wait.pa) : null;
    setTimeout(() => { this.setState({ toast: 'Merci ! Tes PA arrivent…' }); this.flash(); }, 400);
    const sync = () => (this.gcSync ? this.gcSync() : Promise.resolve(null));
    let n = 0;
    const poll = () => Promise.resolve(sync()).then(() => {
      const now = Number(this.st().pa) || 0;
      if (was !== null && now > was) {
        this.setState({ toast: '+' + shopNum(now - was) + ' PA ajoutés à ton solde !', paShop: null }); this.flash();
        if (typeof gmParty === 'function') setTimeout(() => gmParty(500), 200);
        return;
      }
      if (++n < 8) setTimeout(poll, 2500);
      else { this.setState({ toast: 'Paiement reçu par Stripe : tes PA arrivent dans quelques minutes. Rouvre l’app si besoin.' }); this.flash(); }
    });
    setTimeout(poll, 1200);
  };
  const shopNum = n => Number(n).toLocaleString('fr-FR').replace(/\s/g, '\u00a0');
  // Ouvre « Recharger mes PA » depuis « Mes PA » (relit sur le serveur si la 1ʳᵉ recharge est encore doublée).
  shopProto.paStoreOpen = function () {
    if (typeof this.buyLocked === 'function' && this.buyLocked()) return;
    this.setState({ paStore: true, points: '', shopPaAsk: null, paErr: '' });
    this.paShopSync();
  };
  const shopTabs = (self, s) => {
    const onPa = s.shopTab === 'pa', pa = Number(s.pa) || 0, first = s.paShop ? !!s.paShop.first : !s.paBought;
    const live = typeof Cloud !== 'undefined' && Cloud.on();
    const ask = SHOP_PA_PACKS[s.shopPaAsk];
    const tot = DEX_DATA.reduce((t, e) => t + (dexPrice(e.n) || 0), 0);
    return {
      isStore: !onPa, isPa: onPa, storeOn: String(!onPa), paOn: String(onPa),
      storeCls: 'pkm-shop-tab' + (onPa ? '' : ' pkm-shop-tab-on'), paCls: 'pkm-shop-tab' + (onPa ? ' pkm-shop-tab-on' : ''),
      goStore: () => self.setState({ shopTab: 'store', shopPaAsk: null }), goPa: () => self.paStoreOpen(),
      paLogo: paStill() ? 'img/brand/pa.svg' : 'img/brand/pa-anim.svg', paBal: shopNum(pa), paTotal: shopNum(tot),
      packs: SHOP_PA_PACKS.map((k, i) => ({
        qty: shopNum(k.pa), price: k.eur, hasGift: !!k.gift, noGift: !k.gift, base: shopNum(k.base), gift: '+ ' + shopNum(k.gift) + ' offerts',
        hasTag: !!k.tag, tag: k.tag || '', tagCls: 'pkm-pas-tag' + (k.best ? ' pkm-pas-tag-g' : ''),
        cls: 'pkm-pas-pack pkm-pas-p' + i + (k.tag && !k.best ? ' pkm-pas-hot' : ''), aria: shopNum(k.pa) + ' PA pour ' + k.eur + (k.gift ? ' : ' + shopNum(k.base) + ' PA et ' + shopNum(k.gift) + ' PA offerts' : ''),
        drops: Array.from({ length: k.drops }, (_, j) => ({ cls: 'pkm-pas-drop' + (j % 2 ? ' pkm-pas-drop-b' : '') })),
        pick: () => self.setState({ shopPaAsk: i, paAdult: false, paWaive: false, paErr: '', paBusy: false })
      })),
      ask: ask ? {
        open: true, qty: shopNum(ask.pa), bonus: ask.gift ? shopNum(ask.base) + ' + ' + shopNum(ask.gift) + ' offerts' : 'Prix de base',
        first: first ? '+ ' + shopNum(ask.pa) + ' PA' : 'déjà utilisée', get: shopNum(ask.pa * (first ? 2 : 1)) + ' PA', after: shopNum(pa + ask.pa * (first ? 2 : 1)) + ' PA', price: ask.eur,
        live: live, notLive: !live,
        soon: live ? 'Paiement sécurisé par Stripe (carte, Apple Pay, Google Pay). Dropicards ne voit jamais ta carte ; tu reviens ici juste après.'
          : 'Le paiement n’est pas disponible sur cette version de l’app. Rien n’est débité.',
        payLabel: live ? (s.paBusy ? 'Ouverture du paiement sécurisé…' : 'Payer ' + ask.eur) : 'Payer ' + ask.eur + ' · bientôt',
        payCls: 'pkm-pas-pay' + (live && s.paAdult && s.paWaive ? ' pkm-pas-pay-on' : ''), busyAttr: String(!!s.paBusy),
        adult: !!s.paAdult, waive: !!s.paWaive, hasWaive: true, // app iPhone (iap.js) : pas de 2ᵉ case, la rétractation relève d'Apple
        onAdult: e => self.setState({ paAdult: !!(e && e.target && e.target.checked), paErr: '' }),
        onWaive: e => self.setState({ paWaive: !!(e && e.target && e.target.checked), paErr: '' }),
        pay: () => self.paPay(ask),
        hasErr: !!s.paErr, err: s.paErr || '',
        close: () => { if (!s.paBusy) self.setState({ shopPaAsk: null, paErr: '' }); }
      } : { open: false }
    };
  };
  // Compte à rebours de la fiche d'un ticket (2026-11-07, porteur : « une sorte de décompte avec le temps restant et la
  // date finale à côté ») : jours, heures, minutes, secondes aux couleurs du ticket, date du tirage, barre du cycle
  // écoulé (2 semaines, 1 mois, 2 mois) et « Dernière ligne droite » le dernier jour. Les chiffres sont mis à jour chaque
  // seconde directement dans la page (pas de nouveau rendu de l'app).
  const SHOP_CYCLE_MS = { '2w': 14 * 86400000, '1m': 30 * 86400000, '2m': 61 * 86400000 };
  // Tirages « bientôt » (2026-11-24, porteur : « je ne veux pas le décompte, mets "Le prochain tirage arrive bientôt"
  // afin de faire un peu patienter les gens ») : fiche d'un ticket sans compte à rebours, sans barre ni date du tirage ;
  // aucune date de tirage dans les textes. Remettre false quand les tirages commencent.
  const SHOP_DRAW_SOON = true;
  const shopCd = end => {
    const ms = Math.max(0, end - Date.now()), d = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000) % 24, m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60;
    return { ms: ms, d: String(d), h: String(h).padStart(2, '0'), m: String(m).padStart(2, '0'), s: String(sec).padStart(2, '0') };
  };
  let shopCdTimer = null;
  const shopCdUnits = (box, c) => ['d', 'h', 'm', 's'].forEach(k => { const el = box.querySelector('[data-u="' + k + '"]'); if (el && el.textContent !== c[k]) el.textContent = c[k]; });
  let shopCdApp = null;
  const shopCdTick = () => {
    const box = document.querySelector('.pkm-tks-cd'), more = document.querySelectorAll('.pkm-cdx[data-end]');
    if (!box && !more.length) { clearInterval(shopCdTimer); shopCdTimer = null; return; }
    if (box) {
      const end = Number(box.getAttribute('data-end')), cyc = Number(box.getAttribute('data-cycle')), c = shopCd(end);
      shopCdUnits(box, c);
      const bar = box.querySelector('.pkm-tks-cd-bar i');
      if (bar && cyc) bar.style.width = Math.min(100, Math.max(0, (1 - c.ms / cyc) * 100)).toFixed(2) + '%';
    }
    // Comptes à rebours des achats directs (épuisé, achat du mois) : à zéro, le stock est relu (réassort).
    let done = false;
    more.forEach(el => { const c = shopCd(Number(el.getAttribute('data-end'))); shopCdUnits(el, c); if (c.ms <= 0) done = true; });
    if (done && shopCdApp) { const app = shopCdApp; shopCdApp = null; setTimeout(() => { app.shopSync().then(() => app.setState({ shopTick: Date.now() })); }, 1500); }
  };
  const shopCdStart = self => { shopCdApp = self; if (!shopCdTimer && typeof setInterval === 'function') shopCdTimer = setInterval(shopCdTick, 1000); };
  // Compte à rebours compact (jours, heures, minutes, secondes) pour la carte d'un achat direct.
  const shopCdView = end => { const c = shopCd(end); return { end: String(end), d: c.d, h: c.h, m: c.m, s: c.s, aria: 'Encore ' + c.d + ' jours, ' + Number(c.h) + ' heures et ' + Number(c.m) + ' minutes' }; };
  // Visuel d'une carte à gagner (chemin TCGdex), sinon celui du catalogue.
  const shopCardImg = c => {
    const row = typeof TCG !== 'undefined' && TCG.byId && TCG.byId[c.id];
    const path = c.img || (row && TCG.F ? row.r[TCG.F.img] : '');
    const v = path && typeof visual === 'function' ? visual(path) : null;
    return v ? { src: v.img, srcset: v.srcset || '', hi: v.hi } : { src: '', srcset: '', hi: '' };
  };
  // Fermeture de la fiche d'un ticket : elle descend et le voile s'efface, puis elle se ferme (comme « Mon Pokédex »).
  let shopSheetClosing = false;
  const shopSheetSlide = done => {
    const sheet = document.querySelector('.pkm-tks-sheet'), scrim = document.querySelector('.pkm-tks-wrap .pkm-pas-scrim');
    let still = false; try { still = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { still = true; }
    if (shopSheetClosing) return;
    if (!sheet || !sheet.animate || still) { done(); return; }
    shopSheetClosing = true;
    sheet.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(105%)' }], { duration: 380, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' });
    if (scrim) scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => { shopSheetClosing = false; done(); }, 360);
  };
  shopProto.vPkShop = function (s) {
    const pk = Number(s.pk) || 0, tickets = s.tickets || {}, free = shopFree(s);
    const drawAt = this.shopDrawAt(s), draw = shopDrawText(new Date(drawAt));
    const tks = shopList().filter(it => it.kind === 'ticket');
    const cur = tks.find(it => it.id === s.shopTk);
    shopCdStart(this);
    // Fiche d'un ticket (appui sur un ticket) : lot du mois, cartes à choisir, achat.
    const sheet = (() => {
      if (!cur) return { open: false };
      const it = cur, open = this.shopOpen(it), prizes = this.shopPrizes(s, it.id), mine = this.shopMine(s, it.id), bought = this.shopBought(s, it.id) > 0; // aussi pour un admin (2026-11-13, porteur)
      const redo = this.shopRedo(s, it.id), tkSoon = shopSoon(it) && !bought, choosing = !tkSoon && (!bought || redo);
      const pick = prizes.find(c => c.id === s.shopCard) || (prizes.length === 1 ? prizes[0] : null);
      const can = open && !tkSoon && !bought && pk >= it.price && !!pick, ask = can && s.shopAsk === it.id;
      const price = it.price.toLocaleString('fr-FR') + ' PK';
      const end = drawAt, cyc = SHOP_CYCLE_MS['1m'], cd = shopCd(end);
      return {
        cdEnd: String(end), cdCycle: String(cyc), cdD: cd.d, cdH: cd.h, cdM: cd.m, cdS: cd.s, cdCls: 'pkm-tks-cd pkm-tks-cd-' + it.tier,
        cdW: 'width: ' + Math.min(100, Math.max(0, (1 - cd.ms / cyc) * 100)).toFixed(2) + '%', cdDate: 'Tirage le ' + draw,
        cdLast: cd.ms < 86400000, cdAria: SHOP_DRAW_SOON ? 'Le prochain tirage arrive bientôt' : 'Temps restant avant le tirage : ' + cd.d + ' jours, ' + Number(cd.h) + ' heures et ' + Number(cd.m) + ' minutes. Tirage le ' + draw + '.',
        cdShow: !SHOP_DRAW_SOON, soon: SHOP_DRAW_SOON, cdRole: SHOP_DRAW_SOON ? 'status' : 'timer', soonText: 'Le prochain tirage arrive bientôt',
        open: true, name: it.name, tag: it.tag, ticketCls: 'pkm-shop-ticket pkm-shop-ticket-xl pkm-shop-t-' + it.tier, prize: it.prize, value: it.worth,
        starsCls: it.starsCls, starsText: it.starsText,
        every: SHOP_DRAW_SOON ? it.every.replace(/, le 1er à 20 h$/, '') : it.every, draw: draw, price: price, priceN: it.price.toLocaleString('fr-FR'), note: it.note,
        use: 'Ce ticket te donne une chance de gagner la carte que tu as choisie ci-dessus, ' + (SHOP_DRAW_SOON ? 'au prochain tirage' : 'au tirage du ' + draw) + '. Un seul ticket par catégorie et par mois, un seul gagnant par tirage. Un ticket ne sert que pour ce tirage ; le gagnant est prévenu par e-mail et reçoit sa carte chez lui, après vérification de son identité.',
        // Cartes à gagner ce mois-ci.
        cardsHead: prizes.length > 1 && tkSoon ? 'Les cartes à gagner' : prizes.length > 1 ? 'Choisis ta carte' : 'La carte à gagner',
        cardsSub: redo ? 'La carte que tu avais choisie a été retirée du tirage par Dropicards. Ton ticket reste valable : choisis une autre carte.'
          : bought ? 'Ton ticket du mois participe au tirage de la carte marquée « Ton choix ».' : tkSoon ? 'À gagner au prochain tirage. Les tickets arrivent bientôt.' : prizes.length > 1 ? 'Touche la carte que tu veux gagner, puis achète ton ticket. Un seul ticket par mois : choisis bien !' : 'Ton ticket participe au tirage de cette carte.',
        hasCards: prizes.length > 0, noCards: prizes.length === 0,
        noCardsText: (SHOP_DRAW_SOON ? 'Les cartes du prochain tirage' : 'Les cartes du tirage du ' + draw) + ' arrivent très bientôt. Reviens vite pour choisir la tienne !',
        // Une seule carte (2026-11-12, porteur) : plus grande, au centre, et un appui l'agrandit en plein écran. Avec
        // plusieurs cartes, un appui la choisit ; la loupe l'agrandit.
        gridCls: 'pkm-tkc-grid' + (prizes.length === 1 ? ' pkm-tkc-one' : ''),
        cards: prizes.map(c => {
          const v = shopCardImg(c), on = !!pick && pick.id === c.id, m = mine[c.id] | 0, one = prizes.length === 1;
          const zoom = () => { if (v.src) this.setState({ tkZoom: { img: v.hi || v.src, name: c.name, info: c.info || '' } }); };
          return {
            name: c.name, info: c.info || '', hasInfo: !!c.info, img: v.src, srcset: v.srcset, hasImg: !!v.src, noImg: !v.src,
            mine: m > 0, mineText: 'Ton choix', on: String(on && choosing), cls: 'pkm-tkc' + (on && choosing ? ' pkm-tkc-on' : '') + (m > 0 ? ' pkm-tkc-mine' : ''),
            aria: c.name + (c.info ? ', ' + c.info : '') + (m ? ', ton ticket du mois' : '') + (on && choosing ? ', choisie' : '') + (one ? ' · toucher pour agrandir' : ''),
            pick: () => { if (choosing) this.setState({ shopCard: c.id, shopAsk: null }); if (one) zoom(); },
            canZoom: !one && !!v.src, zoom: zoom, zoomAria: 'Agrandir ' + c.name
          };
        }),
        zoomOpen: !!s.tkZoom, zoomImg: (s.tkZoom || {}).img || '', zoomName: (s.tkZoom || {}).name || '', zoomInfo: (s.tkZoom || {}).info || '',
        zoomClose: () => this.setState({ tkZoom: null }),
        owned: false, ownedText: '', tkSoon: tkSoon, tkSoonTitle: 'Bientôt disponible', tkSoonText: 'Les tickets arrivent très bientôt : garde tes PK !', ...shopLockView(open),
        // Ticket du mois déjà pris : « Ticket déjà acheté », le prochain au tirage suivant, compte à rebours.
        redo: redo, redoTitle: 'Carte à rechoisir', redoCan: redo && !!pick, redoNeed: redo && !pick, redoNeedText: 'Touche la carte que tu veux gagner',
        redoLabel: pick ? 'Choisir « ' + pick.name + ' »' : '', redoGo: () => pick && this.shopRechoose(it.id, pick),
        bought: bought, boughtTitle: 'Ticket déjà acheté', boughtText: SHOP_DRAW_SOON ? 'Prochain ticket disponible juste après le tirage.' : 'Prochain ticket disponible ' + shopWhen(drawAt) + ', juste après le tirage.', boughtCd: shopCdView(drawAt),
        can: can, needCard: open && !tkSoon && !bought && pk >= it.price && !pick && prizes.length > 0, needCardText: 'Choisis d’abord ta carte',
        miss: open && !tkSoon && !bought && pk < it.price, missText: 'Il te manque ' + (it.price - pk).toLocaleString('fr-FR') + ' PK',
        ask: ask, idle: !ask, buyLabel: 'Acheter un ticket · ' + price,
        confirmText: pick ? 'Échanger ' + price + ' contre 1 ' + it.name.toLowerCase() + ' pour « ' + pick.name + ' » ?' : '',
        buyOpen: () => this.setState({ shopAsk: it.id }), cancel: () => this.setState({ shopAsk: null }), buy: () => pick && this.shopBuy(it.id, pick.id),
        lock: () => this.shopLockOpen(it), close: () => shopSheetSlide(() => this.setState({ shopTk: null, shopAsk: null, shopCard: null, tkZoom: null }))
      };
    })();
    const month = this.shopMonthBuy(s);
    return {
      pk: pk.toLocaleString('fr-FR'),
      hasTk: tks.length > 0, ticketsHead: 'Tickets du tirage au sort', ticketsSub: 'Un tirage par mois pour chaque ticket avec une carte à gagner à chaque fois.',
      tickets: tks.map(it => {
        const open = this.shopOpen(it), n = this.shopBought(s, it.id), tkSoon = shopSoon(it) && !n;
        return {
          soon: tkSoon, soonText: 'Bientôt disponible',
          name: it.name, tag: it.tag, ticketCls: 'pkm-shop-ticket pkm-shop-t-' + it.tier, price: it.price.toLocaleString('fr-FR') + ' PK', priceN: it.price.toLocaleString('fr-FR'),
          prize: it.prize,
          ...shopLockView(open), owned: n > 0, ownedText: this.shopRedo(s, it.id) ? 'Carte à rechoisir' : 'Ticket déjà acheté',
          cls: 'pkm-shop-tk' + (open ? '' : ' pkm-shop-tk-off'), aria: it.name + ', ' + it.prize + ' (' + it.starsText.toLowerCase() + '), ' + it.price + ' PK, tirage ' + it.everyShort + ', ' + (open ? shopLockView(open).okLabel : shopLockView(open).lockLabel).replace(/^./, c => c.toLowerCase()) + (tkSoon ? ', bientôt disponible' : '') + '. Voir le ticket',
          pick: () => { this.setState({ shopTk: it.id, shopAsk: null, shopCard: null }); if (shopOnline()) this.shopSync(); requestAnimationFrame(() => requestAnimationFrame(() => { const sh = document.querySelector('.pkm-tks-sheet'); if (sh) sh.scrollTop = 0; })); }
        };
      }),
      sheet: sheet,
      items: SHOP_ITEMS.filter(it => it.kind !== 'ticket').map(it => {
        const n = tickets[it.id] || 0, open = this.shopOpen(it), soon = shopSoon(it), st = soon ? null : this.shopStock(s, it.id);
        const out = !!st && st.left <= 0, done = !soon && !free && !out && !!month;
        const can = open && !soon && !out && !done && pk >= it.price, ask = can && s.shopAsk === it.id;
        const price = it.price.toLocaleString('fr-FR') + ' PK';
        const choice = ask && it.choices && it.choices.indexOf(s.shopChoice) >= 0 ? s.shopChoice : '';
        // ETB (tous les 2 mois, porteur 2026-11-09) : « 1 article disponible jusqu'au 1er janvier ».
        const stockText = !st ? '' : st.left <= 0 ? 'Épuisé' : st.months > 1 ? st.left + (st.left > 1 ? ' articles disponibles' : ' article disponible') + ' jusqu’' + shopWhen(st.restock).replace(/^le /, 'au ').replace(/ à 20 h$/, '') : st.left + (st.left > 1 ? ' disponibles' : ' disponible');
        return {
          name: it.name, prize: it.prize, price: price, priceN: it.price.toLocaleString('fr-FR'), value: it.value || '', hasValue: !!it.value,
          hasHead: !!it.head, head: it.head || '', headSub: it.headSub || '', hasHeadSub: !!it.headSub,
          isTicket: false, isDeluxe: false, ticketCls: 'pkm-shop-ticket', tag: 'TICKET',
          hasImg: !!it.img, img: it.img || '', imgAlt: it.imgAlt || '', imgCls: (it.wide ? 'pkm-shop-img pkm-shop-img-wide' : 'pkm-shop-img') + (out || soon ? ' pkm-shop-img-out' : ''),
          soon: soon, soonTitle: 'Bientôt disponible', soonText: 'Cet article revient très bientôt dans le PK shop.',
          // Stock (2026-11-09, porteur) : « Plus que N ce mois-ci », points restants, puis « Épuisé » et le réassort.
          hasStock: !!st && !out, stockText: stockText, stockCls: 'pkm-stock' + (out ? ' pkm-stock-out' : st && st.left <= Math.max(1, Math.ceil(st.total / 3)) ? ' pkm-stock-low' : ''),
          dots: st && st.total <= 12 ? Array.from({ length: st.total }, (_, k) => ({ cls: 'pkm-stock-dot' + (k < st.left ? ' pkm-stock-dot-on' : '') })) : [],
          stockAria: st ? (st.left <= 0 ? 'Épuisé' : 'Encore ' + st.left + ' sur ' + st.total) : '',
          out: out, outTitle: 'Épuisé', outText: st ? 'Retour ' + shopWhen(st.restock) : '', outCd: st ? shopCdView(st.restock) : shopCdView(Date.now()),
          done: done, doneTitle: 'Tu as déjà fait ton achat du mois', doneText: month ? 'Prochain achat possible ' + shopWhen(month.next) + ' : un achat direct par compte et par mois, pour donner sa chance à tout le monde.' : '',
          doneCd: month ? shopCdView(month.next) : shopCdView(Date.now()),
          owned: n > 0, ownedText: 'Tu as ' + shopUnit(it, n),
          can: can, cannot: !can && open && !soon && !out && !done, ...shopLockView(open), lock: () => this.shopLockOpen(it),
          missText: soon ? 'Bientôt disponible' : 'Il te manque ' + (it.price - pk).toLocaleString('fr-FR') + ' PK',
          ask: ask, idle: !ask, buyLabel: 'Acheter · ' + price,
          hasChoices: ask && !!it.choices, choices: (it.choices || []).map(c => ({ label: c, on: String(c === choice), cls: 'pkm-shop-choice' + (c === choice ? ' pkm-shop-choice-on' : ''), pick: () => this.setState({ shopChoice: c }) })),
          confirmText: it.choices && !choice ? 'Choisis ton item, puis confirme (' + price + ').' : 'Échanger ' + price + ' contre « ' + it.name + (choice ? ' : ' + choice : '') + ' » ?',
          confirmOff: String(!!it.choices && !choice),
          open: () => this.setState({ shopAsk: it.id, shopChoice: null }), cancel: () => this.setState({ shopAsk: null, shopChoice: null }),
          buy: () => { if (it.choices && !choice) return; this.shopBuy(it.id, choice || undefined); }
        };
      }),
      // « Recharger mes PA » n'est plus une rubrique du PK shop (2026-11-20, porteur : « qu'elle disparaisse complètement
      // de l'onglet PK shop et qu'elle apparaisse quand l'utilisateur clique sur son solde de PA ») : page à part (r.pas).
      ...shopTabs(this, Object.assign({}, s, { shopTab: 'store', shopPaAsk: null })),
      rules: 'PK shop réservé aux abonnés du DropiPass ; les PK se gagnent en jouant et n’ont aucune valeur en euros. Achats directs en quantité limitée, réassort le 1er de chaque mois à 20 h, un par compte et par mois, ouverts 7 jours après la confirmation de ton adresse ; pièce d’identité vérifiée avant tout envoi. Google et Apple ne sont ni organisateurs, ni partenaires, ni sponsors de ces lots.',
      openRules: () => this.legalOpen('pk')
    };
  };
  // Barre des tickets sous le compteur de PK (seulement si on en a) ; elle ouvre le PK shop.
  const shopBasePk = shopProto.pkView;
  shopProto.pkView = function (s) {
    const v = shopBasePk.call(this, s), n = shopTkOn() ? shopTickets(s) : 0;
    // Avec des tickets, le compteur se resserre et la barre se place juste dessous (sans cacher le sous-titre).
    return Object.assign(v, { wrapCls: n > 0 ? 'pkm-pk-tk' : '', hasTickets: n > 0, tickets: n > 1 ? n + ' tickets' : n + ' ticket',
      ticketsAria: 'Mes tickets du tirage au sort : ' + n + '. Ouvrir le PK shop', openShop: () => this.tab('pkshop') });
  };

  // Onglet : écran « pkshop » ; le bouton Territoire de la barre du bas l'ouvre et s'allume dessus.
  const shopBaseRender = shopProto.renderVals;
  shopProto.renderVals = function () {
    const s = this.st(), r = shopBaseRender.call(this), ui = r.ui;
    if (!paBack) setTimeout(() => this.paReturn(), 0); // retour de Stripe (?pa=), quel que soit l'écran ouvert
    ui.isPkShop = s.screen === 'pkshop';
    r.pks = ui.isPkShop ? this.vPkShop(s) : { items: [] }; // « shop » est déjà la fiche d'une boutique
    // Page « Recharger mes PA », ouverte par le bouton en haut à droite de « Mes PA » (2026-11-20, porteur) ; la flèche
    // ramène à « Mes PA ».
    r.pas = s.paStore ? Object.assign(shopTabs(this, Object.assign({}, s, { shopTab: 'pa' })), { open: true,
      back: () => { if (!s.paBusy) this.setState({ paStore: false, shopPaAsk: null, paErr: '', points: 'pa', ptsLast: 'pa' }); } }) : { open: false, ask: { open: false }, packs: [] };
    if (ui.isPkShop) Object.assign(ui, { title: 'PK shop', subtitle: 'Dépense tes PK', hasSubtitle: true, hasSubRow: false, headerHome: false, headerBig: true, headerDetail: false });
    // Territoire n'est plus un onglet : écran de détail ouvert depuis l'accueil, avec Retour.
    if (ui.isTerritory) Object.assign(ui, { headerBig: false, headerDetail: true });
    r.tabShop = () => this.tab('pkshop');
    // Carte d'un ticket agrandie (2026-11-12, nuit, porteur : « on voit le bas de la page zoomé ») : la vue est posée à la
    // racine de l'app, hors de la fiche glissée, pour rester centrée à l'écran.
    const tz = s.tkZoom;
    r.tkz = tz ? { open: true, img: tz.img || '', name: tz.name || '', info: tz.info || '', close: () => this.setState({ tkZoom: null }) } : { open: false };
    const lk = s.shopLock;
    if (typeof window !== 'undefined' && window.__pkmLockGuardSet) window.__pkmLockGuardSet(!!lk);
    const hasG = !!lk && lk.g >= 0, dpOnly = { pg: 'img/brand/pregrade.svg', hist: 'img/brand/historique.svg', inv: 'img/brand/assurance.svg', cal: 'img/brand/calendrier.svg', radar: 'img/brand/radar.svg', vit: 'img/brand/vitrine.svg', ms: 'img/brand/dropipass-2b.svg', gw: 'img/brand/pkshop.svg', ticket: 'img/brand/pkshop.svg', lot: 'img/brand/pkshop.svg', box: 'img/brand/pkshop.svg' };
    r.lockw = lk ? {
      open: true, hasGrade: hasG, grade: hasG ? shopGradeName(lk.g) : '', text: shopNb(shopLockText(lk)),
      img: hasG ? 'img/grades/grade-' + (lk.g + 1) + '.svg' : lk.icon || dpOnly[lk.kind] || 'img/grades/grade-' + (this.shopGrade() + 1) + '.svg',
      cond: hasG ? 'Condition : ' + (this.tiers()[lk.g] || {}).cond + '.' : '',
      close: () => this.setState({ shopLock: null }),
      // Avantage aussi inclus dans le DropiPass (Radar depuis le 2026-11-07 ; scans, classeur, pré-gradation et
      // historique depuis le 2026-11-15) : texte et bouton vers l'offre. soon : achats fermés (store.js).
      prem: !!SHOP_DP[lk.kind] && typeof this.premOpen === 'function',
      premText: shopNb(SHOP_DP[lk.kind] || ''), soon: false, soonText: shopNb(SHOP_DP_SOON[lk.kind] || ''),
      premGo: () => { this.setState({ shopLock: null }); this.premOpen(); },
      // Fiche d'une carte et carte de dresseur fermées d'abord (2026-12-11, porteur) : sinon la page du grade s'ouvrait
      // derrière elles (vitrine verrouillée depuis la fiche du classeur).
      grades: () => { this.setState({ shopLock: null, shopTk: null, fiId: null, fiZoom: false, fiEtat: null, pcCard: null, tcs: null }); if (lk.g >= 0) this.push('grade', { gradeIx: lk.g }); }
    } : { open: false };
    return r;
  };
  const shopBaseSection = shopProto.section;
  shopProto.section = function (s) {
    if (s.screen === 'pkshop') return 'territory';
    const sec = shopBaseSection.call(this, s);
    return sec === 'territory' ? 'home' : sec;
  };
  const shopBaseParent = shopProto.parentOf;
  shopProto.parentOf = function (sc) { return sc === 'territory' ? 'home' : sc === 'pkshop' ? 'home' : shopBaseParent.call(this, sc); };

  // ——— Panneau Admin › « Cartes des tirages » (2026-11-09, porteur : « je chargerai au fur et à mesure des mois la
  // liste de 1 ou plusieurs cartes que l'on fait gagner pour chaque ticket ») ———
  // Le porteur choisit le tirage (prochain ou suivant), le ticket, cherche une carte du catalogue (rareté du ticket par
  // défaut : ultra rare, AR ou ALT ; « Toutes les raretés » sinon) et l'ajoute ; une carte déjà choisie par des joueurs
  // ne peut plus être retirée. Compte connecté : enregistré sur le serveur (admin_prize_add, 018), sinon sur l'appareil.
  const SHOP_ADM_TK = SHOP_ITEMS.filter(x => x.kind === 'ticket');
  shopProto.shopAdmLoad = function () {
    if (!shopOnline()) return Promise.resolve(null);
    return Cloud.rpc('admin_prizes').then(list => { this.setState({ admPrz: Array.isArray(list) ? list : [], admPrzErr: '' }); return list; },
      e => { this.setState({ admPrzErr: 'Liste indisponible : installe tools/supabase/install_011_a_023.sql dans Supabase Studio, puis rouvre le mode Admin (' + ((e && e.message) || 'erreur') + ')' }); return null; });
  };
  shopProto.shopAdmView = function (s) {
    const now = Date.now(), d0 = shopNextDraw(now).getTime(), d1 = shopPeriod(d0 + 3600000, 1).end, draws = [d0, d1];
    const di = s.admPrzDraw === 1 ? 1 : 0, draw = draws[di], tk = SHOP_ADM_TK.find(x => x.id === s.admPrzTk) || SHOP_ADM_TK[0];
    const online = shopOnline();
    if (online && s.admPrz === undefined && !this.__admPrzAsked) { this.__admPrzAsked = true; setTimeout(() => this.shopAdmLoad(), 0); }
    const key = shopDrawKey(draw);
    const list = online
      ? (s.admPrz || []).filter(p => p.item === tk.id && Math.abs(Date.parse(p.draw_at) - draw) < 60000).map(p => ({ pid: p.id, id: p.card, name: p.name, info: p.info, img: p.img, n: p.tickets | 0 }))
      : (((s.shopPrizes || {})[key] || {})[tk.id] || []).map(p => Object.assign({ n: 0 }, p));
    const have = new Set(list.map(p => p.id));
    const add = c => {
      if (online) {
        Cloud.rpc('admin_prize_add', { draw: new Date(draw).toISOString(), item_id: tk.id, card_id: c.id, card_name: c.name, card_info: c.info || null, card_img: c.img || null })
          .then(() => { this.setState({ toast: c.name + ' ajoutée au ' + tk.name.toLowerCase() + ' (' + shopWhen(draw) + ')' }); this.shopAdmLoad(); this.shopSync(); },
            e => this.setState({ toast: 'Ajout impossible : ' + ((e && e.message) || 'erreur') }));
        return;
      }
      const all = Object.assign({}, s.shopPrizes || {}), byTk = Object.assign({}, all[key] || {});
      byTk[tk.id] = (byTk[tk.id] || []).filter(x => x.id !== c.id).concat([{ id: c.id, name: c.name, info: c.info || '', img: c.img || '' }]);
      all[key] = byTk;
      this.setState({ shopPrizes: all, toast: c.name + ' ajoutée au ' + tk.name.toLowerCase() + ' (' + shopWhen(draw) + ')' });
    };
    // Carte déjà choisie par des joueurs (2026-11-15, porteur) : retrait possible après confirmation ; ces joueurs gardent
    // leur ticket et choisissent une autre carte (serveur 030). Sans 030, le serveur refuse encore : message d'installation.
    const remove = p => {
      if (online) {
        if (p.n > 0 && s.admPrzDel !== p.pid) { this.setState({ admPrzDel: p.pid }); return; }
        Cloud.rpc('admin_prize_remove', { prize_id: p.pid }).then(r => {
          const k = r && r.rechoose | 0;
          this.setState({ admPrzDel: null, toast: r && r.ok === false ? r.msg : p.name + ' retirée' + (k ? ' : ' + k + (k > 1 ? ' joueurs devront' : ' joueur devra') + ' choisir une autre carte' : '') });
          this.shopAdmLoad(); this.shopSync();
        }, e => {
          const m = (e && e.message) || 'Retrait impossible';
          this.setState({ admPrzDel: null, toast: /déjà choisi cette carte/.test(m) ? 'Le serveur n’a pas encore la mise à jour : colle tools/supabase/030_tirages_cartes.sql dans Supabase Studio, puis réessaie.' : m });
        });
        return;
      }
      const all = Object.assign({}, s.shopPrizes || {}), byTk = Object.assign({}, all[key] || {});
      byTk[tk.id] = (byTk[tk.id] || []).filter(x => x.id !== p.id);
      all[key] = byTk;
      this.setState({ shopPrizes: all, toast: p.name + ' retirée' });
    };
    // Recherche dans le catalogue (nom, extension, numéro), rareté du ticket par défaut.
    const q = fold(String(s.admPrzQ || '').trim()), F = TCG.F, sets = (TCG.doc && TCG.doc.sets) || {};
    let found = [];
    if (q.length >= 2 && TCG.status === 'ready') {
      const words = q.split(/\s+/);
      for (const x of TCG.rows) {
        if (!s.admPrzAll && x.r[F.rarity] !== tk.rarity) continue;
        if (!words.every(w => x.hay.indexOf(w) >= 0)) continue;
        found.push(x);
        if (found.length >= 12) break;
      }
    }
    const cardOf = x => { const r = x.r, st = sets[r[F.set]] || []; return { id: r[F.id], name: r[F.name], info: [st[0] || r[F.set], r[F.num], r[F.rarity]].filter(Boolean).join(' · '), img: r[F.img] || '' }; };
    return {
      head: 'Cartes des tirages (PK shop)',
      text: 'Chaque mois, ajoute une ou plusieurs cartes par ticket : les joueurs choisissent la leur avant d’acheter. Bronze : AR (5 à 15 €) ; Argent : ALT (15 à 30 €) ; Or : ALT (30 à 50 €). Tu peux retirer une carte même déjà choisie : ces joueurs gardent leur ticket et en choisissent une autre.',
      draws: draws.map((t, i) => ({ label: 'Tirage ' + shopWhen(t).replace(/^le /, 'du '), on: String(i === di), cls: 'pkm-admz-chip' + (i === di ? ' pkm-admz-chip-on' : ''), pick: () => this.setState({ admPrzDraw: i }) })),
      tks: SHOP_ADM_TK.map(x => ({ label: x.tag, on: String(x.id === tk.id), cls: 'pkm-admz-chip pkm-admz-' + x.tier + (x.id === tk.id ? ' pkm-admz-chip-on' : ''), pick: () => this.setState({ admPrzTk: x.id }) })),
      list: list.map(p => {
        const v = shopCardImg(p), sure = !!p.n && s.admPrzDel === p.pid;
        return { name: p.name, info: p.info || '', img: v.src, hasImg: !!v.src, n: p.n ? p.n + ' ticket' + (p.n > 1 ? 's' : '') : 'aucun ticket', remove: () => remove(p),
          removeAria: (sure ? 'Confirmer le retrait de ' : 'Retirer ') + p.name, rmLabel: sure ? 'Confirmer' : 'Retirer', rmCls: 'pkm-admz-x' + (sure ? ' pkm-admz-x-sure' : ''),
          warn: sure, warnText: p.n + (p.n > 1 ? ' joueurs ont choisi cette carte : ils garderont leur ticket et devront' : ' joueur a choisi cette carte : il gardera son ticket et devra') + ' en choisir une autre.',
          cancel: () => this.setState({ admPrzDel: null }) };
      }),
      hasList: list.length > 0, empty: list.length === 0, emptyText: 'Aucune carte pour ce ticket et ce tirage : les joueurs ne peuvent pas encore l’acheter.',
      q: s.admPrzQ || '', onQ: e => this.setState({ admPrzQ: e.target.value }),
      all: String(!!s.admPrzAll), allLabel: s.admPrzAll ? 'Toutes les raretés' : 'Rareté du ticket : ' + tk.rarity, toggleAll: () => this.setState({ admPrzAll: !s.admPrzAll }),
      status: TCG.status !== 'ready' ? 'Chargement du catalogue…' : q.length < 2 ? 'Tape au moins 2 lettres (nom, extension ou numéro).' : found.length ? '' : 'Aucune carte trouvée' + (s.admPrzAll ? '' : ' dans cette rareté'),
      hasStatus: TCG.status !== 'ready' || q.length < 2 || !found.length,
      found: found.map(x => { const c = cardOf(x), v = shopCardImg(c), on = have.has(c.id); return { name: c.name, info: c.info, img: v.src, hasImg: !!v.src, added: on, can: !on, add: () => add(c), addAria: 'Ajouter ' + c.name + ' au tirage' }; }),
      hasErr: !!s.admPrzErr, err: s.admPrzErr || ''
    };
  };
  const shopBaseAdm = shopProto.admView;
  shopProto.admView = function (s) {
    const r = shopBaseAdm.call(this, s);
    r.przOn = shopTkOn();
    r.prz = r.sheet ? this.shopAdmView(s) : { list: [], found: [], draws: [], tks: [] };
    return r;
  };
