  // ——— App des stores (2026-11-09, demande du porteur : « la version Android qui passera la validation » ; docs/23 §2) ———
  // Dans l'app Android (puis iOS), le même code que dropicards.fr tourne dans une coquille Capacitor (dossier mobile/),
  // qui ajoute « DropicardsApp/ » au nom du navigateur. Google Play et l'App Store imposent leur propre paiement pour
  // l'abonnement Premium et les PA, et interdisent de renvoyer vers un autre moyen de paiement : tant que leur achat
  // intégré n'est pas branché, l'app des stores n'affiche aucune offre payante (bannières Premium, « Découvrir
  // Premium », « Recharger mes PA »). Un compte déjà Premium garde ses avantages. Sur le site, rien ne change.
  // Pour l'essayer dans un navigateur : ?store=1 (gardé pour la session de l'onglet).
  // Liens sortants (Cardmarket, eBay, Vinted ; target="_blank") : vérifié dans Capacitor 8.6.0 (2026-11-14) : la vue
  // n'ouvre pas de seconde fenêtre, le lien passe par Bridge.launchIntent, qui confie toute adresse hors dropicards.fr
  // à Android (navigateur du téléphone, ou l'app Vinted si elle est installée). Rien à faire ici.
  // App iPhone (2026-12-04, porteur : « passer tous les paiements sur Apple », option A) : l'abonnement DropiPass et les
  // recharges de PA s'achètent avec l'achat intégré d'Apple (iap.js), jamais avec Stripe ni un lien vers le site.
  // App Android (2026-12-31, porteur : « que tout soit similaire à ce qui se passe sur Apple, mais sur Android ») : mêmes
  // achats avec Google Play, dans les versions de l'app qui contiennent le module d'achat (nom de navigateur « GP/1 »,
  // mobile/capacitor.config.json ; docs/60). Les versions plus anciennes (12 et avant) restent sans aucune offre payante.
  // storeNative : toute app des stores (essai : ?store=1, ?store=ios ou ?store=google) ; storeIos : l'app iPhone ;
  // storeGoogle : l'app Android avec achats ; storeIap : une app avec achats intégrés (les deux) ; storeApp : une app
  // des stores SANS achat intégré (anciennes versions Android), qui n'affiche aucune offre payante.
  const storeNative = (() => {
    try {
      const m = /[?&]store=(1|ios|google)\b/.exec(location.search);
      if (m) sessionStorage.setItem('pkm-store', m[1]);
      return /DropicardsApp\//.test(navigator.userAgent || '')
        || !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform())
        || !!sessionStorage.getItem('pkm-store');
    } catch (e) { return false; }
  })();
  const storeIos = storeNative && (() => {
    try {
      return /DropicardsApp\/iOS/.test(navigator.userAgent || '')
        || !!(window.Capacitor && typeof window.Capacitor.getPlatform === 'function' && window.Capacitor.getPlatform() === 'ios')
        || sessionStorage.getItem('pkm-store') === 'ios';
    } catch (e) { return false; }
  })();
  const storeGoogle = storeNative && !storeIos && (() => {
    try { return /DropicardsApp\/Android\b.*\bGP\/1\b/.test(navigator.userAgent || '') || sessionStorage.getItem('pkm-store') === 'google'; } catch (e) { return false; }
  })();
  const storeIap = storeIos || storeGoogle;
  const storeApp = storeNative && !storeIap;
  try { if (storeIos) document.documentElement.classList.add('pkm-store-ios'); } catch (e) { /* page sans racine */ }
  if (storeApp) {
    try { document.documentElement.classList.add('pkm-store'); } catch (e) { /* page sans racine */ }
    const stProto = Component.prototype;
    // Toute entrée oubliée vers l'offre Premium reste sans effet.
    stProto.premOpen = function () { if (this.st().premOpen) this.setState({ premOpen: false }); };
    const stBase = stProto.renderVals;
    stProto.renderVals = function () {
      const r = stBase.call(this);
      // PK shop : seulement le Magasin (articles payés en PK gagnés gratuitement), jamais les packs de PA.
      if (r.pks && r.pks.isPa !== undefined) Object.assign(r.pks, { isStore: true, isPa: false, goPa: r.pks.goStore || (() => {}), ask: { open: false } });
      if (r.pas && r.pas.open) r.pas = { open: false, ask: { open: false }, packs: [] };
      if (r.lockw && r.lockw.open) { r.lockw.prem = false; r.lockw.soon = false; }
      if (r.prem) r.prem.open = false;
      return r;
    };
  }
  // ——— Achats réservés aux admins (2026-11-12, porteur : « je veux que tu me bloques dès à présent toutes les possibilités
  // d'achat des comptes utilisateur, donc impossible de prendre le Premium et les recharges de PA ; tu laisses ça
  // uniquement possible pour le mode admin ») ———
  // Pour un compte qui n'est pas admin : ni offre Premium (bannières, « Découvrir Premium », « Tout débloquer avec
  // Premium »), ni « Recharger mes PA ». Un abonné Premium garde « Gérer ou arrêter mon abonnement ». Le serveur refuse
  // aussi le paiement (fonction « stripe », variable PREMIUM_OPEN). Pour tout rouvrir : NOBUY_ON = false.
  const NOBUY_ON = true;
  const nobuyProto = Component.prototype;
  const nobuyAdmin = () => typeof Cloud !== 'undefined' && (Cloud.on() ? Cloud.isAdmin() : true);
  // App iPhone (2026-12-11, porteur : refus d'Apple 2.1(b), le testeur ne trouvait pas les achats intégrés) : les achats
  // Apple (et Google Play, 2026-12-31) sont ouverts à tous les comptes connectés ; le site (Stripe) reste réservé aux admins.
  nobuyProto.buyLocked = function () { return NOBUY_ON && !storeApp && !storeIap && !nobuyAdmin(); };
  const nobuyBaseOpen = nobuyProto.premOpen;
  nobuyProto.premOpen = function () {
    if (this.buyLocked() && !(this.premOn && this.premOn())) { if (this.st().premOpen) this.setState({ premOpen: false }); this.setState({ toast: 'Le DropiPass arrive très bientôt !' }); return; }
    return nobuyBaseOpen.call(this);
  };
  const nobuyBase = nobuyProto.renderVals;
  nobuyProto.renderVals = function () {
    const r = nobuyBase.call(this), lock = this.buyLocked(), prem = !!(this.premOn && this.premOn());
    try { document.documentElement.classList.toggle('pkm-nobuy', lock && !prem); document.documentElement.classList.toggle('pkm-nobuy-pa', lock); } catch (e) { /* page sans racine */ }
    if (lock) {
      if (r.pks && r.pks.isPa !== undefined) Object.assign(r.pks, { isStore: true, isPa: false, goPa: r.pks.goStore || (() => {}), ask: { open: false } });
      if (r.pas && r.pas.open) r.pas = { open: false, ask: { open: false }, packs: [] };
      if (!prem) {
        // Fenêtre « Accès verrouillé » (2026-11-15) : sans bouton, mais l'avantage du DropiPass reste annoncé.
        if (r.lockw && r.lockw.open) { r.lockw.soon = r.lockw.prem && !storeApp; r.lockw.prem = false; }
        if (r.prem) r.prem.open = false;
        if (r.av && r.av.lock) r.av.lock.showPrem = false;
      }
    }
    return r;
  };
