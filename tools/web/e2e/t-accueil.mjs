// Adresse dropicards.fr (2026-12-28, porteur : « lorsque les gens tapent dropicards.fr, qu'ils tombent directement sur la
// page web ») : tout navigateur arrive sur /decouvrir/ ; les apps, l'écran d'accueil et les liens de l'app restent sur l'app.
import { launch, BASE, withFonts } from './helpers.mjs';
const b = await launch();
const ok = (n, c, d) => console.log((c ? '✓ ' : '✗ ') + n + (c || !d ? '' : ' : ' + d));
const path = p => { const u = new URL(p.url()); return u.pathname + u.search + u.hash; };
const open = async (o = {}) => {
  const c = await b.newContext(o.ctx || {}); await withFonts(c);
  if (o.init) await c.addInitScript(o.init);
  const p = await c.newPage();
  if (o.known) { // appareil déjà connu : collection et session enregistrées
    await p.goto(BASE + '/robots.txt');
    await p.evaluate(() => { localStorage.setItem('pkm-collection-v1', '{}'); localStorage.setItem('pkm-cloud-session', '{}'); });
    await p.goto('about:blank');
  }
  return p;
};
const go = async (p, url) => { await p.goto(BASE + url, { waitUntil: 'load' }).catch(() => {}); await p.waitForTimeout(700); return path(p); };
const vit = x => x.startsWith('/decouvrir/');
let p = await open(), r = await go(p, '/');
ok('nouveau visiteur → vitrine', vit(r), r);
p = await open({ known: true }); r = await go(p, '/');
ok('appareil avec collection et compte → vitrine', vit(r), r);
r = await go(p, '/?app=1');
ok('« Version web » (?app=1) → app', r.startsWith('/?app=1'), r);
await p.goto('about:blank'); r = await go(p, '/');
ok('adresse retapée après la version web, même onglet → vitrine', vit(r), r);
for (const u of ['/?parrain=ABC123', '/?premium=merci', '/?pa=merci', '/?connexion=1', '/#marche']) {
  p = await open({ known: true }); r = await go(p, u);
  ok('lien ' + u + ' → app', !vit(r), r);
}
p = await open({ known: true }); await go(p, '/#marche');
await p.evaluate(() => history.replaceState(null, '', '/')); await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(700); r = path(p);
ok('app rechargée sur « / » → app', !vit(r), r);
await p.evaluate(() => { location.href = '/cgu.html'; }); await p.waitForURL(/cgu/); await p.click('a[href="./"]'); await p.waitForTimeout(1000); r = path(p);
ok('retour depuis les CGU → app', !vit(r), r);
p = await open(); await p.goto(BASE + '/cgu.html'); await p.click('a[href="./"]'); await p.waitForTimeout(1000); r = path(p);
ok('CGU lues sans avoir l\'app → vitrine', vit(r), r);
for (const os of ['Android', 'iOS PK/1']) {
  p = await open({ ctx: { userAgent: 'Mozilla/5.0 (Mobile) DropicardsApp/' + os } }); r = await go(p, '/');
  ok('app ' + os + ' → app', r === '/' || (!vit(r)), r);
}
p = await open({ init: () => { Object.defineProperty(navigator, 'standalone', { value: true }); } }); r = await go(p, '/');
ok('app de l\'écran d\'accueil → app', !vit(r), r);
await b.close();
