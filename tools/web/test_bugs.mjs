// Nettoyage du rapport de bug (tools/web/bugs-core.js) : rien sur le joueur ne doit sortir. node --test tools/web/test_bugs.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('./bugs-core.js', import.meta.url), 'utf8');
const B = new Function(src + '\nreturn { bugWords, bugMsg, bugPlace, bugNoise, bugDevice };')(), E = (name, message, code) => ({ name, message, code });

test('textes, e-mails, adresses et numéros retirés', () => {
  for (const m of ['Unexpected token \'S\', "Sacha du Bourg" is not valid JSON', 'JSON Parse error: Unexpected identifier "Sacha"', 'x «Sacha» y', 'x “Sacha” y', "Invalid value 'Sacha Ketchum'", 'bad `Sacha', 'sacha@exemple.fr refused', 'https://dropicards.fr/?pseudo=Sacha failed', 'blob:https://x/Sacha', 'id 0612345678 Erreur'])
    assert.ok(!/sacha|0612/i.test(B.bugWords(m)), m + ' → ' + B.bugWords(m));
  assert.ok(B.bugWords('a'.repeat(900)).length <= 140);
});
test('ce qui aide à réparer reste', () => {
  assert.equal(B.bugMsg(E('TypeError', "Cannot read properties of undefined (reading 'price')")), 'TypeError : Cannot read properties of undefined (reading price)');
  assert.equal(B.bugMsg(E('TypeError', "undefined is not an object (evaluating 'e.card.price')")), 'TypeError : undefined is not an object (evaluating e.card.price)');
  assert.equal(B.bugMsg(E('ReferenceError', "Can't find variable: foo")), "ReferenceError : Can't find variable: foo");
});
test('erreur de l’app ou du serveur : son code seulement', () => {
  assert.equal(B.bugMsg(E('Error', 'Le pseudo Sacha est déjà pris', 'pseudo_taken')), 'Erreur de l’app (pseudo_taken)');
  assert.equal(B.bugMsg(E('Error', 'Sacha', 'Sacha Ketchum')), 'Erreur de l’app');
  assert.equal(B.bugMsg('Sacha'), 'Erreur sans détail');
});
test('endroit : notre code seulement, sans paramètre', () => {
  const o = 'https://dropicards.fr';
  assert.equal(B.bugPlace('TypeError: x\n    at f (https://dropicards.fr/app.js?v=ab12:4:123)\n    at g (https://dropicards.fr/app.js?v=ab12:4:9)', '', 0, 0, o), 'app.js:4:123');
  assert.equal(B.bugPlace('f@https://dropicards.fr/app.js?v=ab12:4:123\ng@[native code]', '', 0, 0, o), 'app.js:4:123');
  assert.equal(B.bugPlace('f@webkit-masked-url://hidden/:1:2', '', 0, 0, o), '');
  assert.equal(B.bugPlace('at chrome-extension://abc/x.js:1:2', '', 0, 0, o), '');
  assert.equal(B.bugPlace('', o + '/vendor/vue.js', 1, 2, o), 'vendor/vue.js:1:2');
});
test('bruit ignoré', () => {
  for (const [n, m] of [['AbortError', ''], ['NotAllowedError', 'play()'], ['TypeError', 'Load failed'], ['TypeError', 'Failed to fetch'], ['', 'Script error.'], ['', 'ResizeObserver loop completed with undelivered notifications.']]) assert.ok(B.bugNoise(n, m), m || n);
  assert.ok(!B.bugNoise('TypeError', 'x is null'));
});
test('famille d’appareil', () => {
  assert.equal(B.bugDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', 5), 'iPhone · iOS 26 · Safari');
  assert.equal(B.bugDevice('Mozilla/5.0 (Linux; Android 15; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', 5), 'Android · Chrome 140');
  assert.equal(B.bugDevice('Mozilla/5.0 (Linux; Android 15; SM-S921B) AppleWebKit/537.36 Chrome/140.0 Mobile DropicardsApp/Android', 5), 'Android · app');
  assert.equal(B.bugDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15', 5), 'iPad · iOS 26 · Safari');
});
test('pas d’expression refusée par les anciens Safari', () => { for (const f of ['bugs-core.js', 'bugs.js']) assert.ok(!/\(\?<[!=]/.test(readFileSync(new URL('./' + f, import.meta.url), 'utf8').replace(/\/\/.*$/gm, ''))); });
