import { launch } from '../../tools/web/e2e/helpers.mjs';
const d = new URL('.', import.meta.url).pathname, b = await launch(), p = await b.newPage();
await p.goto('file://' + d + 'page.html', { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready);
await p.pdf({ path: d + 'points-a-debattre.pdf', preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="width:100%;font:8px sans-serif;color:#6a7285;text-align:center">Dropicards, points à débattre · <span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
await b.close();
