// Notifications (2026-10-29, demande du porteur) : pastille « 1 » sur le solde de PA quand les PA du jour attendent ;
// Mon profil › « Notifications » : quatre interrupteurs (PA, Booster PK, pièce, sorties et boutiques), cochés par
// défaut, enregistrés ; rappels calculés sur l'appareil, une notification du téléphone par rappel (si autorisée) et le
// nombre de rappels sur l'icône de l'app. Notifications et pastille de l'icône espionnées (aucune vraie notification).
import { launch, BASE as E2E, shot } from './helpers.mjs';
const KEY = 'pkm-collection-v1';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
await ctx.addInitScript(() => {
  window.__nt = { shown: [], badge: [] };
  class FakeN { constructor(t, o) { window.__nt.shown.push(t + ' | ' + (o && o.body)); } }
  FakeN.permission = 'granted'; FakeN.requestPermission = () => Promise.resolve('granted');
  window.Notification = FakeN;
  try { Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true }); } catch (e) { /* rien */ }
  navigator.setAppBadge = n => { window.__nt.badge.push(n); return Promise.resolve(); };
  navigator.clearAppBadge = () => { window.__nt.badge.push(0); return Promise.resolve(); };
});
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
const BASE = E2E + '/?today=2026-11-02&debug';
await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(1200);
// PA du jour en attente (dernier jour récupéré : la veille) ; booster ouvert il y a 2 jours ; pièce lancée à l'instant.
await page.evaluate(k => {
  const d = JSON.parse(localStorage.getItem(k) || '{}');
  d.tuto = 'done'; d.paDay = '2026-11-01'; d.paStreak = 1; delete d.notif; delete d.notifDone;
  d.games = { boosterAt: new Date(Date.now() - 2 * 86400000).toISOString(), coinAt: new Date().toISOString() };
  localStorage.setItem(k, JSON.stringify(d));
}, KEY);
await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(1500);
const dot = page.locator('header .pkm-pa-dot').first();
ok('pastille « ' + (await dot.textContent().catch(() => '')).trim() + ' » sur le solde de PA', (await dot.count()) >= 1 && (await dot.textContent()).trim() === '1');
const dotStyle = await dot.evaluate(e => { const c = getComputedStyle(e); return c.color + ' / ' + c.backgroundColor; });
ok('pastille rouge, chiffre blanc (' + dotStyle + ')', dotStyle === 'rgb(255, 255, 255) / rgb(194, 24, 7)');
// Rappels : PA et booster prêts (pièce pas encore). App à l'écran (2026-11-22, porteur : « j'ai les notifs dès que je me
// connecte et je ne veux pas ça ») : aucune notification du téléphone, seulement la pastille 2 sur l'icône.
await page.waitForTimeout(3500);
const nt1 = await page.evaluate(() => JSON.parse(JSON.stringify(window.__nt)));
ok('ouverture de l’app : aucune notification du téléphone (' + (nt1.shown.join(' ; ') || 'aucune') + ')', nt1.shown.length === 0);
ok('pastille de l’icône de l’app : ' + nt1.badge.join(','), nt1.badge[nt1.badge.length - 1] === 2);
ok('rappels déjà prêts notés comme vus (PA, booster)', await page.evaluate(() => { const d = window.__pkm.st().notifDone || {}; return !!d.pa && !!d.booster; }));
// App en arrière-plan, téléphone sans les notifications du serveur : un nouveau booster prêt est annoncé ici.
await page.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  const g = Object.assign({}, window.__pkm.st().games, { boosterAt: new Date(Date.now() - 3 * 86400000).toISOString() });
  window.__pkm.setState({ games: g, pushOn: false }); window.__pkm.notifTick();
}); await page.waitForTimeout(200);
const nt2 = await page.evaluate(() => window.__nt.shown.slice());
ok('app en arrière-plan, sans le serveur : « Booster PK prêt » annoncé (' + nt2.join(' ; ') + ')', nt2.length === 1 && /Booster PK prêt/.test(nt2[0]));
// Une seule fois par rappel : rien de plus au tick suivant.
await page.evaluate(() => window.__pkm.notifTick()); await page.waitForTimeout(200);
ok('pas de doublon au rappel suivant', (await page.evaluate(() => window.__nt.shown.length)) === 1);
// Téléphone inscrit aux notifications du serveur : c'est lui qui prévient, rien en double ici.
await page.evaluate(() => {
  const g = Object.assign({}, window.__pkm.st().games, { boosterAt: new Date(Date.now() - 4 * 86400000).toISOString() });
  window.__pkm.setState({ games: g, pushOn: true }); window.__pkm.notifTick();
}); await page.waitForTimeout(200);
ok('téléphone inscrit au serveur : pas de notification calculée ici', (await page.evaluate(() => window.__nt.shown.length)) === 1);
await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); window.__pkm.setState({ pushOn: false }); });
// Mon profil › Notifications.
await page.click('header button[aria-label^="Ouvrir mon profil"], header .pkm-hh-me'); await page.waitForTimeout(900);
// Depuis le 2026-11-14 (porteur) : une ligne « Notifications » entre « Information sur les grades » et « Réglages »,
// qui ouvre une fenêtre glissée avec les 5 cases (Safari éclair ajouté).
ok('Mon profil : plus de rubrique Notifications dépliée', (await page.locator('section[aria-label="Notifications"]').count()) === 0);
const rows = await page.locator('nav[aria-label="Raccourcis du profil"] > button').evaluateAll(bs => bs.map(b => (b.querySelector('span span') || b).textContent.trim()));
const iG = rows.findIndex(t => /Information sur les grades/.test(t)), iN = rows.indexOf('Notifications'), iR = rows.indexOf('Réglages');
ok('ligne « Notifications » entre « Information sur les grades » et « Réglages » (' + rows.join(' / ') + ')', iG >= 0 && iN === iG + 1 && iR === iN + 1);
await page.locator('nav[aria-label="Raccourcis du profil"] button.pkm-nt-entry').click(); await page.waitForTimeout(700);
const sec = page.locator('section[aria-label="Notifications"]');
const sw = sec.locator('button[role="switch"]');
const labels = (await sw.allInnerTexts()).map(t => t.split('\n')[0]);
const checked = await sw.evaluateAll(bs => bs.map(b => b.getAttribute('aria-checked')).join(','));
ok('rubrique Notifications : ' + labels.join(' / ') + ' (' + checked + ')', labels.length === 6 && /^PA à récupérer$/.test(labels[0]) && /Booster PK/.test(labels[1]) && /Plus ou moins cher/.test(labels[2]) && /Safari éclair/.test(labels[3]) && /Sorties/.test(labels[4]) && /carte que je cherche/.test(labels[5]) && checked === 'true,true,true,true,true,true');
ok('état : « ' + (await sec.innerText()).split('\n').find(l => /autorisées|bloquées|Autorise/.test(l)) + ' »', /Notifications autorisées, quand l’app est ouverte/.test(await sec.innerText()) && /jamais entre 22 h et 9 h/.test(await sec.innerText()));
await sec.screenshot({ path: shot('notif-profil.png') });
// Décocher les PA : enregistré, plus de rappel de PA.
await sw.nth(0).click(); await page.waitForTimeout(300);
ok('PA décoché : ' + await sw.nth(0).getAttribute('aria-checked'), (await sw.nth(0).getAttribute('aria-checked')) === 'false');
// Message en bas de l'écran (2026-10-30, porteur : « Notifications refusées… » restait affiché) : il s'efface seul.
await page.evaluate(() => window.__pkm.setState({ toast: 'Notifications refusées : tu peux les autoriser dans les réglages du navigateur' }));
await page.waitForTimeout(300);
const shown = await page.locator('text=Notifications refusées').count();
await page.waitForTimeout(3300);
ok('message « Notifications refusées » effacé tout seul (' + shown + ' → ' + (await page.locator('text=Notifications refusées').count()) + ')', shown === 1 && (await page.locator('text=Notifications refusées').count()) === 0);
const due = await page.evaluate(() => window.__pkm.notifDue(window.__pkm.st()).map(d => d.key).join(','));
ok('rappels encore prêts : ' + due, due === 'booster');
// Safari éclair prêt (2026-11-14, porteur) : dernière partie il y a 2 jours (délai du grade dépassé) → rappel « safari ».
await page.evaluate(() => { const p = window.__pkm, s = p.st(); p.setState({ games: Object.assign({}, s.games || {}, { safariAt: new Date(Date.now() - 2 * 86400000).toISOString() }) }); });
const due2 = await page.evaluate(() => window.__pkm.notifDue(window.__pkm.st()).map(d => d.key + ':' + d.title).join(','));
ok('rappel Safari éclair prêt : ' + due2, /safari:Safari éclair prêt/.test(due2));
await page.waitForTimeout(1500);
await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(1500);
const st = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).notif, KEY);
ok('choix gardé après rechargement (' + JSON.stringify(st) + ')', st && st.pa === false);
// Mise en page : pas de défilement horizontal, interrupteurs assez grands.
await page.click('header .pkm-hh-me'); await page.waitForTimeout(900);
await page.locator('nav[aria-label="Raccourcis du profil"] button.pkm-nt-entry').click(); await page.waitForTimeout(700);
const lay = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, h: [...document.querySelectorAll('section[aria-label="Notifications"] button[role="switch"]')].map(b => Math.round(b.getBoundingClientRect().height)) }));
ok('pas de défilement horizontal (' + lay.over + ' px), lignes de ' + lay.h.join(', ') + ' px', lay.over <= 0 && lay.h.every(h => h >= 44));
console.log(res.join('\n'));
console.log(errors.length ? 'Erreurs : ' + errors.join(' | ') : 'aucune erreur');
await browser.close();
