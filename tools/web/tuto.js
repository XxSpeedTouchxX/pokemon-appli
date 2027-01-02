  // ——— Didacticiel (2026-10-25 ; refait le 2026-10-28, puis v3 le même soir, demandes du porteur) ———
  // À la première installation, une fois l'accueil guidé fermé : « Veux-tu suivre le didacticiel ? ». Si oui, on
  // choisit son starter (Bulbizarre, Salamèche, Carapuce ou Pikachu : un seul choix, qui devient aussi le compagnon).
  // Le starter présente ensuite l'app lui-même, partie par partie :
  // - ce dont il parle est encadré (cadre jaune animé, le reste assombri) et relié à lui par un trait ; la bulle se
  //   place au-dessus ou au-dessous, là où elle ne cache rien, et le cadre s'arrête avant elle ;
  // - son texte s'écrit lettre par lettre, sa bouche s'ouvre et se ferme (tools/sprites/make_talk.py), sans voix
  //   depuis le 2026-11-22 (porteur) ; la voix (voice.js) ne reste que pour l'explication de « Ma ligue » ;
  // - on avance en touchant « Suivant », mis en avant (rien n'avance tout seul) ;
  // - pendant la visite, la place du compagnon dans « Valeur de toute ma collection » est vide : le starter y revient
  //   à la fin (« Maintenant que tu connais toute l'appli, tu pourras me trouver ici ! ») ;
  // - le Pokédex est présenté en détail (appareil, PA, arbre d'évolution), bulle en bas depuis le 2026-11-23 : les
  //   onglets « Jeux à PK » / « Pokédex » restent visibles en haut, « Pokédex » entouré ; une phrase annonce le PK shop.
  // Retouches du 2026-10-29 (porteur : « plus fluide », cadres) : la place de la bulle est choisie avant de faire
  // défiler (plus de saut ni de second défilement), la bulle prend d'emblée la hauteur de sa phrase, le cadre suit sa
  // cible en douceur image par image (plus de transition CSS relancée à chaque image pendant le défilement) ; le cadre
  // du radar s'arrête sous la carte du radar (« kids »), celui du PK shop est un carré centré sur l'icône (« ico ») ;
  // l'étape « fiche du Pokémon » est retirée ; à la fin, le starter arrive exactement à la taille du compagnon.
  // Pour le revoir : Profil › « Revoir le didacticiel », ou le lien ?tuto=1 (sans redemander le starter s'il est déjà
  // choisi). La visite est construite hors de Vue (calque .pkm-tuto-host, vide dans le gabarit), comme la carte du
  // Radar : le texte qui s'écrit et le cadre qui suit l'élément ne relancent pas le rendu de l'app.
  // État « tuto » (enregistré) : 'ask' (à proposer), 'done' (vu ou refusé). Étape en cours : tutoStep (non enregistrée).
  const TUTO_CHAR_MS = 30;
  const TUTO_NAV = 'nav[aria-label="Navigation principale"] ';
  // Textes du porteur (2026-10-30), orthographe revue ; encadré des PA dans le Pokédex et solde des PK ajoutés,
  // « Tous les Pokémon » retiré. « fit » : sur un petit écran, seuls les premiers enfants sont encadrés (la valeur reste
  // entière au-dessus de la bulle). « pad » de 12 px sur la valeur (2026-11-01, porteur : des lettres touchaient le cadre).
  // Retouches du 2026-11-22 (porteur) : voix du compagnon coupée (tutoVoiceOn) ; « Mon classeur » toujours dans son
  // cadre, bulle en bas (« under » : le titre passait sous la bulle quand la courbe de la valeur était pliée) ; nouvelles
  // étapes « Le coin des dresseurs » (ses 4 rubriques, « list ») et « jeux à PK » (titre « Jeux », onglets et booster entier encadrés, « whole »), juste après les séries ; anneau de
  // l'onglet centré sur son icône ; cadre du solde de PK arrondi comme celui des PA ; cadres des étapes du haut arrêtés
  // au-dessus de la barre du bas (l'arbre d'évolution passait sous l'anneau de la manette) ; « PK et PA gagnés » ; plus
  // de message « À toi de jouer ! » à la fin.
  const TUTO_STEPS = [
    { tab: 'home', sel: 'section[aria-label="Valeur de ma collection"]', fit: 2, pad: 12, text: 'Salut ! Ici, tu vois la valeur de toute ta collection : cartes et produits scellés, au prix du marché.' },
    { tab: 'home', sel: 'section[aria-label="Mon classeur"]', under: true, text: 'Ici, tu pourras trouver ton classeur : il servira à ranger toutes les cartes et tous les produits scellés de ta collection.' },
    { tab: 'home', sel: TUTO_NAV + 'button[aria-label^="Scanner"]', text: 'Ici, c’est le Scan Dropicards : grâce à lui, tu pourras scanner rapidement ta carte et connaître sa valeur sur le marché actuel.' },
    { tab: 'home', sel: 'section[aria-label="Boutiques près de toi"]', kids: 2, text: 'Tu pourras retrouver ici le radar des boutiques : il te permettra de localiser précisément les boutiques qui vendent du Pokémon autour de toi, et la probabilité d’y trouver des items.' },
    { tab: 'collection', sel: 'nav[aria-label="Aller à une série"]', sweep: true, text: 'Ici, tu pourras retrouver toutes les séries et leurs extensions. Touche une carte pour voir ses infos, et ajoute-la dans ton classeur si tu la possèdes déjà.' },
    // Textes du porteur (2026-11-22), orthographe revue ; une ligne par rubrique.
    { tab: 'coin', sel: '.pkm-coin-tabs-4', pad: 6, list: true, text: 'Voici le coin des dresseurs et ses 4 rubriques :\n• Ma ligue : un classement général pour te confronter à tous les utilisateurs de Dropicards et tenter de gagner des lots.\n• La vitrine de nos partenaires : découvre les boutiques qui collaborent avec Dropicards.\n• Parrainer un ami : gagne des PL (points de loyauté) en parrainant tes amis et grimpe dans le classement général.\n• Calendrier JCC : ne rate pas les prochaines sorties Pokémon.' },
    // Jeux à PK (2026-11-22, porteur) : le cadre prend le titre « Jeux » (« also »), les onglets et tout le booster.
    { tab: 'market', sel: 'section[aria-label="Booster PK"]', also: 'h1.pkm-hb-title', kids: 2, under: true, small: true, whole: true, text: 'Ici, tu retrouveras les jeux à PK : ils te permettent de gagner des PK chaque jour. Par exemple ici, le Booster PK à ouvrir, mais d’autres jeux t’attendent plus bas dans la page !' },
    // Pokédex (2026-11-23, porteur) : bulle en bas, onglets « Jeux à PK » / « Pokédex » visibles en haut (« tabs »).
    { tab: 'market', dex: true, sel: '.pkm-dex-device', under: true, small: true, tabs: true, text: 'Voici ton Pokédex : tu pourras y voir ton compagnon.' },
    // PA (2026-11-23, porteur : « les PA ne sont pas bien encadrés ») : l'appareil entier sous les onglets (« place »), cadre
    // plus large autour de l'écran des PA.
    { tab: 'market', dex: true, sel: '.pkm-dex-lcd-r', place: '.pkm-dex-device', pad: 10, under: true, small: true, tabs: true, text: 'Les PA sont des points d’Aura : tu les gagnes en te connectant chaque jour à l’appli. Plus tu te connectes, plus tu crées de liens avec ton compagnon, et plus tu gagnes de PA !' },
    // Arbre (2026-11-23, porteur : « fais en sorte de bien voir l'arbre ») : marge du cadre réduite, l'arbre aussi grand
    // que l'écran le permet.
    { tab: 'market', dex: true, tree: true, sel: '[aria-label="Route d’évolution"]', pad: 4, under: true, small: true, tabs: true, text: 'Ici, tu trouveras l’arbre d’évolution de ton Pokémon : plus tu obtiens de PA, plus tu as de chances de faire évoluer ton compagnon.' },
    { tab: 'market', sel: 'header .pkm-pa-bar', text: 'Chaque jour, touche ton solde de PA pour récupérer tes PA : tu peux en obtenir jusqu’à 80 quotidiennement !' }, // texte du porteur, 2026-11-01 ; 80 depuis le 2026-11-09 (avant : 70) ; 70 depuis les gains du 2026-11-02
    { tab: 'market', sel: 'header button[aria-label^="Mes PK"]', inner: true, pad: 3, text: 'Ici, tu retrouveras tes PK : ils te serviront à acheter des items, mais aussi à monter en grade pour profiter de plein d’avantages.' },
    { tab: 'home', sel: TUTO_NAV + 'button[aria-label="PK shop"]', ico: 42, get text() { return 'Dans l’onglet PK shop, tu pourras acheter plein d’items' + (typeof storeApp !== 'undefined' && storeApp ? '' : ' avec le DropiPass,') + ' grâce à tes PK et PA gagnés !'; } },
    // Étape du bandeau « Comment gagner des points ? » retirée le 2026-11-26 (porteur : « elle ne sert à rien ») ;
    // le bandeau reste sur l'accueil.
    // Cadre serré (« snug ») depuis le 2026-12-04 (porteur, capture d'iPhone : les 2 coins du haut passaient sous la barre
    // d'état) : cadre de 46 px autour de l'emblème, coins du haut collés au cadre, toujours visibles.
    // Grade (2026-11-26, porteur : « juste avant le dernier conseil, encadre le petit logo du grade en haut de Dropicards
    // et explique rapidement : ici tu trouveras ton grade, chaque nouveau grade débloque de nouveaux avantages »).
    { tab: 'home', sel: 'header button.pkm-hh-grade', ico: 42, pad: 2, snug: true, text: 'Ici, tu retrouves ton grade. Gagne des PK et débloque les Pokémon de ton Pokédex pour monter en grade : chaque nouveau grade te donne de nouveaux avantages dans l’appli (plus de scans, des jeux plus souvent, un classeur plus grand…). Touche-le pour les découvrir !' },
    { tab: 'home', sel: 'button[aria-label^="Compagnon : "]', final: true, text: 'Maintenant que tu connais toute l’appli, tu pourras me trouver ici !' }
  ];
  // ——— Mini-tuto de « Ma ligue » (2026-11-14, porteur : « lorsque l'utilisateur va cliquer la première fois sur Ma
  // ligue, qu'on lui explique rapidement qu'il y a un championnat chaque saison, avec un classement, et que pour monter
  // dans le classement il faut remplir les défis de l'onglet Mes missions ») : même moteur, même starter qui parle,
  // 5 étapes ; une seule fois par appareil (état « ligueTuto »), à revoir depuis le bas du classement.
  // « Ma ligue » est la 1ʳᵉ bulle de « Le coin des dresseurs » depuis le 2026-11-21 (coin.js).
  const ligueOn = s => s.screen === 'coin' && !(s.coinTab === 'vit' || s.coinTab === 'par' || s.coinTab === 'cal');
  // 2027-01-02 (porteur) : « unpin » : la saison et les onglets, figés en haut de la page, défilent avec elle le temps de
  // l'étape (ils cachaient une partie de la carte) ; « near » : la carte entière juste sous l'en-tête.
  const LIGUE_STEPS = [
    { tab: 'coin', pg: 'board', sel: 'section.pkm-pg-season', noRing: true, text: 'Bienvenue dans ta ligue ! Chaque saison dure 60 jours : c’est un championnat entre tous les dresseurs de Dropicards.' },
    { tab: 'coin', pg: 'board', sel: 'section.pkm-pg-card', noRing: true, unpin: true, near: true, text: 'Voici ta carte : ta place au classement et tes Points de loyauté (PL) de la saison. Plus tu as de PL, plus tu montes !' },
    { tab: 'coin', pg: 'board', sel: 'section[aria-label="Lots de la saison"]', noRing: true, unpin: true, text: 'À la fin de la saison, les 5 premiers du classement gagnent des lots : des boosters Règne Delta ou 1 mois de DropiPass ! La saison commence dès qu’il y aura 100 dresseurs.' },
    { tab: 'coin', pg: 'board', sel: '.pkm-pg-tabs > button:last-child', pad: 4, noRing: true, text: 'Pour monter au classement, remplis les missions de l’onglet « Mes missions ».' },
    { tab: 'coin', pg: 'earn', sel: 'section[aria-label="Missions"], .pkm-ple-msg', noRing: true, unpin: true, last: true, text: 'Parraine tes amis, suis Dropicards sur les réseaux, ouvre l’appli plusieurs jours d’affilée et partage-la : chaque mission te rapporte des PL. Bonne chance pour la saison !' }
  ];
  // Visite en cours : le didacticiel de l'app (TUTO_STEPS) ou celui de « Ma ligue » (LIGUE_STEPS).
  let TSTEPS = TUTO_STEPS;
  const TUTO_TALKERS = [1, 4, 7, 25];
  const tutoProto = Component.prototype;
  const tutoForce = () => { try { return /[?&]tuto=1(&|$)/.test(location.search); } catch (e) { return false; } };
  let tutoForced = tutoForce(); // ?tuto=1 : la question revient une fois, même si le didacticiel a déjà été vu
  const tutoStill = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };
  const tutoMuted = () => { try { return localStorage.getItem('pkm-tuto-sound') === 'off'; } catch (e) { return false; } };
  // Voix : celle choisie par le porteur (VOICE_DEFAULT) ; ?voix=… ou la clé pkm-tuto-voice pour en essayer une autre.
  const tutoVoice = () => {
    let v = '';
    try { v = (/[?&]voix=([\w-]+)/.exec(location.search) || [])[1] || localStorage.getItem('pkm-tuto-voice') || ''; } catch (e) { v = ''; }
    if (/^\d+$/.test(v) && VOICE_LIST[Number(v) - 1]) v = VOICE_LIST[Number(v) - 1].id;
    return VOICE_LIST.some(x => x.id === v) ? v : VOICE_DEFAULT;
  };
  const tutoTts = () => { const v = VOICE_LIST.find(x => x.id === tutoVoice()); return !!(v && v.tts); };

  // Contexte audio créé au toucher (« Oui, c'est parti », choix du starter, « Revoir le didacticiel ») : les
  // navigateurs l'exigent.
  let tutoAc = null, tutoOut = null;
  const tutoAudioInit = () => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!tutoAc) { tutoAc = new AC(); tutoOut = tutoAc.createGain(); tutoOut.gain.value = 1; tutoOut.connect(tutoAc.destination); }
      if (tutoAc.state === 'suspended') tutoAc.resume();
    } catch (e) { tutoAc = null; }
  };
  // Voix du compagnon : seulement pour l'explication de « Ma ligue » ; coupée dans le didacticiel de départ et le
  // remerciement du starter (2026-11-22, porteur : « supprime le son lorsque ton compagnon parle »).
  const tutoVoiceOn = () => TUTO.mode === 'ligue';
  const tutoSay = (ch, i) => { if (tutoVoiceOn() && tutoAc && !tutoMuted() && !tutoTts()) voicePlay(tutoAc, tutoOut, tutoVoice(), TUTO.mon, ch, i); };

  // ——— Calque de la visite (hors de Vue) ———
  const TUTO = { comp: null, i: -1, mon: 25, typed: 0, text: '', typing: null, raf: 0, el: null, tab: null, done: false };
  const tutoMk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const tutoBuild = () => {
    const host = document.querySelector('.pkm-tuto-host');
    if (!host) return null;
    if (TUTO.el && TUTO.el.host === host) return TUTO.el;
    host.innerHTML = '';
    const frame = tutoMk('div', 'pkm-tt-frame');
    frame.setAttribute('aria-hidden', 'true');
    frame.innerHTML = '<i class="pkm-tt-c pkm-tt-c1"></i><i class="pkm-tt-c pkm-tt-c2"></i><i class="pkm-tt-c pkm-tt-c3"></i><i class="pkm-tt-c pkm-tt-c4"></i>';
    const ring = tutoMk('div', 'pkm-tt-ring');
    ring.setAttribute('aria-hidden', 'true');
    // Second anneau : l'onglet « Pokédex » en haut de la page (étapes du Pokédex, 2026-11-23).
    const ring2 = tutoMk('div', 'pkm-tt-ring pkm-tt-ring2');
    ring2.setAttribute('aria-hidden', 'true');
    const link = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    link.setAttribute('class', 'pkm-tt-link'); link.setAttribute('aria-hidden', 'true');
    link.innerHTML = '<path d=""></path><circle r="5"></circle>';
    const box = tutoMk('section', 'pkm-dark pkm-tuto-bubble');
    box.setAttribute('aria-label', 'Didacticiel'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    // Clavier : Tab reste dans la bulle (Passer, son, Suivant), Échap arrête la visite.
    box.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); if (TUTO.comp) TUTO.comp.tutoEnd(false); return; }
      if (ev.key !== 'Tab') return;
      const els = [...box.querySelectorAll('button')].filter(b => !b.hidden), i = els.indexOf(document.activeElement);
      if (i < 0 || (ev.shiftKey && i === 0) || (!ev.shiftKey && i === els.length - 1)) { ev.preventDefault(); els[ev.shiftKey ? els.length - 1 : 0].focus(); }
    });
    box.innerHTML = '<div class="pkm-tt-row"><div class="pkm-tt-mon" aria-hidden="true"><img class="pkm-tt-m0" alt="" width="104" height="108"><img class="pkm-tt-m1" alt="" width="104" height="108"></div>'
      + '<div class="pkm-tt-say"><p class="pkm-tuto-text"><span class="pkm-tt-typed" aria-hidden="true"></span><span class="pkm-tt-caret" aria-hidden="true"></span></p></div></div>'
      + '<p class="pkm-sr pkm-tt-full" aria-live="polite"></p>'
      + '<div class="pkm-tt-bar"><button type="button" class="pkm-tt-skip">Passer</button><span class="pkm-tt-dots" aria-hidden="true"></span><span class="pkm-sr pkm-tt-count"></span>'
      + '<button type="button" class="pkm-tt-snd" aria-label="Son du didacticiel"></button></div>'
      // « Étape précédente » (2026-10-31, porteur) : pour revoir ce qu'on n'a pas bien compris.
      + '<div class="pkm-tt-go"><button type="button" class="pkm-tt-prev" aria-label="Étape précédente"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"></path></svg></button>'
      + '<button type="button" class="pkm-tt-next"><span>Suivant</span><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg></button></div>';
    host.append(frame, ring, ring2, link, box);
    const q = s => box.querySelector(s);
    TUTO.el = { host: host, frame: frame, ring: ring, ring2: ring2, link: link, box: box, mon: q('.pkm-tt-mon'), m0: q('.pkm-tt-m0'), m1: q('.pkm-tt-m1'), typed: q('.pkm-tt-typed'),
      full: q('.pkm-tt-full'), dots: q('.pkm-tt-dots'), count: q('.pkm-tt-count'), next: q('.pkm-tt-next'), prev: q('.pkm-tt-prev'), nextLabel: q('.pkm-tt-next span'), skip: q('.pkm-tt-skip'), snd: q('.pkm-tt-snd'), last: '' };
    TUTO.el.dots.innerHTML = TSTEPS.map(() => '<i></i>').join('');
    TUTO.el.next.addEventListener('click', () => tutoNext());
    TUTO.el.prev.addEventListener('click', () => tutoPrev());
    TUTO.el.skip.addEventListener('click', () => TUTO.comp && TUTO.comp.tutoEnd(false));
    TUTO.el.snd.addEventListener('click', () => {
      try { localStorage.setItem('pkm-tuto-sound', tutoMuted() ? 'on' : 'off'); } catch (e) { /* stockage indisponible */ }
      if (tutoMuted()) voiceStop(); else tutoAudioInit();
      tutoSnd();
    });
    tutoSnd();
    // Le focus va sur « Suivant » (il était sur le bouton du starter, retiré par Vue).
    setTimeout(() => { try { TUTO.el && TUTO.el.next.focus({ preventScroll: true }); } catch (e) { /* rien */ } }, 80);
    return TUTO.el;
  };
  const tutoSnd = () => {
    const b = TUTO.el && TUTO.el.snd;
    if (!b) return;
    const off = tutoMuted();
    b.setAttribute('aria-pressed', off ? 'false' : 'true');
    b.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"></path>' + (off ? '<path d="M17 9l5 6M22 9l-5 6"></path>' : '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"></path>') + '</svg>';
  };
  const tutoMouth = open => { if (TUTO.el) TUTO.el.mon.classList.toggle('pkm-tt-talk', !!open); };
  // Écrit le texte lettre par lettre ; bouche et voix suivent les lettres, une pause aux signes de ponctuation.
  const tutoType = text => {
    const el = TUTO.el;
    clearTimeout(TUTO.typing);
    TUTO.text = text; TUTO.typed = 0; el.typed.textContent = ''; el.box.classList.add('pkm-tt-typing');
    // Zone lue par les lecteurs d'écran : remplie juste après sa création, pour que la première phrase soit annoncée.
    clearTimeout(TUTO.sayT); TUTO.sayT = setTimeout(() => { el.full.textContent = text; }, 60);
    if (tutoVoiceOn() && tutoAc && !tutoMuted() && tutoTts()) voiceSpeak(text, TUTO.mon);
    if (tutoStill()) { TUTO.typed = text.length; el.typed.textContent = text; tutoSay('a', 0); tutoTyped(); return; }
    const tick = () => {
      if (TUTO.typed >= text.length) { tutoTyped(); return; }
      const i = TUTO.typed, ch = text[TUTO.typed++];
      el.typed.textContent = text.slice(0, TUTO.typed);
      const letter = /[0-9A-Za-zÀ-ÿ]/.test(ch);
      tutoMouth(letter && Math.floor(TUTO.typed / 3) % 2 === 0);
      tutoSay(ch, i);
      TUTO.typing = setTimeout(tick, /[.!?]/.test(ch) ? 260 : /[,:;]/.test(ch) ? 140 : TUTO_CHAR_MS);
    };
    tick();
  };
  // Fin de l'écriture : « Suivant » s'allume (rien n'avance tout seul).
  const tutoTyped = () => {
    tutoMouth(false);
    if (TUTO.el) { TUTO.el.box.classList.remove('pkm-tt-typing'); TUTO.el.box.classList.add('pkm-tt-ready'); }
  };
  // « Suivant » : termine d'abord la phrase en cours, puis passe à l'étape suivante.
  const tutoNext = () => {
    const st = TSTEPS[TUTO.i];
    if (!st || !TUTO.el || TUTO.done) return;
    if (TUTO.typed < TUTO.text.length) { clearTimeout(TUTO.typing); TUTO.typed = TUTO.text.length; TUTO.el.typed.textContent = TUTO.text; tutoTyped(); return; }
    voiceStop();
    if (st.final) tutoFly();
    else if (st.last) { if (TUTO.comp) TUTO.comp.tutoEnd(true); }
    else if (TUTO.comp) TUTO.comp.tutoGo(TUTO.i + 1);
  };
  // Retour à l'étape d'avant (sa page s'ouvre au besoin, la phrase s'écrit de nouveau).
  const tutoPrev = () => {
    if (!TUTO.el || TUTO.done || TUTO.i <= 0 || !TUTO.comp) return;
    clearTimeout(TUTO.typing); voiceStop();
    TUTO.comp.tutoGo(TUTO.i - 1);
  };
  // Étape des séries (2026-10-31, porteur) : pendant que le compagnon parle, la barre des séries défile lentement de
  // gauche à droite (9 s), puis s'arrête ; rien si les animations sont réduites.
  const tutoSweep = nav => {
    cancelAnimationFrame(TUTO.sweep);
    if (!nav || tutoStill()) return;
    const max = nav.scrollWidth - nav.clientWidth;
    if (max < 8) return;
    nav.scrollLeft = 0;
    let t0 = 0;
    const step = now => {
      if (!t0) t0 = now;
      const k = Math.min(1, (now - t0) / 9000), e = 0.5 - Math.cos(Math.PI * k) / 2;
      nav.scrollLeft = Math.round(max * e);
      if (k < 1 && TSTEPS[TUTO.i] && TSTEPS[TUTO.i].sweep) TUTO.sweep = requestAnimationFrame(step);
    };
    TUTO.sweep = requestAnimationFrame(step);
  };
  // Dessin d'une image (pixels non transparents), en coordonnées de l'écran, et la taille d'un pixel de l'image : le
  // starter de la bulle et le compagnon n'ont ni les mêmes marges ni la même boîte (object-fit: contain).
  const tutoInk = img => {
    const R = img.getBoundingClientRect(), w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return { left: R.left, top: R.top, width: R.width, height: R.height, px: 0 };
    const k = Math.min(R.width / w, R.height / h), ox = R.left + (R.width - w * k) / 2, oy = R.top + (R.height - h * k) / 2;
    let f = { l: 0, t: 0, r: w, b: h };
    try {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 >= 0) f = { l: x0, t: y0, r: x1 + 1, b: y1 + 1 };
    } catch (e) { /* image illisible : sa boîte entière */ }
    return { left: ox + f.l * k, top: oy + f.t * k, width: (f.r - f.l) * k, height: (f.b - f.t) * k, px: k };
  };
  // Fin : le starter saute à la place du compagnon (vide pendant la visite) et y arrive exactement à la taille du
  // compagnon (2026-10-29, porteur : il ne doit plus grossir en entrant dans sa case), puis le calque disparaît.
  const tutoFly = () => {
    const el = TUTO.el, target = document.querySelector('button[aria-label^="Compagnon : "] img');
    if (TUTO.done) return;
    TUTO.done = true; clearTimeout(TUTO.typing);
    const finish = () => TUTO.comp && TUTO.comp.tutoEnd(true);
    if (!el || !target || tutoStill()) { finish(); return; }
    tutoMouth(false);
    el.host.classList.add('pkm-tt-out');
    // Sans l'animation de repos, depuis le coin haut gauche : la translation et l'échelle se calculent simplement.
    el.mon.classList.add('pkm-tt-fly'); el.mon.style.transformOrigin = '0 0'; el.mon.style.transform = 'none';
    // Même dessin, même taille de pixel : l'échelle vient de la taille d'un pixel (la boîte du dessin du compagnon
    // change avec l'image en cours de son animation, la flamme de Salamèche par exemple) ; on aligne les pieds.
    const m = el.mon.getBoundingClientRect(), a = tutoInk(el.m0), b = tutoInk(target);
    const k = a.px && b.px ? b.px / a.px : b.height / a.height;
    const tx = b.left + b.width / 2 - (m.left + (a.left - m.left + a.width / 2) * k);
    const ty = b.top + b.height - (m.top + (a.top - m.top + a.height) * k);
    void el.mon.offsetWidth;
    el.mon.style.transform = 'translate(' + tx.toFixed(1) + 'px, ' + ty.toFixed(1) + 'px) scale(' + k.toFixed(4) + ')';
    TUTO.fly = setTimeout(finish, 950);
  };
  // Bulle en bas : au-dessus de la barre du bas (92 px), ou tout en bas, par-dessus la barre (« pkm-tt-low », 10 px),
  // quand ce qui est présenté ne tient pas au-dessus d'elle (2026-11-01, porteur : « l'encadré est trop petit,
  // agrandis-le pour voir tout l'encadré » : sur un petit écran, la bulle coupait la valeur de la collection).
  // Étape en liste (« Le coin des dresseurs ») : la bulle descend juste au-dessus de l'anneau de l'onglet (style posé
  // par tutoShow), pour laisser voir les 4 rubriques en haut même sur un petit écran.
  const tutoBottom = () => { const el = TUTO.el, b = el ? parseFloat(el.box.style.bottom) : NaN; return b >= 0 ? b : el && el.box.classList.contains('pkm-tt-low') ? 10 : 92; };
  // Marge sous la bulle sur un iPhone plein écran (fullscreen.css).
  const tutoMb = () => (TUTO.el ? parseFloat(getComputedStyle(TUTO.el.box).marginBottom) || 0 : 0);
  // Haut de la bulle quand elle est en haut : 14 px, sous la barre d'état d'un iPhone plein écran (fullscreen.css ;
  // 2027-01-02, porteur : le haut du texte passait sous l'encoche).
  const tutoTop = () => 14 + (TUTO.el ? parseFloat(getComputedStyle(TUTO.el.box).marginTop) || 0 : 0);
  // Place libre entre le haut de la zone qui défile et la bulle en bas.
  const tutoRoom = (t, bottom) => {
    const main = t.closest('main'), top = main ? main.getBoundingClientRect().top : 0, bh = TUTO.el ? TUTO.el.box.offsetHeight : 260;
    return window.innerHeight - (bottom != null ? bottom : tutoBottom()) - tutoMb() - bh - 14 - top - 8;
  };
  // Rectangle encadré : l'élément, ses premiers enfants seulement (« kids » : le titre et la carte du radar, sans les
  // petites lignes en dessous) ou un carré centré sur son icône (« ico » : l'onglet PK shop). « also » : le cadre monte
  // jusqu'au texte d'un autre élément visible (le titre « Jeux » de la page, sans l'interligne au-dessus des lettres :
  // les coins du cadre ne touchent pas le solde de PA) et prend toute la largeur de l'élément présenté.
  const tutoRect = (t, st) => {
    const r = tutoRect1(t, st), a = st.also && [...document.querySelectorAll(st.also)].find(e => e.getBoundingClientRect().height > 0);
    if (!a) return r;
    const rg = document.createRange(); rg.selectNodeContents(a);
    const q = rg.getBoundingClientRect(), T = t.getBoundingClientRect();
    const o = { left: Math.min(r.left, q.left, T.left), right: Math.max(r.right, q.right, T.right), top: Math.min(r.top, q.top + 4), bottom: Math.max(r.bottom, q.bottom) };
    o.width = o.right - o.left; o.height = o.bottom - o.top;
    return o;
  };
  const tutoRect1 = (t, st) => {
    // Solde des PK (2026-10-31, porteur) : le cadre suit la pastille elle-même, pas sa zone de toucher, pour ne plus
    // mordre sur le solde de PA juste dessous.
    if (st.inner && t.firstElementChild) return t.firstElementChild.getBoundingClientRect();
    if (st.fit && !st.kids && tutoRoom(t) < t.getBoundingClientRect().height + 2 * (st.pad != null ? st.pad : 6)) st = Object.assign({}, st, { kids: st.fit });
    if (st.ico) {
      const r = (t.querySelector('svg') || t).getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, h = st.ico / 2;
      return { left: cx - h, top: cy - h, right: cx + h, bottom: cy + h, width: st.ico, height: st.ico };
    }
    if (st.kids) {
      const rs = [...t.children].slice(0, st.kids).map(k => k.getBoundingClientRect()).filter(r => r.height > 0);
      if (rs.length) {
        const o = { left: Math.min(...rs.map(r => r.left)), top: Math.min(...rs.map(r => r.top)), right: Math.max(...rs.map(r => r.right)), bottom: Math.max(...rs.map(r => r.bottom)) };
        o.width = o.right - o.left; o.height = o.bottom - o.top;
        return o;
      }
    }
    return t.getBoundingClientRect();
  };
  // Place de la bulle, choisie avant de faire défiler : en bas (au-dessus de la barre du bas) si ce qui est présenté
  // tient entre l'en-tête et elle, sinon en haut quand il reste plus de place sous elle ; les étapes du Pokédex la
  // mettent en haut (le starter balaie le Pokédex de haut en bas). Plus de second placement ni de second défilement.
  const tutoNavTop = H => { const nav = document.querySelector(TUTO_NAV.trim()); return nav ? nav.getBoundingClientRect().top : H.bottom; };
  // Zone libre pour ce qui est présenté, bulle en haut ou en bas, et le décalage à faire défiler pour l'y amener
  // (borné à ce que la page peut réellement défiler).
  const tutoZone = (t, st, top) => {
    const main = t.closest('main'), H = TUTO.el.host.getBoundingClientRect(), M = main.getBoundingClientRect(), r = tutoRect(t, st), bh = TUTO.el.box.offsetHeight;
    const lo = top ? Math.max(M.top + 8, H.top + tutoTop() + bh + 14) : M.top + 8, hi = top ? tutoNavTop(H) - 8 : H.bottom - tutoBottom() - tutoMb() - bh - 14;
    // La marge du cadre (pad) compte aussi : le cadre entier tient entre l'en-tête et la bulle (2026-11-01, porteur).
    const pad = st.pad != null ? st.pad : 6, want = Math.max(lo + pad, Math.min(top || st.near ? lo + pad : M.top + 96, hi - pad - r.height));
    const d = Math.max(-main.scrollTop, Math.min(main.scrollHeight - main.clientHeight - main.scrollTop, r.top - want));
    return { d: d, seen: Math.min(hi, r.bottom - d) - Math.max(lo, r.top - d) };
  };
  // Saison et onglets de « Ma ligue », figés sous l'en-tête : bulle toujours en bas (en haut, elle les cachait).
  const tutoPinned = t => !!(t && t.closest('.pkm-pg-pin'));
  const tutoPlace = (t, st) => {
    const el = TUTO.el;
    if (st.top) return true;
    if (st.tabs) return !!TUTO.fitTop;
    if (st.under) return false;
    if (!t || tutoPinned(t)) return false;
    const H = el.host.getBoundingClientRect(), r = tutoRect(t, st), bh = el.box.offsetHeight, navTop = tutoNavTop(H);
    if (!t.closest('main') || t.closest(TUTO_NAV.trim()) || t.closest('header')) {
      const below = navTop - r.bottom, above = r.top - H.top;
      return below < bh + 16 && above >= below;
    }
    // Bulle en bas, sauf si ce qui est présenté se voit mieux avec la bulle en haut.
    return tutoZone(t, st, true).seen > tutoZone(t, st, false).seen + 4;
  };
  // Anneau de l'onglet : carré arrondi de 52 px centré sur l'icône visible du bouton (les autres dessins proposés de
  // l'icône sont cachés, de taille nulle) ; sous le scan, sa hauteur est réduite de part et d'autre du centre pour ne
  // pas passer sur le bouton du scan.
  const TUTO_RING = 52;
  const tutoTabRing = btn => {
    const b = btn.getBoundingClientRect();
    const ic = [...btn.querySelectorAll('svg, img')].map(e => e.getBoundingClientRect()).find(r => r.width > 0 && r.height > 0) || b;
    const cx = ic.left + ic.width / 2, cy = ic.top + ic.height / 2, w = Math.min(TUTO_RING, Math.max(ic.width + 14, b.width - 4));
    let h = TUTO_RING;
    const scan = document.querySelector(TUTO_NAV + 'button[aria-label^="Scanner"]'), s = scan && scan !== btn ? scan.getBoundingClientRect() : null;
    if (s && s.right > cx - w / 2 && s.left < cx + w / 2 && s.bottom > cy - h / 2 && s.bottom < cy) h = Math.max(ic.height + 12, 2 * (cy - s.bottom - 1));
    return { left: cx - w / 2, top: cy - h / 2, width: w, height: h };
  };
  // Cadre, trait et anneau de l'onglet : suivis à chaque image tant que la visite est ouverte. Le cadre s'arrête avant
  // la bulle : rien de ce qui est présenté n'est caché par le texte.
  const tutoTrack = () => {
    cancelAnimationFrame(TUTO.raf);
    const loop = () => {
      const el = TUTO.el, st = TSTEPS[TUTO.i];
      if (!el || !st || !document.contains(el.host)) return;
      let t = TUTO.target;
      if (!t || !document.contains(t)) t = TUTO.target = document.querySelector(st.sel);
      const H = el.host.getBoundingClientRect();
      if (TUTO.switching && TUTO.fr && !TUTO.done) {
        const fr = TUTO.fr, goal = [fr[0] + fr[2] / 2, fr[1] + fr[3] / 2, 0, 0];
        if (tutoStill()) TUTO.fr = goal; else fr.forEach((v, k) => { const d = goal[k] - v; fr[k] = Math.abs(d) < 0.4 ? goal[k] : v + d * 0.25; });
        const f = TUTO.fr;
        el.frame.classList.add('pkm-tt-iris'); el.frame.style.opacity = ''; el.link.style.opacity = '0'; el.ring.style.display = 'none'; el.last = '';
        Object.assign(el.frame.style, { transform: 'translate3d(' + f[0].toFixed(1) + 'px, ' + f[1].toFixed(1) + 'px, 0)', width: f[2].toFixed(1) + 'px', height: f[3].toFixed(1) + 'px' });
        TUTO.raf = requestAnimationFrame(loop);
        return;
      }
      el.frame.style.opacity = t || TUTO.done ? '' : '0';
      if (!t) { el.link.style.opacity = '0'; el.last = ''; }
      if (t && !TUTO.done) {
        // Étapes du Pokédex : la page ne défile plus (la visite couvre l'écran) ; si la partie présentée n'est pas
        // juste sous les onglets une fois le défilement fini, on la ramène.
        if ((st.whole || st.tabs) && TUTO.fitBh && Math.abs(el.box.offsetHeight - TUTO.fitBh) > 3) tutoWhole(st, el);
        if (st.tabs && TUTO.want && !TUTO.gliding) {
          const m = t.closest('main'), sc = m ? m.scrollTop : 0;
          if (m && sc === TUTO.lastSt) tutoTabsScroll(TUTO.wantEl && document.contains(TUTO.wantEl) ? TUTO.wantEl : t, false);
          TUTO.lastSt = sc;
        }
        const r = tutoRect(t, st), pad = st.pad != null ? st.pad : 6, B = el.box.getBoundingClientRect(), top = el.box.classList.contains('pkm-tt-top');
        // Bulle en haut : le cadre d'une partie de la page s'arrête au-dessus de la barre du bas, sans passer sous
        // l'anneau de l'onglet (2026-11-22, porteur : l'arbre d'évolution et l'anneau de la manette se chevauchaient).
        const inMain = !!t.closest('main') && !t.closest(TUTO_NAV.trim()) && !t.closest('header');
        const scanB = top && inMain && st.tabs ? document.querySelector(TUTO_NAV + 'button[aria-label^="Scanner"]') : null;
        const navT = scanB ? Math.min(tutoNavTop(H), scanB.getBoundingClientRect().top) : tutoNavTop(H);
        const lo = top ? B.bottom - H.top + 8 : 4, hi = top ? (inMain ? Math.min(H.height - 4, navT - H.top - 8) : H.height - 4) : B.top - H.top - 8;
        const y0 = Math.max(lo, r.top - H.top - pad), y1 = Math.min(hi, r.bottom - H.top + pad);
        const x = Math.max(4, r.left - H.left - pad), w = Math.min(H.width - 4, r.right - H.left + pad) - x, h = y1 - y0;
        // Le cadre rejoint sa cible en douceur, image par image (aussi pendant le défilement) : plus d'à-coups.
        const goal = [x, y0, Math.max(24, w), Math.max(24, h)], fr = TUTO.fr;
        if (!fr || tutoStill()) TUTO.fr = goal.slice();
        else fr.forEach((v, k) => { const d = goal[k] - v; fr[k] = Math.abs(d) < 0.4 ? goal[k] : v + d * 0.22; });
        const key = TUTO.fr.map(v => v.toFixed(1)).join(',');
        if (key !== el.last) {
          const f = TUTO.fr;
          el.last = key;
          Object.assign(el.frame.style, { transform: 'translate3d(' + f[0].toFixed(1) + 'px, ' + f[1].toFixed(1) + 'px, 0)', width: f[2].toFixed(1) + 'px', height: f[3].toFixed(1) + 'px' });
        }
        // Arrondi du cadre : celui de l'élément encadré (de la pastille elle-même pour le solde de PK : cadre ovale comme
        // celui des PA, 2026-11-22, porteur).
        if (el.rad !== TUTO.i) { el.rad = TUTO.i; el.frame.classList.toggle('pkm-tt-snug', !!st.snug); const rt = st.inner && t.firstElementChild ? t.firstElementChild : t; el.frame.style.borderRadius = st.ico ? '18px' : Math.min(26, parseFloat(getComputedStyle(rt).borderTopLeftRadius) + pad || 18) + 'px'; }
        const m = el.mon.getBoundingClientRect();
        const mx = m.left - H.left + m.width / 2, my = top ? m.bottom - H.top - 6 : m.top - H.top + 10;
        const F = TUTO.fr, fx = Math.max(F[0] + 14, Math.min(F[0] + F[2] - 14, mx)), fy = top ? F[1] : F[1] + F[3];
        // Bulle en haut au-dessus des onglets du Pokédex : pas de trait (il passerait sur l'onglet « Jeux à PK »).
        const ok = F[3] > 20 && !(top && st.tabs) && (top ? fy > my + 18 : fy < my - 18);
        el.link.style.opacity = ok ? '1' : '0';
        if (ok) {
          const cy = (my + fy) / 2;
          el.link.firstChild.setAttribute('d', 'M' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' C' + mx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + fx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + fx.toFixed(1) + ' ' + fy.toFixed(1));
          el.link.lastChild.setAttribute('cx', fx.toFixed(1)); el.link.lastChild.setAttribute('cy', fy.toFixed(1));
        }
      }
      // Onglet de la barre du bas qui mène à cette partie : anneau jaune par-dessus l'assombrissement, centré sur l'icône
      // de l'onglet (2026-11-22, porteur : il était décalé vers le haut sur les cartes et la manette depuis la nouvelle
      // barre, où les boutons occupent toute la hauteur). « Le coin des dresseurs », sous le scan : l'anneau garde son
      // centre et s'arrête sous le bouton du scan.
      const tb = TUTO.tab && !TUTO.done ? tutoTabRing(TUTO.tab) : null;
      el.ring.style.display = tb ? 'block' : 'none';
      if (tb) Object.assign(el.ring.style, { transform: 'translate(' + (tb.left - H.left).toFixed(1) + 'px, ' + (tb.top - H.top).toFixed(1) + 'px)', width: tb.width.toFixed(1) + 'px', height: tb.height.toFixed(1) + 'px' });
      // Onglet « Pokédex » (onglet choisi des jeux) : anneau à 4 px autour du bouton, pendant les étapes « tabs ».
      const bar = st.tabs && !TUTO.done && !TUTO.switching ? tutoTabsBar() : null, on = bar && bar.querySelector('[aria-selected="true"]');
      const tr = on ? on.getBoundingClientRect() : null;
      el.ring2.style.display = tr && tr.height > 0 ? 'block' : 'none';
      if (tr && tr.height > 0) Object.assign(el.ring2.style, { transform: 'translate(' + (tr.left - H.left - 4).toFixed(1) + 'px, ' + (tr.top - H.top - 4).toFixed(1) + 'px)', width: (tr.width + 8).toFixed(1) + 'px', height: (tr.height + 8).toFixed(1) + 'px', borderRadius: (tr.height / 2 + 4).toFixed(1) + 'px' });
      TUTO.raf = requestAnimationFrame(loop);
    };
    TUTO.raf = requestAnimationFrame(loop);
  };
  // Amène l'élément présenté dans la place libre : sous l'en-tête (jusqu'à 96 px dessous s'il reste de la place) quand
  // la bulle est en bas, juste sous la bulle quand elle est en haut (la barre du bas ne défile pas).
  const tutoScroll = (t, st, top) => {
    if (!t || !TUTO.el || !t.closest('main') || t.closest(TUTO_NAV.trim()) || t.closest('header')) return;
    const main = t.closest('main'), d = tutoZone(t, st, top).d;
    if (Math.abs(d) < 2) return;
    try { main.scrollBy({ top: d, behavior: tutoStill() ? 'auto' : 'smooth' }); } catch (e) { main.scrollTop += d; }
  };
  // La bulle prend tout de suite la hauteur de sa phrase complète : elle ne grandit plus pendant l'écriture.
  const tutoSize = text => {
    const el = TUTO.el, p = el.box.querySelector('.pkm-tuto-text');
    p.style.minHeight = ''; el.typed.textContent = text;
    const h = p.offsetHeight;
    el.typed.textContent = ''; p.style.minHeight = h + 'px';
  };
  // Étapes des jeux à PK et du Pokédex (2026-11-22 et 2026-11-23, porteur : « que l'on voie encadré et centré [l'onglet
  // de] la barre du bas avec le logo manette », « que l'on voie bien en haut les 2 barres et que l'on est sur l'onglet
  // Pokédex […] avec toujours l'encadré sur la barre en dessous ») : la bulle (resserrée, « small ») se pose toujours
  // juste au-dessus de l'anneau de la manette, qui reste affiché ; tout ce qui est présenté tient entre le haut et elle.
  // - « whole » (jeux à PK) : page tenue en haut ; sur un petit écran, le dessin du booster rétrécit le temps de
  //   l'étape (classe « pkm-tt-sqz » sur la page, posée hors du rendu de l'app) ;
  // - « tabs » (Pokédex) : les onglets « Jeux à PK » et « Pokédex » restent en haut de la page (figés, classe
  //   « pkm-tt-tabs »), « Pokédex » entouré d'un second anneau ; la partie présentée arrive juste dessous et, si elle
  //   est trop haute pour l'écran (arbre d'évolution), elle est réduite le temps de l'étape (feuille « pkm-tt-zst »).
  // Retire les réductions de l'étape (booster, partie du Pokédex) ; tutoSqueeze(0) retire aussi les onglets figés.
  const tutoUnfit = () => {
    const d = document.documentElement, z = document.getElementById('pkm-tt-zst');
    if (z) z.remove();
    d.classList.remove('pkm-tt-sqz'); d.style.removeProperty('--tt-sq-h'); d.style.removeProperty('--tt-sq');
  };
  const tutoSqueeze = (h, k) => {
    const d = document.documentElement;
    if (!h) { tutoUnfit(); d.classList.remove('pkm-tt-tabs'); d.style.removeProperty('--tt-tabs-top'); TUTO.fitTop = false; return; }
    d.style.setProperty('--tt-sq-h', Math.round(h) + 'px'); d.style.setProperty('--tt-sq', k.toFixed(3)); d.classList.add('pkm-tt-sqz');
  };
  const tutoZoom = (sel, k, h) => {
    const z = document.createElement('style');
    z.id = 'pkm-tt-zst';
    z.textContent = sel + ' { transform: scale(' + k.toFixed(3) + ') !important; transform-origin: 50% 0 !important; margin-bottom: ' + (-Math.round(h * (1 - k))) + 'px !important; }';
    document.head.appendChild(z);
  };
  const tutoTabsBar = () => document.querySelector('main .pkm-gm-tabs');
  const tutoWhole = (st, el) => {
    const t = TUTO.target;
    if (!(st.whole || st.tabs) || !t) return;
    const main = t.closest('main');
    tutoUnfit();
    // Hauteur de la bulle retenue : si elle change ensuite (phrase qui passe à la ligne en s'écrivant), tutoTrack
    // refait ce calcul.
    const H = el.host.getBoundingClientRect(), pad = st.pad != null ? st.pad : 6, bh = TUTO.fitBh = el.box.offsetHeight;
    const b = TUTO.tab ? Math.max(10, Math.round(H.bottom - tutoTabRing(TUTO.tab).top + 8)) : 92;
    el.box.style.bottom = b + 'px';
    const room = H.bottom - b - bh - 12 - pad; // bas permis du cadre (et de ce qu'il entoure)
    if (st.whole) {
      if (main) main.scrollTop = 0;
      const vis = st.kids && t.children[st.kids - 1], vh = vis ? vis.offsetHeight : 0;
      const o = tutoRect(t, st).bottom - room;
      if (o > 0 && vh > 0) { const h = Math.max(vh * 0.35, vh - o); tutoSqueeze(h, h / vh); }
      return;
    }
    // Onglets figés en haut de la page, sur le fond de l'app (rien ne se voit dessous quand la page défile).
    const d = document.documentElement, app = document.getElementById('app');
    try { const c = app ? getComputedStyle(app).backgroundColor : ''; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) d.style.setProperty('--pkm-app-bg', c); } catch (e) { /* rien */ }
    d.classList.add('pkm-tt-tabs');
    const bar = tutoTabsBar();
    if (!main || !bar) return;
    // Haut de la partie présentée : sous les onglets figés, l'anneau de « Pokédex » et les coins du cadre. « place » :
    // c'est l'élément qui le contient (l'appareil, pour l'écran des PA) qu'on amène sous les onglets.
    const M = main.getBoundingClientRect(), pl = st.place ? document.querySelector(st.place) || t : t, barH = bar.offsetHeight;
    // Hauteur de mise en page (sans les animations d'entrée de la page, qui agrandissent ou réduisent l'appareil).
    const h = t.offsetHeight || t.getBoundingClientRect().height;
    // Bulle en bas (au-dessus de l'anneau) ou, si la partie présentée y serait trop réduite (arbre d'évolution sur un
    // petit écran, 2026-11-23, porteur : « fais en sorte de bien voir l'arbre »), bulle en haut, par-dessus l'en-tête et
    // le titre « Jeux » : les onglets se figent juste sous elle et la partie présentée descend jusqu'au-dessus de la
    // barre du bas et du bouton du scan.
    const topB = M.top + barH + 12 + (pl === t ? pad : 0), kB = Math.min(1, (room - topB) / h);
    const nav = document.querySelector(TUTO_NAV.trim()), scan = document.querySelector(TUTO_NAV + 'button[aria-label^="Scanner"]');
    const low = Math.min(nav ? nav.getBoundingClientRect().top : H.bottom, scan ? scan.getBoundingClientRect().top : H.bottom) - 8;
    const barT = Math.max(M.top, H.top + tutoTop() + bh + 6), topT = barT + barH + 12 + pad, kT = Math.min(1, (low - pad - topT) / h);
    const useTop = pl === t && kB < 0.98 && kT > kB + 0.05;
    TUTO.fitTop = useTop;
    if (useTop) { el.box.style.bottom = ''; d.style.setProperty('--tt-tabs-top', Math.round(barT - M.top - 4) + 'px'); }
    else d.style.removeProperty('--tt-tabs-top');
    const top = useTop ? topT : topB, k = useTop ? kT : kB;
    if (pl === t && k < 1) tutoZoom(st.sel, Math.max(0.45, k), h);
    // Défilement : la partie présentée juste sous les onglets ; tutoTrack corrige ensuite l'écart (la page du Pokédex
    // peut encore bouger après l'ouverture de la rubrique).
    TUTO.want = top; TUTO.wantEl = pl; TUTO.lastSt = -1;
    tutoTabsScroll(pl, true);
  };
  // Amène la partie présentée à TUTO.want (borné à ce que la page peut défiler).
  // Défilement animé par l'app elle-même, image par image (2026-11-23, porteur : « le didacticiel reste en haut de la
  // page et ne descend pas sur l'arbre ») : sur iPhone, le défilement « en douceur » du navigateur ne met la position à
  // jour qu'à la fin, et chaque correction le relançait avant qu'il ait bougé ; la page restait en haut. Pendant
  // l'animation, plus aucune correction ; ensuite, les petits écarts (page du Pokédex qui bouge encore) sont rattrapés
  // d'un coup.
  const tutoGlideStop = () => { cancelAnimationFrame(TUTO.glide); TUTO.gliding = false; };
  const tutoGlide = (main, d) => {
    tutoGlideStop();
    if (tutoStill()) { main.scrollTop += d; return; }
    const from = main.scrollTop, t0 = performance.now(), dur = Math.min(650, 260 + Math.abs(d) * 0.5);
    TUTO.gliding = true;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      main.scrollTop = from + d * e;
      if (p < 1 && TUTO.gliding) TUTO.glide = requestAnimationFrame(step); else TUTO.gliding = false;
    };
    TUTO.glide = requestAnimationFrame(step);
  };
  const tutoTabsScroll = (t, smooth) => {
    const main = t && t.closest('main');
    if (!main || !TUTO.want) return;
    const d = Math.max(-main.scrollTop, Math.min(main.scrollHeight - main.clientHeight - main.scrollTop, t.getBoundingClientRect().top - TUTO.want));
    if (Math.abs(d) < 1.5) return;
    if (!smooth) { main.scrollTop += d; return; }
    tutoGlide(main, d);
  };
  // Montre une étape : texte qui s'écrit, bulle placée, élément amené et encadré, onglet mis en avant.
  const tutoShow = i => {
    const el = tutoBuild(), st = TSTEPS[i];
    if (!el || !st) return;
    if (el.dots.children.length !== TSTEPS.length) el.dots.innerHTML = TSTEPS.map(() => '<i></i>').join('');
    el.box.setAttribute('aria-label', TUTO.mode === 'ligue' ? 'Explication de Ma ligue' : 'Didacticiel');
    tutoGlideStop(); tutoSqueeze(0); TUTO.want = 0; TUTO.wantEl = null; TUTO.fitBh = 0;
    document.documentElement.classList.toggle('pkm-tt-unpin', !!st.unpin);
    TUTO.i = i; TUTO.target = document.querySelector(st.sel); el.last = '';
    if (TUTO.switching) {
      // Après un changement d'onglet, le trou du cadre se rouvre depuis le centre de la nouvelle partie.
      TUTO.switching = false;
      const r = TUTO.target && tutoRect(TUTO.target, st), H = el.host.getBoundingClientRect();
      if (r && r.width) TUTO.fr = [r.left - H.left + r.width / 2, r.top - H.top + r.height / 2, 0, 0];
      el.frame.classList.remove('pkm-tt-iris'); el.box.classList.remove('pkm-tt-switch');
    }
    // (étiquette violette « Nouveau » retirée le 2026-10-31, porteur)
    el.box.classList.remove('pkm-tt-ready');
    el.box.classList.remove('pkm-tt-hop'); void el.box.offsetWidth; el.box.classList.add('pkm-tt-hop');
    clearTimeout(TUTO.hopT); TUTO.hopT = setTimeout(() => el.box.classList.remove('pkm-tt-hop'), 600);
    el.m0.src = 'img/pokemon/talk/' + TUTO.mon + '-0.png'; el.m1.src = 'img/pokemon/talk/' + TUTO.mon + '-1.png';
    el.m0.alt = HOME_NAMES[TUTO.mon] || '';
    [...el.dots.children].forEach((d, k) => { d.className = k < i ? 'pkm-tt-d-done' : k === i ? 'pkm-tt-d-on' : ''; });
    el.count.textContent = 'Étape ' + (i + 1) + ' / ' + TSTEPS.length;
    el.nextLabel.textContent = st.final || st.last ? 'Terminer' : 'Suivant';
    el.prev.hidden = i === 0;
    const navBtn = st.sel.indexOf(TUTO_NAV) === 0;
    TUTO.tab = st.tab === 'home' || navBtn || st.noRing ? null : document.querySelector(TUTO_NAV + 'button[aria-current="page"]');
    el.box.style.bottom = '';
    if (st.list && TUTO.tab) { const rg = tutoTabRing(TUTO.tab), H = el.host.getBoundingClientRect(); el.box.style.bottom = Math.max(10, Math.min(92, Math.round(H.bottom - rg.top + 8))) + 'px'; }
    const text = tutoText(st);
    // Texte en liste (« Le coin des dresseurs ») : une ligne par rubrique, un peu plus petit (avant la mesure de la bulle) ;
    // « small » : même texte resserré, sans liste (jeux à PK).
    el.box.classList.toggle('pkm-tt-list', !!(st.list || st.small));
    el.box.classList.toggle('pkm-tt-slim', !!st.small);
    // Bouton du son : seulement quand le compagnon a une voix (explication de « Ma ligue »).
    el.snd.hidden = !tutoVoiceOn();
    tutoSize(text);
    // Étapes « fit » (la valeur de la collection) et « under » (le classeur) : si l'encadré ne tient pas au-dessus de la
    // bulle, la bulle descend tout en bas, par-dessus la barre du bas, pour lui laisser la place.
    // (jamais quand l'anneau d'un onglet est affiché : la bulle le cacherait)
    el.box.classList.toggle('pkm-tt-low', !!((st.fit || (st.under && !TUTO.tab)) && TUTO.target && tutoRoom(TUTO.target, 92) < TUTO.target.getBoundingClientRect().height + 2 * (st.pad != null ? st.pad : 6)));
    if (tutoPinned(TUTO.target)) el.box.classList.toggle('pkm-tt-low', tutoRect(TUTO.target, st).bottom + 20 > window.innerHeight - 92 - tutoMb() - el.box.offsetHeight);
    tutoWhole(st, el);
    const top = tutoPlace(TUTO.target, st);
    el.box.classList.toggle('pkm-tt-top', top);
    tutoType(text);
    if (!st.whole && !st.tabs) tutoScroll(TUTO.target, st, top);
    tutoTrack();
    cancelAnimationFrame(TUTO.sweep);
    if (st.sweep) setTimeout(() => { if (TUTO.i === i) tutoSweep(TUTO.target); }, 600);
  };
  // Dernière étape : si le compagnon n'est pas la mascotte (didacticiel revu après un changement de compagnon), le
  // starter montre où retrouver le compagnon au lieu d'y sauter.
  const tutoText = st => {
    if (!st.final || !TUTO.comp) return st.text;
    return TUTO.comp.st().buddy === TUTO.mon ? st.text : 'Maintenant que tu connais toute l’appli, tu retrouveras ton compagnon ici !';
  };
  const tutoStop = () => {
    clearTimeout(TUTO.typing); clearTimeout(TUTO.fly); clearTimeout(TUTO.hopT); clearTimeout(TUTO.sayT); cancelAnimationFrame(TUTO.raf); cancelAnimationFrame(TUTO.sweep);
    voiceStop(); tutoGlideStop(); tutoSqueeze(0); document.documentElement.classList.remove('pkm-tt-unpin');
    if (TUTO.el && TUTO.el.host) TUTO.el.host.innerHTML = '';
    TUTO.el = null; TUTO.tab = null; TUTO.target = null; TUTO.fr = null; TUTO.i = -1;
  };

  const tutoBaseSt = tutoProto.st;
  tutoProto.st = function () {
    const d = tutoBaseSt.call(this);
    if (tutoForced) d.tuto = 'ask';
    else if (d.tuto !== 'ask' && d.tuto !== 'done') d.tuto = 'done';
    if (!(d.tutoStep >= -1)) d.tutoStep = -2; // -2 : pas commencé ; -1 : choix du starter ; 0 et plus : visite
    return d;
  };
  // Mascotte : le premier starter de la lignée choisie (les seuls dessinés bouche ouverte), sinon le compagnon.
  const tutoMon = s => {
    const L = s.evo && PA_LINES[s.evo.line];
    if (L) return L[0];
    return TUTO_TALKERS.indexOf(s.buddy) >= 0 ? s.buddy : 25;
  };
  // Pokémon montré par les étapes du Pokédex (2026-11-23, porteur : « on n'arrive toujours pas à voir l'arbre ») : le
  // compagnon, même si un autre Pokémon avait été touché avant ; pour l'arbre, la famille de la mascotte (le starter qui
  // parle) quand le compagnon n'évolue pas (Kyogre, Mew… : un seul Pokémon, aucun arbre à voir). Le Pokémon touché
  // avant le didacticiel revient ensuite.
  const tutoFam = n => { try { return DEX[n] ? dexRoute(n).nodes.length : 0; } catch (e) { return 0; } };
  const tutoDexPick = (comp, st) => {
    const s = comp.st();
    if (!st.dex) {
      if ('dexPrev' in TUTO) { comp.setState({ dexSel: TUTO.dexPrev }); delete TUTO.dexPrev; }
      return;
    }
    if (!('dexPrev' in TUTO)) TUTO.dexPrev = s.dexSel;
    let want = s.buddy;
    if (st.tree && tutoFam(want) < 2 && tutoFam(TUTO.mon) >= 2) want = TUTO.mon;
    if (DEX[want] && s.dexSel !== want) comp.setState({ dexSel: want, megaAsk: null });
  };
  tutoProto.tutoGo = function (i) {
    if (i >= TSTEPS.length) { this.tutoEnd(true); return; }
    const st = TSTEPS[i];
    TUTO.comp = this; TUTO.done = false; TUTO.mon = tutoMon(this.st());
    clearTimeout(TUTO.typing);
    const same = this.st().screen === st.tab;
    // « Ma ligue » : passage d'un onglet de la page à l'autre (Classement et récompenses, Mes missions), même effet
    // de cadre qui se referme puis se rouvre.
    if (st.pg && this.st().pgTab !== st.pg) {
      TUTO.switching = true; if (TUTO.el) TUTO.el.box.classList.add('pkm-tt-switch');
      this.setState({ pgTab: st.pg });
      if (st.pg === 'earn' && this.plSync) this.plSync(false);
      setTimeout(() => { const m = document.querySelector('main'); if (m) m.scrollTop = 0; }, 40);
    }
    // Changement d'onglet : le trou du cadre se referme (l'écran reste assombri) et la phrase s'efface pendant que la
    // page glisse, puis il se rouvre sur la partie suivante : plus de flash ni de cadre qui traverse l'écran.
    // Étapes du Pokédex : rubrique « Pokédex » de l'onglet Jeux (2026-11-10).
    if (st.tab === 'market' && this.st().gameTab !== (st.dex ? 'dex' : 'pk')) this.setState({ gameTab: st.dex ? 'dex' : 'pk' });
    tutoDexPick(this, st);
    // « Le coin des dresseurs » : présenté depuis sa première bulle, « Ma ligue », en haut de la page.
    if (st.tab === 'coin' && !st.pg && this.st().coinTab !== 'lig') this.setState({ coinTab: 'lig' });
    if (!same) { TUTO.switching = true; if (TUTO.el) TUTO.el.box.classList.add('pkm-tt-switch'); this.tab(st.tab); }
    this.setState({ tutoStep: i, dexList: false, paClaim: false, toast: null });
    // L'onglet s'ouvre (transition de page), puis l'étape se montre.
    setTimeout(() => { if (this.st().tutoStep === i) tutoShow(i); }, !same ? 480 : TUTO.switching ? 320 : 80);
  };
  // Remerciement (2026-10-30, porteur) : le starter choisi à la 3e page apparaît au milieu de l'écran, sourit et dit
  // « Merci de m'avoir choisi ! … », puis rejoint la bulle du didacticiel, qui commence aussitôt. Calque hors de Vue,
  // posé sur le cadre de l'app ; un toucher termine la phrase ou passe à la suite.
  const TUTO_THANKS = 'Merci de m’avoir choisi ! Pour te remercier, je vais te montrer comment fonctionne l’application.';
  tutoProto.tutoThanks = function (line, root, keep) {
    tutoAudioInit();
    const mon = PA_LINES[line][0], still = tutoStill(), name = HOME_NAMES[mon] || '';
    const src = k => 'img/pokemon/talk/' + mon + '-' + k + '.png';
    [0, 1, 2, 3].forEach(k => { const im = new Image(); im.src = src(k); });
    if (!keep) this.paChoose(line, true);
    TUTO.mon = mon;
    const box = (root && root.getBoundingClientRect) ? root.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    const ov = tutoMk('div', 'pkm-ty' + (still ? ' pkm-ty-still' : ''),
      '<div class="pkm-ty-stage"><div class="pkm-ty-show"><i class="pkm-ty-rays" aria-hidden="true"></i><i class="pkm-ty-glow" aria-hidden="true"></i>'
      + '<i class="pkm-dex-ped" aria-hidden="true"></i><img class="pkm-ty-m" alt="" width="208" height="216">'
      + '<i class="pkm-ty-sp pkm-ty-sp1" aria-hidden="true">✦</i><i class="pkm-ty-sp pkm-ty-sp2" aria-hidden="true">✦</i><i class="pkm-ty-sp pkm-ty-sp3" aria-hidden="true">✦</i></div>'
      + '<p class="pkm-ty-say"><b class="pkm-ty-name"></b><span class="pkm-ty-typed"></span><span class="pkm-ty-full"></span></p></div>');
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', name + ', ton compagnon');
    Object.assign(ov.style, { left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px' });
    const q = s => ov.querySelector(s), img = q('.pkm-ty-m'), typed = q('.pkm-ty-typed'), full = q('.pkm-ty-full');
    img.src = src(3); img.alt = name; q('.pkm-ty-name').textContent = name;
    document.body.appendChild(ov);
    let i = 0, t = 0, phase = 'type';
    const typedDone = () => { phase = 'hold'; img.src = src(3); t = setTimeout(leave, still ? 3200 : 1100); };
    const tick = () => {
      if (i >= TUTO_THANKS.length) { typedDone(); return; }
      const ch = TUTO_THANKS[i++];
      typed.textContent = TUTO_THANKS.slice(0, i);
      img.src = src(/[0-9A-Za-zÀ-ÿ]/.test(ch) && Math.floor(i / 3) % 2 === 0 ? 2 : 3);
      tutoSay(ch, i);
      t = setTimeout(tick, /[.!?]/.test(ch) ? 260 : /[,:;]/.test(ch) ? 140 : TUTO_CHAR_MS + 4);
    };
    // Le compagnon rejoint la bulle du didacticiel : vol de son centre vers la mascotte de la bulle, le calque s'efface.
    const leave = () => {
      if (phase === 'gone') return;
      phase = 'gone'; clearTimeout(t); voiceStop();
      document.body.classList.add('pkm-tt-arrive');
      this.tutoGo(0);
      const t0 = Date.now();
      const done = () => { document.body.classList.remove('pkm-tt-arrive'); ov.remove(); };
      const fly = () => {
        const m = document.querySelector('.pkm-tt-mon .pkm-tt-m0'), r = m && m.getBoundingClientRect();
        if ((!r || !r.width || !TUTO.el || !TUTO.el.box.classList.contains('pkm-tt-typing')) && Date.now() - t0 < 2500) { setTimeout(fly, 60); return; }
        if (still || !r || !r.width || !img.animate) { ov.style.opacity = '0'; setTimeout(done, 200); return; }
        const a = img.getBoundingClientRect(), dx = (r.left + r.width / 2) - (a.left + a.width / 2), dy = (r.top + r.height / 2) - (a.top + a.height / 2), k = r.width / a.width;
        ov.classList.add('pkm-ty-out');
        img.animate([{ transform: 'none' }, { transform: 'translate(' + dx * 0.5 + 'px,' + (dy * 0.5 - 70) + 'px) scale(' + (1 + k) / 2 + ')', offset: 0.5 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ')' }],
          { duration: 640, easing: 'cubic-bezier(0.45, 0, 0.25, 1)', fill: 'forwards' }).onfinish = done;
      };
      setTimeout(fly, 120);
    };
    ov.addEventListener('click', () => {
      if (phase === 'type') { clearTimeout(t); i = TUTO_THANKS.length; typed.textContent = TUTO_THANKS; typedDone(); }
      else if (phase === 'hold') leave();
    });
    setTimeout(() => { full.textContent = TUTO_THANKS; }, 60);
    if (still) { typed.textContent = TUTO_THANKS; i = TUTO_THANKS.length; tutoSay('a', 0); typedDone(); } else t = setTimeout(tick, 700);
    return ov;
  };
  tutoProto.tutoEnd = function (finished) {
    if (TUTO.mode === 'ligue') { this.ligueEnd(finished); return; }
    if (TUTO.ended) return;
    TUTO.ended = true; setTimeout(() => { TUTO.ended = false; }, 0);
    tutoForced = false;
    tutoStop();
    tutoDexPick(this, {});
    // Plus de message « À toi de jouer ! » en bas de l'écran une fois le compagnon à sa place (2026-11-22, porteur).
    this.setState({ tuto: 'done', tutoStep: -2, toast: null });
    if (finished && this.st().screen !== 'home') this.tab('home');
  };
  // Mini-tuto de « Ma ligue » : départ, fin (vu ou passé), une seule fois par appareil.
  tutoProto.ligueStart = function () {
    const s = this.st();
    if (s.tutoStep >= -1 || !ligueOn(s)) return;
    tutoAudioInit();
    TUTO.mode = 'ligue'; TSTEPS = LIGUE_STEPS;
    this.tutoGo(0);
  };
  tutoProto.ligueEnd = function (finished) {
    tutoStop();
    TUTO.mode = 'app'; TSTEPS = TUTO_STEPS;
    this.setState({ ligueTuto: 'done', tutoStep: -2, toast: finished ? 'À toi de jouer ! Remplis tes missions pour gagner des PL et monter au classement.' : null });
    if (finished) this.flash();
  };
  tutoProto.vTuto = function (s) {
    const ask = s.tuto === 'ask' && s.tutoStep === -2 && !(s.onb > 0) && s.screen === 'home' && !s.sheet && !s.scanSheet;
    const still = tutoStill(), mon = tutoMon(s);
    return {
      ask: ask, choose: s.tutoStep === -1, tour: s.tutoStep >= 0,
      // Starter déjà choisi (didacticiel revu) : la visite commence aussitôt, l'évolution est gardée.
      yes: () => { tutoAudioInit(); if (s.evo) this.tutoGo(0); else this.setState({ tutoStep: -1 }); },
      no: () => this.tutoEnd(false),
      mon: 'img/pokemon/talk/' + mon + '-0.png', monName: HOME_NAMES[mon] || '',
      starters: PA_STARTERS.map(([line, k]) => ({ name: HOME_NAMES[k], img: 'img/pokemon/' + k + (still ? '.png' : '.gif'), aria: 'Choisir ' + HOME_NAMES[k],
        pick: () => { tutoAudioInit(); this.paChoose(line, true); this.tutoGo(0); } })),
      replay: () => { tutoAudioInit(); this.setState({ tuto: 'ask', screen: 'home', stack: [] }); if (s.evo) this.tutoGo(0); else this.setState({ tutoStep: -1 }); }
    };
  };
  const tutoBaseRender = tutoProto.renderVals;
  tutoProto.renderVals = function () {
    const s = this.st(), r = tutoBaseRender.call(this);
    r.tu = this.vTuto(s);
    // Question et choix du starter : le focus va sur leur premier bouton quand ils s'ouvrent.
    const want = r.tu.ask ? 'ask' : r.tu.choose ? 'choose' : '';
    if (want && TUTO.dlg !== want) setTimeout(() => { const b = document.querySelector(want === 'ask' ? 'section[role="dialog"][aria-label="Didacticiel"] button' : 'section[aria-label="Choisis ton starter"] button'); if (b) b.focus({ preventScroll: true }); }, 80);
    TUTO.dlg = want;
    // Première ouverture de « Ma ligue » : le mini-tuto démarre une fois la page arrivée (glissement de la page).
    if (ligueOn(s) && s.ligueTuto !== 'done' && !(s.tutoStep >= -1) && !s.sheet && !s.fiId && !TUTO.ligueSoon) {
      TUTO.ligueSoon = true;
      setTimeout(() => { TUTO.ligueSoon = false; const t = this.st(); if (ligueOn(t) && t.ligueTuto !== 'done') this.ligueStart(); }, 900);
    }
    return r;
  };
