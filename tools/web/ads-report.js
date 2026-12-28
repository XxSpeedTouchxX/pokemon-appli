// Lecture d'un rapport exporté d'Apple Ads (ads.apple.com › Rapports ou tableau des mots-clés › Télécharger), 2026-12-28.
// Fonctions pures, testées par test_ads.mjs. Accepte un fichier CSV (virgule, point-virgule) ou un tableau collé
// (tabulations), en anglais ou en français, avec ou sans lignes d'en-tête avant les colonnes, avec ou sans colonne de date.
// Une ligne par mot-clé (colonnes « Keyword ID ») ou par groupe d'annonces. Rien n'est deviné : une colonne
// indispensable absente donne un message qui la nomme.
const AdsReport = (() => {
  const key = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const COLS = {
    date: ['date', 'day', 'jour'],
    c: ['campaign id', 'id de campagne', 'id de la campagne', 'id campagne', 'identifiant de campagne'],
    cn: ['campaign name', 'campaign', 'nom de la campagne', 'nom de campagne', 'campagne'],
    g: ['ad group id', 'adgroup id', 'id du groupe d annonces', 'id de groupe d annonces', 'id groupe d annonces', 'id du groupe'],
    gn: ['ad group name', 'ad group', 'nom du groupe d annonces', 'groupe d annonces', 'groupe'],
    k: ['keyword id', 'id de mot cle', 'id du mot cle', 'id mot cle', 'identifiant de mot cle'],
    kn: ['keyword', 'keyword text', 'mot cle', 'texte du mot cle'],
    m: ['match type', 'keyword match type', 'type de correspondance'],
    spend: ['spend', 'spend eur', 'total spend', 'local spend', 'depense', 'depenses', 'depense eur', 'depenses eur', 'montant depense'],
    imp: ['impressions'],
    taps: ['taps', 'appuis', 'touches'],
    inst: ['installs total', 'total installs', 'installs', 'installs tap through', 'tap installs', 'tap through installs', 'installations total', 'total des installations', 'installations', 'installations apres appui']
  };
  // Découpe un texte en lignes de cellules (guillemets compris).
  const cells = (text, sep) => {
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
      if (ch === '"' && cur.trim() === '') { q = true; cur = ''; } else if (ch === sep) { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.map(r => r.map(c => c.trim()));
  };
  // « 1,234.56 », « 1 234,56 € », « €9.16 » → nombre. Vide, « - » → 0. Illisible → NaN.
  const num = s => {
    let t = String(s == null ? '' : s).replace(/[\s\u00a0\u202f€$]|EUR|USD/gi, '');
    if (!t || /^[-–—]+$/.test(t)) return 0;
    const c = t.lastIndexOf(','), d = t.lastIndexOf('.');
    if (c >= 0 && d >= 0) t = c > d ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
    else if (c >= 0) t = /^\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
    return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
  };
  const id = s => { const t = String(s == null ? '' : s).replace(/[\s\u00a0\u202f']/g, ''); return /^\d{1,16}$/.test(t) ? Number(t) : 0; };
  const pad = n => String(n).padStart(2, '0');
  // Dates du rapport : 2026-12-28, 28/12/2026 ou 12/28/2026 (l'ordre se lit sur l'ensemble de la colonne).
  const dates = (list, french) => {
    const sp = list.map(x => { const m = String(x).match(/^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})/); return m ? m.slice(1).map(Number) : null; });
    const dm = sp.some(p => p && p[0] < 32 && p[0] > 12) || (french && !sp.some(p => p && p[0] < 32 && p[1] > 12));
    return sp.map(p => {
      if (!p) return '';
      const [y, m, d] = p[0] > 31 ? p : dm ? [p[2], p[1], p[0]] : [p[2], p[0], p[1]];
      return y > 2000 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? y + '-' + pad(m) + '-' + pad(d) : '';
    });
  };
  const parse = (raw, from, to) => {
    const text = String(raw || '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    if (!text.trim()) return { err: 'Choisis le fichier exporté d’Apple Ads, ou colle son contenu.' };
    let best = null;
    for (const sep of ['\t', ',', ';']) {
      const rows = cells(text, sep);
      for (let i = 0; i < Math.min(rows.length, 30); i++) {
        const head = rows[i].map(key), at = {};
        for (const f in COLS) { let n = 99; head.forEach((h, j) => { const r = COLS[f].indexOf(h); if (r >= 0 && r < n) { n = r; at[f] = j; } }); }
        const score = Object.keys(at).length;
        if (!best || score > best.score) best = { score, at, rows: rows.slice(i + 1), width: rows[i].length, french: head.some(h => /depense|mot cle|campagne|jour/.test(h)) };
      }
    }
    const at = best.at, miss = [['c', 'Campaign ID'], ['g', 'Ad Group ID'], ['spend', 'Spend']].filter(([f]) => at[f] === undefined).map(x => x[1]);
    if (at.kn !== undefined && at.k === undefined) miss.push('Keyword ID');
    if (best.score < 2) return { err: 'Ce n’est pas un rapport d’Apple Ads : aucune colonne reconnue.' };
    if (miss.length) return { err: 'Il manque ' + (miss.length > 1 ? 'les colonnes ' : 'la colonne ') + miss.map(x => '« ' + x + ' »').join(', ') + '. Ajoute-' + (miss.length > 1 ? 'les' : 'la') + ' au tableau dans Apple Ads, puis exporte de nouveau.' };
    const get = (r, f) => at[f] === undefined ? '' : r[at[f]];
    // Lignes de total : sans numéro de campagne ni de groupe.
    const body = best.rows.filter(r => id(get(r, 'c')) && id(get(r, 'g')));
    if (!body.length) return { err: 'Le rapport ne contient aucune ligne de campagne.' };
    const days = at.date === undefined ? null : dates(body.map(r => get(r, 'date')), best.french);
    if (days && days.some(d => !d)) return { err: 'Une date du rapport est illisible.' };
    if (!days && !(/^\d{4}-\d\d-\d\d$/.test(from || '') && /^\d{4}-\d\d-\d\d$/.test(to || '') && from <= to)) return { err: 'Indique les dates du rapport (du… au…).' };
    let bad = false;
    const rows = body.map((r, i) => {
      const v = ['spend', 'imp', 'taps', 'inst'].map(f => num(get(r, f)));
      if (v.some(x => !Number.isFinite(x))) bad = true;
      const k = id(get(r, 'k'));
      return { c: id(get(r, 'c')), cn: get(r, 'cn') || '', g: id(get(r, 'g')), gn: get(r, 'gn') || '', k: k, kn: k ? String(get(r, 'kn') || '').replace(/^\[(.*)\]$/, '$1') : '', m: k ? get(r, 'm') || '' : '',
        from: days ? days[i] : from, to: days ? days[i] : to, spend: Math.round(v[0] * 100), imp: Math.round(v[1]), taps: Math.round(v[2]), inst: Math.round(v[3]) };
    });
    if (bad) return { err: 'Un montant du rapport est illisible.' };
    return { rows: rows, from: rows.reduce((m, r) => r.from < m ? r.from : m, rows[0].from), to: rows.reduce((m, r) => r.to > m ? r.to : m, rows[0].to),
      spend: rows.reduce((n, r) => n + r.spend, 0), daily: !!days };
  };
  // Lignes du serveur regroupées par mot-clé, groupe ou campagne.
  const SUMS = ['installs', 'again', 'views', 'accounts', 'n1', 'back1', 'n7', 'back7', 'secs', 'measured', 'offer', 'subs', 'subs_on', 'subs_stop', 'renews', 'pa', 'gross', 'net', 'oth', 'spend', 'imp', 'taps', 'inst'];
  const group = (rows, by) => {
    const map = new Map();
    (rows || []).filter(r => r && r.src === 'ads').forEach(r => {
      const id = by === 'all' ? 'all' : by === 'c' ? 'c' + r.c : by === 'g' ? 'g' + r.g : r.g + '/' + r.k;
      const o = map.get(id) || { id: id, c: r.c, g: r.g, k: r.k, cn: r.cn, gn: r.gn, kn: r.kn, m: r.m, paid: false, sdays: 0 };
      SUMS.forEach(f => { o[f] = (o[f] || 0) + (Number(r[f]) || 0); });
      if (r.spend !== undefined && r.spend !== null) o.paid = true;
      o.sdays += (Number(r.sub_day) || 0) * (Number(r.subs) || 0);
      map.set(id, o);
    });
    return [...map.values()].sort((a, b) => b.subs - a.subs || b.accounts - a.accounts || b.installs - a.installs || b.spend - a.spend);
  };
  return { parse, group, num };
})();
