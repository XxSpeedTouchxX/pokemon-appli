// Tests de la réunion de deux classeurs (tools/web/binder-core.js). Lancer : node --test tools/web/test_binder.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const B = new Function(readFileSync(new URL('./binder-core.js', import.meta.url), 'utf8') + '\nreturn BinderCore;')();
const buy = (n, pid, o) => Object.assign({ id: 'n' + n, date: '2026-12-28', seq: n, lines: [{ pid: pid, qty: 1, lang: 'FR' }], total: 2, where: 'Scan', by: 'toi' }, o || {});
const bk = (purchases, sales) => ({ purchases: purchases, sales: sales || [], seq: 100 + purchases.length });
const pids = b => b.purchases.map(a => a.lines.map(l => l.pid).join('+')).sort().join(' ');

test('téléphone vidé : tout le classeur du serveur revient', () => {
  const srv = bk([buy(100, 'a'), buy(101, 'b')]);
  assert.deepEqual(B.merge({}, bk([]), srv).purchases, srv.purchases);
});
test('serveur vide : tout le classeur du téléphone part', () => {
  const me = bk([buy(100, 'a'), buy(101, 'b')], [{ id: 'v1', pid: 'a', qty: 1, price: 3 }]);
  const m = B.merge({}, me, bk([]));
  assert.deepEqual(m.purchases, me.purchases); assert.deepEqual(m.sales, me.sales);
});
test('première réunion : mêmes numéros, cartes différentes, rien ne se perd', () => {
  const m = B.merge({}, bk([buy(100, 'a'), buy(101, 'c')]), bk([buy(100, 'a'), buy(101, 'b')]));
  assert.equal(pids(m), 'a b c');
  assert.equal(new Set(m.purchases.map(a => a.id)).size, 3);
  assert.ok(m.purchases.every(a => a.seq < m.seq));
});
test('première réunion : même achat sous un autre numéro compté une fois, vrais doublons gardés', () => {
  assert.equal(pids(B.merge({}, bk([buy(105, 'a')]), bk([buy(100, 'a')]))), 'a');
  assert.equal(pids(B.merge({}, bk([buy(105, 'a'), buy(106, 'a')]), bk([buy(100, 'a')]))), 'a a');
  assert.equal(pids(B.merge({}, bk([buy(100, 'a')]), bk([buy(100, 'a'), buy(101, 'a')]))), 'a a');
});
test('retrait ici, ajout là-bas', () => {
  const base = bk([buy(100, 'a'), buy(101, 'b')]), k = B.map(base);
  assert.equal(pids(B.merge(k, bk([buy(101, 'b')]), bk(base.purchases.concat(buy(102, 'c'))))), 'b c');
  assert.equal(pids(B.merge(k, bk(base.purchases.concat(buy(102, 'c'))), bk([buy(101, 'b')]))), 'b c');
});
test('deux ajouts différents sous le même numéro : les deux gardés', () => {
  const k = B.map(bk([buy(100, 'a')]));
  const m = B.merge(k, bk([buy(100, 'a'), buy(101, 'x')]), bk([buy(100, 'a'), buy(101, 'y')]));
  assert.equal(pids(m), 'a x y'); assert.equal(new Set(m.purchases.map(a => a.id)).size, 3);
});
test('modification : gardée, même si l’autre téléphone a retiré la carte', () => {
  const k = B.map(bk([buy(100, 'a')])), ed = buy(100, 'a', { total: 9 });
  assert.equal(B.merge(k, bk([ed]), bk([buy(100, 'a')])).purchases[0].total, 9);
  assert.equal(B.merge(k, bk([buy(100, 'a')]), bk([ed])).purchases[0].total, 9);
  assert.equal(pids(B.merge(k, bk([ed]), bk([]))), 'a');
  assert.equal(pids(B.merge(k, bk([]), bk([ed]))), 'a');
});
test('classeur vidé exprès : vidé aussi en ligne', () => {
  const b = bk([buy(100, 'a'), buy(101, 'b')]);
  assert.equal(B.merge(B.map(b), bk([]), b).purchases.length, 0);
});
test('empreinte : ordre des articles et des champs sans effet ; réunion stable', () => {
  const a = { id: 'n1', lines: [{ pid: 'a', qty: 1 }, { pid: 'b', qty: 2 }], total: null }, b = { total: null, lines: [{ qty: 2, pid: 'b' }, { qty: 1, pid: 'a' }], id: 'n1' };
  assert.equal(B.sig(a), B.sig(b));
  const x = bk([buy(100, 'a'), buy(101, 'c')]), y = bk([buy(100, 'a'), buy(101, 'b')]), m = B.merge({}, x, y);
  assert.ok(B.same(B.map(B.merge(B.map(m), m, m)), B.map(m)));
});
// Garde-fou et copies (2027-01-02, C1).
const many = (a, b) => Array.from({ length: b - a }, (_, i) => buy(a + i, 'c' + (a + i)));
test('disparition massive sans geste du joueur : tout revient du serveur', () => {
  const b = bk(many(100, 130)), base = B.map(b), g = B.guard(base, bk([]), 0);
  assert.equal(g.lost, 30); assert.equal(B.merge(g.base, bk([]), b).purchases.length, 30);
  const h = B.guard(base, bk(many(120, 130).concat(buy(200, 'new'))), 0);
  assert.equal(B.merge(h.base, bk(many(120, 130).concat(buy(200, 'new'))), b).purchases.length, 31);
});
test('retraits voulus : comptés, ils restent retirés', () => {
  const b = bk(many(100, 130)), base = B.map(b);
  for (const [mine, cut] of [[[], 30], [many(103, 130), 0], [many(110, 130), 10]]) { const g = B.guard(base, bk(mine), cut); assert.equal(g.lost, 0); assert.equal(B.merge(g.base, bk(mine), b).purchases.length, mine.length); }
});
test('remettre une copie : ajoute ce qui manque, ne retire et ne double rien', () => {
  const copy = bk(many(100, 110)), r = B.add(bk([buy(100, 'c100', { total: 9 }), buy(105, 'autre'), buy(300, 'neuf')]), copy);
  assert.equal(r.n, 9); assert.equal(r.purchases.length, 12); assert.equal(new Set(r.purchases.map(a => a.id)).size, 12);
  assert.equal(r.purchases[0].total, 9); assert.equal(B.add(r, copy).n, 0);
});
