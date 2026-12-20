/* Vidéos de la vitrine : lecture seulement à l'écran, jamais avec « réduire les animations ». */
(function () {
  var calme = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var vids = document.querySelectorAll('video[data-vid], video[data-vid-once]');
  vids.forEach(function (v) {
    var m = v.getAttribute('data-vid-m');
    if (m && window.innerWidth < 760) v.src = m;
    if (calme) { v.removeAttribute('autoplay'); v.pause(); }
  });
  if (calme || !('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var v = e.target, once = v.hasAttribute('data-vid-once');
      if (e.isIntersecting) {
        if (once) { if (v.ended || v.currentTime === 0 || v.dataset.done !== '1') { v.currentTime = 0; v.dataset.done = '1'; } }
        if (v.preload === 'none') v.preload = 'auto';
        var p = v.play(); if (p && p.catch) p.catch(function () {});
      } else {
        v.pause();
        if (once && e.intersectionRatio === 0) v.dataset.done = '0';
      }
    });
  }, { threshold: [0, 0.35] });
  vids.forEach(function (v) { io.observe(v); });
  // Booster : un appui le rouvre.
  document.querySelectorAll('video[data-vid-once]').forEach(function (v) {
    v.parentNode.addEventListener('click', function () { v.currentTime = 0; v.play(); });
  });
})();
