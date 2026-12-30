// « La vitrine de nos partenaires » (2026-12-30, porteur) : 2ᵉ bulle du coin des dresseurs, « Ma vitrine » mise de côté ;
// boutiques ouvertes avec le DropiPass seulement, cartes de partenaires avec lien direct ; page d'attente tant que la liste est vide. Partenaires d'essai
// inventés ici seulement, jamais publiés.
import { withFonts, launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch(); const res = [], errors = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
const N = t => String(t || '').replace(/\s+/g, ' ').trim();
const svg = (c, t, w, h) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '"><rect width="100%" height="100%" fill="' + c + '"/><text x="50%" y="56%" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="' + h / 5 + '" fill="#fff">' + t + '</text></svg>');
const DEMO = { partners: [
  { id: 'b', name: 'Créateur Exemple', type: 'createur', tagline: 'Ouvertures de boosters chaque soir.', url: 'https://createur.example/', offer: { text: 'Crédit de bienvenue', url: 'https://createur.example/invite/x', cta: 'M’inscrire' }, socials: { tiktok: 'https://www.tiktok.com/@exemple', twitch: 'https://www.twitch.tv/exemple' } },
  { id: 'a', name: 'Boutique Exemple', type: 'boutique', tagline: 'Boosters, ETB et cartes à l’unité.', url: 'https://boutique.example/pokemon?x=1', cover: 'img/partners/cover.svg', logo: 'img/partners/logo.svg', featured: true, hero: true, perks: ['Petits prix', 'Envois rapides'], more: { label: 'Voir ses lives', url: 'https://boutique.example/lives' }, offer: { text: '−10 % sur ta commande', code: 'DROPI10' }, socials: { instagram: 'https://www.instagram.com/exemple', tiktok: 'https://www.tiktok.com/@boutique' } },
  { id: 'c', name: 'Lien refusé', type: 'boutique', url: 'javascript:alert(1)' }, { id: 'd', name: 'Terminé', type: 'boutique', url: 'https://fini.example/', to: '2026-01-01' }] };
const open = async (data, w = 390, pass = true, q = '') => {
  const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] }); await withFonts(ctx);
  if (pass) await ctx.addInitScript(() => localStorage.setItem('pkm-premium-force', '1'));
  await ctx.route(/createur\.example|boutique\.example/, r => r.fulfill({ contentType: 'text/html', body: '<p>ok</p>' }));
  if (data) { await ctx.route('**/data/partners.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(data) }));
    await ctx.route('**/img/partners/*', r => r.fulfill({ contentType: 'image/svg+xml', body: decodeURIComponent((/cover/.test(r.request().url()) ? svg('#3B2A7A', 'BOUTIQUE EXEMPLE', 1600, 700) : svg('#E5484D', 'BE', 200, 200)).split(',').slice(1).join(',')) })); }
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(E2E + '/?start=home&debug' + q, { waitUntil: 'load' }); await page.waitForTimeout(1200);
  await page.evaluate(() => window.__pkm.tab('coin')); await page.waitForTimeout(500);
  await page.locator('.pkm-coin-tabs [role="tab"]').nth(1).click(); await page.waitForTimeout(900);
  return { ctx, page };
};
{
  const { page } = await open({ partners: [] });
  const tab = page.locator('.pkm-coin-tabs [role="tab"]').nth(1);
  ok('2ᵉ bulle : « La vitrine de nos partenaires », magasin et poignée de main', N(await tab.innerText()) === 'La vitrine de nos partenaires' && (await tab.locator('img[src="img/brand/coin-partenaires.svg"]').count()) === 1);
  const m = N(await page.locator('main').innerText());
  ok('aucun partenaire : « arrivent bientôt » et « Devenir partenaire » (e-mail prérempli)', /Nos premiers partenaires arrivent bientôt/.test(m) && /^mailto:contact@dropicards\.fr\?subject=Devenir/.test(await page.locator('.pkm-prt-join a').getAttribute('href')));
  ok('« Ma vitrine » mise de côté : ni onglets, ni échanges', (await page.locator('.pkm-pg-tabs').count()) === 0 && !/Échanges|Je cherche|Ma vitrine/.test(m));
  await page.screenshot({ path: shot('partners-vide.png') });
  await page.evaluate(() => { window.__pkm.coinGo('lig'); window.__pkm.coinGo('vit'); }); await page.waitForTimeout(600);
  ok('ancienne alerte d’une carte cherchée : arrive sur les partenaires, sans échanges', (await page.locator('.pkm-prt').count()) === 1 && (await page.locator('section.pkm-vt-tab').count()) === 0);
}
{
  const { page, ctx } = await open(DEMO);
  const c = page.locator('.pkm-prt-card'), names = await c.locator('.pkm-prt-t b').allInnerTexts();
  ok('2 partenaires, celui mis en avant en tête ; lien non https et partenariat terminé écartés (' + names.join(', ') + ')', names.join('|') === 'Boutique Exemple|Créateur Exemple');
  const href = await c.nth(0).locator('.pkm-prt-go').getAttribute('href');
  ok('lien direct avec la provenance (' + href + ')', href === 'https://boutique.example/pokemon?x=1&utm_source=dropicards&utm_medium=app&utm_campaign=partenaire-a' && (await c.nth(0).locator('.pkm-prt-go').getAttribute('rel')) === 'noopener sponsored');
  ok('« Voir la boutique » / « Découvrir », réseaux, « Collaborations commerciales »', N(await c.nth(0).locator('.pkm-prt-go').innerText()) === 'Voir la boutique' && N(await c.nth(1).locator('.pkm-prt-go').innerText()) === 'Découvrir' && (await c.nth(1).locator('.pkm-prt-nets a').count()) === 2 && /Collaborations commerciales/.test(await page.locator('.pkm-prt-legal').last().innerText()));
  const mh = await c.nth(0).locator('a.pkm-prt-more').getAttribute('href');
  ok('fiche mise en avant : grande bannière sans pastille, points forts, 2ᵉ bouton « Voir ses lives » (' + mh + ')', (await c.nth(0).locator('.pkm-prt-hero').count()) === 1 && (await c.nth(0).locator('.pkm-prt-logo').count()) === 0 && (await c.nth(0).locator('.pkm-prt-perks li').count()) === 2 && mh === 'https://boutique.example/lives?utm_source=dropicards&utm_medium=app&utm_campaign=partenaire-a' && (await c.nth(1).locator('.pkm-prt-more, .pkm-prt-perks').count()) === 0 && (await c.nth(1).locator('.pkm-prt-logo').count()) === 1);
  const inv = c.nth(1).locator('.pkm-prt-offer a');
  ok('lien d’invitation dans l’offre, laissé tel quel', (await inv.getAttribute('href')) === 'https://createur.example/invite/x' && N(await inv.innerText()) === 'M’inscrire' && (await c.nth(0).locator('.pkm-prt-offer a').count()) === 0);
  await page.screenshot({ path: shot('partners-exemple.png') });
  const [pop, rq] = await Promise.all([ctx.waitForEvent('page'), ctx.waitForEvent('request', r => /boutique\.example/.test(r.url())), c.nth(0).locator('.pkm-prt-go').click()]);
  ok('un appui : la boutique s’ouvre dans une autre page, code déjà copié', !!pop && /^https:\/\/boutique\.example\/pokemon\?x=1&utm_source=dropicards/.test(rq.url()) && (await page.evaluate(() => navigator.clipboard.readText().catch(() => window.__pkm.st().toast))).includes('DROPI10'));
}
const LW = 'section[aria-label="Accès verrouillé"]';
{ // Sans DropiPass : les cartes se voient, un appui n'importe où ouvre « Accès verrouillé » ; ni lien ni code dans la page.
  const { page, ctx } = await open(DEMO, 390, false);
  const html = await page.locator('.pkm-prt-list').innerHTML();
  ok('sans DropiPass : cartes visibles, ni lien ni code ni réseaux dans la page', (await page.locator('.pkm-prt-card').count()) === 2 && !/https?:|DROPI10|<a /.test(html));
  ok('bandeau « Réservé au DropiPass »', N(await page.locator('.pkm-prt-lockbar').innerText()) === 'Réservé au DropiPass');
  await page.screenshot({ path: shot('partners-verrou.png') });
  const n = ctx.pages().length;
  await page.locator('.pkm-prt-card').first().click({ position: { x: 60, y: 40 } }); await page.waitForTimeout(500);
  const t = N(await page.locator(LW).innerText());
  ok('un appui sur la carte : « ' + t.slice(0, 150) + ' »', /boutiques de nos partenaires sont réservées au DropiPass/.test(t) && /Découvrir le DropiPass/.test(t) && !/Voir le grade/.test(t) && ctx.pages().length === n && (await page.locator(LW + ' img[src="img/brand/coin-partenaires.svg"]').count()) === 1);
  await page.screenshot({ path: shot('partners-verrou-fenetre.png') });
}
{ // App Android : jamais un mot du DropiPass.
  const { page } = await open(DEMO, 390, false, '&store=1');
  const a = N(await page.locator('main').innerText()); await page.locator('.pkm-prt-lockbar').click(); await page.waitForTimeout(500);
  ok('app Android : « Bientôt disponible », sans DropiPass', /Bientôt disponible/.test(a) && !/DropiPass/.test(a + N(await page.locator(LW).innerText())));
}
{ // Offre DropiPass et fiches : la vitrine des joueurs a disparu.
  const { page } = await open({ partners: [] }, 390, false);
  await page.evaluate(() => window.__pkm.premOpen()); await page.waitForTimeout(900);
  const li = page.locator('.pkm-prem-perks:visible').first().locator('li', { hasText: 'Les boutiques de nos partenaires' });
  const all = N(await page.locator('.pkm-prem-perks:visible').first().innerText());
  ok('DropiPass : « Les boutiques de nos partenaires », « arrivent bientôt » tant que la liste est vide', (await li.count()) === 1 && /arrivent bientôt/.test(await li.innerText()) && (await li.locator('img[src="img/brand/coin-partenaires.svg"]').count()) === 1 && !/[Vv]itrine/.test(all));
  await li.scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await page.screenshot({ path: shot('partners-dropipass.png') });
}
for (const w of [320, 360, 430]) {
  const { page } = await open(DEMO, w);
  const o = await page.evaluate(() => { const m = document.querySelector('#app main'); return { over: m.scrollWidth - m.clientWidth, tabs: [...document.querySelectorAll('.pkm-coin-tab')].every(e => e.scrollWidth <= e.clientWidth + 1 && [...e.querySelectorAll('span')].every(s => { const r = document.createRange(); r.selectNodeContents(s); const a = r.getBoundingClientRect(), b = e.getBoundingClientRect(); return a.left >= b.left - 0.5 && a.right <= b.right + 0.5; })) }; });
  ok(w + ' px : rien ne déborde, noms des bulles entiers', o.over <= 1 && o.tabs);
  if (w === 320) await page.screenshot({ path: shot('partners-320.png') });
}
ok('aucune erreur JavaScript', !errors.length);
console.log(res.join('\n')); if (errors.length) console.log(errors.slice(0, 3)); await browser.close(); process.exit(res.some(r => r.startsWith('✗')) ? 1 : 0);
