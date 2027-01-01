  // ——— Carte en grand, en haute qualité (2027-01-01, porteur : « la même qualité pour toutes les cartes de mon classeur et
  // toutes les cartes de l'application », d'après sa capture) ———
  // Aucune source ouverte ne donne les cartes françaises au-dessus de 600 × 825 : le visuel officiel est nettoyé et agrandi
  // deux fois (1200 × 1650) sur le téléphone, au moment d'agrandir, par Anime4K (hd-engine.mjs, chargé la première fois
  // seulement). Rien n'est envoyé ni enregistré. Point de départ : le WebP de TCGdex, plus propre que son PNG (256 couleurs,
  // grain). Le visuel d'origine s'affiche tout de suite, la version nette le remplace dès qu'elle est prête ; téléphone
  // sans carte graphique utilisable ou résultat anormal : il reste. Essai sans traitement : ?hd=0.
  // Ce module partage la portée des autres : ses noms commencent par HD_ ou hd.
  const HD_ENGINE = 'vendor/anime4k/1.1.10/hd-engine.js', HD_KEEP = 7;
  const HD = { on: (() => { try { return new URLSearchParams(location.search).get('hd') !== '0'; } catch (e) { return true; } })(), done: new Map(), from: new Map(), wait: [], busy: false, load: null, worker: null, page: false, app: null };
  const hdClean = u => (/^https:\/\/assets\.tcgdex\.net\/.*\/high\.png$/.test(u) ? u.replace(/high\.png$/, 'high.webp') : u);
  const hdCan = u => HD.on && typeof u === 'string' && /^(https:|img\/(c30|fix|local|ed1)\/)/.test(u);
  // Adresse d'origine d'un visuel affiché (la version nette est une adresse « blob: »).
  const hdKey = u => HD.from.get(u) || u;
  // Moteur : en arrière-plan (Worker) ; sinon dans la page, pour un téléphone sans WebGL en arrière-plan.
  const hdPage = url => (HD.load || (HD.load = new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = HD_ENGINE; s.onload = () => ok();
    s.onerror = () => { HD.load = null; ko(new Error('réseau')); }; document.head.appendChild(s);
  }))).then(() => window.PkmHd(url));
  const hdWork = url => new Promise((ok, ko) => {
    if (!HD.worker) HD.worker = new Worker(HD_ENGINE);
    const w = HD.worker, end = setTimeout(() => ko(new Error('trop long')), 30000);
    w.onmessage = e => { clearTimeout(end); if (e.data.err) ko(new Error(e.data.err)); else ok(e.data.blob); };
    w.onerror = () => { clearTimeout(end); ko(new Error('arrière-plan')); };
    w.postMessage({ url: new URL(url, location.href).href });
  });
  const hdMake = async url => {
    let blob = null;
    if (HD.page) blob = await hdPage(url);
    else try { blob = await hdWork(url); } catch (e) {
      if (/réseau|fetch|load/i.test(e.message)) throw e;
      // Pas de carte graphique en arrière-plan : essai dans la page, une fois pour toutes.
      try { HD.worker.terminate(); } catch (x) { /* sans effet */ } HD.worker = null; HD.page = true;
      blob = await hdPage(url);
    }
    if (!blob) return '';
    const b = URL.createObjectURL(blob), pre = new Image(); pre.src = b; await pre.decode().catch(() => 0);
    return b;
  };
  const hdRun = () => {
    if (HD.busy || !HD.wait.length) return;
    const url = HD.wait.shift();
    HD.busy = true;
    hdMake(url).then(b => {
      HD.done.set(url, b);
      if (b) HD.from.set(b, url);
      // Mémoire : les plus anciens sont rendus au téléphone.
      const shown = (document.querySelector('#pkm-zoom img') || {}).currentSrc;
      for (const [k, v] of HD.done) { if (HD.done.size <= HD_KEEP) break; if (v && v === shown || k === url) continue; HD.done.delete(k); if (v) { HD.from.delete(v); URL.revokeObjectURL(v); } }
      if (b && HD.app) HD.app.setState({ hdTick: Date.now() });
    }, e => { if (!/réseau|fetch|load/i.test(e && e.message || '')) { HD.done.set(url, ''); HD.on = false; } }).then(() => { HD.busy = false; if (HD.on) hdRun(); });
  };
  const hdAsk = (app, url, first) => {
    if (!hdCan(url) || HD.done.has(url)) return;
    HD.app = app;
    const i = HD.wait.indexOf(url); if (i >= 0) { if (!first) return; HD.wait.splice(i, 1); }
    if (first) HD.wait.unshift(url); else HD.wait.push(url);
    if (HD.wait.length > 4) HD.wait.length = 4;
    setTimeout(hdRun, 60); // après l'affichage du visuel d'origine
  };
  // Visuel à montrer en grand : la version nette si elle est prête, sinon celui d'origine, et on la prépare.
  const hdView = (app, src) => { const u = hdClean(src); hdAsk(app, u, true); return HD.done.get(u) || u; };
