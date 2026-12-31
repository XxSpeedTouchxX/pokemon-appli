// Demandes du porteur du 2026-11-07 : Radar réservé au grade Maître Pokémon (badge rouge « Déverrouillé au grade … »
// avec cadenas, fenêtre « Tu ne peux pas accéder au Radar… », bouton « Découvrir le DropiPass »), nouvelles conditions des
// grades, Pokédex sur 171 (méga-évolutions comprises), « Nouveau thème » qui ne cache plus le numéro, liste « Mon
// Pokédex » qui monte du bas et redescend à la fermeture, scanner animé dans la barre, compte à rebours des tickets,
// confettis (200 PK) et feu d'artifice (500 PK) au Booster PK.
process.env.E2E_GRADE = '0';
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
// Tirage toujours au plus haut : le Booster PK donne 500 PK (feu d'artifice).
await ctx.addInitScript(() => { const g = crypto.getRandomValues.bind(crypto); crypto.getRandomValues = a => { if (a instanceof Uint32Array && a.length === 1 && window.__hiRand) { a[0] = 4294967000; return a; } return g(a); }; });
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?tksoon=0&debug', { waitUntil: 'load' }); await page.waitForTimeout(1500);
// 1. Radar réservé au DropiPass (2026-12-23).
const card = page.locator('section[aria-label="Boutiques près de toi"] button').first();
ok('accueil : badge « Réservé au DropiPass » avec cadenas', /Réservé au DropiPass/.test(await card.innerText()) && (await card.locator('.pkm-lock-pad').count()) === 1);
await card.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('locks-radar-badge.png') });
await page.evaluate(() => window.__pkm.openRadar()); await page.waitForTimeout(500);
const lw = page.locator('section[aria-label="Accès verrouillé"]');
const lwt = await lw.innerText().catch(() => '');
ok('fenêtre : « Le Radar des boutiques est réservé au DropiPass »', /Le Radar des boutiques est réservé au DropiPass/.test(lwt));
ok('fenêtre : Premium proposé, bouton « Découvrir le DropiPass »', /Avec le DropiPass, tu ouvres le Radar/.test(lwt) && (await lw.locator('button:has-text("Découvrir le DropiPass")').count()) === 1);
ok('fenêtre : aucun grade ne débloque le Radar', !/grade|Condition/.test(lwt));
await page.screenshot({ path: shot('locks-radar-fenetre.png') });
// Fenêtre bloquante (2026-11-08) : le fond ne la ferme pas, la page derrière ne défile pas.
const y0 = await page.evaluate(() => { const m = document.scrollingElement; return m.scrollTop; });
await page.mouse.move(20, 300); await page.mouse.wheel(0, 900); await page.waitForTimeout(300);
await page.mouse.click(12, 12); await page.waitForTimeout(300);
ok('fenêtre bloquante : le fond ne la ferme pas et la page ne défile pas', (await lw.count()) === 1 && (await page.evaluate(() => document.scrollingElement.scrollTop)) === y0);
await lw.locator('button:has-text("Découvrir le DropiPass")').click(); await page.waitForTimeout(800);
ok('« Découvrir le DropiPass » ouvre l’offre Premium', (await page.locator('section[aria-label="DropiPass"]').count()) === 1 && (await lw.count()) === 0);
// 2. Grades.
const tiers = await page.evaluate(() => window.__pkm.tiers().map(t => t.cond));
ok('conditions des grades : ' + tiers.slice(2).join(' | '), /7.500 PK gagnés \+ 30 compagnons/.test(tiers[2]) && /30.000 PK gagnés \+ 50 compagnons/.test(tiers[3]) && /100.000 PK gagnés \+ 100 compagnons débloqués \+ 5 méga-évolutions débloquées/.test(tiers[4]) && /200.000 PK gagnés \+ 156 compagnons débloqués \+ 15 méga-évolutions débloquées/.test(tiers[5]));
// 3. Barre du bas : scanner animé.
ok('bouton du scan : scanner animé (laser) à la place de l’appareil photo', (await page.locator('button[aria-label="Scanner une carte ou un produit"] svg.pkm-navscan .pkm-prem-scan-laser').count()) === 1);
// 4. Pokédex : 171, liste qui monte, Nouveau thème sous le prix, fermeture glissée.
await page.goto(E2E + '/?tksoon=0&start=pokedex&debug', { waitUntil: 'load' }); await page.waitForTimeout(1500);
await page.click('button[aria-label="Choisir Carapuce comme starter"]'); await page.waitForTimeout(600);
ok('Pokédex : compteur sur 171', / \/ 171/.test(await page.locator('section[aria-label="Pokédex"]').innerText()));
ok('plus de « Gratuit, sans achat… » dans Jeux', !/Gratuit, sans achat/.test(await page.locator('body').innerText()));
await page.click('.pkm-dex-all'); await page.waitForTimeout(150);
const midT = await page.evaluate(() => getComputedStyle(document.querySelector('.pkm-dexl')).transform);
ok('« Mon Pokédex » arrive du bas (en cours : ' + midT + ')', midT !== 'none' && midT !== 'matrix(1, 0, 0, 1, 0, 0)');
await page.waitForTimeout(600);
ok('liste : « débloqués » sur 171', / \/ 171 débloqués/.test(await page.locator('section[aria-label="Mon Pokédex"]').innerText()));
ok('liste : les 15 méga-évolutions incluses (171 cases)', (await page.locator('[aria-label="Tous les Pokémon"] > button').count()) === 171);
const ky = page.locator('[aria-label="Tous les Pokémon"] > button[aria-label^="Kyogre"]');
await ky.scrollIntoViewIfNeeded();
const over = await ky.evaluate(b => { const n = b.querySelector('.pkm-dexl-no').getBoundingClientRect(), t = b.querySelector('.pkm-dex-newtheme').getBoundingClientRect(), p = b.querySelector('.pkm-dexl-price, .pkm-dexl-st').getBoundingClientRect(), r = b.getBoundingClientRect();
  return { hit: !(t.right <= n.left || t.left >= n.right || t.bottom <= n.top || t.top >= n.bottom), below: t.top >= p.bottom - 1, inside: t.bottom <= r.bottom + 0.5 }; });
ok('Kyogre : « Nouveau thème » sous le prix, ne cache plus le numéro ' + JSON.stringify(over), !over.hit && over.below && over.inside);
await page.screenshot({ path: shot('locks-dex-liste.png') });
await page.click('section[aria-label="Mon Pokédex"] button[aria-label="Fermer"]'); await page.waitForTimeout(150);
ok('fermeture : la liste descend avant de se fermer', (await page.locator('section[aria-label="Mon Pokédex"]').count()) === 1);
await page.waitForTimeout(600);
ok('fermeture : liste fermée', (await page.locator('section[aria-label="Mon Pokédex"]').count()) === 0);
// 5. Booster : 500 PK, confettis et feu d'artifice.
await page.evaluate(() => { window.__hiRand = true; });
await page.click('[role=tablist][aria-label="Jeux"] button:has-text("Jeux à PK")'); await page.waitForTimeout(300);
await page.locator('section[aria-label="Booster PK"] button:has-text("Ouvrir mon booster")').click(); await page.waitForTimeout(2600);
// Gain fixe depuis le 2026-12-09 (refus d'Apple) : 100 PK, sans fête ; le super booster (300 PK) a ses confettis.
ok('booster : 100 PK fixes, sans confettis', (await page.locator('.pkm-party').count()) === 0);
await page.screenshot({ path: shot('locks-booster-100.png') });
await page.evaluate(() => { window.__hiRand = false; });
// 6. Ticket : compte à rebours.
await page.click('nav button[aria-label="PK shop"]'); await page.waitForTimeout(900);
await page.evaluate(() => { const app = window.__pkm, key = new Date(app.shopDrawAt(app.st())).toISOString(); app.setState({ pk: 20000, shopPrizes: { [key]: { 'ticket-bronze': [{ id: 'sv03.5-199', name: 'Dracaufeu-ex', info: '151 · 199/165', img: '' }] } } }); });
// PK shop réservé au DropiPass (2026-12-29, porteur) : joueur abonné pour les achats.
await page.evaluate(() => { window.__pkm.dpOpen = () => true; window.__pkm.setState({ t: Date.now() }); }); await page.waitForTimeout(200);
await page.locator('button[aria-label^="Ticket Bronze"]').first().click(); await page.waitForTimeout(120);
const tkT = await page.evaluate(() => getComputedStyle(document.querySelector('.pkm-tks-sheet')).transform);
ok('fiche du ticket : arrive du bas (en cours : ' + tkT + ')', tkT !== 'none' && tkT !== 'matrix(1, 0, 0, 1, 0, 0)');
await page.waitForTimeout(600);
// Achat d'un ticket : tampon « VALIDÉ » et « +1 » (proposition 2), puis envol de la proposition 1 (choix du porteur).
await page.locator('section[aria-label="Ticket Bronze"] button:has-text("Acheter un ticket")').click(); await page.waitForTimeout(250);
await page.evaluate(() => { const an = Element.prototype.animate; window.__tkFly = []; Element.prototype.animate = function (k, o) { if (this.classList && this.classList.contains('pkm-tkfx-tk')) window.__tkFly.push(JSON.stringify(k)); return an.call(this, k, o); }; });
await page.locator('section[aria-label="Ticket Bronze"] button:has-text("Confirmer")').click(); await page.waitForTimeout(700);
ok('ticket acheté : ticket Bronze, tampon « VALIDÉ » et badge « acheté » à la place de « +1 » (2026-11-12)', (await page.locator('.pkm-tkfx.pkm-tkfx-v2 .pkm-shop-t-bronze').count()) === 1 && (await page.locator('.pkm-tkfx-stamp').innerText()) === 'VALIDÉ' && (await page.locator('.pkm-tkfx-ok[aria-label="Acheté"] svg').count()) === 1 && /Ticket Bronze · tu en as 1/.test(await page.locator('.pkm-tkfx-cap').innerText()));
await page.screenshot({ path: shot('locks-ticket-plus1.png') });
await page.waitForTimeout(1250);
const fly = await page.evaluate(() => (window.__tkFly || []).some(t => /translate\(/.test(t)));
ok('puis le ticket s’envole vers celui de la fiche (envol de la proposition 1)', fly);
await page.waitForTimeout(1000);
ok('animation retirée ensuite', (await page.locator('.pkm-tkfx').count()) === 0);
await page.locator('section[aria-label="Ticket Bronze"] button:has-text("Fermer")').last().click(); await page.waitForTimeout(150);
ok('fermeture de la fiche : elle descend avant de se fermer', (await page.locator('section[aria-label="Ticket Bronze"]').count()) === 1);
await page.waitForTimeout(500);
ok('fiche fermée', (await page.locator('section[aria-label="Ticket Bronze"]').count()) === 0);
// Achat direct du booster : « Bravo ! », booster, confettis et feu d'artifice, message du porteur.
const bst = page.locator('section[aria-label="Booster de la série du moment"]');
await bst.locator('button:has-text("Acheter")').click(); await page.waitForTimeout(300);
await bst.locator('button:has-text("Confirmer")').click(); await page.waitForTimeout(1200);
const lot = await page.locator('.pkm-lotfx').innerText().catch(() => '');
ok('booster acheté : « Bravo ! Tu viens d’acheter un booster Pokémon Règne Delta… à ton domicile »', /Bravo !/.test(lot) && /Tu viens d’acheter un booster Pokémon Règne Delta\. Tu vas recevoir très prochainement un e-mail t’indiquant la démarche à suivre pour réceptionner ton booster directement à ton domicile\./.test(lot) && (await page.locator('.pkm-lotfx img').count()) === 1);
ok('booster acheté : confettis et feu d’artifice', (await page.locator('.pkm-party .pkm-fw').count()) >= 5);
await page.screenshot({ path: shot('locks-achat-booster.png') });
await page.locator('.pkm-lotfx button:has-text("Super !")').click(); await page.waitForTimeout(500);
ok('« Super ! » ferme l’écran', (await page.locator('.pkm-lotfx').count()) === 0);
await page.locator('button[aria-label^="Ticket Bronze"]').first().click(); await page.waitForTimeout(600);
const cd = page.locator('.pkm-tks-cd');
// Plus de compte à rebours (2026-11-24, porteur) : « Le prochain tirage arrive bientôt », sans chiffres, barre ni date.
ok('fiche du ticket : « Le prochain tirage arrive bientôt » à la place du compte à rebours', (await cd.count()) === 1 && /Le prochain tirage arrive bientôt/.test(await cd.innerText()) && (await cd.locator('[data-u="s"]').count()) === 0);
ok('ni barre ni date du tirage', (await cd.locator('.pkm-tks-cd-bar').count()) === 0 && !/Tirage le /.test(await cd.innerText()));
await page.screenshot({ path: shot('locks-ticket-decompte.png') });
ok('fiche du ticket : « Lot à gagner », « Valeur de la carte », « Tirage »', /Lot à gagner/.test(await page.locator('.pkm-tks-lines').innerText()) && /Valeur de la carte/.test(await page.locator('.pkm-tks-lines').innerText()) && /Tirage/.test(await page.locator('.pkm-tks-lines').innerText()));
ok('fiche du ticket : plus de ligne « Prochain tirage » (le compte à rebours suffit)', !/Prochain tirage\n/.test(await page.locator('.pkm-tks-lines').innerText()) && !/Prochain tirage/.test(await page.locator('.pkm-tks-lines').innerText()));
// Petit écran (barres de Safari) : le ticket reste entier en haut de la fiche.
await page.locator('section[aria-label="Ticket Bronze"] button:has-text("Fermer")').last().click(); await page.waitForTimeout(300);
await page.setViewportSize({ width: 375, height: 600 }); await page.waitForTimeout(300);
await page.locator('button[aria-label^="Ticket Or"]').first().click(); await page.waitForTimeout(700);
const tkTop = await page.evaluate(() => { const t = document.querySelector('.pkm-tks-sheet .pkm-shop-ticket-xl').getBoundingClientRect(), sh = document.querySelector('.pkm-tks-sheet'); return { top: Math.round(t.top), scroll: sh.scrollTop }; });
ok('petit écran : ticket entier en haut de la fiche (haut à ' + tkTop.top + ' px, défilement ' + tkTop.scroll + ')', tkTop.top >= 0 && tkTop.scroll === 0);
const linesH = await page.locator('.pkm-tks-lines').evaluate(e => Math.round(e.getBoundingClientRect().height));
ok('petit écran : l’encadré des 3 lignes garde sa hauteur (' + linesH + ' px)', linesH > 90);
await page.screenshot({ path: shot('locks-ticket-petit-ecran.png') });
await page.setViewportSize({ width: 390, height: 844 });
// Laser du scanner de la barre en noir.
ok('laser du scanner de la barre : noir', /rgb\(11, 17, 32\)/.test(await page.locator('button[aria-label="Scanner une carte ou un produit"] .pkm-prem-scan-laser').evaluate(e => getComputedStyle(e).stroke)));
// Fiche d'un grade : PK gagnés au total (achats non déduits) et « Nouveau » sur les avantages nouveaux.
await page.evaluate(() => { const c = window.__pkm; c.setState({ pkEarned: 5000, pk: 1200, shopTk: null, gradeSeen: 5 }); c.push('grade', { gradeIx: 2 }); }); await page.waitForTimeout(800);
const gtxt = (await page.locator('main').innerText()).replace(/[\u202f\u00a0]/g, ' ');
ok('fiche du grade : « PK gagnés au total 5 000 PK » (1 200 PK en poche) et 5 000 / 7 500 PK', /PK gagnés au total\s*5 000 PK/.test(gtxt) && /5 000 \/ 7 500 PK/.test(gtxt) && /même ceux déjà dépensés/.test(gtxt));
const news = await page.locator('section[aria-label="Avantages du grade"] li').evaluateAll(l => l.filter(x => x.querySelector('.pkm-gr-new')).map(x => x.textContent.replace('Nouveau', '').trim()));
ok('Collectionneur : « Nouveau » sur ' + news.length + ' avantages (' + news.slice(0, 3).join(' | ') + '…)', news.length >= 4 && news.some(t => /50 scans/.test(t)) && !news.some(t => /valeur de toute ta collection/.test(t)));
await page.locator('.pkm-gu button:has-text("Continuer")').click({ timeout: 6000 }).catch(() => {});
await page.waitForSelector('.pkm-gu', { state: 'detached', timeout: 6000 }).catch(() => {});
await page.screenshot({ path: shot('locks-grade-fiche.png'), fullPage: true });
await page.evaluate(() => window.__pkm.setState({ gradeIx: 0 })); await page.waitForTimeout(400);
ok('Recrue : aucun « Nouveau » (premier grade)', (await page.locator('section[aria-label="Avantages du grade"] .pkm-gr-new').count()) === 0);
ok('aucune erreur JS', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log('Erreurs :', errors);
await browser.close();
