  // ——— Jeux à PK sans hasard (2026-12-09, porteur : refus d'Apple pour « jeux de hasard » ; « on remplace tous les jeux
  // de hasard », « partout ») ; serveur : tools/supabase/050_jeux_sans_hasard.sql ———
  // - Booster PK : 100 PK (games.js, GM_BOOSTER), même délai selon le grade ; plus aucune chance affichée. Superbooster
  //   (2026-12-09, porteur) : au moins 1 booster chaque jour pendant 5 jours, l'ouverture suivante rapporte 300 PK, puis la
  //   série repart ; un jour sans booster la remet à zéro (games.js, gmRun ; serveur : 052_superbooster_jours.sql).
  // - Pile ou face retiré. « Cartes éclair » prend toute sa place (2026-12-09, porteur) : mêmes réglages (dès le grade
  //   Chasseur, délai de la pièce coinH, games.coinAt, notifications « coin »). 12 cartes, 6 paires, montrées 2,5 s (dès que les visuels sont chargés) face
  //   visible puis retournées ; 3 chances : à la 3ᵉ erreur la partie s'arrête (0 PK) ; 6 paires sans erreur 150 PK, avec
  //   1 ou 2 erreurs 50 PK. Le serveur place les paires et recompte les coups. « Plus ou moins cher ? » est retiré
  //   (idée gardée pour plus tard).
  // - Gains doublés pendant un 2XP PK. Sans serveur (tests automatiques), tout se joue sur l'appareil, avec les mêmes règles.
  // Les parties se jouent dans un calque posé sur l'app (hors de Vue), comme le Safari éclair. Noms en SK_ ou sk.
  const skProto = Component.prototype;
  const SK_LIVES = 3, SK_SHOW_MS = 2500;
  const skMemoGain = errs => (errs <= 0 ? 150 : errs < SK_LIVES ? 50 : 0);
  const skCloud = () => typeof gcOn === 'function' && gcOn();
  const skEsc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // Tirage reproductible à partir d'une graine (mulberry32) : mêmes questions pour une même partie.
  const skRng = seed => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  // Cartes du jeu : les 600 cartes les mieux cotées qui ont un visuel (cartes connues).
  let skPoolCache = null;
  skProto.skPool = function () {
    if (typeof TCG === 'undefined' || TCG.status !== 'ready' || !TCG.F) return null;
    if (skPoolCache && skPoolCache.doc === TCG.doc) return skPoolCache.list;
    const F = TCG.F, list = [];
    TCG.rows.forEach(x => { const r = x.r; if (r[F.img] && r[F.cm] >= 2 && !(TCG.dup && TCG.dup.has(r[F.id]))) list.push(r); });
    list.sort((a, b) => b[F.cm] - a[F.cm]);
    const ids = [];
    for (const r of list) {
      if (ids.length >= 600) break;
      const p = TCG.item(r[F.id]), v = p ? this.cote(p) : null;
      if (p && v && v >= 2 && !p.doubt && p.img && !/^drawn:|^data:/.test(p.img)) ids.push({ id: p.id, v: v });
    }
    ids.sort((a, b) => (a.id < b.id ? -1 : 1)); // ordre fixe : même partie sur tous les téléphones
    skPoolCache = { doc: TCG.doc, list: ids };
    return ids;
  };
  // 6 cartes de Cartes éclair, choisies d'après la place des paires (même partie, mêmes cartes).
  skProto.skMemoCards = function (layout) {
    const pool = this.skPool();
    let seed = 7; layout.forEach((p, i) => { seed = (seed * 31 + p * 7 + i) >>> 0; });
    if (!pool || pool.length < 6) return null;
    const rnd = skRng(seed), ids = [];
    while (ids.length < 6) { const c = pool[Math.floor(rnd() * Math.min(pool.length, 250))]; if (ids.indexOf(c.id) < 0) ids.push(c.id); }
    return ids;
  };

  // État du serveur (série de boosters, dernière partie de Cartes éclair) : à l'ouverture des Jeux et après chaque partie.
  let skSynced = 0;
  skProto.skSync = function (force) {
    if (!skCloud() || !Cloud.signedIn() || (!force && Date.now() - skSynced < 60000)) return;
    skSynced = Date.now();
    Cloud.rpc('skill_state').then(x => {
      if (!x) return;
      const s = this.st();
      this.setState({ bRun: x.booster_run | 0, bDay: x.booster_day || '', skOff: false, games: Object.assign({}, s.games || {}, { coinAt: x.memo_last || (s.games || {}).coinAt || '' }) });
    }, e => { if (e && e.code === 'not_installed') this.setState({ skOff: true }); });
  };

  // ——— Calque commun aux deux jeux ———
  let SK = null; // { el, kind, ... }
  const skClear = () => { if (SK) { (SK.timers || []).forEach(clearTimeout); SK.timers = []; } };
  const skLater = (fn, ms) => { if (SK) SK.timers.push(setTimeout(fn, ms)); };
  skProto.skClose = function () {
    if (SK && SK.pend) { this.skCollect(false); return; }
    skClear();
    if (SK && SK.el) SK.el.remove();
    SK = null;
    this.setState({ skOpen: '' });
  };
  // Visuel qui ne charge pas : la carte dessinée par l'app à sa place (TCG.drawnFor), une seule fois.
  skProto.skPanel = function (html) {
    if (!SK) return;
    const p = SK.el.querySelector('.pkm-sk-panel');
    p.innerHTML = html;
    p.querySelectorAll('img[data-id]').forEach(im => im.addEventListener('error', () => {
      if (im.dataset.drawn) return; im.dataset.drawn = '1';
      const d = typeof TCG !== 'undefined' && TCG.drawnFor ? TCG.drawnFor(im.getAttribute('data-id')) : '';
      if (d) im.src = d;
    }));
  };
  skProto.skLayer = function (kind, title) {
    const app = document.getElementById('app'), R = app ? app.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
    const el = document.createElement('div');
    el.className = 'pkm-sk pkm-dark';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', title);
    el.style.cssText = 'left: ' + R.left + 'px; top: ' + R.top + 'px; width: ' + R.width + 'px; height: ' + R.height + 'px';
    el.innerHTML = '<div class="pkm-sk-top"><button type="button" class="pkm-sk-x" aria-label="Quitter le jeu"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg></button>'
      + '<b class="pkm-sk-title">' + skEsc(title) + '</b><span class="pkm-sk-hud"></span></div><div class="pkm-sk-panel" role="status"></div>';
    document.body.appendChild(el);
    SK = { el: el, kind: kind, timers: [], pend: null };
    el.querySelector('.pkm-sk-x').addEventListener('click', () => this.skClose());
    this.setState({ skOpen: kind });
  };
  skProto.skHud = function (html) { if (SK) SK.el.querySelector('.pkm-sk-hud').innerHTML = html; };
  // Récupérer ses PK : même animation que le Safari et les PA du jour (pa.js, pkFlyGain).
  skProto.skCollect = function (anim) {
    if (!SK || !SK.pend) return;
    const pend = SK.pend, gain = SK.el.querySelector('.pkm-sk-gain'), rect = gain ? gain.getBoundingClientRect() : null;
    SK.pend = null;
    this.skClose();
    const after = () => { if (skCloud() && !pend.preview) setTimeout(() => this.gcSync(), 600); };
    if (!anim || !rect) {
      this.setState(pend.final > pend.from ? { pk: pend.final, pkGain: pend.won } : { pk: pend.final });
      if (pend.final > pend.from) { this.pkGainEnd(); this.flash(); }
      after(); return;
    }
    this.pkFlyGain({ getBoundingClientRect: () => rect }, pend.won, pend.from, pend.final, after, skCloud() && !pend.preview);
  };
  // Bilan : gain, bouton « Récupérer mes PK » (ou « Quitter » sans gain) ; partie enregistrée tout de suite.
  skProto.skResult = function (game, res, lines) {
    if (!SK) return;
    const won = res.won | 0, boost = !!res.boost;
    this.skPanel('<div class="pkm-sk-card pkm-sk-end">' + lines
      + '<span class="pkm-sk-gain"><img src="img/brand/pk.svg" alt="" width="34" height="34">+' + won + ' PK</span>'
      + (boost ? '<small class="pkm-sk-boost">2XP PK : gain doublé</small>' : '')
      + (SK.preview ? '<p class="pkm-sk-note">Aperçu admin : aucun PK tant que 050_jeux_sans_hasard.sql n’est pas installé dans Studio (install_049_050.sql).</p>' : '')
      + '<button type="button" class="pkm-sk-go">' + (won > 0 ? 'Récupérer mes PK' : 'Quitter le jeu') + '</button></div>');
    const btn = SK.el.querySelector('.pkm-sk-go');
    if (SK.preview) {
      const cur = Number(this.st().pk) || 0;
      if (won > 0) { SK.pend = { won: won, from: cur, final: cur, preview: true }; btn.addEventListener('click', () => this.skCollect(true)); }
      else btn.addEventListener('click', () => this.skClose());
      return;
    }
    const s = this.st(), g = s.games || {}, at = new Date().toISOString(), from = Number(s.pk) || 0;
    const final = res.pk != null ? gcPk(s, res.pk) : from + won;
    const patch = { games: Object.assign({}, g, { coinAt: at }, { hist: [{ at: at, game: game, pk: won }].concat(g.hist || []).slice(0, 20) }) };
    if (res.pk_earned != null) patch.pkEarned = res.pk_earned | 0;
    this.setState(patch);
    if (won <= 0) { btn.addEventListener('click', () => this.skClose()); return; }
    SK.pend = { won: won, from: from, final: final };
    btn.addEventListener('click', () => this.skCollect(true));
  };
  // Erreur du serveur pendant le jeu : message dans le calque.
  skProto.skErr = function (e) {
    if (!SK) return;
    this.skPanel('<div class="pkm-sk-card"><p class="pkm-sk-p">' + skEsc((e && e.message) || 'Résultat indisponible') + '</p><button type="button" class="pkm-sk-go">Fermer</button></div>');
    SK.el.querySelector('.pkm-sk-go').addEventListener('click', () => this.skClose());
    this.skSync(true); if (this.gcSync) this.gcSync();
  };
  // Départ commun : serveur (start), sinon partie tirée sur l'appareil ; 050 absent : aperçu admin, « bientôt » sinon.
  skProto.skBegin = function (rpc, local, go) {
    if (!skCloud()) { go(local()); return; }
    const preview = () => { SK.preview = true; go(local()); };
    if (this.st().skOff && Cloud.isAdmin()) { preview(); return; }
    Cloud.rpc(rpc, { req: SK.req = Cloud.reqId() }).then(r => go(r), e => {
      if (e && e.code === 'not_installed') {
        this.setState({ skOff: true });
        if (Cloud.isAdmin() && SK) { preview(); return; }
        this.skClose(); this.setState({ toast: 'Ce jeu arrive très bientôt !' }); this.flash(); return;
      }
      this.skClose(); this.gcFail(e); this.skSync(true);
    });
  };
  // Fin commune : le serveur demande quelques secondes de jeu au moins ; on attend et on réessaie au besoin.
  skProto.skFinish = function (rpc, args, local, show) {
    if (!skCloud() || SK.preview) { show(local()); return; }
    const send = tries => Cloud.rpc(rpc, Object.assign({ req: SK.fin || (SK.fin = Cloud.reqId()) }, args)).then(res => {
      if (res && (res.won | 0) > 0 && this.xpCheck) this.xpCheck(res.boost);
      show(res);
    }, e => {
      if (tries > 0 && e && (e.code === 'network' || /pas encore finie/.test(e.message || ''))) { setTimeout(() => send(tries - 1), 2500); return; }
      this.skErr(e);
    });
    send(3);
  };

  // ——— « Cartes éclair » (à la place de pile ou face) ———
  skProto.mmHours = function () { return this.perks().coinH | 0; };
  skProto.mmWaitMs = function () { const h = this.mmHours(); return h ? gmWait((this.st().games || {}).coinAt, h * 3600000) : 0; };
  skProto.mmOpen = function () {
    if (SK || this.st().skOpen) return;
    if (!this.mmHours()) { this.gameLockOpen('coin', 'coinH'); return; }
    if (this.mmWaitMs() > 0) { this.gmNo('c'); return; }
    if (!this.skPool()) { this.setState({ toast: 'Chargement des cartes… réessaie dans un instant.' }); this.flash(); return; }
    if (skCloud() && this.gcNeed && this.gcNeed()) return;
    this.skLayer('memo', 'Cartes éclair');
    this.skPanel('<div class="pkm-sk-card"><p class="pkm-sk-p">Mélange des cartes…</p></div>');
    const local = () => {
      const lay = Array.from({ length: 12 }, (_, i) => ({ p: i % 6, k: gmRand() })).sort((a, b) => a.k - b.k).map(x => x.p);
      return { round: '', layout: lay };
    };
    this.skBegin('memo_start', local, r => {
      if (!SK) return;
      const lay = (r.layout || []).map(Number), ids = lay.length === 12 ? this.skMemoCards(lay) : null;
      if (!ids) { this.skErr({ message: 'Cartes indisponibles pour le moment : réessaie plus tard.' }); return; }
      Object.assign(SK, { round: r.round, lay: lay, ids: ids, flips: [], open: [], done: new Set(), moves: 0, errs: 0 });
      this.mmBrief();
    });
  };
  // Cœurs retirés au fur et à mesure (2026-12-10, porteur) : seuls les cœurs restants sont affichés ; celui qu'on vient de
  // perdre éclate puis disparaît (lost = vrai juste après une erreur).
  const skHearts = (n, lost) => Array.from({ length: n }, () => '<i class="pkm-mm-life">♥</i>').join('') + (lost ? '<i class="pkm-mm-life pkm-mm-life-lose" aria-hidden="true">♥</i>' : '');
  skProto.mmBrief = function () {
    this.skPanel('<div class="pkm-sk-card"><h2 class="pkm-sk-h">Retrouve les 6 paires</h2>'
      + '<p class="pkm-sk-p">6 paires de cartes à trouver : tu as <b>2,5 secondes</b> pour mémoriser les 12 cartes, puis elles se retournent. Retourne-les deux par deux. Tu as <b>3 chances</b> : à la 3ᵉ erreur, la partie s’arrête.</p>'
      + '<div class="pkm-sk-rules"><div><b class="pkm-mm-g150">150</b>PK sans aucune erreur</div><div><b class="pkm-mm-g50">50</b>PK avec 1 ou 2 erreurs</div><div><b class="pkm-mm-g0">0</b>PK avec 3 erreurs</div></div>'
      + '<p class="pkm-sk-safe">✓ Aucun hasard dans le gain : seule ta mémoire compte.</p>'
      + '<button type="button" class="pkm-sk-go">C’est parti !</button></div>');
    SK.el.querySelector('.pkm-sk-go').addEventListener('click', () => this.mmPlay());
  };
  skProto.mmPlay = function () {
    if (!SK) return;
    const imgOf = p => skEsc((TCG.item(SK.ids[p]) || {}).img || '') + '" data-id="' + skEsc(SK.ids[p]);
    const cells = SK.lay.map((p, i) => '<button type="button" class="pkm-mm-c pkm-mm-up" data-i="' + i + '" aria-label="Carte ' + (i + 1) + '"><span class="pkm-mm-in"><span class="pkm-mm-back"><img src="img/brand/pk.svg" alt=""></span><span class="pkm-mm-face"><img src="' + imgOf(p) + '" alt="" draggable="false"></span></span></button>').join('');
    this.skPanel('<div class="pkm-sk-card pkm-mm"><div class="pkm-mm-bar"><i></i></div><div class="pkm-mm-grid">' + cells + '</div></div>');
    const hud = lost => this.skHud('<span class="pkm-mm-lives" aria-label="' + (SK_LIVES - SK.errs) + ' chance' + (SK_LIVES - SK.errs > 1 ? 's' : '') + ' restante' + (SK_LIVES - SK.errs > 1 ? 's' : '') + '">' + skHearts(SK_LIVES - SK.errs, lost) + '</span><span class="pkm-mm-pairs">' + SK.done.size / 2 + ' / 6</span>');
    hud();
    const btns = Array.from(SK.el.querySelectorAll('.pkm-mm-c'));
    SK.locked = true;
    // Les 2,5 secondes de mémorisation (2026-12-10, porteur ; 3 s le 2026-12-09) ne partent qu'une fois les 12 visuels chargés (5 s d'attente au
    // plus) : sur un téléphone, les images arrivaient après le début du compte et on ne voyait les cartes qu'une seconde.
    const bar = SK.el.querySelector('.pkm-mm-bar i'), imgs = Array.from(SK.el.querySelectorAll('.pkm-mm-face img'));
    let started = false;
    const start = () => {
      if (started || !SK) return; started = true;
      if (bar) { bar.style.animationDuration = SK_SHOW_MS + 'ms'; bar.classList.add('pkm-mm-run'); }
      skLater(() => { if (!SK) return; btns.forEach(b => b.classList.remove('pkm-mm-up')); SK.locked = false; SK.el.querySelector('.pkm-mm-bar').hidden = true; }, SK_SHOW_MS);
    };
    Promise.all(imgs.map(im => im.complete ? 0 : new Promise(res => { im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true }); })))
      .then(() => (imgs.length && imgs[0].decode ? Promise.all(imgs.map(im => im.decode().catch(() => 0))) : 0)).then(start, start);
    skLater(start, 5000);
    btns.forEach(b => b.addEventListener('click', () => {
      const i = Number(b.getAttribute('data-i'));
      if (!SK || SK.locked || SK.done.has(i) || SK.open.indexOf(i) >= 0) return;
      b.classList.add('pkm-mm-up');
      SK.open.push(i); SK.flips.push(i);
      if (SK.open.length < 2) return;
      const [a, c] = SK.open; SK.open = []; SK.moves++;
      const ok = SK.lay[a] === SK.lay[c];
      try { this.sfxSafari(ok); } catch (e) { /* son coupé */ }
      if (ok) {
        SK.done.add(a); SK.done.add(c);
        [a, c].forEach(j => btns[j].classList.add('pkm-mm-ok'));
        hud();
        if (SK.done.size === 12) { SK.locked = true; skLater(() => this.mmEnd(), 700); }
        return;
      }
      SK.errs++;
      hud(true);
      SK.locked = true;
      [a, c].forEach(j => btns[j].classList.add('pkm-mm-ko'));
      if (SK.errs >= SK_LIVES) { skLater(() => this.mmEnd(), 1000); return; } // 3ᵉ erreur : partie terminée
      skLater(() => { if (!SK) return; [a, c].forEach(j => btns[j].classList.remove('pkm-mm-up', 'pkm-mm-ko')); SK.locked = false; }, 850);
    }));
  };
  skProto.mmEnd = function () {
    if (!SK) return;
    this.skHud('');
    const errs = SK.errs, pairs = SK.done.size / 2, ids = SK.ids, mul = typeof this.xpMul === 'function' ? this.xpMul() : 1;
    this.skPanel('<div class="pkm-sk-card"><p class="pkm-sk-p">On compte tes paires…</p></div>');
    // Sans prix (2026-12-10, porteur : « je ne veux pas que tu fasses apparaître les prix quand on joue à Cartes éclair »).
    const cards = ids.map(id => { const p = TCG.item(id); return p ? '<div class="pkm-mm-end-c"><img src="' + skEsc(p.img) + '" data-id="' + skEsc(id) + '" alt="' + skEsc(p.name) + '"></div>' : ''; }).join('');
    this.skFinish('memo_finish', { round: SK.round, flips: SK.flips }, () => { const w = pairs === 6 ? skMemoGain(errs) : 0; return { errors: errs, pairs: pairs, over: errs >= SK_LIVES, won: w * mul, boost: w > 0 && mul > 1 }; },
      res => {
        const e = res.errors | 0, over = !!res.over || e >= SK_LIVES;
        const head = over ? '<h2 class="pkm-sk-h">Partie terminée</h2><p class="pkm-sk-p"><b>3 erreurs</b> : ' + (res.pairs | 0) + ' paire' + ((res.pairs | 0) > 1 ? 's' : '') + ' trouvée' + ((res.pairs | 0) > 1 ? 's' : '') + ' sur 6. Retente ta chance à la prochaine partie !</p>'
          : '<h2 class="pkm-sk-h">' + (e === 0 ? 'Parfait !' : 'Bravo !') + '</h2><p class="pkm-sk-p"><b>6 paires ' + (e === 0 ? 'sans aucune erreur' : 'avec ' + e + ' erreur' + (e > 1 ? 's' : '')) + '</b></p>';
        this.skResult('memo', res, head + '<h3 class="pkm-sk-h3">Les cartes de ta partie</h3><div class="pkm-mm-end">' + cards + '</div>');
      });
  };

  // ——— Cartes du Booster PK (série de boosters) et de Cartes éclair dans Jeux › Jeux à PK ———
  const skBaseVGames = skProto.vGames;
  skProto.vGames = function (s) {
    const r = skBaseVGames.call(this, s);
    this.skSync(false);
    const g = s.games || {}, busy = !!s.skOpen, off = !!s.skOff && skCloud() && !Cloud.isAdmin();
    // Superbooster : au moins 1 booster chaque jour pendant 5 jours, puis 300 PK.
    const run = gmRun(s), left = 5 - run, xp = typeof this.xpMul === 'function' ? this.xpMul() : 1, today = gmDay();
    const doneToday = run > 0 && run < 5 && s.bDay === today;
    r.sup = {
      text: run >= 5 ? 'Superbooster prêt : ton prochain booster rapporte ' + (GM_BOOSTER_BIG * xp).toLocaleString('fr-FR') + ' PK !'
        : (doneToday ? 'Booster du jour ouvert ✓ · ' : '') + 'Encore ' + left + ' jour' + (left > 1 ? 's' : ''),
      count: run + ' / 5 j',
      dots: Array.from({ length: 5 }, (_, i) => ({ cls: 'pkm-sk-dot' + (i < run ? ' pkm-sk-dot-on' : '') + (run >= 5 ? ' pkm-sk-dot-full' : ''), t: 'J' + (i + 1) })),
      ready: run >= 5
    };
    const mh = this.mmHours(), mw = this.mmWaitMs(), mLock = !mh;
    r.mm = {
      every: mLock ? 'Dès le grade ' + this.perkGrade('coinH') : '1 partie toutes les ' + mh + ' h', locked: mLock,
      lockText: '« Cartes éclair » se débloque au grade ' + this.perkGrade('coinH') + ' (7 500 PK gagnés et 30 compagnons).',
      button: mLock ? '🔒 Dès le grade ' + this.perkGrade('coinH') : off ? 'Bientôt disponible' : busy ? 'Partie en cours…' : mw > 0 ? 'Tu dois attendre ' + gmLeft(mw) + ' pour rejouer' : 'Jouer',
      btnCls: 'pkm-gm-go' + (mw > 0 && !busy && !mLock ? ' pkm-gm-go-no' + (s.gmNoWhich === 'c' ? ' pkm-gm-go-shake' : '') : '') + (mLock || off ? ' pkm-gm-go-lock' : ''), noIco: mw > 0 && !busy && !mLock,
      play: () => { if (off) { this.setState({ toast: 'Ce jeu arrive très bientôt !' }); this.flash(); return; } this.mmOpen(); }
    };
    const name = { booster: 'Booster', super: 'Super booster (retiré)', quiz: 'Plus ou moins cher ? (retiré)', coin: 'Pile ou face (retiré)', memo: 'Cartes éclair', safari: 'Safari éclair', wheel: 'Roulette (retirée)' };
    r.hist = (g.hist || []).slice(0, 5).map(h => ({ text: (name[h.game] || 'Jeu') + ' · ' + this.d2(h.at.slice(0, 10)), pk: h.pk > 0 ? '+' + h.pk.toLocaleString('fr-FR') + ' PK' : h.pk < 0 ? '−' + Math.abs(h.pk).toLocaleString('fr-FR') + ' PK' : '0 PK', color: h.pk > 0 ? 'var(--pkm-accent)' : '#9AA8C3' }));
    return r;
  };
  // Le calque suit l'app : retiré si l'écran change (Retour, onglet).
  const skBaseRender = skProto.renderVals;
  skProto.renderVals = function () {
    const r = skBaseRender.call(this);
    if (r.gm && !r.gm.mm) Object.assign(r.gm, { mm: { play: () => {}, btnCls: 'pkm-gm-go' }, sup: { dots: [] } });
    if (SK && this.st().screen !== 'market') setTimeout(() => this.skClose(), 0);
    return r;
  };
