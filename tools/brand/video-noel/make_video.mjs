// Fabrique docs/57-video-noel/noel.mp4 (1080 × 1920, 30 images/s, sans son : le son tendance s'ajoute dans TikTok).
// Usage : CHROMIUM=/opt/pw-browsers/chromium node tools/brand/video-noel/make_video.mjs
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch } from '../../web/e2e/helpers.mjs';
const at = p => fileURLToPath(new URL(p, import.meta.url)), OUT = at('../../../docs/57-video-noel/'), FR = at('./frames/');
mkdirSync(OUT, { recursive: true }); rmSync(FR, { recursive: true, force: true }); mkdirSync(FR);
const FPS = 30, W = 4, b = await launch({ args: ['--allow-file-access-from-files'] });
const open = async () => { const p = await b.newPage({ viewport: { width: 1080, height: 1920 } }); await p.goto('file://' + at('./stage.html')); await p.waitForTimeout(1000); return p; };
const pages = await Promise.all(Array.from({ length: W }, open)), N = Math.round(await pages[0].evaluate(() => window.DUR) * FPS);
await Promise.all(pages.map(async (p, w) => { for (let i = w; i < N; i += W) {
  await p.evaluate(async t => { window.render(t); await Promise.all([...document.images].filter(x => x.getAttribute('src')).map(x => x.decode().catch(() => {}))); }, i / FPS);
  await p.screenshot({ path: FR + String(i).padStart(4, '0') + '.jpg', type: 'jpeg', quality: 92 });
} }));
await b.close();
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', FR + '%04d.jpg', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '19', '-movflags', '+faststart', OUT + 'noel.mp4']);
const S = [0.5, 1.6, 3.8, 5.8, 7.8, 9.8, 12.2, 14, 16.4, 18.5];
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...S.flatMap(s => ['-i', FR + String(Math.round(s * FPS)).padStart(4, '0') + '.jpg']), '-filter_complex', S.map((_, i) => `[${i}]scale=360:-1[v${i}]`).join(';') + ';' + S.map((_, i) => `[v${i}]`).join('') + 'xstack=inputs=10:layout=' + S.map((_, i) => `${(i % 5) * 360}_${i < 5 ? 0 : 640}`).join('|'), '-frames:v', '1', FR + 'planche.png']);
console.log('✓', N, 'images', N / FPS, 's');
