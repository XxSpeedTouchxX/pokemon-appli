// Tests de la lecture des rapports Apple Ads (tools/web/ads-report.js). Lancer : node --test tools/web/test_ads.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const A = new Function(readFileSync(new URL('./ads-report.js', import.meta.url), 'utf8') + '\nreturn AdsReport;')();
const EN = '\ufeffKeywords Report\nDate Range,"Dec 24, 2026 - Dec 28, 2026"\n\nCampaign Name,Campaign ID,Ad Group Name,Ad Group ID,Keyword,Keyword ID,Match Type,Impressions,Taps,Installs (Total),Spend,Avg CPT\n'
  + '"FR - Recherche, Cartes",2145383082,Generique - Large,70,trading card,700,Broad,"1,394",20,4,"1,009.16",0.50\nFR,2145383082,Generique - Large,70,[tcg],701,Exact,100,9,2,€9.16,1\nTotal,,,,,,,1494,29,6,1018.32,\n';

test('rapport anglais : titre avant les colonnes, guillemets, milliers, total écarté', () => {
  const r = A.parse(EN, '2026-12-24', '2026-12-28');
  assert.equal(r.err, undefined); assert.equal(r.rows.length, 2); assert.equal(r.spend, 101832);
  assert.deepEqual(r.rows[0], { c: 2145383082, cn: 'FR - Recherche, Cartes', g: 70, gn: 'Generique - Large', k: 700, kn: 'trading card', m: 'Broad', from: '2026-12-24', to: '2026-12-28', spend: 100916, imp: 1394, taps: 20, inst: 4 });
  assert.equal(r.rows[1].kn, 'tcg');
});
test('rapport français au point-virgule, une ligne par jour', () => {
  const r = A.parse('Jour;Nom de la campagne;ID de campagne;Groupe d’annonces;ID du groupe d’annonces;Mot-clé;ID de mot-clé;Dépense;Impressions;Appuis;Installations\n05/12/2026;FR;1;G;2;cote;3;1 234,50 €;10;2;1\n24/12/2026;FR;1;G;2;cote;3;—;0;0;0', '', '');
  assert.equal(r.err, undefined); assert.equal(r.daily, true); assert.equal(r.from, '2026-12-05'); assert.equal(r.to, '2026-12-24'); assert.equal(r.spend, 123450);
});
test('tableau collé (tabulations), dates américaines', () => {
  const r = A.parse('Date\tCampaign ID\tAd Group ID\tSpend\n12/24/2026\t1\t2\t3.5\n12/05/2026\t1\t2\t1', '', '');
  assert.equal(r.from, '2026-12-05'); assert.equal(r.rows[0].k, 0); assert.equal(r.spend, 450);
});
test('messages clairs quand il manque quelque chose', () => {
  assert.match(A.parse('').err, /Choisis le fichier/);
  assert.match(A.parse('bonjour, ça va', '2026-12-01', '2026-12-02').err, /pas un rapport/);
  assert.match(A.parse('Campaign ID,Ad Group ID,Keyword,Spend\n1,2,tcg,3', '2026-12-01', '2026-12-02').err, /la colonne « Keyword ID »/);
  assert.match(A.parse('Campaign Name,Keyword,Keyword ID,Taps\nx,tcg,3,1', '2026-12-01', '2026-12-02').err, /les colonnes « Campaign ID », « Ad Group ID », « Spend »/);
  assert.match(A.parse('Campaign ID,Ad Group ID,Spend\n1,2,3', '', '').err, /dates du rapport/);
  assert.match(A.parse('Campaign ID,Ad Group ID,Spend\n1,2,abc', '2026-12-01', '2026-12-02').err, /montant/);
});
test('regroupement par groupe et par campagne', () => {
  const rows = [{ src: 'ads', c: 1, g: 2, k: 3, installs: 3, accounts: 2, subs: 1, spend: 5, sub_day: 2 }, { src: 'ads', c: 1, g: 2, k: 4, installs: 1, accounts: 1, spend: 2 }, { src: 'ads', c: 1, g: 5, k: 0, installs: 1 }, { src: 'organic', installs: 9 }];
  assert.equal(A.group(rows, 'k').length, 3); assert.equal(A.group(rows, 'g')[0].installs, 4);
  const all = A.group(rows, 'all'); assert.equal(all.length, 1); assert.equal(all[0].spend, 7); assert.equal(all[0].installs, 5); assert.equal(all[0].sdays, 2);
  assert.equal(A.group(rows, 'k').find(r => r.g === 5).paid, false);
});
