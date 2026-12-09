  // ——— Jeux à PK sans hasard (2026-12-09, porteur : refus d'Apple pour « jeux de hasard » ; « on remplace tous les jeux
  // de hasard », « partout ») ; serveur : tools/supabase/050_jeux_sans_hasard.sql ———
  // - Booster PK : toujours 100 PK (games.js, GM_BOOSTER), même délai selon le grade ; plus aucune chance affichée.
  // - Super booster : 300 PK, gagné au 5ᵉ, 10ᵉ, 15ᵉ… jour d'affilée de PA du jour récupérés (pa.js) ; gardé jusqu'à son
  //   ouverture (bouton dans la carte du Booster PK).
  // - Pile ou face retiré. À sa place, « Plus ou moins cher ? » (même grade, même délai) : 5 duels de deux vraies cartes,
  //   le joueur touche celle qui vaut le plus cher ; +10 PK par bonne réponse (0 à 50 PK). Les questions viennent d'une
  //   graine donnée par le serveur ; le téléphone les pose (le serveur n'a pas les cotes) et envoie le nombre de bonnes
  //   réponses, que le serveur plafonne à 5.
  // - « Mémo des cartes » (docs/37) : 12 cartes, 6 paires ; ouvert à tous les grades, au rythme du Booster PK ; 6 à 8 coups
  //   60 PK, 9 à 11 coups 40 PK, 12 et plus 20 PK. Le serveur place les paires et recompte les coups envoyés.
  // - Gains doublés pendant un 2XP PK. Sans serveur (tests automatiques), tout se joue sur l'appareil, avec les mêmes règles.
  // Les parties se jouent dans un calque posé sur l'app (hors de Vue), comme le Safari éclair. Noms en SK_ ou sk.
  const skProto = Component.prototype;
  const SK_QZ_N = 5, SK_QZ_PTS = 10, SK_SUPER = 300;
  const skMemoGain = moves => (moves <= 8 ? 60 : moves <= 11 ? 40 : 20);
  const skCloud = () => typeof gcOn === 'function' && gcOn();
  const skEsc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // Tirage reproductible à partir d'une graine (mulberry32) : mêmes questions pour une même partie.
  const skRng = seed => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const skMemoMs = self => self.perks().boosterH * 3600000;

  // Cartes du jeu : les 600 cartes les mieux cotées qui ont un visuel (cartes connues, écarts de prix nets).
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
  // 5 duels avec un vrai écart de prix (au moins 30 %), sans carte en double.
  skProto.skQuestions = function (seed) {
    const pool = this.skPool();
    if (!pool || pool.length < 20) return null;
    const rnd = skRng(seed), used = new Set(), out = [];
    for (let q = 0; q < SK_QZ_N; q++) {
      for (let t = 0; t < 400; t++) {
        const a = pool[Math.floor(rnd() * pool.length)], b = pool[Math.floor(rnd() * pool.length)];
        if (a.id === b.id || used.has(a.id) || used.has(b.id)) continue;
        const hi = Math.max(a.v, b.v), lo = Math.min(a.v, b.v);
        if (hi < lo * 1.3) continue;
        used.add(a.id); used.add(b.id); out.push([a, b]); break;
      }
    }
    return out.length === SK_QZ_N ? out : null;
  };
  // 6 cartes du mémo, choisies d'après la place des paires (même partie, mêmes cartes).
  skProto.skMemoCards = function (layout) {
    const pool = this.skPool();
    let seed = 7; layout.forEach((p, i) => { seed = (seed * 31 + p * 7 + i) >>> 0; });
    if (!pool || pool.length < 6) return null;
    const rnd = skRng(seed), ids = [];
    while (ids.length < 6) { const c = pool[Math.floor(rnd() * Math.min(pool.length, 250))]; if (ids.indexOf(c.id) < 0) ids.push(c.id); }
    return ids;
  };

  // État du serveur (super boosters, dernière partie du Mémo) : à l'ouverture des Jeux et après chaque partie.
  let skSynced = 0;
  skProto.skSync = function (force) {
    if (!skCloud() || !Cloud.signedIn() || (!force && Date.now() - skSynced < 60000)) return;
    skSynced = Date.now();
    Cloud.rpc('skill_state').then(x => {
      if (!x) return;
      const s = this.st();
      this.setState({ superN: x.super_boosters | 0, skOff: false, games: Object.assign({}, s.games || {}, { memoAt: x.memo_last || '' }) });
    }, e => { if (e && e.code === 'not_installed') this.setState({ skOff: true }); });
  };

  // ——— Super booster ———
  let skSupBusy = false;
  skProto.skSuperOpen = function () {
    const s = this.st();
    if (skSupBusy || !((s.superN | 0) > 0)) return;
    const from = Number(s.pk) || 0, mul = typeof this.xpMul === 'function' ? this.xpMul() : 1;
    const done = (won, final, server) => {
      skSupBusy = false;
      this.setState({ toast: 'Super booster ! +' + won.toLocaleString('fr-FR') + ' PK' + (won > SK_SUPER ? ' (2XP PK)' : '') });
      this.pkFlyGain('section[aria-label="Booster PK"] .pkm-sk-sup', won, from, final, null, server);
      if (typeof gmParty === 'function') gmParty(won);
    };
    skSupBusy = true;
    if (!skCloud()) {
      const won = SK_SUPER * mul;
      this.setState({ superN: (s.superN | 0) - 1, games: Object.assign({}, s.games || {}, { hist: [{ at: new Date().toISOString(), game: 'super', pk: won }].concat((s.games || {}).hist || []).slice(0, 20) }) });
      done(won, from + won, false);
      return;
    }
    if (this.gcNeed()) { skSupBusy = false; return; }
    Cloud.rpc('open_super_booster', { req: Cloud.reqId() }).then(r => {
      if (this.xpCheck) this.xpCheck(r.boost);
      const t = this.st();
      this.setState({ superN: r.left | 0, pkEarned: r.pk_earned, games: Object.assign({}, t.games || {}, { hist: [{ at: new Date().toISOString(), game: 'super', pk: r.won }].concat((t.games || {}).hist || []).slice(0, 20) }) });
      done(r.won | 0, gcPk(t, r.pk), true);
      setTimeout(() => this.skSync(true), 1500);
    }, e => { skSupBusy = false; this.gcFail(e); this.skSync(true); });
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
    const patch = { games: Object.assign({}, g, game === 'quiz' ? { coinAt: at } : { memoAt: at }, { hist: [{ at: at, game: game, pk: won }].concat(g.hist || []).slice(0, 20) }) };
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

  // ——— « Plus ou moins cher ? » ———
  skProto.qzHours = function () { return this.perks().coinH | 0; };
  skProto.qzWaitMs = function () { const g = this.st().games || {}, h = this.qzHours(); return h ? gmWait(g.coinAt, h * 3600000) : 0; };
  skProto.qzOpen = function () {
    if (SK || this.st().skOpen) return;
    if (!this.qzHours()) { this.gameLockOpen('coin', 'coinH'); return; }
    if (this.qzWaitMs() > 0) { this.gmNo('c'); return; }
    if (!this.skPool()) { this.setState({ toast: 'Chargement des cartes… réessaie dans un instant.' }); this.flash(); return; }
    if (skCloud() && this.gcNeed && this.gcNeed()) return;
    this.skLayer('quiz', 'Plus ou moins cher ?');
    this.skPanel('<div class="pkm-sk-card"><p class="pkm-sk-p">Préparation des cartes…</p></div>');
    this.skBegin('quiz_start', () => ({ round: '', seed: 1 + Math.floor(gmRand() * 2000000000) }), r => {
      if (!SK) return;
      const qs = this.skQuestions(r.seed | 0);
      if (!qs) { this.skErr({ message: 'Cartes indisponibles pour le moment : réessaie plus tard.' }); return; }
      Object.assign(SK, { round: r.round, qs: qs, i: 0, good: 0 });
      this.qzBrief();
    });
  };
  skProto.qzBrief = function () {
    this.skPanel('<div class="pkm-sk-card"><h2 class="pkm-sk-h">Laquelle vaut le plus cher ?</h2>'
      + '<p class="pkm-sk-p">5 duels de deux vraies cartes. Touche celle qui vaut le plus cher d’après sa cote Dropicards.</p>'
      + '<div class="pkm-sk-rules"><div><b>5</b>duels</div><div><b class="pkm-sk-plus">+' + SK_QZ_PTS + '</b>PK par bonne réponse</div><div><b>0</b>PK perdu, jamais</div></div>'
      + '<p class="pkm-sk-safe">✓ Aucun hasard dans le gain : tes connaissances font tout.</p>'
      + '<button type="button" class="pkm-sk-go">C’est parti !</button></div>');
    SK.el.querySelector('.pkm-sk-go').addEventListener('click', () => this.qzAsk());
    SK.t0 = Date.now();
  };
  skProto.qzAsk = function () {
    if (!SK) return;
    const pair = SK.qs[SK.i], A = TCG.item(pair[0].id), B = TCG.item(pair[1].id);
    this.skHud('<span>' + (SK.i + 1) + ' / ' + SK_QZ_N + '</span><span class="pkm-sk-plus">+' + SK.good * SK_QZ_PTS + ' PK</span>');
    const card = (p, k) => '<button type="button" class="pkm-qz-card" data-k="' + k + '" aria-label="' + skEsc(p.name + ', ' + p.setName) + '">'
      + '<img src="' + skEsc(p.img) + '" data-id="' + skEsc(p.id) + '" alt="" draggable="false"><span class="pkm-qz-name">' + skEsc(p.name) + '</span><span class="pkm-qz-set">' + skEsc(p.setName) + '</span><span class="pkm-qz-val"></span></button>';
    this.skPanel('<div class="pkm-sk-card pkm-qz"><h2 class="pkm-sk-h">Laquelle vaut le plus cher ?</h2><div class="pkm-qz-duel">' + card(A, 0) + '<span class="pkm-qz-vs" aria-hidden="true">VS</span>' + card(B, 1) + '</div></div>');
    const btns = SK.el.querySelectorAll('.pkm-qz-card');
    btns.forEach(b => b.addEventListener('click', () => {
      if (!SK || SK.answered === SK.i) return;
      SK.answered = SK.i;
      const k = Number(b.getAttribute('data-k')), best = pair[0].v >= pair[1].v ? 0 : 1, ok = k === best;
      if (ok) SK.good++;
      btns.forEach(x => {
        const j = Number(x.getAttribute('data-k'));
        x.classList.add(j === best ? 'pkm-qz-win' : 'pkm-qz-lose');
        if (j === k) x.classList.add(ok ? 'pkm-qz-ok' : 'pkm-qz-ko');
        x.querySelector('.pkm-qz-val').textContent = this.eur(pair[j].v);
      });
      try { this.sfxSafari(ok); } catch (e) { /* son coupé */ }
      try { if (navigator.vibrate) navigator.vibrate(ok ? 15 : [20, 30, 20]); } catch (e) { /* pas de vibreur */ }
      this.skHud('<span>' + (SK.i + 1) + ' / ' + SK_QZ_N + '</span><span class="pkm-sk-plus">+' + SK.good * SK_QZ_PTS + ' PK</span>');
      skLater(() => { if (!SK) return; SK.i++; if (SK.i < SK_QZ_N) this.qzAsk(); else this.qzEnd(); }, 1500);
    }));
  };
  skProto.qzEnd = function () {
    if (!SK) return;
    this.skHud('');
    this.skPanel('<div class="pkm-sk-card"><p class="pkm-sk-p">On compte tes bonnes réponses…</p></div>');
    const good = SK.good, mul = typeof this.xpMul === 'function' ? this.xpMul() : 1;
    this.skFinish('quiz_finish', { round: SK.round, good: good }, () => ({ good: good, won: good * SK_QZ_PTS * (good > 0 ? mul : 1), boost: good > 0 && mul > 1 }),
      res => this.skResult('quiz', res, '<h2 class="pkm-sk-h">' + ((res.good | 0) === SK_QZ_N ? 'Sans faute !' : 'Partie terminée') + '</h2>'
        + '<p class="pkm-sk-p"><b>' + (res.good | 0) + ' bonne' + ((res.good | 0) > 1 ? 's' : '') + ' réponse' + ((res.good | 0) > 1 ? 's' : '') + '</b> sur ' + SK_QZ_N + '</p>'));
  };

  // ——— « Mémo des cartes » ———
  skProto.mmWaitMs = function () { return gmWait((this.st().games || {}).memoAt, skMemoMs(this)); };
  skProto.mmOpen = function () {
    if (SK || this.st().skOpen) return;
    if (this.mmWaitMs() > 0) { this.gmNo('m'); return; }
    if (!this.skPool()) { this.setState({ toast: 'Chargement des cartes… réessaie dans un instant.' }); this.flash(); return; }
    if (skCloud() && this.gcNeed && this.gcNeed()) return;
    this.skLayer('memo', 'Mémo des cartes');
    this.skPanel('<div class="pkm-sk-card"><p class="pkm-sk-p">Mélange des cartes…</p></div>');
    const local = () => {
      const lay = Array.from({ length: 12 }, (_, i) => ({ p: i % 6, k: gmRand() })).sort((a, b) => a.k - b.k).map(x => x.p);
      return { round: '', layout: lay };
    };
    this.skBegin('memo_start', local, r => {
      if (!SK) return;
      const lay = (r.layout || []).map(Number), ids = lay.length === 12 ? this.skMemoCards(lay) : null;
      if (!ids) { this.skErr({ message: 'Cartes indisponibles pour le moment : réessaie plus tard.' }); return; }
      Object.assign(SK, { round: r.round, lay: lay, ids: ids, flips: [], open: [], done: new Set(), moves: 0 });
      this.mmBrief();
    });
  };
  skProto.mmBrief = function () {
    this.skPanel('<div class="pkm-sk-card"><h2 class="pkm-sk-h">Retrouve les 6 paires</h2>'
      + '<p class="pkm-sk-p">Les 12 cartes se montrent 2 secondes, puis se retournent. Retourne-les deux par deux : moins tu fais de coups, plus tu gagnes.</p>'
      + '<div class="pkm-sk-rules"><div><b class="pkm-sk-plus">60</b>PK en 6 à 8 coups</div><div><b class="pkm-sk-plus">40</b>PK en 9 à 11 coups</div><div><b class="pkm-sk-plus">20</b>PK en 12 coups et plus</div></div>'
      + '<p class="pkm-sk-safe">✓ Aucun hasard dans le gain : seule ta mémoire compte.</p>'
      + '<button type="button" class="pkm-sk-go">C’est parti !</button></div>');
    SK.el.querySelector('.pkm-sk-go').addEventListener('click', () => this.mmPlay());
  };
  skProto.mmPlay = function () {
    if (!SK) return;
    const imgOf = p => skEsc((TCG.item(SK.ids[p]) || {}).img || '') + '" data-id="' + skEsc(SK.ids[p]);
    const cells = SK.lay.map((p, i) => '<button type="button" class="pkm-mm-c pkm-mm-up" data-i="' + i + '" aria-label="Carte ' + (i + 1) + '"><span class="pkm-mm-in"><span class="pkm-mm-back"><img src="img/brand/pk.svg" alt=""></span><span class="pkm-mm-face"><img src="' + imgOf(p) + '" alt="" draggable="false"></span></span></button>').join('');
    this.skPanel('<div class="pkm-sk-card pkm-mm"><div class="pkm-mm-bar"><i></i></div><div class="pkm-mm-grid">' + cells + '</div></div>');
    this.skHud('<span class="pkm-mm-moves">0 coup</span><span class="pkm-mm-pairs">0 / 6</span>');
    const btns = Array.from(SK.el.querySelectorAll('.pkm-mm-c'));
    SK.locked = true;
    skLater(() => { if (!SK) return; btns.forEach(b => b.classList.remove('pkm-mm-up')); SK.locked = false; SK.el.querySelector('.pkm-mm-bar').hidden = true; }, 2000);
    const hud = () => this.skHud('<span class="pkm-mm-moves">' + SK.moves + ' coup' + (SK.moves > 1 ? 's' : '') + '</span><span class="pkm-mm-pairs">' + SK.done.size / 2 + ' / 6</span>');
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
      hud();
      SK.locked = true;
      [a, c].forEach(j => btns[j].classList.add('pkm-mm-ko'));
      skLater(() => { if (!SK) return; [a, c].forEach(j => btns[j].classList.remove('pkm-mm-up', 'pkm-mm-ko')); SK.locked = false; }, 850);
    }));
  };
  skProto.mmEnd = function () {
    if (!SK) return;
    this.skHud('');
    const moves = SK.moves, ids = SK.ids, mul = typeof this.xpMul === 'function' ? this.xpMul() : 1;
    this.skPanel('<div class="pkm-sk-card"><p class="pkm-sk-p">On compte tes coups…</p></div>');
    const cards = ids.map(id => { const p = TCG.item(id), v = p ? this.cote(p) : null; return p ? '<div class="pkm-mm-end-c"><img src="' + skEsc(p.img) + '" data-id="' + skEsc(id) + '" alt="' + skEsc(p.name) + '"><span>' + skEsc(v ? this.eur(v) : '') + '</span></div>' : ''; }).join('');
    this.skFinish('memo_finish', { round: SK.round, flips: SK.flips }, () => { const w = skMemoGain(moves); return { moves: moves, pairs: 6, won: w * mul, boost: mul > 1 }; },
      res => this.skResult('memo', res, '<h2 class="pkm-sk-h">Bravo !</h2><p class="pkm-sk-p"><b>6 paires en ' + (res.moves | 0) + ' coups</b></p>'
        + '<h3 class="pkm-sk-h3">Les cartes de ta partie</h3><div class="pkm-mm-end">' + cards + '</div>'));
  };

  // ——— Cartes du Booster PK (super booster), de « Plus ou moins cher ? » et du Mémo dans Jeux › Jeux à PK ———
  const skBaseVGames = skProto.vGames;
  skProto.vGames = function (s) {
    const r = skBaseVGames.call(this, s);
    this.skSync(false);
    const g = s.games || {}, busy = !!s.skOpen, off = !!s.skOff && skCloud() && !Cloud.isAdmin();
    // Série de connexion (PA du jour) : prochain super booster au 5ᵉ jour.
    const run = Number(s.paRun) || 0, inRun = run % 5;
    r.sup = {
      n: s.superN | 0, has: (s.superN | 0) > 0,
      text: (s.superN | 0) > 0 ? 'Super booster à ouvrir : +' + SK_SUPER + ' PK' + ((s.superN | 0) > 1 ? ' (×' + (s.superN | 0) + ')' : '')
        : 'Récupère tes PA ' + (5 - inRun) + ' jour' + (5 - inRun > 1 ? 's' : '') + ' de suite de plus pour gagner un super booster de ' + SK_SUPER + ' PK',
      dots: Array.from({ length: 5 }, (_, i) => ({ cls: 'pkm-sk-dot' + (i < inRun || (s.superN | 0) > 0 ? ' pkm-sk-dot-on' : '') })),
      open: () => this.skSuperOpen()
    };
    const qh = this.qzHours(), qw = this.qzWaitMs(), qLock = !qh;
    r.qz = {
      every: qLock ? 'Dès le grade ' + this.perkGrade('coinH') : '1 partie toutes les ' + qh + ' h', locked: qLock,
      lockText: '« Plus ou moins cher ? » se débloque au grade ' + this.perkGrade('coinH') + ' (1 500 PK gagnés).',
      button: qLock ? '🔒 Dès le grade ' + this.perkGrade('coinH') : off ? 'Bientôt disponible' : busy ? 'Partie en cours…' : qw > 0 ? 'Tu dois attendre ' + gmLeft(qw) + ' pour rejouer' : 'Jouer',
      btnCls: 'pkm-gm-go' + (qw > 0 && !busy && !qLock ? ' pkm-gm-go-no' + (s.gmNoWhich === 'c' ? ' pkm-gm-go-shake' : '') : '') + (qLock || off ? ' pkm-gm-go-lock' : ''), noIco: qw > 0 && !busy && !qLock,
      play: () => { if (off) { this.setState({ toast: 'Ce jeu arrive très bientôt !' }); this.flash(); return; } this.qzOpen(); }
    };
    const mh = this.perks().boosterH, mw = this.mmWaitMs();
    r.mm = {
      every: '1 partie toutes les ' + mh + ' h',
      button: off ? 'Bientôt disponible' : busy ? 'Partie en cours…' : mw > 0 ? 'Tu dois attendre ' + gmLeft(mw) + ' pour rejouer' : 'Jouer',
      btnCls: 'pkm-gm-go' + (mw > 0 && !busy ? ' pkm-gm-go-no' + (s.gmNoWhich === 'm' ? ' pkm-gm-go-shake' : '') : '') + (off ? ' pkm-gm-go-lock' : ''), noIco: mw > 0 && !busy,
      play: () => { if (off) { this.setState({ toast: 'Ce jeu arrive très bientôt !' }); this.flash(); return; } this.mmOpen(); }
    };
    const name = { booster: 'Booster', super: 'Super booster', quiz: 'Plus ou moins cher ?', coin: 'Pile ou face (retiré)', memo: 'Mémo des cartes', safari: 'Safari éclair', wheel: 'Roulette (retirée)' };
    r.hist = (g.hist || []).slice(0, 5).map(h => ({ text: (name[h.game] || 'Jeu') + ' · ' + this.d2(h.at.slice(0, 10)), pk: h.pk > 0 ? '+' + h.pk.toLocaleString('fr-FR') + ' PK' : h.pk < 0 ? '−' + Math.abs(h.pk).toLocaleString('fr-FR') + ' PK' : '0 PK', color: h.pk > 0 ? 'var(--pkm-accent)' : '#9AA8C3' }));
    return r;
  };
  // Le calque suit l'app : retiré si l'écran change (Retour, onglet).
  const skBaseRender = skProto.renderVals;
  skProto.renderVals = function () {
    const r = skBaseRender.call(this);
    if (r.gm && !r.gm.qz) Object.assign(r.gm, { qz: { play: () => {}, btnCls: 'pkm-gm-go' }, mm: { play: () => {}, btnCls: 'pkm-gm-go' }, sup: { dots: [], open: () => {} } });
    if (SK && this.st().screen !== 'market') setTimeout(() => this.skClose(), 0);
    return r;
  };
