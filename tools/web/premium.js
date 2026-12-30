  // ——— Abonnement « Premium » (2026-11-06, demande du porteur ; docs/27) ———
  // Bannière qui donne envie (PK shop › Magasin et Mon profil) et écran de l'offre : avantages, formules mensuelle
  // (4,90 €/mois) et annuelle (49,90 €/an ; 6,90 € et 69,90 € le 2026-11-09, 9,90 €/mois, 24,90 €/3 mois, 39,90 €/6 mois et 69,90 €/an depuis le 2026-11-10, porteur), renouvellement automatique, arrêt à tout moment (la période commencée
  // reste due, l'abonnement s'arrête juste avant la suivante).
  // Paiement branché (2026-11-07, « go » du porteur ; guide docs/28) : « Devenir Premium » demande au serveur
  // (fonction « stripe », tools/supabase/functions/stripe/index.ts) une page de paiement Stripe et y envoie le joueur ;
  // Stripe prévient le serveur (message signé), qui range l'abonnement (tools/supabase/010_premium.sql) ; l'app relit
  // l'état du compte (game_state › premium) et ouvre les avantages : scans et classeur illimités, Radar, double XP sur
  // les PA (doublés par le serveur). « Gérer ou arrêter mon abonnement » ouvre la page client de Stripe.
  // Ce module partage la portée des autres : ses noms commencent par PREM_ ou prem.
  const premProto = Component.prototype;
  // Nom « DropiPass » (2026-11-15, porteur : « Dropicards Premium » renommé, contenu inchangé). Logo proposé en 4
  // visuels (img/brand/dropipass-1 à 4.svg, tools/brand/dropipass/) : ?dpvis=1 à 4 pour essayer ; 1 par défaut en
  // attendant le choix du porteur.
  const PREM_NAME = 'DropiPass';
  // Carte holo (logo 2) choisie par le porteur le 2026-11-15, avec 6 motifs au centre proposés : 2a gemme des PK,
  // 2b « D » de l'icône (choix du porteur, même jour), 2c « D » doré, 2d éclair, 2e étoile, 2f « D » et gemme
  // (tools/brand/dropipass/make_holo.py) ; ?dpvis=… garde les autres propositions pour comparer.
  const PREM_VIS = ((location.search.match(/[?&]dpvis=(1|2[a-f]?|3|4)(&|$)/) || [])[1] || '2b').replace(/^2$/, '2b');
  const PREM_LOGO = 'img/brand/dropipass-' + PREM_VIS + '.svg';
  // Messages du serveur encore écrits « Premium » (scripts SQL déjà installés : suppression de compte, journal) :
  // affichés avec le nouveau nom, sans toucher à « Ultra-Premium » (nom d'un produit scellé).
  const premRename = t => String(t == null ? '' : t).replace(/Dropicards Premium/g, PREM_NAME).replace(/Tu es déjà Premium/g, 'Tu as déjà le ' + PREM_NAME)
    .replace(/devenir Premium/g, 'prendre le ' + PREM_NAME).replace(/\b([Ll])e Premium\b/g, '$1e ' + PREM_NAME).replace(/(^|[^-\w])Premium(?![-\w])/g, '$1' + PREM_NAME);
  const PREM_PERKS = [
    { kind: 'scan', ico: '', title: 'Scans illimités', text: 'Scanne autant de cartes que tu veux, chaque jour.' },
    { kind: 'binder', ico: '', title: 'Cartes et items scellés illimités', text: 'Ton classeur sans aucune limite.' },
    { kind: 'radar', ico: '', title: 'Radar des boutiques débloqué', text: 'Toutes les boutiques et leurs chances d’arrivage.' },
    // Pré-gradation (2026-11-14, porteur : « Pré-gradation 60/mois » version proto, entre le Radar et le double XP PA).
    { kind: 'pg', ico: '', title: 'Pré-gradation 60/mois', proto: true, text: 'La note probable de tes cartes chez PSA, PCA et CCC, à partir de tes photos.' },
    { kind: 'xp', ico: '', title: 'Double XP permanent sur tes PA', text: 'Tes PA comptent double, tous les jours.' },
    // 2XP PK offert le premier mois (2026-11-09, porteur ; serveur : 018, une fois par compte). Titre du porteur du
    // 2026-12-30 ; le bonus part au premier paiement, pas pendant l'essai gratuit : dit dans le texte.
    { kind: 'xppk', ico: '', title: 'Double XP PK offert dès le premier mois', text: 'Tes PK des jeux (Booster PK, Cartes éclair, Safari) doublés pendant 30 jours, à partir de ton premier paiement.' },
    { kind: 'hist', ico: '', title: 'Historique des prix complet', text: 'Toute l’évolution de la cote de chaque carte.' },
    // Boutiques des partenaires (2026-12-30, porteur), à la place de « Ta vitrine débloquée » (mise de côté, VIT_ON) :
    // leurs liens s'ouvrent avec le DropiPass seulement (partners.js). « Les premières arrivent bientôt » tant que la
    // liste est vide (web/data/partners.json).
    { kind: 'prt', ico: '', title: 'Les boutiques de nos partenaires', text: 'Un appui, et tu es dans leur boutique, avec leurs codes promo.' },
    // PK shop (2026-12-28, porteur : « Tous les items du PK shop débloqués », juste sous les partenaires) : le PK shop
    // demande le DropiPass, à tout grade (2026-12-29 ; pkshop.js, shopOpen ; serveur 066) ; les prix en PK, le stock et les limites ne changent pas.
    { kind: 'shop', ico: '', title: 'Tous les items du PK shop débloqués', text: 'Tickets Bronze, Argent et Or, booster, item semi-rare et item rare.' },
    // Calendrier JCC (2026-11-20, porteur : « Le calendrier JCC Pokémon mis à jour régulièrement avec les toutes dernières
    // sorties », juste sous l'historique des prix, avec un calendrier aux dates cochées).
    { kind: 'cal', ico: '', title: 'Le calendrier JCC Pokémon', text: 'Mis à jour régulièrement avec les toutes dernières sorties.' },
    // Mode avatar (2026-11-11, porteur) : Premium débloque tout, quelle que soit la formule.
    { kind: '', ico: '🎨', title: 'Tous les accessoires et Pokémon du mode avatar débloqués', text: 'Coiffures, habits, décors, cadres, accessoires, Pokémon et shiny : tout ton avatar, sans PA.' },
    // Soutien (2026-11-09, porteur : « Soutenir Dropicards pour vous faire gagner de plus en plus de lots », avec un cœur
    // dans la main) : icône d'une main ouverte qui tient un cœur qui bat.
    // Toute à la fin de la liste depuis le 2026-11-14 (porteur).
    { kind: 'heart', ico: '', title: 'Soutenir Dropicards', text: 'Pour vous offrir encore plus de lots.' },
  ];
  const PREM_PLANS = [
    // Prix du 2026-12-04 (porteur, paliers d'Apple, mêmes prix sur le site) : 9,99 € par mois, 24,99 € pour 3 mois,
    // 39,99 € pour 6 mois, 69,99 € par an (9,90, 24,90, 39,90 et 69,90 € avant). Économies par rapport au mensuel :
    // 3 × 9,99 = 29,97 € (−4,98 €, −17 %), 6 × 9,99 = 59,94 € (−19,95 €, −33 %), 12 × 9,99 = 119,88 € (−49,89 €, −42 %).
    // renew : texte du renouvellement ; next : ce que l'arrêt évite. Dans l'app iPhone, le prix affiché est celui renvoyé
    // par Apple (iap.js) ; ces prix servent sur le site et en attendant la réponse d'Apple.
    { id: 'year', name: 'Annuel', price: '69,99 €', per: 'par an', sub: 'soit 5,83 € par mois', tag: 'Meilleure offre · −42 %', save: '49,89 € d’économie', renew: 'chaque année', next: 'prochaine année', formule: 'Formule annuelle' },
    { id: 'semester', name: 'Semestriel', price: '39,99 €', per: 'pour 6 mois', sub: 'soit 6,67 € par mois', tag: '−33 %', save: '19,95 € d’économie', renew: 'tous les 6 mois', next: 'prochaine période de 6 mois', formule: 'Formule semestrielle' },
    { id: 'quarter', name: 'Trimestriel', price: '24,99 €', per: 'pour 3 mois', sub: 'soit 8,33 € par mois', tag: '−17 %', save: '4,98 € d’économie', renew: 'tous les 3 mois', next: 'prochaine période de 3 mois', formule: 'Formule trimestrielle' },
    { id: 'month', name: 'Mensuel', price: '9,99 €', per: 'par mois', sub: 'sans engagement', tag: '', save: '', renew: 'chaque mois', next: 'prochaine mensualité', formule: 'Formule mensuelle' }
  ];
  // Formule choisie d'office : annuelle, ou trimestrielle quand un essai gratuit est possible (porteur, 2026-12-29 ; trial.js).
  const premPlanOf = s => (PREM_PLANS.some(p => p.id === s.premPlan) ? s.premPlan : trLead());
  // Ouverture et retour animés comme les pages de l'app (2026-11-07, porteur : « le retour est trop brusque ») : l'offre
  // glisse depuis la droite, et repart vers la droite au retour (courbe d'iOS, comme nav.js), le fond s'éclaircit.
  const PREM_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)', PREM_MS = 420;
  const premStill = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const premEls = () => ({ sheet: document.querySelector('.pkm-prem-sheet'), scrim: document.querySelector('.pkm-prem-wrap .pkm-pas-scrim') });
  premProto.premOpen = function () {
    this.setState({ premOpen: true, premPlan: this.st().premPlan || '' });
    if (premStill()) return;
    requestAnimationFrame(() => {
      const e = premEls();
      if (e.sheet && e.sheet.animate) e.sheet.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration: PREM_MS, easing: PREM_EASE });
      if (e.scrim && e.scrim.animate) e.scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: PREM_MS, easing: 'ease-out' });
    });
  };
  let premClosing = false;
  premProto.premClose = function () {
    const e = premEls();
    if (premClosing) return;
    if (premStill() || !e.sheet || !e.sheet.animate) { this.setState({ premOpen: false }); return; }
    premClosing = true;
    const a = e.sheet.animate([{ transform: 'none' }, { transform: 'translateX(100%)' }], { duration: PREM_MS, easing: PREM_EASE, fill: 'forwards' });
    if (e.scrim && e.scrim.animate) e.scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: PREM_MS, easing: 'ease-in', fill: 'forwards' });
    const done = () => { if (!premClosing) return; premClosing = false; this.setState({ premOpen: false }); };
    a.onfinish = done; setTimeout(done, PREM_MS + 120);
  };
  // Abonné Premium ? Lu dans l'état du compte (serveur). Pour les tests automatiques seulement : pkm-premium-force.
  const premForced = () => { try { return localStorage.getItem('pkm-premium-force') === '1' && (navigator.webdriver || /[?&]debug/.test(location.search)); } catch (e) { return false; } };
  const premInfo = s => (s && s.cloudGame && s.cloudGame.premium) || null;
  premProto.premOn = function () { const p = premInfo(this.st()); return !!(p && p.on) || premForced(); };
  // Abonnement réellement en cours sur le serveur (sans l'interrupteur des tests) : à arrêter avant la suppression du compte.
  premProto.premPaying = function () { const p = premInfo(this.st()); return !!(p && p.on); };
  const premDate = v => { try { return new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } };
  // Appel de la fonction « stripe » du serveur avec le jeton du joueur ; ses messages d'erreur (en français) sont gardés.
  const PREM_NET = 'Impossible de joindre Dropicards. Vérifie ta connexion, puis réessaie.';
  const PREM_LOGIN = 'Connecte-toi à ton compte Dropicards pour prendre le DropiPass (Mon profil › Me reconnecter).';
  premProto.premCall = async function (route, body, raw) {
    if (!Cloud.on()) { const e = new Error('Le paiement n’est pas disponible sur cette version de l’app.'); e.code = 'off'; throw e; }
    let t = null;
    try { t = await Cloud.token(); } catch (e) { if (e && e.code === 'network') throw e; }
    if (!t) { const e = new Error(PREM_LOGIN); e.code = 'login'; throw e; }
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 20000) : 0;
    let res, j = null;
    try {
      res = await fetch(Cloud.url + '/functions/v1/stripe/' + route, { method: 'POST', headers: { apikey: Cloud.key, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), signal: ctl ? ctl.signal : undefined, cache: 'no-store' });
      j = await res.json().catch(() => null);
    } catch (e) { const n = new Error(PREM_NET); n.code = 'network'; throw n; } finally { if (timer) clearTimeout(timer); }
    // Réponse sans adresse (arrêt immédiat avant « Supprimer mon compte », 2026-11-14) : le contenu est rendu tel quel.
    if (raw) { if (!res.ok || !j || !j.ok) { const e = new Error(premRename((j && j.error) || 'Impossible d’arrêter ton abonnement pour le moment. Réessaie plus tard.')); e.code = 'server'; e.status = res.status; throw e; } return j; }
    if (!res.ok || !j || !j.url) { const e = new Error(premRename((j && j.error) || 'Le paiement n’est pas encore ouvert. Réessaie plus tard.')); e.code = 'server'; e.status = res.status; throw e; }
    if (!/^https:\/\/(checkout|billing)\.stripe\.com\//.test(j.url) && !(navigator.webdriver && /^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(j.url))) { const e = new Error('Adresse de paiement inattendue.'); e.code = 'server'; throw e; }
    return j.url;
  };
  // Vers la page de paiement de Stripe, ou vers sa page client (gérer, changer de carte, arrêter).
  premProto.premGo = function (route) {
    const s = this.st();
    if (s.premBusy) return;
    const plan = premPlanOf(s);
    this.setState({ premBusy: route, premErr: '' });
    this.premCall(route, route === 'checkout' ? { plan: plan } : {}).then(url => {
      try { sessionStorage.setItem('pkm-premium-wait', route === 'checkout' ? String(Date.now()) : ''); } catch (e) { /* stockage indisponible */ }
      location.assign(url);
    }, e => { this.setState({ premBusy: '', premErr: e.message }); if (e.status === 409) this.gcSync && this.gcSync(); });
  };
  // Retour de Stripe (?premium=merci | annule | retour) : message, état du compte relu (le message de Stripe peut
  // arriver au serveur quelques secondes après le retour), adresse nettoyée.
  let premBack = false;
  premProto.premReturn = function () {
    if (premBack) return;
    premBack = true;
    let q = '';
    try { q = new URLSearchParams(location.search).get('premium') || ''; } catch (e) { q = ''; }
    if (!/^(merci|annule|retour)$/.test(q)) return;
    try { const u = new URL(location.href); u.searchParams.delete('premium'); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); } catch (e) { /* adresse gardée */ }
    if (q === 'annule') { setTimeout(() => { this.setState({ toast: 'Paiement annulé : rien n’a été débité.' }); this.flash(); }, 400); return; }
    const sync = () => (this.gcSync ? this.gcSync() : Promise.resolve(null));
    if (q === 'retour') { setTimeout(sync, 300); return; }
    setTimeout(() => { this.setState({ toast: 'Merci ! Ton abonnement DropiPass s’active…' }); this.flash(); }, 400);
    let n = 0;
    const poll = () => sync().then(() => {
      if (this.premOn()) { this.setState({ toast: 'Bienvenue dans le DropiPass !' }); this.flash(); return; }
      if (++n < 8) setTimeout(poll, 2500);
      else { this.setState({ toast: 'Paiement reçu par Stripe : ton DropiPass s’activera dans quelques minutes. Rouvre l’app si besoin.' }); this.flash(); }
    });
    setTimeout(poll, 1200);
  };

  // Avantages Premium appliqués dans l'app (le serveur double déjà les PA du jour).
  const premBaseQuota = premProto.scanQuota;
  premProto.scanQuota = function () {
    if (!this.premOn()) return premBaseQuota.call(this);
    const s = this.st(), used = s.scanDay === realToday() ? Number(s.scanN) || 0 : 0;
    return { max: Infinity, used: used, left: Infinity, text: 'Scans illimités avec le DropiPass', over: '' };
  };
  const premBaseRoom = premProto.binderRoom;
  premProto.binderRoom = function (s, pid, qty) { return this.premOn() ? null : premBaseRoom.call(this, s, pid, qty); };
  // Radar ouvert aux abonnés : radarLockMin (radar.js) renvoie -1 quand premOn() est vrai.

  const premBaseRender = premProto.renderVals;
  premProto.renderVals = function () {
    const r = premBaseRender.call(this), s = this.st(), plan = premPlanOf(s);
    if (!premBack) setTimeout(() => this.premReturn(), 0);
    const P = PREM_PLANS.find(p => p.id === plan), info = premInfo(s), on = this.premOn(), busy = s.premBusy || '';
    let mineTitle = 'Tu as le DropiPass', mineText = 'Merci de soutenir Dropicards !';
    if (info && info.on) {
      const formule = (PREM_PLANS.find(p => p.id === info.plan) || PREM_PLANS[0]).formule;
      if (info.status === 'past_due') { mineTitle = 'Paiement à mettre à jour'; mineText = 'Le renouvellement n’est pas passé : mets à jour ta carte dans « Gérer mon abonnement » pour garder le DropiPass.'; }
      else if (info.cancel) mineText = formule + ' · s’arrête le ' + premDate(info.until) + '. Tu gardes tous les avantages jusque-là.';
      else mineText = formule + ' · renouvelée automatiquement le ' + premDate(info.until) + '.';
    }
    r.prem = {
      logo: PREM_LOGO, logoCls: 'pkm-prem-logo pkm-prem-logo-' + PREM_VIS,
      // Texte du porteur (2026-11-15) : « Scans illimités, double XP de PK et PA, radar de boutiques, pré-gradation des
      // cartes et plein d'autres avantages… » ; même jour : « PK doublés » retiré, seul le double XP des PA reste (le 2XP
      // PK n'est offert que 30 jours au 1er abonnement).
      banner: { title: PREM_NAME, text: on ? 'DropiPass actif · voir ou gérer mon abonnement.' : 'Scans illimités, double XP de PA, Radar des boutiques, pré-gradation des cartes et plein d’autres avantages…', open: () => this.premOpen() },
      open: !!s.premOpen, close: () => this.premClose(),
      perks: PREM_PERKS.map(p => Object.assign({}, p, p.kind === 'prt' && !this.prtAny() ? { text: 'Un appui, et tu seras dans leur boutique. Les premières arrivent bientôt.' } : {}, { isScan: p.kind === 'scan', isRadar: p.kind === 'radar', isPg: p.kind === 'pg', hasProto: !!p.proto, isXp: p.kind === 'xp', isXpPk: p.kind === 'xppk', isHeart: p.kind === 'heart', isBinder: p.kind === 'binder', isHist: p.kind === 'hist', isCal: p.kind === 'cal', isVit: p.kind === 'prt', isShop: p.kind === 'shop', isEmoji: !p.kind, icoCls: 'pkm-prem-ico' })),
      buy: !on, isOn: on,
      mine: { title: mineTitle, text: mineText },
      manage: () => this.premGo('portal'),
      manageLabel: busy === 'portal' ? 'Ouverture…' : 'Gérer ou arrêter mon abonnement',
      plans: PREM_PLANS.map(p => ({
        name: p.name, price: p.price, per: p.per, sub: p.sub, hasTag: !!p.tag, tag: p.tag, hasSave: !!p.save, save: p.save,
        on: String(p.id === plan), cls: 'pkm-prem-plan' + (p.id === plan ? ' pkm-prem-plan-on' : ''),
        pick: () => this.setState({ premPlan: p.id, premErr: '' })
      })),
      cta: busy === 'checkout' ? 'Ouverture du paiement sécurisé…' : 'Prendre le DropiPass · ' + P.price + ' ' + P.per,
      buyNow: () => this.premGo('checkout'),
      busyAttr: String(!!busy),
      hasErr: !!s.premErr, err: s.premErr || '',
      soon: 'Paiement sécurisé par Stripe (carte, Apple Pay, Google Pay). Dropicards ne voit jamais ta carte.',
      later: on ? 'Fermer' : 'Plus tard',
      // « Restaurer mes achats » : seulement dans l'app iPhone (iap.js).
      hasRestore: false, restore: () => {}, restoreLabel: 'Restaurer mes achats',
      terms: [
        'Renouvellement automatique ' + P.renew + ', tant que tu n’arrêtes pas ton abonnement.',
        'Tu peux l’arrêter à tout moment, en quelques secondes, depuis Mon profil.',
        'La période déjà commencée reste due : ton abonnement s’arrête juste avant la ' + P.next + ', rien n’est débité ensuite.',
        'Tu gardes tous les avantages du DropiPass jusqu’à la fin de la période payée.'
      ].map(t => ({ text: t }))
    };
    return r;
  };
