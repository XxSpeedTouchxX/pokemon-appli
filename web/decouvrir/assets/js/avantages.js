/* Avantages à côté du logo qui tourne : l'avantage au centre de l'écran s'allume. */
(() => {
  const items = [...document.querySelectorAll('[data-av]')];
  if (!items.length) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('is-act', e.isIntersecting)),
    { rootMargin: '-40% 0px -40% 0px' });
  items.forEach((el) => io.observe(el));
  document.documentElement.classList.add('avs-js');
})();
