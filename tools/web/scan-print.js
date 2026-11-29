  // ——— Scan : empreinte visuelle d'une carte (2026-11-08, demande du porteur : scan beaucoup plus précis) ———
  // La lecture du texte (numéro, nom) échoue souvent : petits caractères, reflets, cartes anciennes. On reconnaît donc
  // aussi le dessin : chaque carte du catalogue a une empreinte de 16 octets (deux « hachages perceptifs » de 64 bits :
  // la carte entière, et le haut de la carte où se trouve l'illustration), calculée chaque semaine par GitHub Actions
  // sur les visuels TCGdex avec ce même fichier (tools/scan/prints.mjs). Au scan, l'empreinte de l'image de la caméra
  // est comparée à toutes (distance de Hamming) : les cartes au dessin le plus proche sont proposées, le numéro et le
  // nom lus départagent les réimpressions au même dessin.
  // Hachage perceptif : image réduite à 32 × 32 en niveaux de gris, transformée en cosinus (DCT), 8 × 8 basses
  // fréquences comparées à leur médiane. Il résiste au flou, à la compression, aux écarts de lumière et de couleur.
  // Ce fichier est aussi chargé seul (page de calcul des empreintes) : il ne dépend d'aucun autre module.
  const ScanPrint = (function () {
    const N = 32, K = 8, SIDE = 128;
    // Zones de la carte (fractions) : carte sans son bord extérieur, et illustration (haut de la carte).
    const ZONES = [[0.05, 0.04, 0.95, 0.96], [0.08, 0.1, 0.92, 0.52]];
    const COS = (() => { const t = new Float64Array(K * N); for (let u = 0; u < K; u++) for (let x = 0; x < N; x++) t[u * N + x] = Math.cos((2 * x + 1) * u * Math.PI / (2 * N)); return t; })();
    let cv = null;
    const canvas = () => { if (!cv) { cv = document.createElement('canvas'); cv.width = cv.height = SIDE; } return cv; };
    // Niveaux de gris N × N d'une zone (src : image, vidéo ou canevas ; r : rectangle de la carte en pixels de src).
    // Deux étapes (SIDE puis moyenne par blocs) : même résultat qu'on parte d'un visuel de 245 px ou d'une photo.
    // r.a : inclinaison de la carte (radians, sens des aiguilles d'une montre), redressée avant la comparaison.
    function gray(src, r, z) {
      const c = canvas(), g = c.getContext('2d', { willReadFrequently: true });
      const sx = r.sx + r.sw * z[0], sy = r.sy + r.sh * z[1], sw = r.sw * (z[2] - z[0]), sh = r.sh * (z[3] - z[1]);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, SIDE, SIDE);
      if (r.a) {
        // Zone tournée autour du centre de la carte : point de l'image → carte droite → zone → canevas.
        g.translate(SIDE / 2, SIDE / 2); g.scale(SIDE / sw, SIDE / sh);
        g.translate(-(sx + sw / 2 - r.sx - r.sw / 2), -(sy + sh / 2 - r.sy - r.sh / 2));
        g.rotate(-r.a); g.translate(-(r.sx + r.sw / 2), -(r.sy + r.sh / 2));
        g.drawImage(src, 0, 0);
        g.setTransform(1, 0, 0, 1, 0, 0);
      } else g.drawImage(src, sx, sy, sw, sh, 0, 0, SIDE, SIDE);
      const d = g.getImageData(0, 0, SIDE, SIDE).data, out = new Float64Array(N * N), b = SIDE / N;
      for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
        const i = (y * SIDE + x) * 4;
        out[((y / b) | 0) * N + ((x / b) | 0)] += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      }
      return out;
    }
    // 63 bits (2 × 32, le dernier à 0) : DCT 8 × 8 basses fréquences, sans la composante continue, comparées à leur médiane.
    function phash(px) {
      const tmp = new Float64Array(K * N), co = [];
      for (let u = 0; u < K; u++) for (let x = 0; x < N; x++) { let s = 0; for (let y = 0; y < N; y++) s += px[y * N + x] * COS[u * N + y]; tmp[u * N + x] = s; }
      for (let u = 0; u < K; u++) for (let v = 0; v < K; v++) { let s = 0; for (let x = 0; x < N; x++) s += tmp[u * N + x] * COS[v * N + x]; co.push(s); }
      const ac = co.slice(1), med = ac.slice().sort((a, b) => a - b)[(ac.length / 2) | 0];
      let hi = 0, lo = 0;
      for (let i = 0; i < 63; i++) { const bit = ac[i] > med ? 1 : 0; if (i < 32) hi = (hi | (bit << i)) >>> 0; else lo = (lo | (bit << (i - 32))) >>> 0; }
      return [hi, lo];
    }
    // Empreinte (4 entiers de 32 bits) de la carte qui occupe le rectangle r de src.
    function print(src, r) { const a = phash(gray(src, r, ZONES[0])), b = phash(gray(src, r, ZONES[1])); return new Uint32Array([a[0], a[1], b[0], b[1]]); }
    const pop = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0xF0F0F0F) * 0x1010101) >>> 24; };
    // Index : { ids, h (Uint32Array, 4 par carte) } ; fichier web/data/scan-prints.json (base64).
    function load(doc) {
      const bin = atob(doc.b64), n = doc.ids.length, h = new Uint32Array(n * 4), dv = new DataView(new ArrayBuffer(bin.length));
      for (let i = 0; i < bin.length; i++) dv.setUint8(i, bin.charCodeAt(i));
      for (let i = 0; i < n * 4; i++) h[i] = dv.getUint32(i * 4, true);
      return { ids: doc.ids, h: h };
    }
    function encode(list) {
      const buf = new DataView(new ArrayBuffer(list.length * 16));
      list.forEach((p, i) => { for (let k = 0; k < 4; k++) buf.setUint32(i * 16 + k * 4, p[k], true); });
      let s = ''; const u = new Uint8Array(buf.buffer);
      for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
      return btoa(s);
    }
    // Les cartes au dessin le plus proche : distance = carte entière + illustration (0 à 128). prints : empreintes de la
    // photo (plusieurs cadrages) ; on garde la meilleure par carte. Résultat trié, k cartes au plus.
    function nearest(idx, prints, k) {
      const n = idx.ids.length, h = idx.h, best = new Uint16Array(n).fill(999);
      for (const p of prints) for (let i = 0, j = 0; i < n; i++, j += 4) {
        const d = pop(h[j] ^ p[0]) + pop(h[j + 1] ^ p[1]) + pop(h[j + 2] ^ p[2]) + pop(h[j + 3] ^ p[3]);
        if (d < best[i]) best[i] = d;
      }
      const out = [];
      for (let i = 0; i < n; i++) if (best[i] <= 52) out.push(i);
      out.sort((a, b) => best[a] - best[b]);
      return out.slice(0, k || 12).map(i => ({ id: idx.ids[i], d: best[i] }));
    }
    // Cadrages essayés autour du rectangle de la carte (carte jamais exactement dans le cadre), et inclinaisons
    // voisines de celle mesurée (r.a) : ± 1,5° (carte tenue à la main).
    function jitter(r) {
      const a = r.a || 0, out = [r];
      [[-0.03, 0, 1], [0.03, 0, 1], [0, -0.025, 1], [0, 0.025, 1], [0, 0, 0.95], [0, 0, 1.05]].forEach(([dx, dy, s]) => {
        const w = r.sw * s, h = r.sh * s;
        out.push({ sx: r.sx + (r.sw - w) / 2 + dx * r.sw, sy: r.sy + (r.sh - h) / 2 + dy * r.sh, sw: w, sh: h, a: a });
      });
      [-0.026, 0.026].forEach(d => out.push({ sx: r.sx, sy: r.sy, sw: r.sw, sh: r.sh, a: a + d }));
      return out;
    }
    // ——— Où est la carte ? ———
    // src : l'image de la caméra autour du cadre ; f : le cadre affiché (en pixels de src). La carte est rarement pile
    // dans le cadre (plus petite, décalée, un peu tournée). On cherche ses quatre bords : là où la couleur moyenne
    // change nettement (bord jaune, argenté ou sombre de la carte sur la table). Image réduite à 240 px de large ;
    // couleur moyenne de chaque ligne (sur le milieu de la largeur) et de chaque colonne (sur le milieu de la hauteur),
    // ce qui efface le détail de l'illustration ; meilleur rectangle aux proportions d'une carte (63 × 88 mm), le plus
    // grand à force égale (le cadre de l'illustration est à l'intérieur). Rien de net : le cadre lui-même.
    const AR = 63 / 88;
    let lc = null;
    function locate(src, f) {
      const W = 240, sc = W / f.sw, mx = 0.12;
      const SW = src.videoWidth || src.naturalWidth || src.width, SH = src.videoHeight || src.naturalHeight || src.height;
      const ox = Math.max(0, f.sx - f.sw * mx), oy = Math.max(0, f.sy - f.sh * mx);
      const ex = Math.min(SW, f.sx + f.sw * (1 + mx)), ey = Math.min(SH, f.sy + f.sh * (1 + mx));
      const w = Math.max(8, Math.round((ex - ox) * sc)), h = Math.max(8, Math.round((ey - oy) * sc));
      if (!lc) lc = document.createElement('canvas');
      lc.width = w; lc.height = h;
      const g = lc.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = true;
      g.drawImage(src, ox, oy, ex - ox, ey - oy, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data;
      const fx0 = (f.sx - ox) * sc, fy0 = (f.sy - oy) * sc, fw = f.sw * sc, fh = f.sh * sc;
      // Couleur moyenne des lignes (colonnes x0..x1) et des colonnes (lignes y0..y1).
      const xa = Math.max(0, Math.round(fx0 + fw * 0.25)), xb = Math.min(w, Math.round(fx0 + fw * 0.75));
      const ya = Math.max(0, Math.round(fy0 + fh * 0.25)), yb = Math.min(h, Math.round(fy0 + fh * 0.75));
      const rows = new Float32Array(h * 3), cols = new Float32Array(w * 3);
      for (let y = 0; y < h; y++) for (let x = xa; x < xb; x++) { const j = (y * w + x) * 4; rows[y * 3] += d[j]; rows[y * 3 + 1] += d[j + 1]; rows[y * 3 + 2] += d[j + 2]; }
      for (let x = 0; x < w; x++) for (let y = ya; y < yb; y++) { const j = (y * w + x) * 4; cols[x * 3] += d[j]; cols[x * 3 + 1] += d[j + 1]; cols[x * 3 + 2] += d[j + 2]; }
      for (let i = 0; i < rows.length; i++) rows[i] /= Math.max(1, xb - xa);
      for (let i = 0; i < cols.length; i++) cols[i] /= Math.max(1, yb - ya);
      // Force d'un bord : écart de couleur entre 2 px avant et 2 px après.
      const edge = (m, n) => { const e = new Float32Array(n); for (let i = 2; i < n - 2; i++) { const a = (i - 2) * 3, b = (i + 2) * 3; e[i] = Math.hypot(m[b] - m[a], m[b + 1] - m[a + 1], m[b + 2] - m[a + 2]); } return e; };
      // Position fine d'un bord : centre de la bosse autour du pic (au dixième de pixel).
      const fine = (e, p) => { let sw = 0, sx = 0; for (let i = Math.max(0, p - 3); i <= Math.min(e.length - 1, p + 3); i++) { const v = Math.max(0, e[i] - e[p] * 0.5); sw += v; sx += v * i; } return sw ? sx / sw : p; };
      const R = edge(rows, h), C = edge(cols, w);
      const peaks = (a, lo, hi, k) => {
        const out = [], i0 = Math.max(2, Math.ceil(lo)), i1 = Math.min(a.length - 3, Math.floor(hi));
        for (let i = i0; i <= i1; i++) if (a[i] >= 18 && a[i] >= a[i - 1] && a[i] > a[i + 1]) out.push(i);
        return out.sort((p, q) => a[q] - a[p]).slice(0, k || 6);
      };
      const tops = peaks(R, fy0 - fh * 0.12, fy0 + fh * 0.3), bots = peaks(R, fy0 + fh * 0.6, fy0 + fh * 1.12);
      const lefts = peaks(C, fx0 - fw * 0.12, fx0 + fw * 0.3), rights = peaks(C, fx0 + fw * 0.6, fx0 + fw * 1.12);
      // Rectangles aux proportions d'une carte, du plus net au moins net.
      const list = [];
      for (const t of tops) for (const b of bots) for (const l of lefts) for (const r of rights) {
        const cw = r - l, ch = b - t, ar = cw / ch;
        if (ch < fh * 0.6 || Math.abs(ar - AR) > 0.05) continue;
        const v = Math.min(R[t], R[b], C[l], C[r]) * (1 - 6 * Math.abs(ar - AR)) * (0.85 + 0.15 * ch / fh);
        if (v >= 16) list.push({ v: v, t: t, b: b, l: l, r: r });
      }
      if (!list.length) return Object.assign({ found: false }, f);
      list.sort((p, q) => q.v - p.v);
      // Bord jaune de la carte : ses deux limites (table → bord, bord → illustration) sont nettes ; on garde
      // la plus extérieure si elle est assez forte (jusqu'à 6 % de la carte vers l'extérieur).
      const out = (arr, list, v, dir, span) => { let o = v; list.forEach(p => { if ((p - v) * dir > 0 && Math.abs(p - v) <= span && arr[p] >= 0.4 * arr[v] && (p - o) * dir > 0) o = p; }); return o; };
      const allT = peaks(R, fy0 - fh * 0.15, fy0 + fh * 0.3, 40), allB = peaks(R, fy0 + fh * 0.6, fy0 + fh * 1.15, 40);
      const allL = peaks(C, fx0 - fw * 0.15, fx0 + fw * 0.3, 40), allR = peaks(C, fx0 + fw * 0.6, fx0 + fw * 1.15, 40);
      const colsIn = (y0, y1) => { const m = new Float32Array(w * 3), a0 = Math.max(0, Math.round(y0)), a1 = Math.min(h, Math.round(y1)); for (let x = 0; x < w; x++) for (let y = a0; y < a1; y++) { const j = (y * w + x) * 4; m[x * 3] += d[j]; m[x * 3 + 1] += d[j + 1]; m[x * 3 + 2] += d[j + 2]; } for (let i = 0; i < m.length; i++) m[i] /= Math.max(1, a1 - a0); return edge(m, w); };
      const rowsIn = (x0, x1) => { const m = new Float32Array(h * 3), a0 = Math.max(0, Math.round(x0)), a1 = Math.min(w, Math.round(x1)); for (let y = 0; y < h; y++) for (let x = a0; x < a1; x++) { const j = (y * w + x) * 4; m[y * 3] += d[j]; m[y * 3 + 1] += d[j + 1]; m[y * 3 + 2] += d[j + 2]; } for (let i = 0; i < m.length; i++) m[i] /= Math.max(1, a1 - a0); return edge(m, h); };
      const near = (e, x0) => { let bx = -1, bv = 0; for (let x = Math.max(2, x0 - 10); x <= Math.min(e.length - 3, x0 + 10); x++) if (e[x] > bv) { bv = e[x]; bx = x; } return bv >= 14 ? fine(e, bx) : null; };
      const at = i => { const k = Math.round(i); return k >= 2 && k < R.length - 2 ? Math.max(R[k - 1], R[k], R[k + 1]) : 0; };
      // Rectangle retenu → rectangle de la carte en pixels de src (ext : avec le bord jaune cherché vers l'extérieur ;
      // flat : sans mesurer l'inclinaison, inutile pour les rectangles de rechange).
      const refine = (c, ext, flat) => {
        const best = { t: c.t, b: c.b, l: c.l, r: c.r };
        if (ext) {
          const sp = (best.b - best.t) * 0.06;
          best.t = out(R, allT, best.t, -1, sp); best.b = out(R, allB, best.b, 1, sp);
          best.l = out(C, allL, best.l, -1, sp); best.r = out(C, allR, best.r, 1, sp);
        }
        // Inclinaison : bords gauche et droit cherchés séparément dans le haut et le bas de la carte.
        let ang = 0;
        if (!flat) {
          const ch0 = best.b - best.t, Ct = colsIn(best.t + ch0 * 0.12, best.t + ch0 * 0.36), Cb = colsIn(best.t + ch0 * 0.64, best.t + ch0 * 0.88);
          const slope = x0 => { const a = near(Ct, x0), b = near(Cb, x0); return a === null || b === null ? null : Math.atan2(a - b, ch0 * 0.52); };
          // Bords haut et bas de même, dans la gauche et la droite de la carte ; inclinaison = médiane des 4 mesures.
          const cw0 = best.r - best.l;
          const Rl = rowsIn(best.l + cw0 * 0.12, best.l + cw0 * 0.36), Rrt = rowsIn(best.l + cw0 * 0.64, best.l + cw0 * 0.88);
          const tilt = y0 => { const a = near(Rl, y0), b = near(Rrt, y0); return a === null || b === null ? null : Math.atan2(b - a, cw0 * 0.52); };
          const all = [slope(best.l), slope(best.r), tilt(best.t), tilt(best.b)].filter(v => v !== null && Math.abs(v) < 0.1).sort((p, q) => p - q);
          ang = all.length >= 2 ? (all.length % 2 ? all[all.length >> 1] : (all[all.length / 2 - 1] + all[all.length / 2]) / 2) : 0;
        }
        let T = fine(R, best.t), B = fine(R, best.b);
        const L = fine(C, best.l), Rr = fine(C, best.r);
        // La largeur est la mesure la plus sûre (bords gauche et droit nets sur toute la hauteur) : la hauteur en
        // découle (63 × 88 mm), à partir du bord haut ou du bord bas, celui dont le bord opposé attendu est le plus net.
        const H0 = (Rr - L) / AR;
        if (Math.abs((B - T) - H0) > H0 * 0.03) { if (at(T + H0) >= at(B - H0)) B = T + H0; else T = B - H0; }
        // a : inclinaison mesurée (le rectangle englobe la carte ; scan.js redresse l'image et cherche à nouveau).
        return { sx: ox + (L + 0.5) / sc, sy: oy + (T + 0.5) / sc, sw: (Rr - L) / sc, sh: (B - T) / sc, a: Math.abs(ang) > 0.005 ? ang : 0, found: true };
      };
      const main = refine(list[0], true);
      // Carte dans une protection (2026-11-26, porteur : scan sous pochette ou toploader) : le plastique a lui aussi des
      // bords nets, aux proportions proches d'une carte (toploader 76 × 102 mm), autour de la carte. main.more() donne
      // d'autres rectangles possibles, calculés seulement si on les demande : le meilleur sans son bord cherché vers
      // l'extérieur (qui saute de la carte au plastique), puis ceux à l'intérieur du meilleur (d'abord ceux qui en
      // rentrent par le plus de côtés : la carte posée au fond du toploader rentre par le haut et les deux côtés), puis
      // les autres. scan.js garde celui dont le dessin ressemble le plus à une carte du catalogue.
      main.more = () => {
        const alts = [], tol = 0.022 * fw, b0 = list[0];
        const differ = (a, o) => Math.max(Math.abs(a.sx - o.sx), Math.abs(a.sy - o.sy), Math.abs(a.sx + a.sw - o.sx - o.sw), Math.abs(a.sy + a.sh - o.sy - o.sh)) * sc > tol;
        const add = r => { if (alts.length < 8 && [main].concat(alts).every(o => differ(r, o))) alts.push(r); };
        add(refine(b0, false, true));
        const inward = c => (c.t - b0.t > tol) + (b0.b - c.b > tol) + (c.l - b0.l > tol) + (b0.r - c.r > tol);
        const inside = c => c.t >= b0.t - 2 && c.b <= b0.b + 2 && c.l >= b0.l - 2 && c.r <= b0.r + 2 && inward(c) > 0;
        const seen = [b0], fresh = c => seen.every(o => Math.max(Math.abs(c.t - o.t), Math.abs(c.b - o.b), Math.abs(c.l - o.l), Math.abs(c.r - o.r)) > tol);
        const nested = list.filter(c => c.v >= 0.3 * b0.v && inside(c)).sort((p, q) => inward(q) - inward(p) || q.v - p.v);
        const others = list.filter(c => c.v >= 0.3 * b0.v && !inside(c));
        let n = 0;
        for (const c of nested.concat(others)) {
          if (n >= 6) break;
          if (!fresh(c)) continue;
          seen.push(c); n++; add(refine(c, false, true)); add(refine(c, true, true));
        }
        return alts;
      };
      return main;
    }
    // ——— Bord doré des réimpressions des 30 ans ———
    // Les 30 réimpressions de la Collection Classique ont le même dessin et le même numéro que leur carte d'origine ;
    // seul le bord change : doré à paillettes (grain fort, peu saturé) au lieu de jaune uni (saturé) ou argenté.
    // Anneau de 1,2 % à 3,2 % de la largeur à l'intérieur de la carte : grain (écart à la moyenne des 4 voisins,
    // rapporté à la luminosité, en %) et saturation moyenne. Mesuré sur la photo du porteur (Cizayox ex 30 ans, sous
    // pochette) : grain 3,9, saturation 0,27 ; bords jaunes des scans TCGdex : saturation 0,5 à 0,86, grain sous 2,4.
    let bc = null;
    function border(src, r) {
      const W = 360, H = Math.max(8, Math.round(W / r.sw * r.sh));
      if (!bc) bc = document.createElement('canvas');
      bc.width = W; bc.height = H;
      const g = bc.getContext('2d', { willReadFrequently: true });
      g.drawImage(src, r.sx, r.sy, r.sw, r.sh, 0, 0, W, H);
      const d = g.getImageData(0, 0, W, H).data, Y = new Float32Array(W * H);
      for (let i = 0; i < W * H; i++) Y[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
      const a = Math.round(W * 0.012), b = Math.round(W * 0.032);
      let e = 0, n = 0, lum = 0, sat = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const m = Math.min(x, W - 1 - x, y, H - 1 - y);
        if (m < a || m > b) continue;
        const i = y * W + x;
        e += Math.abs(Y[i] - (Y[i - 1] + Y[i + 1] + Y[i - W] + Y[i + W]) / 4); lum += Y[i]; n++;
        const R = d[i * 4], G = d[i * 4 + 1], B = d[i * 4 + 2], mx = Math.max(R, G, B);
        sat += mx ? (mx - Math.min(R, G, B)) / mx : 0;
      }
      return n ? { grain: 100 * e / Math.max(1, lum), sat: sat / n } : null;
    }
    // Image redressée : tournée de -a autour de son centre (même taille), pour retrouver une carte droite.
    // out : canevas de destination (chaque lecture garde le sien : la lecture du texte se fait plus tard).
    function deskew(src, a, out) {
      const W = src.videoWidth || src.naturalWidth || src.width, H = src.videoHeight || src.naturalHeight || src.height;
      const dc = out || document.createElement('canvas');
      dc.width = W; dc.height = H;
      const g = dc.getContext('2d', { willReadFrequently: true });
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.translate(W / 2, H / 2); g.rotate(-a); g.translate(-W / 2, -H / 2);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(src, 0, 0, W, H);
      g.setTransform(1, 0, 0, 1, 0, 0);
      return dc;
    }
    // ——— Reflet d'une protection plastique (2026-11-26, porteur : scan sous pochette ou toploader) ———
    // Sous un toploader ou une pochette, le reflet d'une lampe ou d'une fenêtre fait une bande droite de lumière blanche
    // qui traverse la carte : chaque couleur c y devient c + (255 − c) × α, α allant de 0 (rien) à 1 (blanc). Sans ce
    // reflet, le dessin est reconnu presque aussi bien que sans plastique (banc d'essai) ; avec, il ne l'est presque plus.
    // Mesure : pour 12 directions, on suit des lignes parallèles qui traversent toute la carte et on note, sur chacune,
    // le niveau de ses pixels les plus sombres (15 % des pixels, plus petit des trois canaux) : une ligne de carte croise
    // toujours du texte, des traits ou des ombres, sauf dans le reflet. La direction où ce niveau fait la bosse la plus
    // nette est celle du reflet ; la bosse donne α de chaque ligne, et on retire le reflet : c = 255 − (255 − c') / (1 − α).
    // Pas de bosse nette (pas de bande de reflet) : null, l'image n'est pas touchée. Copie réduite de la carte et de 6 %
    // autour (160 px de large). Seulement pour la photo, jamais pour les empreintes du catalogue ; renvoie le canevas et
    // le rectangle de la carte dans ce canevas.
    const DG = { tie: 0.85, wide: 0.7, mb: 32 };
    function deglare(src, r, out) {
      const m = 0.06, W = 160, x0 = r.sx - r.sw * m, y0 = r.sy - r.sh * m, w0 = r.sw * (1 + 2 * m), h0 = r.sh * (1 + 2 * m);
      const H = Math.max(8, Math.round(W * h0 / w0)), k = W / w0, c = out || document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      // Découpe gardée dans l'image (Safari ne dessine rien si le rectangle source déborde).
      const SW = src.videoWidth || src.naturalWidth || src.width, SH = src.videoHeight || src.naturalHeight || src.height;
      const ax = Math.max(0, x0), ay = Math.max(0, y0), bx = Math.min(SW, x0 + w0), by = Math.min(SH, y0 + h0);
      if (bx - ax >= 1 && by - ay >= 1) g.drawImage(src, ax, ay, bx - ax, by - ay, (ax - x0) * k, (ay - y0) * k, (bx - ax) * k, (by - ay) * k);
      const img = g.getImageData(0, 0, W, H), d = img.data;
      // Pixels de la carte seulement (sans les 6 % autour ni son bord extérieur) : plus petit canal, en 64 niveaux.
      const cx0 = Math.round(W * (m + 0.03) / (1 + 2 * m)), cx1 = W - cx0, cy0 = Math.round(H * (m + 0.03) / (1 + 2 * m)), cy1 = H - cy0;
      const cw = cx1 - cx0, chh = cy1 - cy0, mn = new Uint8Array(cw * chh);
      for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) { const j = ((y + cy0) * W + x + cx0) * 4; mn[y * cw + x] = Math.min(d[j], d[j + 1], d[j + 2]) >> 2; }
      // Chaque ligne est coupée en 3 tronçons : un reflet relève les trois, une zone claire du dessin seulement une partie.
      const BIN = 3, ccx = cw / 2, ccy = chh / 2, NB = Math.ceil(Math.hypot(cw, chh) / BIN) + 2, hist = new Uint16Array(NB * 3 * 64), cnt = new Uint16Array(NB * 3);
      // Autour de la carte (les 6 % hors de la carte) : un reflet sur le plastique continue au-delà du bord de la carte,
      // une zone claire imprimée sur la carte (fond argenté, encadré de texte) s'arrête à son bord (2026-11-28).
      const mx0 = Math.round(W * m / (1 + 2 * m)), mx1 = W - mx0, my0 = Math.round(H * m / (1 + 2 * m)), my1 = H - my0;
      const mm = new Uint8Array(W * H), hm = new Uint16Array(NB * 64), cm = new Uint16Array(NB);
      for (let i = 0; i < W * H; i++) mm[i] = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) >> 2;
      // Niveau des 15 % de pixels les plus sombres d'un histogramme (64 niveaux).
      const low15 = (h, o, n) => { let s = 0, q = 0; const lim = n * 0.15; for (; q < 64 && (s += h[o + q]) < lim; q++); return q * 4; };
      // Mesure pour une direction th (lignes perpendiculaires à th) : niveau de chaque ligne, bosse du reflet, part des
      // lignes relevées (au-delà de 60 %, c'est un voile uniforme, sans effet sur l'empreinte), et la bosse continue-t-elle
      // hors de la carte (cont).
      const dir = th => {
        const ux = Math.cos(th), uy = Math.sin(th);
        hist.fill(0); cnt.fill(0); hm.fill(0); cm.fill(0);
        for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
          if (x >= mx0 && x < mx1 && y >= my0 && y < my1) continue;
          const b = Math.round(((x - cx0 - ccx) * ux + (y - cy0 - ccy) * uy) / BIN + NB / 2);
          if (b >= 0 && b < NB) { hm[b * 64 + mm[y * W + x]]++; cm[b]++; }
        }
        // Un pixel sur quatre (une ligne sur deux, une colonne sur deux) : assez pour le niveau des pixels sombres.
        for (let y = 0; y < chh; y += 2) for (let x = 0; x < cw; x += 2) {
          const X = x - ccx, Y = y - ccy, b = Math.round((X * ux + Y * uy) / BIN + NB / 2), t = -X * uy + Y * ux;
          // Tronçon le long de la ligne : avant, milieu, après (bornes à ± 1/6 de la plus grande longueur de ligne).
          const seg = b * 3 + (t < -chh / 6 ? 0 : t > chh / 6 ? 2 : 1);
          hist[seg * 64 + mn[y * cw + x]]++; cnt[seg]++;
        }
        // Niveau des 15 % de pixels les plus sombres de chaque tronçon ; celui de la ligne = le plus bas des trois.
        let maxN = 0;
        for (let b = 0; b < NB; b++) maxN = Math.max(maxN, cnt[b * 3] + cnt[b * 3 + 1] + cnt[b * 3 + 2]);
        const P = new Float32Array(NB).fill(-1);
        for (let b = 0; b < NB; b++) {
          if (cnt[b * 3] + cnt[b * 3 + 1] + cnt[b * 3 + 2] < maxN * 0.35) continue;
          let low = 255;
          for (let sgi = 0; sgi < 3; sgi++) {
            const sg = b * 3 + sgi;
            if (cnt[sg] < 4) continue;
            let s = 0, q = 0; const lim = cnt[sg] * 0.15;
            for (; q < 64 && (s += hist[sg * 64 + q]) < lim; q++);
            low = Math.min(low, q * 4);
          }
          if (low < 255) P[b] = low;
        }
        const vals = Array.from(P).filter(v => v >= 0).sort((p, q) => p - q);
        if (vals.length < 10) return null;
        // Niveau ordinaire d'une ligne de carte (le tiers le plus bas) et bosse du reflet au-dessus ; une bande de reflet
        // n'occupe qu'une partie des lignes (au-delà de 60 %, c'est un voile uniforme, sans effet sur l'empreinte).
        const base = vals[Math.floor(vals.length * 0.33)], top = vals[vals.length - 1], wide = vals.filter(v => v - base >= 24).length / vals.length;
        // Hors de la carte : niveau des lignes les plus claires de la bosse (± 2 lignes), comparé au niveau ordinaire
        // autour de la carte.
        let pk = 0;
        for (let b = 0; b < NB; b++) if (P[b] > P[pk]) pk = b;
        const M = [];
        for (let b = 0; b < NB; b++) if (cm[b] >= 3) M.push(low15(hm, b * 64, cm[b]));
        M.sort((p, q) => p - q);
        let mpk = -1;
        for (let b = Math.max(0, pk - 2); b <= Math.min(NB - 1, pk + 2); b++) if (cm[b] >= 3) mpk = Math.max(mpk, low15(hm, b * 64, cm[b]));
        const cont = M.length >= 6 && mpk >= 0 && mpk - M[M.length >> 1] >= DG.mb;
        return { a: th, ux: ux, uy: uy, P: P, base: base, top: top, wide: wide, cont: cont, score: top - base };
      };
      // 12 directions (tous les 15°), puis autour de la meilleure, tous les 1,25° (2026-11-28 : une bande de reflet
      // suivie avec 5° d'écart déborde de ses lignes et reste visible après le retrait). Meilleure direction : la plus
      // forte bosse ; mais une direction dont la bosse continue hors de la carte (reflet sur le plastique) l'emporte si
      // elle est presque aussi forte (85 %) : une zone claire imprimée (fond argenté, encadré de texte) peut faire une
      // bosse un peu plus forte que le reflet. Jusqu'à 70 % de lignes relevées quand elle continue hors de la carte (une
      // carte argentée a déjà beaucoup de lignes claires).
      let best = null, bestC = null;
      const keep = c => {
        if (!c || c.wide > (c.cont ? DG.wide : 0.6)) return;
        if (!best || c.score > best.score) best = c;
        if (c.cont && (!bestC || c.score > bestC.score)) bestC = c;
      };
      for (let a = 0; a < 12; a++) keep(dir(a * Math.PI / 12));
      [best, bestC].filter((c, i, l) => c && l.indexOf(c) === i).map(c => c.a).forEach(a0 => { for (let k = -6; k <= 6; k++) if (k) keep(dir(a0 + k * Math.PI / 144)); });
      if (best && !best.cont && bestC && bestC.score >= DG.tie * best.score) best = bestC;
      // Pas de bande de reflet nette : rien à retirer.
      if (!best || best.top - best.base < 48 || best.top < 150) return null;
      // α de chaque ligne (lignes trop courtes : la plus proche mesurée), seulement dans la bosse autour de la ligne la
      // plus claire (lignes au moins 16 au-dessus du niveau ordinaire, 2 lignes plus sombres tolérées) ; ailleurs, les
      // écarts viennent du dessin et on n'y touche pas. Lissé sur ±2 lignes.
      const P = best.P, al = new Float32Array(NB), lv = new Float32Array(NB);
      let peak = 0;
      for (let b = 0; b < NB; b++) {
        let v = P[b];
        for (let k2 = 1; v < 0 && k2 < NB; k2++) v = P[b - k2] >= 0 ? P[b - k2] : P[b + k2] >= 0 ? P[b + k2] : -1;
        lv[b] = v;
        if (P[b] >= 0 && P[b] > P[peak]) peak = b;
      }
      const grow = dir => { let b = peak, miss = 0; for (let n2 = peak + dir; n2 >= 0 && n2 < NB; n2 += dir) { if (lv[n2] - best.base >= 16) { b = n2; miss = 0; } else if (++miss > 2) break; } return b; };
      const b0 = grow(-1), b1 = grow(1);
      for (let b = b0; b <= b1; b++) al[b] = Math.max(0, (lv[b] - best.base) / Math.max(1, 255 - best.base));
      const as = new Float32Array(NB);
      for (let b = 0; b < NB; b++) { let s = 0, q = 0; for (let k2 = Math.max(0, b - 2); k2 <= Math.min(NB - 1, b + 2); k2++) { s += al[k2]; q++; } as[b] = Math.min(0.92, s / q); }
      // Retrait du reflet sur tout le canevas (la bande continue hors de la carte). Cœur du reflet (α ≥ 0,45 : pixels
      // presque blancs, où le calcul inverse grossirait surtout le bruit de l'image) : marqué, puis rempli à travers la
      // bande par les pixels voisins non touchés (2026-11-28, banc d'essai sous toploader : distance au bon dessin 15 → 10).
      const ox = cx0 + ccx, oy = cy0 + ccy, burnt = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const b = Math.round(((x - ox) * best.ux + (y - oy) * best.uy) / BIN + NB / 2), A = b >= 0 && b < NB ? as[b] : 0;
        if (A <= 0.02) continue;
        const j = (y * W + x) * 4, t = 1 - A;
        if (A >= 0.45) { burnt[y * W + x] = 1; continue; }
        for (let q = 0; q < 3; q++) { const v = 255 - (255 - d[j + q]) / t; d[j + q] = v < 0 ? 0 : v; }
      }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!burnt[y * W + x]) continue;
        // Premier pixel non brûlé de chaque côté, en travers de la bande (direction du profil), à 40 px au plus.
        const side = sgn => { for (let s = 1; s <= 40; s++) { const X = Math.round(x + sgn * s * best.ux), Y = Math.round(y + sgn * s * best.uy); if (X < 0 || Y < 0 || X >= W || Y >= H) return null; if (!burnt[Y * W + X]) return { j: (Y * W + X) * 4, s: s }; } return null; };
        const p = side(-1), q2 = side(1), j = (y * W + x) * 4;
        if (!p && !q2) continue;
        const wp = p && q2 ? q2.s / (p.s + q2.s) : p ? 1 : 0;
        for (let q = 0; q < 3; q++) d[j + q] = (p ? d[p.j + q] * wp : 0) + (q2 ? d[q2.j + q] * (1 - wp) : 0);
      }
      g.putImageData(img, 0, 0);
      return { canvas: c, r: { sx: r.sw * m * k, sy: r.sh * m * k, sw: r.sw * k, sh: r.sh * k }, angle: best.a, glare: best.top - best.base };
    }
    // ——— Reflet rond de la lampe du téléphone (2026-11-28, porteur : scan sous pochette ou toploader) ———
    // Lampe allumée, son reflet sur le plastique est une tache ronde, blanche au centre (pixels brûlés) avec un halo qui
    // s'estompe. Même principe que la bande de deglare, en cercles : centre = plus grande tache de pixels brûlés, pleine
    // et ronde ; pour chaque cercle autour (4 quarts), niveau des pixels les plus sombres ; la bosse au-dessus du niveau
    // ordinaire donne α de chaque cercle. Cœur (α ≥ 0,45) rebouché depuis son bord (moyenne des voisins répétée), halo
    // corrigé (c = 255 − (255 − c') / (1 − α)). Pas de tache nette : null. Seulement pour la photo ; même sortie que
    // deglare (canevas, rectangle de la carte dedans), plus lamp (vrai reflet de lampe, voir plus bas). src peut être le
    // canevas de deglare (bande et tache à la fois).
    function despot(src, r, out) {
      const m = 0.06, W = 160, x0 = r.sx - r.sw * m, y0 = r.sy - r.sh * m, w0 = r.sw * (1 + 2 * m), h0 = r.sh * (1 + 2 * m);
      const H = Math.max(8, Math.round(W * h0 / w0)), k = W / w0, c = out || document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      const SW = src.videoWidth || src.naturalWidth || src.width, SH = src.videoHeight || src.naturalHeight || src.height;
      const ax = Math.max(0, x0), ay = Math.max(0, y0), bx = Math.min(SW, x0 + w0), by = Math.min(SH, y0 + h0);
      if (bx - ax >= 1 && by - ay >= 1) g.drawImage(src, ax, ay, bx - ax, by - ay, (ax - x0) * k, (ay - y0) * k, (bx - ax) * k, (by - ay) * k);
      const img = g.getImageData(0, 0, W, H), d = img.data, N = W * H, mn = new Uint8Array(N);
      for (let i = 0; i < N; i++) mn[i] = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
      // Carte seulement (sans les 6 % autour ni son bord extérieur).
      const cx0 = Math.round(W * (m + 0.03) / (1 + 2 * m)), cx1 = W - cx0, cy0 = Math.round(H * (m + 0.03) / (1 + 2 * m)), cy1 = H - cy0;
      // Taches de pixels brûlés (plus petit canal ≥ 245), voisines par les côtés ; on garde la plus grande qui soit pleine
      // (≥ 55 % de son rectangle) et ronde (rapport des côtés ≤ 2) : un fond blanc de carte de Dresseur est troué par le
      // texte, une bande de reflet est longue.
      const lab = new Int32Array(N).fill(-1), stack = new Int32Array(N);
      let spot = null;
      for (let y = cy0; y < cy1; y++) for (let x = cx0; x < cx1; x++) {
        const i0 = y * W + x;
        if (mn[i0] < 245 || lab[i0] >= 0) continue;
        let sp = 0, n = 0, sx = 0, sy = 0, xa = x, xb = x, ya = y, yb = y;
        stack[sp++] = i0; lab[i0] = i0;
        while (sp) {
          const i = stack[--sp], X = i % W, Y = (i - X) / W;
          n++; sx += X; sy += Y; if (X < xa) xa = X; if (X > xb) xb = X; if (Y < ya) ya = Y; if (Y > yb) yb = Y;
          const nb = [X > cx0 ? i - 1 : -1, X < cx1 - 1 ? i + 1 : -1, Y > cy0 ? i - W : -1, Y < cy1 - 1 ? i + W : -1];
          for (const j of nb) if (j >= 0 && lab[j] < 0 && mn[j] >= 245) { lab[j] = i0; stack[sp++] = j; }
        }
        const bw = xb - xa + 1, bh = yb - ya + 1;
        if (n >= 6 && n >= 0.55 * bw * bh && Math.max(bw, bh) <= 2 * Math.min(bw, bh) && n <= 0.12 * (cx1 - cx0) * (cy1 - cy0) && (!spot || n > spot.n)) spot = { n: n, x: sx / n, y: sy / n };
      }
      if (!spot) return null;
      // Niveau de chaque cercle (pas de 1,5 px) : 15 % de pixels les plus sombres de chaque quart, le plus bas des quatre.
      const STEP = 1.5, RM = Math.round(Math.min(cx1 - cx0, cy1 - cy0) * 0.45 / STEP), hist = new Uint16Array(RM * 4 * 64), cnt = new Uint16Array(RM * 4);
      for (let y = cy0; y < cy1; y++) for (let x = cx0; x < cx1; x++) {
        const dx = x - spot.x, dy = y - spot.y, b = Math.floor(Math.hypot(dx, dy) / STEP);
        if (b >= RM) continue;
        const q = (dx >= 0 ? 0 : 1) + (dy >= 0 ? 0 : 2);
        hist[(b * 4 + q) * 64 + (mn[y * W + x] >> 2)]++; cnt[b * 4 + q]++;
      }
      const P = new Float32Array(RM).fill(-1);
      for (let b = 0; b < RM; b++) {
        let low = 255;
        for (let q = 0; q < 4; q++) {
          const sg = b * 4 + q;
          if (cnt[sg] < 3) continue;
          let s = 0, v = 0; const lim = cnt[sg] * 0.15;
          for (; v < 64 && (s += hist[sg * 64 + v]) < lim; v++);
          low = Math.min(low, v * 4);
        }
        if (low < 255) P[b] = low;
        else if (b > 0) P[b] = P[b - 1];
      }
      // Niveau ordinaire : médiane des cercles de la moitié extérieure. Bosse depuis le centre (2 cercles plus sombres
      // tolérés), d'au moins 48 au-dessus.
      const outer = Array.from(P.subarray(RM >> 1)).filter(v => v >= 0).sort((p, q) => p - q);
      if (outer.length < 4) return null;
      const base = outer[outer.length >> 1], top = Math.max(P[0], P[1] || 0);
      if (top - base < 48 || top < 200) return null;
      let R1 = 0, miss = 0;
      for (let b = 1; b < RM; b++) { if (P[b] - base >= 16) { R1 = b; miss = 0; } else if (++miss > 2) break; }
      // Vrai reflet de lampe (lamp), et pas un rond blanc imprimé (symbole d'Énergie, éclat du dessin) : cœur assez large
      // (rayon ≥ 3,8 px, 2,6 % de la carte), bosse qui s'étend sur au moins 2,4 fois ce rayon, et halo qui s'estompe
      // doucement : du bord du cœur (cercles à 12 près du plus clair) jusqu'au quart de la bosse, au moins 6 px (un rond
      // imprimé a un bord net : 3 à 4,5 px). 48 cartes propres du banc d'essai (2026-11-28) : 20 fausses taches sans ces
      // conditions, aucune avec ; taches tracées retrouvées sur 44 cartes sur 48. Seul lamp compte pour éteindre la lampe ;
      // l'image corrigée est rendue dans tous les cas (rebouchée, une tache blanche imprimée ou un reste de bande ne gêne
      // pas : elle n'est gardée que si son dessin est plus proche d'une carte du catalogue).
      const core = Math.sqrt(spot.n / Math.PI);
      let pe = 0;
      while (pe + 1 < RM && P[pe + 1] >= top - 12) pe++;
      let he = pe + 1;
      while (he < RM && P[he] - base >= 0.25 * (top - base)) he++;
      const lamp = core >= 3.8 && (R1 + 1) * STEP >= 2.4 * core && (he - pe) * STEP >= 6;
      const al = new Float32Array(RM);
      for (let b = 0; b <= R1; b++) al[b] = Math.max(0, (P[b] - base) / Math.max(1, 255 - base));
      // Bosse toujours décroissante en s'éloignant du centre (le cœur brûlé ne laisse pas voir le dessin).
      for (let b = 1; b <= R1; b++) al[b] = Math.min(al[b], al[b - 1]);
      // Calculs limités au carré du reflet (bord exclu).
      const burnt = new Uint8Array(N), Rp = (R1 + 1) * STEP;
      const X0 = Math.max(1, Math.floor(spot.x - Rp)), X1 = Math.min(W - 2, Math.ceil(spot.x + Rp)), Y0 = Math.max(1, Math.floor(spot.y - Rp)), Y1 = Math.min(H - 2, Math.ceil(spot.y + Rp));
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const dist = Math.hypot(x - spot.x, y - spot.y);
        if (dist > Rp) continue;
        const A = Math.min(0.92, al[Math.min(R1, Math.floor(dist / STEP))]), j = (y * W + x) * 4;
        if (A <= 0.02) continue;
        if (A >= 0.45) { burnt[y * W + x] = 1; continue; }
        for (let q = 0; q < 3; q++) { const v = 255 - (255 - d[j + q]) / (1 - A); d[j + q] = v < 0 ? 0 : v; }
      }
      // Cœur rebouché : moyenne des voisins non brûlés (ou déjà rebouchés), du bord vers le centre, puis 6 lissages.
      const done = new Uint8Array(N).fill(1);
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) if (burnt[y * W + x]) done[y * W + x] = 0;
      for (let pass = 0; pass < 80; pass++) {
        let left = 0;
        const fill = [];
        for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
          const i = y * W + x;
          if (done[i]) continue;
          left++;
          let n = 0, s0 = 0, s1 = 0, s2 = 0;
          for (const j of [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1]) if (done[j]) { n++; s0 += d[j * 4]; s1 += d[j * 4 + 1]; s2 += d[j * 4 + 2]; }
          if (n >= 2) fill.push([i, s0 / n, s1 / n, s2 / n]);
        }
        fill.forEach(([i, a0, a1, a2]) => { d[i * 4] = a0; d[i * 4 + 1] = a1; d[i * 4 + 2] = a2; done[i] = 1; });
        if (!left || !fill.length) break;
      }
      for (let pass = 0; pass < 6; pass++) for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const i = y * W + x;
        if (!burnt[i]) continue;
        for (let q = 0; q < 3; q++) d[i * 4 + q] = (d[(i - 1) * 4 + q] + d[(i + 1) * 4 + q] + d[(i - W) * 4 + q] + d[(i + W) * 4 + q]) / 4;
      }
      g.putImageData(img, 0, 0);
      return { canvas: c, r: { sx: r.sw * m * k, sy: r.sh * m * k, sw: r.sw * k, sh: r.sh * k }, spot: { x: spot.x, y: spot.y, r: Rp, core: core }, lamp: lamp, glare: top - base };
    }
    // Distance exacte entre la photo (plusieurs cadrages) et des cartes précises (ids) : pour vérifier qu'une carte
    // proposée par le texte a bien ce dessin.
    function distTo(idx, prints, ids) {
      if (!idx.at) idx.at = new Map(idx.ids.map((id, i) => [id, i]));
      const h = idx.h;
      return ids.map(id => {
        const i = idx.at.get(id);
        if (i === undefined) return null;
        let best = 999;
        for (const p of prints) { const j = i * 4, d = pop(h[j] ^ p[0]) + pop(h[j + 1] ^ p[1]) + pop(h[j + 2] ^ p[2]) + pop(h[j + 3] ^ p[3]); if (d < best) best = d; }
        return { id: id, d: best };
      }).filter(Boolean);
    }
    return { print: print, load: load, encode: encode, nearest: nearest, jitter: jitter, locate: locate, border: border, deskew: deskew, deglare: deglare, despot: despot, distTo: distTo, ZONES: ZONES, DG: DG };
  })();
