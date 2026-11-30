// Vidéo des 3 sons du prix qui monte au scan (2026-11-30, porteur : « montre-moi les 3 sons proposés »).
// Usage : app servie en local (E2E_BASE), puis node tools/brand/cash/make_video.mjs
// La vraie animation (carte d'essai Zekrom, fausse caméra des tests) est filmée une fois, puis montée 3 fois, chacune
// avec son son rendu par l'app (sfxRender, mêmes durée et nombre de pièces que dans le scan).
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch, ROOT } from '../../web/e2e/helpers.mjs';
const BASE = process.env.E2E_BASE || 'http://localhost:8799';
const OUT = fileURLToPath(new URL('.', import.meta.url)), TMP = OUT + 'tmp/';
rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });
const CAM = ROOT + 'tools/web/e2e/out/scan-cam.mjpeg', LEN = 4.2;
const SONS = [['caisse', '1 · Caisse (par défaut)'], ['compteur', '2 · Compteur'], ['jackpot', '3 · Jackpot']];
const browser = await launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + CAM] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'], recordVideo: { dir: TMP, size: { width: 390, height: 844 } } });
await ctx.route(/fonts\.(googleapis|gstatic)|openfreemap|pokemontcg/, r => r.abort());
const t0 = Date.now(), page = await ctx.newPage();
await page.goto(BASE + '/?debug&start=scan&today=2026-10-04', { waitUntil: 'load' });
await page.waitForSelector('section[aria-label="Résultat du scan"]', { timeout: 90000 });
await page.waitForTimeout(3500);
const pid = await page.evaluate(() => window.__pkm.st().scanPid);
const value = await page.evaluate(() => Number(document.querySelector('.pkm-scan-val').getAttribute('data-v')));
// Fiche refermée puis rouverte : l'animation repart de 0 €, filmée du début à la fin.
await page.evaluate(() => window.__pkm.setState({ scanSheet: false, scanPid: null, scanPhase: 'pick' }));
await page.waitForTimeout(700);
// Temps réels de l'animation dans la page (début de la montée, arrivée), pour caler le son dessus.
await page.evaluate(() => {
  window.__cashT = {};
  const t0 = performance.now(), mo = new MutationObserver(() => {
    const e = document.querySelector('.pkm-scan-val'), b = document.querySelector('.pkm-scan-valbox');
    if (e && !window.__cashT.go && /[1-9]/.test(e.textContent)) window.__cashT.go = performance.now() - t0;
    if (b && !window.__cashT.paid && b.classList.contains('pkm-scan-paid')) window.__cashT.paid = performance.now() - t0;
  });
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
});
const start = (Date.now() - t0) / 1000;
await page.evaluate(id => window.__pkm.scanPick(id), pid);
await page.waitForTimeout(LEN * 1000 + 400);
const T = await page.evaluate(() => window.__cashT);
const sounds = [];
const timing = { v: value, wait: Math.max(0, T.go / 1000 - 0.05), dur: Math.max(0.3, (T.paid - T.go) / 1000) };
for (const [id] of SONS) sounds.push(await page.evaluate(([id, o, s]) => window.__pkm.sfxRender([['cash', id, o]], s).then(r => r.b64), [id, timing, LEN]));
await ctx.close(); await browser.close();
const webm = TMP + readdirSync(TMP).find(f => f.endsWith('.webm'));
// L'enregistreur ne démarre pas pile avec la page : le moment où les pièces apparaissent au-dessus de l'encadré (pixels
// or) est cherché dans la vidéo, et la coupe est calée dessus (même écart que dans la page entre l'appui et les pièces).
// La vidéo contient deux animations (la 1ʳᵉ ouverture de la fiche, puis la reprise) : c'est le début de la dernière
// gerbe de pièces qui compte.
const from = 0, H = 40, raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', webm,
  '-vf', 'crop=390:' + H + ':0:412,fps=60', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 29 });
const fsz = 390 * H * 3;
let seen = -1, last = -9;
for (let f = 0; f * fsz < raw.length; f++) {
  let gold = 0;
  for (let i = f * fsz; i < (f + 1) * fsz; i += 3) if (raw[i] > 200 && raw[i + 1] > 150 && raw[i + 2] < 100) gold++;
  if (gold > 60) { if (f / 60 - last > 1) seen = from + f / 60; last = f / 60; }
}
if (seen < 0) throw new Error('pièces introuvables dans la vidéo');
const LEAD = 0.7, cut = Math.max(0, seen - 0.1 - T.paid / 1000 - LEAD), lag = 0; // 0,7 s avant l'appui : la fiche à 0 € ; les pièces passent la bande repérée 0,1 s après leur départ
const font = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', parts = [];
SONS.forEach(([id, label], i) => {
  const pcm = TMP + id + '.raw', mp4 = TMP + 'p' + i + '.mp4';
  writeFileSync(pcm, Buffer.from(sounds[i], 'base64'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(cut), '-t', String(LEN), '-i', webm,
    '-f', 's16le', '-ar', '44100', '-ac', '1', '-i', pcm,
    '-filter_complex', `[0:v]crop=390:600:0:80,scale=390:-2,drawtext=fontfile=${font}:text='${label}':x=(w-text_w)/2:y=h-40:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.65:boxborderw=8,fps=30[v];[1:a]adelay=${Math.round(LEAD * 1000)}|${Math.round(LEAD * 1000)},apad,atrim=0:${LEN}[a]`,
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-shortest', mp4]);
  parts.push(mp4);
});
writeFileSync(TMP + 'list.txt', parts.map(p => "file '" + p + "'").join('\n') + '\n');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', TMP + 'list.txt', '-c', 'copy', '-movflags', '+faststart', OUT + 'sons-proposes.mp4']);
rmSync(TMP, { recursive: true, force: true });
console.log('vidéo écrite (valeur ' + value + ' €, montée ' + JSON.stringify(T) + ')');
