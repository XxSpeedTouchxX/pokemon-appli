  // ——— Navigation (2026-10-11, demande du porteur) ———
  // - Position gardée : en revenant en arrière (bouton Retour de l'app, du téléphone, geste), la page reprend là où
  //   on l'avait laissée (liste des séries, cartes d'une extension…). Une nouvelle page s'ouvre toujours en haut.
  // - Glissement : la page suivante arrive de la droite, la précédente revient de la gauche ; un onglet du bas
  //   apparaît en fondu. Rien si l'utilisateur limite les animations.
  // - Geste retour : glisser depuis le bord gauche de l'écran ; la page suit le doigt, puis revient en arrière si le
  //   geste dépasse le quart de l'écran (ou s'il est rapide).
  // - Bouton Retour du téléphone (Android, app installée, geste retour d'iOS) : il revient à l'écran précédent au
  //   lieu de fermer l'app (historique du navigateur) ; il ferme d'abord le zoom ou la fiche ouverte.
  const NAV = { dir: '', lastKey: '', scroll: {}, guard: false, ignore: 0, inst: null, snap: null, from: 0 };
  // Pas de zoom de l'app (2026-11-15, porteur) : Safari (iPhone) ignore « user-scalable=no » ; on bloque ses gestes de
  // zoom (gesturestart…), le pincement de la page (touchmove à deux doigts dont l'échelle change) et, sur ordinateur,
  // le zoom au pavé tactile (molette avec Ctrl). Les gestes de l'app (carte du Radar, avatar) ont leurs propres
  // écouteurs, appelés avant celui-ci : ils continuent de marcher.
  if (typeof document !== 'undefined' && !window.__pkmNoZoom) {
    window.__pkmNoZoom = true;
    const noZoom = e => { if (e.cancelable) e.preventDefault(); };
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, noZoom, { passive: false }));
    // Pincement à deux doigts : l'écouteur « non passif » n'est posé que pendant qu'au moins deux doigts touchent l'écran
    // (2026-11-20, porteur : frise saccadée) ; toujours présent, il faisait attendre le JavaScript à chaque mouvement d'un
    // seul doigt, donc à chaque défilement.
    const pinch = e => { if (e.touches && e.touches.length > 1 && typeof e.scale === 'number' && e.scale !== 1) noZoom(e); };
    let pinchOn = false;
    document.addEventListener('touchstart', e => { if (e.touches && e.touches.length > 1 && !pinchOn) { pinchOn = true; document.addEventListener('touchmove', pinch, { passive: false }); } }, { passive: true });
    const pinchOff = e => { if (pinchOn && (!e.touches || e.touches.length < 2)) { pinchOn = false; document.removeEventListener('touchmove', pinch, { passive: false }); } };
    document.addEventListener('touchend', pinchOff, { passive: true });
    document.addEventListener('touchcancel', pinchOff, { passive: true });
    document.addEventListener('wheel', e => { if (e.ctrlKey) noZoom(e); }, { passive: false });
  }
  // Clé d'une page : l'écran et ce qu'il montre (l'identifiant d'une carte reste dans l'état après sa fiche).
  // Pré-gradation (2026-11-14) : chaque étape (recto, verso, analyse, résultat, liste) glisse comme une page.
  const NAV_ID = { set: 'setId', item: 'itemId', store: 'storeId', shop: 'shopId', sale: 'saleId', grade: 'gradeIx', pregrade: 'pgStep' };
  const navKey = s => s.screen + ':' + (NAV_ID[s.screen] ? s[NAV_ID[s.screen]] : '');
  const navStill = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('pkm-calm'); } catch (e) { return true; } };
  const navMain = () => document.querySelector('#app main');
  const navBasePush = proto.push, navBasePop = proto.pop, navBaseTab = proto.tab;
  // En-tête commun (logo, soldes, avatar et emblème du grade) gardé tel quel entre l'accueil et les onglets à grand titre
  // (2026-11-12, porteur : l'emblème « sautait » à chaque changement d'onglet) : un seul bloc, ui.hhAny (build.mjs).
  const navBaseRender = proto.renderVals;
  proto.renderVals = function () { const r = navBaseRender.call(this); if (r && r.ui) r.ui.hhAny = !!(r.ui.headerHome || r.ui.headerBig); return r; };
  proto.push = function (screen, extra) { NAV.dir = 'fwd'; NAV.from = 0; navSnapTake(); return navBasePush.call(this, screen, extra); };
  // Ouverture « en zoom » (2026-11-19, calendrier JCC : zoom sur l'extension touchée, coin.js calZoom) : la nouvelle page
  // se pose en grandissant à peine, sous le panneau du zoom qui s'efface, au lieu de glisser de la droite ; le retour reste
  // le glissement habituel.
  proto.navZoomPush = function (screen, extra) { NAV.dir = 'zoom'; NAV.from = 0; navSnapDrop(); return navBasePush.call(this, screen, extra); };
  proto.pop = function () { NAV.dir = 'back'; navSnapTake(); return navBasePop.call(this); };
  proto.tab = function (screen) { NAV.dir = 'tab'; navSnapDrop(); return navBaseTab.call(this, screen); };
  // Onglet ouvert avec le glissement d'une page (2026-11-29, porteur : « Rechercher une carte à la main » du scan vers
  // « Toutes les séries », moins brusque) : la copie figée de la page quittée est prise avant le changement d'état, puis
  // l'onglet arrive de la droite par-dessus, comme une page suivante.
  // Un seul changement d'état (onglet et réglages ensemble) : un rendu intermédiaire sur la même page jetterait la copie.
  proto.navTabSlide = function (screen, patch) { NAV.dir = 'fwd'; NAV.from = 0; navSnapTake(); return this.setState(Object.assign({ screen: screen, stack: [], hi: null }, patch || {})); };
  // Même page, autre contenu, avec le glissement d'une page (2026-11-08, porteur : « Grade précédent » / « Grade
  // suivant ») : dir = 'fwd' (le nouveau arrive de la droite) ou 'back' (il revient de la gauche).
  proto.navSlide = function (dir, patch) { NAV.dir = dir; NAV.from = 0; navSnapTake(); return this.setState(patch); };
  // Retour « matériel » : zoom, puis fiche ou panneau, puis écran précédent, puis l'accueil. false à l'accueil.
  proto.navBack = function () {
    const s = this.st();
    if (s.zoom) { this.setState({ zoom: null }); return true; }
    if (s.sheet) { this.setState({ sheet: null }); return true; }
    // Fiche d'une carte en panneau (classeur, extensions, 2026-11-01) : le retour ferme d'abord son agrandissement, puis la fiche.
    if (s.fiZoom) { this.setState({ fiZoom: false }); return true; }
    if (s.fiId) { this.fiClose(); return true; }
    // Mon classeur (2027-01-02) : image en plein écran, partage, statistiques, « Tout afficher ».
    if (s.hbShBig) { this.setState({ hbShBig: false }); return true; }
    if (s.hbShare || s.hbStats) { this.setState({ hbShare: false, hbStats: false, hbStatsAll: false }); return true; }
    if (s.screen === 'home' && s.hbFull) { this.setState({ hbFull: null, hbq: '' }); return true; }
    if (s.buddyPick) { this.setState({ buddyPick: false }); return true; }
    // Didacticiel (2026-10-29) : le retour l'arrête au lieu de changer d'écran sous la bulle ; puis les fenêtres du
    // Pokédex et des PA du jour (liste complète, confirmation de méga-évolution, « Tes PA du jour »).
    if (s.tutoStep >= 0) { this.tutoEnd(false); return true; }
    if (s.tutoStep === -1) { this.setState({ tutoStep: -2, tuto: 'done' }); return true; }
    if (s.dexList) { this.setState({ dexList: false }); return true; }
    if (s.paClaim) { this.setState({ paClaim: false }); return true; }
    // « Mes points » (points.js, 2026-11-23).
    if (s.points) { this.ptsClose(); return true; }
    if (s.megaAsk) { this.setState({ megaAsk: null }); return true; }
    if ((s.stack || []).length) { this.pop(); return true; }
    if (s.screen !== 'home') { this.tab('home'); return true; }
    return false;
  };
  const navCanBack = s => !!(s.zoom || s.sheet || s.fiId || s.hbShare || s.hbStats || s.hbFull || s.buddyPick || s.tutoStep >= -1 || s.dexList || s.paClaim || s.points || s.megaAsk || (s.stack || []).length || s.screen !== 'home');
  // Transition « iOS », d'après la vidéo du porteur (2026-10-12) : en avant, la nouvelle page (en-tête compris) arrive du
  // bord droit par-dessus l'ancienne, qui recule d'un tiers en s'assombrissant ; en arrière, la page quittée part vers la
  // droite et découvre la précédente, qui revient de la gauche. La barre du bas ne bouge pas. Une copie figée de la page
  // quittée (navSnap, prise juste avant le changement) joue l'ancienne page pendant 450 ms.
  const NAV_MS = 450, NAV_EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
  const navRoot = () => document.querySelector('#app .pkm-root');
  const navParts = root => [...root.children].filter(c => c.tagName !== 'NAV' && c !== NAV.snap && getComputedStyle(c).position === 'static');
  const navSnapTake = () => {
    navSnapDrop();
    const root = navRoot(), main = navMain();
    if (!root || !main || navStill() || !root.animate) return;
    // Vidéo (caméra du scan) : une copie de <video> reste noire ; l'image du moment est figée dans un <canvas>
    // (2026-11-29, la page du scan recule avec l'image de la caméra).
    const vids = [...root.querySelectorAll('video')];
    const snap = root.cloneNode(true);
    [...snap.querySelectorAll('video')].forEach((cv, i) => {
      const v = vids[i], c = document.createElement('canvas');
      [...cv.attributes].forEach(a => { if (/^(class|style)$/.test(a.name)) c.setAttribute(a.name, a.value); });
      try { if (v && v.readyState >= 2 && v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); } } catch (e) { /* image indisponible */ }
      cv.replaceWith(c);
    });
    // Fenêtre déjà redescendue (sheet.js) : son voile part avec elle, pas dans la copie.
    [...snap.querySelectorAll('.pkm-sheet[data-closing]')].forEach(n => { const ov = n.parentElement; if (ov && ov !== snap) ov.remove(); else n.remove(); });
    [...snap.querySelectorAll(':scope > nav, [role="status"], [role="dialog"], .pkm-tuto-host')].forEach(n => n.remove());
    // Copie inerte : sans identifiants ni second <main> (une seule zone principale dans la page).
    [snap, ...snap.querySelectorAll('[id]')].forEach(n => n.removeAttribute('id'));
    const asDiv = el => {
      const d = document.createElement('div');
      [...el.attributes].forEach(a => d.setAttribute(a.name, a.value));
      while (el.firstChild) d.appendChild(el.firstChild);
      el.replaceWith(d);
      return d;
    };
    [...snap.querySelectorAll('header')].forEach(asDiv);
    const old = snap.querySelector('main'), sm = old ? asDiv(old) : null;
    Object.assign(snap.style, { position: 'absolute', inset: '0', zIndex: '6', pointerEvents: 'none', overflow: 'hidden' });
    snap.setAttribute('aria-hidden', 'true');
    snap.setAttribute('inert', '');
    root.appendChild(snap);
    if (old) sm.scrollTop = main.scrollTop;
    NAV.snap = snap;
  };
  const navSnapDrop = () => { if (NAV.snap && NAV.snap.parentNode) NAV.snap.parentNode.removeChild(NAV.snap); NAV.snap = null; };
  const navAnimate = (main, dir) => {
    const root = navRoot(), snap = NAV.snap;
    if (!root || navStill() || !root.animate) { navSnapDrop(); return; }
    if (dir === 'zoom') {
      navSnapDrop();
      if (main) main.animate([{ transform: 'scale(0.97)' }, { transform: 'none' }], { duration: 460, easing: NAV_EASE });
      return;
    }
    if (dir === 'tab' || !snap) {
      navSnapDrop();
      if (main) main.animate([{ transform: 'translateY(10px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: NAV_EASE });
      return;
    }
    snap.dataset.on = '1';
    const parts = navParts(root), opt = { duration: NAV_MS, easing: NAV_EASE, fill: 'both' };
    const dim = (a, b) => [{ transform: 'translateX(' + a + ')', filter: 'brightness(' + (parseFloat(a) === 0 ? 1 : 0.7) + ')' }, { transform: 'translateX(' + b + ')', filter: 'brightness(' + (parseFloat(b) === 0 ? 1 : 0.7) + ')' }];
    let last, back = null;
    if (dir === 'fwd') {
      // Nouvelle page par-dessus, depuis la droite ; l'ancienne (copie) recule.
      // Les blocs de la page sont transparents : un fond (copie vide de la racine, avec son dégradé) glisse avec eux.
      snap.style.zIndex = '4';
      back = root.cloneNode(false);
      back.removeAttribute('id');
      Object.assign(back.style, { position: 'absolute', inset: '0', zIndex: '5', pointerEvents: 'none', boxShadow: '-12px 0 30px rgba(0, 0, 0, 0.35)' });
      back.setAttribute('aria-hidden', 'true');
      root.insertBefore(back, snap);
      back.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], opt);
      parts.forEach(el => { el.style.position = 'relative'; el.style.zIndex = '6'; last = el.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], opt); });
      snap.animate(dim('0%', '-30%'), opt);
    } else {
      // Page quittée (copie) par-dessus, qui part à droite avec une ombre ; la précédente revient de la gauche.
      snap.style.zIndex = '7';
      snap.style.boxShadow = '-12px 0 30px rgba(0, 0, 0, 0.35)';
      // Après un geste depuis le bord, tout repart de la position du doigt (NAV.from, part de la largeur).
      const f = NAV.from || 0, o = Object.assign({}, opt, { duration: Math.round(NAV_MS * (1 - f * 0.6)) });
      NAV.from = 0;
      parts.forEach(el => { last = el.animate(dim(Math.round(-30 * (1 - f)) + '%', '0%'), o); });
      last = snap.animate([{ transform: 'translateX(' + Math.round(f * 100) + '%)' }, { transform: 'translateX(100%)' }], o);
    }
    const end = () => {
      navSnapDrop();
      if (back && back.parentNode) back.parentNode.removeChild(back);
      parts.forEach(el => { el.style.position = ''; el.style.zIndex = ''; el.getAnimations().forEach(a => a.cancel()); });
    };
    if (last) last.onfinish = end; else end();
  };
  // Après chaque rendu : position de la page, glissement, entrée d'historique pour le bouton Retour.
  const navAfter = inst => {
    const s = inst.st(), key = navKey(s);
    // Même page (fiche ouverte, retour sans changement d'écran) : la copie figée ne sert pas.
    if (key === NAV.lastKey && NAV.snap && !NAV.snap.dataset.on) navSnapDrop();
    if (key !== NAV.lastKey) {
      const main = navMain(), old = NAV.lastKey, dir = NAV.dir || 'tab';
      if (old && main) NAV.scroll[old] = main.scrollTop;
      NAV.lastKey = key;
      NAV.dir = '';
      Vue.nextTick(() => {
        const m = navMain();
        if (!m) return;
        m.scrollTop = dir === 'back' && NAV.scroll[key] ? NAV.scroll[key] : 0;
        // Liste longue encore en construction (catalogue) : seconde tentative au rendu suivant.
        if (dir === 'back' && NAV.scroll[key] && m.scrollTop < NAV.scroll[key] - 2) setTimeout(() => { const n = navMain(); if (n) n.scrollTop = NAV.scroll[key]; }, 120);
        if (old) navAnimate(m, dir);
      });
    }
    try {
      const need = navCanBack(s);
      if (need && !NAV.guard) { history.pushState({ pkm: 1 }, ''); NAV.guard = true; }
      else if (!need && NAV.guard) { NAV.guard = false; NAV.ignore++; history.back(); }
    } catch (e) { /* historique indisponible (page claude.ai) */ }
  };
  const navSetup = inst => {
    NAV.inst = inst;
    NAV.lastKey = navKey(inst.st());
    window.addEventListener('popstate', () => {
      if (NAV.ignore > 0) { NAV.ignore--; return; }
      NAV.guard = false;
      inst.navBack();
    });
    // Geste retour depuis le bord gauche.
    let g = null;
    const app = document.getElementById('app');
    if (!app) return;
    app.addEventListener('touchstart', e => {
      const t = e.touches[0], box = app.getBoundingClientRect();
      if (e.touches.length !== 1 || t.clientX - box.left > 24 || !navCanBack(inst.st()) || inst.st().zoom) { g = null; return; }
      g = { x: t.clientX, y: t.clientY, t: Date.now(), dx: 0, on: false, w: box.width };
    }, { passive: true });
    app.addEventListener('touchmove', e => {
      if (!g) return;
      const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
      if (!g.on && Math.abs(dy) > 12 && Math.abs(dy) > dx) { g = null; return; }
      if (dx > 8) g.on = true;
      if (!g.on) return;
      g.dx = Math.max(0, dx);
      const m = navMain();
      if (m && !navStill()) { m.style.transition = 'none'; m.style.transform = 'translateX(' + g.dx + 'px)'; m.style.opacity = String(1 - Math.min(0.35, g.dx / g.w)); }
    }, { passive: true });
    const end = () => {
      if (!g) return;
      const m = navMain(), fast = g.dx > 40 && Date.now() - g.t < 250, go = g.on && (g.dx > g.w / 4 || fast), w = g.w, dx = g.dx;
      g = null;
      if (m) {
        if (go && !navStill()) {
          // La page continue vers la droite depuis le doigt et découvre la précédente (navAnimate, « from »).
          m.style.transform = ''; m.style.opacity = '';
          NAV.from = dx / w;
          inst.navBack();
          return;
        }
        m.style.transition = 'transform 0.38s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.38s';
        m.style.transform = ''; m.style.opacity = '';
        setTimeout(() => { m.style.transition = ''; }, 400);
      }
      if (go) inst.navBack();
    };
    app.addEventListener('touchend', end, { passive: true });
    app.addEventListener('touchcancel', end, { passive: true });
    // Page d'un grade : glisser à gauche = grade suivant, à droite = grade précédent, n'importe où sur la page.
    let gg = null;
    const ggIx = () => { const s = inst.st(); return s.screen === 'grade' ? Math.max(0, Number(s.gradeIx) || 0) : -1; };
    app.addEventListener('touchstart', e => {
      const t = e.touches[0], box = app.getBoundingClientRect();
      if (e.touches.length !== 1 || ggIx() < 0 || t.clientX - box.left <= 24 || inst.st().zoom || inst.st().sheet) { gg = null; return; }
      gg = { x: t.clientX, y: t.clientY, t: Date.now(), dx: 0, on: false, w: box.width, n: (inst.tiers ? inst.tiers().length : 6) };
    }, { passive: true });
    app.addEventListener('touchmove', e => {
      if (!gg) return;
      const t = e.touches[0], dx = t.clientX - gg.x, dy = t.clientY - gg.y;
      if (!gg.on && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { gg = null; return; }
      if (!gg.on && Math.abs(dx) > 10) gg.on = true;
      if (!gg.on) return;
      const i = ggIx(), edge = (dx > 0 && i <= 0) || (dx < 0 && i >= gg.n - 1);
      gg.dx = dx;
      const m = navMain();
      // Le contenu suit un peu le doigt (moins aux extrémités : pas de grade de ce côté).
      if (m && !navStill()) { m.style.transition = 'none'; m.style.transform = 'translateX(' + Math.round(dx * (edge ? 0.15 : 0.4)) + 'px)'; }
    }, { passive: true });
    const ggEnd = () => {
      if (!gg) return;
      const i = ggIx(), dx = gg.dx, fast = Math.abs(dx) > 40 && Date.now() - gg.t < 300, on = gg.on, w = gg.w, n = gg.n;
      gg = null;
      const m = navMain();
      if (m) { m.style.transition = 'transform 0.25s cubic-bezier(0.32, 0.72, 0, 1)'; m.style.transform = ''; setTimeout(() => { m.style.transition = ''; }, 260); }
      if (!on || i < 0 || !(Math.abs(dx) > w / 5 || fast)) return;
      if (dx < 0 && i < n - 1) { if (m) { m.style.transition = ''; m.style.transform = ''; } inst.navSlide('fwd', { gradeIx: i + 1 }); }
      else if (dx > 0 && i > 0) { if (m) { m.style.transition = ''; m.style.transform = ''; } inst.navSlide('back', { gradeIx: i - 1 }); }
    };
    app.addEventListener('touchend', ggEnd, { passive: true });
    app.addEventListener('touchcancel', ggEnd, { passive: true });
  };
