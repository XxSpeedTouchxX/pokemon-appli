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
  const names = ['dracaufeu', 'mewtwo', 'tortank', 'florizarre'];
  /* 4 cartes, 2 par côté, à mi-distance l'une de l'autre et à la même vitesse : jamais l'une sur l'autre. */
  const spec = [
    ['l', 0, 0.00, 0.50, 1, 1], ['l', 0, 0.50, 0.50, 1, -1],
    ['r', 0, 0.25, 0.50, 1, -1], ['r', 0, 0.75, 0.50, 1, 1],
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

  const zone = document.querySelector('#avantages');   /* seulement dans « Quatre outils, une seule app » */
  let vh = innerHeight, vel = 0, last = scrollY, tilt = 0;
  addEventListener('resize', () => { vh = innerHeight; }, { passive: true });

  const vis = () => { if (!zone) return 0; const r = zone.getBoundingClientRect();
    return Math.max(0, Math.min(1, (vh * 0.85 - r.top) / (vh * 0.35), (r.bottom - vh * 0.15) / (vh * 0.35))); };
  const frame = () => {
    const y = lenis ? lenis.scroll : scrollY;
    vel = vel * 0.86 + (y - last) * 0.14; last = y;
    tilt += (Math.max(-28, Math.min(28, vel * 1.6)) - tilt) * 0.12;
    /* Les cartes n'apparaissent qu'entre le haut de page et le bas de page. */
    const fade = vis();
    layer.style.opacity = fade.toFixed(3);
    if (fade > 0) {
      const span = vh + 320;
      for (const c of cards) {
        const ty = ((((c.y0 * span) - y * c.sp) % span) + span) % span - 160;
        const ry = Math.sin((y * 0.0045 * c.sp) + c.phase) * 50 * c.dir;   /* pivote en descendant, face toujours visible */
        const rz = Math.sin((y * 0.0012 + c.phase) ) * 10 * c.dir;
        c.el.style.transform = 'translate3d(0,' + ty.toFixed(1) + 'px,0)';
        c.inn.style.transform = 'rotateX(' + (-tilt * 0.6).toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) rotateZ(' + rz.toFixed(2) + 'deg)';
        c.inn.style.setProperty('--h', (50 + ry / 50 * 50).toFixed(1) + '%');
        c.inn.style.setProperty('--g', (0.3 + 0.7 * Math.abs(ry) / 50).toFixed(2));
      }
    }
    requestAnimationFrame(frame);
  };
  if (reduce) {
    layer.classList.add('is-still');
    const place = () => { layer.style.opacity = vis() > 0.5 ? 1 : 0; };
    cards.forEach((c, i) => { c.el.style.transform = 'translate3d(0,' + (c.y0 % 1) * (vh - 200) + 'px,0)'; c.inn.style.transform = 'rotateZ(' + (i % 2 ? 8 : -8) + 'deg)'; });
    addEventListener('scroll', place, { passive: true }); place();
  } else requestAnimationFrame(frame);
})();
