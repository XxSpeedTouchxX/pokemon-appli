  // ——— Scan réel : caméra, lecture continue, propositions, ajout (calculs : scan-core.js ; lecture : scan-ocr.js) ———
  // L'écran Scan de la maquette était simulé (article tiré d'une liste de démo, confiance inventée). Ici :
  // - caméra arrière (getUserMedia) ; la vidéo est montée hors de Vue dans #pkm-scan-cam, comme la carte du Radar ;
  // - lecture continue : la zone du cadre est copiée, lue (ScanOcr), rapprochée du catalogue (ScanCore) ; les indices
  //   s'additionnent d'une lecture à l'autre (ScanCore.decide), puis « C'est laquelle ? » propose 3 cartes ;
  // - déclencheur : lecture fine ; « Prendre une photo » et « Importer une photo » : même lecture sur une photo ;
  // - la caméra s'arrête dès qu'on quitte l'écran ou l'app ; aucune image n'est envoyée ni gardée ;
  // - onglet Scellé : recherche parmi les vrais produits (sealed.json n'a pas de code-barres).
  // ?debug=scan affiche les bandes lues, le texte reconnu et les temps (réglages sur téléphone).
  const SCAN = {
    gen: 0, on: false, stream: null, video: null, starting: false, idx: null, frames: [], timer: 0, since: 0,
    miss: 0, inv: false, cool: new Map(), coolMsg: '', hasTorch: false, fine: false, back: null, ev: {}, stopWorker: 0,
    thumb: null, cvLoop: null, debug: false, inst: null, visFrames: [], visTimer: 0, visSeen: 0
  };
  try { SCAN.debug = /[?&]debug=scan(&|$)/.test(location.search); } catch (e) { /* adresse sans paramètres */ }
  // Banc d'essai du scan (tools/web/e2e/bench-scan.mjs) : fonctions accessibles avec ?debug.
  try { if (/[?&]debug\b/.test(location.search)) window.__pkmScan = { SCAN: SCAN, ScanLang: ScanLang, ScanOcr: ScanOcr, ScanCore: ScanCore, ScanPrint: ScanPrint, TCG: TCG }; } catch (e) { /* adresse sans paramètres */ }
  const SCAN_PANELS = {
    denied: ['Caméra refusée', 'Autorise la caméra pour ce site dans les réglages du navigateur, puis réessaie. Tu peux aussi prendre une photo de la carte.', true],
    nocam: ['Pas de caméra disponible', 'Ce navigateur ne donne pas accès à la caméra (ordinateur, ou navigateur intégré d’une app). Prends une photo de la carte ou importe-la.', false],
    busy: ['Caméra occupée', 'Une autre app utilise la caméra. Ferme-la, puis réessaie.', true],
    error: ['La lecture n’a pas pu démarrer', 'La première fois, l’app télécharge son moteur de lecture (4,7 Mo). Vérifie ta connexion, puis réessaie.', true]
  };

  // Arrêt de la caméra : pistes coupées (le voyant s'éteint), vidéo retirée, lecture arrêtée.
  SCAN.stopCam = function () {
    SCAN.gen++; SCAN.lampOp = (SCAN.lampOp || 0) + 1; clearInterval(SCAN.lampTimer); SCAN.lampTimer = 0;
    // Lampe éteinte avant la caméra : Safari prend l'état de la lampe à l'ouverture suivante comme son état « éteint ».
    if (SCAN.stream && SCAN.lampSent) { SCAN.lampSent = false; SCAN.lampSend(SCAN.stream.getVideoTracks()[0], false).catch(() => {}); }
    clearTimeout(SCAN.timer); SCAN.timer = 0; clearTimeout(SCAN.visTimer); SCAN.visTimer = 0; SCAN.visFrames = [];
    if (SCAN.stream) SCAN.stream.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* déjà arrêtée */ } });
    SCAN.stream = null; SCAN.starting = false; SCAN.hasTorch = false;
    if (SCAN.video) { try { SCAN.video.srcObject = null; } catch (e) { /* rien */ } SCAN.video.remove(); SCAN.video = null; }
  };
  // La vidéo dans le conteneur affiché (Vue ne touche pas à son contenu).
  SCAN.attach = function () {
    const cam = document.getElementById('pkm-scan-cam');
    if (cam && SCAN.video && SCAN.video.parentNode !== cam) cam.insertBefore(SCAN.video, cam.firstChild);
  };
  // Caméra arrière, puis moteur de lecture et index du catalogue.
  SCAN.startCam = function (inst) {
    const gen = ++SCAN.gen, md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) { inst.setState({ scanPhase: 'nocam' }); return; }
    SCAN.starting = true;
    // Multi-scan (2026-12-03) : 4K demandée, pour garder assez de pixels à chaque carte d'une page de classeur.
    const big = !!inst.st().scanMulti;
    md.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: big ? 3840 : 1920 }, height: { ideal: big ? 2160 : 1080 } } }).then(stream => {
      if (gen !== SCAN.gen) { stream.getTracks().forEach(t => t.stop()); return; }
      SCAN.stream = stream; SCAN.starting = false; SCAN.back = null;
      SCAN.lampSent = false; SCAN.lampUsed = false;
      if (!!inst.st().scanTorch !== !!SCAN.torchWant) inst.setState({ scanTorch: !!SCAN.torchWant });
      const v = document.createElement('video');
      v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.setAttribute('autoplay', '');
      v.muted = true; v.playsInline = true;
      v.style.cssText = 'position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover';
      v.srcObject = stream;
      SCAN.video = v;
      SCAN.attach();
      const play = v.play();
      if (play && play.catch) play.catch(() => {});
      const track = stream.getVideoTracks()[0];
      try {
        const caps = track && track.getCapabilities ? track.getCapabilities() : {};
        SCAN.hasTorch = !!caps.torch;
        // Lampe éteinte à l'ouverture du scan ; allumée seulement par son bouton, jusqu'à un nouvel appui (2026-12-23,
        // porteur). Caméra relancée pendant le même scan (retour dans l'app, multi-scan) : la lampe voulue revient.
        // iPhone : Safari ne donne pas accès à la lampe aux sites web (pas de bouton).
        SCAN.hasFocus = !!(caps.focusMode && caps.focusMode.indexOf('continuous') >= 0);
        if (SCAN.hasFocus) SCAN.lampSend(track, false).catch(() => {});
        // La lampe attend que l'image arrive : demandée trop tôt, le démarrage de la caméra l'éteint.
        if (SCAN.hasTorch && SCAN.torchWant) SCAN.lampReady(v).then(() => { if (gen === SCAN.gen && SCAN.torchWant) SCAN.lampOn(inst, SCAN.lampProbe ? 'probe' : false); });
      } catch (e) { SCAN.hasTorch = false; }
      if (track) track.addEventListener('ended', () => { if (gen === SCAN.gen) { SCAN.stopCam(); SCAN.sync(inst); } });
      SCAN.ready(inst, gen);
    }).catch(e => {
      if (gen !== SCAN.gen) return;
      SCAN.starting = false;
      const n = e && e.name;
      inst.setState({ scanPhase: /NotAllowed|Security|PermissionDenied/.test(n) ? 'denied' : /NotReadable|TrackStart|Abort/.test(n) ? 'busy' : 'nocam' });
    });
  };
  // Index du catalogue complet, construit une fois (le catalogue se charge au démarrage de l'app).
  SCAN.catalog = function () {
    if (SCAN.idx) return Promise.resolve(SCAN.idx);
    return new Promise((ok, ko) => {
      const t0 = Date.now(), wait = () => {
        if (TCG.status === 'ready' && TCG.doc) { SCAN.idx = ScanCore.index(TCG.doc); ok(SCAN.idx); } else if (TCG.status === 'error' || Date.now() - t0 > 30000) ko(new Error('Catalogue indisponible'));
        else setTimeout(wait, 250);
      };
      wait();
    });
  };
  // Empreintes visuelles de tout le catalogue (web/data/scan-prints.json, ≈ 0,6 Mo, gardé par le navigateur) ;
  // sans elles, le scan lit seulement le texte.
  SCAN.prints = function () {
    if (SCAN.pReady) return SCAN.pReady;
    SCAN.pReady = fetch('data/scan-prints.json').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(doc => {
        const idx = ScanPrint.load(doc);
        // Réimpressions des 30 ans sans visuel propre : l'empreinte de leur carte d'origine (même dessin).
        const at = new Map(idx.ids.map((id, i) => [id, i])), add = [];
        SCAN_TWIN.forEach((o, id) => { if (/^30th-c-/.test(id) && !at.has(id) && at.has(o)) add.push([id, at.get(o)]); });
        if (add.length) {
          const h = new Uint32Array(idx.h.length + add.length * 4);
          h.set(idx.h);
          add.forEach(([id, i], k) => { h.set(idx.h.subarray(i * 4, i * 4 + 4), idx.h.length + k * 4); });
          idx.ids = idx.ids.concat(add.map(a => a[0])); idx.h = h;
        }
        return (SCAN.pidx = idx);
      })
      .catch(() => { SCAN.pReady = null; return null; });
    return SCAN.pReady;
  };
  // Réimpressions des 30 ans ↔ cartes d'origine (CLASSIC_30, catalog.js).
  const SCAN_TWIN = new Map();
  CLASSIC_30.forEach((o, k) => { const id = '30th-c-' + String(k + 1).padStart(3, '0'); SCAN_TWIN.set(id, o); SCAN_TWIN.set(o, id); });
  SCAN.TWIN = SCAN_TWIN; // banc d'essai (bench-scan.mjs) : même règle des réimpressions que SCAN.open
  // Carte trouvée dans l'image (ses bords), puis cartes au dessin le plus proche (7 cadrages autour d'elle).
  // Carte inclinée (tenue à la main) : image redressée, bords cherchés à nouveau ; la lecture du texte se fait aussi sur
  // l'image redressée (look.src).
  SCAN.look = function (src, rect, key) {
    // Deux essais quand la carte paraît inclinée : image telle quelle et image redressée ; on garde celui dont le dessin
    // ressemble le plus à une carte du catalogue (une inclinaison mal mesurée, sur une table de la couleur du bord de
    // la carte, ne gâche donc rien).
    const tries = [], more = [], box = l => ({ sx: l.sx, sy: l.sy, sw: l.sw, sh: l.sh });
    let found = false, glare = false, spot = false;
    try {
      const l = ScanPrint.locate(src, rect);
      found = !!l.found;
      tries.push({ src: src, r: l.found ? box(l) : rect });
      if (l.found && l.more) more.push({ src: src, l: l });
      if (l.found && l.a) {
        const k = 'dk' + (key || 'X'), c = ScanPrint.deskew(src, l.a, SCAN[k] || (SCAN[k] = document.createElement('canvas'))), l2 = ScanPrint.locate(c, rect);
        if (l2.found) { tries.push({ src: c, r: box(l2) }); if (l2.more) more.push({ src: c, l: l2 }); }
      }
    } catch (e) { if (!tries.length) tries.push({ src: src, r: rect }); }
    let best = tries[0], vis = null, prints = null;
    // gain : essai de secours, gardé seulement s'il ressemble vraiment à une carte du catalogue (≤ lim) et fait mieux d'au
    // moins « gain » ; sinon, pour une carte que le dessin ne reconnaît pas (dessin à 34), un autre rectangle l'emporterait
    // de peu et la lecture du texte se ferait au mauvais endroit.
    const full = (t, gain, lim) => {
      try {
        const p = ScanPrint.jitter(t.r).map(x => ScanPrint.print(t.src, x)), v = ScanPrint.nearest(SCAN.pidx, p, 12), d = v[0] ? v[0].d : 999, cur = vis && vis[0] ? vis[0].d : 999;
        if (gain ? d <= (lim || 28) && d <= cur - gain : !vis || d < cur) { vis = v; prints = p; best = t; }
      } catch (e) { /* essai suivant */ }
    };
    // Dessin d'un seul cadrage (≈ 1 ms) : pour classer les rectangles de rechange avant de les essayer en entier.
    const one = t => { try { const v = ScanPrint.nearest(SCAN.pidx, [ScanPrint.print(t.src, t.r)], 1); return v[0] ? v[0].d : 999; } catch (e) { return 999; } };
    if (SCAN.pidx) {
      tries.forEach(t => full(t));
      // Carte dans une pochette ou un toploader (2026-11-26, porteur) : le plastique a lui aussi des bords nets, et le
      // rectangle trouvé peut être celui du plastique (souvent son bord intérieur, juste autour de la carte). Dessin pas
      // assez proche : les autres rectangles trouvés (la carte à l'intérieur du plastique) sont jugés d'une seule
      // empreinte, puis les 3 plus prometteurs sont essayés en entier (7 cadrages et 2 inclinaisons) ; le plus proche
      // d'une carte du catalogue l'emporte, dès 1 d'écart (2026-11-28 : sous un reflet, le bon rectangle ne fait souvent
      // que 1 à 3 de mieux ; banc d'essai sous toploader, bonne carte en tête 23 → 29 sur 48, aucune erreur de plus).
      // Seulement autour de l'essai gagnant (image telle quelle ou redressée).
      const d1 = vis && vis[0] ? vis[0].d : 999, m = more.find(x => x.src === best.src);
      let alts = [];
      if (d1 > 12 && m) {
        try { m.l.more().forEach(a => alts.push({ src: m.src, r: box(a) })); } catch (e) { /* rien de plus */ }
        alts.forEach(t => { t.d0 = one(t); });
        alts.sort((a, b) => a.d0 - b.d0);
        alts.slice(0, 3).forEach(t => full(t, 1, 32));
      }
      // Reflet sur le plastique (2026-11-26, puis 2026-11-28) : dessin toujours pas assez proche, la même image sans son
      // reflet est essayée aussi : bande droite (lampe du plafond, fenêtre : ScanPrint.deglare), puis tache ronde (lampe
      // du téléphone : ScanPrint.despot, sur l'image déjà sans sa bande, sinon sur l'image d'origine : une tache peut être
      // prise pour une bande et à moitié effacée). Chaque fois pour le rectangle retenu et les 2
      // meilleurs rectangles de rechange ; le reflet est mesuré une seule fois, sur le plus grand (celui du plastique, qui
      // contient la carte). La lecture du texte garde l'image d'origine. glare : bande ou tache vue (l'écran demande
      // d'incliner la carte) ; spot : tache de la lampe vue (conseil d'incliner la carte).
      if (SCAN.deglare !== false && vis && vis[0] && vis[0].d > 12) {
        try {
          const o = best, cands = [o].concat(alts.filter(t => t !== o && t.src === o.src).slice(0, 2));
          const env = cands.reduce((a, t) => t.r.sw * t.r.sh > a.r.sw * a.r.sh ? t : a, o);
          // Rectangle de l'image d'entrée → même rectangle dans le canevas corrigé (copie réduite autour de inR).
          const mapper = (inR, outR, prev) => { const q = outR.sw / inR.sw, x0 = inR.sx - outR.sx / q, y0 = inR.sy - outR.sy / q; return t => { const u = prev ? prev(t) : t; return { sx: (u.sx - x0) * q, sy: (u.sy - y0) * q, sw: u.sw * q, sh: u.sh * q }; }; };
          // Chaque rectangle jugé d'une seule empreinte sur l'image corrigée ; le meilleur essayé en entier (et le 2e s'il
          // est à 2 près).
          const tryAll = (canvas, map) => {
            const ts = cands.map(t => { const u = { src: canvas, r: map(t.r), from: t }; u.d0 = one(u); return u; }).sort((a, b) => a.d0 - b.d0);
            ts.filter((u, i) => i === 0 || (i === 1 && u.d0 <= ts[0].d0 + 2)).forEach(u => full(u, 1));
          };
          const kd = 'dg' + (key || 'X'), dg = ScanPrint.deglare(o.src, env.r, SCAN[kd] || (SCAN[kd] = document.createElement('canvas')));
          let mapD = null;
          if (dg) { glare = true; mapD = mapper(env.r, dg.r); tryAll(dg.canvas, mapD); }
          const ks = 'ds' + (key || 'X'), cs = SCAN[ks] || (SCAN[ks] = document.createElement('canvas')), inR = mapD ? mapD(env.r) : env.r;
          const ds = ScanPrint.despot(dg ? dg.canvas : o.src, inR, cs);
          if (ds) { glare = true; spot = !!ds.lamp; tryAll(ds.canvas, mapper(inR, ds.r, mapD)); }
          // Tache de lampe prise pour une bande (et à moitié effacée par deglare) : cherchée aussi sur l'image d'origine.
          if (dg && !spot) {
            const d2 = ScanPrint.despot(o.src, env.r, SCAN[ks + '2'] || (SCAN[ks + '2'] = document.createElement('canvas')));
            if (d2 && d2.lamp) { spot = true; tryAll(d2.canvas, mapper(env.r, d2.r)); }
          }
        } catch (e) { /* sans reflet retiré */ }
      }
    }
    if (best.from) best = best.from;
    src = best.src;
    const r = best.r;
    // Bord mesuré seulement si une réimpression des 30 ans ou sa carte d'origine est parmi les plus proches.
    if (vis && vis.slice(0, 3).some(v => SCAN_TWIN.has(v.id))) { try { SCAN.lastBorder = ScanPrint.border(src, r); } catch (e) { /* bord inconnu */ } }
    return { rect: r, found: found, vis: vis, src: src, prints: prints, glare: glare, spot: spot };
  };
  // Moteur de lecture prêt (progression affichée la première fois), puis lecture continue.
  SCAN.ready = function (inst, gen) {
    let last = -5;
    // Au retour dans l'app, la caméra se rallume sans toucher aux propositions affichées.
    if (inst.st().scanPhase === 'idle') inst.setState({ scanPhase: 'loading', scanProg: 0 });
    // Deux départs (2026-11-08, porteur : résultat instantané) : la reconnaissance du dessin démarre dès que le
    // catalogue et les empreintes sont là (sans attendre le moteur de lecture du texte, 1 à 3 s sur un téléphone) ;
    // la lecture du texte la rejoint quand son moteur est prêt.
    const live = () => {
      if (gen !== SCAN.gen) return;
      if (!SCAN.since) { SCAN.frames = []; SCAN.visFrames = []; SCAN.since = Date.now(); SCAN.miss = 0; SCAN.card = false; SCAN.absent = 2; }
      if (inst.st().scanPhase === 'loading') inst.setState({ scanPhase: 'live', scanMsg: '' });
    };
    SCAN.since = 0;
    const vision = Promise.all([SCAN.catalog(), SCAN.prints()]).then(([, p]) => {
      if (gen !== SCAN.gen || !p) return false;
      live(); SCAN.visLoop(inst, gen);
      return true;
    }, () => false);
    ScanOcr.start((status, p) => {
      const k = /core/.test(status) ? 0.6 * p : /language|traineddata/.test(status) ? 0.6 + 0.3 * p : /initializ/.test(status) ? 0.9 + 0.1 * p : null;
      if (k === null || gen !== SCAN.gen) return;
      const pct = Math.round(k * 100);
      if (pct >= last + 5) { last = pct; inst.setState({ scanProg: pct }); }
    }).then(() => SCAN.catalog()).then(() => {
      if (gen !== SCAN.gen) return;
      live();
      SCAN.loop(inst, gen);
    }).catch(() => vision.then(ok => { if (!ok && gen === SCAN.gen) { SCAN.stopCam(); inst.setState({ scanPhase: 'error' }); } }));
  };
  // Reconnaissance du dessin seule, toutes les 120 ms environ (≈ 10 ms de calcul) : une carte au dessin sans
  // ambiguïté s'ouvre sans attendre la lecture du texte (ScanCore.visSure). Sinon, ses indices s'ajoutent à la lecture.
  SCAN.visLoop = function (inst, gen) {
    clearTimeout(SCAN.visTimer);
    const step = () => {
      if (gen !== SCAN.gen) return;
      const s = inst.st();
      if (s.screen !== 'scan' || s.scanPhase !== 'live' || s.scanSheet || s.sheet || document.hidden || SCAN.fine || !SCAN.pidx || s.scanMulti) { SCAN.visTimer = setTimeout(step, 300); return; }
      if (SCAN.paused()) { SCAN.unhold(); SCAN.visFrames = []; SCAN.lastVis = null; SCAN.visTimer = setTimeout(step, 120); return; }
      const shot = SCAN.grab('cvVis');
      if (shot) {
        SCAN.steady(shot);
        const look = SCAN.look(shot.canvas, shot.rect, 'Vis');
        // Image et carte trouvée gardées pour la lecture du texte (SCAN.loop), qui n'a pas à refaire ce calcul.
        SCAN.lastVis = { t: Date.now(), shot: shot, look: look };
        SCAN.seeCard(inst, look);
        if (look.vis) {
          // Temps de reconnaissance : depuis la première image où un dessin proche apparaît.
          if (!SCAN.visSeen && look.vis[0] && look.vis[0].d <= 30) SCAN.visSeen = Date.now();
          SCAN.visFrames.push(look.vis);
          if (SCAN.visFrames.length > 4) SCAN.visFrames.shift();
          const id = ScanCore.visSure(SCAN.visFrames), now = Date.now();
          // Fiche seulement quand le téléphone est arrêté sur la carte (2026-12-23, SCAN.steady).
          if (SCAN.pendOpen(inst)) return SCAN.visLoop(inst, gen);
          // Langue lue pendant l'arrêt sur la carte (2027-01-01) : souvent connue avant même l'ouverture de la fiche.
          if (SCAN.same && SCAN.same.id === id && now - SCAN.same.t >= 150) SCAN.langAsk(id, look);
          if (SCAN.heldOn(look.vis, id) && !(SCAN.cool.get(id) > now) && SCAN.visOpen(inst, id, look.vis)) return SCAN.visLoop(inst, gen);
          // Bande de reflet sur 3 images de suite et carte pas reconnue (2026-11-26) : on demande d'incliner la carte
          // (sous toploader, la carte sans reflet est reconnue presque comme sans plastique).
          // Seulement avec une carte devant la caméra (2026-11-29) : un reflet sur une table vide ne demande rien.
          SCAN.glareN = look.glare && SCAN.card ? (SCAN.glareN || 0) + 1 : 0;
          if (SCAN.glareN >= 3) { SCAN.glareAt = now; SCAN.say(inst, SCAN.GLARE); }
          if (SCAN.card) SCAN.spotCheck(inst, look, now);
        }
      }
      // Dessin déjà proche : l'image suivante tout de suite (confirmation en deux ou trois images).
      const lv = SCAN.visFrames[SCAN.visFrames.length - 1];
      SCAN.visTimer = setTimeout(step, lv && lv[0] && lv[0].d <= 22 ? 30 : 110);
    };
    SCAN.visTimer = setTimeout(step, 0);
  };
  // Arrêt sur la carte (2026-12-23, porteur : « lorsque je passe sur des cartes d'un classeur il me met une carte alors que
  // j'ai juste effleuré ces cartes ») : une fiche ne s'ouvre que si l'image est restée la même pendant HOLD_MS. Chaque
  // image, réduite à 16 × 22 points, est comparée à la première de l'arrêt (corrélation, insensible à la lumière) : un
  // tremblement de la main (2 à 4 % de la carte) passe, un balayage (12 % et plus) fait repartir le compte à zéro.
  SCAN.HOLD_MS = 600; SCAN.STILL = 0.55;
  SCAN.unhold = function () { SCAN.anchor = null; SCAN.stillAt = 0; SCAN.same = null; SCAN.pend = null; };
  SCAN.held = function () { return !!SCAN.stillAt && Date.now() - SCAN.stillAt >= SCAN.HOLD_MS; };
  SCAN.steady = function (shot) {
    const N = 352, t = SCAN.cvStill || (SCAN.cvStill = document.createElement('canvas')), r = shot.rect, a = new Float32Array(N);
    t.width = 16; t.height = 22;
    const g = t.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(shot.canvas, r.sx, r.sy, r.sw, r.sh, 0, 0, 16, 22);
    const d = g.getImageData(0, 0, 16, 22).data;
    let m = 0, v = 0, c = 0;
    for (let i = 0; i < N; i++) m += a[i] = (299 * d[i * 4] + 587 * d[i * 4 + 1] + 114 * d[i * 4 + 2]) / 1000;
    m /= N;
    for (let i = 0; i < N; i++) { a[i] -= m; v += a[i] * a[i]; }
    v = Math.sqrt(v) || 1;
    for (let i = 0; i < N; i++) { a[i] /= v; if (SCAN.anchor) c += a[i] * SCAN.anchor[i]; }
    if (!SCAN.anchor || c < SCAN.STILL) { SCAN.anchor = a; SCAN.stillAt = Date.now(); SCAN.same = null; SCAN.pend = null; }
  };
  // Dessin sûr (id) et resté en tête pendant tout l'arrêt (une image isolée différente est tolérée : reflet, flou).
  SCAN.heldOn = function (vis, id) {
    const top = vis[0] && vis[0].d <= 22 ? vis[0].id : null, now = Date.now(), sm = SCAN.same;
    if (sm && sm.id === top) sm.miss = 0;
    else if (sm && !sm.miss) sm.miss = 1;
    else SCAN.same = top ? { id: top, t: now, miss: 0 } : null;
    return !!id && SCAN.held() && !!SCAN.same && SCAN.same.id === id && now - SCAN.same.t >= SCAN.HOLD_MS;
  };
  // Carte lue à coup sûr par son texte avant la fin de l'arrêt : gardée, ouverte si le téléphone reste arrêté.
  SCAN.pendOpen = function (inst) {
    const p = SCAN.pend;
    if (!p || !SCAN.held()) return false;
    SCAN.unhold(); SCAN.frames = []; SCAN.visFrames = [];
    SCAN.lastMs = SCAN.seen ? Date.now() - SCAN.seen : 0; SCAN.seen = 0;
    SCAN.open(inst, p.ids, true);
    return true;
  };
  // Carte reconnue par son dessin : sa fiche s'ouvre (même parcours qu'une lecture sûre).
  SCAN.visOpen = function (inst, id, vis) {
    const q = inst.scanQuota();
    if (q.left <= 0) { SCAN.say(inst, q.over); inst.scanLockOnce(); return false; }
    if (!SCAN.idx || !SCAN.idx.byId.has(id)) return false;
    const ids = [id].concat(vis.map(v => v.id).filter(x => x !== id && SCAN.idx.byId.has(x))).slice(0, 3);
    SCAN.visFrames = []; SCAN.frames = [];
    SCAN.lastMs = SCAN.visSeen ? Date.now() - SCAN.visSeen : 0; SCAN.visSeen = 0;
    SCAN.open(inst, ids, true);
    return true;
  };

  // Carte devant la caméra ? (2026-11-29, porteur : « je ne veux plus que le scan se mette à fonctionner dans la nature
  // tant qu'il ne détecte pas de carte ») ScanCore.present sur chaque image du dessin : présente dès une image, absente
  // après 2 images de suite sans carte (une image floue ne remet rien à zéro). Sans carte : pas de lecture du texte, rien
  // d'accumulé, pas de trait de lecture à l'écran, « En attente d'une carte… ».
  SCAN.seeCard = function (inst, look) {
    const p = ScanCore.present(look), was = !!SCAN.card;
    SCAN.absent = p ? 0 : (SCAN.absent || 0) + 1;
    if (p) SCAN.card = true; else if (SCAN.absent >= 2) SCAN.card = false;
    if (SCAN.card === was) return;
    SCAN.frames = []; SCAN.ev = {}; SCAN.seen = 0;
    if (SCAN.card) SCAN.since = Date.now();
    inst.setState({ scanCard: SCAN.card, scanMsg: '' });
  };

  // Reflet rond de la lampe du téléphone sur la protection, 3 images de suite, carte pas encore reconnue (2026-11-28) :
  // conseil d'incliner la carte. La lampe reste allumée (2026-12-23, porteur : elle ne s'éteint que par son bouton).
  SCAN.spotCheck = function (inst, look, now) {
    SCAN.spotN = look && look.spot ? (SCAN.spotN || 0) + 1 : 0;
    if (SCAN.spotN < 3 || !inst.st().scanTorch) return false;
    SCAN.spotN = 0; SCAN.spotAt = now; SCAN.say(inst, SCAN.SPOT);
    return true;
  };

  // Copie de la zone du cadre (en pixels de la vidéo) dans un canevas : la lecture travaille sur cette copie.
  // Marge de 12 % autour du cadre (2026-11-08) : la carte qui déborde un peu du cadre est retrouvée par ses bords.
  SCAN.grab = function (which) {
    const v = SCAN.video, cam = document.getElementById('pkm-scan-cam'), fr = document.getElementById('pkm-scan-frame');
    if (!v || !cam || !fr || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return null;
    const a = cam.getBoundingClientRect(), b = fr.getBoundingClientRect();
    const m = ScanCore.coverMap({ w: a.width, h: a.height }, { w: v.videoWidth, h: v.videoHeight }, { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height });
    if (m.sw < 40 || m.sh < 40) return null;
    const x0 = Math.max(0, m.sx - m.sw * 0.12), y0 = Math.max(0, m.sy - m.sh * 0.12);
    const x1 = Math.min(v.videoWidth, m.sx + m.sw * 1.12), y1 = Math.min(v.videoHeight, m.sy + m.sh * 1.12);
    const c = SCAN[which] || (SCAN[which] = document.createElement('canvas'));
    c.width = Math.round(x1 - x0); c.height = Math.round(y1 - y0);
    c.getContext('2d', { willReadFrequently: true }).drawImage(v, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
    return { canvas: c, rect: { sx: m.sx - x0, sy: m.sy - y0, sw: m.sw, sh: m.sh } };
  };
  // Image à ne pas lire : carte en mouvement, ou grand reflet sur le bas de la carte (là où est le numéro).
  // Le cadre ne bouge jamais à l'écran (hauteur du message d'état réservée) : un écart vient donc de la caméra.
  SCAN.gate = function (shot) {
    const c = shot.canvas, r = shot.rect, w = 120, h = 24, t = SCAN.thumb || (SCAN.thumb = document.createElement('canvas'));
    t.width = w; t.height = h;
    const g = t.getContext('2d', { willReadFrequently: true });
    g.drawImage(c, r.sx, r.sy + r.sh * 0.86, r.sw, r.sh * 0.14, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, cur = new Uint8Array(w * h);
    let bright = 0, diff = 0;
    for (let i = 0, j = 0; i < w * h; i++, j += 4) { const y = (299 * d[j] + 587 * d[j + 1] + 114 * d[j + 2]) / 1000 | 0; cur[i] = y; if (y >= 250) bright++; }
    const prev = SCAN.prevThumb;
    if (prev) { for (let i = 0; i < cur.length; i++) diff += Math.abs(cur[i] - prev[i]); diff /= cur.length; }
    SCAN.prevThumb = cur;
    if (prev && diff > 32) return 'Tiens le téléphone immobile';
    if (bright / cur.length > 0.25) return 'Reflet sur la carte : incline-la un peu';
    return null;
  };
  // Lecture continue : une lecture à la fois, enchaînées presque sans pause (objectif 1,5 s, 2026-10-25) ; en pause
  // sous les propositions et la fiche.
  // Pause de 1,5 s après chaque carte ajoutée (2026-12-18, porteur : « entre chaque scan réussi d'une carte, 1,5 s avant
  // de scanner la prochaine carte ») : ni lecture du dessin ni lecture du texte, le temps de retirer la carte.
  SCAN.PAUSE_MS = 1500;
  SCAN.paused = function () { return !!SCAN.opening || Date.now() < (SCAN.pauseUntil || 0); };
  SCAN.loop = function (inst, gen) {
    clearTimeout(SCAN.timer);
    const step = () => {
      if (gen !== SCAN.gen) return;
      const s = inst.st();
      if (s.screen !== 'scan' || s.scanPhase !== 'live' || s.scanSheet || s.sheet || document.hidden || SCAN.fine || s.scanMulti) { SCAN.timer = setTimeout(step, 400); return; }
      // Pause invisible (2026-12-23, porteur) : aucun message ne l'annonce.
      if (SCAN.paused()) { SCAN.frames = []; if (!SCAN.opening) SCAN.say(inst, ''); SCAN.timer = setTimeout(step, 150); return; }
      // Dernière image de la reconnaissance du dessin, si elle a moins de 250 ms (2026-11-26) : sa carte trouvée et ses
      // dessins proches servent aussi à la lecture du texte (deux fois moins de calcul sur le téléphone pendant le scan).
      // La lecture copie ses bandes tout de suite (avant la prochaine image du dessin) : l'image peut ensuite changer.
      const t0 = Date.now(), lv = SCAN.lastVis && t0 - SCAN.lastVis.t < 250 ? SCAN.lastVis : null, shot = lv ? lv.shot : SCAN.grab('cvLoop');
      if (!shot) { SCAN.timer = setTimeout(step, 300); return; }
      // Sans empreintes (la boucle du dessin ne tourne pas), l'arrêt sur la carte est suivi ici.
      if (!SCAN.pidx) { SCAN.steady(shot); if (SCAN.pendOpen(inst)) { SCAN.timer = setTimeout(step, 400); return; } }
      const look = lv ? lv.look : SCAN.look(shot.canvas, shot.rect, 'Loop');
      SCAN.lastVis = null;
      // Pas de carte devant la caméra (2026-11-29) : pas de lecture du texte (rien à lire, et le bruit d'une table ou
      // d'un mur finissait en propositions au hasard). Présence vue par la boucle du dessin, sinon ici.
      if (!lv) SCAN.seeCard(inst, look);
      if (!SCAN.card) { SCAN.timer = setTimeout(step, 250); return; }
      const hint = SCAN.gate(shot);
      if (hint) { SCAN.say(inst, hint); SCAN.timer = setTimeout(step, 350); return; }
      // Langue en cours de lecture (même moteur) : la lecture du numéro attend son tour.
      if (SCAN.lg && !SCAN.lg.done) { SCAN.timer = setTimeout(step, 120); return; }
      // Polarité : celle choisie par l'image, puis l'inverse une fois sur deux tant que rien n'est lu.
      const invert = SCAN.miss % 2 === 1 ? !SCAN.inv : undefined;
      ScanOcr.read(look.src, look.rect, { invert: invert, debug: SCAN.debug }).then(read => {
        if (gen !== SCAN.gen) return;
        read.at = t0; read.vis = look.vis; read.found = look.found; read.prints = look.prints;
        if (inst.st().scanPhase === 'live') SCAN.consider(inst, read, false);
        SCAN.timer = setTimeout(step, Math.max(30, 250 - (Date.now() - t0)));
      }).catch(() => { if (gen === SCAN.gen) SCAN.timer = setTimeout(step, 1000); });
    };
    step();
  };
  // Une lecture → indices, puis propositions si une carte domine (ou tout de suite pour une lecture fine).
  SCAN.consider = function (inst, read, fine) {
    // Scans du jour épuisés (selon le grade) : on n'ouvre plus de fiche.
    const q = inst.scanQuota();
    if (q.left <= 0) { SCAN.frames = []; SCAN.say(inst, q.over); inst.scanLockOnce(); return false; }
    let m = ScanCore.match(SCAN.idx, read, read.vis);
    // Cartes proposées par le texte : leur dessin est vérifié sur la photo (distance exacte), puis nouveau classement.
    if (read.prints && SCAN.pidx && m.cands.length) {
      const known = new Set((read.vis || []).map(v => v.id)), more = ScanPrint.distTo(SCAN.pidx, read.prints, m.cands.map(c => c.id).filter(id => !known.has(id)));
      if (more.length) m = ScanCore.match(SCAN.idx, read, (read.vis || []).concat(more));
    }
    const now = Date.now();
    if (!fine) { SCAN.inv = read.inverted; SCAN.miss = m.ev.num ? 0 : SCAN.miss + 1; }
    // La carte vue en tête vient d'être ajoutée (ou écartée) : rien à proposer tant qu'elle reste devant la caméra,
    // pendant quelques secondes (ses voisines du même numéro ne prennent pas sa place).
    // Aussi quand elle est 2ᵉ ou 3ᵉ (2026-12-18, porteur : plus de propositions « Le plus probable » qui ressortent
    // juste après un scan réussi ; avant, ses voisines prenaient sa place et ouvraient les propositions).
    if (!fine && m.cands.slice(0, 3).some(c => SCAN.cool.get(c.id) > now)) { SCAN.frames = []; SCAN.say(inst, SCAN.coolMsg); return false; }
    const cands = fine ? m.cands : m.cands.filter(c => !(SCAN.cool.get(c.id) > now));
    ['num', 'name', 'lang'].forEach(k => { if (m.ev[k]) SCAN.ev[k] = m.ev[k]; });
    if (SCAN.debug) SCAN.showDebug(read, m);
    // Temps de reconnaissance : depuis la première image où quelque chose a été lu.
    if (!fine && !SCAN.seen && (m.ev.num || m.ev.name)) SCAN.seen = now;
    SCAN.frames.push(cands);
    if (SCAN.frames.length > 12) SCAN.frames.shift();
    // Lecture fine (photo prise ou importée) : fiche directe si la lecture est sûre, sinon les propositions.
    const d = fine ? (ScanCore.decide([cands]).state === 'auto' ? { state: 'auto', ids: cands.map(c => c.id) } : { state: cands.length ? 'ask' : 'wait', ids: cands.map(c => c.id) }) : ScanCore.decide(SCAN.frames);
    // Plus de fenêtre « C'est laquelle ? » au scan par la caméra (2026-12-18, porteur : « enlève le pop après chaque
    // scan ») : tant que la carte n'est pas reconnue à coup sûr, la lecture continue. Les propositions restent pour une
    // photo prise ou importée (une seule lecture), et derrière « Pas la bonne carte ? » sur la fiche.
    if (d.state === 'ask' && !fine) {
      SCAN.say(inst, now - SCAN.since > 12000 ? 'Toujours rien : rapproche la carte, bien à plat et sans reflet' : 'Lecture en cours…');
      return false;
    }
    if (d.state !== 'wait' && d.ids.length) {
      const ids = d.ids.concat(cands.map(c => c.id).filter(id => d.ids.indexOf(id) < 0)).slice(0, 3);
      // Caméra : le téléphone doit être arrêté sur la carte (2026-12-23). Bougé depuis l'image lue : lecture jetée ; arrêt
      // encore trop court : carte gardée, ouverte par la boucle du dessin dès que l'arrêt a duré assez longtemps.
      if (!fine) {
        if (!SCAN.stillAt || SCAN.stillAt > (read.at || now)) { SCAN.frames = []; return false; }
        if (!SCAN.held()) { SCAN.pend = { ids: ids }; return false; }
        SCAN.unhold();
      }
      SCAN.frames = []; SCAN.visFrames = [];
      SCAN.lastMs = SCAN.seen ? Date.now() - SCAN.seen : 0; SCAN.seen = 0;
      SCAN.open(inst, ids, d.state === 'auto', fine);
      return true;
    }

    const parts = [m.ev.num ? 'n° ' + m.ev.num : '', m.ev.name || ''].filter(Boolean);
    SCAN.say(inst, now - (SCAN.spotAt || 0) < 3000 ? SCAN.SPOT : now - (SCAN.glareAt || 0) < 1500 ? SCAN.GLARE : parts.length ? 'Lu : ' + parts.join(' · ') : now - SCAN.since > 12000 ? 'Toujours rien : rapproche la carte, bien à plat et sans reflet' : 'Lecture en cours…');
    return false;
  };
  // Carte reconnue sans doute possible (2026-10-25) : sa fiche s'ouvre tout de suite (carte, cote, état, ajout) ;
  // les 3 propositions restent derrière « Pas la bonne carte ? ». Sinon, on propose les 3.
  SCAN.open = function (inst, ids, auto, fine) {
    // Carte qui existe aussi en réimpression des 30 ans (même dessin, même numéro) : les deux, dans l'ordre donné par le
    // bord. Caméra : fiche de la 1re ouverte, l'autre derrière « Pas la bonne carte ? » (2026-12-18, porteur : plus de
    // fenêtre de propositions) ; photo : les propositions, au choix.
    const tw = ScanCore.twinOrder(ids, SCAN_TWIN, SCAN.lastBorder);
    if (tw) { ids = tw.ids; auto = !fine; }
    SCAN.lastBorder = null;
    try { if (navigator.vibrate) navigator.vibrate(30); } catch (e) { /* pas de vibreur */ }
    SCAN.seen = 0;
    inst.scanCount();
    const show = lg => {
      inst.setState({ scanPhase: 'pick', scanCands: ids, scanAsk: !auto, scanEv: Object.assign({}, SCAN.ev), scanLg: lg || '', scanFind: false, scanMsg: '', scanMs: SCAN.lastMs });
      if (auto) inst.scanPick(ids[0]);
    };
    // Langue de la carte (2027-01-01, porteur : une carte japonaise sort en japonais, une anglaise en anglais). La fiche attend la
    // réponse quelques dixièmes de seconde ; plus tard, la carte déjà ouverte tourne vers sa langue, sauf si l'utilisateur en a choisi une.
    const job = SCAN.langAsk(ids[0], fine ? SCAN.photoLook : null, true), gen = SCAN.gen, tok = SCAN.opening = {};
    if (!auto || !job) { SCAN.opening = null; show(job && job.done ? job.lang : ''); if (job) job.p.then(l => SCAN.langLate(inst, ids, l)); return; }
    SCAN.say(inst, 'Carte reconnue…');
    let shown = false;
    const go = lg => {
      if (shown) return; shown = true;
      if (SCAN.opening === tok) SCAN.opening = null;
      const s = inst.st();
      if (s.screen !== 'scan' || s.scanSheet || (!fine && gen !== SCAN.gen)) return;
      show(lg);
    };
    if (job.done) { go(job.lang); return; }
    // 0,2 s d'attente ; jusqu'à 0,9 s seulement si rien de français ni d'anglais n'a été lu (carte sans doute japonaise).
    let tm = setTimeout(() => { if (!job.maybeJa) { go(''); return; } tm = setTimeout(() => go(''), 700); }, 200);
    job.p.then(l => { if (shown) { SCAN.langLate(inst, ids, l); return; } clearTimeout(tm); go(l); });
  };
  // Lecture de la langue d'une carte reconnue : une seule par arrêt sur la carte ; look : carte trouvée dans l'image (sinon une
  // nouvelle image de la caméra). Réponse { lang : 'FR' | 'EN' | 'JP' | '', done, p }.
  SCAN.langAsk = function (id, look, now) {
    const lg = SCAN.lg;
    if (lg && lg.at === SCAN.stillAt && lg.stem === SCAN.lgStem(id) && !(now && lg.done && !lg.lang)) return lg;
    if (!now && (!ScanOcr.on() || (lg && !lg.done))) return null;
    const p = TCG.item(id);
    if (!p || p.type === 'sealed') return null;
    try {
      if (!look) { const shot = SCAN.grab('cvLang'); look = shot && SCAN.look(shot.canvas, shot.rect, 'Lang'); }
      if (!look || !look.src) return null;
      if (SCAN.inst) { fiLangImgs(SCAN.inst, 'ja'); fiJp(SCAN.inst, id); }
      const j = { at: SCAN.stillAt, stem: SCAN.lgStem(id), done: false, lang: '' };
      const num = SCAN.ev.num ? ScanCore.parseNumber(SCAN.ev.num + ' ' + (SCAN.ev.lang || ''), SCAN.idx) : null;
      j.p = ScanOcr.lang(look.src, look.rect, { fr: p.name, en: p.en || p.name, num: num, nFr: p.numShort, nJa: SCAN.inst ? fiJnum(SCAN.inst, p) : '' }, d => { j.maybeJa = Math.max(d.fr, d.en) < 1.5 && d.jp > -4; })
        .then(d => { j.read = d; return d.lang; }, () => '').then(l => { j.done = true; j.lang = l; return l; });
      return (SCAN.lg = j);
    } catch (e) { return null; }
  };
  // Même dessin (réimpression des 30 ans et carte d'origine) : même lecture.
  SCAN.lgStem = id => { const p = TCG.item(id); return p ? p.name : id; };
  SCAN.langLate = function (inst, ids, l) {
    const s = inst.st();
    if (!l || s.screen !== 'scan' || s.scanCands !== ids && (s.scanCands || []).join() !== ids.join()) return;
    if (!s.scanSheet || s.scanPid !== ids[0] || s.scanLgSet) { inst.setState({ scanLg: l }); return; }
    inst.setState({ scanLg: l });
    inst.scanLang(l, true);
  };
  // Retour à la caméra après une fiche ou des propositions refermées (2026-12-23, porteur : « quand je sors de la carte,
  // qu'il n'y ait pas directement une nouvelle fenêtre « C'est laquelle ? » ») : pause de 1,5 s comme après un ajout,
  // cartes écartées quelques secondes (la carte encore devant la caméra ne se rouvre pas toute seule).
  SCAN.resume = function (inst, ids, ms, msg) {
    const t = Date.now() + ms;
    ids.forEach(id => SCAN.cool.set(id, t));
    SCAN.pauseUntil = Date.now() + SCAN.PAUSE_MS; SCAN.coolMsg = msg;
    SCAN.unhold(); SCAN.frames = []; SCAN.visFrames = []; SCAN.lastVis = null; SCAN.ev = {}; SCAN.since = Date.now();
    if (SCAN.wrongId) { SCAN.cool.set(SCAN.wrongId, t); SCAN.wrongId = null; }
    SCAN.lg = null;
    inst.setState({ scanFind: false, scanSheet: false, scanPid: null, scanAsk: false, scanCands: [], scanEv: null, scanMsg: '', scanPhase: SCAN_PANELS[SCAN.back] ? SCAN.back : 'live' });
  };
  SCAN.say = function (inst, msg) { if (inst.st().scanMsg !== msg) inst.setState({ scanMsg: msg }); };
  SCAN.GLARE = 'Reflet sur la carte : incline-la un peu';
  SCAN.SPOT = 'La lampe se reflète : incline un peu la carte';
  // Déclencheur : lecture fine de l'image en cours (deux polarités pour le numéro), propositions même si la carte
  // ne domine pas encore.
  // Déclencheur retiré (2026-11-09, porteur) : la lecture se fait toute seule quand la carte reste dans le cadre ; un
  // appui forçait une lecture et ouvrait des propositions au hasard quand le cadre était vide.
  // Photo prise ou importée : pas de cadre ; on lit la carte au centre (format 63 × 88), puis toute la photo.
  SCAN.photo = function (inst, file) {
    const s = inst.st();
    if (!file || s.scanPhase === 'photo') return;
    SCAN.back = ['denied', 'nocam', 'busy', 'error'].indexOf(s.scanPhase) >= 0 ? s.scanPhase : 'live';
    inst.setState({ scanPhase: 'photo', scanMsg: 'Lecture de la photo…', scanCands: [], scanPid: null });
    const url = URL.createObjectURL(file), img = new Image();
    const fail = msg => { URL.revokeObjectURL(url); inst.setState({ scanPhase: SCAN.back, scanMsg: msg }); };
    img.onerror = () => fail('Photo illisible : essaie une photo en JPEG');
    img.onload = () => {
      const W = img.naturalWidth, H = img.naturalHeight, k = Math.min(W * 0.92 / 0.716, H * 0.92);
      const center = { sx: (W - k * 0.716) / 2, sy: (H - k) / 2, sw: k * 0.716, sh: k };
      let look = null;
      Promise.all([ScanOcr.start(), SCAN.catalog(), SCAN.prints()])
        .then(() => { look = SCAN.photoLook = SCAN.look(img, center, 'Photo'); SCAN.lg = null; return ScanOcr.read(look.src, look.rect, { fine: true, debug: SCAN.debug }); })
        .then(a => ScanOcr.read(img, { sx: 0, sy: 0, sw: W, sh: H }, { fine: true }).then(b => ({ num: a.num + '\n' + b.num, name: a.name + '\n' + b.name, inverted: a.inverted, ms: a.ms, bands: a.bands, vis: look && look.vis, prints: look && look.prints })))
        .then(read => {
          URL.revokeObjectURL(url);
          SCAN.ev = {};
          if (inst.st().scanPhase !== 'photo') return;
          inst.setState({ scanPhase: SCAN.back });
          if (!SCAN.consider(inst, read, true)) inst.setState({ scanMsg: 'Rien de lisible sur la photo : cadre la carte en entier, sans reflet' });
        })
        .catch(() => fail('La lecture n’a pas pu démarrer : vérifie ta connexion'));
    };
    img.src = url;
  };
  // ——— Lampe (2026-12-24, porteur : « le flash s'arrête tout seul et ne veut plus se rallumer ») ———
  // Le téléphone peut couper la lampe sans prévenir la page. Safari garde alors « allumée » et ignore une nouvelle
  // demande identique (WebKit, RealtimeMediaSource::setTorch : rien si la valeur n'a pas changé). D'où :
  //   - le bouton suit ce que l'utilisateur veut (torchWant), jamais une réponse du téléphone ;
  //   - la lumière est contrôlée sur l'image : même scène, soudain bien plus sombre = lampe coupée, on la rallume ;
  //   - lampe qui ne répond plus : caméra relancée (nouvelle demande au téléphone), puis lampe.
  // Mise au point et lampe partent ensemble : un nouvel applyConstraints remplace le précédent. Pas de largeur ni de
  // hauteur : Chrome refuse de les mélanger avec la lampe.
  const lampWait = ms => new Promise(r => setTimeout(r, ms));
  SCAN.lampSend = function (t, on) {
    try { return t.applyConstraints({ advanced: (SCAN.hasFocus ? [{ focusMode: 'continuous' }] : []).concat(SCAN.hasTorch ? [{ torch: on }] : []) }); } catch (e) { return Promise.reject(e); }
  };
  SCAN.lampReady = async function (v) {
    for (let i = 0; i < 40 && !(v.readyState >= 2 && v.videoWidth); i++) await lampWait(100);
    await lampWait(350);
  };
  // Vignette 16 × 12 de l'image : luminosité moyenne, et valeurs centrées pour reconnaître la même scène.
  SCAN.lampShot = function () {
    const v = SCAN.video;
    if (!v || !(v.readyState >= 2) || !v.videoWidth) return null;
    const c = SCAN.lampCv || (SCAN.lampCv = Object.assign(document.createElement('canvas'), { width: 16, height: 12 })), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(v, 0, 0, 16, 12);
    const d = g.getImageData(0, 0, 16, 12).data, a = [];
    let m = 0;
    for (let i = 0; i < d.length; i += 4) { const y = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; a.push(y); m += y; }
    m /= a.length;
    return { t: Date.now(), m: m, a: a.map(y => y - m) };
  };
  // Coupure : en moins de 0,7 s, la même scène (corrélation) perd au moins 30 % de sa lumière.
  SCAN.lampCut = function (p, q) {
    if (!p || !q || q.t - p.t > 700 || p.m < 25 || q.m > p.m * 0.7) return false;
    let pq = 0, pp = 0, qq = 0;
    for (let i = 0; i < p.a.length; i++) { pq += p.a[i] * q.a[i]; pp += p.a[i] * p.a[i]; qq += q.a[i] * q.a[i]; }
    return pp > 0 && qq > 0 && pq / Math.sqrt(pp * qq) >= 0.75;
  };
  // Allume la lampe de la caméra en cours. again : elle a déjà servi (nouvel appui, coupure) ; si la lumière ne revient
  // pas à l'image, la caméra est relancée.
  SCAN.lampOn = async function (inst, again) {
    const op = SCAN.lampOp = (SCAN.lampOp || 0) + 1, t = SCAN.stream && SCAN.stream.getVideoTracks()[0], live = () => op === SCAN.lampOp && SCAN.torchWant;
    if (!t || !SCAN.hasTorch) return;
    clearInterval(SCAN.lampTimer); SCAN.lampTimer = 0;
    try {
      if (SCAN.lampSent) { await SCAN.lampSend(t, false); SCAN.lampSent = false; await lampWait(120); if (!live()) return; }
      const a = SCAN.lampShot();
      await SCAN.lampSend(t, true); SCAN.lampSent = true; SCAN.lampUsed = true;
      if (!live()) return;
      if (again) {
        let up = !a;
        for (let i = 0; i < 6 && !up; i++) { await lampWait(120); if (!live()) return; const b = SCAN.lampShot(); up = !!b && b.m > a.m * 1.08 + 1; }
        if (!up && again === 'probe') { SCAN.lampGiveUp(inst); return; }
        if (!up) { SCAN.lampRestart(inst, again === 'cut'); return; }
        SCAN.lampProbe = false;
      }
      SCAN.lampWatch(inst);
    } catch (e) {
      if (!live()) return;
      if (again && again !== 'probe') SCAN.lampRestart(inst, again === 'cut'); else { SCAN.torchWant = false; inst.setState({ scanTorch: false }); }
    }
  };
  // cut : coupure vue à l'image (scène assez sombre pour voir la lampe) ; après la relance, sans lumière, on renonce.
  // Rallumage à la main sans effet visible : peut-être une pièce très claire, le bouton reste allumé.
  SCAN.lampGiveUp = function (inst) {
    SCAN.setTorch(inst, false); SCAN.lampCuts = []; SCAN.lampProbe = false;
    inst.setState({ toast: 'Ton téléphone a coupé la lampe (trop chaud ou batterie faible). Réessaie dans un instant.' }); if (inst.flash) inst.flash();
  };
  SCAN.lampRestart = async function (inst, cut) {
    const gen = SCAN.gen, t = SCAN.stream && SCAN.stream.getVideoTracks()[0];
    if (t) { await SCAN.lampSend(t, false).catch(() => {}); SCAN.lampSent = false; await lampWait(150); }
    if (gen !== SCAN.gen || !SCAN.on || document.hidden) return;
    SCAN.stopCam(); SCAN.hasTorch = true; SCAN.lampProbe = !!cut; SCAN.startCam(inst);
  };
  // Surveillance toutes les 0,2 s tant que la lampe est voulue. 3 rallumages en 30 s au plus : au-delà, le téléphone la
  // refuse (trop chaud, batterie faible) et le bouton redevient « éteinte ».
  SCAN.lampWatch = function (inst) {
    clearInterval(SCAN.lampTimer);
    const from = Date.now() + 600, hist = [];
    SCAN.lampTimer = setInterval(() => {
      const t = SCAN.stream && SCAN.stream.getVideoTracks()[0];
      if (!t || !SCAN.torchWant) { clearInterval(SCAN.lampTimer); SCAN.lampTimer = 0; return; }
      if (Date.now() < from || document.hidden) return;
      let off = false;
      try { off = t.getSettings().torch === false; } catch (e) { /* réglages illisibles */ }
      const q = SCAN.lampShot();
      if (q) { off = off || hist.some(p => SCAN.lampCut(p, q)); hist.push(q); if (hist.length > 3) hist.shift(); }
      if (!off) return;
      const now = Date.now(); SCAN.lampCuts = (SCAN.lampCuts || []).filter(x => now - x < 30000).concat(now);
      if (SCAN.lampCuts.length > 3) { SCAN.lampGiveUp(inst); return; }
      SCAN.lampOn(inst, 'cut');
    }, 200);
  };
  SCAN.setTorch = function (inst, on) {
    if (!SCAN.hasTorch) return;
    SCAN.torchWant = on; SCAN.lampProbe = false; inst.setState({ scanTorch: on });
    if (on) { SCAN.lampOn(inst, !!SCAN.lampUsed); return; }
    SCAN.lampOp = (SCAN.lampOp || 0) + 1; clearInterval(SCAN.lampTimer); SCAN.lampTimer = 0;
    const t = SCAN.stream && SCAN.stream.getVideoTracks()[0];
    if (t) { SCAN.lampSent = false; SCAN.lampSend(t, false).catch(() => {}); }
  };
  // Mode diagnostic (?debug=scan) : bandes lues, texte reconnu, temps, cartes proposées.
  SCAN.showDebug = function (read, m) {
    const cam = document.getElementById('pkm-scan-cam');
    if (!cam) return;
    let box = document.getElementById('pkm-scan-debug');
    if (!box) {
      box = document.createElement('div');
      box.id = 'pkm-scan-debug';
      box.style.cssText = 'position: absolute; left: 6px; right: 6px; top: 70px; z-index: 2; max-height: 45%; overflow: auto; padding: 6px; border-radius: 8px; background: rgba(0, 0, 0, 0.72); color: #FFFFFF; font: 11px/1.35 monospace; white-space: pre-wrap';
      cam.appendChild(box);
    }
    box.textContent = 'numéro : ' + JSON.stringify(read.num.trim()) + '\nnom : ' + JSON.stringify(read.name.trim()) + '\ntemps : ' + read.ms.num + ' + ' + read.ms.name + ' ms · inversé : ' + read.inverted
      + '\ncarte trouvée : ' + (read.found ? 'oui' : 'non (cadre)') + ' · dessin : ' + ((read.vis || []).slice(0, 3).map(v => v.id + ' ' + v.d).join(' | ') || '—')
      + '\n→ ' + (m.cands.slice(0, 3).map(c => c.id + ' ' + c.score).join(' | ') || 'rien');
    (read.bands || []).forEach(c => { c.style.cssText = 'display: block; max-width: 100%; margin-top: 4px; background: #FFFFFF'; box.appendChild(c); });
  };

  // Après chaque affichage : caméra allumée sur l'écran Scan (onglet Carte, app visible), éteinte ailleurs.
  SCAN.sync = function (inst) {
    SCAN.inst = inst;
    const s = inst.st();
    if (s.screen !== 'scan') {
      if (SCAN.on) {
        SCAN.on = false;
        SCAN.stopCam();
        SCAN.frames = []; SCAN.ev = {};
        // Moteur de lecture libéré dix minutes après la sortie de l'écran (deux minutes avant le 2026-11-08 : chaque
        // retour au scan rechargeait le moteur).
        clearTimeout(SCAN.stopWorker);
        SCAN.stopWorker = setTimeout(() => { if (!SCAN.on) ScanOcr.stop(); }, 600000);
        if (s.scanPhase !== 'idle' || s.scanPid || s.msPhase) inst.setState({ scanPhase: 'idle', scanCands: [], scanPid: null, scanEv: null, scanMsg: '', msPhase: null, msCells: [], msEdit: null });
        if (typeof MSCAN !== 'undefined') MSCAN.gen++;
      }
      return;
    }
    // Fiche refermée autrement (bouton Retour, glissement) : jamais de choix resté ouvert derrière, retour à la caméra.
    if (s.scanPhase === 'pick' && !s.scanSheet && !s.scanAsk) { SCAN.resume(inst, s.scanPid ? [s.scanPid] : [], 5000, 'Place la carte suivante dans le cadre'); return; }
    if (!SCAN.on) {
      SCAN.on = true; SCAN.torchWant = false; clearTimeout(SCAN.stopWorker);
      // Moteur et index du catalogue lancés tout de suite, pendant que la caméra s'allume (2026-11-08, porteur).
      if (s.scanMode !== 'sealed') { ScanOcr.start().catch(() => {}); SCAN.catalog().catch(() => {}); SCAN.prints(); }
    }
    // Pas de caméra pour l'onglet Scellé, ni sur un panneau (refus, absence…), ni pendant la lecture d'une photo
    // importée depuis un panneau et ses propositions.
    const fromPanel = !!SCAN_PANELS[SCAN.back] && (s.scanPhase === 'photo' || s.scanPhase === 'pick');
    const want = s.scanMode !== 'sealed' && !document.hidden && !SCAN_PANELS[s.scanPhase] && !fromPanel;
    if (want && !SCAN.stream && !SCAN.starting) SCAN.startCam(inst);
    else if (!want && (SCAN.stream || SCAN.starting)) SCAN.stopCam();
    SCAN.attach();
  };
  // Préchargement du moteur de lecture et des empreintes, 8 s après l'ouverture de l'app (au repos ; rien si le
  // téléphone économise les données).
  const scanSave = () => { try { const c = navigator.connection; return !!(c && (c.saveData || /2g/.test(c.effectiveType || ''))); } catch (e) { return false; } };
  try { window.addEventListener('load', () => setTimeout(() => { const go = () => { ScanOcr.prefetch(); if (!scanSave()) SCAN.prints(); }; if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else go(); }, 8000)); } catch (e) { /* pas de fenêtre */ }
  document.addEventListener('visibilitychange', () => {
    if (!SCAN.inst || !SCAN.on) return;
    if (document.hidden) SCAN.stopCam(); else SCAN.sync(SCAN.inst);
  });
  window.addEventListener('pagehide', () => SCAN.stopCam());

  const scanProto = Component.prototype;
  const baseScanSt = scanProto.st;
  scanProto.st = function () {
    const d = baseScanSt.call(this);
    if (d.scanPhase === undefined) d.scanPhase = 'idle';
    if (d.scanCands === undefined) d.scanCands = [];
    if (d.scanQ === undefined) d.scanQ = '';
    return d;
  };
  // Carte choisie (dans le catalogue de l'app grâce à « extra ») ; sinon l'article de démo de la maquette, pour que
  // la fiche résultat, calculée sur tous les écrans, vise toujours un article connu.
  const baseScanTarget = scanProto.scanTarget;
  scanProto.scanTarget = function (s) {
    const id = s.scanPid;
    return id && (s.extra || []).indexOf(id) >= 0 && TCG.item(id) ? id : baseScanTarget.call(this, s);
  };
  // Scans par jour selon le grade (2026-10-28, porteur ; profile.js) : Recrue 5, Chasseur 10, Collectionneur 20,
  // Dresseur Pokémon 50, Maître et Grand maître 100. Un scan = une carte reconnue (fiche ou propositions), à la
  // caméra ou sur une photo ; la recherche à la main et l'onglet Scellé ne comptent pas. Remis à zéro chaque jour.
  scanProto.scanQuota = function () {
    // Scans bonus pris aujourd'hui (boîte mystère, 2026-11-09) : ajoutés aux scans du jour.
    const s = this.st(), P = this.perks(), today = realToday(), used = s.scanDay === today ? Number(s.scanN) || 0 : 0;
    const extra = s.scanExtraDay === today ? Number(s.scanExtra) || 0 : 0, left = Math.max(0, P.scans + extra - used);
    const T = this.tiers(), next = T.find(t => t.scans > P.scans);
    return { max: P.scans + extra, used: used, left: left,
      text: left + (left > 1 ? ' scans restants' : ' scan restant') + ' aujourd’hui (' + P.scans + ' par jour au grade ' + P.name + ')',
      over: (Number(s.scanBonus) || 0) >= 20 ? 'Tes scans du jour sont utilisés. Touche « +' + s.scanBonus + ' » en haut pour ajouter 20 scans bonus.' : 'Tes ' + P.scans + ' scans du jour sont utilisés. Reviens demain' + (next ? ', ou passe ' + next.name + ' pour ' + next.scans + ' par jour' : '') + '. La recherche reste ouverte.' };
  };
  // Scans bonus (2026-11-09, porteur : « ces 20 scans seront dans un compteur à côté des scans disponibles ; si
  // l'utilisateur a terminé ses scans quotidiens, il peut appuyer sur ce compteur pour rajouter les 20 scans ») : le
  // compteur garde tous les scans bonus gagnés ; un appui en prend 20, seulement quand ceux du jour sont finis.
  scanProto.scanBonusUse = function () {
    const s = this.st(), bonus = Number(s.scanBonus) || 0, q = this.scanQuota(), today = realToday();
    if (bonus < 20 || s.scanBonusBusy) return;
    if (q.left > 0) { this.setState({ toast: 'Il te reste ' + q.left + (q.left > 1 ? ' scans' : ' scan') + ' aujourd’hui : tes scans bonus serviront quand ils seront finis' }); return; }
    // 20 scans de plus à partir de maintenant, quel que soit le nombre déjà fait aujourd'hui.
    const used = s.scanDay === today ? Number(s.scanN) || 0 : 0, cur = s.scanExtraDay === today ? Number(s.scanExtra) || 0 : 0;
    const add = left => this.setState({ scanBonus: left, scanBonusBusy: false, scanExtraDay: today, scanExtra: Math.max(cur, used - this.perks().scans) + 20,
      toast: '+20 scans pour aujourd’hui' });
    if (typeof Cloud !== 'undefined' && Cloud.on() && Cloud.signedIn()) {
      this.setState({ scanBonusBusy: true });
      Cloud.rpc('use_scan_bonus', { req: Cloud.reqId() }).then(r => add(r.scan_bonus | 0), e => { this.setState({ scanBonusBusy: false }); if (this.gcFail) this.gcFail(e); });
      return;
    }
    add(bonus - 20);
  };
  // Scans du jour épuisés (2026-11-15, porteur : même message que le Radar, « atteins tel grade ou prends le
  // DropiPass ») : fenêtre « Accès verrouillé » avec le grade qui donne plus de scans et le DropiPass (scans illimités).
  // Pas de fenêtre tant qu'il reste 20 scans bonus à prendre (le compteur « +20 » du scanner suffit).
  scanProto.scanLockNeeded = function () {
    if (this.premOn && this.premOn()) return false;
    const q = this.scanQuota();
    return q.left <= 0 && (Number(this.st().scanBonus) || 0) < 20;
  };
  scanProto.scanLock = function () {
    const P = this.perks(), T = this.tiers(), gi = T.findIndex(t => t.scans > P.scans);
    this.dpLock('scan', { g: gi, n: P.scans, next: gi >= 0 ? T[gi].scans : 0 });
  };
  // Pendant un scan : une seule fois par ouverture du scanner (la caméra continue de lire derrière).
  scanProto.scanLockOnce = function () {
    if (SCAN.lockShown || !this.scanLockNeeded()) return;
    SCAN.lockShown = true;
    this.scanLock();
  };
  scanProto.scanCount = function () {
    const s = this.st(), today = realToday(), used = s.scanDay === today ? Number(s.scanN) || 0 : 0;
    this.setState({ scanDay: today, scanN: used + 1 });
  };
  // Choix d'une proposition (ou d'un produit scellé) : fiche résultat, langue préremplie (« EN » lu sur la carte,
  // ou extension sans version française).
  scanProto.scanPick = function (id) {
    const s = this.st(), p = TCG.item(id);
    if (!p) return;
    const extra = (s.extra || []).indexOf(id) >= 0 ? s.extra : (s.extra || []).concat([id]), ev = s.scanEv || {};
    // Langue lue sur la carte (SCAN.langAsk), sinon « EN » lu près du numéro ou extension sans version française.
    const lang = p.type === 'sealed' ? 'FR' : s.scanLg === 'JP' ? 'JP' : s.scanLg === 'EN' || p.lang === 'EN' || (!s.scanLg && ev.lang === 'EN') ? 'EN' : 'FR';
    if (lang === 'JP') { fiJp(this, id); fiLangImgs(this, 'ja'); } else if (lang === 'EN') fiLangImgs(this, 'en');
    this.setState({ extra: extra, scanPid: id, scanSheet: true, scanFind: false, scanLgSet: false, sheet: null, sf: Object.assign(this.scanFormSeed(), { lang: lang }) });
  };
  // Autre langue sur la fiche du scan (2027-01-01, porteur) : la carte tourne sur elle-même comme dans la fiche d'une carte, sans fond ;
  // visuel, numéro et cote de cette langue. auto : langue lue après l'ouverture.
  const SC_ART = { FR: 'fr', EN: 'en', JP: 'ja' };
  scanProto.scanLang = function (l, auto) {
    const s = this.st(), p = TCG.item(s.scanPid), cur = (s.sf || {}).lang || 'FR';
    if (!p || cur === l) return;
    if (p.tcg) {
      if (l === 'JP') fiJp(this, p.id);
      if (l !== 'FR') fiLangArt(this, p, SC_ART[l]);
      fiSpin(p, SC_ART[cur], SC_ART[l], { box: '.pkm-scan-card', img: 'img.pkm-scan-img' });
    }
    if (!auto) this.setState({ scanLgSet: true });
    this.setSF({ lang: l, ed: null });
    const box = document.querySelector('section[aria-label="Résultat du scan"]');
    if (box && box.scrollTop > 2) box.scrollTo({ top: 0, behavior: cashStill() ? 'auto' : 'smooth' });
  };
  // « Pas la bonne carte ? » : recherche à la main (nom ou numéro), la carte touchée remplace la carte reconnue.
  scanProto.vScanFind = function (s) {
    const q = String(s.scanFq || '').trim(), ids = q.length >= 2 && TCG.findIds ? TCG.findIds(q, 40) : [];
    return {
      on: !!s.scanFind, q: s.scanFq || '', onQ: e => this.setState({ scanFq: e.target.value }), close: () => this.setState({ scanFind: false }),
      msg: q.length < 2 ? '' : ids.length ? '' : 'Aucune carte pour « ' + q + ' »',
      list: !s.scanFind ? [] : ids.map(id => TCG.item(id)).filter(Boolean).map(p => {
        const k = this.cote(p);
        return { name: p.name, sub: [p.setName, p.numShort ? 'n° ' + p.numShort : ''].filter(Boolean).join(' · ') + (p.lang === 'EN' ? ' · EN' : ''), img: p.img,
          cote: k ? this.eur(k) : 'Pas de cote', pick: () => { SCAN.wrongId = SCAN.wrongId || s.scanPid; this.setState({ scanEv: null, scanLg: '' }); this.scanPick(p.id); const b = document.querySelector('section[aria-label="Résultat du scan"]'); if (b) b.scrollTop = 0; } };
      })
    };
  };
  const baseOpenScan = scanProto.openScan;
  scanProto.openScan = function () {
    const was = this.st().screen === 'scan';
    // Plus aucun scan aujourd'hui (ni scans bonus) : la fenêtre « Accès verrouillé » au lieu du scanner.
    if (!was && this.scanLockNeeded()) { this.scanLock(); return; }
    SCAN.lockShown = false;
    baseOpenScan.call(this);
    // Multi-scan (2026-12-03) : le mode choisi est gardé d'une ouverture à l'autre ; la page en cours repart à zéro.
    if (!was) this.setState({ scanPhase: 'idle', scanCands: [], scanPid: null, scanEv: null, scanMsg: '', scanMode: 'card', scanAdded: 0, scanCard: false, msPhase: null, msCells: [], msEdit: null });
    // Multi-scan réservé au DropiPass : sans lui, le scan rouvre toujours sur « 1 carte ».
    if (!was && this.st().scanMulti && !this.dpOpen()) this.setState({ scanMulti: false });
  };
  // Recherche à la main (2026-11-29, porteur : plus de page de recherche du Marché, qui montrait des articles au
  // hasard ; « Rechercher une carte à la main » de l'aide et « Rechercher une carte » quand la caméra est refusée) : la
  // page « Toutes les séries », en haut, avec toutes les séries de l'app, pour choisir l'extension puis la carte ;
  // recherche vidée (sa barre reste en haut de la page pour taper un nom).
  // Transition (2026-11-29, porteur : « plus satisfaisante, moins brusque ») : l'aide redescend d'abord (sheet.js,
  // data-sheet-close), puis « Toutes les séries » arrive de la droite par-dessus le scan, qui recule en s'assombrissant
  // avec l'image de la caméra figée (nav.js, navTabSlide), comme les autres pages de l'app.
  scanProto.scanSearch = function () {
    this.navTabSlide('collection', { hq: '', hqn: 0, scanSheet: false, scanHelp: false, hi: null });
  };

  const SCAN_OFF = { modeCard: false, modeSealed: false, picking: false, cands: [], sealedRows: [] };
  scanProto.vScan = function (x) {
    const s = x.s;
    if (s.screen !== 'scan') return SCAN_OFF;
    // Onglet Scellé retiré du scan (2026-11-08, porteur) : à sa place, le nombre de scans encore disponibles aujourd'hui.
    const sealed = false, ph = s.scanPhase, panel = SCAN_PANELS[ph], live = ph === 'live';
    const on = 'var(--pkm-accent)', onFg = 'var(--pkm-on-accent)', off = 'transparent', offFg = 'var(--pkm-t2)';
    const clickInput = id => () => { const el = document.getElementById(id); if (el) { el.value = ''; el.click(); } };
    const quota = this.scanQuota();
    const status = !sealed && !panel && quota.left <= 0 ? quota.over : ph === 'idle' ? 'Ouverture de la caméra…'
      : ph === 'loading' ? 'Préparation de la lecture… ' + (s.scanProg || 0) + ' % (une seule fois)'
        : ph === 'photo' ? 'Lecture de la photo…'
          : panel ? s.scanMsg || ''
            : s.scanMsg || (s.scanMulti ? (s.msPhase === 'run' ? 'Analyse de la page…' : '') : live && !s.scanCard ? 'En attente d’une carte…' : 'Lecture en cours…');
    const n = s.scanAdded || 0, ev = s.scanEv || {};
    const r = {
      close: () => this.pop(),
      modeCard: !sealed, modeSealed: sealed,
      cardBg: sealed ? off : on, cardFg: sealed ? offFg : onFg, sealedBg: sealed ? on : off, sealedFg: sealed ? onFg : offFg,
      toCard: () => this.setState({ scanMode: 'card', scanPhase: SCAN_PANELS[ph] ? ph : 'idle', scanCands: [], scanPid: null, scanSheet: false }),
      // Bulle du haut (2026-11-08, porteur) : seulement « 5 scans disponibles » avec le logo du scan ; rien avec Premium
      // (scans illimités) ni pendant la recherche du scellé.
      showLeft: !sealed && quota.left !== Infinity, noLeft: sealed || quota.left === Infinity,
      leftText: Math.max(0, quota.left) + (quota.left > 1 ? ' scans disponibles' : ' scan disponible'),
      leftAria: quota.text,
      hasBonus: quota.left !== Infinity && (Number(s.scanBonus) || 0) > 0, bonusText: '+' + (Number(s.scanBonus) || 0),
      bonusAria: (Number(s.scanBonus) || 0) + ' scans bonus' + (quota.left > 0 ? ', à utiliser quand tes scans du jour seront finis' : ' : touche pour ajouter 20 scans'),
      bonusCls: 'pkm-scan-bonus' + (quota.left <= 0 && (Number(s.scanBonus) || 0) >= 20 ? ' pkm-scan-bonus-go' : ''), bonusUse: () => this.scanBonusUse(),
      hasTorch: !sealed && SCAN.hasTorch && !panel, noTorch: (sealed || !SCAN.hasTorch || !!panel) && !(quota.left !== Infinity && (Number(s.scanBonus) || 0) > 0), // place libre rendue à la bulle quand le compteur bonus est là (2026-11-13)
      torchOn: !!s.scanTorch, torchLabel: s.scanTorch ? 'Éteindre la lampe' : 'Allumer la lampe',
      torchBg: s.scanTorch ? 'var(--pkm-accent)' : 'rgba(var(--pkm-ink-rgb), 0.66)', torchFg: s.scanTorch ? 'var(--pkm-on-accent)' : 'var(--pkm-white)',
      torch: () => SCAN.setTorch(this, !SCAN.torchWant),
      showFrame: !panel, showCardFrame: !panel && !s.scanMulti, showMsFrame: !panel && !!s.scanMulti, hasPanel: !!panel, panelTitle: panel ? panel[0] : '', panelText: panel ? panel[1] + (sealed ? '' : ' ' + (quota.left > 0 ? quota.text.charAt(0).toUpperCase() + quota.text.slice(1) + '.' : quota.over)) : '', panelRetry: !!(panel && panel[2]),
      retryCam: () => this.setState({ scanPhase: 'idle', scanMsg: '' }),
      hint: quota.left > 0 ? 'Place la carte dans le cadre, bien à plat' : 'Plus de scan aujourd’hui',
      // Trait de lecture seulement quand une carte est devant la caméra (2026-11-29, porteur).
      reading: !s.scanMulti && ((live && !!s.scanCard) || ph === 'photo'),
      status: status, hasStatus: (!panel && !(s.scanMulti && !s.msPhase && !s.scanMsg)) || !!s.scanMsg, dot: panel ? 'var(--pkm-orange)' : live && s.scanCard ? 'var(--pkm-green)' : 'var(--pkm-t3)',
      hasCount: !s.scanMulti, count: s.scanMulti ? '' : n > 0 ? n + (n > 1 ? ' articles ajoutés depuis l’ouverture' : ' article ajouté depuis l’ouverture') : 'Lecture sur ton téléphone : aucune image n’est envoyée',
      // Aide (2026-11-08, porteur) : à la place de la loupe, 4 astuces illustrées ; la recherche reste dans l'aide.
      help: !!s.scanHelp, helpOpen: () => this.setState({ scanHelp: true }), helpClose: () => this.setState({ scanHelp: false }),
      helpSearch: () => this.scanSearch(),
      takePhoto: clickInput('pkm-scan-photo'), importPhoto: clickInput('pkm-scan-file'),
      onFile: e => { const f = e && e.target && e.target.files && e.target.files[0]; if (s.scanMulti) this.msPhoto(f); else SCAN.photo(this, f); },
      search: () => this.scanSearch(),
      // Propositions.
      picking: ph === 'pick' && !!s.scanAsk && !s.scanSheet && (s.scanCands || []).length > 0, cands: [],
      evText: [ev.num ? 'n° ' + ev.num : '', ev.name ? '« ' + ev.name + ' »' : ''].filter(Boolean).length
        ? 'Lu sur la carte : ' + [ev.num ? 'n° ' + ev.num : '', ev.name ? '« ' + ev.name + ' »' : ''].filter(Boolean).join(' · ')
        : 'Touche la bonne carte pour l’ajouter.',
      // « Aucune de ces cartes » (2026-11-29, porteur) : retour à la caméra, ces 3 cartes écartées quelques secondes
      // (avant : la recherche du Marché). Même geste que l'appui à côté des propositions.
      retry: () => {
        SCAN.resume(this, s.scanCands || [], 8000, 'Replace la carte dans le cadre, bien à plat, sans reflet');
      },
      // Onglet Scellé.
      sealedIntro: 'Les produits scellés n’ont pas encore de code-barres dans nos données : cherche le tien, il s’ajoute en deux appuis.',
      sq: s.scanQ, onSq: e => this.setState({ scanQ: e.target.value }), sealedRows: [], sealedCount: ''
    };
    if (r.picking) {
      r.cands = s.scanCands.map(id => TCG.item(id)).filter(Boolean).map((p, i) => {
        const k = this.cote(p), q = x.c.stock[p.id] ? x.c.stock[p.id].qty : 0;
        return {
          name: p.name, sub: [p.setName, p.numLabel].filter(Boolean).join(' · ') + (p.lang === 'EN' ? ' · EN' : ''),
          cote: k !== null && k !== undefined ? 'Cote ' + this.eur(k) : p.dup ? 'Cote à confirmer' : 'Pas encore de cote',
          img: p.img, fallback: p.fallback, best: i === 0, hasOwned: q > 0, owned: 'à toi ×' + q,
          bc: i === 0 ? 'var(--pkm-accent)' : 'var(--pkm-line-2)', bg: i === 0 ? 'rgba(var(--pkm-accent-rgb), 0.1)' : 'transparent',
          aria: p.name + ', ' + [p.setName, p.numLabel].filter(Boolean).join(', ') + (i === 0 ? ', le plus probable' : ''),
          pick: () => this.scanPick(p.id)
        };
      });
    }
    if (sealed) {
      const q = String(s.scanQ || '').trim(), list = SEALED.status !== 'ready' ? [] : q.length >= 2 ? SEALED.search(q) : SEALED.list();
      r.sealedCount = SEALED.status !== 'ready' ? 'Chargement des produits…' : q.length >= 2 ? list.length + (list.length > 1 ? ' produits' : ' produit') + ' pour « ' + q + ' »'
        : list.length + ' produits sortis en France · du plus récent au plus ancien';
      // Visuel : la photo officielle, sinon le logo de l'extension, sinon la plaque dessinée (look, data-broken).
      r.sealedRows = list.slice(0, 40).map(p => {
        const k = this.cote(p), l = this.look(p);
        return { name: p.name, sub: p.sub, pic: l.hasPhoto ? l.photo : l.logo, fit: l.hasPhoto ? 'cover' : 'contain',
          cote: k !== null && k !== undefined ? this.eur(k) : '—', pick: () => this.scanPick(p.id) };
      });
    }
    return r;
  };
  // Fiche résultat : ce qui a été lu, et « Ce n'est pas le bon article ? » revient aux propositions.
  const baseScanSheet = scanProto.vScanResult;
  scanProto.vScanResult = function (x) {
    const r = baseScanSheet.call(this, x), s = x.s;
    r.find = this.vScanFind(s); r.srcset = r.srcset || ''; r.artKey = ''; r.artNote = ''; r.edOver = false; r.edSt = ''; r.ed = { show: false };
    if (!s.scanPid || this.scanTarget(s) !== s.scanPid) return r;
    const p = TCG.item(s.scanPid), ev = s.scanEv || {}, parts = [ev.num ? 'n° ' + ev.num : '', ev.name ? '« ' + ev.name + ' »' : ''].filter(Boolean);
    r.conf = p && p.type === 'sealed' ? 'Choisi dans la liste des produits scellés' : parts.length ? 'Lu sur la carte : ' + parts.join(' · ') + ' · vérifie le nom et le numéro' : s.scanEv ? 'Reconnue à son dessin · vérifie le nom et le numéro' : 'Choisie à la main';
    // Fiche refermée sans ajouter : retour à la caméra. Les propositions ne s'ouvrent que par « Pas la bonne carte ? ».
    r.close = () => SCAN.resume(this, [s.scanPid], 5000, 'Place la carte suivante dans le cadre');
    r.wrong = () => { this.setState({ scanFind: true, scanFq: '' }); setTimeout(() => { const i = document.getElementById('pkm-sfind-q'); if (i) i.focus(); }, 80); };
    // Valeur selon l'état et la langue choisis (2026-10-25) : cote Cardmarket × coefficient, comme dans la collection.
    const sf = s.sf || {}, raw = p ? this.rawVal(p, s.valuation) : 0, sealed = p && p.type === 'sealed', lang = sf.lang || 'FR', cond = copyCode(p, sf.cond);
    const coef = this.valOn() ? valCoef(edKey(p, lang, sf.ed), cond, raw, p && p.id) : 1, unit = raw ? cardVal(p, raw * coef) : 0, q = Math.max(1, sf.qty || 1);
    r.fallback = (p && p.fallback) || '';
    // Rareté avec son symbole, sur sa propre ligne (2027-01-01, porteur) : retirée du sous-titre.
    r.rar = svRarLine(p); if (r.rar.has) r.sub = String(p.sub || '').split(' · ').slice(1).join(' · ');
    // Visuel, numéro et cote dans la langue choisie (2027-01-01, porteur) ; FR, EN, JP avec leur drapeau.
    const la = SC_ART[lang] || 'fr', art = p && p.tcg && la !== 'fr' ? fiLangArt(this, p, la) : null, av = art && art.v, jl = lang === 'JP' && p && p.tcg ? fiJp(this, p.id) : null, jn = lang === 'JP' && p && p.tcg ? fiJnum(this, p) : '';
    r.srcset = (av ? av.srcset : p && p.srcset) || ''; if (av) { r.img = av.hi || av.img; r.fallback = av.back || av.fallback || r.fallback; }
    r.artKey = p ? p.id + ':' + (art || la === 'fr' ? la : '…') : ''; r.artNote = (art && art.note) || '';
    // Tampon « Édition 1 » (edition.js).
    const edV = p && p.tcg ? edView(this, p, lang, sf.ed, 63 / 88) : { over: false, st: '' };
    r.edOver = edV.over; r.edSt = edV.st; r.ed = p && p.tcg ? edBox(this, p, lang, sf.ed, n => this.setSF({ ed: n })) : { show: false };
    if (jn && p.numShort) r.sub = r.sub.replace(p.numShort, jn);
    if (r.langs) r.langs = COPY.langs.map(l => Object.assign({ label: l, flag: this.flag(l), on: lang === l, pick: () => this.scanLang(l) }, this.chip(lang === l)));
    if (s.scanLg && s.scanLg === lang && parts.length + 1 && p && p.tcg && s.scanEv) r.conf = 'Carte ' + { FR: 'française', EN: 'anglaise', JP: 'japonaise' }[lang] + ' reconnue · vérifie le nom et le numéro';
    // Cote écartée parce que TCGdex donne le même produit Cardmarket à plusieurs cartes (p.dup) : « à confirmer », pas
    // « pas encore de cote » (Cardmarket la cote, mais le prix lu peut être celui d'une autre carte ; 2026-11-11).
    r.big = raw ? this.eur(unit) : p && p.dup ? 'Cote à confirmer' : 'Pas encore de cote';
    r.bigSub = !raw ? (p && p.dup ? 'Même prix Cardmarket que d’autres cartes de l’extension : prix non compté' : 'Cardmarket ne la cote pas encore') : p && p.est && !TCG.coteEbay(p.id) ? 'Estimation · pas encore de prix du marché' : (sealed ? 'Moyenne sur le prix du marché' : Math.abs(coef - 1) < 1e-9 ? 'Moyenne sur le prix du marché en Near Mint' : 'Moyenne sur le prix du marché · ' + copyLabel(p, cond) + (lang === 'JP' || lang === 'EN' ? ', ' + lang : ''))
      + (q > 1 ? ' · ×' + q + ' = ' + this.eur(unit * q) : '');
    // Animation du prix (2026-11-30, porteur) : valeur d'un exemplaire et carte, lues par SCAN.cash après l'affichage.
    if (raw && lang !== 'FR' && !sealed) {
      const est = lang === 'JP' ? !(jl && jl.prices && jl.prices[p.id]) : !valUs(p.id);
      if (lang === 'JP' && !jl) r.big = 'Chargement…';
      r.bigSub = (est ? 'Estimation' : 'Cote') + ' de la version ' + (lang === 'JP' ? 'japonaise' : 'anglaise') + (cond !== 'NM' ? ' · ' + copyLabel(p, cond) : ' en Near Mint') + (q > 1 ? ' · ×' + q + ' = ' + this.eur(unit * q) : '');
    }
    if (raw && p.tcg && (sf.ed === 0 || sf.ed === 1)) r.bigSub = edNote(p, lang, sf.ed) + (cond !== 'NM' ? ' · ' + copyLabel(p, cond) : '') + (q > 1 ? ' · ×' + q + ' = ' + this.eur(unit * q) : '');
    r.bigNum = raw && !(lang === 'JP' && p.tcg && !jl) ? Math.round(unit * 100) / 100 : 0;
    r.bigKey = s.scanPid || '';
    // Première image de la fiche : 0 € (SCAN.cash fait monter le prix juste après, sans éclair de la valeur finale).
    if (raw && s.scanPid !== SCAN.cashK && !cashStill()) r.big = this.eur(0);
    // Autre rendu pendant la montée (langue lue) : le montant du moment, sans éclair de la valeur finale.
    else if (raw && SCAN.cashRun && SCAN.cashV === r.bigNum && SCAN.cashShown < SCAN.cashV) r.big = this.eur(coteRound(SCAN.cashShown));
    // Annonces eBay de la carte reconnue (2026-12-17, porteur : « en dessous, avant d'ajouter une carte, les annonces
    // eBay similaires ») : même bloc que la fiche (EB.view, ebay.js), jamais compté dans la cote.
    r.ebl = p && typeof EB !== 'undefined' ? EB.view(this, p, sealed, true, la, jn) : { show: false, items: [] };
    r.saveLabel = q > 1 ? 'Ajouter ' + q + ' exemplaires à ma collection' : 'Ajouter à ma collection';
    return r;
  };
  // Après l'ajout : retour à la caméra pour la carte suivante ; la même carte n'est pas reproposée tout de suite.
  const baseSaveScan = scanProto.saveScan;
  scanProto.saveScan = function () {
    const s = this.st(), pid = s.scanPid && this.scanTarget(s) === s.scanPid ? s.scanPid : null;
    this.__binderBlocked = false;
    baseSaveScan.call(this);
    if (!pid || this.__binderBlocked) return;
    SCAN.cool.set(pid, Date.now() + 8000);
    if (SCAN.wrongId) { SCAN.cool.set(SCAN.wrongId, Date.now() + 8000); SCAN.wrongId = null; }
    SCAN.lg = null;
    SCAN.pauseUntil = Date.now() + SCAN.PAUSE_MS; SCAN.unhold(); SCAN.visFrames = []; SCAN.lastVis = null;
    SCAN.coolMsg = 'Carte ajoutée : place la suivante dans le cadre';
    SCAN.frames = []; SCAN.ev = {}; SCAN.since = Date.now();
    this.setState({ scanPid: null, scanCands: [], scanEv: null, scanMsg: '', scanAdded: (s.scanAdded || 0) + 1,
      scanPhase: s.scanMode === 'sealed' ? s.scanPhase : SCAN_PANELS[SCAN.back] ? SCAN.back : 'live' });
  };
  // Prix qui monte (2026-11-30, porteur : « une animation avec le prix de la carte qui monte et qui arrive au prix du
  // marché avec un son d'argent en fond, pour vraiment donner l'impression que chaque carte vaut de l'argent »). Fiche
  // d'une carte reconnue : la valeur part de 0 € et monte jusqu'à la valeur Cardmarket (vite, puis de plus en plus
  // lentement), en or ; pièces qui tintent pendant la montée et tiroir-caisse à l'arrivée (sfx.js, sfxCash) ; à
  // l'arrivée, la valeur grossit, s'illumine et des pièces « € » jaillissent, petite vibration. Durée selon la valeur
  // (1,2 s pour quelques euros, 2,4 s au plus). Nouvel état ou langue : la valeur glisse vers la nouvelle en 0,45 s, sans
  // son. Mouvement réduit : valeur tout de suite, son seul. Rien pour une carte sans cote.
  const cashStill = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('pkm-calm'); } catch (e) { return true; } };
  SCAN.cashBurst = function (box) {
    const n = 12;
    for (let i = 0; i < n; i++) {
      const c = document.createElement('span'), a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.27 + (((i * 7919) % 13) / 13 - 0.5) * 0.2;
      const d = 62 + ((i * 104729) % 40);
      c.className = 'pkm-cash-coin'; c.setAttribute('aria-hidden', 'true'); c.textContent = '€';
      c.style.setProperty('--dx', Math.round(Math.cos(a) * d * 1.5) + 'px');
      c.style.setProperty('--dy', Math.round(Math.sin(a) * d) + 'px');
      c.style.setProperty('--r', Math.round((((i * 31) % 17) - 8) * 22) + 'deg');
      c.style.animationDelay = (i % 4) * 30 + 'ms';
      box.appendChild(c);
      setTimeout(() => c.remove(), 1300);
    }
  };
  SCAN.cash = function (inst) {
    const el = document.querySelector('.pkm-scan-val');
    if (!el) { SCAN.cashK = ''; SCAN.cashRun = null; return; }
    const k = el.getAttribute('data-k') || '', v = Number(el.getAttribute('data-v')) || 0;
    if (k === SCAN.cashK && v === SCAN.cashV) return;
    const first = k !== SCAN.cashK, from = first ? 0 : SCAN.cashShown || 0;
    SCAN.cashK = k; SCAN.cashV = v;
    if (!k || v <= 0) { SCAN.cashRun = null; SCAN.cashShown = 0; return; }
    const box = el.closest('.pkm-scan-valbox') || el.parentElement, final = inst.eur(v);
    const run = SCAN.cashRun = {};
    if (cashStill()) { SCAN.cashShown = v; if (first && inst.sfxCash) inst.sfxCash(v, 0.3, 0); return; }
    const D = first ? Math.min(2.4, 1.2 + Math.log10(1 + v) * 0.4) * 1000 : 450, wait = first ? 260 : 0;
    if (first) {
      el.textContent = inst.eur(0); SCAN.cashShown = 0;
      box.classList.remove('pkm-scan-paid'); box.classList.add('pkm-scan-counting');
      if (inst.sfxCash) inst.sfxCash(v, D / 1000, wait / 1000);
    }
    const go = () => {
      const t0 = performance.now();
      const step = t => {
        if (SCAN.cashRun !== run) return;
        const e = document.querySelector('.pkm-scan-val');
        if (!e) return;
        const x = Math.min(1, (t - t0) / D), y = 1 - Math.pow(1 - x, first ? 3.2 : 2), n = from + (v - from) * y;
        SCAN.cashShown = n;
        if (x < 1) { e.textContent = inst.eur(coteRound(n)); requestAnimationFrame(step); return; }
        e.textContent = final;
        if (!first) return;
        const b = e.closest('.pkm-scan-valbox') || box;
        b.classList.remove('pkm-scan-counting'); void b.offsetWidth; b.classList.add('pkm-scan-paid');
        SCAN.cashBurst(b);
        try { if (navigator.vibrate) navigator.vibrate([18, 40, 26]); } catch (err) { /* pas de vibreur */ }
        setTimeout(() => b.classList.remove('pkm-scan-paid'), 1600);
      };
      requestAnimationFrame(step);
    };
    if (wait) setTimeout(go, wait); else go();
  };
  const baseScanRender = scanProto.renderVals;
  scanProto.renderVals = function () {
    const r = baseScanRender.call(this);
    setTimeout(() => { SCAN.sync(this); SCAN.cash(this); }, 0);
    return r;
  };
