  // ——— Giveaway du PK shop (2026-12-31, « go » du porteur ; maquettes : docs/59-maquette-giveaway/v2/) ———
  // Un lot tiré au sort toutes les 3 semaines, le dimanche à 21 h 30, réservé au DropiPass ; il faut toucher « Je participe »
  // (aucun PK dépensé). Tout se passe sur le serveur (072_giveaway.sql) : inscriptions, hasard, résultat, adresse. L'app
  // ne montre rien tant que le serveur ne répond pas { on: true } : d'abord les comptes admin seulement (essai), puis tout
  // le monde quand le porteur touche « Ouvrir à tous les joueurs ». Panneau Admin › « Giveaway » : le tirage n'a lieu que
  // s'il touche « Lancer le tirage ». Jamais de valeur en euros (porteur). Noms : GW ou gw.
  const gwProto = Component.prototype;
  const GW_LOTS = [['Booster Règne Delta', 'img/shop-booster-regne-delta.webp'], ['Booster 30 ans', 'img/shop-booster-30-anniversaire.webp'],
    ['Coffret classeur 30 ans', 'img/products/30th-celebration-binder-collection.webp'], ['Coffret Dresseur d’élite Règne Delta', 'img/products/coffret-dresseur-delite-regne-delta.webp'], ['Coffret Dresseur d’élite 30 ans', 'img/products/30th-celebration-elite-trainer-box.webp']];
  const GW_WHY = ['N’habite pas en France', 'Plusieurs comptes', 'Règlement non respecté', 'Le gagnant refuse le lot'];
  const GW_RULES = [
    ['Organisateur', 'Dropicards (contact@dropicards.fr, voir Mentions légales). Apple et Google n’organisent pas ce jeu et n’en sont ni partenaires, ni sponsors.'],
    ['Qui peut participer ?', 'Les abonnés au DropiPass (essai compris) qui habitent en France, dont l’adresse e-mail est vérifiée et qui ont touché « Je participe » avant la fermeture. Une participation par personne. Moins de 18 ans : avec l’accord d’un parent. Participer ne coûte aucun PK. Les comptes de l’équipe Dropicards ne participent pas.'],
    ['Le tirage', 'Toutes les 3 semaines, le dimanche à 21 h 30 (heure de Paris), les participations se ferment. Un gagnant est ensuite tiré au hasard par le serveur parmi les inscrits dont le DropiPass est toujours actif. Tout le monde a la même chance.'],
    ['Le lot', 'Affiché avant chaque tirage. Il n’est ni échangé, ni remboursé en argent. L’envoi est offert, en France.'],
    ['Le gagnant', 'Il est prévenu dans l’app et par e-mail. Il a 5 jours pour donner son adresse. Sans réponse, ou si les conditions ne sont pas remplies, un autre gagnant est tiré au sort.'],
    ['Tes données', 'Ton pseudo et ton avatar sont montrés aux participants si tu gagnes. Ton adresse sert seulement à t’envoyer le lot : elle est effacée 90 jours après l’envoi.'],
    ['Une question ?', 'Écris à contact@dropicards.fr. Dropicards est une application indépendante, non affiliée à Nintendo, GAME FREAK ou The Pokémon Company.']
  ];
  const gwOnline = () => typeof Cloud !== 'undefined' && Cloud.on() && Cloud.signedIn();
  const gwD = (t, o) => new Date(t).toLocaleDateString('fr-FR', Object.assign({ timeZone: 'Europe/Paris' }, o));
  const gwDay = t => gwD(t, { weekday: 'long', day: 'numeric', month: 'long' });
  const gwShort = t => gwD(t, { day: '2-digit', month: '2-digit' });
  const gwPpl = n => n + (n > 1 ? ' dresseurs participent' : ' dresseur participe');
  const gwAva = a => { const v = typeof avMini === 'function' ? avMini(a) : null; return { hasAva: !!v, noAva: !v, ava: v || { bg: '', char: '', poke: {}, acc: {} } }; };
  const gwErr = e => e && e.code === 'not_installed' ? 'Le giveaway n’est pas encore installé sur le serveur : colle 072_giveaway.sql dans Studio (SQL Editor › Run).' : (e && e.message) || 'Une erreur est survenue.';
  // Résultats déjà vus sur cet appareil (une fois par annonce).
  const gwSeen = { has(k) { try { return (JSON.parse(localStorage.getItem('pkm-gw-seen') || '[]')).indexOf(k) >= 0; } catch (e) { return false; } },
    add(k) { try { const l = JSON.parse(localStorage.getItem('pkm-gw-seen') || '[]'); if (l.indexOf(k) < 0) localStorage.setItem('pkm-gw-seen', JSON.stringify(l.concat(k).slice(-30))); } catch (e) { /* stockage indisponible */ } } };
  const gwKey = (x, me) => (me ? 'me:' : '') + x.id + ':' + x.at;
  let gwAt = 0, gwBusy = false, gwBoot = false;

  gwProto.gwSet = function (r) {
    gwAt = Date.now();
    if (!r || !r.on) { this.setState({ gw: null }); return r; }
    this.setState({ gw: r });
    setTimeout(() => this.gwPopup(), 300);
    return r;
  };
  gwProto.gwLoad = function () {
    if (!gwOnline() || gwBusy) return Promise.resolve(null);
    gwBusy = true;
    return Cloud.rpc('giveaway_state').then(r => { gwBusy = false; return this.gwSet(r); }, () => { gwBusy = false; gwAt = Date.now(); return null; }); // 072 pas installé : rien ne s'affiche
  };
  // Annonce du résultat : accueil ou PK shop, jamais par-dessus autre chose.
  gwProto.gwPopup = function () {
    const s = this.st(), g = s.gw;
    if (!g || s.gwPop || s.gwSheet || s.gwAdmOpen || s.admSheet || s.shopLock || s.premOpen || s.ugAsk || s.trAsk || s.legal || s.points || s.tuto !== 'done' || (s.screen !== 'home' && s.screen !== 'pkshop')) return;
    if (g.mine && !g.mine.sent && !g.mine.claim && Date.parse(g.mine.deadline) > Date.now() && !gwSeen.has(gwKey(g.mine, 1))) { gwSeen.add(gwKey(g.mine, 1)); this.setState({ gwPop: 'win' }); gmParty(500); return; }
    if (g.res && !gwSeen.has(gwKey(g.res))) { gwSeen.add(gwKey(g.res)); this.setState({ gwPop: 'res' }); }
  };
  gwProto.gwJoin = function () {
    const g = this.st().gw;
    if (!g || !g.cur || this.st().gwWait) return Promise.resolve(null);
    if (!g.pass) { this.setState({ gwSheet: '' }); this.dpLock('gw'); return Promise.resolve(null); }
    this.setState({ gwWait: true });
    return Cloud.rpc('giveaway_join', { gid: g.cur.id }).then(r => { this.setState({ gwWait: false, gw: r, gwSheet: '', gwPop: 'noted' }); gmParty(200); },
      e => { this.setState({ gwWait: false, toast: gwErr(e) }); return this.gwLoad(); });
  };
  gwProto.gwAddress = function () { const c = (this.st().gw && this.st().gw.mine && this.st().gw.mine.claim) || {};
    this.setState({ gwPop: '', gwSheet: 'address', gwF: { name: c.name || '', address: c.address || '', zip: c.zip || '', city: c.city || '', phone: c.phone || '', ok: false }, gwFErr: '' }); };
  gwProto.gwSend = function () {
    const s = this.st(), f = s.gwF || {}, m = s.gw && s.gw.mine;
    if (!m || s.gwWait) return Promise.resolve(null);
    const err = f.name.trim().length < 3 ? 'Écris ton prénom et ton nom.' : f.address.trim().length < 5 ? 'Écris ton adresse complète.' : !/^\d{5}$/.test(f.zip.replace(/\s/g, '')) ? 'Le code postal a 5 chiffres (envoi en France).' : f.city.trim().length < 2 ? 'Écris ta ville.' : !f.ok ? 'Coche la case pour confirmer.' : '';
    if (err) { this.setState({ gwFErr: err }); return Promise.resolve(null); }
    this.setState({ gwWait: true, gwFErr: '' });
    return Cloud.rpc('giveaway_claim', { gid: m.id, name: f.name, address: f.address, zip: f.zip, city: f.city, phone: f.phone, agree: true })
      .then(r => { this.setState({ gwWait: false, gw: r, gwSheet: '', gwF: null, toast: 'Adresse envoyée ! On prépare ton lot.' }); }, e => { this.setState({ gwWait: false, gwFErr: gwErr(e) }); });
  };
  // Le compte à rebours arrive à zéro (ou une fiche du PK shop se relit) : le giveaway est relu aussi.
  const gwBaseSync = gwProto.shopSync;
  gwProto.shopSync = function () { if (Date.now() - gwAt > 3000) this.gwLoad(); return gwBaseSync.call(this); };

  // Carte du PK shop et détail.
  gwProto.gwCard = function (s) {
    const g = s.gw, c = g.cur, open = !c.closed, lock = shopLockView(false), joined = c.in, mine = g.mine && !g.mine.sent ? g.mine : null;
    const st = mine && !mine.claim && Date.parse(mine.deadline) > Date.now() ? 'win' : !open ? 'wait' : joined ? 'in' : g.pass ? 'go' : 'lock';
    if (open) shopCdStart(this);
    return {
      test: g.test, img: c.img, lot: c.lot, open: open, closed: !open, cd: shopCdView(Date.parse(c.draw_at)), date: 'Prochain tirage ' + gwDay(c.draw_at),
      isGo: st === 'go', isIn: st === 'in', isLock: st === 'lock', isWait: st === 'wait', isWin: st === 'win',
      goLabel: s.gwWait ? 'Un instant…' : 'Je participe', join: () => this.gwJoin(), lock: () => this.dpLock('gw'), lockLabel: lock.lockLabel, lockImg: lock.lockImg, address: () => this.gwAddress(),
      foot: joined || !open ? gwPpl(c.n) : 'Aucun PK à dépenser', detail: () => this.setState({ gwSheet: 'detail' })
    };
  };
  gwProto.vGiveaway = function (s) {
    const g = s.gw, off = { show: false, card: { cd: {} }, detail: false, rules: false, address: false, noted: false, res: false, win: false, winners: [], blocks: [], r: { ava: { poke: {}, acc: {} } }, w: {}, f: {} };
    if (!g || !g.cur || !gwOnline()) return off;
    const f = s.gwF || {}, set = k => e => this.setState({ gwF: Object.assign({}, this.st().gwF, { [k]: k === 'ok' ? !!e.target.checked : e.target.value }), gwFErr: '' });
    const close = () => this.setState({ gwPop: '' }), card = this.gwCard(s), r = g.res || {}, m = g.mine || {}, next = g.cur;
    return {
      show: s.screen === 'pkshop', card: card, detail: s.gwSheet === 'detail', rules: s.gwSheet === 'rules', address: s.gwSheet === 'address' && !!g.mine,
      closeSheet: () => this.setState({ gwSheet: '', gwFErr: '' }), openRules: () => this.setState({ gwSheet: 'rules' }), backRules: () => this.setState({ gwSheet: 'detail' }),
      hasWinners: (g.winners || []).length > 0, winners: (g.winners || []).map(x => ({ img: x.img, who: x.pseudo, lot: x.lot })),
      blocks: GW_RULES.map(([t, p]) => ({ t: t, p: p })),
      noted: s.gwPop === 'noted', notedText: 'Résultat ' + gwDay(next.draw_at) + ' à partir de 21 h 30.', notedPush: 'On te prévient sur ton téléphone si tes notifications sont activées.', img: next.img, close: close,
      res: s.gwPop === 'res' && !!g.res, r: Object.assign({ who: r.pseudo || 'Un dresseur', lot: 'remporte : ' + (r.lot || '') }, gwAva(r.avatar)), canNext: card.isGo, next: () => { close(); this.gwJoin(); }, noNext: !card.isGo,
      win: s.gwPop === 'win' && !!g.mine, w: { img: m.img || '', lot: m.lot || '', text: 'Félicitations ! Tu as 5 jours pour donner ton adresse, jusqu’au ' + (m.deadline ? gwDay(m.deadline) : '') + '.', at: m.at ? 'Gagné le ' + gwShort(m.at) : '' }, address_: () => this.gwAddress(),
      f: f, onName: set('name'), onAddress: set('address'), onZip: set('zip'), onCity: set('city'), onPhone: set('phone'), onOk: set('ok'), fOk: !!f.ok,
      send: () => this.gwSend(), sendLabel: s.gwWait ? 'Envoi…' : m.claim ? 'Corriger mon adresse' : 'Envoyer mon adresse', hasErr: !!s.gwFErr, err: s.gwFErr || '',
      // Mon lot : adresse reçue, puis parti.
      hasMine: !!g.mine && (!!m.claim || m.sent), mineText: m.sent ? 'Ton lot est parti : ' + m.lot + '.' : 'Adresse reçue : on prépare ton lot (' + m.lot + ').', canFix: !!m.claim && !m.sent
    };
  };
  // Lien direct ?start=pkshop : e-mail du gagnant et notifications.
  const gwBaseSt = gwProto.st;
  gwProto.st = function () {
    const d = gwBaseSt.call(this);
    if (!(this.state && this.state.screen) && (this.props || {}).start === 'pkshop') d.screen = 'pkshop';
    return d;
  };
  const gwBaseRender = gwProto.renderVals;
  gwProto.renderVals = function () {
    const s = this.st(), r = gwBaseRender.call(this);
    if (gwOnline() && !gwBusy && (s.screen === 'pkshop' ? Date.now() - gwAt > 60000 : !gwBoot && s.tuto === 'done' && s.screen === 'home')) { const wait = gwBoot || s.screen === 'pkshop' ? 0 : 5000; gwBoot = true; gwAt = Date.now(); setTimeout(() => this.gwLoad(), wait); }
    r.gw = this.vGiveaway(s);
    r.gwa = this.gwAdmView(s);
    return r;
  };

  // ——— Panneau Admin › « Giveaway » : le porteur garde la main sur chaque étape ———
  gwProto.gwAdmLoad = function () {
    if (!gwOnline()) return Promise.resolve(null);
    return Cloud.rpc('admin_giveaway').then(r => { this.setState({ gwAdm: r, gwAdmErr: '' }); return r; }, e => { this.setState({ gwAdmErr: gwErr(e) }); return null; });
  };
  // Une action de l'admin, puis tout est relu ; un seul envoi à la fois.
  gwProto.gwDo = function (fn, args, done) {
    if (this.st().gwAdmBusy) return Promise.resolve(null);
    this.setState({ gwAdmBusy: true, gwAdmErr: '', gwAsk: '' });
    return Cloud.rpc(fn, args).then(r => { this.setState(Object.assign({ gwAdm: r, gwAdmBusy: false }, (done && done(r)) || {})); this.gwLoad(); return r; },
      e => { this.setState({ gwAdmBusy: false, gwAdmErr: gwErr(e) }); return null; });
  };
  const gwMail = () => { try { Cloud.req('/functions/v1/notify/giveaway', { method: 'POST', body: {} }).catch(() => {}); } catch (e) { /* repris par le serveur */ } };
  // Tirage : le serveur a déjà choisi quand les pseudos défilent et s'arrêtent sur le gagnant.
  gwProto.gwDraw = function (g, why) {
    return this.gwDo('admin_giveaway_draw', { gid: g.id, reason: why || null }, r => {
      const x = (r.list || []).find(y => y.id === g.id), w = x && x.winner ? x.winner.pseudo : '';
      const names = (g.entries || []).filter(e => e.ok).map(e => e.pseudo), roll = [];
      for (let i = 0; i < 26; i++) roll.push(names[Math.floor(Math.random() * names.length)] || w);
      const still = navStill();
      if (!still) setTimeout(() => this.setState({ gwRoll: null }), 4600);
      return { gwRoll: still ? null : { names: roll.concat(w, names[0] || w), n: names.length } };
    });
  };
  gwProto.gwAdmView = function (s) {
    const off = { on: false, open: false, tabs: [], steps: [], entries: [], lots: [], whys: [], checks: [], g: {}, win: { ava: { poke: {}, acc: {} } }, cd: {}, claim: {}, roll: { on: false, names: [] } };
    if (!s.admSheet && !s.gwAdmOpen) { this.__gwAsked = false; return off; }
    if (!gwOnline()) return off;
    if (!this.__gwAsked) { this.__gwAsked = true; setTimeout(() => this.gwAdmLoad(), 0); }
    const d = s.gwAdm || {}, list = d.list || [], g = list.find(x => x.id === s.gwAdmSel) || list[0], busy = !!s.gwAdmBusy;
    const base = Object.assign(off, { on: true, open: !!s.gwAdmOpen, show: () => { this.setState({ gwAdmOpen: true, gwAdmSel: '', gwAsk: '' }); this.gwAdmLoad(); }, close: () => this.setState({ gwAdmOpen: false, gwAsk: '' }),
      hasErr: !!s.gwAdmErr, err: s.gwAdmErr || '', has: !!g, sum: !g ? (s.gwAdmErr ? 'À installer' : 'Chargement…') : (d.open ? 'Ouvert à tous' : 'Essai, visible par toi seul') + ' · ' + gwPpl((g.entries || []).length) });
    if (!g) return base;
    const n = g.entries.length, okN = g.left | 0, step = g.status === 'open' ? (g.can_draw && !g.test ? 2 : 1) : g.status === 'drawn' ? 3 : g.claim ? 5 : 4, w = g.winner, ask = s.gwAsk || '', c = g.claim || {};
    const late = g.status === 'announced' && !g.claim && Date.parse(g.deadline) <= Date.now(), late_ = g.status === 'announced' && (late || !w);
    if (step === 4 && !late_) shopCdStart(this);
    const setAsk = k => () => this.setState({ gwAsk: ask === k ? '' : k });
    const lotF = s.gwLotF && s.gwLotF.id === g.id ? s.gwLotF : { id: g.id, lot: g.lot, img: g.img };
    return Object.assign(base, {
      busy: busy, tabs: list.length > 1 ? list.map(x => ({ label: 'Tirage du ' + gwShort(x.draw_at), on: String(x.id === g.id), cls: 'pkm-admz-chip' + (x.id === g.id ? ' pkm-admz-chip-on' : ''), pick: () => this.setState({ gwAdmSel: x.id, gwAsk: '' }) })) : [], hasTabs: list.length > 1,
      steps: ['Préparer', 'Tirer', 'Vérifier', 'Adresse', 'Envoyer'].map((l, i) => ({ l: l, n: i + 1 < step ? '✓' : String(i + 1), cls: i + 1 === step ? 'on' : i + 1 < step ? 'ok' : '' })),
      // Essai, puis ouverture à tous (deux appuis).
      test: !d.open, askOpen: ask === 'open', openAsk: setAsk('open'), openGo: () => this.gwDo('admin_giveaway_open', { yes: true }, () => ({ gwAdmSel: '', toast: 'Le giveaway est ouvert à tous les joueurs !' })),
      openText: 'Tes essais seront effacés et tous les joueurs verront le giveaway. Premier tirage : le dimanche affiché juste après. Fais relire le règlement par ton avocat avant.',
      isPrep: g.status === 'open', isCheck: step === 3, isWait: step === 4, isSend: step === 5,
      headT: step === 2 ? 'Il est 21 h 30 : participations fermées' : 'Tirage du ' + gwDay(g.draw_at) + ', 21 h 30', headP: step === 2 ? 'La liste ne bouge plus : ' + okN + (okN > 1 ? ' dresseurs, une chance chacun.' : ' dresseur.') : g.test ? 'Essai : tu peux tirer au sort tout de suite.' : 'Les participations se ferment toutes seules à cette heure-là.',
      g: { lot: g.lot, img: g.img }, canLot: g.status === 'open' && Date.parse(g.draw_at) > Date.now(), askLot: ask === 'lot', lotAsk: () => this.setState({ gwAsk: ask === 'lot' ? '' : 'lot', gwLotF: { id: g.id, lot: g.lot, img: g.img } }),
      lots: GW_LOTS.map(([l, i]) => ({ l: l, img: i, on: String(lotF.img === i), cls: 'pkm-gw-lotb' + (lotF.img === i ? ' on' : ''), pick: () => this.setState({ gwLotF: { id: g.id, lot: l, img: i } }) })), lotName: lotF.lot, onLot: e => this.setState({ gwLotF: Object.assign({}, lotF, { lot: e.target.value }) }),
      lotWarn: n > 0, lotWarnT: n + (n > 1 ? ' dresseurs sont déjà inscrits' : ' dresseur est déjà inscrit') + ' pour le lot affiché : choisis un lot au moins équivalent.', lotGo: () => this.gwDo('admin_giveaway_lot', { gid: g.id, lot: lotF.lot, img: lotF.img }, () => ({ toast: 'Lot changé' })),
      entT: n + (n > 1 ? ' participants' : ' participant'), hasEnt: n > 0, noEnt: n === 0, entries: g.entries.slice(0, s.gwAll ? 2000 : 3).map(e => Object.assign({ who: e.pseudo, when: e.ok ? 'Inscrit le ' + gwShort(e.at) : 'DropiPass arrêté' }, gwAva(e.avatar))), entMore: n > 3, entAll: () => this.setState({ gwAll: !s.gwAll }), entLabel: s.gwAll ? 'Réduire la liste' : 'Voir toute la liste ›',
      canDraw: g.can_draw && okN > 0, noDraw: !(g.can_draw && okN > 0), draw: () => this.gwDraw(g), drawLabel: busy ? 'Un instant…' : 'Lancer le tirage', drawNote: !g.can_draw ? 'Le bouton s’ouvre dimanche à 21 h 30.' : okN ? 'Rien ne se passe tant que tu n’appuies pas.' : g.test ? 'Touche d’abord « Je participe » dans le PK shop, comme un joueur.' : 'Aucun participant : personne à tirer au sort.',
      win: w ? Object.assign({ who: w.pseudo }, gwAva(w.avatar)) : Object.assign({ who: 'Compte supprimé' }, gwAva(null)),
      checks: !w ? [] : [[w.joined, 'A touché « Je participe »'], [w.pass || g.test, g.test && !w.pass ? 'DropiPass (non demandé pendant l’essai)' : 'DropiPass actif'], [w.mail, 'Adresse e-mail vérifiée']].map(([o, t]) => ({ t: t, i: o ? '✓' : '✕', cls: o ? '' : 'no' })),
      announce: () => this.gwDo('admin_giveaway_announce', { gid: g.id }, () => { gwMail(); return { gwAdmSel: g.id, toast: 'Gagnant annoncé : il est prévenu dans l’app et par e-mail.' }; }),
      askWhy: ask === 'why', whyAsk: setAsk('why'), whys: GW_WHY.map(t => ({ t: t, pick: () => this.gwDraw(g, t) })), canAgain: okN > 0, noAgain: okN === 0,
      waitT: 'Prévenu le ' + (g.announced_at ? gwShort(g.announced_at) : ''), cd: g.deadline ? shopCdView(Date.parse(g.deadline)) : shopCdView(Date.now()), inTime: !late_, late: late_ && okN > 0, notLate: !(late_ && okN > 0), again: () => this.gwDraw(g),
      againNote: late_ ? (okN ? 'Les 5 jours sont passés. Nouveau tirage parmi ' + (okN > 1 ? 'les ' + okN + ' autres inscrits.' : 'le dernier autre inscrit.') : 'Personne d’autre à tirer au sort.') : 'S’ouvre après 5 jours sans adresse. Le nouveau tirage se fait parmi les autres inscrits (' + okN + ').',
      claim: { at: c.at ? 'Reçue le ' + gwShort(c.at) : '', name: c.name || '', line: (c.address || '') + ', ' + (c.zip || '') + ' ' + (c.city || ''), phone: c.phone || 'Non donné' },
      copy: () => { const t = c.name + '\n' + c.address + '\n' + c.zip + ' ' + c.city + '\nFrance' + (c.phone ? '\n' + c.phone : ''); const ok = () => this.setState({ toast: 'Adresse copiée' }); try { navigator.clipboard.writeText(t).then(ok, () => this.setState({ toast: 'Copie impossible : recopie l’adresse affichée.' })); } catch (e) { this.setState({ toast: 'Copie impossible : recopie l’adresse affichée.' }); } },
      askSent: ask === 'sent', sentAsk: () => (ask === 'sent' ? this.gwDo('admin_giveaway_sent', { gid: g.id }, () => { gwMail(); return { gwAdmSel: '', toast: 'Lot envoyé : le gagnant est prévenu.' }; }) : this.setState({ gwAsk: 'sent' })), sentLabel: busy ? 'Un instant…' : ask === 'sent' ? 'Oui, le colis est parti' : 'Marquer comme envoyé',
      roll: s.gwRoll ? { on: true, names: s.gwRoll.names.map((t, i) => ({ t: t, cls: i === s.gwRoll.names.length - 2 ? 'win' : '' })), text: 'Le serveur choisit au hasard parmi ' + (s.gwRoll.n > 1 ? 'les ' + s.gwRoll.n + ' inscrits.' : 'les inscrits.') } : { on: false, names: [] }
    });
  };
