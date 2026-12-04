// « Information sur les grades » (2026-12-04, porteur : « je suis Collectionneur et il y a marqué "Collectionneur en
// cours 14 %" ») : le grade actuel et les grades d'avant sont « Atteint », le suivant « En cours · N % », les autres
// « À venir ». Et la fenêtre « Accès verrouillé » de la pré-gradation : phrases claires, jamais de « : » en début de ligne.
process.env.E2E_GRADE = '3';
const { launch, BASE: E2E } = await import('./helpers.mjs');
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?start=home&debug', { waitUntil: 'load' }); await page.waitForTimeout(1500);
const cur = await page.evaluate(() => window.__pkm.tierOf());
ok('grade de l’essai : ' + cur.cur.name, cur.i === 2);
const lad = await page.evaluate(() => window.__pkm.renderVals().tr.ladder.map(l => [l.name, l.state]));
const st = n => (lad.find(l => l[0] === n) || [])[1] || '';
ok('Recrue et Chasseur : « Atteint »', st('Recrue') === 'Atteint' && st('Chasseur') === 'Atteint');
ok('Collectionneur (grade actuel) : « Atteint » (' + st('Collectionneur') + ')', st('Collectionneur') === 'Atteint');
ok('Dresseur Pokémon (suivant) : « En cours · N % » (' + st('Dresseur Pokémon') + ')', /^En cours · \d+ %$/.test(st('Dresseur Pokémon')));
ok('grades au-dessus : « À venir »', lad.filter(l => l[1] === 'À venir').length === lad.length - 4);
await page.evaluate(() => window.__pkm.push('tiers')); await page.waitForTimeout(800);
const txt = await page.locator('main').innerText().catch(() => '');
ok('écran « Information sur les grades » : 3 « Atteint » et 1 « En cours »', (txt.match(/Atteint/g) || []).length === 3 && (txt.match(/En cours/g) || []).length === 1);
// Couleurs (2026-12-04, porteur) : « En cours · N % » en jaune orangé, « Atteint » en vert.
const cols = await page.evaluate(() => { const f = re => { const e = [...document.querySelectorAll('main *')].find(x => x.childElementCount === 0 && re.test(x.textContent.trim())); return e ? getComputedStyle(e).color : ''; }; return { cur: f(/^En cours · \d+ %$/), done: f(/^Atteint$/) }; });
ok('« En cours » en jaune orangé (' + cols.cur + '), « Atteint » en vert (' + cols.done + ')', cols.cur === 'rgb(245, 177, 76)' && cols.done === 'rgb(61, 220, 132)');

// Pré-gradation verrouillée (sans DropiPass) : texte en phrases, pas de « : » en début de ligne.
await page.evaluate(() => window.__pkm.pgOpen()); await page.waitForTimeout(900);
const lockTxt = await page.evaluate(() => window.__pkm.renderVals().lockw.text);
ok('pré-gradation verrouillée : « réservée au DropiPass. Elle analyse… »', /réservée au DropiPass\. Elle analyse le centrage/.test(lockTxt));
const startsColon = await page.evaluate(() => {
  const w = document.querySelector('.pkm-lockw') || document.body, out = [];
  w.querySelectorAll('p, span, b').forEach(el => {
    const r = document.createRange(); r.selectNodeContents(el);
    const rects = [...r.getClientRects()]; if (rects.length < 2) return;
    const t = el.textContent; for (let i = 0; i < t.length; i++) if (/[:;!?»]/.test(t[i])) {
      const rr = document.createRange(); rr.setStart(el.firstChild || el, 0); // approximation : le signe suit toujours un espace insécable
    }
    if (/ [:;!?»]/.test(t)) out.push(t.slice(0, 60));
  });
  return out;
});
ok('aucun « : ; ! ? » précédé d’un espace sécable dans la fenêtre (' + startsColon.length + ')', startsColon.length === 0);
ok('aucune erreur JavaScript (' + errors.length + ')', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log(errors.join('\n'));
await browser.close();
process.exit(res.some(r => r.startsWith('✗')) ? 1 : 0);
