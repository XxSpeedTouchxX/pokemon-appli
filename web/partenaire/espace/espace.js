// Espace partenaire (2026-12-31, « go » du porteur). Chiffres : partner_state (tools/supabase/073_partenaires.sql), qui ne
// donne à un compte que ses propres totaux. Session à part de celle de l'app (clé dpc-partner). ?voir=<fiche> : aperçu d'un
// admin, avec sa session de l'app, refusé par le serveur à tout autre compte.
(() => {
  const $ = i => document.getElementById(i), $$ = s => [...document.querySelectorAll(s)], LS = 'dpc-partner';
  const voir = (new URLSearchParams(location.search).get('voir') || '').replace(/[^a-z0-9-]/g, '');
  const num = n => Number(n || 0).toLocaleString('fr-FR'), eur = c => (Number(c || 0) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const mon = m => new Date(m + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const STORES = { apple: 'l’App Store', google: 'Google Play', site: 'le site' };
  let D = null, days = 30, tab = 'res', mem = null, turn = 0;
  const get = () => { if (mem) return mem; try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; } };
  const put = v => { mem = v; try { if (v) localStorage.setItem(LS, JSON.stringify(v)); else localStorage.removeItem(LS); } catch (e) { /* stockage refusé : session gardée en mémoire */ } };
  const keep = j => { const v = { a: j.access_token, r: j.refresh_token, e: Date.now() + (Number(j.expires_in) || 3600) * 1000 }; put(v); return v; };
  const el = (t, txt, cls) => { const e = document.createElement(t); if (txt !== undefined) e.textContent = txt; if (cls) e.className = cls; return e; };
  const line = (a, small, b, cls, bs, bc) => { const l = el('div', undefined, 'l' + (cls ? ' ' + cls : '')), s = el('span', a); if (small) s.append(el('small', small)); const v = el('b', b); if (bs) v.append(el('small', bs, bc)); l.append(s, v); return l; };
  const show = id => { ['wait', 'login', 'none', 'fail', 'res', 'gains', 'lien'].forEach(i => { $(i).hidden = i !== id; }); const inn = ['res', 'gains', 'lien'].includes(id); $('nav').hidden = !inn; $('out').hidden = !!voir || id === 'login' || id === 'wait'; $$('[data-go]').forEach(b => { b.classList.toggle('on', b.dataset.go === id); if (b.dataset.go === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }); };
  let tm; const toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(tm); tm = setTimeout(() => $('toast').classList.remove('on'), 2200); };

  const token = async () => {
    if (voir) { let s = null; try { s = JSON.parse(localStorage.getItem('pkm-cloud-session') || 'null'); } catch (e) { /* pas de session */ } if (!s || s.expires_at < Date.now() + 5000) throw new Error('Cet aperçu s’ouvre depuis le mode Admin, sur dropicards.fr dans ton navigateur (pas dans l’app iPhone).'); return s.access_token; }
    let s = get(); if (!s) return null;
    if (s.e - Date.now() < 60000) {
      try { s = keep(await PA_API.req('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: s.r } })); } catch (e) { if (e.code === 'network') throw e; put(null); return null; }
    }
    return s.a;
  };
  const load = async () => {
    const me = ++turn;
    try {
      const tk = await token();
      if (!tk) { if (me === turn) show('login'); return; }
      const j = await PA_API.req('/rest/v1/rpc/partner_state', { token: tk, body: voir ? { jours: days, p_slug: voir } : { jours: days } });
      if (me !== turn) return;
      if (!j || !j.partner) { show('none'); return; }
      D = j; draw(); show(tab);
    } catch (e) {
      if (me !== turn) return;
      if (e.status === 401 && !voir) { put(null); show('login'); return; }
      $('ferr').textContent = e.code === 'PGRST202' ? 'L’espace partenaire n’est pas encore ouvert sur le serveur. Réessaie un peu plus tard.' : e.message; show('fail');
    }
  };
  const draw = () => {
    $('nm').textContent = D.name; $('kd').textContent = (D.kind === 'boutique' ? 'Boutique partenaire' : 'Créateur partenaire') + (D.active ? '' : ' · en pause');
    $('ini').textContent = D.name.slice(0, 2).toUpperCase();
    const im = $('lg'); if (!im.src) { im.onload = () => { im.hidden = false; $('ini').hidden = true; }; im.src = '/img/partners/' + D.slug + '-logo.webp'; }
    $$('[data-p]').forEach(b => { const on = Number(b.dataset.p) === days; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    ['clicks', 'signups', 'news', 'stops'].forEach(k => { $('k-' + k).textContent = num(D[k]); });
    $('v-subs').textContent = num(D.subs); $('v-trials').textContent = num(D.trials);
    ['vue', 'boutique', 'reseau'].forEach(k => { $('c-' + k).textContent = num(D.card[k]); });
    const mx = Math.max(1, ...D.days.map(x => x.n)), bars = $('bars'); bars.replaceChildren();
    const pick = (b, t) => { [...bars.children].forEach(x => x.classList.toggle('on', x === b)); $('tip').textContent = t; };
    D.days.forEach((x, i) => { const t = new Date(x.d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + ' : ' + num(x.n) + (x.n > 1 ? ' inscriptions' : ' inscription'); const b = el('button'); b.type = 'button'; b.setAttribute('aria-label', t); const h = el('i'); h.style.height = x.n ? Math.max(4, x.n / mx * 100) + '%' : '0'; b.append(h); b.onclick = () => pick(b, t); bars.append(b); if (i === D.days.length - 1) pick(b, t); });
    // Gains
    const paid = D.scheme !== 'none'; $$('[data-go="gains"]').forEach(b => { b.hidden = !paid; }); if (!paid && tab === 'gains') tab = 'res';
    const M = D.months, c = M[0];
    $('g-m').textContent = 'Ta part de ' + mon(c.month); $('g-e').textContent = eur(c.cents);
    const t = $('g-tier'); t.replaceChildren(el('h2', D.scheme === 'tiers' ? 'Ton palier : ' + c.pct + ' %' : 'Ta part : ' + c.pct + ' %'));
    if (D.scheme === 'tiers') {
      const n = D.subs, next = n <= 50 ? [51, 35] : n <= 100 ? [101, 40] : null, bar = el('div', undefined, 'bar'), f = el('i'); f.style.width = Math.min(100, n / (next ? next[0] : 101) * 100) + '%'; bar.append(f);
      t.append(bar, el('p', num(n) + (n > 1 ? ' abonnés. ' : ' abonné. ') + (next ? 'Encore ' + (next[0] - n) + ' pour passer à ' + next[1] + ' %.' : 'Tu es au palier le plus haut.'), 's'));
      [['Jusqu’à 50 abonnés', 30], ['De 51 à 100 abonnés', 35], ['À partir de 101 abonnés', 40]].forEach(([a, p]) => { const l = line(a, '', p + ' %' + (p === c.pct ? ', toi' : '')); if (p === c.pct) l.lastChild.className = 'wait'; t.append(l); });
    }
    const k = $('g-calc'); k.replaceChildren();
    c.stores.forEach(s => k.append(line(num(s.n) + (Math.abs(s.n) > 1 ? ' paiements sur ' : ' paiement sur ') + (STORES[s.store] || s.store), eur(s.gross) + ' payés, ' + eur(s.net) + ' reçus par Dropicards', eur(s.net))));
    if (!c.stores.length) k.append(el('p', 'Aucun paiement ce mois-ci pour l’instant.', 's'));
    k.append(line('Reçu par Dropicards', '', eur(c.net)));
    if (c.adjust) k.append(line('Correction', '', eur(c.adjust)));
    k.append(line('Ta part, ' + c.pct + ' %', '', eur(c.cents), 'tot'));
    const L = $('g-list'); L.replaceChildren();
    M.forEach((m, i) => L.append(line(cap(mon(m.month)), num(m.subs) + (m.subs > 1 ? ' abonnés, ' : ' abonné, ') + m.pct + ' %', eur(m.cents), '', i === 0 ? 'En cours' : m.paid_at ? 'Versé le ' + new Date(m.paid_at).toLocaleDateString('fr-FR') : m.cents ? 'À venir' : 'Rien à verser', m.paid_at ? 'ok' : i && m.cents ? 'wait' : '')));
    // Lien
    const link = 'dropicards.fr/p/?' + D.code; $('l-code').textContent = D.code; $('l-link').textContent = link;
    $('l-tip').textContent = 'Quand quelqu’un passe par l’App Store ou le Play Store, ton lien se perd en route. Rappelle toujours ton code : « Tape ' + D.code + ' en créant ton compte. »';
    if (typeof qrcode === 'function') { const q = qrcode(0, 'M'); q.addData('https://' + link); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }); $('qr').q = q; }
  };
  const copy = (t, ok) => { const no = () => toast('À copier : ' + t); try { navigator.clipboard.writeText(t).then(() => toast(ok), no); } catch (e) { no(); } };
  const save = (blob, name) => { const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  $('cp-code').onclick = () => copy(D.code, 'Code copié'); $('cp-link').onclick = () => copy('https://dropicards.fr/p/?' + D.code, 'Lien copié');
  $('share').onclick = () => { const u = 'https://dropicards.fr/p/?' + D.code; if (navigator.share) navigator.share({ title: 'Dropicards', text: 'Rejoins-moi sur Dropicards avec mon code ' + D.code, url: u }).catch(() => {}); else copy(u, 'Lien copié'); };
  $('qrdl').onclick = () => { const q = $('qr').q; if (!q) return; const n = q.getModuleCount(), s = 24, c = document.createElement('canvas'); c.width = c.height = (n + 8) * s; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + 4) * s, (r + 4) * s, s, s); c.toBlob(b => save(b, 'dropicards-' + D.code + '.png')); };
  $('csv').onclick = () => {
    const f = c => (Number(c || 0) / 100).toFixed(2).replace('.', ','), rows = [['Mois', 'Abonnés payants', 'Reçu par Dropicards (€)', 'Part (%)', 'Correction (€)', 'À verser (€)', 'Versé le']];
    D.months.forEach(m => rows.push([mon(m.month), m.subs, f(m.net), m.pct, f(m.adjust), f(m.cents), m.paid_at ? new Date(m.paid_at).toLocaleDateString('fr-FR') : '']));
    save(new Blob(['\ufeff' + rows.map(r => r.join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'releve-dropicards-' + D.code + '.csv');
  };
  $$('[data-p]').forEach(b => { b.onclick = () => { days = Number(b.dataset.p); $$('[data-p]').forEach(x => x.classList.toggle('on', x === b)); load(); }; });
  $$('[data-go]').forEach(b => { b.onclick = () => { tab = b.dataset.go; show(tab); scrollTo(0, 0); }; });
  $('retry').onclick = () => { show('wait'); load(); };
  $('out').onclick = async () => { const s = get(); put(null); D = null; tab = 'res'; days = 30; $('lg').removeAttribute('src'); $('lg').hidden = true; $('ini').hidden = false; show('login'); if (s) PA_API.req('/auth/v1/logout?scope=local', { token: s.a }).catch(() => {}); };
  $('form').onsubmit = async ev => {
    ev.preventDefault(); const f = ev.target, b = $('lgo'); if (b.disabled) return;
    b.disabled = true; b.textContent = 'Un instant…'; $('lerr').hidden = true;
    try { keep(await PA_API.req('/auth/v1/token?grant_type=password', { body: { email: f.email.value.trim(), password: f.pwd.value } })); f.pwd.value = ''; await load(); }
    catch (e) { $('lerr').textContent = e.code === 'network' ? e.message : e.status === 429 ? 'Trop d’essais : attends quelques minutes, puis réessaie.' : 'Adresse ou mot de passe incorrect.'; $('lerr').hidden = false; }
    b.disabled = false; b.textContent = 'Me connecter';
  };
  load();
})();
