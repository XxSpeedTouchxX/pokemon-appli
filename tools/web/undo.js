  // ——— Remettre une carte retirée par erreur (2027-01-02, porteur, point C8 : « les 3 à 5 prochaines secondes, il peut la
  // remettre en appuyant sur un pop-up qui apparaît et qui défile ; mais pas de corbeille ») ———
  // « Retirer de ma collection » (fiche.js) : un bandeau entre par la droite en bas de l'écran, reste 5 secondes (sa barre se
  // vide), puis sort par la gauche. « Remettre » rend l'exemplaire exactement comme avant (langue, état, note, prix du lot,
  // date) sans toucher à ce qui a changé depuis. Plusieurs retraits à la suite : un seul bandeau, qui les remet tous.
  // Après les 5 secondes, rien n'est gardé. Ce module partage la portée des autres : ses noms commencent par UD_ ou ud.
  const UD_MS = 5000;
  let udList = [], udTimer = 0;
  const udSame = (a, b) => ['pid', 'lang', 'cond', 'gr', 'ed', 'rv'].every(k => (a[k] === undefined ? '' : a[k]) === (b[k] === undefined ? '' : b[k]));
  // Achats avec l'exemplaire remis. r : { a: achat d'origine, at: sa place, k: ligne, l: ligne d'origine, part: prix de l'exemplaire }.
  const udPut = (purchases, r) => {
    const list = purchases || [], cur = list.find(x => x.id === r.a.id), one = Object.assign({}, r.l, { qty: 1 });
    const known = v => typeof v === 'number';
    const total = had => (known(r.a.total) ? Math.round(((known(had) ? had : 0) + r.part) * 100) / 100 : r.a.total);
    if (!cur) {
      const at = Math.min(r.at, list.length);
      return list.slice(0, at).concat([Object.assign({}, r.a, { lines: [one], total: total(0) })], list.slice(at));
    }
    const i = cur.lines.findIndex(l => udSame(l, r.l));
    const lines = i >= 0 ? cur.lines.map((l, j) => (j === i ? Object.assign({}, l, { qty: l.qty + 1 }) : l))
      : cur.lines.slice(0, r.k).concat([one], cur.lines.slice(r.k));
    return list.map(x => (x === cur ? Object.assign({}, cur, { lines: lines, total: total(cur.total) }) : x));
  };
  const udHide = (el, now) => {
    if (!el) return;
    if (now) { el.remove(); return; }
    el.classList.add('pkm-ud-out');
    setTimeout(() => el.remove(), 320);
  };
  // name : article retiré ; rec : de quoi le remettre (udPut) ; after : à faire une fois remis (rouvrir la fiche).
  Component.prototype.undoBar = function (name, rec, sealed, after) {
    udList.push({ rec: rec, after: after });
    if (typeof document === 'undefined') return;
    udHide(document.querySelector('.pkm-ud'), true);
    clearTimeout(udTimer);
    const n = udList.length, el = document.createElement('div'), app = this;
    el.className = 'pkm-ud'; el.setAttribute('role', 'status');
    el.innerHTML = '<span class="pkm-ud-t"><b></b><small></small></span><button type="button" class="pkm-ud-b"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7H4V2M4.6 7A9 9 0 1 1 3 13"></path></svg>Remettre</button><i class="pkm-ud-bar" aria-hidden="true"></i>';
    el.querySelector('b').textContent = n > 1 ? n + ' articles retirés' : name;
    el.querySelector('small').textContent = n > 1 ? 'Retirés de ton classeur' : sealed ? 'Retiré de ton classeur' : 'Retirée de ton classeur';
    el.querySelector('.pkm-ud-bar').style.animationDuration = UD_MS + 'ms';
    el.querySelector('button').onclick = () => {
      const l = udList; udList = []; clearTimeout(udTimer);
      const fx = document.querySelector('.pkm-afx-out'); if (fx) fx.remove();
      app.setState({ purchases: l.slice().reverse().reduce((t, u) => udPut(t, u.rec), app.st().purchases) });
      const last = l[l.length - 1]; if (last && last.after) last.after();
      el.classList.add('pkm-ud-done');
      el.querySelector('b').textContent = l.length > 1 ? l.length + ' articles remis' : name;
      el.querySelector('small').textContent = 'De retour dans ton classeur';
      setTimeout(() => udHide(el), 1500);
    };
    (document.getElementById('app') || document.body).appendChild(el);
    udTimer = setTimeout(() => { udList = []; udHide(el); }, UD_MS);
  };
