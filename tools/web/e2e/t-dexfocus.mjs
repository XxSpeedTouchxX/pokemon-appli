// « Mon Pokédex » (2026-12-23, porteur) : à l'ouverture, le clavier du téléphone ne sort pas (recherche sans focus).
const { launch, BASE, shot } = await import('./helpers.mjs');
const b = await launch(), p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage(), res = [], ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
await p.goto(BASE + '/?start=pokedex&debug', { waitUntil: 'load' }); await p.waitForTimeout(1500);
await p.evaluate(() => document.querySelector('button[aria-label="Choisir Carapuce comme starter"]').click()); await p.waitForTimeout(600);
await p.evaluate(() => document.querySelector('.pkm-dex-all').click()); await p.waitForTimeout(900);
const q = p.locator('section[aria-label="Mon Pokédex"] input[type="search"]');
ok('« Tous les Pokémon » : liste ouverte, recherche sans focus', (await q.count()) === 1 && await p.evaluate(() => document.activeElement.tagName !== 'INPUT'));
await p.screenshot({ path: shot('dex-sans-clavier.png') });
await q.focus(); ok('la recherche reste utilisable', await p.evaluate(() => document.activeElement.type === 'search'));
await q.fill('pikachu'); await p.waitForTimeout(300); ok('la recherche filtre toujours', (await p.locator('.pkm-dexl-item').count()) < 5);
console.log(res.join('\n')); await b.close();
