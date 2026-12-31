  // ——— Panneau Admin › « Partenaires » (2026-12-31, « go » du porteur ; maquette docs/61) ———
  // Chiffres et réglages : admin_partners, admin_partner_save, admin_partner_pay, admin_partner_adjust, admin_partner_apple
  // (073_partenaires.sql), refusés à tout compte qui n'est pas admin déverrouillé. Le partenaire, lui, voit ses propres totaux
  // sur dropicards.fr/partenaire/espace/. Compte aussi les vues et les clics des fiches de la vitrine des partenaires
  // (totaux du jour, sans identifiant). Noms : PTA ou pta.
  const ptaProto = Component.prototype;
  const ptaOnline = () => typeof Cloud !== 'undefined' && Cloud.on() && Cloud.signedIn();
  const ptaEur = c => (Number(c || 0) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const ptaMon = m => new Date(m + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const ptaMsg = e => (e && e.code === 'not_installed' ? 'L’espace partenaire n’est pas encore installé sur le serveur : colle tout le fichier 073_partenaires.sql dans Studio (SQL Editor › Run).' : (e && e.message) || 'Erreur.');
  const PTA_NEW = { id: '', name: '', email: '', code: '', slug: '', scheme: 'tiers', pct: '30', kind: 'createur', active: true };
  ptaProto.ptaLoad = function () {
    if (!ptaOnline()) return Promise.resolve(null);
    return Cloud.rpc('admin_partners', {}).then(j => this.setState({ ptaData: j || null, ptaErr: '', ptaAt: Date.now() }), e => this.setState({ ptaErr: ptaMsg(e), ptaAt: Date.now() }));
  };
  ptaProto.ptaDo = function (fn, args, done) {
    if (this.st().ptaBusy) return Promise.resolve(false);
    this.setState({ ptaBusy: true, ptaNote: 'Un instant…', ptaOk: true });
    return Cloud.rpc(fn, args).then(() => { this.setState({ ptaBusy: false, ptaOk: true, ptaNote: done, ptaAsk: '' }); return this.ptaLoad().then(() => true); },
      e => { this.setState({ ptaBusy: false, ptaOk: false, ptaNote: ptaMsg(e), ptaAsk: '' }); return false; });
  };
  ptaProto.ptaSave = function () {
    const f = this.st().ptaForm; if (!f) return Promise.resolve(false);
    return this.ptaDo('admin_partner_save', { p: Object.assign({}, f, { pct: f.scheme === 'fixed' ? f.pct : '' }) }, f.id ? 'Partenaire modifié.' : 'Partenaire créé. Son lien : dropicards.fr/p/?' + f.code).then(ok => { if (ok) this.setState({ ptaForm: null }); return ok; });
  };
  ptaProto.ptaFix = function (p, month) {
    const s = this.st(), c = Math.round(parseFloat(String(s.ptaFixE || '').replace(/\s|€/g, '').replace(',', '.').replace('−', '-')) * 100);
    if (!c) { this.setState({ ptaOk: false, ptaNote: 'Écris un montant, par exemple −1,75.' }); return Promise.resolve(false); }
    return this.ptaDo('admin_partner_adjust', { p_id: p.id, p_month: month, p_cents: c, p_note: String(s.ptaFixN || '') }, 'Correction enregistrée.').then(ok => { if (ok) this.setState({ ptaFixE: '', ptaFixN: '' }); return ok; });
  };
  ptaProto.ptaView = function (s) {
    if (ptaOnline() && !this.__ptaAsked) { this.__ptaAsked = true; setTimeout(() => this.ptaLoad(), 0); }
    const d = s.ptaData || {}, list = Array.isArray(d.list) ? d.list : [], f = s.ptaForm, set = o => this.setState({ ptaForm: Object.assign({}, this.st().ptaForm, o), ptaNote: '' });
    const chip = (on, label, pick) => ({ label: label, on: String(on), cls: 'pkm-ply-chip' + (on ? ' pkm-ply-on' : ''), pick: pick });
    const due = p => (p.months || []).slice(1).filter(m => !m.paid_at && m.cents > 0), sum = (a, g) => a.reduce((t, x) => t + (Number(g(x)) || 0), 0);
    const cell = (n, label) => ({ n: n, label: label }), cur = p => (p.months || [])[0] || { cents: 0, net: 0 };
    return {
      online: ptaOnline(), hasErr: !!s.ptaErr, err: s.ptaErr || '', live: s.ptaAt ? 'Paiements réels du DropiPass seulement, sans les essais.' : 'Chargement…', refresh: () => this.ptaLoad(),
      stats: [cell(ptaEur(sum(list, p => sum(due(p), m => m.cents))), 'à verser (mois terminés)'), cell(ptaEur(sum(list, p => cur(p).net - cur(p).cents)), 'te restent ce mois-ci, avant tes charges'), cell(plyNum(sum(list, p => p.subs)), 'abonnés apportés'), cell(plyNum(sum(list, p => p.signups)), 'inscriptions sur 30 jours')],
      apple: [30, 15].map(n => chip(Number(d.apple) === n, n + ' %', () => { if (Number(d.apple) !== n) this.ptaDo('admin_partner_apple', { p_pct: n }, 'Part d’Apple : ' + n + ' %. Les mois déjà payés ne changent pas.'); })),
      list: list.map(p => ({
        name: p.name, sub: 'Code ' + p.code + ' · ' + (p.active ? 'actif' : 'en pause') + ' · ' + (p.email ? p.email : 'aucun compte relié'),
        cells: [cell(plyNum(p.clicks), 'clics, 30 jours'), cell(plyNum(p.signups), 'inscriptions, 30 jours'), cell(plyNum(p.subs), p.subs > 1 ? 'abonnés' : 'abonné'), cell(ptaEur(cur(p).cents), 'part du mois (' + p.pct + ' %)')],
        pays: due(p).map(m => { const k = p.id + m.month, ask = s.ptaAsk === k; return { label: ask ? 'Confirmer : ' + ptaEur(m.cents) + ' versés' : 'Payer ' + ptaMon(m.month) + ' : ' + ptaEur(m.cents), go: () => { if (ask) this.ptaDo('admin_partner_pay', { p_id: p.id, p_month: m.month }, 'Versement de ' + ptaMon(m.month) + ' noté.'); else this.setState({ ptaAsk: k, ptaNote: '' }); } }; }),
        link: '/partenaire/espace/?voir=' + p.slug,
        edit: () => this.setState({ ptaForm: { id: p.id, name: p.name, email: p.email || '', code: p.code, slug: p.slug, scheme: p.scheme, pct: String(p.fixed || 30), kind: p.kind, active: p.active }, ptaNote: '', ptaFixE: '', ptaFixN: '' })
      })),
      hasList: list.length > 0, add: () => this.setState({ ptaForm: f ? null : Object.assign({}, PTA_NEW), ptaNote: '' }), addLabel: f ? 'Fermer' : 'Nouveau partenaire', addOpen: String(!!f),
      open: !!f, title: f && f.id ? 'Modifier ' + f.name : 'Nouveau partenaire', name: f ? f.name : '', email: f ? f.email : '', code: f ? f.code : '', slug: f ? f.slug : '', pct: f ? f.pct : '',
      onName: e => set({ name: e.target.value }), onEmail: e => set({ email: e.target.value }), onCode: e => set({ code: String(e.target.value).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) }), onSlug: e => set({ slug: String(e.target.value).toLowerCase().replace(/[^a-z0-9-]/g, '') }), onPct: e => set({ pct: String(e.target.value).replace(/\D/g, '').slice(0, 2) }),
      schemes: !f ? [] : [['tiers', 'Paliers 30, 35, 40 %'], ['fixed', 'Part fixe'], ['none', 'Sans part']].map(([k, l]) => chip(f.scheme === k, l, () => set({ scheme: k }))), isFixed: !!f && f.scheme === 'fixed',
      kinds: !f ? [] : [['createur', 'Créateur'], ['boutique', 'Boutique']].map(([k, l]) => chip(f.kind === k, l, () => set({ kind: k }))),
      canPause: !!(f && f.id), pause: () => set({ active: !this.st().ptaForm.active }), pauseLabel: f && f.active ? 'Mettre en pause' : 'Réactiver',
      save: () => this.ptaSave(), saveLabel: s.ptaBusy ? 'Un instant…' : f && f.id ? 'Enregistrer' : 'Créer le partenaire', busy: !!s.ptaBusy,
      fixE: s.ptaFixE || '', fixN: s.ptaFixN || '', onFixE: e => this.setState({ ptaFixE: e.target.value }), onFixN: e => this.setState({ ptaFixN: e.target.value }),
      fix: () => { const p = list.find(x => f && x.id === f.id); return p ? this.ptaFix(p, cur(p).month) : null; },
      hasNote: !!s.ptaNote, note: s.ptaNote || '', noteCls: s.ptaOk ? 'pkm-ada-ok' : 'pkm-admz-err'
    };
  };
  const ptaBaseAdm = ptaProto.admView;
  ptaProto.admView = function (s) {
    const r = ptaBaseAdm.call(this, s);
    if (!r.sheet) this.__ptaAsked = false;
    r.pta = r.sheet ? this.ptaView(s) : { stats: [], apple: [], list: [], schemes: [], kinds: [] };
    return r;
  };
  // Vues et clics des fiches : une vue par ouverture de l'app et par partenaire ; rien si le serveur n'a pas 073.
  const ptaSeen = {};
  const ptaHit = (id, kind) => { try { if (Cloud.on()) Cloud.req('/rest/v1/rpc/partner_hit', { method: 'POST', body: { p_ref: id, p_kind: kind }, keepalive: true }).catch(() => {}); } catch (e) { /* hors réseau */ } };
