// Aperçu de la fiche App Store (2026-12-06, porteur) : icône, nom, les 9 visuels à la suite et la description
// (docs/53-texte-app-store.md). Sortie : docs/52-visuels-app-store/apercu-fiche-app-store.png.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { ROOT } from './helpers.mjs';
const D = ROOT + 'docs/52-visuels-app-store/';
const u = (f, t) => 'data:' + t + ';base64,' + readFileSync(f).toString('base64');
const names = ['1-valeur-collection', '2-toutes-les-series', '3-scan', '4-radar', '5-jeux', '6-pokedex', '7-ma-ligue', '8-grades', '9-avantages'];
const md = readFileSync(ROOT + 'docs/53-texte-app-store.md', 'utf8');
const text = md.slice(md.indexOf('\n---\n') + 5).trim();
const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const body = esc(text).split('\n').map(l => /^[A-ZÉÈÀÇ0-9 ()'’-]{4,}$/.test(l.trim()) && l.trim() === l.trim().toUpperCase() ? '<b>' + l + '</b>' : l).join('\n');
const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#fff;font-family:-apple-system,"Helvetica Neue",Arial,sans-serif;color:#1d1d1f;width:2100px}
.top{display:flex;gap:28px;align-items:center;padding:40px 48px 24px}
.top img{width:150px;height:150px;border-radius:34px;box-shadow:0 0 0 1px rgba(0,0,0,.08)}
.top h1{margin:0;font-size:40px}.top p{margin:6px 0 14px;color:#6e6e73;font-size:22px}
.get{display:inline-block;background:#0071e3;color:#fff;font-weight:700;font-size:20px;padding:8px 26px;border-radius:999px}
.meta{display:flex;gap:46px;padding:0 48px 24px;color:#6e6e73;font-size:17px;border-bottom:1px solid #e5e5ea}
.meta b{display:block;color:#1d1d1f;font-size:24px}
h2{font-size:28px;margin:26px 48px 14px}
.shots{display:flex;gap:11px;padding:0 48px;overflow:hidden}
.shots img{width:212px;height:459px;display:block;border-radius:18px;box-shadow:0 0 0 1px rgba(0,0,0,.08)}
.shots img:not(:first-child){margin-left:0}
.desc{white-space:pre-wrap;font-size:20px;line-height:1.5;padding:0 48px 60px;max-width:1150px}
.desc b{font-weight:700}
</style>
<div class="top"><img src="${u(ROOT + 'web/icons/icon-512.png', 'image/png')}"><div><h1>Dropicards</h1><p>Ta collection Pokémon au prix du marché</p><span class="get">Obtenir</span></div></div>
<div class="meta"><span><b>4+</b>Âge</span><span><b>Divertissement</b>Catégorie</span><span><b>FR</b>Langue</span><span><b>Achats intégrés</b>DropiPass, PA</span></div>
<h2>Aperçu</h2>
<div class="shots">${names.map(n => `<img src="${u(D + n + '.png', 'image/png')}">`).join('')}</div>
<h2>Description</h2>
<div class="desc">${body}</div>`;
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const p = await b.newPage({ viewport: { width: 2100, height: 1000 }, deviceScaleFactor: 1 });
await p.setContent(html, { waitUntil: 'load' });
await p.screenshot({ path: D + 'apercu-fiche-app-store.png', fullPage: true });
await b.close();
console.log('✓ apercu-fiche-app-store.png');
