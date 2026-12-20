/* Défilement fluide à la molette (Lenis) et cartes holo sur les côtés qui
   glissent et pivotent pendant qu'on descend. Rien avec « réduire les animations ». */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;

  /* 1. Molette fluide, avec inertie. Le doigt garde le défilement natif du téléphone. */
  let lenis = null;
  if (!reduce && window.Lenis) {
    const hdr = () => (document.querySelector('.hdr') || {}).offsetHeight || 0;
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, smoothWheel: true, syncTouch: false,
      anchors: { offset: -hdr() }, prevent: (n) => n.closest && n.closest('dialog, .mnav, [data-shots-rail], iframe') });
    root.classList.add('lenis');
    if (window.ScrollTrigger) lenis.on('scroll', ScrollTrigger.update);
    if (window.gsap) { gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); }
    else { const loop = (t) => { lenis.raf(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
    /* Fiche d'un grade ou menu ouverts : la page ne bouge plus. */
    const sync = () => (root.classList.contains('grd-open') || document.body.classList.contains('menu-open')) ? lenis.stop() : lenis.start();
    new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    window.dcLenis = lenis;
  }

  /* 2. Cartes holo sur les côtés. */
  const layer = document.querySelector('[data-sides]');
  if (!layer) return;
  const names = ['dracaufeu', 'mewtwo', 'tortank', 'florizarre', 'electhor', 'alakazam', 'feunard', 'mackogneur'];
  /* côté, place horizontale (vw depuis le bord), départ vertical (0-1), vitesse de glisse, taille, sens */
  const spec = [
    ['l', 1.5, 0.05, 0.55, 1.00, 1], ['r', 2.5, 0.22, 0.70, 0.92, -1],
    ['l', 4.5, 0.48, 0.40, 0.78, -1], ['r', 0.5, 0.62, 0.50, 1.05, 1],
    ['l', 0.0, 0.86, 0.65, 0.88, 1], ['r', 4.0, 0.98, 0.45, 0.80, -1],
    ['l', 3.0, 1.25, 0.58, 0.95, -1], ['r', 1.5, 1.40, 0.62, 0.86, 1],
  ];
  const cards = spec.map(([side, x, y0, sp, sz, dir], i) => {
    const el = document.createElement('div');
    el.className = 'side-card side-card--' + side;
    el.innerHTML = '<div class="side-card__in"><div class="side-card__f"><img src="assets/img/cartes-holo/' + names[i] + '.webp" alt="" loading="lazy" decoding="async" width="400" height="550"><i class="side-card__holo"></i><i class="side-card__shine"></i></div><div class="side-card__b"></div></div>';
    el.style.setProperty('--x', x + 'vw');
    el.style.setProperty('--s', sz);
    layer.appendChild(el);
    return { el, inn: el.firstChild, y0, sp, dir, phase: i * 47 };
  });

  const start = document.querySelector('.top');
  const end = document.querySelector('#telecharger');
  let vh = innerHeight, vel = 0, last = scrollY, tilt = 0;
  addEventListener('resize', () => { vh = innerHeight; }, { passive: true });

  const frame = () => {
    const y = lenis ? lenis.scroll : scrollY;
    vel = vel * 0.86 + (y - last) * 0.14; last = y;
    tilt += (Math.max(-28, Math.min(28, vel * 1.6)) - tilt) * 0.12;
    /* Les cartes n'apparaissent qu'entre le haut de page et le bas de page. */
    const a = start ? start.offsetTop + start.offsetHeight - vh * 0.5 : 0;
    const b = end ? end.offsetTop - vh * 0.6 : Infinity;
    const fade = Math.max(0, Math.min(1, (y - a) / (vh * 0.4), (b - y) / (vh * 0.4)));
    layer.style.opacity = fade.toFixed(3);
    if (fade > 0) {
      const span = vh + 520;
      for (const c of cards) {
        const ty = ((((c.y0 * span) - y * c.sp) % span) + span) % span - 260;
        const ry = Math.sin((y * 0.0045 * c.sp) + c.phase) * 72 * c.dir;   /* pivote en descendant, face toujours visible */
        const rz = Math.sin((y * 0.0012 + c.phase) ) * 10 * c.dir;
        c.el.style.transform = 'translate3d(0,' + ty.toFixed(1) + 'px,0)';
        c.inn.style.transform = 'rotateX(' + (-tilt * 0.6).toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) rotateZ(' + rz.toFixed(2) + 'deg)';
        c.inn.style.setProperty('--h', (50 + ry / 72 * 50).toFixed(1) + '%');
        c.inn.style.setProperty('--g', (0.3 + 0.7 * Math.abs(ry) / 72).toFixed(2));
      }
    }
    requestAnimationFrame(frame);
  };
  if (reduce) {
    layer.classList.add('is-still');
    const place = () => { const y = scrollY, a = start ? start.offsetTop + start.offsetHeight - vh * 0.5 : 0, b = end ? end.offsetTop - vh * 0.6 : Infinity;
      layer.style.opacity = (y > a && y < b) ? 1 : 0; };
    cards.forEach((c, i) => { c.el.style.transform = 'translate3d(0,' + (c.y0 % 1) * (vh - 200) + 'px,0)'; c.inn.style.transform = 'rotateZ(' + (i % 2 ? 8 : -8) + 'deg)'; });
    addEventListener('scroll', place, { passive: true }); place();
  } else requestAnimationFrame(frame);
})();
