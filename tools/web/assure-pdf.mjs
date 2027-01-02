// Inventaire PDF pour l'assurance (C5, 2027-01-02, porteur) : mise en page du document. Ce fichier ne lit ni l'app ni le
// réseau : assure.js lui donne les lignes, les images (octets JPEG) et les réponses du propriétaire, il rend les octets du PDF.
// Regroupé avec pdf-lib (licence MIT) dans vendor/pdf-lib/, chargé seulement au moment de créer un PDF.
// Règle : le document est un inventaire DÉCLARATIF. Il ne se présente jamais comme une expertise, un certificat
// d'authenticité ou une garantie d'indemnisation (docs/64-inventaire-assurance.md).
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const A4 = [595.28, 841.89], M = 42, W = A4[0] - 2 * M, BOTTOM = 54;
const hex = h => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = { ink: hex('#10182B'), soft: hex('#55607A'), line: hex('#D5DAE5'), bg: hex('#F3F5F9'), navy: hex('#0B1120'), gold: hex('#FFD60A'), white: rgb(1, 1, 1), ok: hex('#1D7A46') };

// Les polices de base d'un PDF n'ont que l'alphabet occidental : symboles des cartes écrits en toutes lettres.
const SIGNS = { '☆': ' Gold Star', '★': ' Star', '◇': ' Prisme', 'δ': ' Delta', 'Δ': ' Delta', 'α': ' Alpha', 'β': ' Beta', 'γ': ' Gamma', 'Ω': ' Omega', '♀': ' (femelle)', '♂': ' (mâle)', '−': '-', '≈': 'env. ', '×': 'x' };
const LATIN = /[\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/;
export const clean = v => {
  let s = String(v === null || v === undefined ? '' : v).replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/(\d)ᵉ/g, '$1e').replace(/(\d)ʳᵉ/g, '$1re').replace(/[☆★◇δΔαβγΩ♀♂−≈×]/g, c => SIGNS[c]);
  s = [...s].map(c => (LATIN.test(c) ? c : c === '\n' ? '\n' : [...c.normalize('NFD')].filter(x => LATIN.test(x)).join(''))).join('');
  return s.replace(/ {2,}/g, ' ').trim();
};
export const euro = n => (typeof n === 'number' && isFinite(n) ? n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' €' : 'non coté');
export const frDate = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
const plural = (n, a, b) => n + ' ' + (n > 1 ? b : a);
export const total = rows => Math.round(rows.reduce((t, r) => t + (r.unit || 0) * r.qty, 0) * 100) / 100;
const count = rows => rows.reduce((t, r) => t + r.qty, 0);

export async function make(d, step) {
  const doc = await PDFDocument.create(), say = step || (() => {});
  const F = await doc.embedFont(StandardFonts.Helvetica), B = await doc.embedFont(StandardFonts.HelveticaBold);
  const me = d.me || {}, rows = d.rows, warn = [];
  doc.setTitle('Inventaire de collection - ' + clean(me.name || 'Dropicards')); doc.setSubject('Inventaire déclaratif de cartes et produits scellés Pokémon'); doc.setCreator('Dropicards'); doc.setProducer('Dropicards (pdf-lib)'); doc.setLanguage('fr-FR');
  doc.setCreationDate(new Date(d.at)); doc.setModificationDate(new Date(d.at));

  let page = null, y = 0;
  const width = (t, f, s) => f.widthOfTextAtSize(t, s);
  const fit = (t, f, s, w) => { t = clean(t).replace(/\n/g, ' '); if (width(t, f, s) <= w) return t; while (t.length > 1 && width(t + '…', f, s) > w) t = t.slice(0, -1); return t.trimEnd() + '…'; };
  const wrap = (t, f, s, w) => {
    const out = [];
    clean(t).split('\n').forEach(par => {
      let l = '';
      par.split(' ').forEach(word => {
        while (width(word, f, s) > w) { let k = word.length - 1; while (k > 1 && width(word.slice(0, k), f, s) > w) k--; if (l) { out.push(l); l = ''; } out.push(word.slice(0, k)); word = word.slice(k); }
        const n = l ? l + ' ' + word : word;
        if (width(n, f, s) > w) { out.push(l); l = word; } else l = n;
      });
      out.push(l);
    });
    return out;
  };
  const text = (t, x, yy, o = {}) => {
    const f = o.b ? B : F, s = o.s || 9.5, v = o.w ? fit(t, f, s, o.w) : clean(t);
    page.drawText(v, { x: o.right ? x - width(v, f, s) : o.mid ? x - width(v, f, s) / 2 : x, y: yy, size: s, font: f, color: o.c || C.ink });
  };
  const para = (t, x, w, o = {}) => { const s = o.s || 9.5, lh = o.lh || s * 1.42; wrap(t, o.b ? B : F, s, w).forEach(l => { if (!o.stay) need(lh); text(l, x, y - s, o); y -= lh; }); };
  const box = (x, top, w, h, color, border) => page.drawRectangle({ x, y: top - h, width: w, height: h, color, borderColor: border, borderWidth: border ? 0.8 : 0 });
  const line = (x1, x2, yy, c, t) => page.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness: t || 0.6, color: c || C.line });
  const newPage = title => {
    page = doc.addPage(A4); y = A4[1] - M;
    if (title) { text(title, M, y - 9, { b: true, s: 9, c: C.soft }); text(clean(me.name || ''), A4[0] - M, y - 9, { right: true, s: 9, c: C.soft }); line(M, A4[0] - M, y - 16); y -= 34; }
  };
  let running = '';
  const need = h => { if (y - h < BOTTOM) newPage(running); };
  const h1 = t => { need(44); text(t, M, y - 16, { b: true, s: 16 }); page.drawRectangle({ x: M, y: y - 25, width: 34, height: 3, color: C.gold }); y -= 42; };
  const h2 = t => { need(60); y -= 6; text(t, M, y - 11, { b: true, s: 11.5 }); y -= 24; };
  const cache = new Map();
  const pic = async bytes => { if (!bytes) return null; if (!cache.has(bytes)) cache.set(bytes, await doc.embedJpg(bytes).catch(() => null)); return cache.get(bytes); };
  const contain = (im, x, top, w, h) => { const k = Math.min(w / im.width, h / im.height), iw = im.width * k, ih = im.height * k; page.drawImage(im, { x: x + (w - iw) / 2, y: top - h + (h - ih) / 2, width: iw, height: ih }); };

  const graded = rows.filter(r => r.kind === 'graded'), cards = rows.filter(r => r.kind === 'card'), sealed = rows.filter(r => r.kind === 'sealed');
  const proved = rows.filter(r => r.proof), sum = total(rows), rest = d.rest || { n: 0, v: 0 };
  const uncoted = rows.filter(r => !(r.unit > 0));

  // ——— Couverture ———
  say('Couverture');
  newPage('');
  box(0, A4[1], A4[0], 176, C.navy);
  page.drawRectangle({ x: 0, y: A4[1] - 180, width: A4[0], height: 4, color: C.gold });
  if (d.logo) { const im = await doc.embedPng(d.logo).catch(() => null); if (im) page.drawImage(im, { x: M, y: A4[1] - 78, height: 36, width: im.width * 36 / im.height }); }
  text('Inventaire de collection', M, A4[1] - 118, { b: true, s: 26, c: C.white });
  text('Cartes et produits scellés Pokémon', M, A4[1] - 138, { s: 12, c: hex('#C9D3EA') });
  text('Établi le ' + d.dateLong, M, A4[1] - 156, { s: 10, c: hex('#C9D3EA') });
  text('Réf. ' + d.ref, A4[0] - M, A4[1] - 156, { s: 10, c: hex('#C9D3EA'), right: true });
  y = A4[1] - 204;
  const half = (W - 14) / 2;
  const card = (x, top, title, list) => {
    const lines = []; list.forEach(([k, v]) => wrap(v || 'à compléter', v ? B : F, 9.5, half - 110).forEach((l, i) => lines.push([i ? '' : k, l, !!v])));
    const h = 32 + lines.length * 15;
    return { h, draw: hh => { box(x, top, half, hh, C.bg); text(title, x + 12, top - 19, { b: true, s: 10.5 }); lines.forEach(([k, v, on], i) => { text(k, x + 12, top - 38 - i * 15, { c: C.soft }); text(v, x + 100, top - 38 - i * 15, { b: on, c: on ? C.ink : C.soft }); }); } };
  };
  const a = card(M, y, 'Propriétaire', [['Nom', me.name], ['Adresse', me.address], ['Conservation', me.place]]);
  const b = card(M + half + 14, y, 'Contrat d’assurance', [['Assureur', me.insurer], ['N° de contrat', me.contract], ['N° de sinistre', me.claim || 'sans objet']]);
  const ch = Math.max(a.h, b.h); a.draw(ch); b.draw(ch); y -= ch + 20;

  box(M, y, W, 84, C.white, C.navy);
  text('Valeur totale estimée au ' + frDate(d.day), M + 16, y - 24, { s: 10.5, c: C.soft });
  text(euro(sum + rest.v), M + 16, y - 56, { b: true, s: 28 });
  text('Prix du marché de l’occasion relevés aux dates indiquées, selon la langue et l’état déclarés.', M + 16, y - 73, { s: 8.5, c: C.soft });
  y -= 100;
  const tiles = [[String(count(rows) + rest.n), 'objets au total'], [String(count(cards) + (rest.cards || 0)), 'cartes non gradées'], [String(count(graded)), 'cartes gradées'], [String(count(sealed) + (rest.sealed || 0)), 'produits scellés']];
  tiles.forEach(([n, l], i) => { const tw = (W - 30) / 4, x = M + i * (tw + 10); box(x, y, tw, 54, C.bg); text(n, x + 12, y - 25, { b: true, s: 17 }); text(l, x + 12, y - 42, { s: 8.5, c: C.soft }); });
  y -= 74;
  text('Objets accompagnés d’une photo ou d’un justificatif', M, y - 10, { b: true, s: 10.5 });
  const pv = total(proved), all = sum + rest.v, part = all > 0 ? pv / all : 0;
  text(plural(count(proved), 'objet', 'objets') + ', soit ' + euro(pv) + ' (' + Math.round(part * 100) + ' % de la valeur)', A4[0] - M, y - 10, { right: true });
  box(M, y - 20, W, 7, C.line); if (part > 0) page.drawRectangle({ x: M, y: y - 27, width: Math.max(3, W * part), height: 7, color: C.ok });
  y -= 48;
  text('Contenu du document', M, y - 10, { b: true, s: 10.5 }); y -= 20;
  ['1. Synthèse de la collection', '2. Inventaire détaillé, objet par objet', proved.length ? '3. Fiches et justificatifs des objets documentés' : '', (proved.length ? '4' : '3') + '. Méthode d’estimation et sources des prix', (proved.length ? '5' : '4') + '. Déclaration du propriétaire'].filter(Boolean).forEach(t => { text(t, M, y - 10, { c: C.soft }); y -= 15; });
  y -= 12;
  const note = 'Nature du document : inventaire déclaratif, préparé par le propriétaire avec l’application Dropicards. Ce n’est ni une expertise, ni un certificat d’authenticité, ni une garantie d’indemnisation. L’état des objets non gradés est celui déclaré par le propriétaire. L’assureur reste libre de demander d’autres justificatifs ou une expertise.';
  const nl = wrap(note, F, 9, W - 28), nh = nl.length * 13 + 18;
  box(M, y, W, nh, hex('#FFF8DB')); page.drawRectangle({ x: M, y: y - nh, width: 3, height: nh, color: C.gold });
  nl.forEach((l, i) => text(l, M + 16, y - 18 - i * 13, { s: 9 }));

  // ——— 1. Synthèse ———
  running = '1. Synthèse'; newPage(running); h1('Synthèse de la collection');
  const table = (cols, list, o = {}) => {
    const head = () => { box(M, y, W, 18, C.navy); cols.forEach(c => text(c.t, c.r ? M + c.x + c.w : M + c.x, y - 12.5, { b: true, s: 8.5, c: C.white, right: c.r })); y -= 18; };
    need(40); head();
    list.forEach((r, i) => { if (y - 17 < BOTTOM) { newPage(running); head(); } if (i % 2) box(M, y, W, 17, C.bg); cols.forEach((c, k) => text(r[k], c.r ? M + c.x + c.w : M + c.x, y - 12, { s: 9, w: c.w, right: c.r, b: o.bold === k })); y -= 17; });
    y -= 12;
  };
  const pct = v => (all > 0 ? Math.round(v / all * 100) : 0) + ' %';
  const sumCols = t => [{ t, x: 8, w: 250 }, { t: 'Objets', x: 262, w: 60, r: true }, { t: 'Valeur estimée', x: 330, w: 100, r: true }, { t: 'Part', x: 440, w: 62, r: true }];
  h2('Par catégorie');
  table(sumCols('Catégorie'), [['Cartes gradées', graded], ['Cartes non gradées', cards], ['Produits scellés', sealed]].filter(x => x[1].length).map(([n, l]) => [n, String(count(l)), euro(total(l)), pct(total(l))]).concat(rest.n ? [['Autres objets, non détaillés (' + rest.label + ')', String(rest.n), euro(rest.v), pct(rest.v)]] : []).concat([['Total', String(count(rows) + rest.n), euro(all), '100 %']]));
  h2('Les objets les plus précieux');
  const top = rows.slice().sort((p, q) => (q.unit || 0) - (p.unit || 0)).slice(0, 10);
  table([{ t: 'N°', x: 8, w: 24 }, { t: 'Objet', x: 36, w: 205 }, { t: 'Extension', x: 246, w: 120 }, { t: 'État ou note', x: 370, w: 74 }, { t: 'Valeur', x: 440, w: 62, r: true }], top.map(r => [String(r.n), r.name + (r.num ? ' ' + r.num : ''), r.set, r.cond, euro(r.unit)]));
  const bySet = {}; rows.forEach(r => { const k = r.set || 'Autres'; (bySet[k] = bySet[k] || []).push(r); });
  const sets = Object.entries(bySet).sort((p, q) => total(q[1]) - total(p[1]));
  h2('Par extension' + (sets.length > 12 ? ' (les 12 premières sur ' + sets.length + ')' : ''));
  table(sumCols('Extension'), sets.slice(0, 12).map(([n, l]) => [n, String(count(l)), euro(total(l)), pct(total(l))]));

  // ——— 2. Inventaire ———
  running = '2. Inventaire détaillé'; newPage(running); h1('Inventaire détaillé');
  para('Chaque ligne porte un numéro, repris dans les fiches. Les visuels du tableau viennent du catalogue et servent seulement à identifier l’objet : les photos du propriétaire sont dans les fiches. La date d’ajout est celle de l’enregistrement dans l’application, pas celle de l’achat.', M, W, { s: 9, c: C.soft }); y -= 8;
  const X = { n: 6, im: 30, name: 68, st: 262, qty: 360, unit: 366, tot: 446 };
  const invHead = () => { box(M, y, W, 20, C.navy); [['N°', X.n], ['Objet', X.name], ['État déclaré', X.st]].forEach(([t, x]) => text(t, M + x, y - 13.5, { b: true, s: 8.5, c: C.white })); [['Qté', X.qty], ['Valeur unitaire', X.tot - 12], ['Total', W - 6]].forEach(([t, x]) => text(t, M + x, y - 13.5, { b: true, s: 8.5, c: C.white, right: true })); y -= 20; };
  let done = 0;
  for (const [title, list] of [['Cartes gradées', graded], ['Cartes non gradées', cards], ['Produits scellés', sealed]]) {
    if (!list.length) continue;
    need(110); h2(title + ' : ' + plural(count(list), 'objet', 'objets') + ', ' + euro(total(list))); invHead();
    for (const r of list) {
      const H = 46;
      if (y - H < BOTTOM) { newPage(running); invHead(); }
      const im = await pic(r.thumb);
      if (im) contain(im, M + X.im, y - 3, 32, H - 6); else box(M + X.im + 2, y - 4, 27, H - 8, C.bg, C.line);
      text(String(r.n), M + X.n, y - 16, { b: true, s: 9 });
      text(r.name + (r.num ? '  ' + r.num : ''), M + X.name, y - 14, { b: true, s: 9.5, w: 188 });
      text(r.set, M + X.name, y - 26, { s: 8.2, c: C.soft, w: 188 });
      text(r.rarity, M + X.name, y - 37, { s: 8.2, c: C.soft, w: 188 });
      if (r.added) text('ajouté le ' + frDate(r.added), M + X.st, y - 37, { s: 7.4, c: C.soft, w: 84 });
      if (r.proof) text('Justificatifs : fiche n° ' + r.n, M + W - 6, y - 37, { b: true, s: 8.2, c: C.ok, right: true });
      text(r.cond, M + X.st, y - 14, { b: true, s: 9, w: 84 }); text([r.lang, r.ed].filter(Boolean).join(', '), M + X.st, y - 26, { s: 8.2, c: C.soft, w: 84 });
      text(String(r.qty), M + X.qty, y - 14, { s: 9, right: true });
      text(euro(r.unit), M + X.tot - 12, y - 14, { s: 9, right: true }); text(r.src + (r.upd ? ' (' + frDate(r.upd) + ')' : ''), M + W - 6, y - 26, { s: 7.4, c: C.soft, right: true, w: 185 });
      text(r.unit > 0 ? euro(r.unit * r.qty) : '-', M + W - 6, y - 14, { b: true, s: 9.5, right: true });
      y -= H; line(M, M + W, y);
      if (++done % 25 === 0) { say('Inventaire : ' + done + ' lignes sur ' + rows.length); await new Promise(z => setTimeout(z, 0)); }
    }
    y -= 10;
  }
  if (rest.n) { need(30); para('Autres objets non détaillés (' + rest.label + ') : ' + plural(rest.n, 'objet', 'objets') + ', ' + euro(rest.v) + '.', M, W, { b: true }); }
  need(40); y -= 4; box(M, y, W, 28, C.navy); text('Total estimé de la collection', M + 12, y - 18, { b: true, s: 11, c: C.white }); text(euro(all), M + W - 12, y - 18, { b: true, s: 12, c: C.gold, right: true }); y -= 40;
  if (uncoted.length) para(plural(uncoted.length, 'ligne n’a', 'lignes n’ont') + ' pas encore de prix du marché : la valeur comptée est nulle, elle est à fixer avec un professionnel.', M, W, { s: 9, c: C.soft });

  // ——— 3. Fiches ———
  const annex = [];
  for (const r of proved) {
    say('Fiche de ' + clean(r.name));
    running = '3. Fiches et justificatifs'; newPage(running);
    const p = r.proof; text('Objet n° ' + r.n, M, y - 10, { b: true, s: 10, c: C.soft }); y -= 20;
    para(r.name + (r.num ? ' ' + r.num : ''), M, W, { b: true, s: 16 }); y -= 4;
    page.drawRectangle({ x: M, y: y - 3, width: 34, height: 3, color: C.gold }); y -= 18;
    const facts = [['Extension', r.set], ['Rareté', r.rarity], ['Langue', [r.lang, r.ed].filter(Boolean).join(', ')], [r.kind === 'graded' ? 'Note déclarée' : 'État déclaré', r.cond], ['Quantité', String(r.qty)], ['Certificat', r.cert ? r.cert + (r.co === 'PSA' ? ' (à vérifier sur psacard.com/cert)' : '') : ''], ['Valeur unitaire', euro(r.unit)], ['Source du prix', r.src + (r.upd ? ', ' + frDate(r.upd) : '')],
      ['Date d’achat', frDate(p.date)], ['Prix payé', p.price > 0 ? euro(p.price) : ''], ['Vendeur', p.seller], ['Ajout dans l’app', frDate(r.added)], ['Remarques', p.note]].filter(x => x[1]);
    facts.forEach(([k, v], i) => { const ls = wrap(v, B, 9.5, W - 130); need(ls.length * 13 + 5); if (i % 2 === 0) box(M, y, W, ls.length * 13 + 5, C.bg); text(k, M + 10, y - 12.5, { c: C.soft }); ls.forEach((l, j) => text(l, M + 120, y - 12.5 - j * 13, { b: true })); y -= ls.length * 13 + 5; });
    y -= 14;
    const shots = (p.photos || []).filter(f => f.jpg), ph = shots.filter(f => f.k !== 'facture'), inv = shots.filter(f => f.k === 'facture');
    if (ph.length) { need(230); text('Photos du propriétaire', M, y - 10, { b: true, s: 11 }); y -= 22; }
    for (let i = 0; i < ph.length; i += 2) {
      const h = Math.min(300, ph.length > 2 ? 270 : 300); need(h + 24);
      for (let j = 0; j < 2 && ph[i + j]; j++) { const f = ph[i + j], x = M + j * (half + 14), im = await pic(f.jpg); box(x, y, half, h, C.bg); if (im) contain(im, x + 6, y - 6, half - 12, h - 12); text(f.label + ', ajoutée le ' + frDate(f.at), x, y - h - 12, { s: 8.2, c: C.soft, w: half }); }
      y -= h + 26;
    }
    for (const f of inv) {
      newPage(running); text('Objet n° ' + r.n + ' : facture ou justificatif d’achat', M, y - 10, { b: true, s: 11 }); text('Ajouté le ' + frDate(f.at), M, y - 24, { s: 8.5, c: C.soft }); y -= 36;
      const im = await pic(f.jpg); if (im) contain(im, M, y, W, y - BOTTOM);
    }
    for (const f of (p.photos || []).filter(q => q.pdf)) {
      try {
        const src = await PDFDocument.load(f.pdf), pages = await doc.copyPages(src, src.getPageIndices().slice(0, 10));
        pages.forEach((pg, i) => { doc.addPage(pg); annex.push([pg, 'Objet n° ' + r.n + ' : facture fournie par le propriétaire, page ' + (i + 1)]); });
      } catch (e) { warn.push(r.name); need(30); para('Une facture PDF fournie pour cet objet n’a pas pu être jointe (fichier protégé ou illisible) : à transmettre à part.', M, W, { s: 9, c: C.soft }); }
    }
    await new Promise(z => setTimeout(z, 0));
  }

  // ——— Méthode ———
  const nM = proved.length ? 4 : 3;
  running = nM + '. Méthode d’estimation'; newPage(running); h1('Méthode d’estimation et sources des prix');
  [['Cartes non gradées', 'Valeur d’un exemplaire Near Mint : tendance calculée par Cardmarket sur les ventes (toutes langues confondues pour une carte française), sauf pour une partie des cartes, où elle vient de ventes réussies relevées sur eBay (le plus souvent leur moyenne, moins 5 %). Carte anglaise : prix du marché TCGplayer converti en euros. Carte japonaise : tendance de la version japonaise sur Cardmarket. La source et la date figurent sur chaque ligne.'],
    ['État', d.valOn === false ? 'Le propriétaire a choisi de ne pas appliquer de correction selon l’état : les cartes non gradées sont comptées au prix Near Mint, même quand un état moins bon est déclaré.' : 'La valeur Near Mint est corrigée selon l’état déclaré : Mint 108 %, Near Mint 100 %, Excellent 85 %, Good 70 %, Played 55 %, Poor 30 %. Un produit scellé à la boîte abîmée compte pour 85 %. Ces pourcentages sont des estimations de Dropicards.'],
    ['Cartes gradées', 'Moyenne des ventes réussies relevées sur eBay pour la même carte et la même note quand elles existent (leur nombre est indiqué, avec la date de la dernière vente). Sinon, estimation calculée par Dropicards à partir du prix de la carte non gradée : elle est signalée par le mot « Estimation ».'],
    ['Produits scellés', 'Tendance Cardmarket du produit, à la date indiquée.'],
    ['Limites', 'Les prix des cartes varient vite, à la hausse comme à la baisse. Une mention « à confirmer » ou « Estimation » signale un prix moins sûr. Pour les objets de grande valeur, une estimation par un professionnel, faite avant tout sinistre, complète utilement ce document.']
  ].forEach(([t, v]) => { h2(t); para(v, M, W, { s: 10, lh: 14.5 }); });

  // ——— Déclaration ———
  running = (nM + 1) + '. Déclaration'; newPage(running); h1('Déclaration du propriétaire');
  para('Je soussigné(e) ' + (clean(me.name) || '……………………………………………') + ', déclare que les objets décrits dans cet inventaire ' + (me.claim ? 'étaient en ma possession avant le sinistre n° ' + clean(me.claim) : 'sont en ma possession à la date du ' + frDate(d.day)) + ', que leur état et leur note sont indiqués de bonne foi, et que les photos et justificatifs joints correspondent à ces objets.', M, W, { s: 10.5, lh: 16 }); y -= 10;
  para('Cet inventaire est une photographie de ma collection à cette date. Il peut être complété ou corrigé, et je tiens à la disposition de l’assureur les objets, les étuis de gradation et les originaux des justificatifs.', M, W, { s: 10.5, lh: 16 }); y -= 22;
  text('Fait à', M, y - 10); line(M + 34, M + 220, y - 12); text('le', M + 236, y - 10); line(M + 250, M + 400, y - 12); y -= 34;
  text('Signature', M, y - 10); box(M, y - 18, 260, 90, undefined, C.line); y -= 136;
  para('Application indépendante, non affiliée à Nintendo, GAME FREAK, Creatures ou The Pokémon Company. Les noms et visuels des cartes appartiennent à leurs titulaires et servent ici à identifier les objets. Cardmarket, TCGplayer, eBay, PSA, PCA et CCC sont cités comme sources ou comme entreprises de gradation, sans partenariat.', M, W, { s: 8.5, c: C.soft });

  const pages = doc.getPages(), own = new Map(annex);
  pages.forEach((pg, i) => {
    page = pg; const s = pg.getSize(), t = own.get(pg);
    if (t) { pg.drawRectangle({ x: 0, y: 0, width: s.width, height: 20, color: C.white }); }
    pg.drawText(fit(t || 'Réf. ' + d.ref + ' · Inventaire déclaratif établi par le propriétaire avec Dropicards', F, 7.5, s.width - 2 * M - 60), { x: M, y: t ? 7 : 26, size: 7.5, font: F, color: C.soft });
    const n = 'Page ' + (i + 1) + ' sur ' + pages.length; pg.drawText(n, { x: s.width - M - width(n, F, 7.5), y: t ? 7 : 26, size: 7.5, font: F, color: C.soft });
  });
  say('Enregistrement');
  return { bytes: await doc.save(), pages: pages.length, warn };
}
if (typeof window !== 'undefined') window.AssurePDF = { make };
