  // ——— Jeux : gagner des PK (2026-10-11, demande du porteur) ———
  // L'onglet « Marché » devient « Jeux » (manette) : deux mini-jeux gratuits pour gagner des PK. La recherche de
  // l'ancien Marché reste accessible depuis l'accueil (« Voir les N résultats ») et le scan : écran « search ».
  // - Booster PK : un booster offert, délai selon le grade (ci-dessous) ; il tremble, des ciseaux coupent le haut, puis le gain apparaît ; il contient 30 PK (40 %), 50 PK (30 %), 100 PK (15 %),
  //   200 PK (10 %) ou 500 PK (5 %) depuis le 2026-11-01 au soir. Taux fixés par le porteur, affichés dans l'app.
  // - Pile ou face : un lancer, délai selon le grade ; face « gemme PK » (gagnante) : +50 PK (30 avant le 2026-11-01 au soir), une chance sur deux ; face
  //   « cristal éteint » : rien.
  // La roulette (2026-10-12) est retirée le 2026-10-25 (porteur) : le jeu d'évolution (pa.js) prend sa place.
  // Les PK restent sans valeur en euros et ne s'achètent pas : ces jeux ne demandent aucun paiement (règles des PK).
  // Tirage avec crypto.getRandomValues ; dates des derniers tirages enregistrées avec la collection (« games »).
  // Ce module partage la portée des autres : ses noms commencent par GM_ ou gm.
  // Délais selon le grade (2026-10-28, porteur ; profile.js) : Booster PK toutes les 24 h (Recrue, Chasseur), 10 h,
  // 8 h, 6 h puis 4 h ; pièce fermée à la Recrue, puis toutes les 24 h, 10 h, 8 h, 6 h et 4 h.
  const GM_COIN_WIN = 50; // 0 ou 50 PK, une chance sur deux (2026-11-01 au soir, porteur ; 30 PK avant)
  const gmBoosterMs = self => self.perks().boosterH * 3600000;
  const gmCoinMs = self => (self.perks().coinH || 24) * 3600000;
  // Chances revues le 2026-11-01 au soir (porteur), puis le 2026-11-07 (porteur) : 30 PK 40 %, 50 PK 30 %, 100 PK 15 %,
  // 200 PK 10 %, 500 PK 5 % (87 PK en moyenne). Les mêmes sur le serveur (011_grades_v4.sql).
  const GM_TABLE = [[30, 40, 'Commun', '#9AA8C3'], [50, 30, 'Peu commun', '#5EE0CF'], [100, 15, 'Rare', '#A8B6FF'], [200, 10, 'Ultra rare', '#FFD60A'], [500, 5, 'Jackpot !', '#FF7AD9']];
  // Plus aucun tirage (2026-12-09, porteur, refus d'Apple pour « jeux de hasard ») : le Booster PK donne toujours 100 PK
  // (doublés pendant un 2XP PK), comme le serveur (050_jeux_sans_hasard.sql). GM_TABLE n'est plus utilisé pour les gains.
  const GM_BOOSTER = 100, GM_BOOSTER_BIG = 300, GM_BOOSTER_COLOR = '#FFD60A';
  // Superbooster (2026-12-09, porteur : « ouvre au moins 1 booster chaque jour pendant 5 j pour avoir un Superbooster
  // (300 PK) ») : série = jours d'affilée (heure de Paris) avec au moins une ouverture. Au bout de 5 jours, l'ouverture
  // suivante est un Superbooster (300 PK), puis la série repart à 0 (le jour du Superbooster ne compte pas). Un jour sans
  // booster remet la série à 0 ; un Superbooster gagné reste acquis. bRun : jours de la série (0 à 5) ; bDay : jour du
  // dernier booster (AAAA-MM-JJ). Avec le serveur (052_superbooster_jours.sql), skill_state fait foi.
  const gmDay = (ms) => { try { return new Date(ms == null ? Date.now() : ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }); } catch (e) { return new Date(ms == null ? Date.now() : ms).toISOString().slice(0, 10); } };
  const gmDayBefore = d => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); };
  const gmRun = s => {
    const r = Math.max(0, Math.min(5, Number(s.bRun) || 0));
    if (r >= 5) return 5;
    const today = gmDay();
    return s.bDay && (s.bDay === today || s.bDay === gmDayBefore(today)) ? r : 0;
  };
  // Série après une ouverture aujourd'hui (jack : Superbooster ouvert).
  const gmRunAfter = (s, jack) => {
    if (jack) return 0;
    const today = gmDay(), r = gmRun(s);
    return s.bDay === today ? r : s.bDay === gmDayBefore(today) ? r + 1 : 1;
  };
  const gmRand = () => {
    try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; } catch (e) { return Math.random(); }
  };
  // Tirage d'un booster : numéro de ligne de GM_TABLE (cumul des pourcentages).
  const gmDraw = (r, table) => { const t = table || GM_TABLE; let acc = 0; for (let i = 0; i < t.length; i++) { acc += t[i][1] / 100; if (r < acc) return i; } return 0; };
  const gmStill = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('pkm-calm'); } catch (e) { return true; } };
  const gmLeft = ms => {
    const h = Math.floor(ms / 3600000), m = Math.max(1, Math.ceil((ms % 3600000) / 60000));
    return h ? h + ' h ' + String(m === 60 ? 59 : m).padStart(2, '0') : m + ' min';
  };
  // Fête du gain (2026-11-07, porteur) : confettis dès 200 PK ; à 500 PK, confettis et feu d'artifice. Calque posé
  // sur toute la page, sans toucher (pointer-events: none), retiré à la fin ; rien si les animations sont limitées.
  const gmParty = win => {
    if (win < 200 || gmStill()) return;
    const big = win >= 500, cols = ['#FFD60A', '#FF5A5A', '#5EE0CF', '#A8B6FF', '#FF7AD9', '#7CF5FF', '#FFFFFF'];
    const pick = a => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a);
    let html = '';
    for (let i = 0; i < (big ? 110 : 70); i++) {
      html += '<i class="pkm-party-c' + (i % 3 === 0 ? ' pkm-party-r' : '') + '" style="left: ' + rnd(0, 100).toFixed(1) + '%; background: ' + pick(cols)
        + '; --x: ' + Math.round(rnd(-90, 90)) + 'px; --r: ' + Math.round(rnd(-720, 720)) + 'deg; animation-delay: ' + rnd(0, big ? 1.1 : 0.6).toFixed(2)
        + 's; animation-duration: ' + rnd(2.2, 3.4).toFixed(2) + 's"></i>';
    }
    if (big) {
      const spots = [[22, 24], [74, 18], [50, 34], [28, 46], [70, 44], [50, 14]];
      spots.forEach(([x, y], k) => {
        const c = pick(cols);
        html += '<span class="pkm-fw" style="left: ' + x + '%; top: ' + y + '%; animation-delay: ' + (0.25 + k * 0.42).toFixed(2) + 's; color: ' + c + '"><b></b>';
        for (let j = 0; j < 16; j++) html += '<i style="--a: ' + (j * 22.5) + 'deg"></i>';
        html += '</span>';
      });
    }
    const ov = document.createElement('div');
    ov.className = 'pkm-party'; ov.setAttribute('aria-hidden', 'true'); ov.innerHTML = html;
    document.body.appendChild(ov);
    setTimeout(() => ov.remove(), big ? 5200 : 4000);
  };
  // Superbooster (2026-12-30, porteur) : pluie de confettis et feu d'artifice d'un achat direct du PK shop, dès que le
  // booster s'ouvre et pendant que le gain apparaît.
  const gmSuperParty = () => gmParty(500);
  const gmProto = Component.prototype;
  // Prochain moment où le jeu est disponible (0 : maintenant).
  const gmWait = (at, every) => { const t = at ? Date.parse(at) : 0; return t ? Math.max(0, t + every - Date.now()) : 0; };
  let gmTick = null, gmTimers = [];
  const gmLater = (fn, ms) => { gmTimers.push(setTimeout(fn, ms)); };

  gmProto.gmOpenBooster = function () {
    const s = this.st(), g = s.games || {};
    if (g.bPhase && g.bPhase !== 'done' && g.bPhase !== 'idle') return;
    if (gmWait(g.boosterAt, gmBoosterMs(this)) > 0) return;
    // 2XP PK (xppk.js, 2026-11-08) : gain doublé pendant la durée achetée.
    const mul = typeof this.xpMul === 'function' ? this.xpMul() : 1;
    const run = gmRun(s), jack = run >= 5, base = jack ? GM_BOOSTER_BIG : GM_BOOSTER;
    const i = 0, win = base * mul, at = new Date().toISOString();
    const hist = [{ at: at, game: 'booster', pk: win }].concat(g.hist || []).slice(0, 20);
    const credit = () => {
      const t = this.st();
      this.setState({ toast: (jack ? 'Superbooster ! ' : '') + '+' + win.toLocaleString('fr-FR') + ' PK gagnés' + (mul > 1 ? ' (2XP PK)' : '') });
      // Gemmes qui volent jusqu'au solde, comme les PA du jour (pa.js, pkFlyGain, 2026-11-13).
      this.pkFlyGain('section[aria-label="Booster PK"] .pkm-gm-reveal', win, Number(t.pk) || 0, (Number(t.pk) || 0) + win);
    };
    // Enregistré tout de suite (une fermeture pendant l'animation ne rejoue pas le booster), crédité à la révélation.
    this.setState({ bRun: gmRunAfter(s, jack), bDay: gmDay(), games: Object.assign({}, g, { boosterAt: at, bWin: i, bMul: mul, bWon: win, bJack: jack, bPhase: gmStill() ? 'reveal' : 'shake', hist: hist }) });
    if (gmStill()) { credit(); return; }
    this.sfxBooster(3); // bruit d'ouverture (sfx.js, 2026-11-01), toujours le même air (gain fixe)
    gmLater(() => this.setState({ games: Object.assign({}, this.st().games, { bPhase: 'tear' }) }), 700);
    if (jack) gmLater(gmSuperParty, 1650);
    // Des ciseaux coupent le haut (1,15 s), le booster tombe, puis le gain apparaît.
    gmLater(() => { this.setState({ games: Object.assign({}, this.st().games, { bPhase: 'reveal' }) }); credit(); }, 2150);
  };
  // Jeu pas encore prêt (2026-11-08, porteur) : bouton « négatif » (sombre, sablier) qui dit combien de temps attendre,
  // selon le grade ; un appui le fait seulement trembler (2026-11-08, porteur : pas de message en dessous).
  gmProto.gmNo = function (which) {
    try { if (navigator.vibrate) navigator.vibrate([30, 40, 30]); } catch (e) { /* pas de vibreur */ }
    this.setState({ gmNoAt: Date.now(), gmNoWhich: which });
    setTimeout(() => { if (this.st().gmNoWhich === which) this.setState({ gmNoWhich: '' }); }, 600);
  };
  gmProto.vGames = function (s) {
    const g = s.games || {}, P = this.perks(), bw = gmWait(g.boosterAt, gmBoosterMs(this));
    const coinOpen = !!P.coinH;
    const bPhase = g.bPhase || 'idle', busyB = bPhase === 'shake' || bPhase === 'tear';
    // La série repart à 0 dès l'ouverture : pendant l'animation, c'est bJack qui garde les couleurs du Superbooster (2026-12-30).
    const sup = busyB ? !!g.bJack : gmRun(s) >= 5;
    return {
      pk: Number(s.pk || 0).toLocaleString('fr-FR'),
      b: {
        idle: bPhase === 'idle' || bPhase === 'done', shake: bPhase === 'shake', tear: bPhase === 'tear', reveal: bPhase === 'reveal',
        showPack: bPhase !== 'reveal', packClass: (bPhase === 'shake' ? 'pkm-gm-shake' : bPhase === 'tear' ? 'pkm-gm-tear' : 'pkm-gm-float') + (sup && bPhase !== 'reveal' ? ' pkm-gm-super' : ''),
        label: sup ? 'SUPERBOOSTER' : 'BOOSTER', sup: sup,
        prizePk: '+' + (g.bWon || GM_BOOSTER * (g.bMul || 1)).toLocaleString('fr-FR') + ' PK', prizeXp: (g.bMul || 1) > 1, prizeName: g.bJack ? 'Superbooster' : 'Booster PK', prizeColor: GM_BOOSTER_COLOR,
        prizeGlow: '0 0 0 2px ' + GM_BOOSTER_COLOR + ', 0 0 34px ' + GM_BOOSTER_COLOR, jackpot: !!g.bJack,
        ready: bw === 0 && !busyB, wait: bw > 0, dis: busyB, every: '1 offert toutes les ' + P.boosterH + ' h',
        button: busyB ? 'Ouverture…' : bw > 0 ? 'Tu dois attendre ' + gmLeft(bw) + ' pour rejouer' : sup ? 'Ouvrir mon Superbooster' : bPhase === 'reveal' ? 'Ouvrir un autre booster' : 'Ouvrir mon booster',
        btnCls: 'pkm-gm-go' + (bw > 0 && !busyB ? ' pkm-gm-go-no' + (s.gmNoWhich === 'b' ? ' pkm-gm-go-shake' : '') : ''), noIco: bw > 0 && !busyB,
        open: () => {
          if (bw > 0 && !busyB) { this.gmNo('b'); return; }
          if (bPhase === 'reveal') this.setState({ games: Object.assign({}, this.st().games, { bPhase: 'idle' }) }); this.gmOpenBooster();
        },
        again: () => this.setState({ games: Object.assign({}, this.st().games, { bPhase: 'idle' }) })
      },
      rules: 'Gratuit, sans achat ni hasard : les PK n’ont aucune valeur en euros et ne s’échangent pas, et chaque gain est fixe ou dépend seulement de ton jeu. Ton grade (' + P.name + ') : un Booster PK toutes les ' + P.boosterH + ' h' + (coinOpen ? ', Cartes éclair toutes les ' + P.coinH + ' h' : ', Cartes éclair au grade ' + this.perkGrade('coinH')) + ' ; plus ton grade monte, plus c’est souvent.',
      hist: (g.hist || []).slice(0, 5).map(h => ({ text: (h.game === 'booster' ? 'Booster' : h.game === 'wheel' ? 'Roulette (retirée)' : 'Pile ou face (retiré)') + ' · ' + this.d2(h.at.slice(0, 10)), pk: h.pk > 0 ? '+' + h.pk.toLocaleString('fr-FR') + ' PK' : h.pk < 0 ? '−' + Math.abs(h.pk).toLocaleString('fr-FR') + ' PK' : '0 PK', color: h.pk > 0 ? 'var(--pkm-accent)' : '#9AA8C3' })),
      hasHist: (g.hist || []).length > 0
    };
  };

  // L'onglet « Marché » (écran « market ») montre les jeux ; l'ancien Marché devient l'écran « search ».
  const gmBaseRender = gmProto.renderVals;
  gmProto.renderVals = function () {
    const s = this.st(), r = gmBaseRender.call(this), ui = r.ui;
    ui.isGames = s.screen === 'market';
    ui.isMarket = s.screen === 'search';
    if (ui.isGames) {
      Object.assign(ui, { title: 'Jeux', subtitle: 'Gagne des PK et fais évoluer ton Pokémon', hasSubtitle: true, hasSubRow: false });
      r.gm = this.vGames(s);
      // Deux rubriques (2026-11-10, porteur) : « Jeux à PK » (Booster PK, pile ou face) et « Pokédex » (le Pokédex, déplacé
      // tel quel). gameTab : 'pk' par défaut ; le Pokédex s'ouvre aussi depuis le compagnon, Mes PA ou le didacticiel.
      const dexOn = s.gameTab === 'dex';
      r.gtab = { isPk: !dexOn, isDex: dexOn, pkOn: String(!dexOn), dexOn: String(dexOn),
        pkCls: 'pkm-shop-tab' + (dexOn ? '' : ' pkm-shop-tab-on'), dexCls: 'pkm-shop-tab' + (dexOn ? ' pkm-shop-tab-on' : ''),
        goPk: () => this.setState({ gameTab: 'pk' }), goDex: () => this.setState({ gameTab: 'dex' }) };
      // Compte à rebours : nouveau rendu chaque minute tant que l'écran est ouvert.
      if (!gmTick) gmTick = setInterval(() => { if (this.st().screen === 'market') this.setState({ gmNow: Date.now() }); else { clearInterval(gmTick); gmTick = null; } }, 30000);
    } else { r.gm = GM_EMPTY; r.gtab = { isPk: false, isDex: false }; }
    r.unl = this.vUnlock(s);
    if (ui.isMarket) Object.assign(ui, { title: 'Recherche', subtitle: 'Toutes les cartes et le scellé', hasSubtitle: true, headerBig: false, headerDetail: true });
    return r;
  };
  const GM_EMPTY = { pk: '', b: {}, hist: [], hasHist: false };
  // Écran de recherche (l'ancien Marché) : on y vient de l'accueil ou du scan ; Retour ramène à l'écran d'avant.
  const gmBaseParent = gmProto.parentOf;
  gmProto.parentOf = function (sc) { return sc === 'search' ? 'home' : sc === 'sealed' || sc === 'releases' ? 'home' : sc === 'sets' ? 'collection' : gmBaseParent.call(this, sc); };
  gmProto.openSearch = function (q) { this.setState({ mq: q || '', mIds: null, mfilter: 'trend' }); this.push('search'); };
  // Lien direct vers la recherche : ?start=search (Retour ramène à l'accueil).
  const gmBaseSt = gmProto.st;
  gmProto.st = function () {
    const d = gmBaseSt.call(this), p = this.props || {};
    if (!(this.state && this.state.screen) && p.start === 'search') { d.screen = 'search'; d.stack = ['home']; }
    // ?start=pokedex (2026-11-10) : onglet Jeux, rubrique « Pokédex » (tests, liens).
    if (!(this.state && this.state.screen) && p.start === 'pokedex') { d.screen = 'market'; if (!(this.state && this.state.gameTab)) d.gameTab = 'dex'; }
    return d;
  };
