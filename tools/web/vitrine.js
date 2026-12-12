  // ——— Vitrine, « Pour trade », « À vendre » et « Je cherche » : étage 1 des échanges entre joueurs (2026-11-16, « go »
  // du porteur, docs/45-proposition-vitrine-pour-trade.md, décisions V1 à V6 par défaut) ———
  // Le porteur ajoute : « laisse le choix à l'utilisateur de mettre son prix de vente : soit il vend au prix qu'il
  // indique, soit il propose un trade ».
  //   - Fiche d'une carte de mon classeur : « Dans ma vitrine », « Pour trade », « À vendre » (prix choisi par le joueur,
  //     après « J'ai 18 ans ou plus »), pour chaque exemplaire (langue, état, note). Carte que je n'ai pas : « ♡ Je la
  //     cherche ». La vitrine (30 cartes) et la liste (50 cartes) restent sur l'appareil et partent au serveur
  //     (033_vitrine.sql : showcase_set, wants_set) ; une carte retirée du classeur sort de la vitrine.
  //   - Le coin des dresseurs › « Ma vitrine » (ex-onglet « Échanges » de Ma ligue, retiré le 2026-11-21) : mes cartes Pour trade ou à vendre, « Je cherche », échanges possibles.
  //   - Carte de dresseur : sa vitrine (étiquettes POUR TRADE et À VENDRE avec le prix), ce qu'il cherche, ce qui colle
  //     avec moi ; un appui sur une carte : « Je suis intéressé » ou « Je te propose une de mes cartes » (trade_send).
  //   - « Mes messages » : propositions avec les cartes, réponses « Ça m'intéresse » (accord), « Non merci », « Plus
  //     disponible » (trade_answer). Jamais de texte libre, jamais de paiement ; accord : rendez-vous sur le Discord de
  //     Dropicards pour organiser l'échange (2026-11-21, porteur).
  // Serveur sans 033 : un admin voit le fichier à installer, un joueur « bientôt ».
  const VT_MAX = 30, WANT_MAX = 50, VT_TTL = 60000;
  const VT_FILE = 'tools/supabase/install_024_a_034.sql';
  const vtOnline = () => typeof Cloud !== 'undefined' && Cloud.on() && Cloud.signedIn();
  const vtAdmin = () => typeof Cloud !== 'undefined' && Cloud.on() && Cloud.isAdmin && Cloud.isAdmin();
  const vtRef = (pid, g) => pid + '|' + (g.lang || 'FR') + '|' + (g.cond || 'NM') + '|' + (g.gr || '');
  const vtParse = ref => { const a = String(ref).split('|'); return { pid: a[0], lang: a[1] || 'FR', cond: a[2] || 'NM', gr: a[3] || '' }; };
  const vtPriceTxt = cents => (Number(cents) / 100).toLocaleString('fr-FR', { minimumFractionDigits: Number(cents) % 100 ? 2 : 0, maximumFractionDigits: 2 }) + ' €';
  const vtOld = () => (vtAdmin() ? 'Aperçu admin : les échanges ne sont pas encore installés sur le serveur. Colle ' + VT_FILE + ' dans Studio (SQL Editor › Run).' : 'Les échanges entre joueurs arrivent très bientôt.');
  const vtErrText = e => (e && e.code === 'network' ? 'Pas de réseau : réessaie dans un instant.' : e && e.code === 'not_installed' ? vtOld() : (e && e.message) || 'Une erreur est survenue. Réessaie dans un instant.');
  const vtProto = Component.prototype;
  // Lien du Discord de Dropicards (profile.js ; vide tant que le porteur ne l'a pas donné).
  const vtDiscord = () => { try { return String((SOCIAL_LINKS && SOCIAL_LINKS.discord) || ''); } catch (e) { return ''; } };

  // Exemplaires restants d'une carte, par langue, état et note (comme la fiche).
  const vtGroups = (s, pid) => {
    const g = new Map();
    (valLeft(s)[pid] || []).filter(c => c.left > 0).forEach(c => {
      const k = (c.lang || 'FR') + '|' + (c.cond || 'NM') + '|' + (gradeOf(c.gr) ? c.gr : '');
      g.set(k, (g.get(k) || 0) + c.left);
    });
    return [...g.entries()].map(([k, qty]) => { const [lang, cond, gr] = k.split('|'); return { lang: lang, cond: cond, gr: gr, qty: qty }; }).sort((a, b) => b.qty - a.qty);
  };
  // Carte vue dans une vitrine, un message ou une liste : visuel, nom, état, cote de l'exemplaire.
  vtProto.vtCard = function (id, lang, cond, gr) {
    let p = null;
    try { p = typeof TCG !== 'undefined' && TCG.item ? TCG.item(id) : null; } catch (e) { p = null; }
    if (!p) p = this.catalog().find(q => q.id === id) || null; // cartes de la démo
    const k = p ? this.cote(p) : null, G = gr ? gradeOf(gr) : null;
    const coef = this.valOn() ? (G ? valCoefG(lang || 'FR', cond || 'NM', gr) : valCoef(lang || 'FR', cond || 'NM')) : 1;
    const name = p ? p.name : 'Carte', img = p && p.img ? p.img : '';
    return { id: id, name: name, img: img, fallback: (p && p.fallback) || '', hasImg: !!img, noImg: !img, sub: p ? [p.setName, p.numShort].filter(Boolean).join(' · ') : '',
      cond: G ? gradeName(G) : (HOME_COND_AB[cond] || cond || 'NM'), condLong: G ? gradeName(G) + ' · ' + (lang || 'FR') : (cond === 'MT' ? 'Mint' : copyLabel({ type: 'card' }, cond || 'NM')) + ' · ' + (lang || 'FR'),
      value: k !== null && k !== undefined ? '≈ ' + this.coteTxt(k * coef) : '—', valueNum: k !== null && k !== undefined ? k * coef : null };
  };

  // ——— Données ———
  // Liste envoyée au serveur : les exemplaires de la vitrine encore dans le classeur (les autres en sortent).
  vtProto.vtItems = function (s) {
    const vit = s.vit || {}, out = [], keep = {};
    Object.keys(vit).forEach(ref => {
      const r = vtParse(ref), v = vit[ref] || {};
      if (!vtGroups(s, r.pid).some(g => g.lang === r.lang && g.cond === r.cond && g.gr === r.gr)) return;
      keep[ref] = v;
      out.push({ ref: ref, card_id: r.pid, name: vtName(r.pid), lang: r.lang, cond: r.cond, grade: r.gr || null, trade: !!v.t, sale: !!v.s, price: v.s ? v.p : null, deal_off: !!v.off });
    });
    return { items: out.slice(0, VT_MAX), keep: keep };
  };
  // Nom de la carte envoyé avec la vitrine (047) : texte de la notification « Je la cherche » chez les autres joueurs.
  const vtName = id => { let p = null; try { p = typeof TCG !== 'undefined' && TCG.item ? TCG.item(id) : null; } catch (e) { p = null; } return p && p.name ? String(p.name).slice(0, 80) : ''; };
  vtProto.vtSync = function () { clearTimeout(this.__vtT); this.__vtT = setTimeout(() => this.vtPush(), 500); };
  // Pseudo sur le serveur (2026-11-16, porteur : « Compte suspendu ou sans pseudo » en mettant une carte en vitrine) :
  // un compte créé dans Studio n'a pas de pseudo ; on y met celui du dresseur de l'appareil (sinon « Dresseur » et
  // 4 chiffres), une fois par session. Un compte vraiment suspendu reste refusé par le serveur.
  vtProto.vtEnsurePseudo = function (force) {
    if (!vtOnline()) return Promise.resolve(false);
    if (this.__vtPseudo && !force) return this.__vtPseudo;
    this.__vtPseudo = Cloud.profile().then(pr => {
      if (!pr) return false;
      if (pr.status === 'suspended') return 'suspended';
      if (pr.pseudo) return true;
      const t = this.st().trainer || {}, nick = String(t.name || '').replace(/\s+/g, ' ').trim().slice(0, 24);
      const p = nick.length >= 2 ? nick : 'Dresseur ' + String(1000 + Math.floor(Math.random() * 9000));
      return Cloud.setPseudo(p).then(() => true, () => false);
    }, () => false);
    return this.__vtPseudo;
  };
  const vtNoPseudo = e => !!(e && /sans pseudo|suspendu/i.test(e.message || ''));
  vtProto.vtPush = function (retry) {
    if (!vtOnline()) return Promise.resolve(null);
    return this.vtEnsurePseudo(!!retry).then(ok => {
      const s = this.st(), r = this.vtItems(s), body = JSON.stringify(r.items), wants = (s.wants || []).slice(0, WANT_MAX), wb = JSON.stringify(wants);
      if (Object.keys(r.keep).length !== Object.keys(s.vit || {}).length) this.setState({ vit: r.keep });
      const jobs = [];
      if (body !== this.__vtSentV) jobs.push(Cloud.rpc('showcase_set', { items: r.items }).then(() => {
        this.__vtSentV = body;
        // Accords annulés envoyés : la marque « off » n'a plus lieu d'être.
        const vit = Object.assign({}, this.st().vit || {}); let ch = false;
        Object.keys(vit).forEach(k => { if (vit[k] && vit[k].off) { vit[k] = Object.assign({}, vit[k]); delete vit[k].off; ch = true; } });
        if (ch) { this.__vtSentV = JSON.stringify(this.vtItems(Object.assign({}, this.st(), { vit: vit })).items); this.setState({ vit: vit }); }
      }));
      if (wb !== this.__vtSentW) jobs.push(Cloud.rpc('wants_set', { ids: wants }).then(() => { this.__vtSentW = wb; }));
      if (!jobs.length) return null;
      return Promise.all(jobs).then(() => { this.setState({ vtErr: '' }); return this.vtLoadState(true); }, e => {
        // Pseudo manquant : remis, puis un seul nouvel essai ; jamais le message brut du serveur à l'écran.
        if (vtNoPseudo(e) && !retry && ok !== 'suspended') return this.vtPush(true);
        this.setState({ vtErr: e && e.code === 'not_installed' ? 'old' : e && e.code === 'network' ? 'net' : vtNoPseudo(e) ? 'pseudo' : 'err' });
        if (vtNoPseudo(e)) {
          if (ok === 'suspended' && !this.__vtSuspTold) { this.__vtSuspTold = true; this.setState({ toast: 'Ton compte est suspendu : ta vitrine reste sur ton téléphone.' }); this.flash(); }
          return null;
        }
        if (e && e.code !== 'network' && e.code !== 'not_installed') { this.setState({ toast: vtErrText(e) }); this.flash(); }
        return null;
      });
    });
  };
  // Mon état (serveur) : majeur déclaré, âge, numéros et accords de mes cartes, demande et offre.
  vtProto.vtLoadState = function (force) {
    const s = this.st();
    if (!vtOnline() || this.__vtStBusy) return Promise.resolve(null);
    if (!force && s.vtSt && Date.now() - (s.vtSt.at || 0) < VT_TTL) return Promise.resolve(s.vtSt);
    this.__vtStBusy = true;
    return Cloud.rpc('trade_state', {}).then(d => {
      this.__vtStBusy = false;
      const mine = {};
      (d && Array.isArray(d.mine) ? d.mine : []).forEach(m => { mine[m.ref] = { sid: m.sid, deal: !!m.deal }; });
      const st = { at: Date.now(), adult: !!(d && d.adult), ageOk: !(d && d.age_ok === false), mine: mine, demand: (d && d.demand) || {}, supply: (d && d.supply) || {} };
      this.setState(Object.assign({ vtSt: st, vtErr: '' }, st.adult && !this.st().tradeAdult ? { tradeAdult: true } : {}));
      return st;
    }, e => {
      this.__vtStBusy = false;
      this.setState({ vtSt: Object.assign({}, this.st().vtSt || {}, { at: Date.now() }), vtErr: e && e.code === 'not_installed' ? 'old' : e && e.code === 'network' ? 'net' : 'err' });
      return null;
    });
  };
  vtProto.vtLoadMatches = function (force) {
    const s = this.st();
    if (!vtOnline() || (s.vtMatches && s.vtMatches.busy)) return;
    if (!force && s.vtMatches && Date.now() - (s.vtMatches.at || 0) < VT_TTL) return;
    this.setState({ vtMatches: Object.assign({}, s.vtMatches || {}, { busy: true }) });
    Cloud.rpc('trade_matches', { lim: 30 }).then(d => this.setState({ vtMatches: { at: Date.now(), busy: false, list: Array.isArray(d) ? d : [], err: '' } }),
      e => this.setState({ vtMatches: { at: Date.now(), busy: false, list: [], err: e && e.code === 'not_installed' ? 'old' : e && e.code === 'network' ? 'net' : 'err' } }));
  };
  // Une carte (fiche) : joueurs qui la cherchent, joueurs qui l'ont pour trade ou à vendre.
  vtProto.vtCardStat = function (id) {
    const c = (this.__vtCard = this.__vtCard || {}), x = c[id];
    if (x && (x.busy || Date.now() - x.at < VT_TTL)) return x;
    if (!vtOnline()) return null;
    c[id] = { busy: true, at: Date.now() };
    Cloud.rpc('trade_card', { card_id: id }).then(d => { c[id] = { at: Date.now(), wanted: Number(d && d.wanted) || 0, offered: Number(d && d.offered) || 0 }; this.setState({ vtTick: Date.now() }); },
      () => { c[id] = { at: Date.now(), err: true }; });
    return c[id];
  };

  // ——— Animation « la carte entre dans ma vitrine », façon vitrine de magasin (2026-11-16, porteur : à la place du
  // message du bas ; 3,6 s depuis le même soir ; refaite le 2026-11-18 : « fais rentrer la carte comme dans une vitrine
  // de magasin ») ———
  // Une devanture se pose : store rayé, enseigne « MA VITRINE » éteinte, grande vitre, trois présentoirs sur un tapis.
  // La carte se retourne et brille, l'étiquette (POUR TRADE, À VENDRE · prix) tombe dessus comme un tampon, puis la carte
  // s'éloigne vers la vitrine, traverse la vitre (onde et reflet sur le verre, « tink ») et se pose sur le présentoir du
  // milieu ; le spot s'allume, l'étiquette de prix bascule et se balance devant elle, l'enseigne clignote puis s'éclaire,
  // des étincelles partent, puis « Dans ta vitrine » et le nombre de cartes (N / 30). Présentoirs de côté : deux autres
  // cartes de ma vitrine, sinon des emplacements libres. La façade est un calque percé à l'endroit de la vitre (une
  // ombre portée peint le mur autour du trou) : une fois la vitre traversée, la carte passe derrière le verre.
  // Vibrations au tampon et à la pose, son doux si les sons sont activés. Calque sans toucher ; mouvement réduit : état
  // final seulement (vitrine.css).
  const VT_FX_MS = 3600;
  vtProto.vtFxSound = function () {
    try {
      if (typeof sfxMuted === 'function' && sfxMuted()) return;
      const ac = typeof sfxCtx === 'function' ? sfxCtx() : null;
      if (!ac) return;
      const t = ac.currentTime + 0.02, out = ac.destination;
      sfxThump(ac, out, t + 1.05, 0.32, 150, 60, 0.2);                                 // tampon
      sfxHiss(ac, out, t + 1.05, 0.08, 0.05, 'bandpass', 2400, 1200, 1.2);
      sfxHiss(ac, out, t + 1.5, 0.36, 0.03, 'bandpass', 700, 2600, 0.9, 0.14);          // envol vers la vitrine
      sfxBell(ac, out, 2637, t + 1.87, 0.45, 0.06, [1, 2.76], [1, 0.3]);                // la carte traverse la vitre
      sfxThump(ac, out, t + 2.16, 0.2, 230, 90, 0.14);                                  // posée sur le présentoir
      sfxHiss(ac, out, t + 2.26, 0.03, 0.07, 'highpass', 4200, 4200, 0.7);              // « clic » du spot
      sfxBell(ac, out, 1319, t + 2.45, 0.8, 0.09, [1, 2.76, 5.4], [1, 0.4, 0.15]);      // l'enseigne s'allume
      sfxBell(ac, out, 1760, t + 2.6, 1, 0.09, [1, 2.76, 5.4], [1, 0.4, 0.15]);
      sfxSparkle(ac, out, t + 2.3, t + 2.9, 7, 0.05, 2400);
    } catch (e) { /* son indisponible */ }
  };
  vtProto.vtFx = function (ref, kind, price) {
    if (typeof document === 'undefined') return;
    const vit = this.st().vit || {}, r = vtParse(ref), c = this.vtCard(r.pid, r.lang, r.cond, r.gr), n = Object.keys(vit).length;
    const host = document.getElementById('app') || document.body, old = document.querySelector('.pkm-vfx');
    if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'pkm-vfx pkm-vfx-' + kind;
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    const what = kind === 'trade' ? 'Pour trade dans ta vitrine' : kind === 'sale' ? 'En vente à ' + price : 'Dans ta vitrine';
    el.setAttribute('aria-label', c.name + ' : ' + what);
    const tagTxt = kind === 'trade' ? '⇄ POUR TRADE' : kind === 'sale' ? 'À VENDRE · ' + price : '✦ VITRINE';
    const tagCls = 'pkm-vt-badge pkm-vfx-tag' + (kind === 'sale' ? ' pkm-vt-badge-sale' : kind === 'trade' ? '' : ' pkm-vfx-tag-show');
    // Deux autres cartes de ma vitrine sur les présentoirs de côté (avec un visuel), sinon des emplacements libres.
    const others = Object.keys(vit).filter(k => k !== ref).map(k => { const q = vtParse(k); return this.vtCard(q.pid, q.lang, q.cond, q.gr); }).filter(x => x.hasImg).slice(0, 2);
    const side = i => '<div class="pkm-vfx-stand pkm-vfx-stand-' + (i ? 'r' : 'l') + '">' + (others[i] ? '<img alt="" class="pkm-vfx-side">' : '<span class="pkm-vfx-slot">+</span>') + '<i class="pkm-vfx-easel"></i></div>';
    const sparks = Array.from({ length: 14 }, (_, i) => '<i style="--a: ' + Math.round(i * 360 / 14) + 'deg; --d: ' + (54 + (i * 37) % 44) + 'px"></i>').join('');
    el.innerHTML = '<div class="pkm-vfx-veil"></div><div class="pkm-vfx-stage">'
      // Intérieur de la vitrine (derrière la carte une fois la vitre traversée).
      + '<div class="pkm-vfx-back" aria-hidden="true"><div class="pkm-vfx-wall"></div><i class="pkm-vfx-lamp"></i><i class="pkm-vfx-cone"></i>'
      + side(0) + side(1) + '<div class="pkm-vfx-stand pkm-vfx-stand-c"><i class="pkm-vfx-easel"></i></div><div class="pkm-vfx-carpet"></div><div class="pkm-vfx-warm"></div></div>'
      + '<div class="pkm-vfx-card" aria-hidden="true">' + (c.hasImg ? '<img alt="" class="pkm-vfx-main">' : '<span class="pkm-vt-noimg"></span>') + '<i class="pkm-vfx-shine"></i><em class="' + tagCls + '"></em><i class="pkm-vfx-ring"></i></div>'
      + '<div class="pkm-vfx-label" aria-hidden="true"><em></em></div>'
      // Façade percée : mur, vitre (reflets, onde au passage de la carte), cadre, appui, store, enseigne, trottoir.
      + '<div class="pkm-vfx-front" aria-hidden="true"><div class="pkm-vfx-hole"><i class="pkm-vfx-glass"></i><i class="pkm-vfx-glint"></i><i class="pkm-vfx-ripple"></i></div>'
      + '<i class="pkm-vfx-pil pkm-vfx-pil-l"></i><i class="pkm-vfx-pil pkm-vfx-pil-r"></i><i class="pkm-vfx-sill"></i><i class="pkm-vfx-street"></i>'
      + '<div class="pkm-vfx-awning"><i class="pkm-vfx-scallop"></i></div><div class="pkm-vfx-sign"><b>MA VITRINE</b></div></div>'
      + '<div class="pkm-vfx-sparks" aria-hidden="true">' + sparks + '</div>'
      + '<div class="pkm-vfx-text"><p class="pkm-vfx-what"></p><span class="pkm-vfx-count"></span></div></div>';
    el.querySelector('.pkm-vfx-tag').textContent = tagTxt;
    el.querySelector('.pkm-vfx-label em').textContent = tagTxt;
    const setImg = (im, x) => { im.onerror = () => { if (x.fallback && im.src.indexOf(x.fallback) < 0 && !/^drawn:/.test(x.fallback)) im.src = x.fallback; }; im.src = x.img; };
    if (c.hasImg) setImg(el.querySelector('.pkm-vfx-main'), c);
    else el.querySelector('.pkm-vfx-card .pkm-vt-noimg').textContent = c.name;
    el.querySelectorAll('.pkm-vfx-side').forEach((im, i) => setImg(im, others[i]));
    el.querySelector('.pkm-vfx-what').textContent = what;
    el.querySelector('.pkm-vfx-count').textContent = n + ' / ' + VT_MAX + ' dans ta vitrine';
    host.appendChild(el);
    this.vtFxSound();
    const buzz = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* pas de vibreur */ } };
    setTimeout(() => buzz(18), 1050);
    setTimeout(() => buzz([14, 50, 22]), 2160);
    setTimeout(() => el.remove(), VT_FX_MS);
  };

  // ——— Actions de la fiche ———
  vtProto.vtSet = function (vit) { this.setState({ vit: vit, vtEver: true }); this.vtSync(); };
  // Vitrine réservée (2026-12-09, porteur : « tu bloques la Vitrine pour tous ceux qui n'ont pas DropiPass ou alors
  // atteint le niveau Dresseur Pokémon ; il ne pourra même pas voir l'interface des boutons à cocher ») : grade qui
  // l'ouvre si celui du joueur ne suffit pas, sinon -1 (DropiPass, grade Dresseur Pokémon ou plus, admin déverrouillé).
  // Serveur : 053_vitrine_verrou.sql (showcase_set refuse les ajouts).
  vtProto.vtLockMin = function () {
    if (this.premOn && this.premOn()) return -1;
    const i = this.shopGrade ? this.shopGrade() : 5, min = PF_GRADES.findIndex(g => g.vitrine);
    return min < 0 || i >= min ? -1 : min;
  };
  vtProto.vtLockOpen = function () { const min = this.vtLockMin(); if (min >= 0) this.setState({ shopLock: { g: min, kind: 'vit' }, toast: null }); };
  vtProto.vtLockView = function () {
    const min = this.vtLockMin();
    // Même voile que le calendrier JCC et l'historique du prix (2026-12-11, porteur) : contenu flouté, cadenas jaune,
    // « Débloquer » qui ouvre « Accès verrouillé » (grade et DropiPass).
    const store = typeof storeApp !== 'undefined' && storeApp, g = PF_GRADES[min] ? PF_GRADES[min].name : '';
    return min < 0 ? { lockShow: false } : { lockShow: true, lockTitle: 'Ma vitrine',
      lockSub: store || min < 0 ? 'Débloquée au grade ' + g : 'Réservé au DropiPass ou au grade ' + g, lockBtn: 'Débloquer',
      // Logos à la suite du texte (2026-12-12, porteur) : DropiPass, puis l'emblème du grade quand le grade débloque aussi.
      lockDp: !store, lockGrade: true, lockGradeImg: 'img/grades/grade-' + (min + 1) + '.svg',
      lockAria: 'Ma vitrine verrouillée : débloquée au grade ' + g + (store ? '' : ' ou avec le DropiPass'), lockOpen: () => this.vtLockOpen() };
  };
  vtProto.vtToggle = function (ref, what) {
    if (this.vtLockMin() >= 0) { this.vtLockOpen(); return; }
    const s = this.st(), vit = Object.assign({}, s.vit || {}), v = vit[ref] ? Object.assign({}, vit[ref]) : null;
    const full = !v && Object.keys(vit).length >= VT_MAX;
    if (full) { this.setState({ toast: 'Ta vitrine peut montrer 30 cartes au plus : retire une carte avant d’en ajouter une.' }); this.flash(); return; }
    if (what === 'show') {
      if (v) delete vit[ref]; else vit[ref] = {};
      this.vtSet(vit);
      if (!v) this.vtFx(ref, 'show');
      return;
    }
    if (s.vtSt && s.vtSt.ageOk === false) { this.setState({ toast: 'Les échanges sont ouverts à partir de 15 ans.' }); this.flash(); return; }
    const w = v || {};
    if (what === 'trade') { w.t = !w.t; vit[ref] = w; this.vtSet(vit); if (w.t) this.vtFx(ref, 'trade'); return; }
    if (what === 'sale') {
      if (w.s) { delete w.s; delete w.p; vit[ref] = w; this.vtSet(vit); this.setState({ vtPriceRef: null }); return; }
      if (!s.tradeAdult) { this.setState({ vtAdultAsk: ref, vtPriceRef: null }); return; }
      this.vtPriceOpen(ref);
    }
  };
  vtProto.vtPriceOpen = function (ref) {
    const s = this.st(), r = vtParse(ref), c = this.vtCard(r.pid, r.lang, r.cond, r.gr), v = (s.vit || {})[ref];
    const def = v && v.s ? v.p : c.valueNum ? Math.max(1, Math.round(c.valueNum)) : '';
    this.setState({ vtPriceRef: ref, vtPriceIn: def === '' ? '' : String(def).replace('.', ','), vtAdultAsk: null });
  };
  vtProto.vtAdultYes = function () {
    const ref = this.st().vtAdultAsk;
    if (!vtOnline()) { this.setState({ toast: 'Connecte-toi à ton compte Dropicards pour vendre une carte.' }); this.flash(); return; }
    Cloud.rpc('trade_adult_confirm', {}).then(() => { this.setState({ tradeAdult: true, vtAdultAsk: null }); if (ref) this.vtPriceOpen(ref); },
      e => { this.setState({ vtAdultAsk: null, toast: vtErrText(e) }); this.flash(); });
  };
  vtProto.vtSavePrice = function () {
    const s = this.st(), ref = s.vtPriceRef;
    if (!ref) return;
    const n = Number(String(s.vtPriceIn || '').replace(/\s|€/g, '').replace(',', '.'));
    if (!(n >= 1 && n <= 100000)) { this.setState({ toast: 'Prix de vente : de 1 € à 100 000 €.' }); this.flash(); return; }
    const p = Math.round(n * 100) / 100, vit = Object.assign({}, s.vit || {});
    if (!vit[ref] && Object.keys(vit).length >= VT_MAX) { this.setState({ toast: 'Ta vitrine peut montrer 30 cartes au plus.' }); this.flash(); return; }
    vit[ref] = Object.assign({}, vit[ref] || {}, { s: true, p: p });
    this.setState({ vtPriceRef: null });
    this.vtSet(vit);
    this.vtFx(ref, 'sale', vtPriceTxt(Math.round(p * 100)));
  };
  vtProto.vtUndeal = function (ref) {
    const vit = Object.assign({}, this.st().vit || {});
    if (!vit[ref]) return;
    vit[ref] = Object.assign({}, vit[ref], { off: true });
    const st = this.st().vtSt;
    if (st && st.mine && st.mine[ref]) this.setState({ vtSt: Object.assign({}, st, { mine: Object.assign({}, st.mine, { [ref]: Object.assign({}, st.mine[ref], { deal: false }) }) }) });
    this.vtSet(vit);
  };
  vtProto.vtWant = function (id) {
    const w = (this.st().wants || []).slice(), i = w.indexOf(id);
    if (i >= 0) w.splice(i, 1);
    else if (w.length >= WANT_MAX) { this.setState({ toast: 'Ta liste « Je cherche » peut contenir 50 cartes au plus.' }); this.flash(); return; }
    else w.unshift(id);
    // Ajout : petite animation du cœur (2026-12-05, porteur) à la place du message du bas ; retrait : message court.
    this.setState(Object.assign({ wants: w, vtEver: true }, i >= 0 ? { toast: 'Retirée de « Je cherche »' } : {}));
    if (i >= 0) this.flash(); else this.vtHeartFx(id);
    this.vtSync();
  };
  // Animation « Je la cherche » (2026-12-05, porteur : « une petite animation avec le cœur pour montrer qu'elle est dans
  // sa vitrine ») : la carte apparaît au centre, un grand cœur bat et l'entoure de petits cœurs, puis carte et cœur
  // filent vers « Le coin des dresseurs » de la barre du bas (Ma vitrine › Je cherche), qui bat à son tour. 1,9 s ; un
  // appui la ferme ; sans animation si le téléphone limite les mouvements (message seul).
  vtProto.vtHeartFx = function (id) {
    if (typeof document === 'undefined') return;
    let still = false;
    try { still = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { still = false; }
    const c = this.vtCard(id), host = document.getElementById('app') || document.body, old = document.querySelector('.pkm-hfx');
    if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'pkm-hfx' + (still ? ' pkm-hfx-still' : '');
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('aria-label', c.name + ' ajoutée à « Je cherche »');
    const heart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-10-9.4C.4 8.4 2.3 4.5 6 4.5c2.3 0 3.9 1.3 4.9 2.9 1-1.6 2.6-2.9 4.9-2.9 3.7 0 5.6 3.9 4 7.1C19.5 16.4 12 21 12 21z"/></svg>';
    const bits = Array.from({ length: 10 }, (_, k) => '<i style="--a: ' + Math.round(k * 36) + 'deg; --d: ' + (62 + (k * 23) % 30) + 'px; --s: ' + (0.6 + (k % 3) * 0.22).toFixed(2) + '">' + heart + '</i>').join('');
    el.innerHTML = '<div class="pkm-hfx-veil"></div><div class="pkm-hfx-fly"><div class="pkm-hfx-card">' + (c.hasImg ? '<img alt="">' : '<span class="pkm-vt-noimg"></span>') + '</div>'
      + '<span class="pkm-hfx-heart">' + heart + '</span><span class="pkm-hfx-bits" aria-hidden="true">' + bits + '</span></div>'
      + '<p class="pkm-hfx-txt"><b>Ajoutée à « Je cherche »</b><span>Le coin des dresseurs › Ma vitrine. Tu seras prévenu dès qu’un dresseur la propose.</span></p>';
    const im = el.querySelector('.pkm-hfx-card img');
    if (im) { im.onerror = () => { im.style.visibility = 'hidden'; }; im.src = c.img; }
    host.appendChild(el);
    // Cible : l'onglet « Le coin des dresseurs » de la barre du bas (sinon le bas de l'écran).
    const nav = document.querySelector('nav[aria-label="Navigation principale"] button.pkm-coin-navbtn'), fly = el.querySelector('.pkm-hfx-fly');
    const fr = fly.getBoundingClientRect(), nr = nav ? nav.getBoundingClientRect() : { left: innerWidth / 2 - 10, top: innerHeight - 30, width: 20, height: 20 };
    fly.style.setProperty('--tx', Math.round(nr.left + nr.width / 2 - (fr.left + fr.width / 2)) + 'px');
    fly.style.setProperty('--ty', Math.round(nr.top + nr.height / 2 - (fr.top + fr.height / 2)) + 'px');
    try { if (navigator.vibrate) navigator.vibrate(18); } catch (e) { /* pas de vibreur */ }
    let done = false;
    const end = () => { if (done) return; done = true; el.classList.add('pkm-hfx-out'); setTimeout(() => el.remove(), 260); };
    if (nav && !still) setTimeout(() => { nav.classList.remove('pkm-hfx-beat'); void nav.offsetWidth; nav.classList.add('pkm-hfx-beat'); setTimeout(() => nav.classList.remove('pkm-hfx-beat'), 700); }, 1550);
    el.addEventListener('click', end);
    setTimeout(end, still ? 1600 : 1950);
  };

  // ——— Fiche d'une carte ———
  const VT_SW = on => 'pkm-nt-sw' + (on ? ' pkm-nt-on' : '');
  vtProto.vVitFiche = function (s) {
    const off = { show: false, groups: [], wantShow: false };
    const p = this.catalog().find(q => q.id === s.fiId);
    if (!p || p.type === 'sealed' || !vtOnline()) return off;
    const groups = vtGroups(s, p.id), st = s.vtSt || {}, vit = s.vit || {}, ageOk = st.ageOk !== false, stat = this.vtCardStat(p.id);
    if (!groups.length) {
      const on = (s.wants || []).indexOf(p.id) >= 0, n = stat && stat.offered ? stat.offered : 0;
      return { show: false, groups: [], wantShow: true, wantOn: on ? 'true' : 'false', wantCls: 'pkm-vt-want' + (on ? ' pkm-vt-want-on' : ''),
        wantLabel: on ? '♥ Dans « Je cherche »' : '♡ Je la cherche', wantToggle: () => this.vtWant(p.id),
        // 2026-12-04 (porteur) : une fois cochée, on dit où la retrouver (Le coin des dresseurs › Ma vitrine › Je cherche).
        wantSub: on ? 'Retrouve-la dans Le coin des dresseurs › Ma vitrine, rubrique « Je cherche »' + (n ? ' : ' + n + ' joueur' + (n > 1 ? 's l’ont' : ' l’a') + ' pour trade ou à vendre.' : '. Tu seras prévenu dès qu’un dresseur la propose.')
          : n ? n + ' joueur' + (n > 1 ? 's l’ont' : ' l’a') + ' pour trade ou à vendre' : 'Ajoute-la à ta liste : tu verras qui l’a pour trade ou à vendre.' };
    }
    // Vitrine verrouillée : ni interrupteurs ni prix, seulement la ligne verrouillée (un appui : « Accès verrouillé »).
    const lockV = this.vtLockView();
    if (lockV.lockShow) return Object.assign({ show: false, groups: [], wantShow: false }, lockV);
    const many = groups.length > 1;
    const list = groups.map(g => {
      const ref = vtRef(p.id, g), v = vit[ref], c = this.vtCard(p.id, g.lang, g.cond, g.gr), mine = (st.mine || {})[ref];
      const deal = !!(mine && mine.deal && !(v && v.off)), priceOpen = s.vtPriceRef === ref, adultAsk = s.vtAdultAsk === ref;
      return {
        label: c.condLong + (g.qty > 1 ? ' · ×' + g.qty : ''), hasLabel: many || !!g.gr,
        show: { on: v ? 'true' : 'false', cls: VT_SW(!!v), toggle: () => this.vtToggle(ref, 'show') },
        trade: { on: v && v.t ? 'true' : 'false', cls: VT_SW(!!(v && v.t)), toggle: () => this.vtToggle(ref, 'trade') },
        sale: { on: v && v.s ? 'true' : 'false', cls: VT_SW(!!(v && v.s)) + (v && v.s ? ' pkm-vt-sw-sale' : ''), toggle: () => this.vtToggle(ref, 'sale'),
          sub: v && v.s ? 'Prix demandé : ' + vtPriceTxt(Math.round(v.p * 100)) + ' · cote ' + c.value : 'Au prix que tu choisis (18 ans et plus)' },
        canTrade: ageOk, editPrice: () => this.vtPriceOpen(ref), hasEdit: !!(v && v.s) && !priceOpen,
        priceOpen: priceOpen, priceIn: s.vtPriceIn || '', onPrice: e => this.setState({ vtPriceIn: String((e && e.target && e.target.value) || '').slice(0, 12) }),
        priceSave: () => this.vtSavePrice(), priceCancel: () => this.setState({ vtPriceRef: null }), priceHint: 'Cote Dropicards de cet exemplaire : ' + c.value,
        adultAsk: adultAsk, adultYes: () => this.vtAdultYes(), adultNo: () => this.setState({ vtAdultAsk: null }),
        deal: deal, undeal: () => this.vtUndeal(ref)
      };
    });
    const n = st.demand && st.demand[p.id] ? Number(st.demand[p.id]) : stat && stat.wanted ? stat.wanted : 0;
    const note = s.vtErr === 'old' ? vtOld() : !ageOk ? 'Les échanges sont ouverts à partir de 15 ans : tu peux montrer ta carte dans ta vitrine.' : '';
    return { show: true, groups: list, wantShow: false, demand: n ? '🔎 ' + n + ' joueur' + (n > 1 ? 's cherchent' : ' cherche') + ' cette carte' : '', hasDemand: n > 0,
      note: note, hasNote: !!note, foot: 'Dropicards ne vend rien et ne prend aucun paiement : l’échange ou la vente se fait entre joueurs.' };
  };
  const vtBaseFi = vtProto.fiView;
  vtProto.fiView = function (s) { const r = vtBaseFi.call(this, s); r.vt = r.open ? this.vVitFiche(s) : { show: false, groups: [], wantShow: false }; return r; };

  // (« Ma ligue › Échanges » retiré le 2026-11-21, porteur : « supprime complètement Échanges » ; la même interface reste
  // dans Le coin des dresseurs › Ma vitrine, coin.js.)
  vtProto.vtTabLoad = function (force) { this.vtPush(); this.vtLoadState(force); this.vtLoadMatches(force); };
  vtProto.vTradeTab = function (s) {
    const st = s.vtSt || {}, vit = s.vit || {}, online = vtOnline(), m = s.vtMatches || {};
    const mine = Object.keys(vit).filter(ref => vit[ref] && (vit[ref].t || vit[ref].s)).map(ref => {
      const r = vtParse(ref), v = vit[ref], c = this.vtCard(r.pid, r.lang, r.cond, r.gr), dm = st.demand && st.demand[r.pid] ? Number(st.demand[r.pid]) : 0;
      const deal = !!(st.mine && st.mine[ref] && st.mine[ref].deal && !v.off);
      return Object.assign({}, c, { trade: !!v.t && !deal, sale: !!v.s && !deal, deal: deal, price: v.s ? vtPriceTxt(Math.round(v.p * 100)) : '',
        demand: dm ? dm + ' le cherche' + (dm > 1 ? 'nt' : '') : '', hasDemand: dm > 0, open: () => this.fiOpen(r.pid, { from: 'binder' }), aria: c.name + ', ' + c.condLong + '. Ouvrir la fiche' });
    });
    const wants = (s.wants || []).map(id => {
      const c = this.vtCard(id, 'FR', 'NM', ''), n = st.supply && st.supply[id] ? Number(st.supply[id]) : 0;
      return Object.assign({}, c, { have: n ? n + (n > 1 ? ' l’ont' : ' l’a') : '', hasHave: n > 0, open: () => this.fiOpen(id), aria: c.name + (n ? ', ' + n + ' joueur(s) l’ont' : '') + '. Ouvrir la fiche' });
    });
    const T = this.tiers();
    const matches = (Array.isArray(m.list) ? m.list : []).map(x => {
      const g = T[Math.max(0, Math.min(T.length - 1, Number(x.grade) || 0))], ava = typeof avMini === 'function' ? avMini(x.avatar) : null;
      const has = Number(x.has) || 0, wn = Number(x.wants) || 0;
      const text = [has ? 'a ' + has + ' carte' + (has > 1 ? 's' : '') + ' que tu cherches' : '', wn ? 'cherche ' + wn + ' de tes cartes' : ''].filter(Boolean).join(' · ');
      return { pseudo: x.pseudo || '—', text: text, n: String(has + wn), gImg: g.sym, hasAva: !!ava, noAva: !ava,
        ava: ava || { bg: '', char: '', poke: {}, pokeStyle: '', hasPoke: false, acc: {}, accStyle: '', hasAcc: false },
        open: () => this.pcOpen({ id: x.id, pseudo: x.pseudo, grade: x.grade, avatar: x.avatar || null }, 'PL', 0), aria: (x.pseudo || '—') + ' ' + text + '. Voir sa vitrine' };
    });
    const err = s.vtErr === 'old' || m.err === 'old' ? vtOld() : !online ? 'Connecte-toi à ton compte Dropicards pour échanger avec les joueurs de ta ligue.' : m.err === 'net' ? 'Pas de réseau : les échanges possibles s’afficheront dès que tu seras connecté.' : '';
    const lockT = this.vtLockView();
    return Object.assign({
      show: true, msg: err, hasMsg: !!err,
      vitCount: lockT.lockShow ? '🔒' : Object.keys(vit).length + ' / ' + VT_MAX,
      mine: mine, hasMine: mine.length > 0 && !lockT.lockShow, noMine: !mine.length && !lockT.lockShow, mineEmpty: 'Ouvre une carte de ton classeur et active « Pour trade » ou « À vendre » : elle apparaît ici et dans ta vitrine.',
      wants: wants, hasWants: wants.length > 0, noWants: !wants.length, wantCount: wants.length + ' / ' + WANT_MAX, wantsEmpty: 'Dans la fiche d’une carte que tu n’as pas, touche « ♡ Je la cherche ».',
      matches: matches, hasMatches: matches.length > 0, noMatches: !matches.length && online && s.vtErr !== 'old' && m.err !== 'old',
      matchesEmpty: m.busy ? 'Recherche des échanges possibles…' : 'Pas encore d’échange possible : plus il y a de cartes Pour trade et de « Je cherche », plus il y en aura.',
      refresh: () => this.vtTabLoad(true),
      rules: 'Dropicards n’est pas une plateforme de vente : il montre qui veut échanger ou vendre quoi. Pas de texte libre, pas de paiement dans l’app ; la vente ou l’échange se fait entre joueurs, sous leur responsabilité.'
    }, lockT);
  };

  // ——— Carte de dresseur : sa vitrine ———
  const vtBasePc = vtProto.pcOpen;
  vtProto.pcOpen = function (e, unit, pts) {
    vtBasePc.call(this, e, unit, pts);
    const id = e && e.id;
    this.setState({ pcVit: id ? { id: id, busy: vtOnline(), data: null, err: '' } : null, tcs: null });
    if (!id || !vtOnline()) return;
    if (!this.st().vtSt) this.vtLoadState(false);
    Cloud.rpc('player_showcase', { target: id }).then(d => { const c = this.st().pcVit; if (c && c.id === id) this.setState({ pcVit: Object.assign({}, c, { busy: false, data: d || null }) }); },
      err => { const c = this.st().pcVit; if (c && c.id === id) this.setState({ pcVit: Object.assign({}, c, { busy: false, err: err && err.code === 'not_installed' ? 'old' : err && err.code === 'network' ? 'net' : /plus dans la ligue/.test((err && err.message) || '') ? 'gone' : 'err' }) }); });
  };
  vtProto.vPcVit = function (s) {
    const c = s.pcVit, sd = s.pcCard && s.pcCard.seed;
    if (!c || !sd || c.id !== sd.id || c.err === 'gone') return { show: false, items: [], wants: [] };
    const ses = typeof Cloud !== 'undefined' && Cloud.session ? Cloud.session() : null;
    const d = c.data || {}, me = !!sd.me || !!(d && d.me) || !!(ses && ses.uid && ses.uid === sd.id), myWants = s.wants || [];
    const owned = id => vtGroups(s, id).length > 0;
    const items = (Array.isArray(d.items) ? d.items : []).map(x => {
      const cd = this.vtCard(x.card_id, x.lang, x.cond, x.grade), avail = (x.trade || x.sale) && !x.deal, wanted = !me && myWants.indexOf(x.card_id) >= 0;
      return Object.assign({}, cd, { trade: !!x.trade && !x.deal, sale: !!x.sale && !x.deal, deal: !!x.deal, price: x.sale ? vtPriceTxt(x.price_cents) : '',
        wanted: wanted && avail, cls: 'pkm-vt-cd' + (wanted && avail ? ' pkm-vt-cd-want' : '') + (x.deal ? ' pkm-vt-cd-deal' : ''),
        open: () => (me ? this.fiOpen(x.card_id, { from: 'binder' }) : this.setState({ tcs: { owner: { id: sd.id, pseudo: sd.pseudo }, it: x, pick: null } })),
        aria: cd.name + ', ' + cd.condLong + (x.trade ? ', pour trade' : '') + (x.sale ? ', à vendre ' + vtPriceTxt(x.price_cents) : '') + (x.deal ? ', échange en cours' : '') });
    });
    const wants = (Array.isArray(d.wants) ? d.wants : []).slice(0, 12).map(id => Object.assign({}, this.vtCard(id, 'FR', 'NM', ''), { have: !me && owned(id), cls: 'pkm-vt-mini' + (!me && owned(id) ? ' pkm-vt-mini-have' : '') }));
    const hf = Number(d.has_for_me) || 0, wm = Number(d.wants_mine) || 0;
    const match = !me && (hf || wm) ? [hf ? 'Il a ' + hf + ' carte' + (hf > 1 ? 's' : '') + ' que tu cherches' : '', wm ? 'il cherche ' + wm + ' de tes cartes' : ''].filter(Boolean).join(' et ') : '';
    const note = c.busy ? 'Chargement de la vitrine…' : c.err === 'old' ? vtOld() : c.err === 'net' ? 'Pas de réseau : la vitrine s’affichera une fois connecté.' : c.err ? 'La vitrine n’est pas disponible pour le moment.' : '';
    // Ma propre carte de dresseur sans accès (2026-12-10, porteur : « la personne qui n'a plus les droits ne peut plus
    // accéder à sa vitrine tant qu'elle ne l'a pas débloquée ») : ses cartes restent visibles chez les autres, mais pas
    // pour elle ; la ligne verrouillée les remplace.
    if (me && this.vtLockMin() >= 0) return Object.assign({ show: true, isMe: true, title: 'Ma vitrine', count: '', items: [], hasItems: false, empty: false, emptyText: '',
      wants: wants, hasWants: wants.length > 0, wantsTitle: 'Je cherche', wantsCount: (Array.isArray(d.wants) ? d.wants.length : 0) + ' carte' + ((Array.isArray(d.wants) ? d.wants.length : 0) > 1 ? 's' : ''),
      match: '', hasMatch: false, note: '', hasNote: false }, this.vtLockView());
    return { show: true, isMe: me, title: me ? 'Ma vitrine' : 'Sa vitrine', count: items.length ? items.length + ' carte' + (items.length > 1 ? 's' : '') : '',
      items: items, hasItems: items.length > 0, empty: !c.busy && !c.err && !items.length, emptyText: me ? 'Ta vitrine est vide : ouvre une carte de ton classeur et active « Dans ma vitrine ».' : 'Pas encore de carte dans sa vitrine.',
      wants: wants, hasWants: wants.length > 0, wantsTitle: me ? 'Je cherche' : 'Il cherche', wantsCount: (Array.isArray(d.wants) ? d.wants.length : 0) + ' carte' + ((Array.isArray(d.wants) ? d.wants.length : 0) > 1 ? 's' : ''),
      match: match, hasMatch: !!match, note: note, hasNote: !!note };
  };
  const vtBaseCard = vtProto.vPlayerCard;
  vtProto.vPlayerCard = function (s) { const r = vtBaseCard.call(this, s); r.vit = r.open ? this.vPcVit(s) : { show: false, items: [], wants: [] }; return r; };

  // ——— Fiche d'une carte d'un autre joueur : « Je suis intéressé », « Je te propose une de mes cartes » ———
  vtProto.vtMyTrade = function (s) {
    const st = s.vtSt || {}, vit = s.vit || {};
    return Object.keys(vit).filter(ref => vit[ref] && vit[ref].t && st.mine && st.mine[ref] && !st.mine[ref].deal).map(ref => {
      const r = vtParse(ref); return Object.assign({ ref: ref, sid: st.mine[ref].sid }, this.vtCard(r.pid, r.lang, r.cond, r.gr));
    });
  };
  vtProto.vtSend = function (kind) {
    const t = this.st().tcs;
    if (!t || t.busy) return;
    if (!vtOnline()) { this.setState({ toast: 'Connecte-toi à ton compte Dropicards.' }); this.flash(); return; }
    const offer = kind === 'offer' ? this.vtMyTrade(this.st()).find(x => x.sid === t.pick) : null;
    if (kind === 'offer' && !offer) { this.setState({ toast: 'Choisis une de tes cartes Pour trade.' }); this.flash(); return; }
    this.setState({ tcs: Object.assign({}, t, { busy: true }) });
    Cloud.rpc('trade_send', { target: t.owner.id, kind: kind, card_sid: t.it.sid, offer_sid: offer ? offer.sid : null }).then(r => {
      const q = this.st().qmState;
      this.setState(Object.assign({ tcs: null, toast: (kind === 'offer' ? 'Proposition envoyée à ' : 'Message envoyé à ') + t.owner.pseudo + ' : réponse dans « Mes messages »' },
        q && r && r.left != null ? { qmState: Object.assign({}, q, { left: Number(r.left), at: Date.now() }) } : {}));
      this.flash();
    }, e => { const c = this.st().tcs; if (c) this.setState({ tcs: Object.assign({}, c, { busy: false }) }); this.setState({ toast: vtErrText(e) }); this.flash(); });
  };
  vtProto.vTradeSheet = function (s) {
    const t = s.tcs;
    if (!t || !t.it) return { open: false, offers: [] };
    const x = t.it, c = this.vtCard(x.card_id, x.lang, x.cond, x.grade), st = s.vtSt || {}, ageOk = st.ageOk !== false;
    const avail = (x.trade || x.sale) && !x.deal, mineT = x.trade && avail ? this.vtMyTrade(s) : [];
    const pick = mineT.find(o => o.sid === t.pick);
    const price = x.sale ? vtPriceTxt(x.price_cents) : '';
    return {
      open: true, close: () => this.setState({ tcs: null }), aria: c.name + ' de ' + t.owner.pseudo,
      title: 'Carte de ' + t.owner.pseudo, card: c, trade: !!x.trade && avail, sale: !!x.sale && avail, deal: !!x.deal, price: price,
      priceNote: x.sale ? 'Prix demandé par ' + t.owner.pseudo + ' : ' + price + ' · cote Dropicards ' + c.value : 'Cote Dropicards ' + c.value,
      canAct: avail && ageOk && !t.busy, busy: !!t.busy,
      interest: () => this.vtSend('interest'), interestLabel: x.sale && !x.trade ? '👋 Je suis intéressé (' + price + ')' : '👋 Je suis intéressé',
      canOffer: avail && ageOk && !!x.trade, hasOffers: mineT.length > 0,
      offers: mineT.map(o => Object.assign({}, o, { on: o.sid === t.pick ? 'true' : 'false', cls: 'pkm-vt-pick' + (o.sid === t.pick ? ' pkm-vt-pick-on' : ''), pick: () => this.setState({ tcs: Object.assign({}, this.st().tcs, { pick: o.sid }) }),
        aria: 'Proposer ' + o.name + ' (' + o.condLong + ')' })),
      lacksOffers: avail && ageOk && !!x.trade && !mineT.length, offer: () => this.vtSend('offer'), offerLabel: pick ? '⇄ Proposer ma carte ' + pick.name : 'Choisis une de tes cartes ci-dessus', offerOff: !pick || !!t.busy,
      noOffers: 'Mets d’abord une de tes cartes « Pour trade » (fiche d’une carte de ton classeur) pour la proposer en échange.',
      // Ouverte depuis la recherche de Ma vitrine : lien vers la carte de dresseur du joueur (sa vitrine).
      hasOwner: !s.pcCard, ownerLabel: 'Voir la carte de dresseur de ' + t.owner.pseudo,
      openOwner: () => { const o = t.owner; this.setState({ tcs: null }); this.pcOpen({ id: o.id, pseudo: o.pseudo, grade: o.grade, avatar: o.avatar || null }, 'PL', 0); },
      note: x.deal ? 'Échange ou vente en cours avec un autre joueur.' : !ageOk ? 'Les échanges sont ouverts à partir de 15 ans.' : !avail ? 'Cette carte est seulement montrée dans sa vitrine.'
        : 'Si ' + t.owner.pseudo + ' accepte, vous vous retrouvez sur le Discord Dropicards pour organiser l’échange. Dropicards ne prend aucun paiement : la vente ou l’échange se fait entre joueurs.'
    };
  };

  // ——— « Mes messages » : propositions avec les cartes ———
  const VT_CODES = { interest: '👋 Je suis intéressé par ta carte', offer: '⇄ Je te propose un échange', deal_yes: '👍 Ça m’intéresse', deal_no: '🙅 Non merci', gone: 'Plus disponible' };
  vtProto.qmTradeAnswer = function (it, code) {
    const box = this.st().qmBox;
    if (!box || this.st().qmReplyBusy) return;
    this.setState({ qmReplyBusy: it.id + ':' + code });
    Cloud.rpc('trade_answer', { msg_id: it.id, code: code }).then(r => {
      const b = this.st().qmBox || box, deal = !!(r && r.deal);
      this.setState({ qmReplyBusy: '', qmBox: Object.assign({}, b, { items: (b.items || []).map(m => (m.id === it.id ? Object.assign({}, m, { replied: code, deal: deal }) : m)) }),
        toast: deal ? '🤝 D’accord avec ' + (it.pseudo || 'ce joueur') + ' : vos cartes sont marquées « d’accord »' : 'Réponse envoyée à ' + (it.pseudo || 'ce joueur') });
      this.flash();
      if (deal) this.vtLoadState(true);
    }, e => { this.setState({ qmReplyBusy: '', toast: vtErrText(e) }); this.flash(); });
  };
  const vtBaseBox = vtProto.vQmBox;
  vtProto.vQmBox = function (s) {
    const r = vtBaseBox.call(this, s), raw = s.qmBox && Array.isArray(s.qmBox.items) ? s.qmBox.items : [], rb = s.qmReplyBusy || '';
    (r.items || []).forEach((v, i) => {
      const it = raw[i];
      v.isTrade = false; v.tcards = []; v.hasDeal = false; v.swapCls = 'pkm-qm-swap'; v.dealText = ''; v.dealNote = ''; v.discord = ''; v.hasDiscord = false; v.noDiscord = false; v.safeNote = '';
      if (!it || !/^(interest|offer|answer)$/.test(it.kind || '')) return;
      const snap = x => (x ? Object.assign(this.vtCard(x.card_id, x.lang, x.cond, x.grade), { tag: x.sale && !x.trade ? 'À vendre · ' + vtPriceTxt(x.price_cents) : x.trade ? 'Pour trade' : '' }) : null);
      const card = snap(it.card), offer = snap(it.offer), ans = it.kind === 'answer';
      // Proposition reçue : « card » = ma carte, « offer » = la sienne. Réponse reçue : « card » = la sienne, « offer » = la mienne.
      const theirs = ans ? card : offer, mine = ans ? offer : card;
      v.isTrade = true;
      v.text = ans ? 'Réponse à ta proposition : ' + (VT_CODES[it.code] || '') : it.kind === 'interest' ? VT_CODES.interest + (it.card && it.card.sale && !it.card.trade ? ' (à vendre ' + vtPriceTxt(it.card.price_cents) + ')' : '') : VT_CODES.offer;
      v.tcards = [theirs ? Object.assign({ who: ans ? 'Sa carte' : 'Sa carte proposée' }, theirs) : null, mine ? Object.assign({ who: ans ? 'Ta carte' : 'Ta carte' }, mine) : null].filter(Boolean)
        .map(cd => Object.assign(cd, { sub2: [cd.cond, cd.value, cd.tag].filter(Boolean).join(' · ') }));
      v.swapCls = 'pkm-qm-swap' + (v.tcards.length > 1 ? ' pkm-qm-swap2' : '');
      // Une proposition se répond par ses 3 boutons ; une réponse reçue ne se répond plus (messages rapides retirés le
      // 2026-11-21) : en cas d'accord, rendez-vous sur le Discord.
      v.replies = []; v.hasReplies = false; v.replied = ''; v.hasReplied = false;
      if (!ans) {
        const done = !!it.replied;
        v.replies = done ? [] : ['deal_yes', 'deal_no', 'gone'].map(code => ({ label: VT_CODES[code], aria: VT_CODES[code] + ' : répondre à ' + (it.pseudo || 'ce joueur'),
          cls: 'pkm-qm-chip pkm-qm-chip-s' + (code === 'deal_yes' ? ' pkm-qm-chip-yes' : '') + (rb === it.id + ':' + code ? ' pkm-qm-busy' : ''), pick: () => this.qmTradeAnswer(it, code) }));
        v.hasReplies = !done;
        v.replied = done ? 'Tu as répondu « ' + (VT_CODES[it.replied] || it.replied) + ' »' : ''; v.hasReplied = done;
      }
      const sale = !!(it.card && it.card.sale && !it.offer);
      v.hasDeal = !!it.deal;
      v.dealText = (sale ? 'Vente d’accord avec ' : 'Échange d’accord avec ') + (it.pseudo || 'ce joueur');
      // Mise en relation (2026-11-21, porteur : « mettre en relation les deux joueurs et leur donner rendez-vous sur
      // notre Discord pour réaliser l'échange ») : lien du Discord de Dropicards (SOCIAL_LINKS, profile.js).
      const dsc = vtDiscord();
      v.dealNote = 'Vos cartes sont marquées « d’accord » dans vos vitrines. Retrouve ' + (it.pseudo || 'ce dresseur') + ' sur le Discord Dropicards (donne-lui ton pseudo Dropicards) pour organiser l’échange.';
      v.discord = dsc; v.hasDiscord = !!dsc; v.noDiscord = !dsc;
      v.safeNote = 'Ne donne jamais ton adresse ni tes coordonnées bancaires : préfère un échange en main propre dans un lieu public ou une boutique.';
    });
    return r;
  };

  // ——— « Mes messages » : Reçus et Envoyés, modifier ou supprimer un message ———
  // 2026-11-25, porteur : « dans l'endroit où on envoie les messages, on ait la possibilité de supprimer un message ou
  // bien de le modifier ». Serveur 041 (tools/supabase/041_messages_modifier.sql) : quick_msg_sent, trade_edit,
  // trade_answer_edit, trade_delete. Règles (serveur) : ma proposition se modifie tant que l'autre n'a pas répondu
  // (« Je suis intéressé » ou « Je te propose une de mes cartes », carte proposée), 5 fois au plus ; supprimée sans
  // réponse, elle disparaît pour les deux ; avec une réponse, de ma liste seulement. Ma réponse se change ou se retire
  // (un accord annulé libère les cartes). Un message reçu se retire de ma liste seulement. Toujours sans texte libre.
  const qmV41 = s => !!(s.qmBox && Number(s.qmBox.v) >= 41);
  const QM_ICON = { edit: 'M4 20h4l10.5-10.5a2.1 2.1 0 0 0-4-4L4 16v4z', del: 'M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5' };
  const vtBaseOpen = vtProto.qmOpen;
  vtProto.qmOpen = function () {
    this.setState({ qmTabK: 'in', qmEdit: null, qmDel: null, qmSent: null, qmSentErr: '' });
    return vtBaseOpen.call(this);
  };
  vtProto.qmSetTab = function (k) {
    this.setState({ qmTabK: k, qmEdit: null, qmDel: null });
    if (k === 'out') this.qmLoadSent();
  };
  vtProto.qmLoadSent = function () {
    if (!vtOnline()) return Promise.resolve(null);
    this.setState({ qmSentBusy: true, qmSentErr: '' });
    return Cloud.rpc('quick_msg_sent', { lim: 30 }).then(d => {
      const items = d && Array.isArray(d.items) ? d.items.filter(it => /^(interest|offer|answer)$/.test(it && it.kind || '')) : [];
      this.setState({ qmSent: { items: items }, qmSentBusy: false, qmSentErr: '' });
    }, e => this.setState({ qmSentBusy: false, qmSentErr: e && e.code === 'network' ? 'net' : e && e.code === 'not_installed' ? 'old' : 'err' }));
  };
  // Une action (modifier, supprimer) puis les deux listes relues ; la vitrine est relue si un accord a pu changer.
  vtProto.qmAct = function (rpc, args, okText) {
    if (this.st().qmActBusy) return;
    this.setState({ qmActBusy: rpc + ':' + args.msg_id });
    Cloud.rpc(rpc, args).then(r => {
      this.setState({ qmActBusy: '', qmEdit: null, qmDel: null, toast: typeof okText === 'function' ? okText(r || {}) : okText }); this.flash();
      this.qmLoadBox();
      if (this.st().qmTabK === 'out') this.qmLoadSent();
      if (rpc !== 'trade_edit') this.vtLoadState(true);
    }, e => { this.setState({ qmActBusy: '' , toast: vtErrText(e) }); this.flash(); });
  };
  // Bouton d'action (Modifier, Supprimer) sous un message.
  const qmActBtn = (k, label, aria, pick, busy) => ({ label: label, aria: aria, pick: pick, icon: QM_ICON[k], cls: 'pkm-qm-act pkm-qm-act-' + k + (busy ? ' pkm-qm-busy' : '') });
  // Champs ajoutés à chaque message (valeurs par défaut).
  const qmExtra = v => Object.assign(v, { isEdited: false, acts: [], hasActs: false, editing: false, ed: { title: '', opts: [], showPick: false, picks: [], noPicks: false, noPicksText: '', hasSave: false, save: null, saveOff: true, saveLabel: '', cancel: null, note: '' },
    asking: false, ask: { text: '', yes: null, yesLabel: '', no: null, busy: false } });
  // Changer ma réponse : les 3 réponses, la mienne cochée ; un appui sur une autre l'enregistre.
  vtProto.qmAnswerEd = function (s, propId, cur, pseudo, editsLeft) {
    const busy = s.qmActBusy || '';
    return { title: 'Changer ta réponse à ' + pseudo, opts: ['deal_yes', 'deal_no', 'gone'].map(code => ({ label: VT_CODES[code], on: code === cur ? 'true' : 'false',
      cls: 'pkm-qm-chip pkm-qm-chip-s' + (code === 'deal_yes' ? ' pkm-qm-chip-yes' : '') + (code === cur ? ' pkm-qm-sent' : '') + (busy === 'trade_answer_edit:' + propId ? ' pkm-qm-busy' : ''),
      pick: () => (code === cur ? this.setState({ qmEdit: null }) : this.qmAct('trade_answer_edit', { msg_id: propId, code: code },
        r => (r.deal ? '🤝 Réponse changée : d’accord avec ' + pseudo : 'Réponse changée : ' + pseudo + ' verra « Modifié »'))) })),
      showPick: false, picks: [], noPicks: false, noPicksText: '', hasSave: false, save: null, saveOff: true, saveLabel: '',
      cancel: () => this.setState({ qmEdit: null }),
      note: (cur === 'deal_yes' ? 'Quitter « Ça m’intéresse » annule l’accord et libère vos cartes. ' : '') + 'Encore ' + editsLeft + ' modification' + (editsLeft > 1 ? 's' : '') + ' possible' + (editsLeft > 1 ? 's' : '') + '.' };
  };
  // Modifier ma proposition : « Je suis intéressé » ou « Je te propose une de mes cartes » (si sa carte est Pour trade).
  vtProto.qmPropEd = function (s, it) {
    const e = s.qmEdit || {}, kind = e.kind || it.kind, canOffer = !!(it.card && it.card.trade), mineT = canOffer ? this.vtMyTrade(s) : [];
    const pick = kind === 'offer' ? (e.pick != null ? e.pick : it.offer && it.offer.sid) : null, picked = mineT.find(o => o.sid === pick);
    const set = p => this.setState({ qmEdit: Object.assign({}, this.st().qmEdit || {}, p) });
    const left = Number(it.edits_left != null ? it.edits_left : 5), busy = (s.qmActBusy || '') === 'trade_edit:' + it.id;
    const opts = [['interest', it.card && it.card.sale && !it.card.trade ? '👋 Je suis intéressé (' + vtPriceTxt(it.card.price_cents) + ')' : '👋 Je suis intéressé']]
      .concat(canOffer ? [['offer', '⇄ Je te propose une de mes cartes']] : []);
    return { title: 'Modifier ton message à ' + (it.pseudo || 'ce joueur'),
      opts: opts.map(([k, label]) => ({ label: label, on: k === kind ? 'true' : 'false', cls: 'pkm-qm-chip pkm-qm-chip-s' + (k === kind ? ' pkm-qm-sent' : ''), pick: () => set({ kind: k }) })),
      showPick: kind === 'offer' && mineT.length > 0,
      picks: kind === 'offer' ? mineT.map(o => Object.assign({}, o, { on: o.sid === pick ? 'true' : 'false', cls: 'pkm-vt-pick' + (o.sid === pick ? ' pkm-vt-pick-on' : ''), pick: () => set({ kind: 'offer', pick: o.sid }), aria: 'Proposer ' + o.name + ' (' + o.condLong + ')' })) : [],
      noPicks: kind === 'offer' && !mineT.length, noPicksText: 'Mets d’abord une de tes cartes « Pour trade » (fiche d’une carte de ton classeur) pour la proposer en échange.',
      hasSave: true, saveOff: busy || (kind === 'offer' && !picked), saveLabel: busy ? 'Enregistrement…' : kind === 'offer' ? (picked ? 'Enregistrer : proposer ' + picked.name : 'Choisis une de tes cartes') : 'Enregistrer',
      save: () => this.qmAct('trade_edit', { msg_id: it.id, kind: kind, offer_sid: kind === 'offer' ? pick : null }, r => (r.same ? 'Rien n’a changé' : 'Message modifié : ' + (it.pseudo || 'ce joueur') + ' verra « Modifié »')),
      cancel: () => this.setState({ qmEdit: null }),
      note: 'Encore ' + left + ' modification' + (left > 1 ? 's' : '') + ' possible' + (left > 1 ? 's' : '') + '. Ton message redevient « nouveau » chez ' + (it.pseudo || 'ce joueur') + ', avec la mention « Modifié ».' };
  };
  // Demande de confirmation avant de supprimer.
  vtProto.qmAsk = function (s, id, text) {
    const busy = (s.qmActBusy || '') === 'trade_delete:' + id;
    return { text: text, yesLabel: busy ? 'Suppression…' : 'Supprimer', busy: busy,
      yes: () => this.qmAct('trade_delete', { msg_id: id }, r => (r.removed === 'both' ? 'Message supprimé' : 'Message retiré de ta liste')),
      no: () => this.setState({ qmDel: null }) };
  };
  // Message envoyé (onglet « Envoyés »).
  vtProto.qmSentItem = function (s, it, now) {
    const T = this.tiers(), g = T[Math.max(0, Math.min(T.length - 1, Number(it.grade) || 0))];
    const ava = typeof avMini === 'function' ? avMini(it.avatar) : null, who = it.pseudo || 'ce joueur', ans = it.kind === 'answer';
    const snap = x => (x ? Object.assign(this.vtCard(x.card_id, x.lang, x.cond, x.grade), { tag: x.sale && !x.trade ? 'À vendre · ' + vtPriceTxt(x.price_cents) : x.trade ? 'Pour trade' : '' }) : null);
    const card = snap(it.card), offer = snap(it.offer);
    // Ma proposition : « card » = sa carte, « offer » = la mienne. Ma réponse : « card » = ma carte, « offer » = la sienne.
    const theirs = ans ? offer : card, mine = ans ? card : offer;
    const v = qmExtra({
      pseudo: 'À ' + who, ago: qmAgo(it.at, now), isNew: false, cls: 'pkm-qm-item pkm-qm-out',
      text: ans ? 'Ta réponse : ' + (VT_CODES[it.code] || '') : it.kind === 'interest' ? VT_CODES.interest + (it.card && it.card.sale && !it.card.trade ? ' (à vendre ' + vtPriceTxt(it.card.price_cents) + ')' : '') : VT_CODES.offer,
      hasAva: !!ava, noAva: !ava, ava: ava || { bg: '', char: '', poke: {}, pokeStyle: '', hasPoke: false, acc: {}, accStyle: '', hasAcc: false }, gImg: g.sym,
      openCard: () => this.qmOpenSender({ from: it.to, pseudo: it.pseudo, grade: it.grade, avatar: it.avatar }), cardAria: 'Voir la carte de dresseur de ' + who + ', ' + qmAgo(it.at, now),
      isTrade: true, replies: [], hasReplies: false
    });
    v.tcards = [theirs ? Object.assign({ who: ans ? 'Sa carte proposée' : 'Sa carte' }, theirs) : null, mine ? Object.assign({ who: ans ? 'Ta carte' : 'Ta carte proposée' }, mine) : null].filter(Boolean)
      .map(cd => Object.assign(cd, { sub2: [cd.cond, cd.value, cd.tag].filter(Boolean).join(' · ') }));
    v.swapCls = 'pkm-qm-swap' + (v.tcards.length > 1 ? ' pkm-qm-swap2' : '');
    v.isEdited = !!it.edited;
    // État : en attente (vu ou non), ou sa réponse.
    v.replied = ans ? (it.seen ? 'Vu par ' + who : 'Pas encore vu') : it.answer ? 'Sa réponse : « ' + (VT_CODES[it.answer] || it.answer) + ' »' + (it.answer_edited ? ' (modifiée)' : '')
      : 'En attente de sa réponse · ' + (it.seen ? 'vu' : 'pas encore vu');
    v.hasReplied = true; v.repliedCls = 'pkm-qm-replied' + (ans || it.answer ? '' : ' pkm-qm-wait');
    v.hasDeal = !!it.deal;
    const sale = !!(it.card && it.card.sale && !it.offer), dsc = vtDiscord();
    v.dealText = (sale ? 'Vente d’accord avec ' : 'Échange d’accord avec ') + who;
    v.dealNote = 'Vos cartes sont marquées « d’accord » dans vos vitrines. Retrouve ' + who + ' sur le Discord Dropicards (donne-lui ton pseudo Dropicards) pour organiser l’échange.';
    v.discord = dsc; v.hasDiscord = !!dsc; v.noDiscord = !dsc;
    v.safeNote = 'Ne donne jamais ton adresse ni tes coordonnées bancaires : préfère un échange en main propre dans un lieu public ou une boutique.';
    const ed = s.qmEdit, busy = s.qmActBusy || '', left = Number(it.edits_left != null ? it.edits_left : 5);
    const canEdit = (ans ? !!it.reply_to : !it.answer) && left > 0;
    v.editing = !!(ed && ed.id === it.id && canEdit);
    if (v.editing) v.ed = ans ? this.qmAnswerEd(s, it.reply_to, it.code, who, left) : this.qmPropEd(s, it);
    v.asking = s.qmDel === it.id;
    if (v.asking) v.ask = this.qmAsk(s, it.id, ans ? 'Retirer ta réponse ? ' + who + ' ne la verra plus et ta proposition reçue redevient « sans réponse ».' + (it.code === 'deal_yes' ? ' L’accord est annulé et vos cartes sont libérées.' : '')
      : it.answer ? 'Retirer ce message de ta liste ? ' + who + ' garde le sien.' : 'Retirer ta proposition ? ' + who + ' ne la verra plus.');
    if (!v.editing && !v.asking) {
      v.acts = (canEdit ? [qmActBtn('edit', ans ? 'Modifier ma réponse' : 'Modifier', (ans ? 'Modifier ta réponse à ' : 'Modifier ton message à ') + who, () => this.setState({ qmEdit: { id: it.id }, qmDel: null }), false)] : [])
        .concat([qmActBtn('del', 'Supprimer', 'Supprimer ton message à ' + who, () => this.setState({ qmDel: it.id, qmEdit: null }), busy === 'trade_delete:' + it.id)]);
      v.hasActs = true;
    }
    return v;
  };
  const vtBoxBase2 = vtProto.vQmBox;
  vtProto.vQmBox = function (s) {
    const r = vtBoxBase2.call(this, s);
    if (!r.open) return r;
    const v41 = qmV41(s), out = s.qmTabK === 'out', raw = s.qmBox && Array.isArray(s.qmBox.items) ? s.qmBox.items : [], now = Date.now();
    const nIn = raw.filter(it => !it.read).length;
    r.hasTabs = !!s.qmBox && !s.qmErr;
    r.tabs = [['in', 'Reçus' + (nIn ? ' (' + nIn + ')' : '')], ['out', 'Envoyés']].map(([k, label]) => ({ label: label, on: (k === 'out') === out ? 'true' : 'false',
      cls: 'pkm-qm-tab' + ((k === 'out') === out ? ' pkm-qm-tab-on' : ''), pick: () => this.qmSetTab(k) }));
    r.sub = out ? 'Tes propositions d’échange et tes réponses' : 'Propositions d’échange des dresseurs';
    if (!out) {
      (r.items || []).forEach((v, i) => {
        qmExtra(v);
        const it = raw[i];
        if (!it || !v41) return;
        v.isEdited = !!it.edited;
        const who = it.pseudo || 'ce joueur', ed = s.qmEdit, left = Number(it.replied_edits_left != null ? it.replied_edits_left : 5);
        const canEdit = it.kind !== 'answer' && !!it.replied && left > 0;
        v.editing = !!(ed && ed.id === it.id && canEdit);
        if (v.editing) { v.ed = this.qmAnswerEd(s, it.id, it.replied, who, left); v.hasReplied = false; }
        v.asking = s.qmDel === it.id;
        if (v.asking) { v.ask = this.qmAsk(s, it.id, 'Retirer ce message de ta liste ? ' + who + ' garde le sien.' + (it.kind !== 'answer' && !it.replied ? ' Tu ne pourras plus y répondre.' : '')); v.hasReplies = false; }
        if (!v.editing && !v.asking) {
          v.acts = (canEdit ? [qmActBtn('edit', 'Modifier ma réponse', 'Modifier ta réponse à ' + who, () => this.setState({ qmEdit: { id: it.id }, qmDel: null }), false)] : [])
            .concat([qmActBtn('del', 'Supprimer', 'Supprimer le message de ' + who + ' de ta liste', () => this.setState({ qmDel: it.id, qmEdit: null }), (s.qmActBusy || '') === 'trade_delete:' + it.id)]);
          v.hasActs = true;
        }
        v.repliedCls = 'pkm-qm-replied';
      });
      (r.items || []).forEach(v => { if (!v.repliedCls) v.repliedCls = 'pkm-qm-replied'; });
      return r;
    }
    // Onglet « Envoyés ».
    const sent = s.qmSent && Array.isArray(s.qmSent.items) ? s.qmSent.items : [];
    r.items = s.qmSentErr ? [] : sent.map(it => this.qmSentItem(s, it, now));
    r.hasItems = r.items.length > 0;
    r.busy = !!s.qmSentBusy && !s.qmSent;
    const err = s.qmSentErr === 'old' ? (vtAdmin() ? 'Aperçu admin : les messages envoyés arrivent avec le script 041. Colle tools/supabase/install_024_a_034.sql dans Studio (SQL Editor › Run).' : 'Tes messages envoyés seront bientôt visibles ici.')
      : s.qmSentErr === 'net' ? 'Pas de réseau : tes messages envoyés s’afficheront dès que tu seras connecté.' : s.qmSentErr ? 'Tes messages envoyés ne sont pas disponibles pour le moment.' : '';
    r.err = err; r.hasErr = !!err;
    r.empty = !r.busy && !err && !r.items.length;
    r.emptyText = 'Aucun message envoyé. Propose un échange depuis la vitrine d’un dresseur (Le coin des dresseurs › Ma vitrine).';
    r.showSet = false;
    r.foot = 'Tant que le dresseur n’a pas répondu, tu peux modifier ou supprimer ta proposition. Un appui sur un message ouvre sa carte de dresseur.';
    return r;
  };

  // ——— Alerte « Je la cherche » (2026-12-04, porteur : « lorsqu'un utilisateur met cette carte dans sa vitrine, que ça
  // envoie directement une notif à l'utilisateur qui cherche sa carte pour l'avertir et lui dire qu'il peut entrer en
  // contact pour s'échanger ou se vendre la carte ») ———
  // Le serveur crée l'alerte (047, want_alerts) et envoie la notification du téléphone. Dans l'app, les alertes pas
  // encore vues arrivent en bandeau en haut de l'écran (want_alerts_take, à l'ouverture et au retour sur l'app) ; un
  // appui, ou un appui sur la notification (?cherche=<carte>), ouvre Le coin des dresseurs › Ma vitrine sur les
  // propositions de cette carte (« Je suis intéressé », « Je te propose une de mes cartes »).
  vtProto.vtWantOpen = function (id) {
    if (!id) return;
    const n = vtName(id) || 'Carte';
    if (typeof this.coinGo === 'function') this.coinGo('vit');
    this.setState({ coinQ: n, coinRes: { q: n, list: [], offers: [], ids: 1, busy: false, cBusy: true, err: '', cErr: '' } });
    if (!vtOnline()) return;
    const put = o => { const c = this.st().coinRes; if (c && c.q === n) this.setState({ coinRes: Object.assign({}, c, o) }); };
    Cloud.rpc('showcase_offers', { ids: [id], lim: 40 }).then(d => put({ offers: Array.isArray(d) ? d : [], cBusy: false }), () => put({ cBusy: false, cErr: 'err' }));
  };
  vtProto.vtWantAlerts = function () {
    if (!vtOnline() || this.__vtWaBusy || typeof document === 'undefined') return;
    this.__vtWaBusy = true;
    Cloud.rpc('want_alerts_take', {}).then(list => { this.__vtWaBusy = false; if (Array.isArray(list) && list.length) this.vtWantPop(list); }, () => { this.__vtWaBusy = false; });
  };
  vtProto.vtWantPop = function (list) {
    const old = document.querySelector('.pkm-wal');
    if (old) old.remove();
    const a = list[0], id = a.card_id, c = this.vtCard(id);
    // 049 (2026-12-05, porteur) : tous les dresseurs qui proposent la carte (3 pseudos au plus, puis « et N autres »).
    const names = (Array.isArray(a.sellers) && a.sellers.length ? a.sellers : [a.seller || {}]).map(x => x && x.pseudo).filter(Boolean);
    const who = !names.length ? 'un dresseur' : names.length === 1 ? names[0]
      : names.length <= 3 ? names.slice(0, -1).join(', ') + ' et ' + names[names.length - 1]
      : names.slice(0, 3).join(', ') + ' et ' + (names.length - 3) + ' autre' + (names.length > 4 ? 's' : '');
    const where = names.length > 1 ? ' est dispo chez ' : ' est dans la vitrine de ';
    const el = document.createElement('div');
    el.className = 'pkm-wal';
    el.setAttribute('role', 'alert');
    const esc = t => String(t).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]);
    el.innerHTML = '<button type="button" class="pkm-wal-main">' + (c.img ? '<img class="pkm-wal-img" alt="">' : '<span class="pkm-wal-img"></span>')
      + '<span class="pkm-wal-txt"><b><i aria-hidden="true">♥</i> Une carte que tu cherches est dispo !</b><span>' + esc(c.name) + where + esc(who) + '.'
      + (list.length > 1 ? ' Et ' + (list.length - 1) + ' autre' + (list.length > 2 ? 's cartes' : ' carte') + ' de ta liste.' : '') + '</span><em>Entre en contact pour l’échanger ou l’acheter ›</em></span></button>'
      + '<button type="button" class="pkm-wal-x" aria-label="Fermer">×</button>';
    const im = el.querySelector('img.pkm-wal-img');
    if (im) { im.onerror = () => { im.style.visibility = 'hidden'; }; im.src = c.img; }
    let t = null;
    const close = () => { clearTimeout(t); el.classList.add('pkm-wal-out'); setTimeout(() => el.remove(), 260); };
    el.querySelector('.pkm-wal-main').onclick = () => { close(); this.vtWantOpen(id); };
    el.querySelector('.pkm-wal-x').onclick = close;
    (document.getElementById('app') || document.body).appendChild(el);
    t = setTimeout(close, 12000);
  };
  // Lien d'une notification (?cherche=<carte>) : ouvert une fois l'app prête, puis retiré de l'adresse.
  vtProto.vtWantLink = function () {
    if (this.__vtWl) return;
    this.__vtWl = true;
    let id = '';
    try { id = new URLSearchParams(location.search).get('cherche') || ''; } catch (e) { id = ''; }
    if (!/^[A-Za-z0-9._-]{1,60}$/.test(id)) return;
    try { const u = new URL(location.href); u.searchParams.delete('cherche'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) { /* adresse gardée */ }
    setTimeout(() => this.vtWantOpen(id), 1200);
  };

  // ——— Rendu ———
  const vtBaseRender = vtProto.renderVals;
  vtProto.renderVals = function () {
    const s = this.st(), r = vtBaseRender.call(this);
    if (!this.__vtWl && vtOnline()) this.vtWantLink();
    r.tdx = { show: false, mine: [], wants: [], matches: [] }; // rempli par coin.js (Ma vitrine)
    r.tcs = this.vTradeSheet(s);
    // Vitrine envoyée au démarrage, puis à chaque changement du classeur (une carte vendue ou retirée en sort).
    if (vtOnline() && (s.vtEver || Object.keys(s.vit || {}).length || (s.wants || []).length)) {
      if (!this.__vtBoot) { this.__vtBoot = true; setTimeout(() => this.vtPush().then(st => { if (!st) this.vtLoadState(false); }), 900); setTimeout(() => this.vtWantAlerts(), 2600);
        // Au retour sur l'app (au plus une fois toutes les 5 minutes).
        try { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - (this.__vtWaAt || 0) > 300000) { this.__vtWaAt = Date.now(); this.vtWantAlerts(); } }); } catch (e) { /* rien */ } }
      else if (this.__vtP !== s.purchases || this.__vtS !== s.sales) this.vtSync();
      this.__vtP = s.purchases; this.__vtS = s.sales;
    }
    return r;
  };
