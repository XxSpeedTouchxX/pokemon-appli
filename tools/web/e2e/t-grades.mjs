// Grades (2026-10-28, porteur) : conditions (PK gagnés, compagnons, méga-évolutions) et avantages appliqués sur
// l'appareil : jeu de la pièce fermé à la Recrue, délais du Booster et de la pièce, scans par jour, ticket, booster et
// item Deluxe du PK shop (Radar ouvert à tous depuis le 2026-11-01) ; méga-évolutions débloquées avec des PA dans le Pokédex (route d’évolution et fiche). Le vrai grade est
// gardé (E2E_GRADE=0) : l'état est préparé dans le stockage de l'appareil.
process.env.E2E_GRADE = '0';
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
const KEY = 'pkm-collection-v1', DAY = '2026-11-02';
const go = async q => { await page.goto(E2E + '/?today=' + DAY + (q ? '&' + q : ''), { waitUntil: 'load' }); await page.waitForTimeout(1200); };
const seed = async patch => {
  await page.evaluate(([k, p]) => { const d = JSON.parse(localStorage.getItem(k) || '{}'); Object.assign(d, p); localStorage.setItem(k, JSON.stringify(d)); }, [KEY, patch]);
};
const text = async sel => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ');
// Les 151 de Kanto et les 5 légendaires, sans les 4 offerts : de quoi débloquer N compagnons.
const PAID = Array.from({ length: 151 }, (_, i) => i + 1).filter(n => [1, 4, 7, 25].indexOf(n) < 0).concat([380, 381, 382, 383, 384]);

// 1. Recrue (premier lancement)
await go('start=market'); await seed({ tuto: 'done', onb: 0 }); await go('start=market');
const coin = await text('section[aria-label="Cartes éclair"]');
ok('Recrue : Cartes éclair fermé (« ' + coin.slice(-110) + ' »)', /Dès le grade Collectionneur/.test(coin) && /se débloque au grade Collectionneur/.test(coin));
ok('Recrue : un booster toutes les 24 h', /1 offert toutes les 24 h/.test(await text('section[aria-label="Booster PK"]')));
await page.screenshot({ path: shot('grades-recrue-jeux.png'), fullPage: true });
const toShop = async () => { await go('start=market'); await page.click('nav button[aria-label="PK shop"]'); await page.waitForTimeout(700); };
await toShop();
const shop = await text('main');
// PK shop par grades (2026-11-06, porteur) : rien à la Recrue ; ticket Bronze et booster dès Chasseur (2026-12-28) ; Argent dès Collectionneur ;
// Or et item au choix dès Dresseur Pokémon ; ETB dès Maître Pokémon (2026-12-28).
ok('Recrue : booster (Chasseur), item au choix et ETB « Déverrouillé au grade … »', /Déverrouillé au grade Chasseur/.test(await text('section[aria-label="Booster de la série du moment"]'))
  && /Déverrouillé au grade Dresseur Pokémon/.test(await text('section[aria-label="Item semi-rare"]')) && /Déverrouillé au grade Maître Pokémon/.test(await text('section[aria-label="Item rare"]')));
ok('item Deluxe retiré du shop (2026-11-06)', (await page.locator('section[aria-label="Item Deluxe"]').count()) === 0);
await page.screenshot({ path: shot('grades-recrue-shop.png'), fullPage: true });
// Radar dès Maître Pokémon (2026-11-07, avantages des grades du porteur) : en dessous, la fenêtre « Accès verrouillé ».
await go('debug&start=home');
await page.evaluate(() => window.__pkm.openRadar()); await page.waitForTimeout(600);
ok('Recrue : Radar verrouillé, « Le Radar des boutiques est réservé au DropiPass »', /Le Radar des boutiques est réservé au DropiPass/.test(await text('section[aria-label="Accès verrouillé"]')) && (await page.locator('#pkm-radar-map').count()) === 0);
await page.screenshot({ path: shot('grades-radar-verrou.png') });
await page.locator('section[aria-label="Accès verrouillé"] button:has-text("Compris")').click(); await page.waitForTimeout(300);
// Classeur limité (2026-11-07) : Recrue 72 cartes et 9 items scellés ; la démo en a 15 : un item de plus est refusé.
const before = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}').purchases.length, KEY);
await page.evaluate(() => { const c = window.__pkm, s = c.st(), p = c.catalog().find(x => x.type === 'sealed'); const r = c.addRecord(s, p.id, 1, 0, 'Test', 'toi'); window.__blocked = !!r.blocked; });
await page.waitForTimeout(500);
ok('Recrue : classeur plein (9 items scellés), ajout refusé et fenêtre « Ton classeur est plein »', await page.evaluate(() => window.__blocked) && /Ton classeur est plein\. Au grade Recrue, il contient 9 items scellés au maximum\./.test(await text('section[aria-label="Accès verrouillé"]')));
await page.screenshot({ path: shot('grades-classeur-plein.png') });
await page.locator('section[aria-label="Accès verrouillé"] button:has-text("Compris")').click(); await page.waitForTimeout(300);
ok('collection gardée telle quelle', (await page.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}').purchases.length, KEY)) === before);
await go('debug&start=home');
await page.evaluate(() => window.__pkm.push('grade', { gradeIx: 4 })); await page.waitForTimeout(700);
const gs = await text('main');
ok('fiche du grade : conditions et avantages du porteur (classeur illimité, calendrier JCC, ni Radar ni vitrine)', /50[   ]000 PK gagnés \+ 100 compagnons débloqués \+ 5 méga-évolutions débloquées/.test(gs) && /200 scans disponibles par jour/.test(gs) && /« Booster PK » toutes les 6 h/.test(gs) && /Accès illimité à ton classeur/.test(gs) && /Le calendrier JCC Pokémon/.test(gs) && !/Radar|vitrine/i.test(gs));
await page.screenshot({ path: shot('grades-fiche-maitre.png'), fullPage: true });
await seed({ scanDay: DAY, scanN: 10 });
await go('start=scan');
ok('Recrue : 10 scans par jour, épuisés', /Tes 10 scans du jour sont utilisés\. Reviens demain, ou passe Chasseur pour 20 par jour/.test(await text('body')));

// 2. Collectionneur : 7 500 PK gagnés et 30 compagnons (4 offerts + 26 débloqués ; conditions du 2026-11-07)
await seed({ pkEarned: 7500, pk: 2500, pkOwn: PAID.slice(0, 26), scanN: 0 });
await go('start=market');
ok('Collectionneur : booster toutes les 12 h, Cartes éclair toutes les 24 h', /1 offert toutes les 12 h/.test(await text('section[aria-label="Booster PK"]')) && /1 partie toutes les 24 h/.test(await text('section[aria-label="Cartes éclair"]')));
await toShop();
ok('Collectionneur : ticket Argent ouvert, Or et item au choix « Dresseur Pokémon », ETB « Maître Pokémon »', (await page.locator('.pkm-shop-tk-ok').count()) === 2 && /Dresseur Pokémon/.test(await text('.pkm-shop-tk-lock')) && /Déverrouillé au grade Dresseur Pokémon/.test(await text('section[aria-label="Item semi-rare"]')) && /Déverrouillé au grade Maître Pokémon/.test(await text('section[aria-label="Item rare"]')));
ok('emblème Collectionneur dans l’en-tête', (await page.locator('header img[src="img/grades/grade-3.svg"]').count()) > 0);

// 3. Méga-évolution avec des PA, dans le Pokédex (2026-10-28) : route d'évolution de la famille, méga au bout
// (Reptincel et Dracaufeu sont déjà dans PAID.slice(0, 11) ; starter Salamèche au dernier stade).
await seed({ pa: 3000, pkOwn: PAID.slice(0, 11), gradeSeen: 2, evo: { line: 'sala', stage: 2 }, buddy: 6 });
await go('start=pokedex');
const dex = page.locator('section[aria-label="Pokédex"]'), route = dex.locator('div[aria-label="Route d’évolution"]');
const megaNodes = route.locator('button[aria-label*="méga-évolution"]');
ok('route de Dracaufeu : 2 méga-évolutions au bout, en silhouette', (await megaNodes.count()) === 2 && (await route.locator('button.pkm-dex-lock[aria-label*="méga-évolution"]').count()) === 2);
await route.locator('button[aria-label^="Méga-Dracaufeu X"]').click(); await page.waitForTimeout(200);
const act = dex.locator('section[aria-label="Fiche du Pokémon"] .pkm-dex-act-btn');
ok('fiche : « ' + (await act.innerText()) + ' »', /Méga-évoluer · 500 PA/.test(await act.innerText()));
// Un seul bouton, sans confirmation (2026-10-31, porteur : la confirmation s'ouvrait hors de l'écran).
await act.click(); await page.waitForTimeout(600);
const fxTxt = (await page.locator('.pkm-evo-fx').innerText().catch(() => '')).replace(/\s+/g, ' ');
ok('un seul bouton : méga-évolution lancée sans confirmation (« ' + fxTxt.slice(0, 40) + ' »)', (await page.locator('.pkm-dex-ask, .pkm-dex-yes-btn').count()) === 0 && /Dracaufeu méga-évolue/.test(fxTxt));
await page.waitForTimeout(7100);
const st2 = await page.evaluate(k => { const d = JSON.parse(localStorage.getItem(k)); return { megas: d.megas, buddy: d.buddy, pa: d.pa }; }, KEY);
ok('Méga-Dracaufeu X débloquée et compagnon (' + JSON.stringify(st2) + ')', (st2.megas || []).indexOf(10034) >= 0 && st2.buddy === 10034 && st2.pa === 2500);
ok('fiche après méga-évolution : plus de bouton (« C’est ton compagnon » retiré le 2026-10-31)', (await act.count()) === 0);
await dex.screenshot({ path: shot('grades-mega.png') });
await go('start=home');
ok('compagnon de l’accueil : Méga-Dracaufeu X', (await page.locator('button[aria-label^="Compagnon : Méga-Dracaufeu X"]').count()) === 1);

// 4. Maître Pokémon : 50 000 PK (30 000 avant le 2026-12-09), 100 compagnons et 5 méga-évolutions → Radar ouvert
await seed({ pkEarned: 50000, pkOwn: PAID.slice(0, 96), megas: [10034, 10035, 10036, 10037, 10038] });
await go('start=radar');
ok('Maître Pokémon : carte de France ouverte', (await page.locator('#pkm-radar-map').count()) === 1 && (await page.locator('section[aria-label="Grade Maître Pokémon"]').count()) === 0);
await go('start=market');
ok('Maître Pokémon : booster toutes les 6 h', /1 offert toutes les 6 h/.test(await text('section[aria-label="Booster PK"]')));
console.log(res.join('\n'));
console.log(errors.length ? 'Erreurs : ' + errors.join(' | ') : 'aucune erreur');
await browser.close();
