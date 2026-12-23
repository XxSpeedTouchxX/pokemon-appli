/* Logo Dropicards en vraie 3D temps réel (haut de page) : le D en verre clair à arêtes argent,
   et la carte à l'éclair en JAUNE Dropicards (#FFD60A), couleur d'origine du logo (retour du 20 déc.).
   Géométrie exacte : contours de assets/img/marque-symbole_contours.json (forme 0 = le D, forme 1 = la carte), profondeur 170.
   D en verre clair (retour du 20 déc. soir). Tourne seulement sur lui-même, sans interaction. Mouvement réduit : immobile. 0 crédit. */
// Chargé à l'approche de l'écran (2026-12-23) : three.js ne ralentit plus le premier affichage.
const go = (host) => start(host).catch(() => host.classList.add('is-off'));
document.querySelectorAll('[data-logo3d]').forEach((host) => {
  if (!('IntersectionObserver' in window)) return go(host);
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); go(host); } }, { rootMargin: '700px 0px' });
  io.observe(host);
});
async function start(host) {
  const THREE = await import('./vendor/three.module.min.js');
  const C = await (await fetch('assets/img/marque-symbole_contours.json')).json();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = C.w, H = C.h, D = 170;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 10, 20000);
  camera.position.set(0, 60, 2900); camera.lookAt(0, 0, 0);

  // environnement : ciel clair en haut, lueur dorée basse (décor « Dernière lumière »), sol sombre
  const pmrem = new THREE.PMREMGenerator(renderer);
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const gx = cv.getContext('2d');
  const grd = gx.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#eef0f2'); grd.addColorStop(.34, '#a4a6a8'); grd.addColorStop(.47, '#d8a52a'); grd.addColorStop(.53, '#2a2112'); grd.addColorStop(1, '#050506');
  gx.fillStyle = grd; gx.fillRect(0, 0, 1024, 512);
  const rg = gx.createRadialGradient(330, 110, 10, 330, 110, 230); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  gx.fillStyle = rg; gx.fillRect(0, 0, 1024, 512);
  const tex = new THREE.CanvasTexture(cv); tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.SRGBColorSpace;
  scene.environment = pmrem.fromEquirectangular(tex).texture;
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-600, 1600, 1200); scene.add(key);
  scene.add(new THREE.AmbientLight(0xffffff, .25));

  // matières : verre fumé (D), jaune Dropicards brillant (carte), arêtes argent
  const back = new THREE.MeshPhysicalMaterial({ color: 0xdfe8ee, roughness: .04, transparent: true, opacity: .32, side: THREE.BackSide, depthWrite: false, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.6 });
  const front = back.clone(); front.side = THREE.FrontSide; front.opacity = .22; front.envMapIntensity = 2.6;
  const jaune = new THREE.MeshPhysicalMaterial({ color: 0xffd60a, emissive: 0xffc400, emissiveIntensity: .35, roughness: .3, metalness: 0, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: .7 });
  const trim = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: .1, envMapIntensity: 2.4 });
  const logo = new THREE.Group();
  const P = (p) => [p[0] - W / 2, -(p[1] - H / 2)];
  const path2 = (pts, S) => { pts.forEach((p, i) => { const [x, y] = P(p); i ? S.lineTo(x, y) : S.moveTo(x, y); }); S.closePath(); return S; };
  const arete = (pts, z) => {
    const path = new THREE.CurvePath();
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) continue;
      const [ax, ay] = P(a), [bx, by] = P(b); path.add(new THREE.LineCurve3(new THREE.Vector3(ax, ay, z), new THREE.Vector3(bx, by, z))); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(path, pts.length, 4.2, 8, true), trim); m.renderOrder = 3; return m;
  };
  // contours allégés (au plus ~700 points par tracé) : géométrie identique à l'œil, calcul rapide au chargement
  const allege = (pts) => { const n = Math.ceil(pts.length / 700); return n <= 1 ? pts : pts.filter((_, i) => i % n === 0); };
  C.shapes = C.shapes.map((s) => ({ outer: allege(s.outer), holes: (s.holes || []).map(allege) }));
  C.shapes.forEach((s, k) => {
    const shape = path2(s.outer, new THREE.Shape());
    (s.holes || []).forEach((h) => shape.holes.push(path2(h, new THREE.Path())));
    const g = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: false, curveSegments: 1 }); g.translate(0, 0, -D / 2);
    if (k === 1) { const m = new THREE.Mesh(g, jaune); logo.add(m); }
    else { const mb = new THREE.Mesh(g, back); mb.renderOrder = 1; logo.add(mb); const mf = new THREE.Mesh(g, front); mf.renderOrder = 2; logo.add(mf); }
    for (const z of [D / 2, -D / 2]) { logo.add(arete(s.outer, z)); (s.holes || []).forEach((h) => logo.add(arete(h, z))); }
  });
  const tilt = new THREE.Group(); tilt.rotation.x = -.12; tilt.add(logo); scene.add(tilt);

  const size = () => { const r = host.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); };
  size(); addEventListener('resize', size);
  // rotation pilotée par le défilement (2026-12-20, porteur) : le logo tourne seulement quand on fait défiler la page
  // (molette, doigt), jamais tout seul ; il s'arrête dès que le défilement s'arrête.
  let visible = true, yaw = -.4, last = performance.now(), drawn = NaN;
  const target = () => -.4 + (reduce ? 0 : scrollY * .0045);   // ~ un tour pour 1 400 px de défilement
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(host);
  host.classList.add('is-on');
  yaw = target();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!visible) return;
    yaw += (target() - yaw) * Math.min(1, dt * 9);
    if (Math.abs(yaw - drawn) < 1e-4) return;
    drawn = yaw;
    logo.rotation.y = yaw;
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
