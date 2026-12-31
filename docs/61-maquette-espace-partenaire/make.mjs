// Maquette « Espace partenaire » (2026-12-31, « go » du porteur) : une seule page, tout en exemple, rien de branché.
// node make.mjs : fabrique espace-partenaire.html (autonome) et les captures.
import { readFileSync, writeFileSync } from 'fs';
import { createRequire } from 'module';
const R = new URL('../../', import.meta.url).pathname, H = new URL('./', import.meta.url).pathname;
const require = createRequire(R + 'tools/web/package.json');
const qrcode = require('qrcode-generator');
const uri = (f, t) => `data:${t};base64,` + readFileSync(R + f).toString('base64');
const q = qrcode(0, 'M'); q.addData('https://dropicards.fr/p/pokepepites'); q.make();
const css = `@font-face{font-family:'Bricolage Grotesque';font-weight:200 800;font-stretch:75% 100%;src:url(${uri('web/decouvrir/assets/fonts/bricolage-grotesque-latin-standard-normal.woff2', 'font/woff2')}) format('woff2')}
@font-face{font-family:Archivo;font-weight:100 900;font-stretch:62% 125%;src:url(${uri('web/decouvrir/assets/fonts/archivo-normal-latin.woff2', 'font/woff2')}) format('woff2')}
` + readFileSync(H + 'style.css', 'utf8');
const html = readFileSync(H + 'page.html', 'utf8')
  .replace('/*CSS*/', () => css)
  .replaceAll('%LOGO%', uri('web/decouvrir/assets/img/dropicards-header.png', 'image/png'))
  .replaceAll('%PEP%', uri('web/img/partners/pokepepites-logo.webp', 'image/webp'))
  .replace('%QR%', () => q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }));
writeFileSync(H + 'espace-partenaire.html', html);
const { chromium } = require('playwright');
const b = await chromium.launch(), errs = [];
const shot = async (n, w, h, go) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  p.on('pageerror', e => errs.push(n + ' ' + e.message));
  await p.goto('file://' + H + 'espace-partenaire.html#' + go); await p.waitForTimeout(400);
  const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (o > 0) errs.push(`${n} déborde de ${o} px`);
  await p.addStyleTag({ content: 'nav{position:static!important;margin-top:24px}body{padding-bottom:0!important}' });
  await p.screenshot({ path: H + n + '.png', fullPage: true }); await p.close();
};
await Promise.all([['1-connexion', 'login'], ['2-resultats', 'res'], ['3-gains', 'gains'], ['4-partager', 'lien'], ['5-admin', 'admin'], ['6-inscription', 'code']]
  .map(([n, g]) => shot(n, 390, 844, g)).concat([shot('petit-320', 320, 640, 'gains'), shot('ordinateur', 1200, 800, 'res')]));
// Les boutons marchent : périodes, tri par barre, versement noté payé.
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
await p.goto('file://' + H + 'espace-partenaire.html#res');
const t = s => p.textContent(s), ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) errs.push(m); };
await p.click('[data-p="7"]'); ok((await t('#k-ins')) === '81', '7 jours : 81 inscriptions');
await p.click('[data-p="30"]'); ok((await t('#k-ins')) === '318', '30 jours : 318 inscriptions');
await p.locator('#bars button').nth(5).click(); ok(/inscription/.test(await t('#tip')), 'jour touché : ' + await t('#tip'));
await p.goto('file://' + H + 'espace-partenaire.html#admin'); await p.reload();
await p.click('.pay'); ok(/Payé/.test(await t('.pay')), 'versement noté payé');
ok(errs.length === 0, 'aucune erreur' + (errs.length ? ' : ' + errs.join(' ; ') : ''));
await b.close();
