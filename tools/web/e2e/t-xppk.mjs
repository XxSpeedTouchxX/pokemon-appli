// 2026-11-08 : 2XP PK, gains doublés au Booster PK et à pile ou face ; boutons « Tu dois attendre … pour rejouer » des
// jeux. 2026-11-09 : les 2XP se gagnent dans la boîte mystère (300 PA), avec 20 scans bonus, 300 PK et 3 légendaires.
import { withFonts, launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const N = t => String(t).replace(/[\s  ]+/g, ' ').trim();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); await withFonts(ctx);
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?debug', { waitUntil: 'load' }); await page.waitForTimeout(1200);
await page.evaluate(() => { window.__pkm.setState({ pa: 3000, pk: 0, pkOwn: [1, 4, 7, 25] }); window.__pkm.tab('pkshop'); }); await page.waitForTimeout(700);
// Boîte mystère (2026-11-09) : les 2XP ne s'achètent plus, ils se gagnent dans la boîte (1 000 PA).
const sec = page.locator('section[aria-label="Boîte mystère"]');
// Boîte payée en PA réservée au DropiPass (2026-12-29, porteur) ; une boîte offerte s'ouvre sans.
await page.evaluate(() => window.__pkm.setState({ myFree: 1 })); await page.waitForTimeout(200);
ok('sans DropiPass : boîte mystère « Réservé au DropiPass », pas de bouton d’achat, boîte offerte ouvrable', (await sec.locator('button:has-text("Réservé au DropiPass")').count()) === 1 && (await sec.locator('.pkm-my-buy').count()) === 0 && (await sec.locator('button:has-text("Ouvrir ma boîte offerte")').count()) === 1);
// Boîte offerte : toujours 2XP PK 2 jours, sans tirage (2026-12-31, porteur), même si un autre lot est forcé.
ok('boîte offerte : « 2XP PK 2 jours » annoncé sur le bouton', /Ouvrir ma boîte offerte · 2XP PK 2 jours/.test(N(await sec.locator('.pkm-my-free').innerText())));
const g0 = await page.evaluate(() => { window.__myLot = 'kyogre'; const s = window.__pkm.st(); return { pa: s.pa, sc: s.scanBonus | 0 }; });
await sec.locator('.pkm-my-free').scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('mystery-offerte.png') });
await sec.locator('.pkm-my-free').click(); await page.waitForTimeout(4400);
const gT = N(await page.locator('.pkm-mx').innerText()); await page.screenshot({ path: shot('mystery-offerte-lot.png') });
await page.locator('.pkm-mx').click(); await page.waitForTimeout(400);
const g1 = await page.evaluate(() => { const s = window.__pkm.st(); window.__myLot = null; return { pa: s.pa, sc: s.scanBonus | 0, f: s.myFree, h: (Date.parse(s.xpUntil) - Date.now()) / 36e5, ky: (s.pkOwn || []).indexOf(382) >= 0 }; });
ok('boîte offerte ouverte : 2XP PK pendant 2 jours et rien d’autre (' + JSON.stringify(g1) + ')', /2XP PK/i.test(gT) && /2 jours/.test(gT) && Math.abs(g1.h - 48) < 0.1 && g1.pa === g0.pa && g1.sc === g0.sc && g1.f === 0 && !g1.ky);
await page.evaluate(() => window.__pkm.setState({ xpUntil: '' })); await page.waitForTimeout(200);
await sec.locator('.pkm-shop-lockbtn').click(); await page.waitForTimeout(500);
const lwT = N(await page.locator('section[aria-label="Accès verrouillé"]').innerText());
ok('fenêtre « La boîte mystère est réservée au DropiPass », sans grade', /La boîte mystère est réservée au DropiPass/.test(lwT) && !/grade/i.test(lwT));
await page.screenshot({ path: shot('mystery-verrou.png') });
await page.locator('section[aria-label="Accès verrouillé"] button:has-text("Compris")').click();
await page.evaluate(() => { window.__pkm.dpOpen = () => true; window.__pkm.setState({ myFree: 0 }); }); await page.waitForTimeout(300);
ok('plus d’offres 2XP à acheter ; boîte mystère à 1 000 PA, coffre en bois et fer, choix du porteur (2026-11-10)', (await page.locator('.pkm-xp-offer').count()) === 0 && (await sec.count()) === 1 && /1 000 PA/.test(N(await sec.innerText())) && (await sec.locator('img.pkm-my-art-b[src="img/mybox/coffre-bois-base.svg"]').count()) === 1 && (await sec.locator('img.pkm-my-art-l').count()) === 1);
// Liste repliée à l'arrivée (2026-12-28, porteur), ouverte par « Voir les lots et leurs chances ».
ok('à l’arrivée : chances repliées, bouton « Voir les lots et leurs chances »', (await sec.locator('.pkm-my-odds').count()) === 0 && (await sec.locator('button:has-text("Voir les lots et leurs chances")').count()) === 1);
await page.screenshot({ path: shot('mystery-repliee.png') });
await sec.locator('button:has-text("Voir les lots et leurs chances")').click(); await page.waitForTimeout(200);
const pos = await sec.evaluate(el => { const u = el.querySelector('.pkm-my-odds'), b = el.querySelector('.pkm-my-buy'); return !!(u && b && (u.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)); });
ok('un appui : chances dépliées, au-dessus du bouton d’achat, bouton « Masquer les chances »', pos && (await sec.locator('button:has-text("Masquer les chances")').count()) === 1);
const sum = async () => (await sec.locator('.pkm-my-odds').first().locator('li > b').allInnerTexts()).reduce((t, x) => t + Number(x.replace(/[^\d,]/g, '').replace(',', '.')), 0);
const odds = N(await sec.locator('.pkm-my-odds').innerText());
ok('lots et chances affichés : ' + odds.slice(0, 60) + '…', /2XP PK · 3 jours 25 %/.test(odds) && /2XP PK · 7 jours 15 %/.test(odds) && /2XP PK · 10 jours 10 %/.test(odds) && /2XP PA · 7 jours 15 %/.test(odds) && !/300 PK/.test(odds) && /20 scans bonus 20 %/.test(odds) && /Kyogre 5 %/.test(odds) && /Groudon 5 %/.test(odds) && /Rayquaza 5 %/.test(odds));
ok('un logo devant chaque lot (double gemme des 2XP PK et PA, scanner, Pokémon)', (await sec.locator('.pkm-my-odds li').count()) === 8 && (await sec.locator('.pkm-my-odds .pkm-my-xpi').count()) === 4 && (await sec.locator('.pkm-my-odds .pkm-my-xpi img[src="img/brand/pa.svg"]').count()) === 2 && (await sec.locator('.pkm-my-odds .pkm-my-ico-scan').count()) === 1 && (await sec.locator('.pkm-my-odds img.pkm-my-ico-poke').count()) === 3);
await sec.locator('.pkm-my-odds').scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('mystery-odds.png') });
// Légendaires déjà au Pokédex (2026-11-11, porteur) : barrés, leurs chances vont sur un 2XP PK.
const oddsWith = async own => { await page.evaluate(o => window.__pkm.setState({ pkOwn: [1, 4, 7, 25].concat(o) }), own); await page.waitForTimeout(200); return N(await sec.locator('.pkm-my-odds').innerText()); };
let o1 = await oddsWith([383]);
ok('Groudon déjà au Pokédex : barré, 2XP PK 3 jours 30 %', (await sec.locator('.pkm-my-odds li.pkm-my-off').count()) === 1 && /Groudon ?· déjà au Pokédex/.test(o1) && /2XP PK · 3 jours · au lieu de 25 % 30 %/.test(o1));
o1 = await oddsWith([383, 382]);
ok('Groudon et Kyogre : 2XP PK 7 jours 25 %', (await sec.locator('.pkm-my-odds li.pkm-my-off').count()) === 2 && /2XP PK · 7 jours · au lieu de 15 % 25 %/.test(o1) && /2XP PK · 3 jours 25 %/.test(o1));
o1 = await oddsWith([382, 383, 384]);
ok('les 3 légendaires : 2XP PK 10 jours 25 %', (await sec.locator('.pkm-my-odds li.pkm-my-off').count()) === 3 && /2XP PK · 10 jours · au lieu de 10 % 25 %/.test(o1));
await sec.locator('.pkm-my-odds').scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('mystery-odds-legendaires.png') });
ok('les 3 légendaires : chacun à 0 %, total 100 %', /Kyogre ?· déjà au Pokédex 0 %/.test(o1) && Math.abs(await sum() - 100) < 1e-9);
await page.evaluate(() => window.__pkm.setState({ pkOwn: [1, 4, 7, 25] })); await page.waitForTimeout(200);
ok('total des chances : 100 %', Math.abs(await sum() - 100) < 1e-9);
await sec.locator('button:has-text("Masquer les chances")').click(); await page.waitForTimeout(200);
ok('liste repliable', (await sec.locator('.pkm-my-odds').count()) === 0 && (await sec.locator('button:has-text("Voir les lots")').count()) === 1);
await sec.locator('button:has-text("Ouvrir une boîte")').click(); await page.waitForTimeout(250);
const askT = N(await sec.locator('.pkm-xp-ask').innerText());
ok('confirmation d’ouverture : même liste des lots et chances (même repliée au-dessus)', (await sec.locator('.pkm-xp-ask .pkm-my-odds li').count()) === 8 && /2XP PK · 3 jours 25 %/.test(askT) && /Rayquaza 5 %/.test(askT));
await sec.locator('.pkm-xp-ask button:has-text("Annuler")').click(); await page.waitForTimeout(200);
await sec.locator('button:has-text("Voir les lots")').click(); await page.waitForTimeout(200);
await page.evaluate(() => { const p = window.__pkm.premOn; window.__premWas = p; window.__pkm.premOn = () => true; window.__pkm.setState({ t: Date.now() }); }); await page.waitForTimeout(250);
const op = N(await sec.locator('.pkm-my-odds').innerText());
ok('DropiPass : 2XP PA à 0 %, autres recalculés, total 100 %', /2XP PA · 7 jours ?· déjà doublés avec le DropiPass 0 %/.test(op) && /2XP PK · 3 jours · au lieu de 25 % 29,4 %/.test(op) && Math.abs(await sum() - 100) < 1e-9);
await page.evaluate(() => { window.__pkm.premOn = window.__premWas; window.__pkm.setState({ t: Date.now() }); }); await page.waitForTimeout(200);
const open = async lot => { await page.evaluate(l => { window.__myLot = l; }, lot); await sec.locator('button:has-text("Ouvrir une boîte")').click(); await page.waitForTimeout(250); await sec.locator('.pkm-xp-ask button:has-text("Ouvrir")').click(); await page.waitForTimeout(3400); };
await page.evaluate(() => { window.__chest = []; const f = window.__pkm.sfxChest; window.__pkm.sfxChest = function (ph, n) { window.__chest.push(ph + (n ? ':' + n : '')); return f.call(this, ph, n); }; });
await open('xp-7');
const fx = page.locator('.pkm-mx');
// Son du coffre (2026-11-14, porteur : « propose-moi plusieurs sons pour l'ouverture de coffre mystère ») : arrivée dès
// l'appui, puis ouverture avec le rang du lot (2XP PK 7 jours = gros lot, rang 2).
ok('son du coffre : arrivée puis ouverture (« ' + (await page.evaluate(() => window.__chest.join(', '))) + ' »)', (await page.evaluate(() => window.__chest.join(','))) === 'start,open:2');
ok('ouverture (d’après la vidéo du porteur) : écran du lot « 2XP PK », « 7 jours », « Touche pour continuer »', (await fx.count()) === 1 && /2XP PK/i.test(N(await fx.innerText())) && /7 jours/.test(N(await fx.innerText())) && /Touche pour continuer/i.test(N(await fx.innerText())) && (await fx.evaluate(e => e.classList.contains('pkm-mx-ready'))));
await page.screenshot({ path: shot('mystery-open.png') });
await fx.click(); await page.waitForTimeout(350); await page.waitForTimeout(300);
let st = await page.evaluate(() => ({ pa: window.__pkm.st().pa, u: window.__pkm.st().xpUntil }));
ok('1 000 PA débités, 2XP PK de 7 jours', st.pa === 2000 && Math.abs(Date.parse(st.u) - Date.now() - 7 * 864e5) < 6e4);
await open('xp-3'); await page.locator('.pkm-mx').click(); await page.waitForTimeout(300);
st = await page.evaluate(() => ({ pa: window.__pkm.st().pa, u: window.__pkm.st().xpUntil }));
ok('2ᵉ boîte : 3 jours ajoutés (10 jours en tout)', st.pa === 1000 && Math.abs(Date.parse(st.u) - Date.now() - 10 * 864e5) < 6e4);
ok('badge « 2XP » sur le solde de PK, plus de bandeau « 2XP PK actif »', (await page.locator('.pkm-xpb-pk').count()) === 1 && !/2XP PK actif/.test(N(await sec.innerText())));
await page.locator('.pkm-xpb-pk').click(); await page.waitForTimeout(700);
const tipBox = await page.locator('.pkm-xptip').boundingBox();
ok('appui sur le badge : carte « 2XP PK actif » qui descend du haut, temps restant en grand', !!tipBox && tipBox.y < 60 && /2XP PK actif/.test(await page.locator('.pkm-xptip').innerText()) && /Encore (9|10) j/.test(N(await page.locator('.pkm-xptip').innerText())));
// Logos jamais cachés : le badge est posé au-dessus du solde ; soldes de PK et de PA de la même taille.
const geo = await page.evaluate(() => { const b = s => document.querySelector(s).getBoundingClientRect(); return { x: b('.pkm-xpb-pk'), i: b('.pkm-bal-pk > img'), pk: b('.pkm-bal-pk'), pa: b('.pkm-pa-head .pkm-pa-bar') }; });
ok('badge au-dessus du logo des PK, sans le couvrir ; soldes PK et PA de même taille (' + Math.round(geo.pk.width) + '×' + Math.round(geo.pk.height) + ')', geo.x.bottom <= geo.i.top + 0.5 && Math.abs(geo.pk.width - geo.pa.width) < 1 && Math.abs(geo.pk.height - geo.pa.height) < 1);
await page.locator('.pkm-xptip').click(); await page.waitForTimeout(500);
ok('un toucher la referme', (await page.locator('.pkm-xptip').count()) === 0);
// Balayer vers le haut (2026-11-23, porteur) : la carte suit le doigt et s'en va ; un petit geste lent la laisse en place.
const ptr = (t, dy) => page.evaluate(([t, d]) => { const c = document.querySelector('.pkm-xptip'); if (!c) return '';
  const r = window.__sw || (window.__sw = c.getBoundingClientRect());
  c.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 + d }));
  return c.style.transform; }, [t, dy]);
const swipe = async (dy, slow) => { await page.evaluate(() => { window.__sw = null; }); await ptr('pointerdown', 0); if (slow) await page.waitForTimeout(400); await ptr('pointermove', dy / 2); const mid = await ptr('pointermove', dy); await ptr('pointerup', dy); return mid; };
await page.locator('.pkm-xpb-pk').click(); await page.waitForTimeout(700);
const small = await swipe(-16, true); await page.waitForTimeout(450);
ok('petit geste lent vers le haut : la carte suit le doigt puis revient (' + small + ')', /translateY\(-16/.test(small) && (await page.locator('.pkm-xptip').count()) === 1 && (await page.locator('.pkm-xptip').evaluate(e => e.style.transform)) === '');
const big = await swipe(-70); await page.waitForTimeout(500);
ok('balayage vers le haut : la carte s’en va (' + big + ')', /translateY\(-70/.test(big) && (await page.locator('.pkm-xptip').count()) === 0);
await page.locator('.pkm-xpb-pk').click(); await page.waitForTimeout(700);
await ptr('pointerdown', 0); await ptr('pointermove', 40); await ptr('pointerup', 40); await page.waitForTimeout(300);
ok('vers le bas : la carte ne bouge pas', (await page.locator('.pkm-xptip').count()) === 1 && (await page.locator('.pkm-xptip').evaluate(e => e.style.transform)) === '');
await page.locator('.pkm-xptip').click(); await page.waitForTimeout(500);
await page.evaluate(() => window.__pkm.setState({ pa: 2100 })); await page.waitForTimeout(150);
await open('xppa-7'); await page.locator('.pkm-mx').click(); await page.waitForTimeout(300);
st = await page.evaluate(() => ({ pa: window.__pkm.st().pa, u: window.__pkm.st().paXpUntil, pend: window.__pkm.st().paDay }));
ok('2XP PA · 7 jours : PA du jour doublés pendant 7 jours, badge « 2XP » sur le solde de PA', st.pa === 1100 && Math.abs(Date.parse(st.u) - Date.now() - 7 * 864e5) < 6e4 && (await page.locator('.pkm-xpb-pa').count()) === 1);
await open('kyogre'); await page.locator('.pkm-mx').click(); await page.waitForTimeout(300);
st = await page.evaluate(() => ({ pa: window.__pkm.st().pa, own: window.__pkm.st().pkOwn }));
ok('Kyogre gagné : débloqué dans le Pokédex', st.pa === 100 && st.own.indexOf(382) >= 0);
ok('lots : Kyogre « déjà au Pokédex »', /Kyogre ?· déjà au Pokédex/.test(N(await sec.locator('.pkm-my-odds').innerText())));
ok('100 PA : « Il te manque 900 PA »', /Il te manque 900 PA/.test(N(await sec.innerText())) && (await sec.locator('button:has-text("Ouvrir une boîte")').count()) === 0);
await page.evaluate(() => { window.__myLot = null; window.__pkm.setState({ pa: 1000 }); }); await page.waitForTimeout(200);
await sec.scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('xppk-shop.png') });
// Jeux : gains doublés.
await page.evaluate(() => window.__pkm.tab('market')); await page.waitForTimeout(700);
ok('Jeux : badge « 2XP » sur le solde, sans bandeau', (await page.locator('.pkm-xpb-pk').count()) === 1 && (await page.locator('.pkm-xp-live, .pkm-xp-live-gm').count()) === 0);
const boost = page.locator('section[aria-label="Booster PK"]');
await boost.locator('button:has-text("Ouvrir mon booster")').click(); await page.waitForTimeout(5200); // révélation (2,15 s), puis gemmes qui volent jusqu'au solde (pkFlyGain)
const g = await page.evaluate(() => ({ pk: window.__pkm.st().pk, mul: window.__pkm.st().games.bMul }));
ok('booster pendant le 2XP : gain doublé (' + g.pk + ' PK)', g.mul === 2 && [60, 100, 200, 400, 1000].indexOf(g.pk) >= 0 && /2XP PK/.test(await boost.innerText()));
// Bouton d'attente : « Tu dois attendre … pour rejouer », message du grade.
const btn = boost.locator('button.pkm-gm-go-no');
ok('bouton d’attente rouge avec sablier', (await btn.count()) === 1 && (await btn.locator('.pkm-gm-hg').count()) === 1 && /Tu dois attendre \d+ h \d+ pour rejouer/.test(N(await btn.innerText())));
await page.evaluate(() => window.__pkm.setState({ toast: null })); await page.waitForTimeout(200);
await btn.click(); await page.waitForTimeout(150);
const shake = await btn.evaluate(b => b.classList.contains('pkm-gm-go-shake'));
const said = await page.locator('div[role="status"]').allInnerTexts();
ok('appui : le bouton vibre, sans message en dessous', shake && !said.some(t => /Tu dois attendre/.test(t)));
await page.screenshot({ path: shot('xppk-games.png') });
ok('aucune erreur JS', errors.length === 0);
console.log(res.join('\n')); if (errors.length) console.log('Erreurs :', errors);
await browser.close();
