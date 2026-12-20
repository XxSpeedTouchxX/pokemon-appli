/* Accueil Dropicards : ouverture de l'éventail de cartes, cartes et téléphones qui suivent la souris (3D légère),
   reflet holographique des cartes. Mouvement réduit : tout reste fixe, l'éventail est ouvert d'emblée. */
(function () {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const fan = document.querySelector('.fan');
  if (fan) {
    if (reduce) fan.classList.add('is-in');
    else requestAnimationFrame(() => setTimeout(() => fan.classList.add('is-in'), 150));
  }
  if (reduce || !fine) return;
  const vis = document.querySelector('[data-fan]');
  if (vis && fan) {
    vis.addEventListener('pointermove', (e) => {
      const r = vis.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      fan.style.setProperty('--ry', (-14 + x * 16).toFixed(2) + 'deg');
      fan.style.setProperty('--rx', (6 - y * 10).toFixed(2) + 'deg');
      fan.querySelectorAll('.tcg').forEach((c) => { c.style.setProperty('--hx', (30 + x * 80).toFixed(1) + '%'); c.style.setProperty('--hy', (30 + y * 80).toFixed(1) + '%'); });
    });
    vis.addEventListener('pointerleave', () => { fan.style.removeProperty('--ry'); fan.style.removeProperty('--rx'); });
  }
  document.querySelectorAll('.feat__vis').forEach((v) => {
    const ph = v.querySelector('.phone'), c = v.querySelector('.tcg');
    v.addEventListener('pointermove', (e) => {
      const r = v.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      ph.style.setProperty('--ty', (x * 22).toFixed(2) + 'deg'); ph.style.setProperty('--tx', (-y * 14).toFixed(2) + 'deg');
      if (c) { c.style.setProperty('--hx', (30 + x * 80).toFixed(1) + '%'); c.style.setProperty('--hy', (30 + y * 80).toFixed(1) + '%'); }
    });
    v.addEventListener('pointerleave', () => { ph.style.removeProperty('--ty'); ph.style.removeProperty('--tx'); });
  });
})();
