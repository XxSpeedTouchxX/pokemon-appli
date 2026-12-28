  // ——— Panneau Admin › « Pubs Apple Ads » (2026-12-28, porteur : « que le suivi soit parfait à ce niveau-là et pour qu'on
  // puisse avoir un maximum de data ») ———
  // Chiffres du serveur : admin_ads(jours) (060_pubs_apple_ads.sql), refusés à tout compte qui n'est pas admin déverrouillé.
  // Par mot-clé, groupe ou campagne : installations, joueurs, retours, abonnés DropiPass, achats, revenu net, dépense, coût
  // par abonné ; et les installations sans pub, pour comparer. Les dépenses et les noms viennent du rapport exporté
  // d'Apple Ads, lu sur l'appareil par AdsReport (ads-report.js), puis rangé par admin_ads_import. Noms : ADA ou ada.
  const adaProto = Component.prototype;
  const adaOnline = () => typeof Cloud !== 'undefined' && Cloud.on() && Cloud.signedIn();
  const adaEur = (n, dec) => (Number(n) || 0).toLocaleString('fr-FR', { minimumFractionDigits: dec === undefined ? 2 : dec, maximumFractionDigits: dec === undefined ? 2 : dec }) + ' €';
  const adaPct = (a, b) => Math.round(100 * a / b) + ' %';
  const adaDay = d => d ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) : '';
  const adaIso = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const ADA_START = '2026-12-19'; // création de la campagne
  const adaMissing = 'Le suivi complet n’est pas encore installé sur le serveur : colle tout le fichier install_055_a_060.sql dans Studio (SQL Editor › Run).';
  const adaLocked = e => 'Chiffres indisponibles : rouvre le mode Admin avec le mot de passe des admins (' + ((e && e.message) || 'erreur') + ').';
  adaProto.adaLoad = function (days) {
    if (!adaOnline()) return Promise.resolve(null);
    const d = days === undefined ? this.st().adaDays || 0 : days;
    return Cloud.rpc('admin_ads', { jours: d }).then(j => { if ((this.st().adaDays || 0) === d) this.setState({ adaData: j || null, adaErr: '', adaAt: Date.now() }); },
      e => { this.setState({ adaAt: Date.now(), adaErr: e && e.code === 'not_installed' ? adaMissing : adaLocked(e) }); });
  };
  adaProto.adaImport = function () {
    const s = this.st();
    if (s.adaBusy) return Promise.resolve(null);
    const r = AdsReport.parse(s.adaText || '', s.adaFrom || ADA_START, s.adaTo || adaIso(Date.now()));
    if (r.err) { this.setState({ adaMsg: r.err, adaOk: false }); return Promise.resolve(null); }
    this.setState({ adaBusy: true, adaMsg: 'Import en cours…', adaOk: true });
    return Cloud.rpc('admin_ads_import', { p_rows: r.rows }).then(() => {
      this.setState({ adaBusy: false, adaOk: true, adaText: '', adaFile: '', adaMsg: 'Rapport importé : ' + adaEur(r.spend / 100) + ' dépensés du ' + adaDay(r.from) + ' au ' + adaDay(r.to) + '.' });
      return this.adaLoad();
    }, e => { this.setState({ adaBusy: false, adaOk: false, adaMsg: e && e.code === 'not_installed' ? adaMissing : (e && e.message) || 'Import impossible.' }); });
  };
  adaProto.adaPick = function (file) {
    if (!file) return Promise.resolve(null);
    if (file.size > 3e6) { this.setState({ adaMsg: 'Fichier trop gros pour un rapport d’Apple Ads.', adaOk: false }); return Promise.resolve(null); }
    return file.arrayBuffer().then(b => {
      const u = new Uint8Array(b), utf16 = u[0] === 0xFF && u[1] === 0xFE;
      this.setState({ adaText: new TextDecoder(utf16 ? 'utf-16le' : 'utf-8').decode(b), adaFile: file.name, adaMsg: 'Fichier « ' + file.name + ' » prêt. Vérifie les dates, puis importe.', adaOk: true });
    }, () => this.setState({ adaMsg: 'Fichier illisible.', adaOk: false }));
  };
  const adaCell = (n, one, many) => ({ n: plyNum(n), label: n > 1 ? many : one });
  // Une ligne du tableau.
  const adaRow = (r, by) => {
    const kw = by === 'k', name = r.src === 'organic' ? 'Sans pub' : by === 'c' ? r.cn || 'Campagne ' + r.c : by === 'g' ? r.gn || 'Groupe ' + r.g : r.k ? r.kn || 'Mot-clé ' + r.k : 'Sans mot-clé (Search Match)';
    const lines = [];
    if (r.n1 > 0) lines.push('Revenus un autre jour : ' + r.back1 + ' sur ' + r.n1 + (r.n7 > 0 ? ' · après 7 jours : ' + r.back7 + ' sur ' + r.n7 : ''));
    if (r.accounts > 0) lines.push('Temps dans l’app : ' + ugDur(r.secs / r.accounts) + ' par joueur' + (r.measured > 0 ? ' · offre DropiPass vue par ' + r.offer + ' sur ' + r.measured + ' mesuré' + (r.measured > 1 ? 's' : '') : ''));
    if (r.subs > 0) lines.push('Abonnés encore actifs : ' + r.subs_on + (r.subs_stop > 0 ? ', dont ' + r.subs_stop + ' qui arrête' + (r.subs_stop > 1 ? 'nt' : '') + ' à la fin de la période' : '')
      + ' · renouvellements : ' + r.renews + ' · abonnement ' + (r.sdays / r.subs < 0.5 ? 'le jour même' : 'après ' + (Math.round(10 * r.sdays / r.subs) / 10).toLocaleString('fr-FR') + ' j'));
    if (r.imp > 0) lines.push(plyNum(Math.round(r.imp)) + ' affichages · ' + plyNum(Math.round(r.taps)) + ' appuis · ' + plyNum(Math.round(r.inst)) + ' installation' + (Math.round(r.inst) > 1 ? 's' : '') + ' selon Apple Ads');
    const extra = [r.again > 0 ? r.again + ' retéléchargement' + (r.again > 1 ? 's' : '') : '', r.views > 0 ? r.views + ' après une simple vue de la pub' : '', r.oth > 0 ? r.oth + ' paiement' + (r.oth > 1 ? 's' : '') + ' dans une autre devise, non compté' + (r.oth > 1 ? 's' : '') : ''].filter(Boolean);
    if (extra.length) lines.push('Dont ' + extra.join(' · '));
    return {
      name: name, sub: r.src === 'organic' ? 'Pour comparer avec les pubs' : kw ? r.gn || (r.g ? 'Groupe ' + r.g : '') : by === 'g' ? r.cn || '' : '', win: r.subs > 0,
      cells: [adaCell(r.installs, 'installation', 'installations'), adaCell(r.accounts, 'joueur', 'joueurs'), adaCell(r.subs, 'abonné', 'abonnés'), adaCell(r.pa, 'achat de PA', 'achats de PA'),
        { n: r.paid ? adaEur(r.spend) : '–', label: 'dépense' }, { n: r.paid && r.inst >= 1 ? adaEur(r.spend / r.inst) : '–', label: 'par installation' },
        { n: r.paid && r.subs > 0 ? adaEur(r.spend / r.subs) : '–', label: 'par abonné' }, { n: adaEur(r.net), label: 'revenu net' }],
      lines: lines.map(t => ({ t: t }))
    };
  };
  adaProto.adaView = function (s) {
    if (adaOnline() && !this.__adaAsked) { this.__adaAsked = true; setTimeout(() => this.adaLoad(), 0); }
    const d = s.adaData || {}, rows = Array.isArray(d.rows) ? d.rows : [], days = s.adaDays || 0, by = s.adaBy || 'k', st = d.states || {};
    const all = AdsReport.group(rows, 'all')[0] || { installs: 0, accounts: 0, subs: 0, net: 0, spend: 0, inst: 0, paid: false }, list = AdsReport.group(rows, by);
    const org = rows.find(r => r.src === 'organic');
    if (org) { const o = AdsReport.group([Object.assign({}, org, { src: 'ads' })], 'all')[0]; o.src = 'organic'; list.push(o); }
    const chip = (on, label, pick) => ({ label: label, on: on, cls: 'pkm-ply-chip' + (on ? ' pkm-ply-on' : ''), pick: pick });
    const wait = (Number(st.pending) || 0) + (Number(st.invalid) || 0), gain = all.net - all.spend;
    const notes = [];
    if (s.adaAt && !s.adaErr) {
      notes.push(!d.last ? 'Aucune installation reçue pour l’instant. Elles arrivent à la première ouverture de l’app iPhone.' : 'Dernière installation reçue ' + sigAgo(Date.parse(d.last), Date.now()) + '.' + (wait ? ' ' + wait + ' en attente de la réponse d’Apple.' : ''));
      if (all.paid && all.inst >= 1) notes.push('Apple Ads annonce ' + plyNum(Math.round(all.inst)) + ' installation' + (Math.round(all.inst) > 1 ? 's' : '') + ', l’app en a reconnu ' + plyNum(all.installs) + '. Un écart est normal : seules les installations dont l’app est ouverte sont reconnues.');
      notes.push(d.spend_to ? 'Dépenses connues du ' + adaDay(d.spend_from) + ' au ' + adaDay(d.spend_to) + '.' + (d.approx ? ' Sur cette période, elles sont estimées au prorata des jours.' : '') : 'Dépenses et noms des mots-clés : importe un rapport d’Apple Ads ci-dessous.');
      if (all.paid) notes.push((gain >= 0 ? 'Bilan des pubs : + ' : 'Bilan des pubs : − ') + adaEur(Math.abs(gain)) + ' (revenu net − dépense).');
    }
    return {
      online: adaOnline(), hasErr: !!s.adaErr, err: s.adaErr || '', live: s.adaAt ? 'App iPhone. Sans les comptes admin ni les achats de test.' : 'Chargement…',
      stats: [adaCell(all.installs, 'installation par pub', 'installations par pub'), adaCell(all.accounts, 'nouveau joueur', 'nouveaux joueurs'), adaCell(all.subs, 'abonné DropiPass', 'abonnés DropiPass'),
        { n: all.paid && all.subs > 0 ? adaEur(all.spend / all.subs, 0) : '–', label: 'coût par abonné' }],
      notes: notes.map(t => ({ t: t })),
      periods: [[0, 'Depuis le début'], [7, '7 jours'], [30, '30 jours'], [90, '90 jours']].map(([k, l]) => chip(days === k, l, () => { this.setState({ adaDays: k }); this.adaLoad(k); })),
      bys: [['k', 'Mots-clés'], ['g', 'Groupes'], ['c', 'Campagnes']].map(([k, l]) => chip(by === k, l, () => this.setState({ adaBy: k }))),
      refresh: () => this.adaLoad(), hasList: list.length > 0, list: list.map(r => adaRow(r, by)),
      open: !!s.adaOpen, toggle: () => this.setState({ adaOpen: !s.adaOpen }), toggleLabel: s.adaOpen ? 'Fermer l’import' : 'Importer un rapport Apple Ads',
      from: s.adaFrom || ADA_START, to: s.adaTo || adaIso(Date.now()), max: adaIso(Date.now()),
      onFrom: e => this.setState({ adaFrom: e.target.value }), onTo: e => this.setState({ adaTo: e.target.value }),
      onFile: e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; return this.adaPick(f); },
      text: s.adaFile ? '' : s.adaText || '', onText: e => this.setState({ adaText: e.target.value, adaFile: '', adaMsg: '' }),
      go: () => this.adaImport(), goLabel: s.adaBusy ? 'Import…' : 'Importer', busy: !!s.adaBusy,
      hasMsg: !!s.adaMsg, msg: s.adaMsg || '', msgCls: s.adaOk ? 'pkm-ada-ok' : 'pkm-admz-err'
    };
  };
  const adaBaseAdm = adaProto.admView;
  adaProto.admView = function (s) {
    const r = adaBaseAdm.call(this, s);
    if (!r.sheet) this.__adaAsked = false;
    r.ada = r.sheet ? this.adaView(s) : { stats: [], notes: [], periods: [], bys: [], list: [] };
    return r;
  };
