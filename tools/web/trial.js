  // ——— Essai gratuit du DropiPass dans l'app iPhone (2026-12-28, stratégie validée par le porteur) ———
  // 14 jours pour les fêtes (jusqu'au 6 janvier 2027), puis 7 jours en permanence. La durée n'est jamais écrite ici : elle
  // vient de l'offre de lancement réglée dans App Store Connect (introductoryPrice, module natif), et l'essai n'est proposé
  // que si Apple dit que cet identifiant Apple y a droit (introEligibility). Sans offre chez Apple, l'app est inchangée.
  //  1. Écran du DropiPass : un seul gros bouton « Essayer N jours gratuits », trimestriel en avant (porteur, 2026-12-29 ; annuel avant), mensuel juste dessous, date
  //     et prix du premier paiement. Règle d'Apple : le montant débité (24,99 €) reste le prix le plus visible.
  //  2. Après la valeur des 3 premières cartes scannées : une proposition, une seule fois. Fenêtre « Accès verrouillé » et
  //     bannière : même bouton.
  //  3. Pendant l'essai, sur l'accueil : variation de la valeur de la collection sur 7 jours (hausse comme baisse, à partir
  //     de 1 €). Pas de rappel de fin d'essai dans l'app (porteur, 2026-12-29) : seul l'e-mail part, du serveur (061, « notify »).
  // Ce module partage la portée des autres : ses noms commencent par TR_ ou tr.
  const trProto = Component.prototype;
  const TR_KEY = 'pkm-trial-v1', TR_SEEN = 3, TR_DAY = 86400000;
  const TR_UNIT = [1, 7, 30, 365]; // jour, semaine, mois, année (StoreKit : 0 à 3)
  const TR_FETES = '2027-01-06';
  const trMem = (() => { try { return JSON.parse(localStorage.getItem(TR_KEY) || '{}') || {}; } catch (e) { return {}; } })();
  const trSave = patch => { Object.assign(trMem, patch); try { localStorage.setItem(TR_KEY, JSON.stringify(trMem)); } catch (e) { /* stockage indisponible */ } };
  const trDaysOf = p => {
    const o = p && p.introductoryPrice, u = o && o.subscriptionPeriod;
    if (!o || !u || Number(o.paymentMode) !== 0 || Number(p.introEligibility) !== 2) return 0;
    const n = (Number(o.numberOfPeriods) || 1) * (Number(u.numberOfUnits) || 0) * (TR_UNIT[Number(u.unit)] || 0);
    return n > 0 && n <= 366 ? n : 0;
  };
  const trDate = (t, year) => new Date(t).toLocaleDateString('fr-FR', year ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' });
  const trIso = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const trNb = t => t.replace(/ ([:;!?])/g, '\u00a0$1');
  // Jours d'essai de la formule pour ce joueur (0 : pas d'essai).
  trProto.trDays = function (plan) { return storeIap && !this.premOn() ? iap.trial[IAP_SUBS[plan]] || 0 : 0; };
  // Formule mise en avant et choisie d'office : trimestrielle avec l'essai, annuelle sans essai.
  const TR_LEAD = 'quarter';
  const trLead = () => (storeIap && iap.trial[IAP_SUBS[TR_LEAD]] ? TR_LEAD : 'year');
  // « 24,99 € tous les 3 mois », « 69,99 € par an ».
  const trPer = P => (P.id === 'quarter' || P.id === 'semester' ? P.renew : P.per);
  // « 0 € » dans la devise d'Apple (« 0 $US » sur un compte américain), jamais deux monnaies dans la même phrase.
  const trZero = id => {
    const m = iap.meta[IAP_SUBS[id]];
    if (!m) return iap.prices[IAP_SUBS[id]] && !/€/.test(iap.prices[IAP_SUBS[id]]) ? 'Gratuit' : '0 €';
    if (m.cur === 'EUR') return '0 €';
    try { return new Intl.NumberFormat(iapLocale(), { style: 'currency', currency: m.cur, minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(0).replace(/\u202f/g, '\u00a0'); } catch (e) { return 'Gratuit'; }
  };
  const trLabel = n => 'Essayer ' + n + ' jours gratuits';
  // Essai en cours : date de fin et arrêt demandé ou non.
  const trOn = s => { const p = premInfo(s); return p && p.on && p.status === 'trialing' && p.until ? { end: Date.parse(p.until), stop: !!p.cancel, plan: p.plan } : null; };

  // Prix de la semaine des cartes possédées aujourd'hui : quantité × (valeur du jour − valeur il y a 7 jours). Les ajouts
  // et les ventes n'y comptent pas ; mêmes valeurs que la courbe « 1 semaine » de l'accueil.
  let trWeek = 0;
  const trBaseTrend = trProto.homeTrend;
  trProto.homeTrend = function (x) {
    let d = 0;
    try {
      const days = SEALED.doc && SEALED.doc.days;
      Object.keys(x.c.stock || {}).forEach(id => {
        const p = x.P[id], q = x.c.stock[id] ? x.c.stock[id].qty : 0;
        if (!p || !(q > 0)) return;
        const V = HomeCore.points(p, x.val(p) || 0, x.hist[p.id], this.cote(p), days, TODAY);
        if (isFinite(V[3] - V[1])) d += q * (V[3] - V[1]);
      });
    } catch (e) { d = 0; }
    trWeek = d;
    return trBaseTrend.apply(this, arguments);
  };

  // Cartes dont la valeur vient d'être vue au scan (fiche refermée ou carte ajoutée) : à la 3ᵉ, l'essai est proposé.
  let trCur = '', trVal = 0;
  const trWatch = inst => {
    const s = inst.st(), id = s.screen === 'scan' ? s.scanPid || '' : '';
    if (id) { trCur = id; return; }
    if (!trCur) return;
    const pid = trCur; trCur = '';
    if (trMem.asked || s.screen !== 'scan' || s.scanAsk) return; // scanAsk : « Pas la bonne carte ? »
    const seen = Object.assign({}, trMem.seen || {});
    seen[pid] = SCAN.cashK === pid ? Number(SCAN.cashV) || 0 : 0;
    trSave({ seen: seen });
    if (Object.keys(seen).length >= TR_SEEN && !gsOn) setTimeout(() => trAsk(inst, 0), 500);
  };
  const trHold = on => { SCAN.pauseUntil = Date.now() + (on ? 3600000 : SCAN.PAUSE_MS); };
  const trAsk = (inst, n) => {
    const s = inst.st();
    if (trMem.asked || s.screen !== 'scan' || !inst.trDays(TR_LEAD)) return;
    // Une autre carte est ouverte, ou l'animation d'ajout au classeur n'est pas finie : on attend la fin.
    if (s.scanPid) return;
    if (document.querySelector('.pkm-afx')) { if (n < 20) setTimeout(() => trAsk(inst, n + 1), 400); return; }
    trSave({ asked: trIso(Date.now()) });
    trHold(true);
    inst.setState({ trAsk: true });
  };
  // Annonce de l'offre de fêtes à l'ouverture, pour les joueurs déjà inscrits (validée par le porteur le
  // 2026-12-28 ; coupée si TR_NEWS est faux ; essai et tests : ?trnews=1). Une fois, sur l'accueil calme, 14 jours seulement ;
  // elle remplace alors la proposition après le scan. Nouveaux joueurs (installés après TR_NEWS_FROM) : jamais.
  const TR_NEWS = true, TR_NEWS_FROM = '2026-12-29';
  const trNewsForce = /[?&]trnews=1/.test(location.search); // lu au chargement : l'app nettoie ensuite l'adresse
  let trNewsAt = 0;
  const trNews = inst => {
    if (trNewsAt || trMem.asked || !(TR_NEWS || trNewsForce) || inst.trDays(TR_LEAD) !== 14 || trIso(Date.now()) > TR_FETES) return;
    const s = inst.st();
    if (!(s.since && s.since < TR_NEWS_FROM) || s.screen !== 'home') return;
    trNewsAt = setTimeout(() => {
      trNewsAt = 0;
      if (trMem.asked) return;
      if (!ugQuiet(inst.st())) { trNews(inst); return; } // une fenêtre est ouverte : on attend l'accueil calme
      if (!inst.trDays(TR_LEAD)) return;
      trSave({ asked: trIso(Date.now()) });
      inst.setState({ trAsk: 'news' });
    }, 1500);
  };
  trProto.trGo = function () { this.setState({ trAsk: false }); this.premOpen(); };

  // Tests navigateur : variation de la semaine imposée.
  let trForce = null;
  try { if (navigator.webdriver) window.__trWeek = v => { trForce = v; trMem.weekOff = 0; UG.app && UG.app.setState({ iapTick: Math.random() }); }; } catch (e) { /* rien */ }
  const trBaseClose = trProto.premClose;
  trProto.premClose = function () { if (this.st().screen === 'scan') trHold(false); return trBaseClose.apply(this, arguments); };

  // Bandeau de l'accueil pendant l'essai (valeur de la semaine).
  trProto.trHome = function (s) {
    const t = trOn(s), now = Date.now();
    if (!t || !(t.end > now)) return { show: false };
    const wk = Math.round((trForce === null ? trWeek : trForce) * 100) / 100, off = Number(trMem.weekOff) || 0;
    if (Math.abs(wk) < 1 || now - off < 7 * TR_DAY || s.mask) return { show: false };
    return { show: true, cls: 'pkm-tr-home', title: trNb('Ta collection a ' + (wk > 0 ? 'pris ' : 'perdu ') + this.eur(Math.abs(wk)) + ' cette semaine'),
      text: wk > 0 ? 'Avec le DropiPass, regarde quelles cartes ont monté dans l’historique des prix.' : 'Les prix bougent. Avec le DropiPass, suis chaque carte dans l’historique des prix.',
      off: () => { trSave({ weekOff: now }); this.setState({ iapTick: now }); } };
  };

  const trBaseRender = trProto.renderVals;
  trProto.renderVals = function () {
    const r = trBaseRender.call(this), s = this.st();
    if (typeof SCAN !== 'undefined' && storeIap) { trWatch(this); trNews(this); }
    const plan = premPlanOf(s), days = this.trDays(plan), best = this.trDays(TR_LEAD) || days, now = Date.now();
    // « tr » porte déjà la page « Information sur les grades » (échelle des grades) : complété, jamais remplacé (2026-12-29 : la
    // page était vide depuis l'essai gratuit).
    r.tr = Object.assign({}, r.tr, { ask: { open: false }, home: storeIap ? this.trHome(s) : { show: false } });
    if (r.lockw) r.lockw.premLabel = best ? trLabel(best) : 'Découvrir le DropiPass';
    const pr = r.prem;
    if (!pr) return r;
    pr.trial = { on: false };
    if (best) {
      pr.banner = Object.assign({}, pr.banner, { text: best + ' jours gratuits pour tout essayer : scans illimités, Radar des boutiques, historique des prix et plein d’autres avantages…' });
      if (s.trAsk) {
        const news = s.trAsk === 'news', vals = news ? [] : Object.values(trMem.seen || {}), sum = vals.reduce((a, b) => a + b, 0);
        const P = PREM_PLANS.find(p => p.id === TR_LEAD), price = iap.prices[IAP_SUBS[TR_LEAD]] || P.price;
        r.tr.ask = { open: true, hasSum: sum > 0, sum: this.eur(sum), title: news ? 'Cadeau de fêtes : 14 jours de DropiPass gratuits' : sum > 0 ? 'Tes ' + vals.length + ' premières cartes valent' : 'Et si tu scannais tout ton classeur ?',
          text: news ? 'Scans illimités, Radar des boutiques et historique des prix. À prendre jusqu’au 6 janvier.' : 'Scanne le reste de ton classeur sans limite, et suis la valeur de chaque carte.', go: () => this.trGo(), label: trLabel(best),
          pay: trZero(TR_LEAD) + ' aujourd’hui, puis ' + price + ' ' + trPer(P) + ' à partir du ' + trDate(now + best * TR_DAY) + '. Tu peux arrêter avant.',
          later: news ? 'Plus tard' : 'Continuer à scanner', close: () => { if (!news) trHold(false); this.setState({ trAsk: false }); } };
      }
    }
    if (days && pr.buy) {
      const P = PREM_PLANS.find(p => p.id === plan), price = iap.prices[IAP_SUBS[plan]] || P.price, end = now + days * TR_DAY, busy = s.premBusy === 'checkout';
      const more = !!s.trMore || plan === 'semester' || plan === 'year';
      const line = id => { const i = PREM_PLANS.findIndex(p => p.id === id); return Object.assign({}, pr.plans[i], { cls: 'pkm-tr-plan' + (id === TR_LEAD ? ' pkm-tr-plan-xl' : '') + (id === plan ? ' pkm-tr-plan-on' : '') }); };
      const fetes = days === 14 && trIso(now) <= TR_FETES;
      pr.buy = false;
      pr.trial = {
        on: true, fetes: fetes, fetesText: 'Offre de fêtes : 14 jours au lieu de 7, jusqu’au 6 janvier',
        plans: [TR_LEAD, 'month'].concat(more ? ['semester', 'year'] : []).map(line),
        hasMore: !more, more: () => this.setState({ trMore: true }),
        pay: trZero(plan) + ' aujourd’hui, puis ' + price + ' ' + trPer(P) + ' à partir du ' + trDate(end, true) + '.',
        cta: busy ? 'Connexion à l’App Store…' : trLabel(days), go: () => this.iapBuy('sub', plan),
        steps: [
          { when: 'Aujourd’hui', text: 'Tout le DropiPass est débloqué. Tu ne paies rien.' },
          { when: 'Le ' + trDate(end - 2 * TR_DAY), text: 'On te rappelle la fin de l’essai, par e-mail.' },
          { when: 'Le ' + trDate(end), text: trNb('Premier paiement : ' + price + '. Rien à payer si tu arrêtes au plus tard le ' + trDate(end - TR_DAY - 3600000) + '.') }
        ]
      };
      pr.terms = [
        'Essai gratuit de ' + days + ' jours, une seule fois par identifiant Apple.',
        'À la fin de l’essai, l’abonnement commence automatiquement : ' + price + ' ' + P.per + ', débités sur ton compte Apple, puis renouvelés ' + P.renew + '.',
        'Pour ne pas être débité, arrête l’essai au moins 24 heures avant sa fin dans Réglages › ton nom › Abonnements, ou avec « Gérer mon abonnement ». Tu gardes les avantages jusqu’à la fin de l’essai.',
        'Le 2XP PK de 30 jours est offert au premier paiement, pas pendant l’essai.'
      ].map(t => ({ text: t }));
    }
    const t = trOn(s);
    if (t && pr.isOn) {
      const F = PREM_PLANS.find(p => p.id === t.plan) || PREM_PLANS[0], price = iap.prices[IAP_SUBS[F.id]] || F.price;
      pr.mine = { title: 'Essai gratuit jusqu’au ' + trDate(t.end), text: t.stop
        ? 'Tu as arrêté ton abonnement : rien ne sera débité. Tu gardes tous les avantages jusqu’à la fin de l’essai.'
        : 'Premier paiement le ' + trDate(t.end, true) + ' : ' + price + ' ' + trPer(F) + '. Pour ne rien payer, arrête au moins 24 heures avant.' };
      pr.banner = Object.assign({}, pr.banner, { text: 'Essai gratuit jusqu’au ' + trDate(t.end) + ' · voir ou gérer mon abonnement.' });
    }
    if (days || t) pr.perks = pr.perks.map(p => (p.kind === 'xppk' ? Object.assign({}, p, { title: '2XP PK offert au 1er paiement' }) : p));
    return r;
  };
