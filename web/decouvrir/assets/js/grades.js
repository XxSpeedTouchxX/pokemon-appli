/* Fiche d'un grade : emblème en grand, conditions et avantages (mêmes règles que l'app, tools/web/profile.js). */
(function () {
  var dlg = document.getElementById('grade-fiche');
  if (!dlg) return;
  var n = function (v) { return Number(v).toLocaleString('fr-FR'); };
  var G = [
    { name: 'Recrue', pk: 0, comp: 0, mega: 0, scans: 10, booster: 24, cartes: 0, safari: 24, cards: 72, sealed: 9 },
    { name: 'Chasseur', pk: 1500, comp: 0, mega: 0, scans: 20, booster: 20, cartes: 0, safari: 24, cards: 144, sealed: 27 },
    { name: 'Collectionneur', pk: 7500, comp: 30, mega: 0, scans: 50, booster: 12, cartes: 24, safari: 12, cards: 288, sealed: 54, calendrier: true },
    { name: 'Dresseur Pokémon', pk: 25000, comp: 50, mega: 0, scans: 100, booster: 8, cartes: 12, safari: 8, cards: 576, sealed: 108, calendrier: true },
    { name: 'Maître Pokémon', pk: 50000, comp: 100, mega: 5, scans: 200, booster: 6, cartes: 6, safari: 6, cards: 0, calendrier: true },
    { name: 'Grand maître Pokémon', pk: 150000, comp: 156, mega: 15, all: true, scans: 500, booster: 4, cartes: 4, safari: 4, cards: 0, calendrier: true }
  ];
  function cond(g) {
    if (!g.pk) return ['Crée ton compte Dropicards : tu commences Recrue.'];
    var c = [n(g.pk) + ' PK gagnés au total (les PK dépensés au PK shop comptent quand même)'];
    if (g.all) c.push('Tout le Pokédex débloqué : les ' + g.comp + ' Pokémon et les ' + g.mega + ' méga-évolutions');
    else {
      if (g.comp) c.push(g.comp + ' compagnons débloqués dans ton Pokédex (avec tes PA)');
      if (g.mega) c.push(g.mega + ' méga-évolutions débloquées');
    }
    return c;
  }
  function perks(g, i) {
    return [
      g.cards ? 'Classeur de ' + n(g.cards) + ' cartes et ' + n(g.sealed) + ' items scellés' : 'Classeur illimité (cartes et items scellés)',
      n(g.scans) + ' scans de cartes par jour',
      '«\u00a0Booster PK\u00a0» toutes les ' + g.booster + '\u00a0h',
      '«\u00a0Safari éclair\u00a0» toutes les ' + g.safari + '\u00a0h'
    ].concat(g.cartes ? ['«\u00a0Cartes éclair\u00a0» toutes les ' + g.cartes + '\u00a0h'] : [],
      [i >= 4 ? 'Ticket Or et achat d’un « ETB » au PK shop' : i === 3 ? 'Ticket Or et achat d’un « item au choix » au PK shop' : i === 2 ? 'Ticket Argent et achat d’un « booster » au PK shop' : i === 1 ? 'Ticket Bronze et achat d’un « booster » au PK shop' : 'Achat d’un « booster » au PK shop'],
      g.calendrier ? ['Le calendrier JCC Pokémon'] : [],
      ['Ton emblème de grade sur ton profil']);
  }
  var img = dlg.querySelector('.grd__img'), num = dlg.querySelector('.grd__n'), tit = dlg.querySelector('#grd-t'),
    ulC = dlg.querySelector('.grd__cond'), ulP = dlg.querySelector('.grd__perks'),
    prev = dlg.querySelector('[data-grd-prev]'), next = dlg.querySelector('[data-grd-next]'), cur = 0, opener = null;
  function li(t, isNew) {
    var e = document.createElement('li'); e.textContent = t;
    if (isNew) { var b = document.createElement('em'); b.textContent = 'Nouveau'; e.appendChild(b); }
    return e;
  }
  function show(i) {
    cur = i; var g = G[i], p = perks(g, i), old = i ? perks(G[i - 1], i - 1) : [];
    img.src = 'assets/img/grades3d/grade-' + (i + 1) + '.webp'; img.alt = 'Emblème du grade ' + g.name;
    num.textContent = 'Grade ' + (i + 1) + ' sur ' + G.length; tit.textContent = g.name;
    ulC.textContent = ''; cond(g).forEach(function (t) { ulC.appendChild(li(t)); });
    ulP.textContent = ''; p.forEach(function (t) { ulP.appendChild(li(t, i > 0 && old.indexOf(t) < 0)); });
    prev.disabled = i === 0; next.disabled = i === G.length - 1;
    dlg.scrollTop = 0; dlg.classList.remove('is-swap'); void dlg.offsetWidth; dlg.classList.add('is-swap');
  }
  function open(i, btn) {
    opener = btn; show(i);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    document.documentElement.classList.add('grd-open');
  }
  function close() { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
  dlg.addEventListener('close', function () { document.documentElement.classList.remove('grd-open'); if (opener) opener.focus(); });
  document.querySelectorAll('[data-grade]').forEach(function (b) {
    b.addEventListener('click', function () { open(+b.getAttribute('data-grade'), b); });
  });
  dlg.querySelector('[data-grd-close]').addEventListener('click', close);
  dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
  prev.addEventListener('click', function () { if (cur > 0) show(cur - 1); });
  next.addEventListener('click', function () { if (cur < G.length - 1) show(cur + 1); });
  dlg.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft' && cur > 0) show(cur - 1);
    if (e.key === 'ArrowRight' && cur < G.length - 1) show(cur + 1);
  });
  // Glisser au doigt pour changer de grade.
  var x0 = null;
  dlg.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  dlg.addEventListener('touchend', function (e) {
    if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (dx < -50 && cur < G.length - 1) show(cur + 1); else if (dx > 50 && cur > 0) show(cur - 1);
  });
})();
