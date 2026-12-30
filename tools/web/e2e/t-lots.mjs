// 2026-11-09 : lots en quantité limitée (« Plus que N ce mois-ci », « Épuisé » et compte à rebours), un achat direct
// par compte et par mois, tirage mensuel d'une carte choisie dans la fiche du ticket, cartes chargées depuis le panneau
// Admin ; 2XP PK offert le premier mois du Premium (avantage affiché). Sur l'appareil (sans serveur).
import { withFonts, launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const N = t => String(t).replace(/[\s  ]+/g, ' ').trim();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); await withFonts(ctx);
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?tksoon=0&debug', { waitUntil: 'load' }); await page.waitForTimeout(1200);

// A. Calendrier : prochain tirage le 1er du mois suivant à 20 h (heure de Paris).
const cal = await page.evaluate(() => {
  const app = window.__pkm, d = new Date(app.shopDrawAt(app.st()));
  const p = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  return { p: p, future: d.getTime() > Date.now(), soon: d.getTime() - Date.now() < 32 * 864e5 };
});
ok('prochain tirage : le 1er à 20 h, dans moins d’un mois (' + cal.p + ')', /^1 /.test(cal.p) && /20:00/.test(cal.p) && cal.future && cal.soon);

// B. Achats directs : stock et un achat par mois.
// PK shop réservé au DropiPass (2026-12-29, porteur) : joueur abonné pour ces essais.
await page.evaluate(() => { window.__pkm.dpOpen = () => true; window.__pkm.setState({ pk: 100000, shopLots: [], tickets: {} }); window.__pkm.tab('pkshop'); }); await page.waitForTimeout(700);
const boosterCard = page.locator('section.pkm-shop-item[aria-label="Booster de la série du moment"]');
ok('booster : « Plus que 10 ce mois-ci » et 10 points', /Plus que 10 ce mois-ci/.test(N(await boosterCard.innerText())) && (await boosterCard.locator('.pkm-stock-dot-on').count()) === 10);
// Booster à 15 000 PK (2026-12-30) ; item rare et ETB « Bientôt disponible » à la place du stock et de « Épuisé » (2026-11-25, porteur).
ok('booster : 15 000 PK', /15 000\s*PK/.test(N(await boosterCard.innerText())));
for (const name of ['Item semi-rare', 'Item rare']) {
  const card = page.locator('section.pkm-shop-item[aria-label="' + name + '"]'), txt = N(await card.innerText());
  ok(name + ' : « Bientôt disponible », sans stock, sans « Épuisé » ni compte à rebours, sans bouton d’achat', /Bientôt disponible/i.test(txt) && !/Épuisé|disponible jusqu’|Plus que/i.test(txt)
    && (await card.locator('.pkm-lotwait-soon').count()) === 1 && (await card.locator('.pkm-cdx').count()) === 0 && (await card.locator('button:has-text("Acheter")').count()) === 0 && (await card.locator('.pkm-shop-img-out').count()) === 1);
}
const pk0 = await page.evaluate(() => window.__pkm.st().pk);
await page.evaluate(() => window.__pkm.shopBuy('achat-etb-30'));
ok('ETB « Bientôt disponible » : achat refusé, aucun PK débité', (await page.evaluate(() => window.__pkm.st().pk)) === pk0 && !(await page.evaluate(() => (window.__pkm.st().tickets || {})['achat-etb-30'])));
await page.locator('section.pkm-shop-item[aria-label="Item rare"]').scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('lots-bientot.png') });
ok('rubrique : quantités limitées, 1 achat par mois, plus de « réassort » (2026-12-30)', /Quantités limitées ; 1 achat direct par compte et par mois/.test(N(await page.locator('.pkm-shop-head').allInnerTexts().then(a => a.join(' ')))) && !/réassort/i.test(N(await page.locator('main').innerText())));
ok('tickets : description du porteur', /Un tirage par mois pour chaque ticket avec une carte à gagner à chaque fois\./.test(N(await page.locator('main').innerText())));
ok('cadres des achats directs : aucun commentaire en bas', !/Achat direct, sans tirage|Tu choisis le type d’item/.test(N(await page.locator('main').innerText())));
await boosterCard.locator('button:has-text("Acheter")').click(); await page.waitForTimeout(300);
await boosterCard.locator('button:has-text("Confirmer")').click(); await page.waitForTimeout(900);
await page.locator('.pkm-lotfx-ok').click().catch(() => {}); await page.waitForTimeout(500);
let t = N(await boosterCard.innerText());
ok('après l’achat : « Plus que 9 ce mois-ci »', /Plus que 9 ce mois-ci/.test(t));
ok('« Tu as déjà fait ton achat du mois », prochain achat le 1er à 20 h, compte à rebours', /Tu as déjà fait ton achat du mois/.test(t) && /Prochain achat possible le 1er \S+ à 20 h/.test(t) && (await boosterCard.locator('.pkm-cdx[data-end]').count()) === 1 && (await boosterCard.locator('button:has-text("Acheter")').count()) === 0);
const pk1 = await page.evaluate(() => window.__pkm.st().pk);
await page.evaluate(() => window.__pkm.shopBuy('achat-booster'));
ok('2ᵉ achat direct le même mois : refusé, aucun PK débité', (await page.evaluate(() => window.__pkm.st().pk)) === pk1);
// Épuisé : 10 achats ce mois-ci (un mois plus tôt, ils ne comptent plus).
await page.evaluate(() => { const now = Date.now(); window.__pkm.setState({ shopLots: Array.from({ length: 10 }, (_, k) => ({ id: 'achat-booster', at: new Date(now - (k ? 50 : 0) * 864e5 - k * 1000).toISOString() })) }); }); await page.waitForTimeout(400);
ok('achats du mois dernier : plus comptés (Plus que 9)', /Plus que 9 ce mois-ci/.test(N(await boosterCard.innerText())));
await page.evaluate(() => { const now = Date.now(); window.__pkm.setState({ shopLots: Array.from({ length: 10 }, (_, k) => ({ id: 'achat-booster', at: new Date(now - k * 1000).toISOString() })) }); }); await page.waitForTimeout(400);
t = N(await boosterCard.innerText());
ok('10 achats ce mois-ci : « Épuisé », « Retour le 1er … à 20 h », compte à rebours', /Épuisé/i.test(t) && /Retour le 1er \S+ à 20 h/.test(t) && (await boosterCard.locator('.pkm-lotwait-out .pkm-cdx').count()) === 1 && (await boosterCard.locator('.pkm-shop-img-out').count()) === 1);
const c1 = await boosterCard.locator('.pkm-cdx [data-u="s"]').innerText(); await page.waitForTimeout(2300);
const c2 = await boosterCard.locator('.pkm-cdx [data-u="s"]').innerText();
ok('compte à rebours qui avance chaque seconde (' + c1 + ' → ' + c2 + ')', c1 !== c2);
await boosterCard.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('lots-epuise.png') });

// C. Tickets : carte choisie dans la fiche.
await page.evaluate(() => window.__pkm.setState({ shopLots: [] }));
const tiles = page.locator('.pkm-shop-tkrow .pkm-shop-tk');
ok('tuiles des tickets : ni étoiles ni « chaque mois » (2026-12-29, porteur)', (await tiles.count()) === 3 && (await tiles.locator('.pkm-rs, .pkm-shop-stars').count()) === 0 && !/chaque mois/i.test((await tiles.allInnerTexts()).join(' ')));
for (const [i, k, n] of [[0, 'ir', 'Bronze'], [1, 'sir', 'Argent'], [2, 'sir', 'Or']]) {
  await tiles.nth(i).click(); await page.waitForTimeout(800);
  const r = page.locator('.pkm-tks-lines .pkm-rs-' + k), g = await r.evaluate(e => ({ w: e.offsetWidth, h: e.offsetHeight, bg: getComputedStyle(e).backgroundImage.slice(0, 24) })).catch(() => ({}));
  ok('fiche ' + n + ' : symbole de rareté des cartes (' + JSON.stringify(g) + ')', g.w > 12 && g.h > 12 && /data:image\/svg/.test(g.bg));
  const dy = await r.evaluate(e => { const b = e.parentElement, t = document.createRange(); t.selectNodeContents([...b.childNodes].find(x => x.textContent.trim())); const a = t.getBoundingClientRect(), c = e.getBoundingClientRect(); return Math.abs((a.top + a.bottom) / 2 - (c.top + c.bottom) / 2); }).catch(() => 99);
  ok('fiche ' + n + ' : logo de rareté centré sur le texte (écart ' + dy.toFixed(1) + ' px)', dy < 1.2);
  const want = { Bronze: ['3 000', 'Une carte AR', '5 et 15'], Argent: ['5 000', 'Une carte ALT', '15 et 30'], Or: ['10 000', 'Une carte ALT', '30 et 50'] }[n], tx = N(await page.locator('.pkm-tks-sheet').innerText());
  ok('fiche ' + n + ' : ' + want.join(', ') + ' €, « Valeur de la carte » à la place de « Lots »', tx.includes(want[0]) && tx.includes(want[1]) && tx.includes('Entre ' + want[2] + ' €') && /Valeur de la carte/.test(tx) && !/\bLots\b/.test(tx));
  await page.screenshot({ path: shot('ticket-rs-' + n + '.png') });
  await page.locator('.pkm-tks-sheet button:has-text("Fermer")').last().click(); await page.waitForTimeout(800);
}
await tiles.first().click(); await page.waitForTimeout(800);
let sheet = page.locator('.pkm-tks-sheet');
t = N(await sheet.innerText());
ok('fiche Bronze : « Une carte AR », « Entre 5 et 15 € », « Chaque mois », « Le prochain tirage arrive bientôt »', /Une carte AR/.test(t) && /Entre 5 et 15 €/.test(t) && /Chaque mois/.test(t) && /Le prochain tirage arrive bientôt/.test(t) && !/1er à 20 h/.test(t));
ok('sans cartes annoncées : message, pas d’achat', /arrivent très bientôt/.test(t) && (await sheet.locator('button:has-text("Acheter un ticket")').count()) === 0);
await sheet.locator('button:has-text("Fermer")').last().click(); await page.waitForTimeout(800);
// Cartes chargées (comme le panneau Admin le ferait sur l'appareil).
await page.evaluate(() => {
  const app = window.__pkm, key = new Date(app.shopDrawAt(app.st())).toISOString();
  app.setState({ shopPrizes: { [key]: { 'ticket-bronze': [{ id: 'sv03.5-199', name: 'Dracaufeu-ex', info: '151 · 199/165 · Ultra Rare', img: '' }, { id: 'sv03.5-200', name: 'Mew-ex', info: '151 · 200/165 · Ultra Rare', img: '' }] } } });
});
await tiles.first().click(); await page.waitForTimeout(800);
sheet = page.locator('.pkm-tks-sheet');
ok('2 cartes à choisir', (await sheet.locator('.pkm-tkc').count()) === 2 && /Choisis ta carte/.test(N(await sheet.innerText())));
ok('pas de carte choisie : « Choisis d’abord ta carte »', (await sheet.locator('button:has-text("Choisis d’abord ta carte")').count()) === 1);
await sheet.locator('.pkm-tkc').nth(1).click(); await page.waitForTimeout(300);
ok('carte touchée : sélectionnée', (await sheet.locator('.pkm-tkc').nth(1).getAttribute('aria-pressed')) === 'true');
await sheet.locator('button:has-text("Acheter un ticket")').click(); await page.waitForTimeout(300);
ok('confirmation : « … pour « Mew-ex » ? »', /pour « Mew-ex » \?/.test(N(await sheet.innerText())));
await sheet.locator('.pkm-tks-two button:has-text("Confirmer")').click(); await page.waitForTimeout(2800);
const st = await page.evaluate(() => { const app = window.__pkm, s = app.st(); return { n: (s.tickets || {})['ticket-bronze'], mine: app.shopMine(s, 'ticket-bronze') }; });
ok('ticket acheté pour Mew-ex', st.n === 1 && st.mine['sv03.5-200'] === 1);
sheet = page.locator('.pkm-tks-sheet');
ok('fiche : « Ton choix » sur Mew-ex', /Ton choix/.test(N(await sheet.locator('.pkm-tkc').nth(1).innerText())));
t = N(await sheet.innerText());
ok('un ticket par mois : « Ticket déjà acheté », prochain ticket juste après le tirage, sans compte à rebours, plus de bouton d’achat', /Ticket déjà acheté/.test(t) && /Prochain ticket disponible juste après le tirage/.test(t) && (await sheet.locator('.pkm-lotwait-ok .pkm-cdx').count()) === 0 && (await sheet.locator('button:has-text("Acheter un ticket")').count()) === 0);
const tag = sheet.locator('.pkm-lotwait-ok b.pkm-tks-boughttag');
ok('« ✓ Ticket déjà acheté » en pastille verte (couleur du badge « acheté »)', (await tag.count()) === 1 && /Ticket déjà acheté/.test(await tag.innerText()) && (await tag.evaluate(e => getComputedStyle(e).backgroundColor)) === 'rgb(94, 224, 207)');
await tag.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('lots-ticket-deja-achete.png') });
const pkT = await page.evaluate(() => window.__pkm.st().pk);
await page.evaluate(() => window.__pkm.shopBuy('ticket-bronze', 'sv03.5-199'));
ok('2ᵉ ticket Bronze le même mois : refusé, aucun PK débité', (await page.evaluate(() => window.__pkm.st().pk)) === pkT);
ok('les tickets ne comptent pas comme l’achat direct du mois', (await page.evaluate(() => window.__pkm.shopMonthBuy(window.__pkm.st()))) === null);
await page.screenshot({ path: shot('lots-ticket.png') });
await sheet.locator('button:has-text("Fermer")').last().click(); await page.waitForTimeout(800);

// D. Panneau Admin › Cartes des tirages (sur l'appareil).
await page.evaluate(() => window.__pkm.setState({ admin: { on: true, hash: 'x', salt: 'y' }, admSheet: true, admPrzTk: 'ticket-argent' })); await page.waitForTimeout(600);
const adm = page.locator('section.pkm-admz');
ok('panneau Admin : rubrique « Cartes des tirages », 2 tirages et 3 tickets', (await adm.count()) === 1 && (await adm.locator('.pkm-admz-row').first().locator('button').count()) === 2 && (await adm.locator('.pkm-admz-row').nth(1).locator('button').count()) === 3);
ok('ticket Argent sans carte : prévenu', /Aucune carte pour ce ticket/.test(N(await adm.innerText())));
await page.waitForFunction(() => { try { return TCG.status === 'ready'; } catch (e) { return true; } }, null, { timeout: 30000 }).catch(() => {});
await adm.locator('input.pkm-admz-q').pressSequentially('pikachu', { delay: 20 }); await page.waitForTimeout(800);
const found = await adm.locator('button.pkm-admz-add').count();
ok('recherche « pikachu » dans la rareté ALT : ' + found + ' cartes, en grand sous la barre', found > 0 && (await adm.locator('ul.pkm-admz-found').innerText()).includes('Illustration spéciale rare') && (await adm.locator('ul.pkm-admz-found img').first().evaluate(e => e.getBoundingClientRect().width)) > 100);
await adm.locator('button.pkm-admz-add').first().click(); await page.waitForTimeout(500);
const argent = await page.evaluate(() => window.__pkm.shopPrizes(window.__pkm.st(), 'ticket-argent'));
ok('carte ajoutée au prochain tirage Argent', argent.length === 1 && /pikachu/i.test(argent[0].name));
await adm.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('lots-admin.png') });
await adm.locator('button.pkm-admz-x').first().click(); await page.waitForTimeout(400);
ok('carte retirée', (await page.evaluate(() => window.__pkm.shopPrizes(window.__pkm.st(), 'ticket-argent'))).length === 0);

// D2. PK shop : plus de barre « N tickets » sous les onglets ; ticket Bronze marqué « Acheté ».
ok('plus de barre des tickets entre « Magasin » et Premium', (await page.locator('main .pkm-shop-tk .pkm-tk-bar').count()) === 0);
ok('ticket Bronze : « Ticket déjà acheté »', /Ticket déjà acheté/.test(N(await page.locator('.pkm-shop-tkrow .pkm-shop-tk').first().innerText())));
// D3. Scans bonus : compteur à côté des scans du jour ; un appui en ajoute 20 quand ceux du jour sont finis.
await page.evaluate(() => window.__pkm.setState({ admSheet: false, admin: { on: false }, scanBonus: 40, scanDay: new Date().toISOString().slice(0, 10), scanN: 0 }));
await page.goto(E2E + '/?tksoon=0&debug&start=scan', { waitUntil: 'load' }); await page.waitForTimeout(1200);
const bonus = page.locator('button.pkm-scan-bonus');
ok('scan : compteur « +40 » à côté des scans disponibles', (await bonus.count()) === 1 && /\+40/.test(await bonus.innerText()));
await bonus.click(); await page.waitForTimeout(300);
ok('scans du jour pas finis : rien n’est pris', (await page.evaluate(() => window.__pkm.st().scanBonus)) === 40);
await page.evaluate(() => window.__pkm.setState({ scanN: 999, scanDay: (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })() })); await page.waitForTimeout(300);
const q0 = await page.evaluate(() => window.__pkm.scanQuota().left);
await bonus.click(); await page.waitForTimeout(400);
const q1 = await page.evaluate(() => ({ left: window.__pkm.scanQuota().left, bonus: window.__pkm.st().scanBonus }));
ok('scans du jour finis : un appui ajoute 20 scans (' + q0 + ' → ' + q1.left + '), compteur à +20', q0 === 0 && q1.left === 20 && q1.bonus === 20 && /\+20/.test(await bonus.innerText()));
await page.screenshot({ path: shot('scan-bonus.png') });
// E. Premium : « Double XP PK offert dès le premier mois » dans les avantages.
await page.evaluate(() => window.__pkm.setState({ admSheet: false, admin: { on: false } })); await page.waitForTimeout(300);
await page.evaluate(() => window.__pkm.premOpen()); await page.waitForTimeout(1200);
ok('offre Premium : « Double XP PK offert dès le premier mois », « Soutenir Dropicards » avec le cœur dans la main', /Double XP PK offert dès le premier mois/.test(N(await page.locator('.pkm-prem-perks').innerText())) && /Soutenir Dropicards Pour vous offrir encore plus de lots/.test(N(await page.locator('.pkm-prem-perks').innerText())) && (await page.locator('svg.pkm-prem-heart').count()) === 1);
ok('prix : 9,99 € par mois, 69,99 € par an', /69,99 €/.test(N(await page.locator('section[aria-label="DropiPass"]').innerText())) && /9,99 €/.test(N(await page.locator('section[aria-label="DropiPass"]').innerText())));
ok('aucune erreur JS', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log('Erreurs :', errors);
await browser.close();
