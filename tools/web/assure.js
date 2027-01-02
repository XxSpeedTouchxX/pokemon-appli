  // ——— Inventaire PDF pour l'assurance (point C5, 2027-01-02, porteur : « le compléter dans le DropiPass pour donner de la
  // valeur ajoutée, le plus professionnel possible, avec le plus d'infos ») ———
  // Mon profil › « Inventaire pour l'assurance » : le joueur complète ses informations et ajoute, pour ses objets de valeur,
  // ses propres photos, la facture, le numéro de certificat, le vendeur et le prix payé ; l'app en fait un PDF sur le
  // téléphone (assure-pdf.mjs + pdf-lib, chargés à ce moment-là). Réservé au DropiPass (dpLock « inv »).
  // Ce que le document vaut (docs/64-inventaire-assurance.md) : un inventaire déclaratif, jamais une expertise ni une
  // garantie ; l'app le dit ici et dans le PDF. Le prix et la date d'un « + » rapide (cote du jour) ne sont jamais
  // présentés comme un prix payé : seul ce que le joueur saisit ici l'est.
  // Informations, photos et factures restent sur l'appareil (IndexedDB « pkm-assure », rangées par compte), jamais
  // envoyées ; la suppression du compte les efface (pfWipe, profile.js).
  // Ce module partage la portée des autres : ses noms commencent par AS_ ou as.
  const asProto = Component.prototype;
  const AS = { who: null, me: {}, it: {}, url: {}, ready: false, out: null, run: 0 };
  const AS_MAX = 1500, AS_THUMBS = 400, AS_PDF_MAX = 8 * 1024 * 1024;
  const AS_MIN = [[0, 'Tout'], [5, 'Dès 5 €'], [20, 'Dès 20 €']];
  const AS_SLOTS = [['recto', 'Recto'], ['verso', 'Verso'], ['etiquette', 'Étiquette ou détail'], ['facture', 'Facture ou ticket']];
  const AS_FIELDS = [
    ['name', 'Nom et prénom', 'Comme sur ton contrat', 'name'], ['address', 'Adresse du logement assuré', 'Rue, code postal, ville', 'street-address'],
    ['insurer', 'Assureur', 'Nom de la compagnie', 'off'], ['contract', 'Numéro de contrat', 'Sur ton attestation d’assurance', 'off'],
    ['place', 'Où est rangée ta collection', 'Ex. armoire fermée à clé, coffre', 'off'], ['claim', 'Numéro de sinistre (si tu en as un)', 'Laisse vide s’il n’y a pas de sinistre', 'off']
  ];

  // ——— Enregistrement sur l'appareil ———
  const asDb = () => new Promise((ok, no) => {
    try {
      const q = indexedDB.open('pkm-assure', 1);
      q.onupgradeneeded = () => { q.result.createObjectStore('kv'); };
      q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); q.onblocked = () => no(new Error('bloqué'));
    } catch (e) { no(e); }
  });
  const asTx = async (mode, fn) => {
    const db = await asDb();
    try { return await new Promise((ok, no) => { const t = db.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); }
  };
  const asWho = () => ((typeof Cloud !== 'undefined' && Cloud.on() && (Cloud.session() || {}).uid) || 'appareil');
  asProto.asLoad = async function () {
    const who = asWho();
    if (AS.ready && AS.who === who) return;
    Object.values(AS.url).forEach(u => URL.revokeObjectURL(u));
    Object.assign(AS, { who: who, me: {}, it: {}, url: {}, ready: false, out: null });
    try {
      const keys = await asTx('readonly', o => o.getAllKeys()), vals = await asTx('readonly', o => o.getAll());
      if (AS.who !== who) return;
      keys.forEach((k, i) => { if (k === who + '|me') AS.me = vals[i] || {}; else if (String(k).indexOf(who + '|it|') === 0) AS.it[String(k).slice(who.length + 4)] = vals[i]; });
    } catch (e) { AS.fail = true; }
    AS.known = !!(AS.me.name && AS.me.insurer); // déjà remplies : repliées à l'ouverture, jamais pendant la saisie
    AS.ready = true;
    this.setState({ asTick: Date.now() });
  };
  asProto.asSave = function (key) {
    const k = AS.who + (key ? '|it|' + key : '|me'), v = key ? AS.it[key] : AS.me;
    return asTx('readwrite', o => (v ? o.put(v, k) : o.delete(k))).then(() => true, () => { this.say('Ton téléphone n’a pas pu enregistrer : libère un peu de place'); return false; });
  };

  // ——— Lignes de l'inventaire ———
  // Source du prix d'une ligne, en clair (la même que dans la fiche de la carte).
  const asSrc = (app, p, g, raw) => {
    if (!(raw > 0)) return 'Pas encore de prix';
    const G = gradeOf(g.gr), l = edL(g.lang), ed = edOfKey(g.lang), kind = srcKind(p);
    if (kind === 'demo') return 'Prix d’exemple';
    if (p.type === 'sealed') return 'Cardmarket';
    if (G) { const n = l === 'JP' ? 0 : gradeSold(G, p.id); return n ? 'eBay, ' + n + (n > 1 ? ' ventes' : ' vente') : 'Estimation selon la note'; }
    if (ed !== null) return edNote(p, l, ed) || 'Cardmarket';
    if (l === 'JP') { const d = fiJp(app, p.id); return d && d.prices && d.prices[p.id] ? 'Cardmarket, version japonaise' : 'Estimation'; }
    if (l === 'EN') return valUs(p.id) ? 'TCGplayer' : 'Cardmarket';
    if (TCG.coteSet(p.id)) return 'Cote Dropicards, ventes eBay';
    if (TCG.coteEbay(p.id)) return 'Ventes eBay relevées';
    return p.est ? 'Estimation' : 'Cardmarket' + (p.c30 || p.doubt ? ', à confirmer' : '');
  };
  const asHas = x => !!x && ((x.photos || []).length > 0);
  const asProofOf = (key, pid) => { const x = AS.it[key]; return x && x.pid === pid ? x : null; };
  asProto.asRows = function (s) {
    const left = valLeft(s), by = {}, out = [], merged = {}, adj = this.valOn();
    this.catalog().forEach(p => { by[p.id] = p; });
    Object.keys(left).forEach(pid => {
      const p = by[pid];
      if (!p) return;
      const raw = this.rawVal(p, s.valuation) || 0, sealed = p.type === 'sealed';
      left[pid].filter(g => g.left > 0).forEach(g => {
        const key = g.aid + '#' + g.k, x = asProofOf(key, pid), G = gradeOf(g.gr);
        const same = pid + '|' + g.lang + '|' + (g.cond || copyDef(p)) + '|' + g.gr;
        if (!x && merged[same]) { merged[same].qty += g.left; if (g.date && g.date < merged[same].added) merged[same].added = g.date; return; }
        const r = { key: key, pid: pid, p: p, kind: sealed ? 'sealed' : G ? 'graded' : 'card', co: G ? G.co : '', gr: g.gr, name: p.name, num: sealed ? '' : p.numShort || '', set: p.setName || '',
          rarity: sealed ? '' : rarName(p.rarity) || '', lang: { FR: 'français', EN: 'anglais', JP: 'japonais' }[edL(g.lang)] || edL(g.lang), ed: edOfKey(g.lang) === 1 ? 'Édition 1' : '',
          cond: G ? gradeName(G) : copyLabel(p, g.cond), qty: g.left, unit: raw ? cardVal(p, raw * (adj ? valCoefG(g.lang, g.cond, g.gr, raw, p.id) : 1)) : 0,
          added: g.date || '', src: asSrc(this, p, g, raw), upd: raw ? (sealed ? pricesDay() : p.upd || srcCardsDay()) : '', x: x };
        if (!x) merged[same] = r;
        out.push(r);
      });
    });
    return out.sort((a, b) => b.unit - a.unit || (a.name < b.name ? -1 : 1));
  };
  const asSum = l => Math.round(l.reduce((t, r) => t + r.unit * r.qty, 0) * 100) / 100;
  const asN = l => l.reduce((t, r) => t + r.qty, 0);

  // ——— Ouverture ———
  asProto.asOpenIt = function () {
    if (!this.dpOpen()) { this.dpLock('inv'); return; }
    this.setState({ asOpen: true, asItem: null, asMore: 12, asMe: null });
    this.asLoad();
  };
  asProto.asClose = function () { AS.run++; this.setState({ asOpen: false, asItem: null, asBusy: '' }); };
  asProto.asTop = function () { requestAnimationFrame(() => { const e = document.querySelector('.pkm-as'); if (e) e.scrollTop = 0; }); };
  const asBack = asProto.navBack;
  asProto.navBack = function () {
    const s = this.st();
    if (s.asOpen && !s.shopLock) { if (s.asItem) this.asShow(null); else this.asClose(); return true; }
    return asBack.call(this);
  };
  asProto.asShow = function (key) { AS.out = null; const e = document.querySelector('.pkm-as'); if (key && e) AS.scroll = e.scrollTop; this.setState({ asItem: key }); if (key) this.asTop(); else requestAnimationFrame(() => requestAnimationFrame(() => { const m = document.querySelector('.pkm-as'); if (m) m.scrollTop = AS.scroll || 0; })); };

  // ——— Justificatifs d'un objet ———
  const asImage = src => new Promise((ok, no) => { const im = new Image(); if (/^https?:/.test(src)) im.crossOrigin = 'anonymous'; const t = setTimeout(() => no(new Error('long')), 9000); im.onload = () => { clearTimeout(t); ok(im); }; im.onerror = () => { clearTimeout(t); no(new Error('image')); }; im.src = src; });
  const asJpeg = async (src, max, q) => {
    const im = await asImage(src), w = im.naturalWidth || 245, h = im.naturalHeight || 337, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    const b = await new Promise(z => c.toBlob(z, 'image/jpeg', q));
    if (!b) throw new Error('image');
    return new Uint8Array(await b.arrayBuffer());
  };
  const asEdit = (row, patch) => { const x = asProofOf(row.key, row.pid) || { pid: row.pid, photos: [] }; AS.it[row.key] = Object.assign({}, x, patch); AS.out = null; };
  asProto.asAdd = async function (row, slot, e) {
    const f = e && e.target && e.target.files && e.target.files[0];
    if (!f) return;
    try { e.target.value = ''; } catch (x) { /* champ déjà vidé */ }
    const pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
    if (pdf && slot !== 'facture') { this.say('Ici, il faut une photo'); return; }
    if (pdf && f.size > AS_PDF_MAX) { this.say('Facture trop lourde : 8 Mo au maximum'); return; }
    let shot = null, url = '';
    try {
      if (pdf) shot = { k: slot, at: realToday(), pdf: new Uint8Array(await f.arrayBuffer()), name: String(f.name || 'facture.pdf').slice(0, 60) };
      else { url = URL.createObjectURL(f); shot = { k: slot, at: realToday(), jpg: await asJpeg(url, AS_MAX, 0.8) }; }
    } catch (x) { this.say('Photo illisible : essaie avec une autre'); return; } finally { if (url) URL.revokeObjectURL(url); }
    const cur = asProofOf(row.key, row.pid), old = ((cur && cur.photos) || []).filter(q => q.k !== slot);
    asEdit(row, { photos: old.concat([shot]) }); asDrop(row.key, slot);
    await this.asSave(row.key);
    this.setState({ asTick: Date.now() });
  };
  const asDrop = (key, slot) => { const k = key + '|' + slot; if (AS.url[k]) { URL.revokeObjectURL(AS.url[k]); delete AS.url[k]; } };
  const asUrl = (key, q) => { const k = key + '|' + q.k; if (!AS.url[k]) AS.url[k] = URL.createObjectURL(new Blob([q.jpg], { type: 'image/jpeg' })); return AS.url[k]; };
  asProto.asRemove = function (row, slot) {
    const cur = asProofOf(row.key, row.pid);
    if (!cur) return;
    asEdit(row, { photos: (cur.photos || []).filter(q => q.k !== slot) }); asDrop(row.key, slot);
    this.asSave(row.key); this.setState({ asTick: Date.now() });
  };
  // Un champ : gardé à chaque frappe en mémoire, écrit sur l'appareil 0,5 s après la dernière.
  asProto.asField = function (row, name, v) {
    v = String(v || '').slice(0, name === 'note' ? 400 : 120);
    if (row) asEdit(row, { [name]: v }); else { AS.me = Object.assign({}, AS.me, { [name]: v }); AS.out = null; }
    clearTimeout(AS.timer);
    const key = row ? row.key : '';
    AS.timer = setTimeout(() => this.asSave(key), 500);
    this.setState({ asTick: Date.now() });
  };
  asProto.asFlush = function (row) { clearTimeout(AS.timer); return this.asSave(row ? row.key : ''); };
  const asPrice = v => { const n = parseFloat(String(v || '').replace(/[^\d,.]/g, '').replace(',', '.')); return n > 0 && n < 1e7 ? Math.round(n * 100) / 100 : 0; };

  // ——— Création du PDF ———
  let asLib = null;
  const asEngine = () => {
    if (window.AssurePDF) return Promise.resolve(window.AssurePDF);
    if (!asLib) asLib = new Promise((ok, no) => { const t = document.createElement('script'); t.src = 'vendor/pdf-lib/1.17.1/inventaire.js'; t.onload = () => (window.AssurePDF ? ok(window.AssurePDF) : no(new Error('moteur'))); t.onerror = () => no(new Error('moteur')); document.head.appendChild(t); }).catch(e => { asLib = null; throw e; });
    return asLib;
  };
  const asRef = async (day, rows, me) => {
    const txt = JSON.stringify([day, Date.now(), me, rows.map(r => [r.pid, r.lang, r.cond, r.qty, r.unit, r.x ? [r.x.cert, (r.x.photos || []).length] : 0])]);
    let h = '';
    try { h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt)))].slice(0, 4).map(b => b.toString(16).padStart(2, '0')).join(''); } catch (e) { h = Date.now().toString(16).slice(-8); }
    return 'DC-' + day.replace(/-/g, '') + '-' + h.toUpperCase();
  };
  asProto.asMake = async function () {
    if (this.st().asBusy) return;
    if (!this.dpOpen()) { this.dpLock('inv'); return; }
    const run = ++AS.run, step = t => { if (AS.run === run) this.setState({ asBusy: t }); };
    AS.out = null; step('Préparation…');
    try {
      const lib = await asEngine();
      // Prix japonais et tampon « Édition 1 » : fichiers demandés à la première carte concernée, attendus 6 s au plus.
      let rows = this.asRows(this.st());
      const wait = () => (rows.some(r => r.lang === 'japonais') && !fiJp(this, rows[0].pid)) || (rows.some(r => r.p.tcg && ED.SETS.test(r.p.set || '')) && !edData(this));
      for (let i = 0; i < 30 && wait(); i++) await new Promise(z => setTimeout(z, 200));
      rows = this.asRows(this.st());
      const min = (AS_MIN.find(m => m[0] === AS.me.min) || AS_MIN[0])[0], keep = rows.filter(r => r.unit >= min || r.x), off = rows.filter(r => keep.indexOf(r) < 0);
      const order = ['graded', 'card', 'sealed'], list = keep.slice().sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || b.unit - a.unit);
      // Visuels du catalogue, réduits : les 400 objets les plus chers, 6 à la fois ; un visuel absent laisse un cadre vide.
      const thumbs = {}, todo = keep.slice(0, AS_THUMBS).filter(r => (r.p.type === 'sealed' ? r.p.photo || r.p.img || r.p.logo : r.p.img));
      let n = 0;
      await Promise.all([0, 1, 2, 3, 4, 5].map(async () => {
        while (todo.length && AS.run === run) {
          const r = todo.shift(), src = r.p.type === 'sealed' ? r.p.photo || r.p.img || r.p.logo : r.p.img;
          if (thumbs[r.pid]) continue;
          try { thumbs[r.pid] = await asJpeg(src, 190, 0.78); } catch (e) { /* visuel indisponible */ }
          if (++n % 10 === 0) step('Visuels : ' + n);
        }
      }));
      if (AS.run !== run) return;
      // Prix tirés de ventes eBay : date du relevé ou de la dernière vente, pas celle du fichier Cardmarket.
      const eb = {};
      if (rows.some(q => /eBay/.test(q.src))) await Promise.all([['a', 'ebay-sold'], ['g', 'graded-sold']].map(async ([k, n]) => { try { eb[k] = (await (await fetch('data/' + n + '.json')).json()).cards || {}; } catch (e) { eb[k] = {}; } }));
      const updOf = q => { if (!/eBay/.test(q.src)) return q.upd; const c = q.kind === 'graded' ? ((eb.g || {})[q.pid] || {})[gradeOf(q.gr).key] : (eb.a || {})[q.pid]; return (c && (q.kind === 'graded' ? c.last : c.seen)) || ''; };
      const day = realToday(), now = new Date(), me = AS.me, labels = {}; AS_SLOTS.forEach(a => { labels[a[0]] = a[1]; });
      const doc = list.map((r, i) => {
        const x = r.x, proof = x && (asHas(x) || x.cert || x.seller || x.date || asPrice(x.price) || x.note) ? { date: x.date || '', price: asPrice(x.price), seller: x.seller || '', note: x.note || '', photos: (x.photos || []).map(q => Object.assign({ label: labels[q.k] || 'Photo' }, q)) } : null;
        return { n: i + 1, kind: r.kind, co: r.co, name: r.name, num: r.num, set: r.set, rarity: r.rarity, lang: r.lang, ed: r.ed, cond: r.cond, qty: r.qty, unit: r.unit, src: r.src, upd: updOf(r), added: r.added, cert: (x && x.cert) || '', proof: proof, thumb: thumbs[r.pid] || null };
      });
      let logo = null;
      try { logo = new Uint8Array(await (await fetch('img/brand/dropicards-header.png')).arrayBuffer()); } catch (e) { /* hors ligne : sans logo */ }
      const res = await lib.make({ me: me, rows: doc, day: day, at: now.getTime(), ref: await asRef(day, list, me), logo: logo, valOn: this.valOn(),
        dateLong: new Date(day + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) + ' à ' + String(now.getHours()).padStart(2, '0') + ' h ' + String(now.getMinutes()).padStart(2, '0'),
        rest: { n: asN(off), v: asSum(off), cards: asN(off.filter(r => r.kind !== 'sealed')), sealed: asN(off.filter(r => r.kind === 'sealed')), label: 'moins de ' + min + ' € l’unité' } }, step);
      if (AS.run !== run) return;
      AS.out = { bytes: res.bytes, pages: res.pages, name: 'dropicards-inventaire-assurance-' + day + '.pdf', warn: res.warn };
      AS.me = Object.assign({}, AS.me, { last: day, lastVal: asSum(rows) });
      this.asSave('');
      this.setState({ asBusy: '' });
      requestAnimationFrame(() => { const e = document.querySelector('.pkm-as-done'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'center' }); });
    } catch (e) {
      if (AS.run === run) { this.setState({ asBusy: '' }); this.say(navigator.onLine === false ? 'Connecte-toi à Internet pour créer le PDF' : 'Le PDF n’a pas pu être créé : réessaie'); }
    }
  };
  // Enregistrer ou partager : au doigt (le téléphone refuse un partage lancé tout seul après le calcul). App Android :
  // module natif « Fichiers » (FichiersPlugin.java), absent des versions d'avant ; iPhone et navigateurs : partage du téléphone.
  const asNative = () => { const C = window.Capacitor; try { return !!(C && C.nativePromise && C.isPluginAvailable && C.isPluginAvailable('Fichiers')); } catch (e) { return false; } };
  const asB64 = bytes => { let t = ''; for (let i = 0; i < bytes.length; i += 32766) t += btoa(String.fromCharCode.apply(null, bytes.subarray(i, i + 32766))); return t; };
  asProto.asGive = function () {
    const o = AS.out;
    if (!o) return;
    if (asNative()) { window.Capacitor.nativePromise('Fichiers', 'partager', { nom: o.name, type: 'application/pdf', donnees: asB64(o.bytes) }).catch(() => this.say('Le PDF n’a pas pu être partagé')); return; }
    if (storeNative && !(navigator.canShare && navigator.share)) { this.say('Pour enregistrer le PDF, il faut la prochaine version de l’app Android'); return; }
    bkGive(o.name, 'application/pdf', o.bytes);
  };

  // ——— Affichage ———
  const asBase = asProto.renderVals;
  asProto.renderVals = function () {
    const r = asBase.call(this), s = this.st(), open = this.dpOpen();
    r.asr = { open: () => this.asOpenIt(), locked: !open, sub: open ? 'Un dossier PDF de ta collection, avec tes photos et factures' : typeof storeApp !== 'undefined' && storeApp ? 'Bientôt disponible' : 'Réservé au DropiPass' };
    const v = { open: !!s.asOpen && open, main: false, item: false };
    r.asv = v;
    if (!v.open) return r;
    const rows = this.asRows(s), me = AS.me, busy = s.asBusy || '';
    const row = s.asItem ? rows.find(q => q.key === s.asItem) : null;
    v.close = () => this.asClose(); v.back = () => this.asShow(null);
    const sub = q => [q.num, q.set, q.cond, q.lang === 'français' ? '' : q.lang, q.ed, q.qty > 1 ? '×' + q.qty : ''].filter(Boolean).join(' · ');
    const imgOf = p => (p.type === 'sealed' ? p.photo || p.img || p.logo : p.img) || '';
    if (row) {
      const x = row.x || {}, ph = x.photos || [], f = (name, label, hint, o) => Object.assign({ id: 'pkm-as-' + name, label: label, hint: hint, type: 'text', mode: 'text', val: x[name] || '', on: e => this.asField(row, name, e.target.value), blur: () => this.asFlush(row) }, o || {});
      Object.assign(v, { item: true, img: imgOf(row.p), name: row.name, sub: sub(row), val: row.unit ? this.eur(row.unit) + (row.qty > 1 ? ' l’unité' : '') : 'Pas encore de prix', src: row.src,
        slots: AS_SLOTS.map(([k, label]) => { const q = ph.find(z => z.k === k); return { id: 'pkm-as-f-' + k, label: label, accept: k === 'facture' ? 'image/*,application/pdf' : 'image/*', has: !!q, empty: !q, isImg: !!(q && q.jpg), isPdf: !!(q && q.pdf), url: q && q.jpg ? asUrl(row.key, q) : '', file: q && q.pdf ? q.name : '',
          on: e => this.asAdd(row, k, e), rm: () => this.asRemove(row, k), rmLabel: 'Retirer : ' + label, cls: 'pkm-as-slot' + (q ? ' pkm-as-slot-on' : '') }; }),
        fields: [row.kind === 'graded' ? f('cert', 'Numéro de certificat ' + row.co, 'Écrit sur l’étiquette de l’étui') : null, f('date', 'Date d’achat', '', { type: 'date' }), f('price', 'Prix payé (€)', 'Ex. 120', { mode: 'decimal' }), f('seller', 'Vendeur', 'Boutique, site ou personne'), f('note', 'Remarques', 'Défaut visible, dédicace, numéro de série…')].filter(Boolean) });
      return r;
    }
    const proved = rows.filter(q => asHas(q.x)), all = asSum(rows), pv = asSum(proved), part = all > 0 ? Math.round(pv / all * 100) : 0, lim = s.asMore || 12;
    const filled = ['name', 'address', 'insurer', 'contract'].filter(k => me[k]).length, showMe = s.asMe === null || s.asMe === undefined ? !AS.known : s.asMe;
    const pl = (n, a, b) => n + ' ' + (n > 1 ? b : a);
    Object.assign(v, { main: true, ready: AS.ready, none: !rows.length, some: rows.length > 0, val: this.eur(all), count: pl(asN(rows), 'objet', 'objets') + ' dans ton classeur',
      prove: pl(asN(proved), 'objet avec photo ou facture', 'objets avec photo ou facture') + ' · ' + part + ' % de la valeur', bar: 'width: ' + Math.max(part ? 3 : 0, part) + '%',
      meOpen: !!showMe, meShut: !showMe, meSum: filled ? [me.name, me.insurer].filter(Boolean).join(' · ') || filled + ' sur 4 complétées' : 'À compléter', meToggle: () => this.setState({ asMe: !showMe }), meAria: showMe ? 'true' : 'false',
      fields: AS_FIELDS.map(([k, label, hint, auto]) => ({ id: 'pkm-as-' + k, label: label, hint: hint, auto: auto, val: me[k] || '', on: e => this.asField(null, k, e.target.value), blur: () => this.asFlush(null) })),
      list: rows.slice(0, lim).map(q => { const ph = (q.x && q.x.photos) || [], nf = ph.filter(z => z.k === 'facture').length, np = ph.length - nf, ok = ph.length > 0;
        return { key: q.key, img: imgOf(q.p), name: q.name, sub: sub(q), val: q.unit ? this.eur(q.unit) : '—', open: () => this.asShow(q.key), badge: ok ? [np ? pl(np, 'photo', 'photos') : '', nf ? 'facture' : ''].filter(Boolean).join(' + ') : 'Ajouter photos et facture', cls: 'pkm-as-badge' + (ok ? ' pkm-as-badge-ok' : '') }; }),
      hasMore: rows.length > lim, more: () => this.setState({ asMore: lim + 20 }), moreTxt: 'Afficher plus (' + (rows.length - lim) + ')',
      mins: AS_MIN.map(([n, label]) => { const on = (me.min || 0) === n; return { label: label, on: on, cls: 'pkm-as-chip' + (on ? ' pkm-as-chip-on' : ''), pick: () => { AS.me = Object.assign({}, AS.me, { min: n }); AS.out = null; this.asSave(''); this.setState({ asTick: Date.now() }); } }; }),
      minTxt: me.min ? 'Les objets de moins de ' + me.min + ' € sont regroupés sur une seule ligne, sauf ceux que tu as documentés.' : 'Chaque objet a sa ligne dans le PDF.',
      busy: !!busy, idle: !busy, step: busy, make: () => this.asMake(), makeCls: AS.out ? 'pkm-as-ghost' : 'pkm-as-go', makeTxt: AS.out ? 'Refaire le PDF' : 'Créer mon PDF',
      done: !!AS.out && !busy, doneTxt: AS.out ? pl(AS.out.pages, 'page', 'pages') + ' · ' + (AS.out.bytes.length / 1048576 < 1 ? Math.max(1, Math.round(AS.out.bytes.length / 1024)) + ' Ko' : (AS.out.bytes.length / 1048576).toFixed(1).replace('.', ',') + ' Mo') : '', give: () => this.asGive(),
      warn: !!(AS.out && AS.out.warn.length), warnTxt: AS.out && AS.out.warn.length ? 'Facture PDF illisible pour : ' + AS.out.warn.join(', ') + '. Envoie-la à part.' : '',
      hasLast: !!me.last, last: me.last ? 'Dernier PDF : ' + me.last.split('-').reverse().join('/') + ', ' + this.eur(me.lastVal || 0) : '', fail: !!AS.fail });
    return r;
  };
