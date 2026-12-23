import { launch, BASE as E2E, shot } from './helpers.mjs';
// Radar de l'accueil simplifié (2026-10-11, demande du porteur) : bandeau vert comme « Radar des boutiques » de
// Territoire ; sans position, il l'active ; avec position, nombre de boutiques à 5 km, les 3 plus proches (nom, ville,
// distance, indice) qui ouvrent leur fiche ; le bandeau ouvre le Radar plein écran ; aucun badge partenaire.
import { withFont } from './hero.mjs';
const BASE = E2E + '/?today=2026-10-04';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const SEC = 'section[aria-label="Boutiques près de toi"]';
const mk = async (opts = {}) => {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }, opts)); await withFont(ctx);
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  return page;
};
// 1. Sans position.
let page = await mk();
await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(2000);
const main = page.locator(SEC + ' button[aria-label="Radar des boutiques : activer ma position"]');
ok('sans position : bandeau « activer ma position »', (await main.count()) === 1);
ok('mention de confidentialité', /ni enregistrée ni envoyée/.test(await page.locator(SEC).innerText()));
await page.locator(SEC).scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('homeradar-1-sans-position.png') });
// 1 bis. En descendant jusqu'au radar (2026-10-25, porteur) : la position est demandée sans appui, les repères apparaissent.
page = await mk();
await page.addInitScript(() => {
  window.__geoAsks = 0;
  Object.defineProperty(navigator, 'permissions', { value: { query: () => Promise.resolve({ state: 'prompt' }) } });
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: ok => { window.__geoAsks++; setTimeout(() => ok({ coords: { latitude: 48.8566, longitude: 2.3522 } }), 50); } } });
});
await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(1500);
ok('pas de demande de position avant d’arriver au radar', (await page.evaluate(() => window.__geoAsks)) === 0);
await page.locator(SEC).scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
await page.waitForSelector(SEC + ' .pkm-hr-pin', { timeout: 15000 }).catch(() => {});
ok('arrivé au radar : position demandée sans appui (' + await page.evaluate(() => window.__geoAsks) + ' fois), repères affichés (' + await page.locator(SEC + ' .pkm-hr-pin').count() + ')',
  (await page.evaluate(() => window.__geoAsks)) === 1 && (await page.locator(SEC + ' .pkm-hr-pin').count()) > 0);
await page.screenshot({ path: shot('homeradar-1b-auto.png') });
// 2. Position accordée (Paris), avec le DropiPass (seul moyen d'ouvrir le Radar depuis le 2026-12-23).
page = await mk({ geolocation: { latitude: 48.8566, longitude: 2.3522 }, permissions: ['geolocation'] });
await page.addInitScript(() => { try { localStorage.setItem('pkm-premium-force', '1'); } catch (e) { /* rien */ } });
await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(2000);
await page.locator(SEC + ' button[aria-label^="Radar des boutiques"]').click().catch(() => {});
await page.waitForSelector(SEC + ' button[aria-label="Ouvrir le Radar des boutiques"]', { timeout: 15000 }).catch(() => {});
await page.waitForTimeout(1500);
const txt = await page.locator(SEC).innerText();
ok('avec position : « N boutiques à moins de 20 km »', /\d+ boutiques? à moins de 20 km/.test(txt));
// Liste des 3 boutiques (2026-12-05, porteur) : fermée par défaut, sortie par la petite flèche dans l'encadré du radar,
// lignes d'information seulement (aucun lien), réservée au grade qui ouvre le Radar ou au DropiPass.
const fold = page.locator(SEC + ' button.pkm-hr-fold');
const rows = page.locator(SEC + ' [role="listitem"]');
const shown = () => page.locator(SEC + ' .pkm-fold-hr').getAttribute('aria-hidden');
ok('flèche dans l’encadré du radar, liste fermée au départ', (await fold.count()) === 1 && (await fold.getAttribute('aria-expanded')) === 'false' && (await shown()) === 'true');
{
  const fb = await fold.boundingBox(), mb = await page.locator(SEC + ' button[aria-label="Ouvrir le Radar des boutiques"]').boundingBox();
  ok('flèche posée dans l’encadré (en bas à droite)', fb.x + fb.width <= mb.x + mb.width && fb.y + fb.height <= mb.y + mb.height && fb.x > mb.x + mb.width / 2);
}
await fold.click(); await page.waitForTimeout(500);
ok('un appui sur la flèche sort les boutiques', (await fold.getAttribute('aria-expanded')) === 'true' && (await shown()) === 'false');
ok('3 boutiques les plus proches : ' + await rows.count(), (await rows.count()) === 3);
ok('logo ou pictogramme en face de chaque boutique', (await rows.evaluateAll(l => l.filter(b => b.querySelector('span[aria-hidden="true"] img, span[aria-hidden="true"] svg')).length)) === 3);
ok('ligne : nom, ville, distance, indice en %', /chance estimée \d+ %/.test(await rows.first().getAttribute('aria-label')) && /\d+\s?%/.test(await rows.first().innerText()));
ok('aucun badge partenaire', !/[Pp]artenaire/.test(await page.locator(SEC).innerText()));
ok('les 3 boutiques ne sont pas cliquables (aucun bouton ni lien)', (await page.locator(SEC + ' .pkm-hr-near button, ' + SEC + ' .pkm-hr-near a').count()) === 0);
await page.locator(SEC).scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('homeradar-2-proches.png') });
await rows.first().click(); await page.waitForTimeout(500);
ok('un appui sur une boutique n’ouvre rien', (await page.locator(SEC).count()) === 1 && (await page.locator('a:has-text("Itinéraire"), button:has-text("Itinéraire")').count()) === 0);
await fold.click(); await page.waitForTimeout(500);
ok('nouvel appui sur la flèche : la liste rentre', (await shown()) === 'true');
await page.click(SEC + ' button[aria-label="Ouvrir le Radar des boutiques"]'); await page.waitForTimeout(1600);
ok('le bandeau ouvre le Radar plein écran', (await page.locator('[aria-label*="Radar"]').count()) > 0 && (await page.locator(SEC).count()) === 0);
// Sans DropiPass, même au grade Grand maître : ni flèche ni liste.
page = await mk({ geolocation: { latitude: 48.8566, longitude: 2.3522 }, permissions: ['geolocation'] });
await page.addInitScript(() => { try { localStorage.setItem('pkm-grade-force', '6'); } catch (e) { /* rien */ } });
await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(2000);
await page.locator(SEC + ' button[aria-label^="Radar des boutiques"]').click().catch(() => {});
await page.waitForSelector(SEC + ' button[aria-label="Ouvrir le Radar des boutiques"]', { timeout: 15000 }).catch(() => {});
await page.waitForTimeout(1200);
ok('Grand maître sans DropiPass : badge « Réservé au DropiPass », ni flèche ni liste (' + await page.locator(SEC + ' [role="listitem"]').count() + ')',
  /Réservé au DropiPass/.test(await page.locator(SEC).innerText()) && (await page.locator(SEC + ' button.pkm-hr-fold').count()) === 0 && (await page.locator(SEC + ' [role="listitem"]').count()) === 0);
await page.locator(SEC).scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('homeradar-3-verrou.png') });
ok('aucune erreur JS', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log('Erreurs :', errors);
await browser.close();
