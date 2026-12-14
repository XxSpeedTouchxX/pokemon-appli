  // ——— Achats intégrés d'Apple dans l'app iPhone (2026-12-04, porteur : « passer tous les paiements sur Apple », option A)
  // Dans l'app iPhone, le DropiPass (4 formules) et les recharges de PA s'achètent avec l'identifiant Apple du joueur
  // (StoreKit 2, module natif @capgo/native-purchases du dossier mobile/), jamais avec Stripe ni un lien vers le site.
  // Le site dropicards.fr garde Stripe (premium.js, pkshop.js), aux mêmes prix.
  // Déroulé d'un achat : prix lus chez Apple (getProducts) → achat (purchaseProduct, avec l'identifiant du compte
  // Dropicards en « appAccountToken ») → l'app envoie le numéro de la transaction au serveur (fonction « apple »,
  // tools/supabase/functions/apple), qui la relit chez Apple, la range (048_paiements_apple.sql) et ouvre le DropiPass
  // ou crédite les PA → seulement alors l'app clôt la transaction (finishTransaction). Une transaction non close (app
  // fermée, réseau coupé) revient à l'ouverture suivante et repasse par le serveur, qui ne crédite jamais deux fois.
  // « Restaurer mes achats » renvoie les achats en cours de l'identifiant Apple au serveur. « Gérer mon abonnement »
  // ouvre la page des abonnements d'Apple. Achats ouverts à tous les comptes connectés dans l'app iPhone (2026-12-11) ; sur le site, réservés aux admins tant que NOBUY_ON (store.js) est vrai.
  // Pour les tests automatiques seulement : window.__pkmIapFake remplace le module natif (navigator.webdriver).
  // Ce module partage la portée des autres : ses noms commencent par IAP_ ou iap.
  const IAP_SUBS = { year: 'fr.dropicards.app.dropipass.annuel', semester: 'fr.dropicards.app.dropipass.semestriel', quarter: 'fr.dropicards.app.dropipass.trimestriel', month: 'fr.dropicards.app.dropipass.mensuel' };
  const IAP_PAS = { pa_500: 'fr.dropicards.app.pa.500', pa_1500: 'fr.dropicards.app.pa.1500', pa_3000: 'fr.dropicards.app.pa.3000', pa_5000: 'fr.dropicards.app.pa.5000' };
  const IAP_ALL = Object.values(IAP_SUBS).concat(Object.values(IAP_PAS));
  const iapProto = Component.prototype;
  const iapPlug = () => {
    try {
      if (navigator.webdriver && window.__pkmIapFake) return window.__pkmIapFake;
      const c = window.Capacitor;
      return (c && c.Plugins && c.Plugins.NativePurchases) || null;
    } catch (e) { return null; }
  };
  // Prix d'Apple (dans la devise et la langue du compte Apple), état des achats Apple du compte (apple_state).
  const iap = { prices: {}, meta: {}, loading: null, state: null, started: false };
  const IAP_NET = 'Impossible de joindre Dropicards. Vérifie ta connexion : ton achat sera vérifié à la prochaine ouverture de l’app.';
  const IAP_LOGIN = 'Connecte-toi à ton compte Dropicards avant d’acheter (Mon profil › Me reconnecter).';
  const IAP_OFF = 'Les achats ne sont pas disponibles sur cette version de l’app. Mets-la à jour depuis l’App Store.';
  const iapErr = (msg, code) => Object.assign(new Error(msg), { code: code });
  // Le serveur relit l'achat chez Apple et le range ; ses messages d'erreur (en français) sont gardés.
  const iapVerify = async txId => {
    if (typeof Cloud === 'undefined' || !Cloud.on()) throw iapErr(IAP_OFF, 'off');
    let t = null;
    try { t = await Cloud.token(); } catch (e) { if (e && e.code === 'network') throw iapErr(IAP_NET, 'network'); }
    if (!t) throw iapErr(IAP_LOGIN, 'login');
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 25000) : 0;
    let res, j = null;
    try {
      res = await fetch(Cloud.url + '/functions/v1/apple/verify', { method: 'POST', headers: { apikey: Cloud.key, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ transactionId: String(txId) }), signal: ctl ? ctl.signal : undefined, cache: 'no-store' });
      j = await res.json().catch(() => null);
    } catch (e) { throw iapErr(IAP_NET, 'network'); } finally { if (timer) clearTimeout(timer); }
    if (!res.ok || !j || !j.ok) throw Object.assign(iapErr(premRename((j && j.error) || 'Achat pas encore vérifié. Réessaie dans un instant.'), 'server'), { status: res.status });
    return j;
  };
  const iapUid = () => { try { const s = Cloud.session(); return (s && s.uid) || ''; } catch (e) { return ''; } };
  const iapNum = n => Number(n).toLocaleString('fr-FR').replace(/\s/g, ' ');
  // « soit … par mois », « … d'économie » et « −42 % » calculés sur les prix d'Apple, dans leur devise (2026-12-05,
  // porteur : TestFlight affichait « 59,99 $US » à côté de « soit 5,83 € par mois »). Sans prix d'Apple chargés, ou sans
  // devise commune avec la formule mensuelle, ces lignes sont masquées : jamais d'euros à côté d'une autre monnaie.
  const IAP_MONTHS = { year: 12, semester: 6, quarter: 3, month: 1 };
  const iapLocale = () => { try { return (navigator.languages && navigator.languages[0]) || navigator.language || 'fr-FR'; } catch (e) { return 'fr-FR'; } };
  const iapMoney = (v, cur) => {
    try { return new Intl.NumberFormat(iapLocale(), { style: 'currency', currency: cur }).format(v).replace(/\u202f/g, '\u00a0'); } catch (e) { return ''; }
  };
  const iapPlanExtra = P => {
    const n = IAP_MONTHS[P.id] || 1, best = P.id === 'year' ? 'Meilleure offre' : '';
    const hide = { sub: n === 1 ? P.sub : '', save: '', hasSave: false, tag: best, hasTag: !!best };
    if (n === 1) return hide;
    const a = iap.meta[IAP_SUBS[P.id]], m = iap.meta[IAP_SUBS.month];
    if (!a || !m || a.cur !== m.cur) return hide;
    const full = m.v * n, per = iapMoney(a.v / n, a.cur), gain = Math.round((full - a.v) * 100) / 100, pct = Math.round((1 - a.v / full) * 100);
    if (!per) return hide;
    const save = gain > 0 ? iapMoney(gain, a.cur) : '', tag = [best, pct > 0 ? '−' + pct + '\u00a0%' : ''].filter(Boolean).join(' · ');
    return { sub: 'soit ' + per + ' par mois', save: save ? save + ' d’économie' : '', hasSave: !!save, tag: tag, hasTag: !!tag };
  };
  // Prix d'Apple, lus une fois (et de nouveau si la première lecture a échoué).
  iapProto.iapLoad = function () {
    const P = iapPlug();
    if (!P || iap.loading) return;
    iap.loading = Promise.resolve(P.getProducts({ productIdentifiers: IAP_ALL })).then(r => {
      (r && Array.isArray(r.products) ? r.products : []).forEach(p => {
        if (!p || !p.identifier || !p.priceString) return;
        iap.prices[p.identifier] = String(p.priceString);
        // Prix chiffré et devise d'Apple (product.price, priceFormatStyle.currencyCode) pour les « soit … par mois ».
        const v = Number(p.price), cur = String(p.currencyCode || '').toUpperCase();
        iap.meta[p.identifier] = isFinite(v) && v > 0 && /^[A-Z]{3}$/.test(cur) ? { v: v, cur: cur } : null;
      });
      this.setState({ iapTick: Date.now() });
    }, () => { iap.loading = null; });
  };
  // Achats Apple du compte (formule, Apple ou Stripe, 1ʳᵉ recharge encore doublée).
  iapProto.iapSync = function () {
    if (typeof Cloud === 'undefined' || !Cloud.on() || !Cloud.session()) return Promise.resolve(null);
    return Cloud.rpc('apple_state').then(r => { if (r && typeof r === 'object') { iap.state = r; this.setState({ iapTick: Date.now(), paShop: { first: !!r.first, bought: 0 } }); } return r; }, () => null);
  };
  // Une transaction d'Apple → serveur → close. Renvoie la réponse du serveur.
  iapProto.iapSettle = async function (tx) {
    const id = String(tx && tx.transactionId || '');
    if (!/^\d{1,20}$/.test(id)) throw iapErr('Achat illisible. Utilise « Restaurer mes achats ».', 'server');
    const v = await iapVerify(id);
    const P = iapPlug();
    try { if (P) await P.finishTransaction({ transactionId: id }); } catch (e) { /* déjà close */ }
    return v;
  };
  // Achats laissés en suspens (app fermée pendant la vérification, réseau coupé, accord parental accordé plus tard),
  // et renouvellements signalés par Apple pendant que l'app est ouverte : vérifiés sans rien afficher, sauf un gain.
  iapProto.iapStart = function () {
    const P = iapPlug();
    if (iap.started || !P || typeof Cloud === 'undefined' || !Cloud.on() || !Cloud.session()) return;
    iap.started = true;
    this.iapSync();
    const quiet = tx => this.iapSettle(tx).then(v => { this.iapAfter(v, true); return v; }, () => null);
    Promise.resolve(P.configure ? P.configure({ autoFinishTransactions: false }) : null).catch(() => null).then(() => {
      if (P.addListener) { try { P.addListener('transactionUpdated', quiet); } catch (e) { /* ancien module */ } }
      if (P.getUnfinishedTransactions) return P.getUnfinishedTransactions().then(r => Promise.all(((r && r.transactions) || []).map(quiet)), () => null);
      return null;
    });
  };
  // Après un achat vérifié : solde et DropiPass relus, message.
  iapProto.iapAfter = function (v, quiet) {
    if (!v) return;
    const sync = this.gcSync ? this.gcSync() : Promise.resolve(null);
    this.iapSync();
    if (v.kind === 'pa' && !v.already) {
      const n = Number(v.pa_given) || 0;
      Promise.resolve(sync).then(() => {
        this.setState({ toast: n > 0 ? '+' + iapNum(n) + ' PA ajoutés à ton solde !' : 'Tes PA sont ajoutés à ton solde !', shopPaAsk: null, paAdult: false }); this.flash();
        if (n > 0 && typeof gmParty === 'function') setTimeout(() => gmParty(500), 200);
      });
    } else if (v.kind === 'sub' && !quiet) {
      Promise.resolve(sync).then(() => { this.setState({ toast: v.premium ? 'Bienvenue dans le DropiPass !' : 'Achat vérifié.' }); this.flash(); });
    }
  };
  // Acheter : kind « sub » (formule du DropiPass) ou « pa » (recharge de PA).
  iapProto.iapBuy = async function (kind, key) {
    const s = this.st(), errKey = kind === 'sub' ? 'premErr' : 'paErr', busyKey = kind === 'sub' ? 'premBusy' : 'paBusy';
    if (s.premBusy || s.paBusy) return;
    const P = iapPlug(), pid = kind === 'sub' ? IAP_SUBS[key] : IAP_PAS[key];
    if (!P || !pid) { this.setState({ [errKey]: IAP_OFF }); return; }
    if (typeof Cloud === 'undefined' || !Cloud.on() || !Cloud.session() || !iapUid()) { this.setState({ [errKey]: IAP_LOGIN }); return; }
    if (kind === 'pa' && !s.paAdult) { this.setState({ paErr: 'Coche la case pour continuer.' }); return; }
    this.setState({ [busyKey]: kind === 'sub' ? 'checkout' : true, [errKey]: '' });
    let tx = null;
    try {
      tx = await P.purchaseProduct({ productIdentifier: pid, productType: kind === 'sub' ? 'subs' : 'inapp', quantity: 1, appAccountToken: iapUid(), isConsumable: kind === 'pa', autoAcknowledgePurchases: false });
    } catch (e) {
      const m = String(e && (e.message || e.errorMessage) || e || '');
      if (/cancel/i.test(m)) { this.setState({ [busyKey]: kind === 'sub' ? '' : false, toast: 'Achat annulé : rien n’a été débité.' }); this.flash(); return; }
      if (/pending/i.test(m)) { this.setState({ [busyKey]: kind === 'sub' ? '' : false, [errKey]: 'Achat en attente d’accord (Partage familial ou contrôle parental). Il sera ajouté dès qu’il sera accepté.' }); return; }
      this.setState({ [busyKey]: kind === 'sub' ? '' : false, [errKey]: 'L’App Store n’a pas pu faire l’achat. Réessaie dans un instant.' });
      return;
    }
    try {
      const v = await this.iapSettle(tx);
      this.setState({ [busyKey]: kind === 'sub' ? '' : false });
      this.iapAfter(v, false);
    } catch (e) {
      // Payé chez Apple mais pas encore vérifié : la transaction reste ouverte et repassera au prochain lancement.
      this.setState({ [busyKey]: kind === 'sub' ? '' : false, [errKey]: (e && e.message) || IAP_NET });
    }
  };
  // « Restaurer mes achats » (exigé par Apple) : abonnement en cours et achats non clos de cet identifiant Apple.
  iapProto.iapRestore = async function () {
    const s = this.st();
    if (s.premBusy) return;
    const P = iapPlug();
    if (!P) { this.setState({ premErr: IAP_OFF }); return; }
    if (typeof Cloud === 'undefined' || !Cloud.on() || !Cloud.session()) { this.setState({ premErr: IAP_LOGIN }); return; }
    this.setState({ premBusy: 'restore', premErr: '' });
    let list = [];
    try {
      if (P.restorePurchases) await P.restorePurchases();
      const a = await P.getPurchases({ onlyCurrentEntitlements: true }).catch(() => ({ purchases: [] }));
      const b = P.getUnfinishedTransactions ? await P.getUnfinishedTransactions().catch(() => ({ transactions: [] })) : { transactions: [] };
      list = ((a && a.purchases) || []).concat((b && b.transactions) || []).filter(t => t && IAP_ALL.indexOf(t.productIdentifier) >= 0);
    } catch (e) { this.setState({ premBusy: '', premErr: 'L’App Store ne répond pas. Réessaie dans un instant.' }); return; }
    const seen = {}, done = [];
    let err = '';
    for (const t of list) {
      const id = String(t.transactionId || '');
      if (!id || seen[id]) continue;
      seen[id] = 1;
      try { done.push(await this.iapSettle(t)); } catch (e) { err = (e && e.message) || IAP_NET; }
    }
    this.setState({ premBusy: '' });
    if (this.gcSync) await Promise.resolve(this.gcSync()).catch(() => null);
    this.iapSync();
    if (err && !done.length) { this.setState({ premErr: err }); return; }
    const sub = done.some(v => v.kind === 'sub' && v.premium), pa = done.reduce((n, v) => n + (v.kind === 'pa' && !v.already ? Number(v.pa_given) || 0 : 0), 0);
    this.setState({ toast: sub ? 'DropiPass restauré !' + (pa ? ' +' + iapNum(pa) + ' PA ajoutés.' : '') : pa ? '+' + iapNum(pa) + ' PA ajoutés à ton solde !' : 'Aucun achat à restaurer sur cet identifiant Apple.' });
    this.flash();
  };
  // « Gérer mon abonnement » : page des abonnements d'Apple (arrêt, changement de formule).
  iapProto.iapManage = function () {
    const P = iapPlug();
    const web = () => { try { location.href = 'itms-apps://apps.apple.com/account/subscriptions'; } catch (e) { /* rien */ } };
    if (P && P.manageSubscriptions) Promise.resolve(P.manageSubscriptions()).catch(web); else web();
  };

  // Pas de tirage au sort de lots physiques dans l'app iPhone (2026-12-04, porteur : « dans la version iOS, désactive
  // aussi les tirages au sort de lots physiques du PK shop ») : la rubrique des tickets Bronze, Argent et Or, leur fiche,
  // leur compteur et leurs mentions dans les règles sont retirés. Les achats directs (booster, item rare, ETB : sans
  // hasard) et le site restent inchangés. Ma ligue garde sa grille (classement, pas un tirage).
  // Même chose dans l'app Android (2026-12-14, préparation de la vérification Google Play).
  if (storeIap || storeApp) {
    try {
      const pk = LEGAL.pk.blocks;
      for (let i = pk.length - 1; i >= 0; i--) if (pk[i][0] === 'PK shop et tirage au sort') pk.splice(i, 1);
      pk.forEach(b => { b[1] = b[1].replace('à obtenir des tickets de tirage au sort ou des lots offerts par l’éditeur', 'à obtenir des articles offerts par l’éditeur (achats directs en quantité limitée)'); });
    } catch (e) { /* textes légaux absents */ }
    const iapBasePk = iapProto.pkView;
    iapProto.pkView = function (s) { return Object.assign(iapBasePk.call(this, s), { wrapCls: '', hasTickets: false }); };
    if (storeApp) {
      // App Android : mêmes retraits que dans le rendu de l'app iPhone ci-dessous (tickets, fiche, règles).
      const drawBaseRender = iapProto.renderVals;
      iapProto.renderVals = function () {
        const r = drawBaseRender.apply(this, arguments);
        if (r.legal && r.legal.pk && Array.isArray(r.legal.pk.shop)) r.legal.pk.shop = r.legal.pk.shop.filter(x => !x.isTicket);
        if (r.pks && Array.isArray(r.pks.tickets)) {
          r.pks.tickets = [];
          if (r.pks.sheet) r.pks.sheet = Object.assign({}, r.pks.sheet, { open: false });
          if (typeof r.pks.rules === 'string') r.pks.rules = 'Participation gratuite : les PK se gagnent sans achat et n’ont aucune valeur en euros. Achats directs en quantité limitée, réassort le 1er de chaque mois à 20 h, un par compte et par mois. Achats ouverts 7 jours après la confirmation de ton adresse ; pièce d’identité vérifiée avant tout envoi. Google n’est ni organisateur, ni partenaire, ni sponsor de ces offres.';
        }
        return r;
      };
    }
  }
  if (storeIap) {
    // Ouverture de l'offre ou de « Recharger mes PA » : prix d'Apple et état du compte relus.
    const iapBaseOpen = iapProto.premOpen;
    iapProto.premOpen = function () { const r = iapBaseOpen.apply(this, arguments); this.iapLoad(); this.iapSync(); return r; };
    const iapBasePa = iapProto.paStoreOpen;
    iapProto.paStoreOpen = function () { const r = iapBasePa.apply(this, arguments); this.iapLoad(); this.iapSync(); return r; };
    // Jamais de page de Stripe dans l'app iPhone, même par une entrée oubliée.
    iapProto.premGo = function (route) { if (route === 'portal') this.iapManage(); else this.iapBuy('sub', premPlanOf(this.st())); };
    iapProto.paPay = function (k) { this.iapBuy('pa', k && k.id); };
    const iapBaseRender = iapProto.renderVals;
    iapProto.renderVals = function () {
      const r = iapBaseRender.call(this), s = this.st();
      if (!iap.started) setTimeout(() => this.iapStart(), 0);
      const price = (id, dflt) => iap.prices[id] || dflt;
      const st = iap.state || {}, web = st.store === 'stripe';
      if (r.prem) {
        const plan = premPlanOf(s), P = PREM_PLANS.find(p => p.id === plan), busy = s.premBusy || '';
        r.prem.plans = r.prem.plans.map((p, i) => Object.assign({}, p, { price: price(IAP_SUBS[PREM_PLANS[i].id], p.price) }, iapPlanExtra(PREM_PLANS[i])));
        r.prem.cta = busy === 'checkout' ? 'Connexion à l’App Store…' : 'Prendre le DropiPass · ' + price(IAP_SUBS[plan], P.price) + ' ' + P.per;
        r.prem.buyNow = () => this.iapBuy('sub', plan);
        r.prem.soon = 'Paiement avec ton identifiant Apple, par l’App Store. Dropicards ne voit jamais ta carte.';
        r.prem.terms = [
          'Le paiement est débité sur ton compte Apple à la confirmation de l’achat.',
          'L’abonnement se renouvelle automatiquement ' + P.renew + ', sauf si tu l’arrêtes au moins 24 heures avant la fin de la période en cours. Le renouvellement est débité dans les 24 heures qui précèdent cette fin.',
          'Tu peux gérer ou arrêter ton abonnement à tout moment dans Réglages › ton nom › Abonnements, ou avec « Gérer mon abonnement ».',
          'Tu gardes tous les avantages du DropiPass jusqu’à la fin de la période payée.'
        ].map(t => ({ text: t }));
        r.prem.hasRestore = true;
        r.prem.restore = () => this.iapRestore();
        r.prem.restoreLabel = busy === 'restore' ? 'Vérification de tes achats…' : 'Restaurer mes achats';
        r.prem.busyAttr = String(!!busy);
        if (r.prem.isOn && web) {
          // Abonnement pris sur dropicards.fr : il se gère sur le site (pas de lien vers un autre paiement dans l'app).
          r.prem.mine = { title: r.prem.mine.title, text: 'Ton abonnement a été pris sur le site Dropicards : tu le gères depuis le site, dans Mon profil.' };
          r.prem.manage = () => { this.setState({ toast: 'Abonnement pris sur le site Dropicards : gère-le depuis le site.' }); this.flash(); };
          r.prem.manageLabel = 'Abonnement pris sur le site';
        } else {
          r.prem.manage = () => this.iapManage();
          r.prem.manageLabel = 'Gérer mon abonnement';
          const info = premInfo(s);
          if (r.prem.isOn && info && info.on && info.status === 'past_due') r.prem.mine = { title: 'Paiement à mettre à jour', text: 'Le renouvellement n’est pas passé : mets à jour ton moyen de paiement dans Réglages › ton nom › Paiement et livraison pour garder le DropiPass.' };
        }
      }
      // Supprimer mon compte : un abonnement Apple s'arrête chez Apple, pas par Dropicards (le serveur refuse sinon).
      if (r.trainer && r.trainer.delText && st.store === 'apple') r.trainer.delText = r.trainer.delText.replace(/ Ton abonnement .*? plus aucun prélèvement\./, ' Arrête d’abord ton abonnement ' + PREM_NAME + ' dans Réglages › ton nom › Abonnements : Dropicards ne peut pas l’arrêter à ta place.');
      if (r.legal && r.legal.pk && Array.isArray(r.legal.pk.shop)) r.legal.pk.shop = r.legal.pk.shop.filter(x => !x.isTicket);
      if (r.pks && Array.isArray(r.pks.tickets)) {
        r.pks.tickets = [];
        if (r.pks.sheet) r.pks.sheet = Object.assign({}, r.pks.sheet, { open: false });
        if (typeof r.pks.rules === 'string') r.pks.rules = 'Participation gratuite : les PK se gagnent sans achat et n’ont aucune valeur en euros. Achats directs en quantité limitée, réassort le 1er de chaque mois à 20 h, un par compte et par mois. Achats ouverts 7 jours après la confirmation de ton adresse ; pièce d’identité vérifiée avant tout envoi. Apple n’est ni organisateur, ni partenaire, ni sponsor de ces offres.';
      }
      if (r.pas && r.pas.packs) {
        r.pas.packs = r.pas.packs.map((p, i) => {
          const k = SHOP_PA_PACKS[i], e = price(IAP_PAS[k.id], p.price);
          return Object.assign({}, p, { price: e, aria: String(p.aria || '').replace(k.eur, e) });
        });
        const ask = r.pas.ask, k = SHOP_PA_PACKS[s.shopPaAsk];
        if (ask && ask.open && k) {
          const e = price(IAP_PAS[k.id], k.eur), live = !!iapPlug() && typeof Cloud !== 'undefined' && Cloud.on();
          Object.assign(ask, {
            price: e, live: live, notLive: !live, hasWaive: false,
            soon: live ? 'Paiement avec ton identifiant Apple, par l’App Store. Dropicards ne voit jamais ta carte ; tes PA arrivent tout de suite.'
              : IAP_OFF,
            payLabel: live ? (s.paBusy ? 'Connexion à l’App Store…' : 'Acheter · ' + e) : 'Acheter · bientôt',
            payCls: 'pkm-pas-pay' + (live && s.paAdult ? ' pkm-pas-pay-on' : ''),
            pay: () => this.iapBuy('pa', k.id)
          });
        }
      }
      return r;
    };
  }
