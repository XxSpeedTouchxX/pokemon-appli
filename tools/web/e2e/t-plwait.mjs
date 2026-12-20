// 50 PL de bienvenue d'un filleul (2026-12-20, porteur) : l'animation attend la fin de tout le didacticiel de départ
// (création du compte, remerciement du starter, visite), au lieu de s'afficher juste après le choix du compagnon.
import { launch, BASE } from './helpers.mjs';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
const page = await ctx.newPage();
await page.goto(BASE + '/?debug', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pkm && window.__pkm.plCelebrate, null, { timeout: 15000 });
const fx = async () => (await page.locator('.pkm-plfx').count()) + (/50 PL/.test(String(await page.evaluate(() => window.__pkm.st().toast))) ? 10 : 0);
const W = [{ kind: 'welcome_ref', ref: '', pl: 50, note: 'Bienvenue, parrainé par Sacha' }];
// Entre la création du compte et la visite : didacticiel pas encore fait (« ask »), remerciement du starter à l'écran.
await page.evaluate(() => window.__pkm.setState({ onb: 0, tuto: 'ask', tutoStep: -2 }));
await page.evaluate(() => { const d = document.createElement('div'); d.className = 'pkm-ty'; d.id = 'ty-test'; document.body.appendChild(d); });
await page.evaluate(w => window.__pkm.plCelebrate(w), W); await page.waitForTimeout(2500);
ok('remerciement du starter à l’écran : pas encore de +50 PL', (await fx()) === 0);
await page.evaluate(() => document.getElementById('ty-test').remove());
await page.waitForTimeout(2500);
ok('didacticiel pas encore fait (« ask ») : pas encore de +50 PL', (await fx()) === 0);
await page.evaluate(() => window.__pkm.setState({ tutoStep: 3 })); await page.waitForTimeout(2500);
ok('pendant la visite du didacticiel : pas encore de +50 PL', (await fx()) === 0);
await page.evaluate(() => { window.__seen = 0; new MutationObserver(() => { if (document.querySelector('.pkm-plfx')) window.__seen++; }).observe(document.body, { childList: true }); window.__pkm.setState({ tuto: 'done', tutoStep: -2 }); });
await page.waitForFunction(() => window.__seen > 0, null, { timeout: 6000 }).catch(() => {});
ok('didacticiel terminé : animation « +50 PL » et message', (await page.evaluate(() => window.__seen)) > 0 && /\+50 PL · bienvenue, tu es parrainé par Sacha/.test(String(await page.evaluate(() => window.__pkm.st().toast))));
await browser.close();
console.log(res.join('\n'));
console.log('ok=' + res.filter(x => x.startsWith('✓')).length + ' ko=' + res.filter(x => x.startsWith('✗')).length);
if (res.some(x => x.startsWith('✗'))) process.exit(1);
