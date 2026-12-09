  // ——— PA (points d'Aura) et jeu d'évolution (2026-10-25, demande du porteur) ———
  // Les PA se gagnent en ouvrant l'app, une fois par jour, selon les jours d'affilée (choix du porteur) : 1er jour +20,
  // 2e +30, 3e +40, 4e +50, 5e +60, 6e +70, puis +80 chaque jour (2026-11-09). Un jour manqué : palier J3 ; deux : J1.
  // Ils servent au jeu d'évolution (onglet Jeux, à la place de la roulette) : le starter choisi (Bulbizarre, Salamèche,
  // Carapuce ou Pikachu, un seul choix avec le didacticiel et le compagnon) évolue pour 500 PA, puis 1 500 PA ; ses
  // évolutions sont en silhouette noire tant qu'elles ne sont pas débloquées, et deviennent des compagnons.
  // Les PA restent sur l'appareil, sans valeur en euros. Ce module partage la portée des autres : noms en PA_ ou pa.
  const PA_COST = [500, 1500];
  // Lignées des starters (Pokémon de la première génération) : n° des formes successives.
  const PA_LINES = { bulbi: [1, 2, 3], sala: [4, 5, 6], cara: [7, 8, 9], pika: [25, 26] };
  const PA_STARTERS = [['bulbi', 1], ['sala', 4], ['cara', 7], ['pika', 25]];
  const paProto = Component.prototype;
  const paName = n => HOME_NAMES[n] || ('n° ' + n);
  // Méga-évolutions (2026-10-28, porteur) : les 15 méga-évolutions des Pokémon de Kanto (HOME_MEGAS, injecté par le
  // build depuis tools/sprites/megas.json : id, n° de base, nom). Chacune se débloque avec des PA quand on possède son
  // Pokémon de base comme compagnon ; elle devient alors un compagnon. Elles comptent pour les grades Maître Pokémon
  // (1) et Grand maître Pokémon (5). Prix : PA_PRICES (pk.js, 2026-11-01, porteur) ; PA_MEGA en repli.
  const PA_MEGA = 2500;
  // Règle des PA, écrite une fois (2026-11-01, porteur : chaque jour dès minuit, un jour manqué → palier J2 ; gains du 2026-11-02).
  // Paliers du 2026-11-09 (porteur) : jusqu'à +80 PA, une boîte mystère offerte tous les 7 jours d'affilée.
  const PA_RULES = 'Chaque jour dès minuit, touche ton solde de PA pour récupérer tes PA : +20, +30, +40, +50, +60, +70, puis +80 PA par jour d’affilée (le maximum), et une boîte mystère offerte tous les 7 jours d’affilée. Un jour sans les récupérer : retour au palier J3 (+40 PA) ; deux jours ou plus : retour au palier J1 (+20 PA).';
  HOME_MEGAS.forEach(([id, base, nom]) => { HOME_NAMES[id] = nom; });
  const PA_MEGA_IDS = n => HOME_MEGAS.some(m => m[0] === n);
  const paMegas = s => (Array.isArray(s.megas) ? s.megas : []);
  const paStill = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('pkm-calm'); } catch (e) { return true; } };

  const paBaseSt = paProto.st;
  paProto.st = function () {
    const d = paBaseSt.call(this);
    if (!(d.pa >= 0)) d.pa = 0;
    if (typeof d.paDay !== 'string') d.paDay = '';
    if (!(d.paAt >= 0)) d.paAt = 0;
    if (!(d.paStreak >= 0)) d.paStreak = 0;
    if (!d.evo || !PA_LINES[d.evo.line]) d.evo = null;
    if (!Array.isArray(d.megas)) d.megas = [];
    return d;
  };
  // PA du jour à récupérer (2026-10-28, demande du porteur) : ils ne sont plus crédités à l'ouverture. Une pastille
  // « ! » sur le solde de PA prévient qu'ils attendent ; un appui ouvre « Tes PA du jour » et son bouton « Récupérer
  // mes PA ». La série suit les jours où les PA sont récupérés (un jour manqué : reprise à +30, PaCore).
  // Règle du porteur (2026-11-01, après un essai « toutes les 24 h ») : PA disponibles chaque jour dès minuit (jour de
  // l'appareil, ou date simulée ?today= / Admin ; ?now=AAAA-MM-JJTHH:MM pour les tests) ; un jour entier sans les
  // récupérer : palier J3 (deux jours : J1, 2026-11-09). « paAt » garde en plus l'heure de la récupération (informatif).
  const paNow = () => {
    try { const q = new URLSearchParams(location.search).get('now'), t = q ? Date.parse(q) : NaN; if (t > 0) return t; } catch (e) { /* adresse sans paramètres */ }
    const d = new Date(), t = realToday(), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
    const real = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return !m || t === real ? d.getTime() : new Date(+m[1], +m[2] - 1, +m[3], d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()).getTime();
  };
  const paToday = () => { const d = new Date(paNow()); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  // Mode Admin « PA à volonté » (2026-11-01, porteur) : les PA se récupèrent à chaque appui sur le solde.
  const paFree = s => !!(s.admin && s.admin.on && s.admin.paFree && admAllowed() && !Cloud.on());
  // PA du jour doublés, ×2 au plus (le serveur fait de même, 019) : 2XP PA gagné dans la boîte mystère (2026-11-09) ou
  // DropiPass (2026-11-24, porteur : « que les doubles XP de PA et PK marchent bien » ; l'app oubliait le DropiPass et
  // affichait la moitié du gain, puis le solde sautait à la relecture du serveur). at : instant visé (demain minuit…).
  const paPrem = s => !!(s.cloudGame && s.cloudGame.premium && s.cloudGame.premium.on) || (typeof premForced === 'function' && premForced());
  const paMul = (s, at) => (Date.parse(s.paXpUntil || '') > (at || Date.now()) || paPrem(s) ? 2 : 1);
  // Gain exact donné par le serveur pour la récupération en cours (game-cloud.js) : l'animation montre ce chiffre-là.
  let paSrvGain = 0;
  const paPending = s => {
    const n0 = PaCore.next(s.paDay || '', s.paStreak || 0, paToday(), s.paRun || 0);
    const n = n0 || !paFree(s) ? n0 : PaCore.next(s.paDay, s.paStreak || 0, PaCore.nextDay(s.paDay), s.paRun || 0);
    return n && paMul(s) > 1 ? Object.assign({}, n, { gain: n.gain * 2, xp: true, prem: paPrem(s) }) : n;
  };
  // PA de demain (série qui continue), doublés si le 2XP PA dure jusque-là ou avec le DropiPass.
  const paTomorrow = (s, streak) => PaCore.tomorrow(streak) * paMul(s, paNow() + paToMidnight() + 1000);
  // Temps restant jusqu'à minuit, lisible : « 5 h 12 », « 12 min », « moins d'une minute ».
  const paLeft = ms => { const m = Math.max(0, Math.ceil(ms / 60000)), h = Math.floor(m / 60); return m < 1 ? 'moins d’une minute' : h ? h + ' h ' + String(m % 60).padStart(2, '0') : m + ' min'; };
  const paToMidnight = () => { const n = paNow(), d = new Date(n); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - n; };
  // Prochains PA (déjà récupérés aujourd'hui) : à minuit, dans combien de temps, et combien.
  const paNextText = s => (s.paDay ? 'Prochains PA à minuit (dans ' + paLeft(paToMidnight()) + ') : +' + paTomorrow(s, s.paStreak) + ' PA' : '');
  // PA qui attendent avec une série en cours : à récupérer avant ce soir minuit.
  const paKeepText = s => { const n = paPending(s); return n && s.paDay && PaCore.nextDay(s.paDay) === paToday() && !paFree(s) ? 'À récupérer avant ce soir minuit (dans ' + paLeft(paToMidnight()) + ') pour garder ta série' : ''; };
  // Série de connexion (2026-11-10, porteur : « une sorte de série de connexion, à 7 d'affilée tu obtiens le cadeau
  // mystère ») : 7 cases, la 7e est la boîte offerte. r = jours d'affilée déjà comptés (un jour manqué : la série repart
  // du jour 1, PaCore.next) ; si la boîte vient d'être gagnée aujourd'hui, les 7 cases restent pleines jusqu'à minuit.
  const paSeries = s => {
    const n = paPending(s), r = n ? n.run - 1 : (Number(s.paRun) || 0), full = !n && r > 0 && r % 7 === 0, done = full ? 7 : r % 7;
    const bx = myBoxImgs(), left = 7 - done;
    return {
      days: [1, 2, 3, 4, 5, 6, 7].map(d => ({ n: d, gift: d === 7, notGift: d !== 7, base: bx.base, lid: bx.lid,
        cls: 'pkm-pa-ser-d' + (d <= done ? ' pkm-pa-ser-on' : '') + (d === done + 1 && !full ? ' pkm-pa-ser-next' : '') + (d === 7 ? ' pkm-pa-ser-gift' : ''), aria: 'Jour ' + d + (d <= done ? ', fait' : '') })),
      status: full ? 'Bravo, 7 jours d’affilée : ta boîte mystère t’attend au PK shop !' : left === 1 ? 'Plus qu’un jour avant ta boîte mystère offerte !' : 'Encore ' + left + ' jours d’affilée avant ta boîte mystère offerte.',
      text: 'Récupère tes PA 7 jours d’affilée : au 7e jour, une boîte mystère t’est offerte (à ouvrir au PK shop). Ensuite, ça recommence : une nouvelle boîte à chaque série de 7 jours. Si tu oublies un jour, ta série repart du jour 1.'
    };
  };
  // Série affichée : celle qui sera comptée en récupérant les PA du jour, sinon la série en cours.
  const paStreakNow = s => { const n = paPending(s); return n ? n.streak : (Number(s.paStreak) || 0); };
  const paStreakText = s => { const k = paStreakNow(s), n = paPending(s); return (k > 1 ? k + ' jours d’affilée' : k === 1 ? '1er jour' : '—') + (n ? ' (à récupérer)' : ''); };
  // Rappel à l'ouverture, après l'animation d'entrée (sinon il expire derrière elle) ; de nouveau quand l'app revient
  // au premier plan un autre jour.
  paProto.paInit = function () {
    const raw = this.state || {};
    if (!paPending(raw) || raw.tuto !== 'done') return;
    let k = 0;
    const tell = () => {
      const intro = document.getElementById('pkm-intro');
      if (intro && intro.offsetParent !== null && k++ < 30) { setTimeout(tell, 300); return; }
      const t = this.st();
      if (!paPending(t) || t.tutoStep >= 0 || t.paClaim) return;
      this.setState({ toast: 'Tes PA du jour t’attendent : touche ton solde de PA pour les récupérer' });
      this.flash();
    };
    setTimeout(tell, 400);
    if (!paProto._paVis) {
      paProto._paVis = true;
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && paPending(this.st()) && this.st().tuto === 'done') this.forceUpdate ? this.forceUpdate() : this.setState({}); });
    }
  };
  // Fenêtre « Tes PA du jour » : le focus va sur « Récupérer mes PA », Échap la ferme, le focus revient au solde.
  const paDialogKeys = comp => {
    setTimeout(() => { const b = document.querySelector('.pkm-pa-claim-btn'); if (b) b.focus({ preventScroll: true }); }, 60);
    const key = ev => {
      if (!comp.st().paClaim) { document.removeEventListener('keydown', key); return; }
      if (ev.key === 'Escape') { comp.setState({ paClaim: false }); document.removeEventListener('keydown', key); const p = document.querySelector('header .pkm-pa-head'); if (p) p.focus(); }
      if (ev.key === 'Tab') {
        const els = [...document.querySelectorAll('section[aria-label="PA dispo aujourd’hui"] button')];
        if (!els.length) return;
        const i = els.indexOf(document.activeElement), j = ev.shiftKey ? (i <= 0 ? els.length - 1 : i - 1) : (i + 1) % els.length;
        ev.preventDefault(); els[j].focus();
      }
    };
    document.addEventListener('keydown', key);
  };
  // Récupérer : animation d'après la vidéo du porteur (récompense façon Brawl Stars) : éclat lumineux sur le bouton,
  // les gouttes de PA jaillissent, s'éparpillent puis volent en arc jusqu'au solde, qui grimpe à chaque goutte.
  let paFlyOn = false;
  paProto.paClaim = function () {
    const s = this.st(), n0 = paPending(s), n = n0 && paSrvGain > 0 ? Object.assign({}, n0, { gain: paSrvGain }) : n0;
    paSrvGain = 0;
    if (!n || paFlyOn) return;
    const from = document.querySelector('.pkm-pa-claim-btn'), to = document.querySelector('header .pkm-pa-bar') || document.querySelector('.pkm-pa-bar');
    const old = Number(s.pa) || 0, total = old + n.gain;
    // Boîte mystère offerte au 7e jour d'affilée (puis tous les 7 jours) : rangée avec les boîtes offertes du PK shop.
    // Super booster (050, skill.js) : un au 5ᵉ, 10ᵉ, 15ᵉ… jour d'affilée ; avec le serveur, skill_state fait foi ensuite.
    const sup = n.run > 0 && n.run % 5 === 0;
    this.setState({ superN: (Number(s.superN) || 0) + (sup ? 1 : 0), pa: total, paDay: paToday(), paAt: paNow(), paStreak: n.streak, paRun: n.run, myFree: (Number(s.myFree) || 0) + (n.gift ? 1 : 0), paClaim: false, paCount: paStill() || !from || !to ? null : old,
      toast: null });
    this.saveNow();
    const end = () => { paFlyOn = false; this.setState({ paCount: null, paGain: n.gain, toast: '+' + n.gain + ' PA · ' + (n.run > 1 ? n.run + ' jours d’affilée' : 'premier jour') + (n.gift ? ' · une boîte mystère offerte ! Ouvre-la au PK shop' : '') + (sup ? ' · un super booster de 300 PK t’attend dans Jeux !' : '') }); this.flash(); setTimeout(() => { if (this.st().paGain) this.setState({ paGain: 0 }); }, 2200); };
    if (paStill() || !from || !to) { end(); return; }
    paFlyOn = true;
    const drops = Math.min(14, Math.max(8, Math.round(n.gain / 2)));
    this.sfxPa(drops); // bruitage des PA du jour (sfx.js, 2026-11-01)
    paFly(from, to, drops, k => this.setState({ paCount: Math.round(old + n.gain * (k + 1) / drops) }), end);
  };
  // Gain de PK jusqu'au solde. Par défaut (0, 2026-11-26, soir, porteur : « je veux que l'animation des PK soit pareille
  // que l'animation des PA, mais avec une dominante jaune et non violette ») : exactement l'animation des PA du jour
  // (éclat, gemmes qui jaillissent et s'éparpillent puis volent en arc jusqu'au solde, qui monte à chaque gemme), avec
  // l'éclat et le halo des gemmes en jaune (.pkm-pafly-pk, games.css). La gerbe de gemmes qui repartait du solde à chaque
  // PK gagné (fx.js) reste retirée.
  // Autres propositions gardées pour essai (?pkfly=1 à 7) : 1 Compteur, 2 Une seule gemme, 3 Le gain s'envole, 4 Trait
  // de lumière (fins calmes avec halo doré), 5 Grappe, 6 Ruban, 7 Comète.
  const pkFlyMode = () => {
    let v = '';
    try { v = (/[?&]pkfly=(\d)/.exec(location.search) || [])[1] || ''; } catch (e) { v = ''; }
    return /^[0-7]$/.test(v) ? Number(v) : 0;
  };
  // Point d'un arc (courbe de Bézier quadratique) de p0 à p2 tiré vers c.
  const qb = (p0, c, p2, t) => (1 - t) * (1 - t) * p0 + 2 * (1 - t) * t * c + t * t * p2;
  // opts.img : image qui vole (gouttes des PA par défaut ; gemmes des PK pour le Safari, 2026-11-13).
  // opts.mode : 0 à 7 (voir pkFlyMode) ; absent = 0. opts.label : texte de la pastille du mode 3 (« +60 PK »).
  const paFly = (fromEl, toEl, count, hit, done, opts) => {
    const root = document.querySelector('.pkm-root') || document.body, R = root.getBoundingClientRect();
    const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
    const ax = a.left - R.left + a.width / 2, ay = a.top - R.top + a.height / 2, bx = b.left - R.left + 14, by = b.top - R.top + b.height / 2;
    const mode = (opts && opts.mode) || 0;
    const layer = document.createElement('div');
    // Gemmes des PK : reflet jaune comme les PK, pas violet comme les PA (2026-11-15, porteur).
    const calm = mode >= 1 && mode <= 4;
    layer.className = 'pkm-pafly' + (opts && /pk\.svg$/.test(opts.img || '') ? ' pkm-pafly-pk' : '') + (mode ? (calm ? ' pkm-pafly-calm' : ' pkm-pafly-tight') + ' pkm-pafly-m' + mode : ''); layer.setAttribute('aria-hidden', 'true');
    // Éclat en rayons au départ : seulement pour les anciennes animations (plus rien qui part dans tous les sens).
    if (!calm) {
      const burst = document.createElement('i');
      burst.className = 'pkm-pafly-burst'; burst.style.left = ax + 'px'; burst.style.top = ay + 'px';
      layer.appendChild(burst);
    }
    root.appendChild(layer);
    if (calm) { paFlyCalm(layer, toEl, count, hit, done, opts, mode, ax, ay, bx, by); return; }
    if (mode) { paFlyTight(layer, toEl, count, hit, done, opts, mode - 4, ax, ay, bx, by); return; }
    let left = count;
    for (let i = 0; i < count; i++) {
      const d = document.createElement('img');
      d.src = (opts && opts.img) || 'img/brand/pa.svg'; d.alt = ''; d.className = 'pkm-pafly-drop';
      d.style.left = (ax - 18) + 'px'; d.style.top = (ay - 18) + 'px';
      layer.appendChild(d);
      // Éparpillement (angle d'or, rayon variable), puis vol en arc vers le solde.
      const ang = i * 2.39996, rad = 46 + (i * 29) % 52, mx = Math.cos(ang) * rad, my = Math.sin(ang) * rad - 20;
      const tx = bx - ax, ty = by - ay, cx = (mx + tx) / 2 + 30, cy = Math.max(Math.min(my, ty) - 28, ty + 20 - (ay - by) * 0.1);
      const an = d.animate([
        { transform: 'translate(0, 0) scale(0.2) rotate(0deg)', opacity: 0 },
        { transform: 'translate(' + mx + 'px, ' + my + 'px) scale(1.25) rotate(' + ((i % 2 ? 1 : -1) * 20) + 'deg)', opacity: 1, offset: 0.28 },
        { transform: 'translate(' + mx + 'px, ' + (my + 8) + 'px) scale(1) rotate(0deg)', opacity: 1, offset: 0.42 },
        { transform: 'translate(' + cx + 'px, ' + cy + 'px) scale(0.9)', opacity: 1, offset: 0.72 },
        { transform: 'translate(' + tx + 'px, ' + ty + 'px) scale(0.55)', opacity: 0.9 }
      ], { duration: 1150, delay: 120 + i * 55, easing: 'cubic-bezier(0.45, 0, 0.55, 1)', fill: 'forwards' });
      an.onfinish = () => {
        d.remove();
        toEl.classList.remove('pkm-pa-bump'); void toEl.offsetWidth; toEl.classList.add('pkm-pa-bump');
        hit(count - left); left--;
        if (!left) { setTimeout(() => layer.remove(), 300); done(); }
      };
    }
  };
  // Gain calme (modes 1 à 4) : au plus un seul objet fait le trajet du gain au solde, sur un arc doux ; à l'arrivée, un
  // halo doré entoure le solde pendant qu'il monte jusqu'au nouveau total (hit à chaque étape, sans secousse).
  const paFlyCalm = (layer, toEl, count, hit, done, opts, mode, ax, ay, bx, by) => {
    const src = (opts && opts.img) || 'img/brand/pa.svg';
    const L = layer.getBoundingClientRect(), B = toEl.getBoundingClientRect();
    const tx = bx - ax, ty = by - ay, cx = tx * 0.45 + 36, cy = Math.min(0, ty) - 70;
    const ease = u => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    // Halo doré posé sur le solde, puis le solde compte en douceur (ms : durée du comptage).
    const climb = ms => {
      const g = document.createElement('i');
      g.className = 'pkm-pafly-glow';
      g.style.left = (B.left - L.left) + 'px'; g.style.top = (B.top - L.top) + 'px'; g.style.width = B.width + 'px'; g.style.height = B.height + 'px';
      layer.appendChild(g);
      let k = 0;
      const step = () => {
        hit(k); k++;
        if (k < count) setTimeout(step, ms / count);
        else { setTimeout(() => layer.remove(), 700); done(); }
      };
      step();
    };
    // Trajet d'un objet le long de l'arc (pop au départ, rétréci à l'arrivée).
    const fly = (el, w, h, s1, dur, then) => {
      el.style.left = (ax - w / 2) + 'px'; el.style.top = (ay - h / 2) + 'px';
      layer.appendChild(el);
      const ks = [{ transform: 'translate(0, 0) scale(0.2)', opacity: 0, offset: 0 },
        { transform: 'translate(0, -6px) scale(1.12)', opacity: 1, offset: 0.16 },
        { transform: 'translate(0, -4px) scale(1)', opacity: 1, offset: 0.26 }];
      for (let j = 1; j <= 10; j++) {
        const u = ease(j / 10);
        ks.push({ transform: 'translate(' + qb(0, cx, tx, u) + 'px, ' + qb(-4, cy, ty, u) + 'px) scale(' + (1 + (s1 - 1) * u) + ')', opacity: j === 10 ? 0.85 : 1, offset: 0.26 + 0.74 * j / 10 });
      }
      el.animate(ks, { duration: dur, easing: 'linear', fill: 'forwards' }).onfinish = () => { el.remove(); then(); };
    };
    if (mode === 1) { setTimeout(() => climb(950), 120); return; }
    if (mode === 2) {
      const d = document.createElement('img');
      d.src = src; d.alt = ''; d.className = 'pkm-pafly-drop pkm-pafly-one';
      d.style.width = d.style.height = '42px';
      fly(d, 42, 42, 0.55, 900, () => climb(700));
      return;
    }
    if (mode === 3) {
      const p = document.createElement('span');
      p.className = 'pkm-pafly-pill';
      const im = document.createElement('img'); im.src = src; im.alt = '';
      p.appendChild(im); p.appendChild(document.createTextNode((opts && opts.label) || ''));
      layer.appendChild(p);
      const w = p.offsetWidth || 96, h = p.offsetHeight || 36;
      fly(p, w, h, 0.35, 950, () => climb(700));
      return;
    }
    // 4 Trait de lumière : un seul trait doré (cœur blanc) qui file sur l'arc, sans rien d'autre qui bouge.
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'pkm-pafly-trail');
    const dd = 'M' + ax + ' ' + ay + ' Q' + (ax + cx) + ' ' + (ay + cy) + ' ' + bx + ' ' + by;
    const glowP = document.createElementNS(NS, 'path'), core = document.createElementNS(NS, 'path');
    glowP.setAttribute('d', dd); glowP.setAttribute('class', 'pkm-pafly-trail-glow');
    core.setAttribute('d', dd); core.setAttribute('class', 'pkm-pafly-trail-core');
    svg.appendChild(glowP); svg.appendChild(core); layer.appendChild(svg);
    let len = 400;
    try { len = core.getTotalLength() || 400; } catch (e) { /* longueur estimée */ }
    const seg = Math.max(60, len * 0.32);
    [glowP, core].forEach(pth => { pth.style.strokeDasharray = seg + ' ' + (len + seg); });
    const anim = pth => pth.animate([{ strokeDashoffset: seg, opacity: 1 }, { strokeDashoffset: -len * 0.98, opacity: 1, offset: 0.92 }, { strokeDashoffset: -len, opacity: 0 }],
      { duration: 720, easing: 'cubic-bezier(0.45, 0, 0.25, 1)', fill: 'forwards' });
    anim(glowP); anim(core).onfinish = () => { svg.remove(); climb(700); };
  };
  // Variantes regroupées (1 Grappe, 2 Ruban, 3 Comète) : toutes les gemmes suivent le même arc, du gain au solde ;
  // un anneau doré s'ouvre sur le solde à l'arrivée de la dernière.
  const paFlyTight = (layer, toEl, count, hit, done, opts, mode, ax, ay, bx, by) => {
    const src = (opts && opts.img) || 'img/brand/pa.svg';
    const tx = bx - ax, ty = by - ay;
    // Départ un peu au-dessus du gain ; arc tiré vers le haut et vers l'intérieur de l'écran.
    const sx = 0, sy = -34, cx = tx * 0.35 + 40, cy = Math.min(sy, ty) - 70;
    const path = t => [qb(sx, cx, tx, t), qb(sy, cy, ty, t)];
    const bump = () => { toEl.classList.remove('pkm-pa-bump'); void toEl.offsetWidth; toEl.classList.add('pkm-pa-bump'); };
    const ring = () => {
      const o = document.createElement('i');
      o.className = 'pkm-pafly-ring'; o.style.left = bx + 'px'; o.style.top = by + 'px';
      layer.appendChild(o);
    };
    const end = () => { ring(); setTimeout(() => layer.remove(), 520); done(); };
    const gem = (size, cls) => {
      const d = document.createElement('img');
      d.src = src; d.alt = ''; d.className = 'pkm-pafly-drop' + (cls ? ' ' + cls : '');
      d.style.width = d.style.height = size + 'px';
      d.style.left = (ax - size / 2) + 'px'; d.style.top = (ay - size / 2) + 'px';
      layer.appendChild(d);
      return d;
    };
    // Vol le long de l'arc : n points, l'écart (dx, dy) au départ se resserre jusqu'à 0 à l'arrivée.
    const flight = (dx, dy, t0, t1, D, s0, s1, rot) => {
      const ks = [], N = 7;
      for (let j = 0; j <= N; j++) {
        const u = j / N, e = u * u * (3 - 2 * u), p = path(e), f = 1 - e;
        ks.push({ transform: 'translate(' + (p[0] + dx * f) + 'px, ' + (p[1] + dy * f) + 'px) scale(' + (s0 + (s1 - s0) * e) + ') rotate(' + (rot * (1 - e)) + 'deg)', opacity: j === N ? 0.9 : 1, offset: (t0 + (t1 - t0) * u) / D });
      }
      return ks;
    };
    if (mode === 3) {
      // Comète : les petites gemmes se rejoignent au-dessus du gain, la grosse gemme apparaît et file au solde.
      const small = Math.min(count, 8), F = 360, GO = 430, FLY = 700, D = GO + FLY;
      for (let i = 0; i < small; i++) {
        const ang = i / small * Math.PI * 2, r = 38, d = gem(26);
        d.animate([
          { transform: 'translate(0, 0) scale(0.2)', opacity: 0 },
          { transform: 'translate(' + (Math.cos(ang) * r) + 'px, ' + (sy + Math.sin(ang) * r) + 'px) scale(1)', opacity: 1, offset: 0.45 },
          { transform: 'translate(0px, ' + sy + 'px) scale(0.5)', opacity: 0 }
        ], { duration: F, delay: i * 18, easing: 'cubic-bezier(0.3, 0, 0.6, 1)', fill: 'forwards' }).onfinish = function () { this.effect.target.remove(); };
      }
      const big = gem(54, 'pkm-pafly-big');
      big.animate([{ transform: 'translate(0px, ' + sy + 'px) scale(0)', opacity: 0, offset: 0 },
        { transform: 'translate(0px, ' + sy + 'px) scale(0)', opacity: 0, offset: (F - 60) / D },
        { transform: 'translate(0px, ' + sy + 'px) scale(1.25) rotate(-12deg)', opacity: 1, offset: (F + 20) / D },
        { transform: 'translate(0px, ' + (sy - 4) + 'px) scale(1) rotate(0deg)', opacity: 1, offset: GO / D }]
        .concat(flight(0, 0, GO, D, D, 1, 0.5, 0).slice(1)), { duration: D, easing: 'linear', fill: 'forwards' })
        .onfinish = () => {
          big.remove();
          // Le solde monte vite, gemme après gemme, pendant que l'anneau s'ouvre.
          ring(); let k = 0;
          const tick = () => { bump(); hit(k); k++; if (k < count) setTimeout(tick, 45); else { setTimeout(() => layer.remove(), 520); done(); } };
          tick();
        };
      // Traîne : 3 petites gemmes qui suivent la grosse.
      for (let i = 1; i <= 3; i++) {
        const d = gem(22 - i * 3), lag = i * 55;
        d.animate([{ transform: 'translate(0px, ' + sy + 'px) scale(0)', opacity: 0, offset: 0 },
          { transform: 'translate(0px, ' + sy + 'px) scale(0)', opacity: 0, offset: (GO + lag) / (D + lag) }]
          .concat(flight(0, 0, GO + lag, D + lag, D + lag, 0.9, 0.3, 0).slice(1).map(k => Object.assign(k, { opacity: 0.85 - i * 0.18 }))),
          { duration: D + lag, easing: 'linear', fill: 'forwards' }).onfinish = function () { this.effect.target.remove(); };
      }
      return;
    }
    let left = count;
    for (let i = 0; i < count; i++) {
      const d = gem(32);
      let ks, D;
      if (mode === 1) {
        // Grappe : gemmes serrées (rayon 12 à 24 px) au-dessus du gain, qui tournent ensemble, puis partent à la file.
        const ang = i * 2.39996, r = 12 + (i * 7) % 13, ox = Math.cos(ang) * r, oy = Math.sin(ang) * r * 0.8;
        const ang2 = ang + 0.9, ox2 = Math.cos(ang2) * r * 0.85, oy2 = Math.sin(ang2) * r * 0.7;
        const FORM = 280, HOLD = 520, GO = HOLD + i * 42, FLY = 640;
        D = GO + FLY;
        ks = [
          { transform: 'translate(0, 0) scale(0.2) rotate(0deg)', opacity: 0, offset: 0 },
          { transform: 'translate(' + ox + 'px, ' + (sy + oy) + 'px) scale(1.15) rotate(' + (i % 2 ? 14 : -14) + 'deg)', opacity: 1, offset: FORM / D },
          { transform: 'translate(' + ox2 + 'px, ' + (sy + oy2) + 'px) scale(1) rotate(0deg)', opacity: 1, offset: GO / D }
        ].concat(flight(ox2, oy2, GO, D, D, 1, 0.55, 0).slice(1));
      } else {
        // Ruban : petit saut hors du gain, puis la file part sur l'arc, chaque gemme 70 ms derrière la précédente.
        const w = (i % 2 ? 1 : -1) * (3 + (i % 3) * 2), HOP = 240, GO = HOP + i * 70, FLY = 760;
        D = GO + FLY;
        ks = [
          { transform: 'translate(0, 0) scale(0.2) rotate(0deg)', opacity: 0, offset: 0 },
          { transform: 'translate(' + w + 'px, ' + (sy - 6) + 'px) scale(1.15) rotate(' + (i % 2 ? 10 : -10) + 'deg)', opacity: 1, offset: HOP * 0.8 / D },
          { transform: 'translate(' + w + 'px, ' + sy + 'px) scale(1) rotate(0deg)', opacity: 1, offset: GO / D }
        ].concat(flight(w, 0, GO, D, D, 1, 0.55, 0).slice(1));
      }
      const an = d.animate(ks, { duration: D, easing: 'linear', fill: 'forwards' });
      an.onfinish = () => {
        d.remove(); bump();
        hit(count - left); left--;
        if (!left) end();
      };
    }
  };
  // Gain de PK avec exactement la même animation et le même bruit que les PA du jour (2026-11-13, porteur : « lorsque
  // l'on gagne des PK, je veux exactement la même animation et le même bruit que lorsqu'on gagne des PA ») : éclat, les
  // gemmes des PK jaillissent du gain (booster, pièce, Safari), s'éparpillent puis volent jusqu'au solde de PK, qui
  // monte à chaque gemme ; bruitage « Gouttes d'aura ». origin : élément, sélecteur CSS ou { getBoundingClientRect }.
  // Sans animation (mouvements réduits, solde introuvable) : solde mis à jour d'un coup.
  // Le solde ne fait que recevoir la part du gain déjà arrivée : un autre mouvement pendant le vol (achat au PK shop…)
  // n'est jamais effacé. server : le solde du serveur fait foi (compte connecté) ; s'il arrive pendant le vol, il
  // contient déjà le gain et l'animation ne touche plus au nombre.
  let pkFlyOn = false;
  paProto.pkFlyGain = function (origin, gain, from, final, after, server) {
    const climb = gain > 0 && final - from === gain;
    let added = 0, last = from, lost = false, ended = false;
    const put = target => {
      if (lost) return;
      const cur = Number(this.st().pk) || 0;
      if (cur !== last && server) { lost = true; return; }
      const v = climb ? cur + (target - added) : (cur !== last ? cur : final);
      added = target; last = v;
      this.setState({ pk: v });
    };
    const fin = () => {
      if (ended) return;
      ended = true; pkFlyOn = false;
      put(gain);
      this.setState({ pkGain: gain }); this.pkGainEnd(); this.flash(); if (after) after();
    };
    if (!(gain > 0) || paStill() || pkFlyOn) { fin(); return; }
    pkFlyOn = true;
    // Filet de sécurité : le gain est toujours versé, même si l'animation est interrompue.
    setTimeout(fin, 4500);
    // L'élément du gain apparaît au rendu suivant : on attend deux images avant de le mesurer.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (ended) return;
      const el = typeof origin === 'string' ? document.querySelector(origin) : origin;
      const to = document.querySelector('header .pkm-bal-pk') || document.querySelector('.pkm-bal-pk');
      const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (!r || !to || (!r.width && !r.height)) { fin(); return; }
      const drops = Math.min(14, Math.max(8, Math.round(gain / 2)));
      try { this.sfxPa(drops); } catch (e) { /* son coupé */ }
      // Solde qui monte gemme après gemme ; solde illimité (admin déverrouillé) : les gemmes volent, le nombre reste.
      paFly({ getBoundingClientRect: () => r }, to, drops, k => { if (climb && !ended) put(Math.round(gain * (k + 1) / drops)); }, fin, { img: 'img/brand/pk.svg', mode: pkFlyMode(), label: '+' + gain + ' PK' });
    }));
  };
  // Perte de PK (Safari éclair en Normal ou Difficile, 2026-11-13, porteur : « une animation d'enlèvement de PK si
  // l'utilisateur termine en négatif ») : le solde de l'en-tête tremble et rougit, des gemmes ternies s'en échappent,
  // tombent en tournoyant vers le résultat de la partie et s'éteignent ; le solde descend gemme après gemme, « −N PK »
  // en rouge sous le solde, petit bruit de perte (sfx.js, sfxLoss). Mêmes garde-fous que pkFlyGain (solde du serveur,
  // filet de sécurité, mouvements réduits : solde mis à jour d'un coup).
  paProto.pkFlyLoss = function (origin, loss, from, final, after, server) {
    const fall = loss > 0 && from - final === loss;
    let taken = 0, last = from, lost = false, ended = false;
    const put = target => {
      if (lost) return;
      const cur = Number(this.st().pk) || 0;
      if (cur !== last && server) { lost = true; return; }
      const v = fall ? Math.max(0, cur - (target - taken)) : (cur !== last ? cur : final);
      taken = target; last = v;
      this.setState({ pk: v });
    };
    const fin = () => {
      if (ended) return;
      ended = true; pkFlyOn = false;
      put(loss);
      const bal = document.querySelector('header .pkm-bal-pk');
      if (bal) bal.classList.remove('pkm-pk-hurt');
      this.setState({ pkGain: 0, pkLoss: loss > 0 ? loss : 0 }); this.pkGainEnd(); if (after) after();
    };
    if (!(loss > 0) || paStill() || pkFlyOn) { fin(); return; }
    pkFlyOn = true;
    setTimeout(fin, 4500);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (ended) return;
      const el = typeof origin === 'string' ? document.querySelector(origin) : origin;
      const from_ = document.querySelector('header .pkm-bal-pk') || document.querySelector('.pkm-bal-pk');
      const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (!r || !from_ || (!r.width && !r.height)) { fin(); return; }
      try { this.sfxLoss(); } catch (e) { /* son coupé */ }
      from_.classList.remove('pkm-pk-hurt'); void from_.offsetWidth; from_.classList.add('pkm-pk-hurt');
      const root = document.querySelector('.pkm-root') || document.body, R = root.getBoundingClientRect(), b = from_.getBoundingClientRect();
      const bx = b.left - R.left + 14, by = b.top - R.top + b.height / 2, ax = r.left - R.left + r.width / 2, ay = r.top - R.top + r.height / 2;
      const layer = document.createElement('div');
      layer.className = 'pkm-pafly'; layer.setAttribute('aria-hidden', 'true');
      root.appendChild(layer);
      const drops = Math.min(12, Math.max(6, Math.round(loss / 6)));
      let left = drops;
      for (let i = 0; i < drops; i++) {
        const d = document.createElement('img');
        d.src = 'img/brand/pk.svg'; d.alt = ''; d.className = 'pkm-pafly-drop pkm-pafly-lost';
        d.style.left = (bx - 18) + 'px'; d.style.top = (by - 18) + 'px';
        layer.appendChild(d);
        // Les gemmes sautent hors du solde, puis tombent en tournoyant vers le résultat de la partie et s'éteignent.
        const tx = ax - bx + ((i * 37) % 90 - 45), ty = ay - by + ((i * 23) % 40 - 20), jx = (i % 2 ? 1 : -1) * (14 + (i * 11) % 26);
        const an = d.animate([
          { transform: 'translate(0, 0) scale(0.9) rotate(0deg)', opacity: 1 },
          { transform: 'translate(' + jx + 'px, -26px) scale(1.05) rotate(' + (i % 2 ? 40 : -40) + 'deg)', opacity: 1, offset: 0.22 },
          { transform: 'translate(' + (tx * 0.6) + 'px, ' + (ty * 0.55) + 'px) scale(0.85) rotate(' + (i % 2 ? 200 : -200) + 'deg)', opacity: 0.9, offset: 0.7 },
          { transform: 'translate(' + tx + 'px, ' + ty + 'px) scale(0.3) rotate(' + (i % 2 ? 320 : -320) + 'deg)', opacity: 0 }
        ], { duration: 1100, delay: 80 + i * 70, easing: 'cubic-bezier(0.5, 0, 0.75, 0.4)', fill: 'forwards' });
        an.onfinish = () => {
          d.remove(); left--;
          put(Math.round(loss * (drops - left) / drops));
          if (!left) { setTimeout(() => layer.remove(), 200); fin(); }
        };
      }
    }));
  };
  // Choix du starter (didacticiel ou jeu d'évolution) : il devient aussi le compagnon de l'accueil.
  paProto.paChoose = function (line, quiet) {
    if (!PA_LINES[line]) return;
    const s = this.st(), n = PA_LINES[line][0], own = (s.pkOwn || []).indexOf(n) >= 0 ? s.pkOwn : (s.pkOwn || []).concat([n]);
    this.setState({ evo: { line: line, stage: 0 }, buddy: n, dexSel: n, pkOwn: own, toast: quiet ? null : paName(n) + ' est ton starter' });
    if (!quiet) this.flash();
  };
  // Évolution : 500 PA, puis 1 500 PA ; la nouvelle forme devient le compagnon.
  // Évolution et méga-évolution : depuis le 2026-10-28, chaque Pokémon se débloque dans le Pokédex (dex.js, dexUnlock),
  // avec la même animation d'évolution (paFx) quand sa forme précédente est déjà à toi.
  let paFxTimer = null;
  // L'évolution s'affiche en plein écran, au milieu de la partie visible (games.css, 2026-11-13, porteur : « que
  // l'utilisateur soit redirigé sur l'animation de l'évolution en direct pour ne pas qu'il la loupe »). Derrière le
  // calque, la page remonte sur le Pokédex dessiné : à la fin, on y voit la nouvelle forme.
  const paFxBehind = () => {
    const dev = document.querySelector('.pkm-dex-device') || document.querySelector('section[aria-label="Pokédex"]');
    if (dev) dev.scrollIntoView({ block: 'center', behavior: paStill() ? 'auto' : 'smooth' });
  };
  // 8,2 s depuis le 2026-11-01 (porteur : « 1 s de plus après les évolutions, on ne voit pas assez l'évolution ») :
  // mêmes instants qu'avant, la nouvelle forme reste 1 s de plus à l'écran (games.css, pkmEvo*).
  const PA_FX_MS = 8200;
  paProto.paFxRun = function (from, to, done) {
    // Toujours jouée, même avec « Réduire les animations » du téléphone ou les fonds « Calmes » (2026-11-11, porteur : « dès
    // qu'un utilisateur clique sur évolution ou méga-évolution, qu'il voie toute l'animation »).
    // Une animation de passage de grade encore ouverte passait par-dessus l'évolution (2026-11-01, soir, porteur : « pas
    // d'animation de méga-évolution pour Méga-Flagadoss ») : elle se ferme, l'évolution se voit en entier.
    this.setState(Object.assign({ paFx: { from: from, to: to, n: Date.now() } }, this.st().gradeUp ? { gradeUp: null } : {}));
    this.sfxEvo(); // son et musique d'évolution choisis (sfx.js, 2026-11-01)
    // Le calque est en plein écran, quel que soit l'endroit de l'appui (bouton de la fiche en bas, bouton vert du Pokédex
    // dessiné) ; la page remonte derrière lui sur le Pokédex (paFxBehind).
    requestAnimationFrame(() => requestAnimationFrame(paFxBehind));
    // 7,2 s (2026-10-31, porteur : « au moins 3 s de plus, et 2 s de plus pour voir la nouvelle évolution ») : la
    // nouvelle forme reste près de 3 s à l'écran avant la fin (games.css, pkmEvoTo).
    clearTimeout(paFxTimer);
    paFxTimer = setTimeout(() => { this.setState({ paFx: null }); done(); }, PA_FX_MS);
  };
  const paSprite = (n, still) => 'img/pokemon/' + n + (still ? '.png' : '.gif');
  // En-tête du Pokédex : solde de PA, série, choix du starter la première fois, animation d'évolution. La route
  // d'évolution, la fiche et la liste complète viennent de dex.js (vDex).
  paProto.vEvo = function (s) {
    const e = s.evo, still = paStill(), pa = Number(s.pa) || 0, b = s.buddy;
    const r = {
      // Logo des PA : la goutte d'âme ; ses orbes gravitent ici, là où les PA sont expliqués (fixe si mouvements réduits).
      paLogo: still ? 'img/brand/pa.svg' : 'img/brand/pa-anim.svg',
      // Série et gain : d'après les PA en attente s'il y en a (une série cassée n'est plus affichée comme en cours).
      pa: pa.toLocaleString('fr-FR'), streak: paStreakText(s),
      tomorrow: paPending(s) ? 'Récupère tes PA : +' + paPending(s).gain + ' PA, puis +' + paTomorrow(s, paPending(s).streak) + ' PA demain' : paNextText(s),
      rules: PA_RULES,
      choosing: !e, chosen: !!e, starters: [],
      // Écrans du Pokédex dessiné : ton compagnon à gauche, le solde de PA à droite.
      dexImg: paSprite(b, still), dexName: e ? paName(b) : 'Choisis ton starter',
      fx: !!s.paFx, fxFrom: s.paFx ? paSprite(s.paFx.from, still) : '', fxTo: s.paFx ? paSprite(s.paFx.to, still) : '',
      fxKey: 'evo-' + (s.paFx ? s.paFx.n : 0), fxText: s.paFx ? paName(s.paFx.from) + (PA_MEGA_IDS(s.paFx.to) ? ' méga-évolue…' : ' évolue…') : '',
      fxDone: s.paFx ? 'Félicitations ! ' + paName(s.paFx.from) + (PA_MEGA_IDS(s.paFx.to) ? ' a méga-évolué en ' : ' a évolué en ') + paName(s.paFx.to) + ' !' : ''
    };
    if (!e) r.starters = PA_STARTERS.map(([line, n]) => ({ name: paName(n), img: paSprite(n, still), pick: () => this.paChoose(line), aria: 'Choisir ' + paName(n) + ' comme starter' }));
    return r;
  };
  // En-tête : les PA à la place de la barre des tickets (les tickets restent dans le PK shop).
  const paBasePk = paProto.pkView;
  paProto.pkView = function (s) {
    const v = paBasePk.call(this, s), pa = Number(s.pa) || 0, shown = s.paCount !== null && s.paCount >= 0 ? s.paCount : pa, n = paPending(s);
    const openDex = () => { this.setState({ gameTab: 'dex' }); this.tab('market'); setTimeout(() => { const el = document.querySelector('section[aria-label="Pokédex"]'); if (el) el.scrollIntoView({ block: 'start', behavior: paStill() ? 'auto' : 'smooth' }); }, 520); };
    return Object.assign(v, { wrapCls: 'pkm-pk-tk', pa: Number(shown).toLocaleString('fr-FR'),
      paAria: 'Mes points d’Aura : ' + pa + ' PA.' + (n ? ' ' + n.gain + ' PA à récupérer' : ' Ouvrir Mes PA'),
      // Avec des PA à récupérer : « Tes PA du jour » ; sinon le solde ouvre le Pokédex, où les PA servent.
      // Sans PA à récupérer, le solde ouvre « Mes PA » : ce que sont les PA, comment les gagner, à quoi ils servent
      // (2026-10-31, porteur) ; le Pokédex s'ouvre depuis ce panneau.
      // Sans PA à récupérer, le solde ouvre « Mes points » sur l'onglet PA (points.js, 2026-11-23 ; avant : « Mes PA ») :
      // ce que sont les PA, comment les gagner, à quoi ils servent ; « Récupérer mes PA » reste la première action.
      openPa: () => { if (n) { this.setState({ paClaim: true }); paDialogKeys(this); } else this.ptsOpen('pa'); }, paReady: !!n,
      paCls: 'pkm-tk-bar pkm-pa-bar' + (s.paGain ? ' pkm-pa-pulse' : '') + (n ? ' pkm-pa-ready' : ''),
      claim: { open: !!(n && s.paClaim), gain: n ? '+' + n.gain + ' PA' : '', streak: n ? (n.streak > 1 ? n.streak + ' jours d’affilée' : 'Premier jour de ta série') : '',
        next: n ? 'Demain : +' + paTomorrow(s, n.streak) + ' PA si tu reviens' : '', keep: n ? paKeepText(s) : '', hasKeep: !!(n && paKeepText(s)), drop: paStill() ? 'img/brand/pa.svg' : 'img/brand/pa-anim.svg',
        go: () => this.paClaim(), close: () => this.setState({ paClaim: false }), dex: () => { this.setState({ paClaim: false }); openDex(); } } });
  };
  const paBaseRender = paProto.renderVals;
  paProto.renderVals = function () {
    const s = this.st(), r = paBaseRender.call(this);
    r.evo = r.ui.isGames ? this.vEvo(s) : { starters: [] };
    return r;
  };
