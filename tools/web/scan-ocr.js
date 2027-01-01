  // ——— Scan : lecture des bandes avec Tesseract.js, chargé à la première ouverture du scan ———
  // Tesseract.js 7 (Apache 2.0), son cœur WebAssembly et le modèle français « best_int » sont servis avec le site
  // (web/vendor/tesseract/7.0.0/, copiés par build.mjs depuis npm). La lecture se fait sur l'appareil : aucune image
  // n'est envoyée. Objectif 1,5 s (2026-10-25, porteur) : deux workers, l'un pour le numéro, l'autre pour le nom, qui
  // lisent en même temps ; chacun est « chauffé » par une première lecture à vide dès son démarrage.
  const ScanOcr = (function () {
    const DIR = 'vendor/tesseract/7.0.0/';
    // Test du SIMD de WebAssembly (le même que wasm-feature-detect) : cœur plus rapide s'il est pris en charge.
    const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
    // Réglages par bande : numéro (texte épars, chiffres, majuscules et « / »), nom (bloc de texte).
    const PARAMS = {
      num: { tessedit_pageseg_mode: '11', tessedit_char_whitelist: '0123456789/ABCDEFGHIJKLMNOPQRSTUVWXYZ', user_defined_dpi: '300', preserve_interword_spaces: '1' },
      name: { tessedit_pageseg_mode: '6', tessedit_char_whitelist: '', user_defined_dpi: '300', preserve_interword_spaces: '1' }
    };
    const st = { ready: null, worker: null, mode: null, simd: null, ready2: null, worker2: null, mode2: null };
    const url = f => new URL(DIR + f, document.baseURI).href;
    // Taille d'une source d'image (vidéo, image, canevas, ImageBitmap).
    const dims = src => ({ w: src.videoWidth || src.naturalWidth || src.width || 0, h: src.videoHeight || src.naturalHeight || src.height || 0 });
    const script = src => new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => ok();
      s.onerror = () => ko(new Error('Chargement impossible : ' + src));
      document.head.appendChild(s);
    });
    const simd = () => { try { return typeof WebAssembly === 'object' && WebAssembly.validate(SIMD); } catch (e) { return false; } };
    // Worker prêt (une seule fois ; nouvel essai possible après un échec). progress(étape, 0 à 1).
    const make = (logger, lg) => window.Tesseract.createWorker(lg || 'fra', 1, {
      workerPath: url('worker.min.js'),
      corePath: url(st.simd ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'),
      langPath: url('lang'), gzip: true, cachePath: 'dropicards-ocr-fra-7', logger: logger
    });
    // Première lecture à vide : le moteur compile et charge son modèle avant la vraie carte.
    const warm = w => { const c = document.createElement('canvas'); c.width = 64; c.height = 24; const g = c.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 64, 24); return w.recognize(c).then(() => w, () => w); };
    // progress : suivi du chargement, remplaçable (le moteur peut être lancé avant l'affichage de sa progression).
    function start(progress) {
      if (progress) st.onProg = progress;
      if (st.ready) return st.ready;
      if (st.simd === null) st.simd = simd();
      const logger = m => { if (st.onProg && m && typeof m.progress === 'number') st.onProg(m.status, m.progress); };
      st.ready = (window.Tesseract ? Promise.resolve() : script(url('tesseract.min.js')))
        .then(() => make(logger))
        .then(warm)
        .then(w => { st.worker = w; st.mode = null; second(); return w; })
        .catch(e => { st.ready = null; st.worker = null; throw e; });
      return st.ready;
    }
    // Second worker (le nom), démarré une fois le premier prêt ; s'il échoue (mémoire), tout passe par le premier.
    function second() {
      if (st.ready2) return st.ready2;
      st.ready2 = make(() => {}).then(warm).then(w => { st.worker2 = w; st.mode2 = null; setTimeout(() => { if (st.worker2) japan(); }, 1500); return w; }).catch(() => { st.ready2 = null; st.worker2 = null; return null; });
      return st.ready2;
    }
    // Bande d'une carte découpée dans src (vidéo, image, canevas) ; rect : la carte en pixels de src.
    // Agrandie (~36 px par caractère), préparée (ScanCore.prep), entourée de blanc pour Tesseract. La découpe reste
    // dans l'image (Safari ne dessine rien si le rectangle source déborde) ; le reste de la bande est blanc.
    function band(src, rect, kind, opts) {
      const o = opts || {}, b = ScanCore.bandRect(rect, kind), k = b.scale * (o.zoom || 1), pad = 12, d = dims(src);
      const w = Math.max(8, Math.round(b.w * k)), h = Math.max(8, Math.round(b.h * k));
      const x0 = Math.max(0, b.x), y0 = Math.max(0, b.y), x1 = Math.min(d.w, b.x + b.w), y1 = Math.min(d.h, b.y + b.h);
      const c = document.createElement('canvas');
      c.width = w + 2 * pad; c.height = h + 2 * pad;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#FFFFFF';
      g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      if (x1 - x0 >= 1 && y1 - y0 >= 1) g.drawImage(src, x0, y0, x1 - x0, y1 - y0, pad + (x0 - b.x) * k, pad + (y0 - b.y) * k, (x1 - x0) * k, (y1 - y0) * k);
      const p = ScanCore.prep(g.getImageData(pad, pad, w, h), { invert: o.invert });
      g.putImageData(new ImageData(p.data, w, h), pad, pad);
      return { canvas: c, inverted: p.inverted, dark: p.dark };
    }
    // two : lecture sur le second worker (le nom), s'il est prêt.
    async function recognize(kind, canvas, psm, two) {
      const use2 = two && st.worker2, w = use2 ? st.worker2 : st.worker, mode = kind + (psm || ''), key = use2 ? 'mode2' : 'mode';
      if (st[key] !== mode) { await w.setParameters(Object.assign({}, PARAMS[kind], psm ? { tessedit_pageseg_mode: psm } : {})); st[key] = mode; }
      const r = await w.recognize(canvas);
      return { text: (r.data && r.data.text) || '', conf: (r.data && r.data.confidence) || 0 };
    }
    // Lecteur japonais (2027-01-01) : chargé après les deux autres (2 Mo), lancé seulement si rien de français ni d'anglais n'a été lu.
    function japan() {
      if (st.readyJ) return st.readyJ;
      st.readyJ = make(() => {}, 'jpn').then(w => w.setParameters(PARAMS.name).then(() => warm(w))).then(w => { st.workerJ = w; return w; }).catch(() => { st.readyJ = null; return null; });
      return st.readyJ;
    }
    // Langue d'une carte reconnue (ScanLang.decide). info : { fr, en, num, nFr, nJa }. Les bandes sont copiées tout de suite
    // (l'image de la caméra peut changer ensuite). Du plus rapide au plus lent, arrêt dès que la langue est claire : nom et attaques
    // en français, attaques en japonais, bas de la carte, puis les attaques en couleurs inversées.
    function lang(src, rect, info, stage) {
      const cut = (k, inv) => band(src, rect, k, { invert: inv }), top = cut('name'), body = cut('body'), foot = cut('foot'), neg = cut('body', !body.inverted);
      const t0 = performance.now(), job = queue.then(async () => {
        await start();
        const o = Object.assign({ la: '', top: '', ja: '', topJa: '' }, info), dec = () => Object.assign(ScanLang.decide(o), { text: o, ms: Math.round(performance.now() - t0) });
        const fra = async (c, two) => (await recognize('name', c.canvas, '', two)).text, jap = async c => { const w = await japan(); return w ? ((await w.recognize(c.canvas)).data || {}).text || '' : ''; };
        const r = st.worker2 ? await Promise.all([fra(body), fra(top, true)]) : [await fra(body), await fra(top)];
        o.top = r[1]; o.la = r.join('\n');
        let d = dec(); if (d.sure) return d;
        if (stage) stage(d);
        o.ja = await jap(body); d = dec(); if (d.sure) return d;
        const f = await Promise.all([fra(foot), jap(foot)]); o.la += '\n' + f[0]; o.ja += '\n' + f[1]; d = dec(); if (d.sure) return d;
        o.topJa = await jap(top); o.ja += '\n' + o.topJa; d = dec(); if (d.sure) return d;
        const g = await Promise.all([fra(neg), jap(neg)]); o.la += '\n' + g[0]; o.ja += '\n' + g[1]; o.end = true;
        return dec();
      });
      queue = job.catch(() => {});
      return job;
    }
    // Lecture d'une carte : le numéro, puis le nom. opts.invert : polarité forcée pour le numéro ;
    // opts.fine : seconde lecture du numéro dans l'autre polarité s'il manque ; opts.debug : bandes rendues.
    // Les lectures passent une par une (un seul worker) : la suivante attend la fin de la précédente.
    let queue = Promise.resolve();
    function read(src, rect, opts) {
      const job = queue.then(() => readNow(src, rect, opts));
      queue = job.catch(() => {});
      return job;
    }
    async function readNow(src, rect, opts) {
      const o = opts || {}, t0 = performance.now();
      await start();
      // opts.zoom (multi-scan, 2026-12-03) : bande du numéro encore agrandie pour une petite carte (page de classeur).
      const nb = band(src, rect, 'num', { invert: o.invert, zoom: o.zoom }), nm = band(src, rect, 'name', {});
      // Nom lu en même temps que le numéro quand le second worker est prêt.
      const nameJob = st.worker2 ? recognize('name', nm.canvas, o.psmName, true) : null;
      let num = await recognize('num', nb.canvas, o.psmNum), alt = null;
      if (o.fine && !/\d\s*\/\s*\d/.test(num.text)) {
        alt = band(src, rect, 'num', { invert: !nb.inverted, zoom: o.zoom });
        const r = await recognize('num', alt.canvas, o.psmNum);
        num = { text: num.text + '\n' + r.text, conf: Math.max(num.conf, r.conf) };
      }
      const t1 = performance.now();
      const name = nameJob ? await nameJob : await recognize('name', nm.canvas, o.psmName);
      return {
        num: num.text, name: name.text, inverted: nb.inverted,
        ms: { num: Math.round(t1 - t0), name: Math.round(performance.now() - t1) },
        bands: o.debug ? [nb.canvas, alt && alt.canvas, nm.canvas].filter(Boolean) : null
      };
    }
    // Arrêt du worker (mémoire rendue) ; le prochain scan le relance.
    function stop() {
      const w = st.worker, w2 = st.worker2, wj = st.workerJ;
      st.workerJ = null; st.readyJ = null; if (wj) wj.terminate().catch(() => {});
      st.worker = null; st.ready = null; st.mode = null; st.worker2 = null; st.ready2 = null; st.mode2 = null;
      if (w) w.terminate().catch(() => {});
      if (w2) w2.terminate().catch(() => {});
    }
    // Préchargement discret des fichiers du moteur (2026-11-08, porteur : scan plus rapide) : une fois l'app au repos,
    // les fichiers (4,7 Mo, une seule fois) passent dans le cache du téléphone (sw.js) ; le premier scan démarre alors
    // sans téléchargement. Rien si le téléphone économise les données, ou si c'est déjà fait.
    function prefetch() {
      try {
        if (st.prefetched || st.ready || !('caches' in window) || !navigator.serviceWorker || !navigator.serviceWorker.controller) return;
        const c = navigator.connection;
        if (c && (c.saveData || /2g/.test(c.effectiveType || ''))) return;
        st.prefetched = true;
        if (st.simd === null) st.simd = simd();
        const files = ['tesseract.min.js', 'worker.min.js', st.simd ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js', 'lang/fra.traineddata.gz', 'lang/jpn.traineddata.gz'];
        caches.open('pkm-scan-tesseract-7.0.0').then(cache => files.reduce((p, f) => p.then(() => cache.match(url(f)).then(hit => hit || fetch(url(f)).catch(() => null))), Promise.resolve())).catch(() => {});
      } catch (e) { /* préchargement facultatif */ }
    }
    return { start: start, lang: lang, on: () => !!st.worker, read: read, band: band, stop: stop, prefetch: prefetch, simd: () => (st.simd === null ? (st.simd = simd()) : st.simd) };
  })();
