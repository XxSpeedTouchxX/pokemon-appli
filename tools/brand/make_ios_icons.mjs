// Icône et écran de démarrage de l'app iPhone (2026-12-04, projet mobile/ios) : le monogramme « D » + carte « O »
// (web/img/brand/monogram.svg) sur le jaune de l'app, comme l'icône « apple-touch-icon » du site (make_icons.mjs).
// Icône 1024 × 1024 plein cadre (iOS arrondit lui-même) ; écran de démarrage 2732 × 2732, logo au centre.
// L'App Store refuse une icône avec couche de transparence : elle est aplatie par ImageMagick (convert -alpha off).
// Usage : CHROMIUM=/chemin/vers/chromium node tools/brand/make_ios_icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const { chromium } = createRequire(ROOT + 'tools/web/package.json')('playwright-core');
const YELLOW = '#FFD60A';
const mono = readFileSync(ROOT + 'web/img/brand/monogram.svg', 'utf8').replace(/<title>.*?<\/title>/, '');
const ICONS = ROOT + 'mobile/ios/App/App/Assets.xcassets/';
const OUT = [[ICONS + 'AppIcon.appiconset/AppIcon-512@2x.png', 1024, 0.94],
  [ICONS + 'Splash.imageset/splash-2732x2732.png', 2732, 0.3], [ICONS + 'Splash.imageset/splash-2732x2732-1.png', 2732, 0.3], [ICONS + 'Splash.imageset/splash-2732x2732-2.png', 2732, 0.3]];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const tab = await browser.newPage();
for (const [file, size, part] of OUT) {
  const box = mono.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number), k = Math.min(512 * part / box[2], 512 * part / box[3]);
  const w = box[2] * k, h = box[3] * k;
  const inner = mono.replace(/<svg[^>]*>/, `<svg x="${(512 - w) / 2}" y="${(512 - h) / 2}" width="${w}" height="${h}" viewBox="${box.join(' ')}">`);
  await tab.setViewportSize({ width: size, height: size });
  await tab.setContent(`<!doctype html><html><body style="margin:0;background:${YELLOW}"><svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512" style="display:block"><rect width="512" height="512" fill="${YELLOW}"/>${inner}</svg></body></html>`);
  writeFileSync(file, await tab.screenshot());
  execFileSync('convert', [file, '-background', YELLOW, '-alpha', 'remove', '-alpha', 'off', 'PNG24:' + file]);
}
await browser.close();
console.log('Icône et écrans de démarrage iPhone : ' + OUT.length + ' fichiers');
