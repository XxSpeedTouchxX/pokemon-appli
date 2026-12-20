// Fiche « Le vrai prix » : cote et historique réels de la carte, relus chaque jour sur dropicards.fr (/data/hist).
// Sans réseau ou hors du site, la fiche garde les valeurs écrites dans la page.
(() => {
  const el = document.querySelector('[data-pfiche]');
  if (!el) return;
  const set = el.dataset.set, id = el.dataset.id;
  const eur = (c) => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const dd = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
  fetch('/data/hist/' + set + '.json', { cache: 'no-cache' }).then((r) => r.ok ? r.json() : null).then((d) => {
    const v = d && d.c && d.c[id]; if (!v || !v.length) return;
    const pts = v.map((x, i) => [i, x]).filter((p) => p[1]);
    if (pts.length < 2) return;
    const lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1])), n = v.length - 1 || 1;
    const P = ([i, x]) => (i / n * 300).toFixed(1) + ',' + (8 + (hi - x) / Math.max(1, hi - lo) * 94).toFixed(1);
    const line = 'M' + pts.map(P).join(' L');
    el.querySelector('[data-line]').setAttribute('d', line);
    el.querySelector('[data-area]').setAttribute('d', line + ' L300,110 L0,110 Z');
    const last = v[v.length - 1] || pts[pts.length - 1][1], first = pts[0][1];
    el.querySelector('[data-prix]').textContent = eur(last);
    document.querySelectorAll('[data-prix-scan]').forEach((n) => { n.textContent = eur(last); });
    const pc = Math.round((last / first - 1) * 100), ve = el.querySelector('[data-var]');
    ve.textContent = (pc >= 0 ? '+' : '−') + Math.abs(pc) + ' %'; ve.className = pc >= 0 ? 'up' : 'down';
    el.querySelector('[data-d0]').textContent = dd(d.days[0]);
    el.querySelector('[data-d1]').textContent = dd(d.days[d.days.length - 1]);
    el.querySelector('[data-maj]').textContent = dd(d.days[d.days.length - 1]) + '/' + d.days[d.days.length - 1].slice(0, 4);
  }).catch(() => {});
})();
