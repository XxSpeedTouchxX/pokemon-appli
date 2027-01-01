// Tailles dans l'arbre du Pokédex (2026-12-31, porteur : « la taille entre Miaouss et Persian est énorme ») : pour les
// 171 Pokémon, chaque évolution paraît 1,32 à 1,45 fois plus grande que la forme d'avant, chaque méga-évolution 1,15 à
// 1,28 fois (Dracaufeu : presque la taille de ses Méga) ; socles à égale distance (taille perçue : vg et vp de dex.json) ; écrans de 390 et 320 px, dessins animés ou fixes ; rien ne se touche.
import { readFileSync } from 'node:fs';
import { launch, BASE as E2E, ROOT } from './helpers.mjs';
const dex = JSON.parse(readFileSync(ROOT + 'tools/sprites/dex.json', 'utf8')).dex, by = Object.fromEntries(dex.map(e => [e.n, e]));
const res = [], ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l), errors = [];
const browser = await launch();
const roots = [...new Set(dex.map(e => e.fam))].map(f => dex.filter(e => e.fam === f && !(e.from && by[e.from]))[0].n);
await Promise.all([[390, false], [320, false], [390, true]].map(async ([W, still]) => {
  const page = await (await browser.newContext({ viewport: { width: W, height: 844 }, reducedMotion: still ? 'reduce' : 'no-preference' })).newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
  await page.goto(E2E + '/?today=2026-10-31&debug&start=market', { waitUntil: 'load' }); await page.waitForTimeout(2500);
  await page.evaluate(() => { window.__pkm.paChoose('bulbi', true); window.__pkm.setState({ gameTab: 'dex' }); }); await page.waitForTimeout(600);
  const look = {}, uneq = [], px = {}; let gap = 1e9;
  for (const n of roots) {
    await page.evaluate(n => window.__pkm.setState({ dexSel: n }), n); await page.waitForTimeout(80);
    const r = await page.evaluate(([n, still]) => ({ h: [...document.querySelectorAll('div[aria-label="Route d’évolution"] button img')].map(i => [+/pokemon\/(\d+)\./.exec(i.src)[1], parseFloat(i.style.height)]),
      xs: [...new Set([...document.querySelectorAll('div[aria-label="Route d’évolution"] button .pkm-dex-ped')].map(p => { const b = p.getBoundingClientRect(); return Math.round((b.left + b.width / 2) * 2) / 2; }))].sort((a, b) => a - b),
      gap: Math.min(1e9, ...window.__pkm.dexRouteGaps(n, still).map(g => g.gap)) }), [n, still]);
    r.h.forEach(([k, h]) => { const e = by[k]; look[k] = still ? h * (e.box[3] - e.box[1]) / 96 * e.vp : h * e.vg; });
    gap = Math.min(gap, r.gap); r.h.forEach(([k, h]) => { px[k] = h; });
    const st = r.xs.slice(1).map((x, i) => x - r.xs[i]).filter(d => d > 3); if (st.length && Math.max(...st) - Math.min(...st) > 2) uneq.push(by[n].name + ' ' + st.join('/'));
  }
  const where = W + ' px' + (still ? ', images fixes' : ''), evo = dex.filter(e => e.from && by[e.from]);
  ok(where + ' : ' + Object.keys(look).length + ' Pokémon affichés', Object.keys(look).length === dex.length);
  const bad = evo.filter(e => ![6, 10034, 10035].includes(e.n)).map(e => [e, look[e.n] / look[e.from]]).filter(([e, q]) => !(q >= (e.mega ? 1.1 : 1.27) && q <= (e.mega ? 1.33 : 1.5)));
  ok(where + ' : ' + evo.length + ' évolutions bien proportionnées' + bad.map(([e, q]) => ' — ' + e.name + ' ×' + q.toFixed(2)).join(''), !bad.length);
  ok(where + ' : Persian ×' + (look[53] / look[52]).toFixed(2) + ' de Miaouss (3,2 avant)', look[53] / look[52] < 1.5);
  ok(where + ' : évolutions à égale distance' + (uneq.length ? ' — ' + uneq.join(', ') : ''), !uneq.length);
  ok(where + ' : Dracaufeu ' + px[6] + ' px, Méga X ' + px[10034] + ', Méga Y ' + px[10035] + ' ; presque la même taille perçue', [10034, 10035].every(k => look[k] / look[6] > 1 && look[k] / look[6] < 1.1) && look[6] / look[5] < 1.6);
  ok(where + ' : aucun Pokémon n’en touche un autre (' + gap + ' px au moins)', gap >= 5);
}));
ok('aucune erreur JS', !errors.length);
console.log(res.join('\n')); if (errors.length) console.log(errors);
await browser.close(); process.exitCode = res.some(r => r[0] === '✗') ? 1 : 0;
