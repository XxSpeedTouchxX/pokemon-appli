// Fabrique docs/55-video-dracaufeu/dracaufeu.mp4 (1080 × 1920, 30 images/s, sans son : le son tendance s'ajoute dans
// TikTok). Usage : CHROMIUM=/opt/pw-browsers/chromium node tools/brand/video-dracaufeu/make_video.mjs
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch } from '../../web/e2e/helpers.mjs';
const HERE = fileURLToPath(new URL('./', import.meta.url));
const OUTD = fileURLToPath(new URL('../../../docs/55-video-dracaufeu/', import.meta.url)); mkdirSync(OUTD, { recursive: true });
const FR = HERE + 'frames/'; rmSync(FR, { recursive: true, force: true }); mkdirSync(FR);
const FPS = 30;
const b = await launch({ args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
await p.goto('file://' + HERE + 'stage.html'); await p.waitForTimeout(800);
const DUR = await p.evaluate(() => window.DUR), N = Math.round(DUR * FPS);
for (let i = 0; i < N; i++) {
  await p.evaluate(t => window.render(t), i / FPS);
  if (i % 30 === 0) await p.waitForTimeout(60);
  await p.screenshot({ path: FR + String(i).padStart(4, '0') + '.jpg', type: 'jpeg', quality: 92 });
}
await b.close();
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', FR + '%04d.jpg', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', OUTD + 'dracaufeu.mp4']);
for (const s of [0, 0.9, 1.5, 1.9, 2.6, 4.2, 6.5, 18.5]) execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(s), '-i', OUTD + 'dracaufeu.mp4', '-frames:v', '1', '-vf', 'scale=360:-1', FR + 'apercu-' + s + '.png']);
console.log('✓ ' + OUTD + 'dracaufeu.mp4', N, 'images');
