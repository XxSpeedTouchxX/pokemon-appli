// Fiche d'une carte (2026-10-31, porteur, d'après sa photo et sa vidéo) :
// - « Historique du prix » : archive quotidienne Dropicards de la cote (web/data/hist), valeur, variation sur la période,
//   axe des montants, dates, ligne pointillée du prix d'achat, périodes 1S, 1M, COMPLET (COMPLET, l'ancien « MAX », par défaut avec le DropiPass, réservé au DropiPass depuis le 2026-11-15 ; « 3M », puis « 6M » et « 1A » retirés le 2026-11-13) ;
//   repli sur les moyennes Cardmarket si l'archive manque ;
// - « Prix gradés » (cartes cotées 5 € et plus, 2026-11-01) : logos PCA, CCC, PSA ; notes 10 à 6 en nuances (10 or, 9,5 vert très foncé … 6 jaune-orangé), sans
//   9,5 chez PSA, 10 Black Label et 10 Gold Label chez CCC (2026-11-01) ; estimations signalées ; jamais pour le scellé ;
// - changement de période : la courbe glisse de l'ancienne forme à la nouvelle (2026-11-01).
import { launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const N = t => String(t).replace(/\s+/g, ' ').replace(/[  ]/g, ' ').trim();
const ID = 'sv03.5-199', SEALED = 'sp-30th-celebration-booster-bundle';
// Historique complet réservé au DropiPass (2026-11-15, porteur) : les essais de la courbe se font avec le DropiPass
// (prem), le dernier bloc vérifie la bulle « COMPLET » verrouillée sans abonnement.
const open = async (w, h, route, prem = true) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  if (prem) await ctx.addInitScript(() => { try { localStorage.setItem('pkm-premium-force', '1'); } catch (e) { /* rien */ } });
  await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
  if (route) await ctx.route(route, r => r.abort());
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?today=2026-10-31&debug', { waitUntil: 'load' }); await page.waitForTimeout(2000);
  await page.evaluate(() => window.__pkm.resetCollection('demo')); await page.waitForTimeout(800);
  // Dracaufeu-ex 199/165 (151), acheté 375 € le 5 octobre.
  await page.evaluate(id => { const s = window.__pkm.st(); window.__pkm.setState({ extra: (s.extra || []).concat([id]), purchases: (s.purchases || []).concat([{ id: 'e2e-h', date: '2026-10-05', lines: [{ pid: id, qty: 1, lang: 'FR', cond: 'NM' }], total: 375, where: 'Boutique', by: 'toi' }]) }); }, ID);
  await page.waitForTimeout(800);
  return [ctx, page];
};
{
  const [ctx, page] = await open(390, 844);
  // En-tête : « PA » de la même couleur que « PK » (il était violet, puis sombre sur fond sombre, puis gris clair).
  const units = await page.evaluate(() => [...document.querySelectorAll('span')].filter(s => /^(PK|PA)$/.test(s.textContent) && s.offsetParent).slice(0, 2).map(s => s.textContent + ':' + getComputedStyle(s).color));
  // Depuis le 2026-11-01 (porteur) : « PK » et « PA » en blanc.
  ok('en-tête : ' + units.join(' · '), units.length === 2 && units.every(u => u.split(':')[1] === 'rgb(255, 255, 255)'));
  await page.evaluate(id => window.__pkm.fiOpen(id), ID); await page.waitForTimeout(1500);
  const FI = page.locator('section.pkm-fi'), H = FI.locator('section[aria-label="Historique du prix"]'), G = FI.locator('section[aria-label="Prix gradés"]');
  const cote = N(await FI.locator('.pkm-fi-cote').innerText());
  ok('historique : la section est là', (await H.count()) === 1);
  const per = H.locator('.pkm-fh-per button');
  ok('périodes ' + (await per.allInnerTexts()).join(' '), (await per.allInnerTexts()).join(',') === '1S,1M,COMPLET' && (await per.nth(2).getAttribute('aria-pressed')) === 'true' && (await per.nth(1).getAttribute('aria-label')).startsWith('1 mois'));
  const v = N(await H.locator('.pkm-fi-big').innerText()), chg = N(await H.locator('.pkm-fh-chg').innerText());
  ok('valeur « ' + v + ' » = cote de la fiche', v === cote);
  ok('variation « ' + chg + ' »', /^[+−][\d ]+(?:,\d\d)? € \([+−][\d,]+ %\) · historique complet$/.test(chg));
  const yl = (await H.locator('.pkm-fh-y span').allInnerTexts()).map(N);
  ok('axe des montants : ' + yl.join(' | '), yl.length >= 3 && yl.every(t => /^[\d ]+(,\d+)? €$/.test(t)));
  const xl = (await H.locator('.pkm-fh-x span').allInnerTexts()).map(N);
  ok('dates : ' + xl.join(' | '), xl[0] === 'févr. 2024' && /^(oct|nov|déc|janv|févr)\. \d{4}$/.test(xl[xl.length - 1]));
  ok('prix d’achat : « ' + N(await H.locator('.pkm-fh-buyl').innerText()) + ' » en pointillés', N(await H.locator('.pkm-fh-buyl').innerText()) === '🛒 375 €' && (await H.locator('path.pkm-fh-buy').count()) === 1);
  ok('courbe lissée', /C/.test(await H.locator('path.pkm-fh-line').getAttribute('d')));
  ok('source et début de l’archive', /Tendance Cardmarket/.test(await H.innerText()));
  await H.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('fihist-1.png') });
  const before = await H.locator('path.pkm-fh-line').getAttribute('d');
  await per.nth(0).click(); await page.waitForTimeout(120);
  const mid = await H.locator('path.pkm-fh-line').getAttribute('d');
  await page.waitForTimeout(900);
  const after = await H.locator('path.pkm-fh-line').getAttribute('d');
  ok('transition : la courbe glisse (tracé intermédiaire, puis tracé lissé exact)', /^M0\.0 [\d.]+ L/.test(mid) && mid.split(' L').length === 72 && mid !== before && mid !== after && /C/.test(after));
  const c1 = N(await H.locator('.pkm-fh-chg').innerText()), x1 = (await H.locator('.pkm-fh-x span').allInnerTexts()).map(N);
  ok('1S : « ' + c1 + ' », dates ' + x1.join(' | '), / · 1 semaine$/.test(c1) && (await per.nth(0).getAttribute('aria-pressed')) === 'true' && x1[0] !== '3 oct.');
  // 3 bulles seulement (2026-11-13, porteur : « 1S, 1M et MAX, MAX renommé COMPLET ; vire les 2 autres bulles »).
  const off = await per.evaluateAll(bs => bs.filter(b => b.getAttribute('aria-disabled') === 'true' || b.disabled).map(b => b.textContent));
  ok('6M et 1A retirées, aucune bulle grisée', (await per.count()) === 3 && (await per.filter({ hasText: /^(6M|1A|MAX)$/ }).count()) === 0 && !off.length);
  await per.filter({ hasText: 'COMPLET' }).click(); await page.waitForTimeout(900);
  ok('COMPLET : depuis le plus ancien relevé connu (février 2024)', (await per.filter({ hasText: 'COMPLET' }).getAttribute('aria-pressed')) === 'true' && N((await H.locator('.pkm-fh-x span').allInnerTexts())[0]).startsWith('févr. 2024'));
  await H.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('fihist-2.png') });
  // Lecture au doigt : trait, point et bulle « prix · date » à l'endroit touché.
  const box = H.locator('.pkm-fh-box'), bb = await box.boundingBox();
    await page.mouse.move(bb.x + bb.width * 0.5, bb.y + bb.height * 0.5); await page.waitForTimeout(150);
  await page.mouse.down(); await page.mouse.move(bb.x + bb.width - 1, bb.y + bb.height * 0.5, { steps: 4 }); await page.waitForTimeout(150);
  const tipEnd = N(await H.locator('.pkm-fh-tip').innerText()), big = N(await H.locator('.pkm-fi-big').innerText());
  ok('lecture au doigt (fin de courbe) : « ' + tipEnd + ' » = dernière cote ' + big, tipEnd.startsWith(big) && /\d{4}$/.test(tipEnd) && await H.locator('.pkm-fh-scrub.pkm-fh-on').count() === 1);
  await page.mouse.move(bb.x + 1, bb.y + bb.height * 0.5, { steps: 4 }); await page.waitForTimeout(150);
  const tipStart = N(await H.locator('.pkm-fh-tip').innerText());
  ok('lecture au doigt (début) : « ' + tipStart + ' » (8 févr. 2024, estimation)', /^≈ .*€ ?8 févr\. 2024$/.test(tipStart));
  await page.screenshot({ path: shot('fihist-scrub.png') });
  // La courbe suit le drapeau et finit sur le prix affiché (2027-01-01, porteur).
  for (const [lg, src] of [['en', /Prix TCGplayer, version anglaise/], ['ja', /version japonaise/], ['fr', /Tendance Cardmarket/]]) {
    await page.evaluate(l => window.__pkm.setState({ fiLang: l }), lg); await page.waitForTimeout(900);
    const top = N(await FI.locator('.pkm-fi-cote').innerText()), end = N(await H.locator('.pkm-fi-big').innerText());
    ok('courbe ' + lg + ' : finit sur ' + end + ', prix affiché ' + top, top.startsWith(end) && src.test(await H.innerText()));
  }
  await page.mouse.up(); await page.waitForTimeout(1900);
  ok('la bulle s’efface après le doigt levé', (await H.locator('.pkm-fh-scrub.pkm-fh-on').count()) === 0);
  // Prix gradés
  ok('prix gradés : la section est là', (await G.count()) === 1);
  const co = await G.locator('.pkm-fg-name img').evaluateAll(im => im.map(i => i.alt));
  ok('entreprises : ' + co.join(', '), co.join(',') === 'PCA,CCC,PSA');
  const grades = await G.locator('.pkm-fg-co').evaluateAll(cs => cs.map(c => [...c.querySelectorAll('.pkm-fg-pill')].map(p => p.querySelector('b').textContent + (p.querySelector('i') ? ' ' + p.querySelector('i').textContent : '')).join(' | ')));
  ok('notes : ' + grades.join(' / '), grades[0] === '10 | 9,5 | 9 | 8 | 7 | 6' && grades[1] === '10 Black Label | 10 Gold Label | 10 | 9,5 | 9 | 8 | 7 | 6' && grades[2] === '10 | 9 | 8 | 7 | 6');
  const logos = await G.locator('img.pkm-fg-logo').evaluateAll(im => im.map(i => i.getAttribute('src').split('/').pop() + ':' + (i.naturalWidth > 0)));
  ok('logos : ' + logos.join(', '), logos.join(',') === 'pca.png:true,ccc.svg:true,psa-color.png:true');
  const k = Number(cote.replace(/[^\d,]/g, '').replace(',', '.')), psa10 = N(await G.locator('.pkm-fg-co').nth(2).locator('.pkm-fg-v').first().innerText());
  const want = '≈ ' + (Math.round((55 + 2.16 * k) * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, ' ') + ' €';
  // Cote × 1,25 (2026-12-02) : la cote affichée est arrondie, l'app multiplie la cote exacte : 1 centime d'écart permis.
  const num = t => Number(String(t).replace(/[^\d,]/g, '').replace(',', '.'));
  ok('PSA 10 « ' + psa10 + ' » = 55 € + cote × 2,16 (' + want + ')', Math.abs(num(psa10) - num(want)) <= 1.5);
  ok('chaque note est une estimation signalée', (await G.locator('.pkm-fg-est').count()) === 19 && /estimation Dropicards/.test(await G.innerText()));
  const col = async sel => G.locator(sel).first().evaluate(e => { const c = getComputedStyle(e); return c.backgroundImage !== 'none' ? 'dégradé' : c.backgroundColor; });
  const cols = [await col('.pkm-fg-g10'), await col('.pkm-fg-g95'), await col('.pkm-fg-g9'), await col('.pkm-fg-g8'), await col('.pkm-fg-g7'), await col('.pkm-fg-g6'), await col('.pkm-fg-black'), await col('.pkm-fg-gold')];
  ok('nuances : ' + cols.join(' · '), cols.join('|') === 'dégradé|rgb(15, 77, 42)|rgb(21, 128, 61)|rgb(34, 197, 94)|rgb(163, 230, 53)|rgb(251, 168, 31)|rgb(5, 5, 5)|dégradé');
  await G.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('fihist-3.png') });
  await page.locator('section.pkm-fi button[aria-label="Fermer"]').click(); await page.waitForTimeout(400);
  // Carte cotée moins de 5 € : pas de prix gradés (2026-11-01, porteur).
  await page.evaluate(() => window.__pkm.fiOpen('sv08-001')); await page.waitForTimeout(1000);
  const low = Number(N(await FI.locator('.pkm-fi-cote').innerText()).replace(/[^\d,]/g, '').replace(',', '.'));
  ok('carte à ' + low + ' € : pas de prix gradés', low > 0 && low < 5 && (await G.count()) === 0 && (await H.count()) === 1);
  await page.locator('section.pkm-fi button[aria-label="Fermer"]').click(); await page.waitForTimeout(400);
  // Scellé : historique, sans prix gradés.
  await page.evaluate(id => window.__pkm.fiOpen(id), SEALED); await page.waitForTimeout(1200);
  ok('scellé : historique sans prix gradés (' + (await H.count()) + ', ' + (await G.count()) + ', ' + N(await H.innerText()).slice(-200) + ')', (await H.count()) === 1 && (await G.count()) === 0 && /Tendance Cardmarket archivée/.test(await H.innerText()));
  await ctx.close();
}
// Archive absente (hors ligne) : repli sur les moyennes Cardmarket ; pas de débord à 360 px.
{
  const [ctx, page] = await open(360, 740, /data\/hist\//);
  await page.evaluate(id => window.__pkm.fiOpen(id), ID); await page.waitForTimeout(1500);
  const H = page.locator('section[aria-label="Historique du prix"]');
const ht = await H.count() ? N(await H.innerText()) : ''; ok('sans archive : message, pas de fausse courbe (« ' + ht + ' »)', !/Moyennes Cardmarket/.test(ht) && !(await H.locator('.pkm-fh-line').count()));
  const over = await page.locator('section.pkm-fi').evaluate(e => e.scrollWidth - e.clientWidth);
  ok('360 : pas de débord (' + over + ')', over <= 0 && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await ctx.close();
}
{
  // Sans DropiPass (2026-11-16, porteur : « tout l'historique flouté, pas que le complet ») : tout le bloc flouté sous un
  // voile « Réservé au DropiPass » ; un appui ouvre la fenêtre « Accès verrouillé ».
  const [ctx, page] = await open(390, 844, null, false);
  await page.evaluate(id => window.__pkm.fiOpen(id), ID); await page.waitForTimeout(1500);
  const H = page.locator('section.pkm-fi section[aria-label="Historique du prix"]'), per = H.locator('.pkm-fh-per button');
  const blur = H.locator('.pkm-fh-blur'), veil = H.locator('button.pkm-fh-veil');
  ok('sans DropiPass : tout l’historique flouté (courbe, montants, dates, bulles)', (await blur.count()) === 1 && (await blur.locator('.pkm-fh-plot').count()) === 1 && (await blur.locator('.pkm-fh-per').count()) === 1
    && (await blur.evaluate((e => { const t = e.querySelector('span,b,i,small,em') || e; const c = getComputedStyle(t); return getComputedStyle(e).filter === 'none' && c.color === 'rgba(0, 0, 0, 0)' && /7px/.test(c.textShadow); }))) && (await H.locator('.pkm-fh-veil-lock').evaluate(e => getComputedStyle(e).filter)) === 'none' && (await blur.getAttribute('aria-hidden')) === 'true');
  ok('sans DropiPass : les 3 bulles portent un cadenas', (await per.count()) === 3 && (await per.locator('svg.pkm-fh-lock').count()) === 3);
  ok('sans DropiPass : voile « Historique du prix · Réservé au DropiPass · Débloquer »', (await veil.count()) === 1 && /Historique du prix/.test(N(await veil.innerText())) && /Réservé au DropiPass/.test(N(await veil.innerText())) && /Débloquer/.test(N(await veil.innerText())));

  { const lg = await veil.locator('small img').evaluateAll(l => l.map(e => e.getAttribute('src')));
    ok('logo du DropiPass seul à la suite de « Réservé au DropiPass » (' + lg.join(', ') + ')', lg.length === 1 && /dropipass-2b\.svg$/.test(lg[0])); }
  await H.screenshot({ path: shot('fihist-floute.png') });
  await veil.click(); await page.waitForTimeout(500);
  const lw = page.locator('section[aria-label="Accès verrouillé"]');
  ok('sans DropiPass : voile → fenêtre « Accès verrouillé » (réservé au DropiPass, sans grade)', await lw.isVisible() && /historique du prix est réservé au DropiPass/.test(await lw.innerText())
    && (await lw.locator('button:has-text("Découvrir le DropiPass") img[src$="dropipass-2b.svg"]').count()) === 1 && (await lw.locator('button:has-text("Découvrir le DropiPass") svg').count()) === 0 && (await lw.locator('button:has-text("Voir le grade")').count()) === 0
    && (await lw.locator('img[src="img/brand/historique.svg"]').count()) === 1);
  await lw.locator('.pkm-lockw-premgo').screenshot({ path: shot('fihist-lockw-dp.png') }).catch(() => {});
  await lw.locator('button:has-text("Compris")').click(); await page.waitForTimeout(300);
  ok('sans DropiPass : toujours flouté après la fenêtre', (await blur.count()) === 1);
  await ctx.close();
}
console.log(res.join('\n'));
console.log(errors.length ? 'Erreurs : ' + errors.join(' | ') : 'aucune erreur');
await browser.close();
