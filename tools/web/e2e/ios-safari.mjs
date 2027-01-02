// Vrai Safari d'un iPhone simulé (Mac de GitHub, workflow « Tests Safari », 2027-01-02, point J6). safaridriver (WebDriver)
// ouvre la démo servie localement, visite tous les écrans (parcours-core.mjs) et photographie l'écran entier, barres de
// Safari comprises. Lancer sur un Mac avec Xcode : node e2e/ios-safari.mjs
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { STEPS, RESET, CHECK, faults } from './parcours-core.mjs';
const OUT = fileURLToPath(new URL('./out/', import.meta.url)), PORT = 8791, WD = 'http://localhost:4723';
mkdirSync(OUT, { recursive: true });
const server = await serve(fileURLToPath(new URL('../../../web/', import.meta.url)), PORT), wait = ms => new Promise(r => setTimeout(r, ms));
const sim = JSON.parse(execFileSync('xcrun', ['simctl', 'list', 'devices', 'available', '-j'], { maxBuffer: 1e8 })).devices;
const list = Object.entries(sim).filter(([k]) => /iOS/.test(k)).flatMap(([k, l]) => l.filter(d => /^iPhone/.test(d.name)).map(d => ({ ...d, os: k.replace(/.*iOS-/, '').replace('-', '.') }))).sort((a, b) => parseFloat(b.os) - parseFloat(a.os));
const dev = list.find(d => /^iPhone \d+$/.test(d.name)) || list[0];
console.log('Appareil : ' + dev.name + ', iOS ' + dev.os);
if (dev.state !== 'Booted') execFileSync('xcrun', ['simctl', 'boot', dev.udid]);
execFileSync('xcrun', ['simctl', 'bootstatus', dev.udid, '-b'], { stdio: 'ignore', timeout: 400000 });
const drv = spawn('safaridriver', ['-p', '4723'], { stdio: 'inherit' }); await wait(2500);
const wd = async (m, p, b) => { const r = await fetch(WD + p, { method: m, body: b ? JSON.stringify(b) : undefined, headers: { 'Content-Type': 'application/json' } }), j = await r.json(); if (j.value && j.value.error) throw new Error(j.value.error + ' : ' + j.value.message); return j.value; };
const res = [], ok = (l, c) => { res.push(c); console.log((c ? '✓ ' : '✗ ') + l); };
let S = '';
try {
  for (let i = 0; i < 4 && !S; i++) try { S = '/session/' + (await wd('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': dev.udid } } })).sessionId; } catch (e) { console.log('Session : ' + e.message + (e.cause ? ' (' + (e.cause.code || e.cause.message) + ')' : '')); await wait(8000); }
  if (!S) throw new Error('Safari du simulateur injoignable');
  const js = code => wd('POST', S + '/execute/sync', { script: code, args: [] }), photo = n => {
    execFileSync('xcrun', ['simctl', 'io', dev.udid, 'screenshot', OUT + n], { stdio: 'ignore' });
    // LOG_IMG=1 : photo réduite écrite dans le journal (IMG nom base64), pour la relire sans télécharger l'archive.
    if (process.env.LOG_IMG) { execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '35', '-Z', '760', OUT + n, '--out', OUT + 'petit.jpg'], { stdio: 'ignore' }); console.log('IMG ' + n + ' ' + readFileSync(OUT + 'petit.jpg').toString('base64')); }
  };
  const B = 'http://localhost:' + PORT;
  await wd('POST', S + '/url', { url: B + '/robots.txt' }); await js("localStorage.setItem('pkm-premium-force', '1'); localStorage.setItem('pkm-grade-force', '6')");
  await wd('POST', S + '/url', { url: B + '/?start=home&debug' });
  for (let i = 0; i < 40 && !(await js("return !!(window.__pkm && document.querySelector('#app nav'))")); i++) await wait(500);
  await js("window.__err = []; addEventListener('error', e => { if (e.message) __err.push(e.message); }); addEventListener('unhandledrejection', e => __err.push('promesse : ' + ((e.reason && e.reason.message) || e.reason)));");
  console.log(await js('return navigator.userAgent'));
  for (const [name, code, type] of STEPS) {
    try {
      await js(`const A = window.__pkm; ${RESET};`); await wait(400);
      await js(`const A = window.__pkm; ${code};`); await wait(1700);
      if (type) { const el = await wd('POST', S + '/element', { using: 'css selector', value: '#app input[type=search], #app input[type=text]' }); await wd('POST', S + '/element/' + Object.values(el)[0] + '/value', { text: type }); await wait(1200); }
      const r = await js('return ' + CHECK), f = faults(r);
      photo('ios-' + name + '.png');
      ok(name + ' (' + r.W + ' × ' + r.H + ')' + (f.length ? ' : ' + f.join(' ; ') : ''), !f.length);
    } catch (e) { ok(name + ' interrompu : ' + e.message.split('\n')[0], false); }
  }
  const errs = [...new Set(await js('return window.__err'))];
  ok('aucune erreur JavaScript ' + errs.join(' | '), !errs.length);
  // Première visite : inscription, saisie dans les champs.
  await wd('POST', S + '/url', { url: B + '/?first=1&debug' }); await wait(6000); photo('ios-premiere-visite.png');
  await wd('POST', S + '/url', { url: B + '/decouvrir/' }); await wait(5000); photo('ios-site-decouvrir.png');
} catch (e) { ok(e.message, false); }
if (S) await wd('DELETE', S).catch(() => {});
drv.kill(); server.close();
writeFileSync(OUT + 'ios-resume.txt', res.filter(Boolean).length + ' sur ' + res.length);
process.exit(res.length && res.every(Boolean) ? 0 : 1);
