// Déblocage de chaque jeu selon le grade (2026-11-23, porteur : « je suis grade Chasseur et j'ai accès à Safari éclair,
// qui n'est dispo qu'à partir du grade Collectionneur ; fais une vérification pour le déblocage de chaque jeu en fonction
// des grades »). Pour les 6 grades : Booster PK ouvert à tous (24, 20, 12, 8, 6, 4 h), Cartes éclair dès Collectionneur (24, 12, 6,
// 4 h), Safari éclair dès Recrue (24, 24, 12, 8, 6, 4 h ; échange du 2026-12-18). Puis les mêmes grades avec un compte « sans délai » (admin,
// mode Admin, liste du Safari) : le verrou du grade tient toujours, seule l'attente disparaît. Serveur : test_039.sql.
import { launch, BASE as E2E, shot } from './helpers.mjs';
const browser = await launch();
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l); const errors = [];
const N = t => String(t).replace(/[\s  ]+/g, ' ').trim();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|tcgdex|pokemontcg|scrydex/, r => r.abort());
const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.goto(E2E + '/?debug&start=market', { waitUntil: 'load' }); await page.waitForTimeout(1200);

const NAMES = ['Recrue', 'Chasseur', 'Collectionneur', 'Dresseur Pokémon', 'Maître Pokémon', 'Grand maître Pokémon'];
const BOOSTER = [24, 20, 12, 8, 6, 4], COIN = [0, 0, 24, 12, 6, 4], SAFARI = [24, 24, 12, 8, 6, 4];
const card = async name => { const sc = page.locator('main section[aria-label="' + name + '"]').first(); await sc.scrollIntoViewIfNeeded(); return N(await sc.innerText()); };
const atGrade = async (g, extra) => {
  await page.evaluate(v => localStorage.setItem('pkm-grade-force', v), String(g + 1));
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(900);
  await page.evaluate(x => window.__pkm.setState(Object.assign({ gradeUp: null, gameTab: 'pk', games: {} }, x)), extra || {});
  await page.waitForTimeout(250);
};

// Admin, mode Admin, liste du Safari (2026-11-26, porteur) : plus de « sans délai », même délai que tout le monde.
for (const [label, extra] of [['joueur', null], ['admin, mode Admin (PK illimités)', { cloudGame: { unlimited: true } }]]) {
  const rows = [];
  for (let g = 0; g < 6; g++) {
    await atGrade(g, extra);
    const shown = await page.evaluate(() => window.__pkm.tierOf().cur.name);
    const b = await card('Booster PK'), c = await card('Cartes éclair'), s = await card('Safari éclair');
    const bOk = new RegExp('toutes les ' + BOOSTER[g] + ' h').test(b) && /Ouvrir mon booster/.test(b);
    const cOk = COIN[g] ? new RegExp('toutes les ' + COIN[g] + ' h').test(c) && /Jouer/.test(c) : /🔒 Dès le grade Collectionneur/.test(c);
    const sOk = SAFARI[g] ? new RegExp('toutes les ' + SAFARI[g] + ' h').test(s) && !/Sans délai/.test(s) && /GO/.test(s) : /🔒 Dès le grade Collectionneur/.test(s);
    // Un jeu fermé ne s'ouvre pas : la fenêtre « Accès verrouillé » s'affiche à la place.
    let tapOk = true;
    if (!COIN[g]) {
      await page.locator('main section[aria-label="Cartes éclair"] button').last().click(); await page.waitForTimeout(350);
      const lw = page.locator('section[aria-label="Accès verrouillé"]');
      tapOk = (await lw.count()) === 1 && /Collectionneur/.test(await lw.innerText());
      if (await lw.count()) { await lw.locator('button:has-text("Compris")').click(); await page.waitForTimeout(300); }
    }
    rows.push(NAMES[g] + ' ' + [bOk, cOk, sOk, tapOk].map(x => x ? 'o' : 'X').join(''));
    ok(label + ' · ' + NAMES[g] + ' (grade affiché : ' + shown + ') : Booster ' + BOOSTER[g] + ' h, pièce ' + (COIN[g] ? COIN[g] + ' h' : 'fermée') + ', Safari ' + (SAFARI[g] ? SAFARI[g] + ' h' : 'fermé'),
      shown === NAMES[g] && bOk && cOk && sOk && tapOk);
  }
  console.log(label + ' : ' + rows.join(' | '));
}

// Échange du 2026-12-18 (porteur) : Safari éclair dès Recrue, Cartes éclair dès Collectionneur.
await atGrade(0, {});
ok('Recrue : Safari ouvert (GO), Cartes éclair « Dès le grade Collectionneur »', /GO/.test(await card('Safari éclair')) && !(await page.evaluate(() => window.__pkm.sfLocked())) && /🔒 Dès le grade Collectionneur/.test(await card('Cartes éclair')));
await page.locator('main section[aria-label="Cartes éclair"]').screenshot({ path: shot('gamelocks-recrue.png') });
// Le serveur répond « fermé » (ancienne table, 055 pas encore installé) : l'app suit le serveur.
await atGrade(0, { sfHours: 0 });
ok('Recrue, serveur « fermé » (055 pas installé) : Safari fermé', await page.evaluate(() => window.__pkm.sfLocked()));
// Admin en mode Admin : partie jouée à l'instant → attente du grade, comme un joueur ordinaire.
await atGrade(2, { cloudGame: { unlimited: true }, games: { safariAt: new Date().toISOString() } });
ok('Collectionneur admin (mode Admin) : « Tu dois attendre » 12 h après une partie', /Tu dois attendre 1[12] h/.test(await card('Safari éclair')) && await page.evaluate(() => window.__pkm.sfWaitMs()) > 11 * 3600000);
await atGrade(0, { games: { safariAt: new Date().toISOString() } });
ok('Recrue : « Tu dois attendre » 24 h après une partie de Safari', /Tu dois attendre 2[34] h/.test(await card('Safari éclair')));

await page.evaluate(() => localStorage.removeItem('pkm-grade-force'));
ok('aucune erreur JS', errors.length === 0);
if (errors.length) console.log(errors.join('\n'));
console.log(res.join('\n'));
await browser.close();
if (res.some(r => r.startsWith('✗'))) process.exit(1);
