  // ——— « La vitrine de nos partenaires » (2026-12-30, porteur) ———
  // 2ᵉ bulle du coin des dresseurs, à la place de « Ma vitrine » : les boutiques et créateurs qui collaborent avec
  // Dropicards, un appui sur leur carte ouvre directement leur lien. Deux onglets : « Nos partenaires » (par défaut) et
  // « Échanges » (l'ancienne « Ma vitrine »), mise de côté le même jour : sans VIT_ON (catalog.js), il n'y a ni onglets ni échanges.
  // Boutiques ouvertes avec le DropiPass seulement (2026-12-30, porteur) : sans lui, les cartes se voient mais un appui
  // ouvre « Accès verrouillé » (dpLock 'prt', pkshop.js) ; ni lien, ni code, ni réseaux dans la page.
  // Liste tenue à la main dans web/data/partners.json (relue au plus une fois par 10 min, donc sans nouvelle version de
  // l'app) ; un partenaire n'y entre qu'avec un accord réel. Champs : id, name, type (« boutique » ou « createur »),
  // tagline, url (https), logo, cover (images de web/img/partners/), offer { text, code, url, cta } (url et cta : lien d'invitation, par exemple le crédit de bienvenue de Whatnot, laissé tel quel), socials { tiktok, instagram,
  // youtube, twitch, discord, whatnot }, perks (points forts, 4 au plus), more { label, url } (2ᵉ bouton, par exemple ses
  // lives), hero (grande bannière où figure déjà le logo : la petite pastille du logo disparaît), featured, from et to
  // (dates AAAA-MM-JJ, facultatives).
  // Chaque lien porte utm_source=dropicards : le partenaire voit dans ses statistiques les visites venues de l'app.
  const PRT = { data: null, status: '', at: 0 };
  const PRT_NETS = [['tiktok', 'TikTok'], ['instagram', 'Instagram'], ['youtube', 'YouTube'], ['twitch', 'Twitch'], ['discord', 'Discord'], ['whatnot', 'Whatnot']];
  const prtUrl = (u, id) => {
    if (!/^https:\/\//i.test(String(u || ''))) return '';
    try {
      const x = new URL(u);
      [['utm_source', 'dropicards'], ['utm_medium', 'app'], ['utm_campaign', 'partenaire-' + id]].forEach(([k, v]) => { if (!x.searchParams.has(k)) x.searchParams.set(k, v); });
      return x.href;
    } catch (e) { return ''; }
  };
  const prtLink = u => (/^https:\/\//i.test(String(u || '')) ? u : '');
  const prtImg = u => (/^(img\/|https:\/\/)/.test(String(u || '')) ? u : '');
  const prtProto = Component.prototype;
  prtProto.prtLoad = function (force) {
    if (PRT.status === 'busy' || (!force && PRT.status === 'ready' && Date.now() - PRT.at < 600000)) return;
    PRT.status = 'busy';
    calGet('data/partners.json').then(d => { PRT.data = d; PRT.status = 'ready'; PRT.at = Date.now(); this.setState({ prtTick: Date.now() }); },
      () => { PRT.status = PRT.data ? 'ready' : 'error'; this.setState({ prtTick: Date.now() }); });
  };
  prtProto.prtCopy = function (code) {
    const ok = () => this.setState({ toast: 'Code ' + code + ' copié' });
    try { navigator.clipboard.writeText(code).then(ok, () => this.setState({ toast: 'Ton code : ' + code })); } catch (e) { this.setState({ toast: 'Ton code : ' + code }); }
  };
  prtProto.prtTab = function (t) { this.setState({ vitTab: t }); coinTop(); setTimeout(coinTop, 0); };
  // Au moins un partenaire en cours ? (texte de l'offre DropiPass) ; la liste est lue à la première demande.
  prtProto.prtLive = function () {
    const day = new Date().toISOString().slice(0, 10);
    return ((PRT.data && PRT.data.partners) || []).map(p => ({ p: p, url: prtUrl(p.url, p.id) }))
      .filter(x => x.p.name && x.url && !(x.p.from && x.p.from > day) && !(x.p.to && x.p.to < day));
  };
  prtProto.prtAny = function () { if (!PRT.status) setTimeout(() => this.prtLoad(false), 0); return this.prtLive().length > 0; };
  prtProto.vPartners = function (s) {
    const locked = !this.dpOpen(), store = typeof storeApp !== 'undefined' && storeApp;
    const all = this.prtLive().sort((a, b) => (b.p.featured ? 1 : 0) - (a.p.featured ? 1 : 0));
    const kinds = ['boutique', 'createur'].filter(k => all.some(x => x.p.type === k));
    const f = kinds.length > 1 && all.length > 3 ? s.prtKind || '' : '';
    const list = all.filter(x => !f || x.p.type === f).map(({ p, url }) => {
      const shop = p.type !== 'createur', code = (p.offer && p.offer.code) || '', logo = prtImg(p.logo), cover = prtImg(p.cover), hero = !!(p.hero && cover);
      const more = p.more && p.more.label ? prtUrl(p.more.url, p.id) : '', perks = (p.perks || []).slice(0, 4).map(x => ({ t: String(x) }));
      return {
        cls: 'pkm-prt-card pkm-dark' + (p.featured ? ' pkm-prt-top' : ''), name: p.name, kind: shop ? 'Boutique' : 'Créateur', tagline: p.tagline || '', hasTag: !!p.tagline, featured: !!p.featured,
        open: !locked, locked: locked, unlock: () => this.dpLock('prt'), lockAria: (shop ? 'Boutique ' : 'Page de ') + p.name + (store ? ' : bientôt disponible' : ', réservée au DropiPass : en savoir plus'),
        url: locked ? '' : url, logo: logo, tile: !hero, hasLogo: !!logo, noLogo: !logo, coverCls: 'pkm-prt-cover' + (hero ? ' pkm-prt-hero' : ''),
        perks: perks, hasPerks: perks.length > 0, hasMore: !!more, more: more ? p.more.label : '', moreUrl: locked ? '' : more, moreAria: more ? p.more.label + ' : ' + p.name + ' (s’ouvre dans une nouvelle page)' : '', initial: String(p.name).trim().charAt(0).toUpperCase(), cover: cover, hasCover: !!cover,
        cta: p.cta || (shop ? 'Voir la boutique' : 'Découvrir'), aria: (shop ? 'Voir la boutique ' : 'Découvrir ') + p.name + ', partenaire de Dropicards (s’ouvre dans une nouvelle page)',
        // Le code part dans le presse-papiers en même temps que la boutique s'ouvre : il reste à le coller au paiement.
        go: () => { if (code) this.prtCopy(code); },
        inv: locked ? '' : prtLink(p.offer && p.offer.url), hasInv: !locked && !!prtLink(p.offer && p.offer.url), invCta: (p.offer && p.offer.cta) || 'En profiter', invAria: ((p.offer && p.offer.cta) || 'En profiter') + ' : invitation de ' + p.name + ' (s’ouvre dans une nouvelle page)',
        hasOffer: !!(p.offer && p.offer.text), offer: (p.offer && p.offer.text) || '', hasCode: !!code && !locked, codeLock: !!code && locked, code: locked ? '' : code, copy: () => this.prtCopy(code), copyAria: 'Copier le code ' + code,
        nets: locked ? [] : PRT_NETS.map(([k, label]) => ({ label: label, href: prtLink((p.socials || {})[k]), aria: label + ' de ' + p.name })).filter(n => n.href)
      };
    });
    return {
      locked: locked, lockOpen: () => this.dpLock('prt'), lockLabel: store ? 'Bientôt disponible' : 'Réservé au DropiPass', lockDp: locked && !store, lockAria: store ? 'Boutiques des partenaires : bientôt disponible' : 'Boutiques des partenaires réservées au DropiPass : en savoir plus',
      list: list, has: list.length > 0, empty: !all.length && PRT.status !== 'busy' && PRT.status !== '', busy: !PRT.data && (PRT.status === 'busy' || PRT.status === ''),
      kinds: kinds.length > 1 && all.length > 3 ? [['', 'Tous'], ['boutique', 'Boutiques'], ['createur', 'Créateurs']].map(([k, label]) => ({ label: label, on: String(f === k), cls: 'pkm-prt-chip' + (f === k ? ' pkm-prt-chip-on' : ''), pick: () => this.setState({ prtKind: k }) })) : [],
      hasKinds: kinds.length > 1 && all.length > 3,
      mail: 'mailto:' + PF_MAIL + '?subject=' + encodeURIComponent('Devenir partenaire de Dropicards') + '&body=' + encodeURIComponent('Bonjour,\n\nJe souhaite rejoindre la vitrine des partenaires.\n\nNom de ma boutique ou de ma chaîne :\nLien :\nMes réseaux :\nMon idée de collaboration :\n')
    };
  };
  const prtBaseRender = prtProto.renderVals;
  prtProto.renderVals = function () {
    const s = this.st(), r = prtBaseRender.call(this), on = s.screen === 'coin' && s.coinTab === 'vit';
    const t = VIT_ON && s.vitTab === 'ech' ? 'ech' : 'prt', qn = r.qmb && r.qmb.hasN ? r.qmb.n : '';
    if (on) {
      r.coin.isPrt = t === 'prt'; r.coin.isEch = t === 'ech';
      r.coin.hasVtabs = VIT_ON;
      r.coin.vtabs = !VIT_ON ? [] : [['prt', 'Nos partenaires'], ['ech', 'Échanges']].map(([k, label]) => ({ label: label, on: t === k, cls: 'pkm-pg-tab' + (t === k ? ' pkm-pg-tab-on' : ''), pick: () => this.prtTab(k), hasN: k === 'ech' && !!qn, n: qn }));
      r.prt = this.vPartners(s);
      if (!PRT.status) setTimeout(() => this.prtLoad(false), 0);
    } else { r.coin.vtabs = []; r.prt = { list: [], kinds: [] }; }
    return r;
  };
