/* Vidéos de la vitrine : lecture seulement à l'écran, jamais avec « réduire les animations ». */
(function () {
  var calme = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var vids = document.querySelectorAll('video[data-vid], video[data-vid-once]');
  vids.forEach(function (v) {
    var m = v.getAttribute('data-vid-m');
    if (m && window.innerWidth < 760) v.src = m;
    if (calme) { v.removeAttribute('autoplay'); v.pause(); }
  });
  // Images d'attente chargées à l'approche de l'écran seulement (2026-12-23, vitesse au premier affichage).
  var poster = function (v) { if (v.dataset.poster) { v.poster = v.dataset.poster; v.removeAttribute('data-poster'); } };
  if (!('IntersectionObserver' in window)) vids.forEach(poster);
  else {
    var po = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { poster(e.target); po.unobserve(e.target); } });
    }, { rootMargin: '900px 0px' });
    vids.forEach(function (v) { po.observe(v); });
  }
  if (calme || !('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var v = e.target, once = v.hasAttribute('data-vid-once');
      if (e.isIntersecting && e.intersectionRatio >= 0.35) {
        // Chaque film repart du début quand on arrive dessus.
        if (v.dataset.in !== '1') { v.dataset.in = '1'; try { v.currentTime = 0; } catch (err) { /* pas encore chargée */ } }
        if (v.preload === 'none') v.preload = 'auto';
        var p = v.play(); if (p && p.catch) p.catch(function () {});
      } else if (e.intersectionRatio === 0) {
        v.pause(); v.dataset.in = '0';
      }
    });
  }, { threshold: [0, 0.35] });
  vids.forEach(function (v) { io.observe(v); });
  // Écrans qui défilent : départ quand le téléphone arrive à l'écran.
  var so = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting && e.intersectionRatio >= 0.35) e.target.classList.add('is-on');
      else if (e.intersectionRatio === 0) e.target.classList.remove('is-on');
    });
  }, { threshold: [0, 0.35] });
  document.querySelectorAll('.scr').forEach(function (s) { so.observe(s); });
  // Booster : un appui le rouvre.
  document.querySelectorAll('video[data-vid-once]').forEach(function (v) {
    v.parentNode.addEventListener('click', function () { v.currentTime = 0; v.play(); });
  });
})();
