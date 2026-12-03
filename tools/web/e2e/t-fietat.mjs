// Fiche d'une carte du classeur (2026-10-31, porteur) : « Déjà possédée ×N » à la place de « ×N dans ta collection » ;
// l'état de la carte avec sa bulle de couleur, modifiable à tout moment (Near Mint → Mint par erreur de saisie) ; le prix
// de la fiche et la pastille du classeur suivent l'état (cote Cardmarket × coefficient) ; enregistré sur l'appareil ;
// « Annuler » rend l'état d'avant. Lien « Voir sur Vinted ↗ » (2026-11-14) : carte, scellé, carte d'une extension.
import { launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
const URL = E2E + '/?today=2026-10-31';
await page.goto(URL + '&debug', { waitUntil: 'load' }); await page.waitForTimeout(2000);
await page.evaluate(() => window.__pkm.resetCollection('demo')); await page.waitForTimeout(1200);
await page.goto(URL, { waitUntil: 'load' }); await page.waitForTimeout(3000);
const SEC = 'section[aria-label="Mon classeur"]', TILE = SEC + ' button[aria-label^="Pikachu ex,"]';
const pill = async () => (await page.locator(TILE + ' .pkm-pill2').innerText()).replace(/\s+/g, ' ').trim();
const p0 = await pill();
ok('classeur : Pikachu ex « ' + p0 + ' »', /^99,00 € NM$/.test(p0.replace(/[  ]/g, ' ')));
await page.locator(TILE).click(); await page.waitForTimeout(800);
const fi = page.locator('section.pkm-fi');
const price = async () => (await fi.locator('.pkm-fi-price').innerText()).replace(/\s+/g, ' ').replace(/[  ]/g, ' ').trim();
const t0 = await price();
ok('fiche : « ' + t0 + ' »', /^99,00 € Prix du marché en Near Mint · Cardmarket Déjà possédée ×1$/.test(t0) && !/dans ta collection/.test(await fi.innerText()));
const chip = fi.locator('.pkm-fi-etat').first();
const c0 = (await chip.innerText()).replace(/\s+/g, ' ').replace(/[  ]/g, ' ').trim();
ok('état : bulle Near Mint et sa valeur (« ' + c0 + ' »)', /Near Mint NM/.test(c0) && /99,00 €/.test(c0) && /nm\.svg$/.test(await chip.locator('img').getAttribute('src')));
await page.screenshot({ path: shot('fietat-1.png') });
await chip.click(); await page.waitForTimeout(400);
const grid = fi.locator('.pkm-fi-etat-grid button');
const names = (await grid.allInnerTexts()).map(t => t.replace(/\s+/g, ' ').replace(/[  ]/g, ' ').trim());
ok('6 états avec leur valeur : ' + names.join(' | '), names.length === 6 && /^Mint 113,85 €$/.test(names[0]) && /^Poor 29,70 €$/.test(names[5]) && (await fi.locator('.pkm-fi-etat-grid button[aria-pressed="true"]').innerText()).includes('Near Mint'));
await page.screenshot({ path: shot('fietat-2.png') });
await fi.locator('.pkm-fi-etat-grid button[aria-label^="Mint"]').click(); await page.waitForTimeout(500);
const t1 = await price();
ok('Mint : le prix suit (« ' + t1 + ' »)', /^113,85 € Selon l’état · 99,00 € en Near Mint \(Cardmarket\) Déjà possédée ×1$/.test(t1) && (await fi.locator('.pkm-fi-etat-pick').count()) === 0);
ok('bulle Mint', /mt\.svg$/.test(await fi.locator('.pkm-fi-etat img').first().getAttribute('src')) && /Mint M/.test(await fi.locator('.pkm-fi-etat').first().innerText()));
ok('message « État modifié : Mint » avec « Annuler »', /État modifié : Mint/.test(await page.locator('div[role="status"]').first().innerText()) && /Annuler/.test(await page.locator('div[role="status"]').first().innerText()));
await page.screenshot({ path: shot('fietat-3.png') });
await page.locator('section.pkm-fi button[aria-label="Fermer"]').click(); await page.waitForTimeout(500);
ok('classeur : « ' + await pill() + ' »', /^113,85 € M$/.test((await pill()).replace(/[  ]/g, ' ')));
await page.waitForTimeout(1200);
await page.goto(URL, { waitUntil: 'load' }); await page.waitForTimeout(3000);
const saved = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('pkm-collection-v1')); return d.purchases.flatMap(a => a.lines).map(l => l.cond).filter(Boolean); });
ok('gardé après rechargement : « ' + await pill() + ' »', /^113,85 € M$/.test((await pill()).replace(/[  ]/g, ' ')) && saved.indexOf('MT') >= 0);
// Annuler : retour à Near Mint.
await page.locator(TILE).click(); await page.waitForTimeout(600);
await fi.locator('.pkm-fi-etat').first().click(); await page.waitForTimeout(300);
await fi.locator('.pkm-fi-etat-grid button[aria-label^="Near Mint"]').click(); await page.waitForTimeout(400);
ok('retour à Near Mint : « ' + await price() + ' »', /^99,00 € Prix du marché en Near Mint · Cardmarket Déjà possédée ×1$/.test(await price()));
await page.locator('div[role="status"] button:has-text("Annuler")').click(); await page.waitForTimeout(400);
ok('« Annuler » rend Mint : « ' + await price() + ' »', /^113,85 €/.test(await price()));
// Bloc « Prix du marché » (2026-11-14, porteur) : drapeau et flèche pour choisir la langue de la carte (français par
// défaut, japonais, anglais) ; 4 lignes Dropicards (cote Dropicards, Cardmarket × 1,25 depuis le 2026-12-02), Cardmarket (toutes langues :
// aucune source ouverte par langue), eBay et Vinted (estimations) ; dessous, seulement « Voir sur Cardmarket / eBay /
// Vinted », liens qui suivent la langue choisie.
const N = t => String(t || '').replace(/\s+/g, ' ').replace(/[  ]/g, ' ').trim();
const fm = fi.locator('section.pkm-fm');
await fm.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
const rowsOf = loc => loc.locator('.pkm-fm-row').evaluateAll(els => els.map(e => ({ tag: e.tagName, arrow: !!e.querySelector('.pkm-fm-ext svg'), see: e.querySelector('.pkm-fm-see') ? e.querySelector('.pkm-fm-see').innerText.trim() : '', target: e.getAttribute('target') || '', text: (e.querySelector('.pkm-fm-see') ? e.innerText.replace(e.querySelector('.pkm-fm-see').innerText, '') : e.innerText).replace(/\s+/g, ' ').replace(/[  ]/g, ' ').trim(), href: e.getAttribute('href') || '', logo: e.querySelector('.pkm-fm-logo img') ? e.querySelector('.pkm-fm-logo img').getAttribute('src') : '' })));
const linksOf = async loc => {
  const g = async c => loc.locator(c).getAttribute('href');
  const cm = await g('a.pkm-fm-cm'), eb = await g('a.pkm-fm-eb'), vt = await g('a.pkm-fm-vt');
  return { cm: cm, eb: new globalThis.URL(eb).searchParams.get('_nkw') || '', ebSold: /LH_Sold=1&LH_Complete=1/.test(eb) && /^https:\/\/www\.ebay\.fr\/sch\//.test(eb),
    vt: (new globalThis.URL(vt).searchParams.get('search_text') || '').replace(/\u00A0/g, ' '), vu: vt, vtOk: /^https:\/\/www\.vinted\.fr\/catalog\?search_text=[^&\s+]+$/.test(vt) && !/%20/.test(vt) };
};
const fmRows = await rowsOf(fm);
ok('prix du marché : 4 lignes Dropicards, Cardmarket, eBay, Vinted (« ' + fmRows.map(r => r.text).join(' | ') + ' »)', fmRows.length === 4 && /^Dropicards /.test(fmRows[0].text) && /^Cardmarket /.test(fmRows[1].text) && /^eBay /.test(fmRows[2].text) && /^Vinted /.test(fmRows[3].text));
const confBand = t => { const m = /(Confiance bonne|Confiance moyenne|Cote à confirmer) · (\d+) %/.exec(N(t)); if (!m) return false; const v = +m[2]; return m[1] === 'Confiance bonne' ? v >= 75 && v <= 100 : m[1] === 'Confiance moyenne' ? v >= 50 && v <= 74 : v >= 10 && v <= 49; };
ok('Dropicards : « Cote Dropicards » sans « Cardmarket × 1,25 », 99,00 €, confiance en %', /Cote Dropicards/.test(fmRows[0].text) && !/1,25/.test(fmRows[0].text) && / 99,00 €$/.test(fmRows[0].text) && confBand(fmRows[0].text));
ok('Cardmarket : 99,00 €, écrit « Toutes langues » (aucun prix par langue)', /^Cardmarket Toutes langues 99,00 €$/.test(fmRows[1].text));
// 2026-12-03 (porteur : « tout au même endroit ») : les lignes Cardmarket, eBay et Vinted sont les liens (flèche ↗),
// plus de boutons « Voir sur … » en dessous ; la ligne Dropicards reste une information.
ok('Cardmarket, eBay, Vinted : la ligne est le lien, « Voir sur … » + icône carrée (« ' + fmRows.slice(1).map(r => r.see).join(' / ') + ' ») ; Dropicards non', fmRows[0].tag === 'DIV' && !fmRows[0].arrow && !fmRows[0].see && ['Voir sur Cardmarket', 'Voir sur eBay', 'Voir sur Vinted'].every((t, i) => fmRows[i + 1].see === t) && fmRows.slice(1).every(r => r.tag === 'A' && r.arrow && r.target === '_blank' && /^https:/.test(r.href)) && (await fm.locator('a').count()) === 3);
ok('plus de boutons « Voir sur … » sous les prix', (await fm.locator('.pkm-fm-btns, a.pkm-fi-buy, a.pkm-fi-ebay, a.pkm-fi-vinted').count()) === 0);
ok('eBay ≈ 128,70 € (× 1,30) et Vinted ≈ 113,85 € (× 1,15), marqués « Estimation »', /^eBay Ventes réussies ≈ 128,70 € Estimation$/.test(fmRows[2].text) && /^Vinted Annonces en ligne ≈ 113,85 € Estimation$/.test(fmRows[3].text));
ok('détail Cardmarket, note d’explication, date et « Signaler » retirés', await fm.locator('.pkm-fm-detail, .pkm-fm-estnote, .pkm-fm-date, .pkm-fm-report').count() === 0);
const logos = await fm.locator('img').evaluateAll(els => els.map(e => ({ src: e.getAttribute('src'), w: e.naturalWidth })));
ok('logos chargés (' + logos.length + ')', ['cardmarket.svg', 'ebay.svg', 'vinted.svg', 'icon-192.png'].every(n => logos.some(l => l.src.split('?')[0].endsWith(n) && l.w > 0)) && logos.every(l => l.w > 0));
const geo = await fm.locator('.pkm-fm-row').evaluateAll(els => els.map(e => { const b = e.getBoundingClientRect(), a = e.querySelector('.pkm-fm-ext'), v = e.querySelector('.pkm-fm-v'); return { x: Math.round(b.left), w: Math.round(b.width), r: Math.round(b.right), ar: a ? Math.round(a.getBoundingClientRect().right) : null, vr: Math.round(v.getBoundingClientRect().right), h: Math.round(b.height), est: (() => { const c = e.querySelector('.pkm-fm-est-chip'); if (!c) return null; const cr = c.getBoundingClientRect(), vr2 = v.getBoundingClientRect(); return { below: cr.top >= vr2.bottom - 1 && cr.top - vr2.bottom <= 8, right: Math.abs(cr.right - vr2.right) <= 1.5, clear: !a || cr.bottom <= a.getBoundingClientRect().top - 2 }; })(), vtop: Math.round(v.getBoundingClientRect().top - b.top), sb: a ? Math.round(b.bottom - a.getBoundingClientRect().bottom) : null, ok: e.scrollWidth <= e.clientWidth + 1 }; }));
ok('4 bulles de même taille (' + geo.map(g => g.h).join(', ') + ' px), icônes alignées à droite, rien ne dépasse', geo.length === 4 && geo.every(g => g.x === geo[0].x && g.w === geo[0].w && g.h === geo[0].h && g.ok) && geo.slice(1).every(g => g.ar === geo[1].ar && g.ar <= g.r && Math.abs(g.vr - g.ar) <= 1 && g.sb >= 6 && g.sb <= 12));
ok('« Estimation » juste sous le prix d’eBay et de Vinted, au-dessus de « Voir sur … » (' + JSON.stringify(geo.map(g => g.est)) + ')', [2, 3].every(i => geo[i].est && geo[i].est.below && geo[i].est.right && geo[i].est.clear) && !geo[0].est && !geo[1].est);
// Langue de la carte : seulement le drapeau français, sans menu (2026-12-02, porteur).
const flag = fm.locator('.pkm-fm-lang');
ok('drapeau français seul à droite de « Prix du marché », sans menu de langue', await flag.count() === 1 && (await flag.evaluate(e => e.tagName)) === 'SPAN' && /française/.test(await flag.getAttribute('aria-label')) && !(await fm.locator('button.pkm-fm-lang, .pkm-fm-langs').count()));
const fr = await linksOf(fm);
ok('français : eBay et Vinted cherchent exactement « nom + numéro » (« ' + fr.eb + ' » / « ' + fr.vt + ' »), Cardmarket filtré en français', fr.ebSold && /^Pikachu ex/.test(fr.eb) && !/fr,français|\(/.test(fr.eb) && fr.eb === fr.vt && fr.vtOk && /Pikachu ex/.test(fr.vt) && !/pokemon/i.test(fr.vt) && /cardmarket\.com/.test(fr.cm) && (/language=2/.test(fr.cm) || /Search\?searchString=/.test(fr.cm)));
await fm.screenshot({ path: shot('fiche-marche.png') });
await page.locator('section.pkm-fi button[aria-label="Fermer"]').click(); await page.waitForTimeout(400);
// Produit scellé : la recherche est son nom.
await page.goto(URL + '&debug', { waitUntil: 'load' }); await page.waitForTimeout(2500);
const sid = await page.evaluate(() => { const c = window.__pkm.catalog().find(p => p.kind === 'sealed' || p.sealed || /ETB|Display|Coffret/i.test(p.name)); return c ? c.id : null; });
await page.evaluate(id => window.__pkm.fiOpen(id), sid); await page.waitForTimeout(800);
const sname = await page.evaluate(id => (window.__pkm.catalog().find(p => p.id === id) || {}).name || '', sid), sl = await linksOf(fi.locator('section.pkm-fm'));
ok('scellé (' + sname + ') : Vinted et eBay avec son nom (« ' + sl.vt + ' »)', !!sid && sl.vtOk && sl.vt === sname && sl.eb === sname);
await page.locator('section.pkm-fi button[aria-label="Fermer"]').click().catch(() => {}); await page.waitForTimeout(300);
// Carte du catalogue (extension) : date de la cote dans la ligne Cardmarket.
await page.goto(URL + '&debug&start=set&setId=sv08', { waitUntil: 'load' }); await page.waitForTimeout(3000);
await page.locator('main button[aria-label]').filter({ hasText: /€|cote/i }).first().click().catch(() => {}); await page.waitForTimeout(900);
const fm3 = fi.locator('section.pkm-fm'), r3 = await rowsOf(fm3), l3 = await linksOf(fm3);
ok('carte d’une extension : Cardmarket « Toutes langues · au jj/mm » (« ' + (r3[1] || {}).text + ' »)', r3.length === 4 && /^Cardmarket Toutes langues · au \d{2}\/\d{2}/.test((r3[1] || {}).text));
ok('carte d’une extension : Dropicards avec sa confiance en % (« ' + (r3[0] || {}).text + ' »)', /^Dropicards /.test((r3[0] || {}).text) && (confBand(r3[0].text) || /Pas encore de cote/.test(r3[0].text)));
// Recherche « nom imprimé + numéro/total » (2026-12-03, porteur : « Mega Rayquaza ex 138/102 »).
ok('carte d’une extension : eBay et Vinted « ' + l3.eb + ' » (nom + numéro/total)', l3.ebSold && /^[^()]+ \d+\/\d+$/.test(l3.eb) && l3.eb === l3.vt && l3.vtOk);
// Vinted (2026-12-03, porteur : « Mega+Rayquaza+ex+138/103 ») : barre laissée telle quelle, espaces en %20, jamais de « + ».
ok('lien Vinted sans %2F ni « + » (' + l3.vu + ')', /search_text=[^&]*\d\/\d/.test(l3.vu) && /%C2%A0/.test(l3.vu) && !/%2F|\+/i.test(l3.vu));
await fm3.scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await fm3.screenshot({ path: shot('fiche-marche-serie.png') });
console.log(res.join('\n'));
console.log(errors.length ? 'Erreurs : ' + errors.join(' | ') : 'aucune erreur');
await browser.close();
