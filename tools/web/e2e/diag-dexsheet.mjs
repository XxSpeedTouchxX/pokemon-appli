// Planche de contrôle : l'arbre de chaque famille à plusieurs formes (sortie : e2e/out/dexsheet-1..3.png).
import { readFileSync } from 'node:fs';
import { launch, BASE as E2E, ROOT, shot } from './helpers.mjs';
const dex = JSON.parse(readFileSync(ROOT + 'tools/sprites/dex.json', 'utf8')).dex;
const fams = [...new Set(dex.filter(e => e.from).map(e => e.fam))];
const browser = await launch();
const part = async k => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
  await page.goto(E2E + '/?today=2026-10-31&debug&start=market', { waitUntil: 'load' }); await page.waitForTimeout(2500);
  await page.evaluate(ids => { window.__pkm.paChoose('bulbi', true); window.__pkm.setState({ gameTab: 'dex', pkOwn: ids, megas: ids.filter(n => n > 10000) }); }, dex.map(e => e.n)); await page.waitForTimeout(600);
  const pics = [], loc = page.locator('div[aria-label="Route d’évolution"]');
  for (const f of fams.filter((_, i) => i % 3 === k)) {
    await page.evaluate(n => window.__pkm.setState({ dexSel: n }), dex.filter(e => e.fam === f && !e.mega)[0].n); await page.waitForTimeout(300);
    pics.push((await loc.screenshot()).toString('base64'));
  }
  const p2 = await browser.newPage({ viewport: { width: 1480, height: 900 } });
  await p2.setContent('<body style="margin:0;background:#111;columns:4;column-gap:6px">' + pics.map(b => '<img style="width:100%;display:block;break-inside:avoid;margin-bottom:6px" src="data:image/png;base64,' + b + '">').join(''));
  await p2.waitForTimeout(400); await p2.screenshot({ path: shot('dexsheet-' + (k + 1) + '.png'), fullPage: true });
};
await Promise.all([0, 1, 2].map(part)); await browser.close();
