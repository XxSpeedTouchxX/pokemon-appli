  // ——— Multi-scan : une page de classeur d'un seul coup (2026-12-03, porteur : « un mode multi scan que l'utilisateur
  // pourra cocher en appuyant sur l'icône du scan ; il permettra de scanner d'un seul coup une page de classeur Pokémon,
  // par 9 ou par 12 […] il peut en avoir que 6, 12 est le maximum ; une fois scannés, qu'ils apparaissent quelque part
  // pour que l'utilisateur soit ok ; s'il y a une erreur il pourra le modifier manuellement ; mets vraiment l'accent sur
  // le scan ») ———
  // - Grille à l'écran de la forme d'une page (3 × 3 ou 4 × 3 pochettes, 2026-12-03 : 4 colonnes et 3 lignes pour 12, porteur) ; on cale les cartes du classeur dedans et on
  //   appuie sur « Scanner la page ». Caméra demandée en 4K dans ce mode (chaque carte garde assez de pixels).
  // - 3 images de la caméra prises de suite (≈ 0,3 s) ; chaque case est découpée avec une marge, puis passe par le même
  //   chemin que le scan d'une carte (SCAN.look : bords de la carte dans sa pochette, redressement, reflets de la
  //   pochette retirés, empreinte du dessin sur 7 cadrages) sur les 3 images. Dessin sans ambiguïté sur les 3 images
  //   (ScanCore.visSure, mêmes seuils sûrs que le scan) : carte trouvée. Sinon, lecture du nom et du numéro (ScanOcr,
  //   lecture fine) et rapprochement (ScanCore.match, ScanCore.decide), comme une photo importée. Case sans carte
  //   (ScanCore.present) : vide. Réimpressions des 30 ans et leur carte d'origine : jamais choisies seules.
  // - Écran « Ta page » : les cartes dans l'ordre de la page, « Sûre » (vert), « À vérifier » (orange, meilleure
  //   proposition déjà choisie), « Vide » ; un appui ouvre les autres propositions, une recherche par nom ou numéro,
  //   « Vider cette case ». État commun à la page (Near Mint par défaut), langue de chaque carte. « Ajouter les N cartes
  //   à ma collection » : un exemplaire par case, à la cote du jour, avec l'animation d'ajout au classeur.
  // - Un scan compté par carte trouvée (scans du jour du grade ; illimité avec le DropiPass) ; une case de trop reste
  //   « Plus de scan aujourd'hui ». Classeur plein au grade : l'ajout s'arrête et la fenêtre « Accès verrouillé » s'ouvre.
  // Rien n'est envoyé : tout se lit sur le téléphone, comme le scan d'une carte.
  const MSCAN = {
    // Disposition de la page : [colonnes, lignes]. G : écart entre deux cartes voisines (mm), M : marge de découpe
    // autour d'une case (fraction de la carte), N : images prises par page, GAP : pause entre deux images (ms).
    L: { 9: [3, 3], 12: [4, 3] }, G: 5, M: 0.1, FLAT: 6, ZOOM: 1.8, N: 3, GAP: 140, OCR_MS: 6000, cv: {}, gen: 0
  };
  // Rapport largeur / hauteur de la grille (les cartes et leurs écarts, sans le bord de la page).
  MSCAN.aspect = n => { const l = MSCAN.L[n] || MSCAN.L[9], G = MSCAN.G; return (l[0] * 63 + (l[0] - 1) * G) / (l[1] * 88 + (l[1] - 1) * G); };
  // Rectangles des cartes dans la grille r (pixels), ligne par ligne, de gauche à droite.
  MSCAN.cells = function (r, n) {
    const l = MSCAN.L[n] || MSCAN.L[9], G = MSCAN.G, W = l[0] * 63 + (l[0] - 1) * G, H = l[1] * 88 + (l[1] - 1) * G, out = [];
    for (let y = 0; y < l[1]; y++) for (let x = 0; x < l[0]; x++)
      out.push({ sx: r.sx + r.sw * x * (63 + G) / W, sy: r.sy + r.sh * y * (88 + G) / H, sw: r.sw * 63 / W, sh: r.sh * 88 / H });
    return out;
  };
  // Une case découpée avec sa marge dans un canevas à part (k : image), carte de 900 px de large au plus.
  MSCAN.crop = function (src, r, k) {
    const W = src.width || src.naturalWidth, H = src.height || src.naturalHeight, m = MSCAN.M;
    const x0 = Math.max(0, r.sx - r.sw * m), y0 = Math.max(0, r.sy - r.sh * m), x1 = Math.min(W, r.sx + r.sw * (1 + m)), y1 = Math.min(H, r.sy + r.sh * (1 + m));
    const q = Math.min(1, 900 / r.sw), c = MSCAN.cv[k] || (MSCAN.cv[k] = document.createElement('canvas'));
    c.width = Math.max(1, Math.round((x1 - x0) * q)); c.height = Math.max(1, Math.round((y1 - y0) * q));
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
    return { canvas: c, rect: { sx: (r.sx - x0) * q, sy: (r.sy - y0) * q, sw: r.sw * q, sh: r.sh * q } };
  };
  // Relief du centre de la case (0 à 255) : écart moyen entre pixels voisins, sur une copie de 40 × 56. Une carte
  // (dessin, texte, cadre) en a beaucoup ; une pochette vide (fond de la page, voile et reflets doux du plastique)
  // presque pas. r : rectangle attendu de la carte dans c.
  MSCAN.relief = function (c, r) {
    const t = MSCAN.cv.rel || (MSCAN.cv.rel = document.createElement('canvas')), w = 40, h = 56;
    t.width = w; t.height = h;
    const g = t.getContext('2d', { willReadFrequently: true });
    g.drawImage(c, r.sx + r.sw * 0.18, r.sy + r.sh * 0.15, r.sw * 0.64, r.sh * 0.7, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, y = new Float32Array(w * h);
    for (let i = 0, j = 0; i < w * h; i++, j += 4) y[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
    let s = 0, n = 0;
    for (let yy = 0; yy < h - 1; yy++) for (let x = 0; x < w - 1; x++) { const i = yy * w + x; s += Math.abs(y[i] - y[i + 1]) + Math.abs(y[i] - y[i + w]); n += 2; }
    return s / n;
  };
  // Une case : { state: 'sure' | 'check' | 'empty', id, cands, how } à partir des images de la page (frames :
  // [{ canvas, rect }], la même case dans chacune).
  MSCAN.cellIn = function (frames, rs) {
    const ok = id => !!(id && TCG.item(id));
    const uniq = list => { const o = []; list.forEach(x => { if (ok(x) && o.indexOf(x) < 0) o.push(x); }); return o; };
    const looks = [];
    let rel = 0;
    frames.forEach((f, k) => {
      try {
        const c = MSCAN.crop(f.canvas, rs[k], 'c' + k);
        if (!k) rel = MSCAN.lastRel = MSCAN.relief(c.canvas, c.rect);
        const l = SCAN.look(c.canvas, c.rect, 'MS' + k); looks.push(l);
      } catch (e) { /* image suivante */ }
    });
    const pres = looks.filter(l => ScanCore.present(l));
    // Pochette vide : centre sans relief (banc d'essai : cartes ≥ 9,6, pochettes vides ≤ 4,2, même sous un reflet),
    // sauf dessin très proche d'une carte du catalogue (une Énergie de base, presque unie, reste une carte). Un dessin
    // « assez proche » (≤ 28) ne suffit pas : une pochette vide et unie ressemble de loin aux cartes au dessin uni.
    const near = looks.some(l => l.vis && l.vis[0] && l.vis[0].d <= 16);
    if (!pres.length || (!near && rel < MSCAN.FLAT)) return Promise.resolve({ state: 'empty', id: null, cands: [], rel: rel });
    const vf = looks.map(l => l.vis || []), best = new Map();
    vf.forEach(v => v.forEach(x => { const o = best.get(x.id); if (!o || x.d < o.d) best.set(x.id, x); }));
    const vis = Array.from(best.values()).sort((a, b) => a.d - b.d), visIds = vis.map(v => v.id);
    // Carte la plus nette (dessin le plus proche) : sa lecture du texte et son bord servent pour la case.
    const look = pres.slice().sort((a, b) => ((a.vis && a.vis[0]) ? a.vis[0].d : 99) - ((b.vis && b.vis[0]) ? b.vis[0].d : 99))[0];
    const twin = (id, ids) => {
      let b = null;
      try { b = ScanPrint.border(look.src, look.rect); } catch (e) { /* bord inconnu */ }
      const t = ScanCore.twinOrder([id].concat(ids.filter(x => x !== id)), SCAN_TWIN, b);
      return { state: 'check', id: t.ids[0], cands: uniq(t.ids.concat(ids)).slice(0, 5), how: 'twin', d: vis[0] ? vis[0].d : null };
    };
    const sure = ScanCore.visSure(vf.filter(v => v.length)) || ScanCore.visSure([vis]);
    if (sure) return Promise.resolve(SCAN_TWIN.has(sure) ? twin(sure, visIds) : { state: 'sure', id: sure, cands: uniq([sure].concat(visIds)).slice(0, 5), how: 'vis', d: vis[0] ? vis[0].d : null });
    const fallback = () => { const ids = uniq(visIds).slice(0, 5); return { state: 'check', id: ids[0] || null, cands: ids, how: 'vis', d: vis[0] ? vis[0].d : null }; };
    if (!SCAN.idx || !look) return Promise.resolve(fallback());
    const ocr = ScanOcr.start().then(() => ScanOcr.read(look.src, look.rect, { fine: true, zoom: Math.max(1, Math.min(MSCAN.ZOOM, 420 / Math.max(1, look.rect.sw))) })).then(read => {
      read.vis = vis; read.prints = look.prints;
      MSCAN.lastRead = read.num + ' | ' + read.name;
      let m = ScanCore.match(SCAN.idx, read, vis), all = vis;
      if (read.prints && SCAN.pidx && m.cands.length) {
        const known = new Set(visIds), more = ScanPrint.distTo(SCAN.pidx, read.prints, m.cands.map(c => c.id).filter(id => !known.has(id)));
        if (more.length) { all = vis.concat(more); m = ScanCore.match(SCAN.idx, read, all); }
      }
      const ids = uniq(m.cands.map(c => c.id).concat(visIds)), dist = new Map(all.map(v => [v.id, v.d])), top = m.cands[0] && m.cands[0].id;
      if (!ids.length) return { state: 'check', id: null, cands: [], how: 'none', ev: m.ev };
      if (top && SCAN_TWIN.has(top)) return Object.assign(twin(top, ids), { ev: m.ev });
      // Même dessin qu'une autre carte (réimpression, promo) : le texte doit trancher, sinon à vérifier.
      const twinArt = top && dist.has(top) && all.some(v => v.id !== top && v.d <= dist.get(top) + 2);
      const auto = top && !twinArt && ScanCore.decide([m.cands]).state === 'auto';
      return { state: auto ? 'sure' : 'check', id: ids[0], cands: ids.slice(0, 5), how: auto ? 'text' : 'mix', ev: m.ev, d: dist.has(ids[0]) ? dist.get(ids[0]) : null };
    });
    const late = new Promise(r => setTimeout(() => r(fallback()), MSCAN.OCR_MS));
    return Promise.race([ocr, late]).catch(() => fallback());
  };
  // Relief de la case gardé avec son résultat (banc d'essai, réglage du seuil des pochettes vides).
  MSCAN.cell = function (frames, rs) { MSCAN.lastRel = 0; MSCAN.lastRead = ''; return MSCAN.cellIn(frames, rs).then(r => Object.assign(r, { rel: Math.round(MSCAN.lastRel * 10) / 10, read: MSCAN.lastRead })); };
  // Grille recalée sur les vraies cartes (page de travers, grille mal calée à l'écran, pochettes un peu décalées) : les
  // bords de chaque carte sont cherchés autour de sa case (ScanPrint.locate) ; une carte trouvée à une taille et à une
  // place plausibles (taille à ±22 %, centre à moins de 30 % de la carte) donne sa case exacte ; les autres cases suivent
  // le décalage et l'échelle médians des cartes trouvées. Banc d'essai (page inclinée de 2°, grille décalée de 3,5 %) :
  // voir bench-multiscan.mjs.
  MSCAN.register = function (f, n) {
    const exp = MSCAN.cells(f.rect, n), hits = exp.map(r => {
      try {
        const l = ScanPrint.locate(f.canvas, r);
        if (!l || !l.found) return null;
        const k = l.sw / r.sw, kh = l.sh / r.sh, dx = (l.sx + l.sw / 2 - r.sx - r.sw / 2) / r.sw, dy = (l.sy + l.sh / 2 - r.sy - r.sh / 2) / r.sh;
        return k > 0.78 && k < 1.22 && kh > 0.78 && kh < 1.22 && Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3 ? { k: (k + kh) / 2, dx: dx, dy: dy } : null;
      } catch (e) { return null; }
    });
    const ok = hits.filter(Boolean), med = (a, d) => { if (!a.length) return d; const b = a.slice().sort((x, y) => x - y); return b[(b.length - 1) >> 1]; };
    const k = med(ok.map(h => h.k), 1), dx = med(ok.map(h => h.dx), 0), dy = med(ok.map(h => h.dy), 0);
    return exp.map((r, i) => {
      const h = hits[i], kk = h ? h.k : k, cx = r.sx + r.sw * (0.5 + (h ? h.dx : dx)), cy = r.sy + r.sh * (0.5 + (h ? h.dy : dy));
      return { sx: cx - r.sw * kk / 2, sy: cy - r.sh * kk / 2, sw: r.sw * kk, sh: r.sh * kk };
    });
  };
  // Toute une page : images (frames : [{ canvas, rect }], rect = la grille dans l'image), disposition (9 ou 12),
  // each(i, résultat) après chaque case. Une case à la fois (la lecture du texte réutilise les canevas de SCAN.look).
  // Cases recalées sur la 1re image, gardées pour les suivantes (même cadrage, à quelques pixels près).
  MSCAN.analyse = function (frames, n, each) {
    let reg = null;
    try { reg = MSCAN.register(frames[0], n); } catch (e) { reg = null; }
    const per = frames.map(f => (reg && f.rect === frames[0].rect ? reg : MSCAN.cells(f.rect, n))), count = per[0].length, out = [];
    const next = i => {
      if (i >= count) return Promise.resolve(out);
      return MSCAN.cell(frames, per.map(c => c[i])).then(r => {
        out.push(r);
        if (each) each(i, r);
        return new Promise(res => setTimeout(res, 0)).then(() => next(i + 1));
      });
    };
    return next(0);
  };
  // Images de la grille prises sur la vidéo (marge de 4 % autour), en pleine définition.
  MSCAN.grab = function (k) {
    const v = SCAN.video, cam = document.getElementById('pkm-scan-cam'), fr = document.getElementById('pkm-ms-frame');
    if (!v || !cam || !fr || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return null;
    const a = cam.getBoundingClientRect(), b = fr.getBoundingClientRect();
    const m = ScanCore.coverMap({ w: a.width, h: a.height }, { w: v.videoWidth, h: v.videoHeight }, { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height });
    if (m.sw < 60 || m.sh < 60) return null;
    const x0 = Math.max(0, m.sx - m.sw * 0.04), y0 = Math.max(0, m.sy - m.sh * 0.04), x1 = Math.min(v.videoWidth, m.sx + m.sw * 1.04), y1 = Math.min(v.videoHeight, m.sy + m.sh * 1.04);
    const c = MSCAN.cv['g' + k] || (MSCAN.cv['g' + k] = document.createElement('canvas'));
    c.width = Math.round(x1 - x0); c.height = Math.round(y1 - y0);
    c.getContext('2d', { willReadFrequently: true }).drawImage(v, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
    return { canvas: c, rect: { sx: m.sx - x0, sy: m.sy - y0, sw: m.sw, sh: m.sh } };
  };
  // Aperçu figé de la grille (petite image) pendant l'analyse.
  MSCAN.still = function (f) {
    try {
      const q = Math.min(1, 520 / f.rect.sw), c = document.createElement('canvas');
      c.width = Math.round(f.rect.sw * q); c.height = Math.round(f.rect.sh * q);
      c.getContext('2d').drawImage(f.canvas, f.rect.sx, f.rect.sy, f.rect.sw, f.rect.sh, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.8);
    } catch (e) { return ''; }
  };
  try { if (/[?&]debug\b/.test(location.search) && window.__pkmScan) window.__pkmScan.MSCAN = MSCAN; } catch (e) { /* adresse sans paramètres */ }

  const msProto = Component.prototype;
  const msN = s => (s.msLayout === 12 ? 12 : 9);
  const msSleep = ms => new Promise(r => setTimeout(r, ms));
  // Mode choisi : la caméra repart (4K demandée en multi-scan, 1080p pour une carte).
  msProto.msSetMode = function (on) {
    const s = this.st();
    // Réservé au DropiPass (2027-01-01, porteur) : la même fenêtre « Accès verrouillé » que les autres avantages.
    if (on && !this.dpOpen()) { this.dpLock('ms'); return; }
    if (!!s.scanMulti === !!on) return;
    MSCAN.gen++;
    this.setState({ scanMulti: !!on, msPhase: null, msCells: [], msEdit: null, scanMsg: '', scanCands: [], scanPid: null, scanSheet: false });
    if (SCAN.stream || SCAN.starting) { SCAN.stopCam(); setTimeout(() => SCAN.sync(this), 0); }
  };
  msProto.msSetLayout = function (n) { if (!this.st().msPhase) this.setState({ msLayout: n === 12 ? 12 : 9 }); };
  // Cellules de départ (avant l'analyse) : toutes « en attente ».
  const msBlank = n => Array.from({ length: n }, () => ({ state: 'wait' }));
  // Une page analysée : cases remplies une à une, puis l'écran « Ta page ».
  msProto.msRun = function (frames, still) {
    const n = msN(this.st()), gen = ++MSCAN.gen;
    this.setState({ msPhase: 'run', msCells: msBlank(n), msStill: still || '', msEdit: null, scanMsg: 'Analyse de la page…' });
    const t0 = Date.now();
    return Promise.all([SCAN.catalog().catch(() => null), SCAN.prints(), ScanOcr.start().catch(() => null)]).then(([, idx]) => {
      if (gen !== MSCAN.gen) return null;
      if (!idx) throw new Error('empreintes');
      const cells = msBlank(n);
      return MSCAN.analyse(frames, n, (i, r) => {
        if (gen !== MSCAN.gen) return;
        cells[i] = r;
        this.setState({ msCells: cells.slice(), scanMsg: 'Carte ' + Math.min(n, i + 2) + ' sur ' + n + '…' });
      });
    }).then(res => {
      if (!res || gen !== MSCAN.gen) return;
      // Scans du jour : une page = un seul scan (2027-01-01, porteur ; un par carte trouvée avant). Page vide : aucun.
      let used = 0;
      const cells = res.map(r => {
        if (r.state === 'empty' || (!r.id && !(r.cands || []).length)) return Object.assign({ lang: null }, r);
        used = 1;
        const p = TCG.item(r.id);
        return Object.assign({}, r, { lang: p && p.lang === 'EN' ? 'EN' : 'FR' });
      });
      const s = this.st(), today = realToday(), before = s.scanDay === today ? Number(s.scanN) || 0 : 0;
      const found = cells.filter(c => c.id).length;
      try { if (navigator.vibrate) navigator.vibrate(found ? [20, 40, 30] : 60); } catch (e) { /* pas de vibreur */ }
      this.setState({ msPhase: 'res', msCells: cells, msCond: 1, scanMsg: '', msMs: Date.now() - t0, scanDay: today, scanN: before + used });
    }).catch(() => { if (gen === MSCAN.gen) this.setState({ msPhase: null, msCells: [], scanMsg: 'La lecture n’a pas pu démarrer : vérifie ta connexion, puis réessaie' }); });
  };
  // « Scanner la page » : 3 images de la grille, puis l'analyse.
  msProto.msShoot = function () {
    const s = this.st();
    if (s.msPhase) return;
    if (!this.dpOpen()) { this.msSetMode(false); this.dpLock('ms'); return; }
    if (this.scanLockNeeded()) { this.scanLock(); return; }
    if (this.scanQuota().left <= 0 && !(this.premOn && this.premOn())) { this.setState({ scanMsg: this.scanQuota().over }); return; }
    const frames = [], gen = MSCAN.gen;
    const take = k => {
      if (gen !== MSCAN.gen) return null;
      const f = MSCAN.grab(k);
      if (!f) return Promise.reject(new Error('caméra'));
      frames.push(f);
      return k + 1 < MSCAN.N ? msSleep(MSCAN.GAP).then(() => take(k + 1)) : null;
    };
    try { if (navigator.vibrate) navigator.vibrate(25); } catch (e) { /* pas de vibreur */ }
    this.setState({ msFlash: Date.now() });
    Promise.resolve(take(0)).then(() => { if (frames.length && gen === MSCAN.gen) this.msRun(frames, MSCAN.still(frames[0])); })
      .catch(() => this.setState({ scanMsg: 'La caméra n’est pas prête : réessaie dans une seconde' }));
  };
  // Photo prise ou importée en multi-scan : la grille est la plus grande zone de la forme de la page au centre (94 %).
  msProto.msPhoto = function (file) {
    if (!file || this.st().msPhase) return;
    if (!this.dpOpen()) { this.msSetMode(false); this.dpLock('ms'); return; }
    const url = URL.createObjectURL(file), img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); this.setState({ scanMsg: 'Photo illisible : essaie une photo en JPEG' }); };
    img.onload = () => {
      const W = img.naturalWidth, H = img.naturalHeight, a = MSCAN.aspect(msN(this.st())), k = Math.min(W * 0.94 / a, H * 0.94);
      const c = document.createElement('canvas');
      c.width = W; c.height = H; c.getContext('2d').drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      const f = { canvas: c, rect: { sx: (W - k * a) / 2, sy: (H - k) / 2, sw: k * a, sh: k } };
      this.msRun([f], MSCAN.still(f));
    };
    img.src = url;
  };
  msProto.msRestart = function () { MSCAN.gen++; this.setState({ msPhase: null, msCells: [], msEdit: null, msQ: '', scanMsg: '' }); };
  // Case modifiée à la main.
  msProto.msPatch = function (i, patch) {
    const cells = (this.st().msCells || []).slice();
    if (!cells[i]) return;
    cells[i] = Object.assign({}, cells[i], patch);
    this.setState({ msCells: cells });
  };
  msProto.msChoose = function (i, id) {
    const p = TCG.item(id), c = (this.st().msCells || [])[i];
    if (!p || !c) return;
    this.msPatch(i, { id: id, state: 'ok', lang: p.lang === 'EN' ? 'EN' : (c.lang || 'FR'), cands: (c.cands || []).indexOf(id) >= 0 ? c.cands : [id].concat(c.cands || []).slice(0, 5) });
    this.setState({ msEdit: null, msQ: '' });
  };
  // « Ajouter les N cartes à ma collection » : un exemplaire par case, à la cote du jour, état choisi pour la page.
  msProto.msAdd = function () {
    const s0 = this.st(), cells = (s0.msCells || []).filter(c => c.id && TCG.item(c.id));
    if (!cells.length) return;
    const ids = cells.map(c => c.id), extra = (s0.extra || []).slice();
    ids.forEach(id => { if (extra.indexOf(id) < 0) extra.push(id); });
    if (extra.length !== (s0.extra || []).length) this.setState({ extra: extra });
    let st = this.st();
    const before = this.fiBinderVal(st, false), cond = COPY.conds.card[typeof s0.msCond === 'number' ? s0.msCond : 1][0];
    let added = 0, top = null, blocked = false;
    const done = [];
    for (const c of cells) {
      const p = TCG.item(c.id);
      this.__copy = { lang: c.lang || 'FR', cond: cond };
      let r;
      try { r = this.addRecord(st, p.id, 1, this.cote(p) || 0, 'Multi-scan', 'toi'); } finally { this.__copy = null; }
      if (r.blocked) { blocked = true; break; }
      st = Object.assign({}, st, { purchases: r.purchases, seq: st.seq + 1 });
      added++;
      done.push(p);
      if (!top || (this.cote(p) || 0) > (this.cote(top) || 0)) top = p;
    }
    if (!added) return;
    if (this._tt) { clearTimeout(this._tt); this._tt = null; }
    this.setState({ purchases: st.purchases, seq: st.seq, toast: null, edUndo: null, scanAdded: (s0.scanAdded || 0) + added, msPhase: null, msCells: [], msEdit: null, scanMsg: blocked ? 'Classeur plein : ' + added + ' carte' + (added > 1 ? 's ajoutées' : ' ajoutée') : '' });
    // Toutes les cartes ajoutées, en grille de la page, qui plongent dans le classeur (fiche.js, addFx « many »).
    this.addFx(top, before, this.fiBinderVal(this.st(), false), false, null, { items: done, cols: (MSCAN.L[msN(s0)] || MSCAN.L[9])[0] });
  };

  // Valeurs de l'écran (scan.js : vScan ; ici ms.*).
  const MS_OFF = { on: false, off: true, live: false, running: false, cells: [], tabs: [], layouts: [], res: false, edit: false, conds: [], ecands: [], efound: [], elangs: [], tiles: [] };
  msProto.vMulti = function (s) {
    if (s.screen !== 'scan') return MS_OFF;
    // DropiPass terminé, ou scan ouvert sans passer par son bouton : retour à « 1 carte ».
    if (s.scanMulti && !this.dpOpen()) queueMicrotask(() => { if (this.st().scanMulti) this.msSetMode(false); });
    const n = msN(s), on = !!s.scanMulti, ph = s.msPhase || null, cells = s.msCells && s.msCells.length ? s.msCells : msBlank(n);
    const L = MSCAN.L[n], cond = typeof s.msCond === 'number' ? s.msCond : 1, condCode = COPY.conds.card[cond][0];
    const eur = v => this.eur(v), val = c => { const p = c.id && TCG.item(c.id), k = p ? this.cote(p) : null; return k ? cardVal(p, k * valCoef(c.lang || 'FR', condCode, k, c.id)) : 0; };
    const r = {
      on: on, off: !(on && (!ph || ph === 'run')), setOne: () => this.msSetMode(false), setMulti: () => this.msSetMode(true),
      tabs: [{ label: '1 carte', on: !on, pick: () => this.msSetMode(false) }, { label: 'Multi-scan', on: on, lock: !this.dpOpen(), pick: () => this.msSetMode(true) }]
        .map(t => Object.assign(t, { cls: 'pkm-ms-tab' + (t.on ? ' pkm-ms-tab-on' : '') + (t.lock ? ' pkm-ms-tab-lock' : '') })),
      layouts: [9, 12].map(k => ({ label: k + ' cartes', sub: MSCAN.L[k][0] + ' × ' + MSCAN.L[k][1], on: n === k, cls: 'pkm-ms-lay' + (n === k ? ' pkm-ms-lay-on' : ''), pick: () => this.msSetLayout(k), aria: 'Page de ' + k + ' cartes (' + MSCAN.L[k][0] + ' colonnes, ' + MSCAN.L[k][1] + ' lignes)' })),
      live: on && !ph, running: ph === 'run', res: ph === 'res',
      // Grille un peu plus grande (2026-12-03, porteur : « agrandis un tout petit peu, c'est très petit ») : 9 cartes 44 → 50 % de
      // la hauteur, 12 cartes en 4 × 3 sur 94 % de la largeur.
      frameStyle: 'aspect-ratio: ' + MSCAN.aspect(n).toFixed(4) + '; height: min(' + (n === 12 ? 52 : 50) + 'dvh, ' + (n === 12 ? 600 : 580) + 'px, calc(94vw / ' + MSCAN.aspect(n).toFixed(4) + '))',
      gridStyle: 'grid-template-columns: repeat(' + L[0] + ', minmax(0, 1fr)); grid-template-rows: repeat(' + L[1] + ', minmax(0, 1fr)); column-gap: ' + (MSCAN.G / (L[0] * 63 + (L[0] - 1) * MSCAN.G) * 100).toFixed(2) + '%; row-gap: ' + (MSCAN.G / (L[1] * 88 + (L[1] - 1) * MSCAN.G) * 100).toFixed(2) + '%',
      still: ph === 'run' ? s.msStill || '' : '', hasStill: ph === 'run' && !!s.msStill,
      hint: 'Cale les ' + n + ' pochettes de la page dans la grille, bien à plat',
      shoot: () => this.msShoot(), shootLabel: 'Scanner la page de ' + n + ' cartes',
      cells: cells.map((c, i) => ({ cls: 'pkm-ms-cell pkm-ms-' + (ph === 'run' && c.state === 'wait' && cells.findIndex(x => x.state === 'wait') === i ? 'now' : c.state || 'wait'),
        aria: 'Case ' + (i + 1) + (c.state === 'sure' || c.state === 'ok' ? ' : carte trouvée' : c.state === 'check' ? ' : à vérifier' : c.state === 'empty' ? ' : vide' : '') })),
      edit: false, conds: [], ecands: [], efound: [], elangs: [], tiles: []
    };
    if (ph !== 'res') return r;
    // Écran « Ta page ».
    const filled = cells.filter(c => c.id), check = cells.filter(c => c.id && c.state === 'check').length, total = filled.reduce((a, c) => a + val(c), 0);
    r.title = filled.length ? (filled.length > 1 ? filled.length + ' cartes trouvées' : '1 carte trouvée') : 'Aucune carte trouvée';
    r.sub = (check ? check + (check > 1 ? ' cartes à vérifier, en orange : touche-les pour corriger' : ' carte à vérifier, en orange : touche-la pour corriger') : filled.length ? 'Touche une carte pour la changer' : 'Rapproche le téléphone et évite les reflets, puis réessaie')
      + (s.msMs ? ' · lu en ' + (s.msMs / 1000).toFixed(1).replace('.', ',') + ' s' : '');
    r.cols = 'grid-template-columns: repeat(' + L[0] + ', minmax(0, 1fr))';
    r.tiles = cells.map((c, i) => {
      const p = c.id && TCG.item(c.id), v = val(c);
      return { has: !!p, none: !p, img: p ? p.img : '', fallback: p ? p.fallback || '' : '', name: p ? p.name : c.state === 'empty' ? 'Vide' : 'Non reconnue',
        num: p ? (p.numShort || '') : '', set: p ? p.setName || '' : '', val: p ? (v ? eur(v) : 'Pas de cote') : '', lang: c.lang || 'FR',
        cls: 'pkm-ms-tile pkm-ms-t-' + (p ? (c.state === 'check' ? 'check' : 'ok') : c.state === 'empty' ? 'empty' : 'miss'),
        badge: p ? (c.state === 'check' ? 'À vérifier' : '✓') : '', hasBadge: !!p,
        aria: (p ? p.name + ' ' + (p.numShort || '') + ', ' + (c.state === 'check' ? 'à vérifier' : 'trouvée') : 'Case ' + (i + 1) + ' ' + (c.state === 'empty' ? 'vide' : 'sans carte')) + ' : touche pour modifier',
        open: () => this.setState({ msEdit: i, msQ: '' }) };
    });
    r.total = eur(total); r.hasTotal = filled.length > 0;
    r.conds = COPY.conds.card.map((k, i) => ({ label: k[1], code: k[0], on: i === cond, icon: 'img/conds/' + k[0].toLowerCase() + '.svg', cls: 'pkm-ms-cond' + (i === cond ? ' pkm-ms-cond-on' : ''), pick: () => this.setState({ msCond: i }) }));
    r.condName = COPY.conds.card[cond][1];
    r.canAdd = filled.length > 0; r.cantAdd = !filled.length;
    r.addLabel = filled.length > 1 ? 'Ajouter les ' + filled.length + ' cartes à ma collection' : filled.length ? 'Ajouter la carte à ma collection' : 'Aucune carte à ajouter';
    r.add = () => this.msAdd(); r.again = () => this.msRestart();
    // Case ouverte : propositions, recherche, langue, vider la case.
    const ei = typeof s.msEdit === 'number' ? s.msEdit : -1, ec = cells[ei];
    if (ec) {
      const q = String(s.msQ || '').trim(), item = id => { const p = TCG.item(id); if (!p) return null; const k = this.cote(p);
        return { id: id, name: p.name, sub: [p.setName, p.numShort ? 'n° ' + p.numShort : ''].filter(Boolean).join(' · ') + (p.lang === 'EN' ? ' · EN' : ''), img: p.img, fallback: p.fallback || '',
          cote: k ? eur(k) : 'Pas de cote', on: id === ec.id, cls: 'pkm-ms-cand' + (id === ec.id ? ' pkm-ms-cand-on' : ''), pick: () => this.msChoose(ei, id) }; };
      r.edit = true;
      r.etitle = 'Case ' + (ei + 1) + ' sur ' + cells.length;
      r.ecands = (ec.cands || []).map(item).filter(Boolean);
      r.hasCands = r.ecands.length > 0;
      r.q = s.msQ || ''; r.onQ = e => this.setState({ msQ: e.target.value });
      r.efound = q.length >= 2 ? (TCG.findIds ? TCG.findIds(q, 30) : []).map(item).filter(Boolean) : [];
      r.hasFound = r.efound.length > 0; r.noFound = q.length >= 2 && !r.efound.length;
      r.elangs = ['FR', 'EN', 'JP'].map(l => ({ label: l, on: (ec.lang || 'FR') === l, cls: 'pkm-ms-lang' + ((ec.lang || 'FR') === l ? ' pkm-ms-lang-on' : ''), pick: () => this.msPatch(ei, { lang: l }) }));
      r.hasId = !!ec.id;
      r.clear = () => { this.msPatch(ei, { id: null, state: 'empty' }); this.setState({ msEdit: null, msQ: '' }); };
      r.close = () => this.setState({ msEdit: null, msQ: '' });
    }
    return r;
  };
  const msBaseRender = msProto.renderVals;
  msProto.renderVals = function () {
    const r = msBaseRender.call(this);
    r.ms = this.vMulti(this.st());
    return r;
  };
