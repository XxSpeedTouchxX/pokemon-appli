// Visite de tous les écrans à la taille d'un iPhone (parcours-core.mjs, 2027-01-02, point J6). E2E_ENGINE=webkit : moteur
// de Safari, avec le nom de navigateur de l'iPhone (l'app y prend ses réglages iPhone).
process.env.E2E_PASS = '1'; // DropiPass : pré-gradation et calendrier ouverts
import { devices } from 'playwright-core';
const { launch, BASE, WEBKIT, shot } = await import('./helpers.mjs');
import { STEPS, RESET, CHECK, faults } from './parcours-core.mjs';
const browser = await launch(), res = [], errors = [];
const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
await Promise.all([['iPhone 15', devices['iPhone 15']], ['petit iPhone', devices['iPhone SE']]].map(async ([label, dev]) => {
  const { defaultBrowserType, ...o } = dev; void defaultBrowserType;
  const ctx = await browser.newContext({ ...o, deviceScaleFactor: 2 });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
  const page = await ctx.newPage(); let at = 'démarrage';
  page.on('pageerror', e => errors.push(label + ' · ' + at + ' : ' + e.message));
  await page.goto(BASE + '/?start=home&debug', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pkm && document.querySelector('#app nav'), null, { timeout: 20000 });
  for (const [name, js, type] of STEPS) {
    at = name;
    try {
      await page.evaluate(`(() => { const A = window.__pkm; ${RESET}; })()`); await page.waitForTimeout(350);
      await page.evaluate(`(() => { const A = window.__pkm; ${js}; })()`); await page.waitForTimeout(1300);
      if (type) { await page.locator('#app input[type=search], #app input[type=text]').first().fill(type); await page.waitForTimeout(900); }
      const r = await page.evaluate(CHECK), f = faults(r);
      ok(label + ' · ' + name + (f.length ? ' : ' + f.join(' ; ') : ''), !f.length);
      await page.screenshot({ path: shot('parcours-' + (WEBKIT ? 'safari-' : '') + o.viewport.width + '-' + name + '.png') });
    } catch (e) { ok(label + ' · ' + name + ' interrompu : ' + e.message.split('\n')[0], false); }
  }
  await ctx.close();
}));
ok('aucune erreur JavaScript ' + [...new Set(errors)].join(' | '), !errors.length);
console.log(res.join('\n')); await browser.close();
process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
