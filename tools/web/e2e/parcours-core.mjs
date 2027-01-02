// Visite de tous les écrans de l'app (2027-01-02, point J6 : « essaye sur Safari »). Partagée par t-parcours.mjs
// (Playwright : Chromium, ou le moteur de Safari avec E2E_ENGINE=webkit) et ios-safari.mjs (vrai Safari du simulateur
// d'iPhone, workflow « Tests Safari »). Chaque étape : un nom et le code joué dans la page, avec « A » = l'app (?debug).
const base = "screen: 'home', stack: [], onb: 0, tuto: 'done', tutoStep: -2, ligueTuto: 'done', fiId: null, points: '', premOpen: false, paStore: false, legal: '', admSheet: false, ntOpen: false, sfOpen: false, toast: null, gradeUp: null, paClaim: false, zoom: null, sheet: null, shopLock: null";
export const STEPS = [
  ['accueil', "A.tab('home')"],
  ['toutes-les-series', "A.tab('collection')"],
  ['recherche-carte', "A.tab('collection')", 'dracaufeu'],
  ['extension', "location.hash = ''; A.push('set', { setId: 'sv08' })"],
  ['fiche-carte', "A.fiOpen('sv08-238')"],
  ['coin-ligue', "A.setState({ screen: 'coin', coinTab: 'ligue' })"],
  ['coin-parrainage', "A.setState({ screen: 'coin', coinTab: 'par' })"],
  ['coin-calendrier', "A.setState({ screen: 'coin', coinTab: 'cal' })"],
  ['jeux', "A.setState({ gameTab: 'pk' }); A.tab('market')"],
  ['pokedex', "A.setState({ gameTab: 'dex' }); A.tab('market')"],
  ['pk-shop', "A.tab('pkshop')"],
  ['dropipass', "A.premOpen()"],
  ['mes-points', "A.ptsOpen('pk')"],
  ['profil', "A.push('profile')"],
  ['avatar', "A.push('avatar')"],
  ['grades', "A.push('tiers')"],
  ['reglages', "A.push('settings')"],
  ['confidentialite', "A.legalOpen('privacy')"],
  ['radar', "A.push('radar')"],
  ['boutiques', "A.push('territory')"],
  ['scelle', "A.push('sealed')"],
  ['sorties', "A.push('releases')"],
  ['pre-gradation', "A.pgOpen()"],
  ['scan', "A.openScan ? A.openScan() : A.push('scan')"]
];
export const RESET = `A.setState({ ${base} })`;
// Relevé d'un écran. Tout ce qui est rendu : des nombres et des textes courts, pour passer par WebDriver aussi.
export const CHECK = `(() => {
  const W = window.innerWidth, H = window.innerHeight, vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 1 && r.height > 1 && c.visibility !== 'hidden' && c.opacity !== '0'; };
  const text = (document.querySelector('#app') || document.body).innerText.replace(/\\s+/g, ' ').trim();
  const over = []; // texte ou bouton qui sort de l'écran par la droite sans être dans une zone qui défile sur le côté
  document.querySelectorAll('#app button, #app h1, #app h2, #app h3, #app p, #app input').forEach(e => {
    if (!vis(e)) return; const r = e.getBoundingClientRect(); if (r.right <= W + 1.5 && r.left >= -1.5) return; if (r.left >= W || r.right <= 0) return;
    for (let p = e.parentElement; p; p = p.parentElement) { const c = getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(c.overflowX) && p.getBoundingClientRect().right <= W + 1.5) return; }
    over.push((e.getAttribute('aria-label') || e.innerText || e.tagName).slice(0, 40)); });
  // La plus grande zone qui défile : bouge-t-elle vraiment ?
  let best = null, area = 0;
  document.querySelectorAll('#app *').forEach(e => { if (e.scrollHeight <= e.clientHeight + 20 || !/auto|scroll/.test(getComputedStyle(e).overflowY)) return; const r = e.getBoundingClientRect(), a = Math.max(0, Math.min(r.right, W) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, H) - Math.max(r.top, 0)); if (a > area) { area = a; best = e; } });
  let scroll = 'aucune'; if (best) { const t = best.scrollTop; best.scrollTop = t + 60; scroll = best.scrollTop > t || t > 0 ? 'oui' : 'bloquee'; best.scrollTop = t; }
  const nav = document.querySelector('#app nav button[aria-label="Accueil"]'), nr = nav && vis(nav) ? nav.getBoundingClientRect() : null;
  const broken = [...document.images].filter(i => vis(i) && i.complete && !i.naturalWidth && i.getAttribute('src') && i.src.indexOf(location.origin) === 0).map(i => i.src.replace(location.origin, '').slice(0, 80));
  return { screen: (window.__pkm.st() || {}).screen, W, H, chars: text.length, hscroll: document.documentElement.scrollWidth > W + 1, over: over.slice(0, 6), scroll, nav: nr ? Math.round(H - nr.bottom) : null, broken: broken.slice(0, 6) };
})()`;
// Ce qui ne va pas dans un relevé.
export const faults = r => [r.chars < 20 && 'écran vide', r.hscroll && 'la page défile sur le côté', r.over.length && 'dépasse : ' + r.over.join(' / '), r.scroll === 'bloquee' && 'défilement bloqué', r.nav !== null && r.nav < 0 && 'barre du bas coupée de ' + -r.nav + ' px', r.broken.length && 'images cassées : ' + r.broken.join(' ')].filter(Boolean);
