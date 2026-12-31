  // ——— Position refusée, puis radar touché de nouveau (2026-12-04, porteur : « lorsque l'on met "non" pour autoriser la
  // localisation pour le radar, je veux que par défaut, si l'utilisateur reclique sur le radar, ça repropose le choix »).
  // Chaque appui sur le radar (petit radar de l'accueil, « Me localiser », « Scanner ma zone » du Radar) redemande la
  // position au téléphone. Quand le navigateur ou l'app a gardé le refus, il ne pose plus la question (une page ne peut
  // pas la forcer) : la réponse arrive alors aussitôt, et une fenêtre « Autoriser la position » donne le chemin le plus
  // court, comme pour la caméra de la pré-gradation : iPhone (Safari) « Recharger et autoriser » (Safari repose la
  // question après un rechargement, et la recherche de position repart toute seule) ; app Android « Ouvrir les
  // réglages » (module natif Reglages) ; Chrome, app iPhone, ordinateur : les quelques appuis à faire. Dès que la
  // position est autorisée (retour de l'app, réglage changé), la recherche repart d'elle-même.
  // Ce module partage la portée des autres : ses noms commencent par GEO ou geo.
  const geoProto = Component.prototype;
  const GEO = { retry: null, wantBack: false, watched: false };
  const GEO_FAST = 900; // réponse « refusé » plus rapide que ça : le téléphone n'a pas posé la question
  const geoPlat = () => {
    const ua = navigator.userAgent || '', ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
    if (typeof storeIos !== 'undefined' && storeIos) return 'ios-app';
    if (typeof storeNative !== 'undefined' && storeNative && window.Capacitor) return 'app';
    let home = false;
    try { home = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; } catch (e) { home = false; }
    if (ios) return home ? 'ios-home' : 'ios';
    if (/Android/.test(ua)) return home ? 'android-home' : 'android';
    return 'desktop';
  };
  // Recherche relancée dès que la position est autorisée (réglage du navigateur changé, retour des réglages de l'app).
  const geoWatch = inst => {
    if (GEO.watched) return;
    GEO.watched = true;
    try {
      if (navigator.permissions) navigator.permissions.query({ name: 'geolocation' }).then(p => {
        p.onchange = () => { if (p.state !== 'denied' && GEO.retry && (inst.st().geoHelp || GEO.wantBack)) geoAgain(inst); };
      }, () => {});
    } catch (e) { /* navigateur sans « permissions » */ }
    document.addEventListener('visibilitychange', () => { if (!document.hidden && GEO.wantBack && GEO.retry) setTimeout(() => geoAgain(inst), 300); });
  };
  const geoAgain = inst => { const r = GEO.retry; GEO.wantBack = false; inst.setState({ geoHelp: false, geoManual: false }); if (r) r(); };
  // Appelé par territory.js et radar.js quand la position n'est pas donnée. kind : 'ter' (accueil, Territoire) ou 'radar'.
  geoProto.geoDenied = function (err, t0, retry, kind) {
    if (!err || err.code !== 1) return false;
    GEO.retry = retry; GEO.kind = kind;
    geoWatch(this);
    if (Date.now() - t0 > GEO_FAST) return false; // la question vient d'être posée et refusée : rien de plus
    this.setState({ geoHelp: true, geoManual: false });
    return true;
  };
  // Position redemandée : le téléphone repose la question chaque fois qu'il le peut.
  geoProto.geoReload = function () {
    try { sessionStorage.setItem('pkm-geo-resume', GEO.kind || 'ter'); } catch (e) { /* stockage bloqué : simple rechargement */ }
    try { if (this.saveFlush) this.saveFlush(); } catch (e) { /* rien à enregistrer */ }
    location.reload();
  };
  // Après « Recharger et autoriser » (iPhone) : la recherche de position repart d'elle-même.
  let geoResumed = false;
  const geoResume = inst => {
    if (geoResumed) return;
    geoResumed = true;
    let k = '';
    try { k = sessionStorage.getItem('pkm-geo-resume') || ''; sessionStorage.removeItem('pkm-geo-resume'); } catch (e) { k = ''; }
    if (!k) return;
    setTimeout(() => {
      if (k === 'radar' && inst.openRadar) { inst.openRadar(); setTimeout(() => inst.radarZone && inst.radarZone(), 900); }
      else if (inst.terLocate) inst.terLocate(false);
    }, 1200);
  };
  const geoAppSettings = () => new Promise(res => {
    const C = window.Capacitor;
    let done = false; const end = v => { if (!done) { done = true; res(v); } };
    setTimeout(() => end(false), 2500);
    try {
      const p = C && C.nativePromise ? C.nativePromise('Reglages', 'ouvrirApp', {}) : C && C.Plugins && C.Plugins.Reglages ? C.Plugins.Reglages.ouvrirApp() : null;
      if (p && p.then) p.then(() => end(true), () => end(false)); else end(false);
    } catch (e) { end(false); }
  });
  geoProto.vGeoHelp = function (s) {
    const plat = geoPlat(), self = this, close = () => { GEO.wantBack = false; self.setState({ geoHelp: false }); };
    const h = { open: true, close: close, note: '', hasNote: false, main: 'C’est fait, réessayer', act: () => { GEO.wantBack = true; geoAgain(self); },
      map: GEO.kind === 'radar' ? 'Touche une région sur la carte, puis « Scanner ma zone ».' : 'Tu peux aussi parcourir la carte de France sans ta position.' };
    if (plat === 'app') {
      h.sub = 'Android a gardé ton refus : autorise la position dans les réglages de Dropicards.';
      h.steps = ['Touche « Ouvrir les réglages » ci-dessous', 'Touche « Autorisations », puis « Position »', 'Choisis « Autoriser seulement si l’appli est en cours d’utilisation », puis reviens ici'];
      h.main = 'Ouvrir les réglages';
      h.act = () => { GEO.wantBack = true; geoAppSettings().then(ok => { if (!ok) self.setState({ geoManual: true }); }); };
      h.note = s.geoManual ? 'Ta version de l’app ne sait pas encore ouvrir ses réglages : ouvre les Réglages du téléphone › Applications › Dropicards › Autorisations › Position › Autoriser.'
        : 'La recherche de ta position repart toute seule quand tu reviens.';
      h.hasNote = true;
    } else if (plat === 'ios-app') {
      h.sub = 'Ton iPhone a gardé ton refus : autorise la position pour Dropicards.';
      h.steps = ['Ouvre l’app Réglages de l’iPhone', 'Descends jusqu’à « Dropicards », puis touche « Position »', 'Choisis « Lorsque l’app est active », puis reviens ici'];
      h.note = 'La recherche de ta position repart toute seule quand tu reviens.'; h.hasNote = true;
    } else if (plat === 'ios' || plat === 'ios-home') {
      h.sub = 'Safari te reposera la question après un rechargement de la page.';
      h.steps = ['Touche « Recharger et autoriser » ci-dessous', 'Tu reviens directement ici : Safari te demande ta position', 'Touche « Autoriser »'];
      h.main = 'Recharger et autoriser';
      h.act = () => this.geoReload();
      h.note = plat === 'ios' ? 'Rien ne s’affiche ? Touche « aA » à gauche de l’adresse › Réglages du site web › Position › Autoriser. Vérifie aussi Réglages › Confidentialité et sécurité › Service de localisation : activé, et « Sites web Safari » sur « Lorsque l’app est active ».'
        : 'Rien ne s’affiche ? Ouvre Réglages › Confidentialité et sécurité › Service de localisation › Sites web Safari › « Lorsque l’app est active ».';
      h.hasNote = true;
    } else if (plat === 'android') {
      h.sub = 'Chrome a gardé ton refus : 3 appuis suffisent pour l’autoriser.';
      h.steps = ['Touche l’icône à gauche de « dropicards.fr », dans la barre d’adresse', 'Touche « Autorisations », puis « Position »', 'Choisis « Autoriser », puis reviens ici'];
      h.note = 'La recherche de ta position repart toute seule dès qu’elle est autorisée.'; h.hasNote = true;
    } else if (plat === 'android-home') {
      h.sub = 'Ton téléphone a gardé ton refus : autorise la position pour dropicards.fr.';
      h.steps = ['Ouvre Chrome › ⋮ › Paramètres › Paramètres des sites', 'Touche « Position », puis « dropicards.fr »', 'Choisis « Autoriser », puis reviens ici'];
      h.note = 'La recherche de ta position repart toute seule quand tu reviens.'; h.hasNote = true;
    } else {
      h.sub = 'Ton navigateur a gardé ton refus : autorise la position pour dropicards.fr.';
      h.steps = ['Clique sur l’icône à gauche de l’adresse du site', 'Ouvre « Position » (ou « Localisation »)', 'Choisis « Autoriser », puis réessaie'];
    }
    h.steps = h.steps.map((t, i) => ({ n: String(i + 1), text: t }));
    return h;
  };
  const geoBaseRender = geoProto.renderVals;
  geoProto.renderVals = function () {
    const r = geoBaseRender.call(this), s = this.st();
    if (!geoResumed) geoResume(this);
    r.geoHelp = s.geoHelp ? this.vGeoHelp(s) : { open: false, steps: [] };
    return r;
  };
