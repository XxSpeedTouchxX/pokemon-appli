// Aide commune des tests navigateur (tools/web/e2e) : navigateur, adresse de la démo, réseau coupé vers l'extérieur.
// CHROMIUM : chemin d'un Chromium déjà installé (sinon celui de « npx playwright-core install chromium ») ;
// E2E_BASE : adresse de la démo servie (run.mjs la sert sur un port libre).
import { chromium, webkit } from 'playwright-core';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const BASE = (process.env.E2E_BASE || 'http://localhost:8765').replace(/\/$/, '');
export const OUT = fileURLToPath(new URL('./out/', import.meta.url));
mkdirSync(OUT, { recursive: true });
export const shot = name => OUT + name;
// Grades (2026-10-28) : les avantages sont appliqués (scans par jour, délais des jeux, PK shop, Radar). Par défaut, les
// tests jouent au grade maximal (clé « pkm-grade-force » = 6), comme avant ; E2E_GRADE=0 garde le vrai grade
// (t-grades.mjs le règle lui-même).
export const WEBKIT = process.env.E2E_ENGINE === 'webkit';
const NO_WEBKIT = /camera|microphone|clipboard/;
export const launch = async (opts = {}) => {
  // E2E_ENGINE=webkit (2027-01-02, point J6) : mêmes suites sur le moteur de Safari. Ses options de lancement (fausse
  // caméra) et trois autorisations (caméra, presse-papiers) n'existent que dans Chromium : retirées.
  const b = WEBKIT ? await webkit.launch({ headless: opts.headless }) : await chromium.launch(Object.assign({}, opts, process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}));
  const grade = process.env.E2E_GRADE === undefined ? '6' : process.env.E2E_GRADE, newContext = b.newContext.bind(b);
  b.newContext = async (o) => {
    if (WEBKIT && o && o.permissions) o = Object.assign({}, o, { permissions: o.permissions.filter(x => !NO_WEBKIT.test(x)) });
    const c = await newContext(o);
    if (WEBKIT) { const g = c.grantPermissions.bind(c); c.grantPermissions = (l, x) => { const k = l.filter(y => !NO_WEBKIT.test(y)); return k.length ? g(k, x) : Promise.resolve(); }; }
    if (grade !== '0') await c.addInitScript(g => { try { if (localStorage.getItem('pkm-grade-force') === null) localStorage.setItem('pkm-grade-force', g); } catch (e) { /* stockage indisponible */ } }, grade);
    if (process.env.E2E_PASS === '1') await c.addInitScript(() => { try { localStorage.setItem('pkm-premium-force', '1'); } catch (e) { /* stockage indisponible */ } }); // DropiPass : Radar et vitrine (2026-12-23)
    if (process.env.E2E_VIT === '1') await c.addInitScript(() => { try { localStorage.setItem('pkm-vitrine-on', '1'); } catch (e) { /* stockage indisponible */ } }); // « Ma vitrine » mise de côté (2026-12-30) : rouverte pour ses tests
    return c;
  };
  b.newPage = async (o) => (await b.newContext(o)).newPage();
  return b;
};
// Polices : servies avec la démo (web/fonts). Cartes du Radar, CDN TCGdex et pokemontcg.io coupés : résultats
// identiques partout (le bac à sable n'y a pas accès, la CI si).
export const withFonts = async ctx => { await ctx.route(/openfreemap|tcgdex|pokemontcg|fonts\.googleapis|fonts\.gstatic/, r => r.abort()); };
// Les 5 cartes de démo reprises de TCGdex, servies depuis leurs copies locales (captures fidèles).
const DEMO = { 'sv08/238': 'card-pikachu-ex', 'me02.5/272': 'card-mega-meganium-ex', 'sm9/162': 'card-pikachu-zekrom-gx', 'me02.5/288': 'card-favianos-ex', '30th/155': 'card-jirachi-ex' };
export const withDemoCards = async ctx => {
  await ctx.route(/assets\.tcgdex\.net/, r => {
    const m = r.request().url().match(/\/(sv08\/238|me02\.5\/272|sm9\/162|me02\.5\/288|30th\/155)\//);
    if (!m) return r.abort();
    r.fulfill({ contentType: 'image/webp', body: readFileSync(ROOT + 'web/img/' + DEMO[m[1]] + '.webp') });
  });
};
// PK : les trois compagnons payants débloqués (Kyogre, Groudon, Rayquaza).
export const unlockPaid = async page => {
  await page.evaluate(() => { const k = 'pkm-collection-v1', d = JSON.parse(localStorage.getItem(k)); d.pkOwn = [382, 383, 384]; localStorage.setItem(k, JSON.stringify(d)); });
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500);
};
