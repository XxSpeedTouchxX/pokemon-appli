// Liens de la fiche vers la bonne carte (2026-11-11, porteur : Groudon ☆ d'EX Espèces Delta, 111/113) ; depuis le
// 2026-12-03 (porteur), eBay et Vinted cherchent exactement « nom imprimé + numéro/total » (cardSearch), Vinted en
// caractères simples depuis le 2026-12-29 (porteur ; tirets et %2F, vintedLink) ; lien Cardmarket (cmLink). Lancer : node --test tools/web/test_links.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./catalog.js', import.meta.url), 'utf8');
const a = src.indexOf('  const ebayWords'), b = src.indexOf('  // Collections rattachées');
assert.ok(a > 0 && b > a, 'cardSearch, vintedLink et cmLink introuvables dans catalog.js');
const { cardSearch, vintedLink, cmLink } = new Function('location', src.slice(a, b) + '\nreturn { cardSearch, vintedLink, cmLink };')({ href: 'https://dropicards.fr/' });
const search = p => cardSearch(Object.assign({ name: '', numShort: '' }, p));

test('eBay et Vinted : nom imprimé + numéro/total, sans accents ni symboles', () => {
  assert.equal(search({ name: 'Méga-Rayquaza-ex', numShort: '138/103' }), 'Mega Rayquaza ex 138/103');
  assert.equal(search({ name: 'Groudon ☆', numShort: '111/113' }), 'Groudon Star 111/113');
  assert.equal(search({ name: 'M-Dracaufeu EX', numShort: '13/106' }), 'M Dracaufeu EX 13/106');
  assert.equal(search({ name: 'Tokorico ◇', numShort: '51/181' }), 'Tokorico Prism 51/181');
  assert.equal(search({ name: 'Raichu δ', numShort: '15/110' }), 'Raichu 15/110');
  assert.equal(search({ name: 'Pikachu', numShort: '045' }), 'Pikachu 045');
});

test('Vinted : tirets entre les mots, « / » écrit %2F, ni espace, ni « + », ni tri', () => {
  const u = vintedLink('Mega Rayquaza ex 138/103');
  assert.equal(u, 'https://www.vinted.fr/catalog?search_text=Mega-Rayquaza-ex-138%2F103');
  assert.ok(!/[+\s]|%20|%C2%A0|order=/.test(u));
});

test('Cardmarket : page du produit, sinon recherche par le nom Cardmarket', () => {
  assert.equal(cmLink({ cmid: 276874, name: 'Groudon ☆' }), 'https://www.cardmarket.com/fr/Pokemon/Products?idProduct=276874');
  const q = p => decodeURIComponent(cmLink(p).split('searchString=')[1]);
  assert.equal(q({ name: 'Groudon ☆', en: 'Groudon Star' }), 'Groudon Gold Star');
  assert.equal(q({ name: 'Rayquaza ☆' }), 'Rayquaza Gold Star');
  assert.equal(q({ name: 'Rayquaza Gold Star' }), 'Rayquaza Gold Star');
  assert.equal(q({ name: 'Tokorico ◇', en: 'Tapu Koko Prism Star' }), 'Tapu Koko Prism Star');
});
