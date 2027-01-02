// « Ma ligue » (ex-« Ma progression », 2026-11-08, porteur ; renommée le 2026-11-14 ; 2026-11-21 : 1ʳᵉ bulle du « Coin des dresseurs »,
// à gauche de « Ma vitrine », bannière de Jeux et onglet « Échanges » retirés) : saison et temps restant, carte du joueur (avatar,
// pseudo, emblème, PK de la saison (le total retiré le 2026-11-15), place), podium du top 3, classement avec grades, ma ligne hors du
// top, lots de la saison. Le classement du serveur (season_board, 013_saisons.sql) est imité.
const { launch, BASE: E2E, shot } = await import('./helpers.mjs');
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?debug', { waitUntil: 'load' }); await page.waitForTimeout(1500);
await page.evaluate(() => { window.__pkm.setState({ ligueTuto: 'done' }); window.__pkm.tab('market'); }); await page.waitForTimeout(700); // mini-tuto testé dans t-pl.mjs
ok('Jeux : plus de bannière « Ma ligue » (déplacée dans Le coin des dresseurs)', (await page.locator('button.pkm-pg-banner').count()) === 0);
ok('Pokédex : « Progression du Pokédex » (plus de doublon « Ma progression »)', (await page.locator('section[aria-label="Progression du Pokédex"]').count()) <= 1 && (await page.locator('section[aria-label="Ma progression"]').count()) === 0);
await page.locator('nav[aria-label="Navigation principale"] button[aria-label*="coin des dresseurs" i]').first().click(); await page.waitForTimeout(80);
ok('ouverture : saison, carte, classement et lots arrivent l’un après l’autre', await page.evaluate(() => ['.pkm-pg-season', '.pkm-pg-card', '.pkm-pg-board', '.pkm-pg-rewards'].map(q => parseFloat(getComputedStyle(document.querySelector(q)).animationDelay)).every((d, i, a) => d > 0 && (i === 0 || d > a[i - 1]))));
await page.screenshot({ path: shot('progress-entree.png') });
await page.waitForTimeout(700);
const ctabs = await page.locator('.pkm-coin-tabs [role="tab"]').evaluateAll(bs => bs.map(b => b.innerText.replace(/\s+/g, ' ').trim() + (b.getAttribute('aria-selected') === 'true' ? '*' : '')));
ok('Le coin des dresseurs : 4 bulles, « Ma ligue » choisie et à gauche de « Ma vitrine » (' + ctabs.join(' | ') + ')', ctabs.length === 4 && ctabs[0] === 'Ma ligue*' && ctabs[1] === 'La vitrine de nos partenaires' && /Parrainer un ami/.test(ctabs[2]) && /Calendrier JCC/.test(ctabs[3]));
const btabs = await page.locator('.pkm-pg-tabs [role="tab"]').allInnerTexts();
ok('Ma ligue : 2 onglets « Classement et récompenses » et « Mes missions », plus d’« Échanges » (' + btabs.join(' | ') + ')', btabs.length === 2 && /Classement et récompenses/.test(btabs[0]) && /Mes missions/.test(btabs[1]));
ok('page « Ma ligue » ouverte', (await page.locator('section.pkm-pg-card').count()) === 1);
const season = await page.locator('section.pkm-pg-season').innerText();
// Saison 1 « Commence bientôt » (2026-11-24, porteur : « lève le chrono ») : ni compte à rebours, ni dates, ni barre.
ok('saison 1 : « Commence bientôt », sans compte à rebours, dates ni barre (' + season.replace(/\s+/g, ' ') + ')', /Saison 1/.test(season) && /Commence bientôt/.test(season) && !/Se termine/.test(season) && !/novembre|janvier/.test(season) && /100 dresseurs/.test(season) && (await page.locator('.pkm-pg-sbar').count()) === 0);
ok('sans serveur : carte sans place, invitation à se connecter', /Connecte-toi pour voir ta place/.test(await page.locator('section.pkm-pg-card').innerText()));
// Lots susceptibles de changer (2027-01-02, porteur) : juste au-dessus des lots, seulement avant le départ de la saison.
ok('avant la saison : « Les lots sont susceptibles de changer… » juste au-dessus du premier lot', await page.evaluate(() => { const w = document.querySelector('.pkm-pg-rewards .pkm-pg-rwwarn'); return !!w && /Les lots sont susceptibles de changer avant le commencement officiel de la saison\./.test(w.innerText) && w.nextElementSibling.classList.contains('pkm-pg-rw'); }));
await page.locator('.pkm-pg-rewards').scrollIntoViewIfNeeded(); await page.waitForTimeout(900); await page.locator('.pkm-pg-rwwarn').evaluate(e => e.scrollIntoView({ block: 'center' })); await page.screenshot({ path: shot('progress-lots-avertissement.png') });
// Classement du serveur imité : 40 joueurs, moi 34ᵉ.
await page.evaluate(() => {
  const top = Array.from({ length: 30 }, (_, i) => ({ rank: i + 1, pseudo: ['SachaDuBourg', 'Ondine', 'PierreRoc', 'Flora', 'Régis'][i] || 'Dresseur' + (i + 1), grade: Math.max(0, 5 - Math.floor(i / 6)), pk: 52000 - i * 1500, me: false }));
  top[0].avatar = { skin: 's2', face: 'ovale', eyes: 'grands', hair: 'long', hc: 'roux', outfit: 'cape', bg: 'holo', pos: 'right', size: 100, poke: 25 };
  top[4].avatar = { skin: 's7', hair: 'pics', hc: 'noir', outfit: 'maillot', bg: 'nuit', pos: 'left', poke: 6 };
  window.__pkm.setState({ progBoard: { season: { n: 1, start: '2026-11-07T23:00:00Z', end: '2027-01-06T23:00:00Z' }, players: 40, top: top, me: { rank: 34, pk: 4200 }, pk_total: 12850, grade: 2 }, progAt: Date.now() });
});
await page.waitForTimeout(400);
ok('serveur au départ d’origine (8 novembre) : toujours « Commence bientôt »', /Commence bientôt/.test(await page.locator('section.pkm-pg-season').innerText()) && (await page.locator('.pkm-pg-sbar').count()) === 0);
// Départ fixé dans Studio (requetes_saison.sql) : l'app suit le serveur toute seule.
const seasonAt = async (start, end) => { await page.evaluate(([a, b]) => window.__pkm.setState({ progBoard: Object.assign({}, window.__pkm.st().progBoard, { season: { n: 1, start: a, end: b } }) }), [start, end]); await page.waitForTimeout(250); return (await page.locator('section.pkm-pg-season').innerText()).replace(/\s+/g, ' '); };
const fut = new Date(Date.now() + 6 * 86400000 + 4 * 3600000), futEnd = new Date(fut.getTime() + 60 * 86400000);
const sFut = await seasonAt(fut.toISOString(), futEnd.toISOString());
ok('départ fixé plus tard : « Commence le … » et « Dans 6 j 4 h », sans barre (' + sFut + ')', /Commence le \d/.test(sFut) && /Dans 6 j [34] h/.test(sFut) && (await page.locator('.pkm-pg-sbar').count()) === 0);
const past = new Date(Date.now() - 2 * 86400000), pastEnd = new Date(past.getTime() + 60 * 86400000);
const sPast = await seasonAt(past.toISOString(), pastEnd.toISOString());
ok('départ passé : « Se termine dans 57 j », dates et barre (' + sPast + ')', /Se termine dans 5[78] j/.test(sPast) && / au /.test(sPast) && /60 jours/.test(sPast) && (await page.locator('.pkm-pg-sbar').count()) === 1);
ok('saison commencée : plus d’avertissement sur les lots', (await page.locator('.pkm-pg-rwwarn').count()) === 0);
await seasonAt('2026-11-07T23:00:00Z', '2027-01-06T23:00:00Z');
const card = await page.locator('section.pkm-pg-card').innerText();
ok('carte : place #34 sans le nombre total de joueurs, PK de la saison 4 200, plus de total (2026-11-15)', /#34/.test(card) && !/joueur|sur \d/i.test(card) && /4\s200/.test(card) && !/12\s850/.test(card) && !/au total/.test(card));
ok('carte : grade écrit à côté du pseudo, plus d’emblème posé sur l’avatar (2027-01-02, porteur)', /Collectionneur/.test(card) && (await page.locator('section.pkm-pg-card .pkm-pg-ava img').count()) === 1);
ok('carte : « Encore 4 places pour le top 30 »', /Encore 4 places pour le top 30/.test(card));
await page.screenshot({ path: shot('progress-carte.png') });
const pods = await page.locator('.pkm-pg-pod').evaluateAll(ps => ps.map(p => p.className + '|' + p.querySelector('.pkm-pg-ppseudo').textContent));
ok('podium : 2ᵉ à gauche, 1ᵉʳ au centre (coupe), 3ᵉ à droite', pods.length === 3 && /pod-2/.test(pods[0]) && /pod-1\b/.test(pods[1]) && /SachaDuBourg/.test(pods[1]) && /pod-3/.test(pods[2]));
ok('podium : coupe et médailles dessinées', (await page.locator('.pkm-pg-pod img.pkm-pg-medal[src="img/rank/1.svg"]').count()) === 1 && (await page.locator('.pkm-pg-pod img.pkm-pg-medal[src="img/rank/3.svg"]').count()) === 1);
ok('avatars des joueurs : podium (1ᵉʳ) et liste (5ᵉ), emblème sinon', (await page.locator('.pkm-pg-pod-1 .pkm-pg-ava-pod').count()) === 1 && (await page.locator('ol.pkm-pg-list > li').nth(1).locator('.pkm-pg-ava-m').count()) === 1 && (await page.locator('ol.pkm-pg-list > li').nth(0).locator('.pkm-pg-ava-m').count()) === 0);
ok('classement : 4ᵉ à 30ᵉ avec le grade à côté du pseudo', (await page.locator('ol.pkm-pg-list > li').count()) === 27 && /Flora/.test(await page.locator('ol.pkm-pg-list > li').first().innerText()));
ok('ma ligne en bas (34ᵉ), en jaune', (await page.locator('section[aria-label="Classement général"] > .pkm-pg-me').count()) === 1 && /34/.test(await page.locator('section[aria-label="Classement général"] > .pkm-pg-me').innerText()));
await page.locator('section[aria-label="Classement général"]').scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('progress-podium.png') });
const rw = await page.locator('section[aria-label="Lots de la saison"]').innerText();
// Grille du 2026-12-30 (porteur) : 3, 2 puis 1 booster ; 1 mois de DropiPass aux 4ᵉ et 5ᵉ ; plus aucun ticket.
ok('lots (grille du porteur, 2026-12-30) : 3, 2, 1 boosters, puis 1 mois de DropiPass ; rien après la 5ᵉ place', /1ʳᵉ place\s+3 boosters Règne Delta/.test(rw) && /2ᵉ place\s+2 boosters Règne Delta/.test(rw) && /3ᵉ place\s+1 booster Règne Delta/.test(rw)
  && /4ᵉ et 5ᵉ place\s+1 mois de DropiPass offert/.test(rw) && !/ticket|6ᵉ|10ᵉ|50 joueurs/i.test(rw) && /5 premiers/.test(rw));
const vis = await page.locator('section[aria-label="Lots de la saison"] .pkm-pg-rwvis').evaluateAll(els => els.map(e => e.querySelectorAll('img[src$="shop-booster-regne-delta.webp"]').length + 'b' + (e.querySelector('.pkm-pg-rwdp img[src$="dropipass-2b.svg"]') ? '+DP' : '') + ((e.querySelector('.pkm-shop-ticket-in') || {}).textContent || '')));
ok('lots : visuels 3, 2, 1 boosters puis DropiPass (' + vis.join(', ') + ')', vis.join(',') === '3b,2b,1b,0b+DP');
const bimg = await page.locator('section[aria-label="Lots de la saison"] .pkm-pg-rwimg img').evaluateAll(els => els.every(e => e.naturalWidth > 0));
ok('lots : visuels des boosters chargés', bimg);
const s100 = page.locator('section.pkm-pg-100');
ok('départ à 100 dresseurs : « 100 » en grand et bouton « Inviter mes amis »', (await s100.count()) === 1 && /La saison commencera dès qu’il y aura\s+100\s+dresseurs/.test(await s100.innerText()) && parseFloat(await s100.locator('.pkm-pg-100-n b').evaluate(e => getComputedStyle(e).fontSize)) >= 48 && (await s100.locator('button.pkm-pg-100-go').count()) === 1);
// Lots alignés (2026-11-14, porteur) : tous les textes des lots commencent au même endroit.
const lx = await page.locator('section[aria-label="Lots de la saison"] .pkm-pg-rwt').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().left)));
ok('lots alignés : textes au même bord gauche (' + lx.join(', ') + ')', lx.length === 4 && new Set(lx).size === 1);
// Visuels sur 30 % de la largeur utile de chaque lot, textes sur le reste (2026-11-15, porteur).
const share = await page.locator('section[aria-label="Lots de la saison"] .pkm-pg-rw').evaluateAll(els => els.map(r => { const cs = getComputedStyle(r), w = r.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); return Math.round(r.querySelector('.pkm-pg-rwvis').getBoundingClientRect().width / w * 100); }));
ok('lots : visuels sur 30 % du cadre (' + share.join(', ') + ' %)', share.length === 4 && share.every(v => v >= 29 && v <= 31));
// Saison et onglets figés en haut : seul le contenu dessous défile.
const pin = await page.evaluate(async () => { const main = document.querySelector('#app main'), sea = document.querySelector('.pkm-pg-season'), tabs = document.querySelector('.pkm-pg-tabs');
  const m0 = main.getBoundingClientRect().top, s0 = sea.getBoundingClientRect().top; main.scrollTop = 900; await new Promise(r => setTimeout(r, 200));
  const s1 = sea.getBoundingClientRect().top, t1 = tabs.getBoundingClientRect().top, under = document.elementFromPoint(innerWidth / 2, tabs.getBoundingClientRect().top + 5);
  const out = { moved: main.scrollTop, s0: Math.round(s0 - m0), s1: Math.round(s1 - m0), tabsOk: !!(under && under.closest('.pkm-pg-tabs')) }; main.scrollTop = 0; return out; });
ok('saison et onglets figés en haut quand on fait défiler (' + JSON.stringify(pin) + ')', pin.moved > 300 && Math.abs(pin.s1 - pin.s0) <= 6 && pin.tabsOk);
await page.locator('section[aria-label="Lots de la saison"]').scrollIntoViewIfNeeded(); await page.screenshot({ path: shot('progress-lots.png') });
// Dans le top 5 : ma ligne dans la liste, message du lot.
await page.evaluate(() => { const b = window.__pkm.st().progBoard; b.top[4].me = true; b.me = { rank: 5, pk: b.top[4].pk }; window.__pkm.setState({ progBoard: Object.assign({}, b) }); });
await page.waitForTimeout(300);
ok('5ᵉ : « Dans le top 5 », ligne surlignée dans la liste, pas de ligne en plus', /Dans le top 5/.test(await page.locator('section.pkm-pg-card').innerText()) && (await page.locator('ol.pkm-pg-list > li > .pkm-pg-me').count()) === 1 && (await page.locator('section[aria-label="Classement général"] > .pkm-pg-me').count()) === 0);
// Zone des récompenses en PL (2026-12-21, porteur) : contour, étiquette, cœur enflammé, étincelles à l'entrée.
await page.evaluate(() => { try { localStorage.setItem('pkm-pg-zone', '0'); } catch (e) {} const b = window.__pkm.st().progBoard; b.top.forEach(e => { e.pl = e.pk; }); b.unit = 'pl'; b.top[4].me = false; b.top[14].me = true; b.me = { rank: 15, pl: b.top[14].pk }; window.__pkm.setState({ progBoard: Object.assign({}, b) }); });
await page.waitForTimeout(300);
await page.screenshot({ path: shot('progress-carte-pl.png') });
ok('carte : logo des PL agrandi (46 px, 2027-01-02, porteur)', (await page.locator('section.pkm-pg-card img.pkm-pg-unit').evaluate(e => e.offsetWidth)) === 46);
ok('15ᵉ en PL : pas de zone, logo PL normal', (await page.locator('section.pkm-pg-zone').count()) === 0 && (await page.locator('section.pkm-pg-card img.pkm-pg-unit[src="img/brand/pl.svg"]').count()) === 1);
await page.evaluate(() => { window.__sp = 0; new MutationObserver(m => m.forEach(r => r.addedNodes.forEach(n => { if (n.classList && n.classList.contains('pkm-pg-sparks')) window.__sp = n.children.length; }))).observe(document.body, { childList: true, subtree: true });
  const b = window.__pkm.st().progBoard; b.top[14].me = false; b.top[4].me = true; b.me = { rank: 5, pl: b.top[4].pk }; window.__pkm.setState({ progBoard: Object.assign({}, b) }); });
await page.waitForTimeout(500);
const zone = await page.evaluate(() => { const c = document.querySelector('section.pkm-pg-zone'); return c ? { tag: (c.querySelector('.pkm-pg-zonetag') || {}).textContent, img: c.querySelector('img.pkm-pg-unit').getAttribute('src'), outline: getComputedStyle(c).outlineColor, sp: window.__sp, mem: localStorage.getItem('pkm-pg-zone'), prize: c.querySelector('.pkm-pg-prize').textContent } : null; });
ok('5ᵉ en PL : zone des récompenses, cœur enflammé, contour turquoise, étincelles (' + JSON.stringify(zone) + ')', !!zone && zone.tag === 'Zone des récompenses' && zone.img === 'img/brand/pl-feu.svg' && /63, 224, 207/.test(zone.outline) && zone.sp === 26 && zone.mem === '1' && /un lot t’attend/.test(zone.prize));
await page.locator('section.pkm-pg-card').scrollIntoViewIfNeeded(); await page.waitForTimeout(150); await page.screenshot({ path: shot('progress-zone.png') });
await page.evaluate(() => { window.__sp = 0; window.__pkm.setState({ pgNow: Date.now() }); });
await page.waitForTimeout(400);
ok('carte : plus de texte « PL de la saison » au-dessus du logo, seulement le logo et le nombre (2026-12-21)', !/de la saison/.test(await page.locator('section.pkm-pg-card .pkm-pg-stats').innerText()) && /\d\s\d00/.test(await page.locator('section.pkm-pg-card .pkm-pg-stats').innerText()));
ok('déjà dans la zone : pas de nouvelle gerbe', await page.evaluate(() => window.__sp === 0));
// Aller sur les partenaires puis revenir sur « Ma ligue ».
await page.locator('.pkm-coin-tabs [role="tab"]', { hasText: 'La vitrine de nos partenaires' }).click(); await page.waitForTimeout(900);
ok('partenaires : la ligue disparaît', (await page.locator('section.pkm-pg-card').count()) === 0 && (await page.locator('section.pkm-prt').count()) === 1);
await page.locator('.pkm-coin-tabs [role="tab"]', { hasText: 'Ma ligue' }).click(); await page.waitForTimeout(900);
ok('retour sur « Ma ligue » : carte et classement', (await page.locator('section.pkm-pg-card').count()) === 1 && (await page.locator('section[aria-label="Classement général"]').count()) === 1);
// Ancienne adresse ?start=progress : ouvre Le coin des dresseurs sur Ma ligue.
await page.goto(E2E + '/?start=progress&debug', { waitUntil: 'load' }); await page.waitForTimeout(2200);
ok('?start=progress : Le coin des dresseurs, bulle Ma ligue', await page.evaluate(() => window.__pkm.st().screen === 'coin' && (window.__pkm.st().coinTab || 'lig') === 'lig') && (await page.locator('section.pkm-pg-card').count()) === 1);
ok('aucune erreur JavaScript', errors.length === 0);
if (errors.length) console.log(errors.join('\n'));
console.log(res.join('\n'));
await browser.close();
process.exit(res.some(l => l.startsWith('✗')) ? 1 : 0);
