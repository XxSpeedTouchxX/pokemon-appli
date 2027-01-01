// Demande d'avis (2027-01-01, review.js) : la fenêtre officielle du store (module natif « Avis », imité ici) est demandée
// une fois l'animation du grade Chasseur finie, puis au plus tous les 60 jours (grade suivant, Superbooster) ; rien sur le
// site, ni dans une version de l'app sans le module. « Noter Dropicards » : seulement le store du téléphone.
const { launch, BASE: E2E } = await import('./helpers.mjs');
const browser = await launch(); const res = [], errors = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
const PLUG = 'window.__avis = 0; window.Capacitor = { Plugins: { Avis: { demander: () => { window.__avis++; return Promise.resolve(); } } } };';
const open = async (q, plug, ua) => {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 } }, ua ? { userAgent: ua } : {}));
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
  if (plug) await ctx.addInitScript(PLUG);
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=profile&debug' + q, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pkm && window.__pkm.setState); await page.waitForTimeout(1500);
  return { ctx, page, n: () => page.evaluate(() => window.__avis || 0),
    grade: async (from, to) => { await page.evaluate(([a, b]) => window.__pkm.setState({ gradeUp: { from: a, to: b, n: Date.now() } }), [from, to]); await page.waitForTimeout(600); },
    end: async () => { await page.evaluate(() => window.__pkm.setState({ gradeUp: null })); await page.waitForTimeout(1900); } };
};
const all = async () => {
  const a = await open('&store=ios', true);
  await a.grade(0, 1); await a.page.waitForTimeout(1500);
  ok('rien pendant l’animation du grade', await a.n() === 0);
  await a.end(); ok('Recrue → Chasseur : fenêtre demandée une fois l’animation finie', await a.n() === 1);
  await a.grade(0, 1); await a.end(); ok('jamais deux fois pour Chasseur', await a.n() === 1);
  await a.grade(1, 2); await a.end(); ok('grade suivant avant 60 jours : rien', await a.n() === 1);
  await a.page.evaluate(() => { const v = JSON.parse(localStorage.getItem('pkm-review-v1')); v.at -= 61 * 864e5; localStorage.setItem('pkm-review-v1', JSON.stringify(v)); });
  await a.grade(1, 2); await a.end(); ok('grade suivant après 60 jours : fenêtre demandée', await a.n() === 2);
  const t = await a.page.locator('section[aria-label="Communauté"]').innerText();
  ok('app iPhone : App Store seulement', /App Store/.test(t) && !/Google Play/.test(t));
  await a.ctx.close();
};
const sup = async () => {
  const b = await open('&store=google', true);
  const ph = p => b.page.evaluate(x => window.__pkm.setState({ games: { bPhase: x, bJack: true } }), p);
  await ph('tear'); await b.page.waitForTimeout(200); await ph('reveal'); await b.page.waitForTimeout(3000);
  ok('Superbooster : rien tant que le gain apparaît', await b.n() === 0);
  await b.page.waitForTimeout(2300); ok('Superbooster : fenêtre demandée ensuite', await b.n() === 1);
  await b.grade(0, 1); await b.end(); ok('Chasseur juste après : demandée quand même', await b.n() === 2);
  const t = await b.page.locator('section[aria-label="Communauté"]').innerText();
  ok('app Android : Google Play seulement', /Google Play/.test(t) && !/App Store/.test(t));
  await b.ctx.close();
};
const web = async () => {
  const c = await open('', true); await c.grade(0, 1); await c.end(); ok('site : jamais de fenêtre', await c.n() === 0); await c.ctx.close();
  const d = await open('&store=ios', false); await d.grade(0, 1); await d.end();
  ok('ancienne version de l’app (sans module) : rien, rien de noté', await d.page.evaluate(() => !localStorage.getItem('pkm-review-v1'))); await d.ctx.close();
};
await Promise.all([all(), sup(), web()]);
console.log(res.join('\n')); console.log(errors.length ? 'Erreurs : ' + errors.join(' | ') : 'aucune erreur');
await browser.close(); if (errors.length || res.some(x => x[0] === '✗')) process.exitCode = 1;
