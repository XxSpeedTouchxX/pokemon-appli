  // ——— Pré-gradation : moteur d'analyse (2026-11-14, « go » du porteur, docs/40, option A : tout sur le téléphone) ———
  // Calculs purs sur des images { data (RGBA), width, height } : aucun accès à la page, testés seuls
  // (tools/web/test_pregrade.mjs). Le module pregrade.js s'occupe de la caméra, du redressement et de l'écran.
  // Étapes : 1. contrôle de la photo (netteté, reflet) ; 2. bords exacts de la carte ; 3. centrage (barème public
  // de PSA), coins et bords (blanchiment, matière manquante), surface (rayures, taches dans les zones unies) ;
  // 4. note finale (moyenne plafonnée par le plus faible critère + 1 et par le centrage) ; 5. notes probables chez
  // PSA, PCA et CCC (barèmes donnés par le porteur le 2026-11-14), état estimé, gain d'une gradation.
  // Les seuils sont réglés sur des cartes dessinées (tests) : à revoir avec les vraies photos du porteur.
  const PGCore = (function () {
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const median = a => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
    const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
    const px = (img, x, y) => { const i = (y * img.width + x) * 4, d = img.data; return [d[i], d[i + 1], d[i + 2]]; };
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const sat = c => { const mx = Math.max(c[0], c[1], c[2]); return mx ? (mx - Math.min(c[0], c[1], c[2])) / mx : 0; };
    const medColor = list => [median(list.map(c => c[0])), median(list.map(c => c[1])), median(list.map(c => c[2]))];
    const half = v => Math.floor(v * 2 + 0.25) / 2;

    // ——— 1. Photo ———
    // Netteté : variance du laplacien sur l'image réduite à ~400 px de large (box : zone de la carte).
    function sharpness(img, box) {
      const b = box || { x: 0, y: 0, w: img.width, h: img.height }, st = Math.max(1, Math.round(b.w / 400));
      const W = Math.floor(b.w / st), H = Math.floor(b.h / st), G = new Float32Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = px(img, Math.min(img.width - 1, Math.round(b.x + x * st)), Math.min(img.height - 1, Math.round(b.y + y * st))); G[y * W + x] = lum(c[0], c[1], c[2]); }
      let s = 0, s2 = 0, n = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, l = 4 * G[i] - G[i - 1] - G[i + 1] - G[i - W] - G[i + W]; s += l; s2 += l * l; n++; }
      return n ? s2 / n - (s / n) * (s / n) : 0;
    }
    // Reflet : plus grande tache de pixels « brûlés » (les 3 couleurs ≥ 250), en part de la carte.
    function glare(img, box) {
      const b = box || { x: 0, y: 0, w: img.width, h: img.height }, st = Math.max(1, Math.round(b.w / 300));
      const W = Math.floor(b.w / st), H = Math.floor(b.h / st), m = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = px(img, Math.min(img.width - 1, Math.round(b.x + x * st)), Math.min(img.height - 1, Math.round(b.y + y * st))); if (c[0] >= 250 && c[1] >= 250 && c[2] >= 250) m[y * W + x] = 1; }
      let best = 0, bx = 0, by = 0;
      const seen = new Uint8Array(W * H), q = [];
      for (let i = 0; i < m.length; i++) {
        if (!m[i] || seen[i]) continue;
        let n = 0, sx = 0, sy = 0; q.length = 0; q.push(i); seen[i] = 1;
        while (q.length) { const j = q.pop(), x = j % W, y = (j / W) | 0; n++; sx += x; sy += y; [j - 1, j + 1, j - W, j + W].forEach(k => { if (k >= 0 && k < m.length && m[k] && !seen[k] && Math.abs((k % W) - x) <= 1) { seen[k] = 1; q.push(k); } }); }
        if (n > best) { best = n; bx = sx / n / W; by = sy / n / H; }
      }
      return { part: best / (W * H), x: bx, y: by };
    }

    // ——— 2. Bords exacts de la carte (image redressée, carte entourée d'un peu de fond) ———
    // Couleur du fond : médiane du pourtour de l'image. Pour chaque côté, des lignes à travers le milieu du côté : du
    // bord de l'image vers l'intérieur, premier point nettement différent du fond (3 pixels de suite). Médiane par
    // côté ; inclinaison mesurée sur les points du bord gauche et du bord droit (droite des moindres carrés).
    function findCard(img) {
      const W = img.width, H = img.height, ring = [], m = Math.max(2, Math.round(Math.min(W, H) * 0.01));
      for (let x = 0; x < W; x += 3) { ring.push(px(img, x, m)); ring.push(px(img, x, H - 1 - m)); }
      for (let y = 0; y < H; y += 3) { ring.push(px(img, m, y)); ring.push(px(img, W - 1 - m, y)); }
      const bg = medColor(ring), T = 48;
      const far = c => dist(c, bg) > T;
      const scan = (n, len, at) => { for (let d = 0; d < len - 3; d++) if (far(at(d)) && far(at(d + 1)) && far(at(d + 2))) return d; return -1; };
      const pts = { l: [], r: [], t: [], b: [] };
      for (let k = 0; k < 41; k++) {
        const fy = Math.round(H * (0.2 + 0.6 * k / 40)), fx = Math.round(W * (0.2 + 0.6 * k / 40));
        const l = scan(0, W >> 1, d => px(img, d, fy)), r = scan(0, W >> 1, d => px(img, W - 1 - d, fy));
        const t = scan(0, H >> 1, d => px(img, fx, d)), b = scan(0, H >> 1, d => px(img, fx, H - 1 - d));
        if (l >= 0) pts.l.push([fy, l]); if (r >= 0) pts.r.push([fy, W - 1 - r]);
        if (t >= 0) pts.t.push([fx, t]); if (b >= 0) pts.b.push([fx, H - 1 - b]);
      }
      if (pts.l.length < 10 || pts.r.length < 10 || pts.t.length < 10 || pts.b.length < 10) return { found: false, bg: bg };
      const fit = p => { const n = p.length; let sx = 0, sy = 0, sxx = 0, sxy = 0; p.forEach(([a, v]) => { sx += a; sy += v; sxx += a * a; sxy += a * v; }); const k = (n * sxy - sx * sy) / Math.max(1e-9, n * sxx - sx * sx); return k; };
      const x0 = median(pts.l.map(p => p[1])), x1 = median(pts.r.map(p => p[1])), y0 = median(pts.t.map(p => p[1])), y1 = median(pts.b.map(p => p[1]));
      // Inclinaison (radians, sens des aiguilles d'une montre, comme ScanPrint.locate) : carte tournée dans ce sens,
      // ses bords haut et bas descendent vers la droite (y croît avec x) et ses bords gauche et droit partent vers la
      // gauche en descendant (x décroît avec y).
      const angle = (Math.atan(fit(pts.t)) + Math.atan(fit(pts.b)) - Math.atan(fit(pts.l)) - Math.atan(fit(pts.r))) / 4;
      const w = x1 - x0 + 1, h = y1 - y0 + 1, ar = w / h;
      return { found: true, bg: bg, x: x0, y: y0, w: w, h: h, angle: angle, ratioOk: Math.abs(ar - 63 / 88) < 0.035 };
    }
    // Carte recadrée à W × H (interpolation bilinéaire) depuis la boîte box de img.
    function crop(img, box, W, H) {
      const out = new Uint8ClampedArray(W * H * 4), d = img.data, iw = img.width, ih = img.height;
      for (let y = 0; y < H; y++) {
        const fy = box.y + (y + 0.5) * box.h / H - 0.5, y0 = clamp(Math.floor(fy), 0, ih - 1), y1 = Math.min(ih - 1, y0 + 1), ty = clamp(fy - y0, 0, 1);
        for (let x = 0; x < W; x++) {
          const fx = box.x + (x + 0.5) * box.w / W - 0.5, x0 = clamp(Math.floor(fx), 0, iw - 1), x1 = Math.min(iw - 1, x0 + 1), tx = clamp(fx - x0, 0, 1);
          const a = (y0 * iw + x0) * 4, b = (y0 * iw + x1) * 4, c = (y1 * iw + x0) * 4, e = (y1 * iw + x1) * 4, o = (y * W + x) * 4;
          for (let k = 0; k < 3; k++) out[o + k] = (d[a + k] * (1 - tx) + d[b + k] * tx) * (1 - ty) + (d[c + k] * (1 - tx) + d[e + k] * tx) * ty;
          out[o + 3] = 255;
        }
      }
      return { data: out, width: W, height: H };
    }

    // ——— 3a. Centrage ———
    // Sur chaque ligne (moyenne de 5 lignes voisines, pour effacer les paillettes et le bruit), profil de couleur du
    // bord de la carte vers l'intérieur. Limite intérieure du bord : premier « saut » de couleur net (au moins 45 % du
    // plus fort saut de la ligne) après lequel la couleur ne revient pas à celle du bord (le petit texte imprimé dans
    // le bord du bas, l'illustrateur, le numéro, est ainsi ignoré). Un bord argenté en dégradé n'a pas de saut net.
    // Couleur du bord : médiane d'une bande entre 0,5 % et 0,9 % de la largeur (encore dans le bord même sur le côté
    // étroit d'une carte décentrée à 90/10). Médiane par côté ; un côté est mesurable si au moins 60 % des lignes
    // donnent une valeur à ± 2,5 % de la largeur de la médiane.
    function centering(card) {
      const W = card.width, H = card.height, d0 = Math.max(2, Math.round(W * 0.005)), d1 = Math.max(d0 + 2, Math.round(W * 0.009)), dmax = Math.round(W * 0.16), N = 31;
      const keep = Math.max(8, Math.round(W * 0.045));
      const side = (getAt, span) => {
        const band = [];
        for (let k = 0; k < N; k++) { const a = Math.round(span * (0.25 + 0.5 * k / (N - 1))); for (let dd = d0; dd <= d1; dd++) band.push(getAt(a, dd)); }
        const bc = medColor(band), noise = median(band.map(c => dist(c, bc))), res = [], alt = [];
        for (let k = 0; k < N; k++) {
          const a = Math.round(span * (0.25 + 0.5 * k / (N - 1))), prof = [];
          for (let dd = 0; dd < dmax + keep + 4; dd++) { let r = 0, g = 0, b = 0; for (let j = -2; j <= 2; j++) { const c = getAt(clamp(a + j, 0, span - 1), dd); r += c[0]; g += c[1]; b += c[2]; } prof.push([r / 5, g / 5, b / 5]); }
          const G = prof.map((c, i) => (i < 2 || i >= prof.length - 2 ? 0 : dist(prof[i + 2], prof[i - 2])));
          let mx = 0;
          for (let dd = d1; dd < dmax; dd++) if (G[dd] > mx) mx = G[dd];
          const th = Math.max(24, mx * 0.45), cands = [];
          for (let dd = d1; dd < dmax; dd++) {
            if (G[dd] < 24 || G[dd] < G[dd - 1] || G[dd] < G[dd + 1]) continue;
            // Après le saut, sur 4,5 % de la largeur : la couleur ne revient pas à celle du bord (moins d’un tiers des
            // pixels proches du bord ; un texte imprimé dans le bord, lui, laisse revoir le bord entre ses lettres).
            let back = 0;
            for (let j = dd + 3; j < dd + 3 + keep; j++) if (dist(prof[j], bc) < 28) back++;
            if (back > keep / 3) continue;
            // Saut franc : plateau de plusieurs pixels à la même valeur ; la limite est au milieu du plateau.
            let e = dd;
            while (e + 1 < dmax && G[e + 1] >= G[dd] * 0.98) e++;
            cands.push({ d: (dd + e) / 2 + 0.5, strong: G[dd] >= th });
            dd = e;
          }
          // Limite retenue : le premier saut franc ; les autres sauts (même moins forts) servent au contrôle de cohérence.
          const first = cands.find(c => c.strong);
          if (first) res.push(first.d);
          alt.push(cands.map(c => c.d));
        }
        const pick = list => { const m = median(list), ok = list.filter(v => Math.abs(v - m) <= W * 0.025).length; return { w: list.length ? m : null, ok: list.length >= N * 0.6 && ok >= N * 0.6, n: list.length }; };
        return Object.assign(pick(res), { color: bc, noise: noise, alt: alt, pick: pick });
      };
      const L = side((a, dd) => px(card, dd, a), H), R = side((a, dd) => px(card, W - 1 - dd, a), H);
      let T = side((a, dd) => px(card, a, dd), W), B = side((a, dd) => px(card, a, H - 1 - dd), W);
      // Cohérence : le bord a la même épaisseur tout autour de la carte (seul le décentrage la répartit), donc haut + bas
      // ≈ gauche + droite. Sinon (bandeau argenté du haut des cartes récentes confondu avec le bord, texte du bas), on
      // prend sur chaque ligne le saut le plus proche de l'épaisseur moyenne gauche-droite.
      const fixTB = (A, Bo) => {
        if (!(L.ok && R.ok && A.w !== null && Bo.w !== null)) return [A, Bo];
        const target = L.w + R.w;
        if (Math.abs(A.w + Bo.w - target) <= target * 0.3) return [A, Bo];
        const near = s0 => s0.pick(s0.alt.filter(l => l.length).map(l => l.reduce((x, y) => (Math.abs(y - target / 2) < Math.abs(x - target / 2) ? y : x))));
        return [Object.assign({}, A, near(A)), Object.assign({}, Bo, near(Bo))];
      };
      [T, B] = fixTB(T, B);
      const pair = (a, b) => (a.ok && b.ok && a.w + b.w > 0 ? Math.round(1000 * Math.max(a.w, b.w) / (a.w + b.w)) / 10 : null);
      const lr = pair(L, R), tb = pair(T, B);
      const border = medColor([L.color, R.color, T.color, B.color]);
      const bw = median([L, R, T, B].filter(s => s.w !== null).map(s => s.w));
      return { lr: lr, tb: tb, worst: lr === null || tb === null ? null : Math.max(lr, tb), px: { l: L.w, r: R.w, t: T.w, b: B.w }, border: border, borderW: isNaN(bw) ? W * 0.045 : bw,
        noise: median([L.noise, R.noise, T.noise, B.noise]), ok: lr !== null && tb !== null };
    }
    // Barème de centrage de PSA (part du côté le plus large, recto / verso) ; 9,5 et 8,5 pour PCA et CCC.
    const CENTER_STEPS = [[10, 55, 75], [9.5, 57.5, 82.5], [9, 60, 90], [8.5, 62.5, 90], [8, 65, 90], [7, 70, 90], [6, 80, 90], [5, 85, 90], [4, 85, 90], [3, 90, 90], [2, 90, 90]];
    function centerScore(front, back) {
      if (front === null && back === null) return null;
      for (const [g, f, b] of CENTER_STEPS) if ((front === null || front <= f) && (back === null || back <= b)) return g;
      return 1;
    }

    // ——— 3b. Coins et bords (refaits le 2026-11-29, porteur : « optimise au max les critères de coin, bord et surface ») ———
    // Mesures en millimètres sur la vraie carte (63 × 88 mm ; 750 px de large = 11,9 px/mm), sur l'image recadrée avec
    // une marge de fond tout autour (cropPad ; sans marge, le fond est recréé d'après les pointes des coins) :
    //  1. Contour réel de chaque bord au sous-pixel : appartenance à la carte d'un pixel = sa distance de couleur au
    //     fond rapportée à celle du bord de la carte (0 fond, 1 carte, linéaire dans le mélange flou) ; droite ajustée
    //     sur le contour (points aberrants écartés). Profil « propre » appris sur la photo : médiane des profils de
    //     toutes les colonnes du bord (flou et netteté de cette photo-là) ; un défaut est un écart à ce profil.
    //  2. Matière manquante (entaille, coin écrasé ou arrondi) : surface où la carte devrait être d'après le profil
    //     propre et la forme du coin (arcs de rayon mesuré sur la photo, 2,5 à 3,3 mm), et où l'on voit le fond.
    //  3. Blanchiment (carton blanc qui apparaît) : dans les 0,8 mm du contour, chaque pixel est comparé à la couleur
    //     locale du bord (médiane le long du bord, sur ±30 px) et au blanc de la photo (pixels neutres les plus clairs) :
    //     plus clair et, sur un bord coloré (jaune, bleu du verso…), moins coloré. Part de blanc de 0 à 1 par pixel,
    //     couleur « démélangée » du fond près du contour. Un éclaircissement qui continue vers l'intérieur (reflet,
    //     lumière) n'est pas compté. Bord trop clair pour voir le blanc (argenté, blanc) : face « claire », son
    //     blanchiment n'est pas compté (seule la matière manquante l'est) ; bord pailleté (doré des 30 ans) : seuils
    //     relevés.
    //  4. Gravité : coin = blanchiment (mm²) + 3 × matière manquante (mm²) ; bord = longueur blanchie ou entaillée (mm)
    //     + 4 × matière manquante (mm²) ; barèmes CORNER_T et EDGE_T (réglés sur le banc e2e/bench-pregrade.mjs).
    const CORNER_T = [[0.03, 10], [0.1, 9.5], [0.25, 9], [0.5, 8.5], [0.9, 8], [1.6, 7], [2.8, 6], [4.5, 5], [7, 4], [11, 3], [Infinity, 2]];
    const EDGE_T = [[0.3, 10], [0.8, 9.5], [1.6, 9], [3, 8.5], [5, 8], [9, 7], [15, 6], [24, 5], [36, 4], [Infinity, 3]];
    const fromT = (v, table) => { for (const [lim, g] of table) if (v <= lim) return g; return table[table.length - 1][1]; };
    const chroma = c => Math.hypot(c[0] - c[1], (c[0] + c[1]) / 2 - c[2]);
    const line_of = E => ({ a: +E.line.a.toFixed(2), k: +E.line.k.toFixed(5) });
    const CORNER_NAMES = ['haut gauche', 'haut droit', 'bas gauche', 'bas droit'], EDGE_NAMES = ['haut', 'bas', 'gauche', 'droit'];
    // Image recadrée avec une marge p de fond (pour voir le contour de la carte) : { pad, p, card }.
    function cropPad(img, box, W, H, p) {
      const PWd = W + 2 * p, PHt = H + 2 * p, sx = box.w / W, sy = box.h / H;
      const big = crop(img, { x: box.x - p * sx, y: box.y - p * sy, w: PWd * sx, h: PHt * sy }, PWd, PHt);
      return { pad: big, p: p, card: unpad(big, p, W, H) };
    }
    function unpad(P, p, W, H) {
      const out = new Uint8ClampedArray(W * H * 4);
      for (let y = 0; y < H; y++) out.set(P.data.subarray(((y + p) * P.width + p) * 4, ((y + p) * P.width + p + W) * 4), y * W * 4);
      return { data: out, width: W, height: H };
    }
    // Sans marge : fond recréé (médiane des pointes des 4 coins, hors de l'arrondi).
    function synthPad(card, p) {
      const W = card.width, H = card.height, tips = [];
      [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].forEach(([cx, cy]) => { for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) tips.push(px(card, Math.abs(cx - k), Math.abs(cy - j))); });
      const bg = medColor(tips), PWd = W + 2 * p, PHt = H + 2 * p, out = new Uint8ClampedArray(PWd * PHt * 4);
      for (let i = 0; i < PWd * PHt; i++) { out[i * 4] = bg[0]; out[i * 4 + 1] = bg[1]; out[i * 4 + 2] = bg[2]; out[i * 4 + 3] = 255; }
      for (let y = 0; y < H; y++) out.set(card.data.subarray(y * W * 4, (y + 1) * W * 4), ((y + p) * PWd + p) * 4);
      return { data: out, width: PWd, height: PHt };
    }
    function wear(card, cen, opt) {
      const W = card.width, H = card.height, mm = W / 63;
      const o = opt || {}, p = o.pad ? o.p : 8, P = o.pad || synthPad(card, p), PW = P.width, PHt = P.height, D = P.data;
      const col = (x, y) => { x = x < 0 ? 0 : x >= PW ? PW - 1 : x | 0; y = y < 0 ? 0 : y >= PHt ? PHt - 1 : y | 0; const i = (y * PW + x) * 4; return [D[i], D[i + 1], D[i + 2]]; };
      // Accès le long d'un bord : position s (0 à la longueur du bord, en pixels de la carte), profondeur d vers l'intérieur
      // depuis le bord nominal (négative dans la marge). Bords : 0 haut, 1 bas, 2 gauche, 3 droit.
      const XY = [(s, d) => [p + s, p + d], (s, d) => [p + s, p + H - 1 - d], (s, d) => [p + d, p + s], (s, d) => [p + W - 1 - d, p + s]];
      const LEN = [W, W, H, H];
      // Fond : marge autour de la carte (au-delà de 3 px du bord nominal).
      const ring = [];
      for (let e = 0; e < 4; e++) for (let s = 0; s < LEN[e]; s += 5) for (let d = -p + 1; d <= -3; d += 2) ring.push(col(...XY[e](s, d)));
      const bg = medColor(ring), bgTol = Math.max(18, 3 * median(ring.map(c => dist(c, bg))));
      // Blanc de la photo : pixels neutres les plus clairs de la carte (97e centile), plancher raisonnable.
      const Ls = [];
      for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) { const c = px(card, x, y); if (chroma(c) < 26) Ls.push(lum(c[0], c[1], c[2])); }
      Ls.sort((a, z) => a - z);
      const Lw = Math.max(Ls.length > 50 ? Ls[Math.floor(Ls.length * 0.97)] : 235, 150);
      const textured = (cen && cen.noise || 0) > 16;
      // Part de blanc d'un pixel c par rapport à la couleur b du bord ; m : appartenance du pixel (contour flou) : la
      // référence (bord et blanc) est mélangée au fond comme le pixel, plutôt que le pixel « démélangé » (le bruit de
      // la photo et de la compression JPEG serait amplifié au contour). Bord coloré (jaune, bleu…) : plus clair et
      // moins coloré ; bord neutre (argenté, gris) : nettement plus clair seulement (seuil plus haut, reflets métalliques).
      const Lbg = lum(bg[0], bg[1], bg[2]);
      // Appartenance à la carte selon une couleur de bord de référence : par la luminosité quand le bord est nettement
      // plus clair (ou plus sombre) que le fond (la compression JPEG délave les couleurs sur 1 à 2 px au contour mais
      // garde la luminosité nette) ; sinon par la distance de couleur au fond (bleu du verso sur fond sombre…).
      const membOf = bref => {
        const Lr = lum(bref[0], bref[1], bref[2]), dl = Lr - Lbg;
        if (Math.abs(dl) >= 45) return c => clamp((lum(c[0], c[1], c[2]) - Lbg) / dl, 0, 1);
        const Dr = Math.max(30, dist(bref, bg)); return c => clamp(dist(c, bg) / Dr, 0, 1);
      };
      const whiteOf = (c, b0, m) => {
        const k = m === undefined ? 1 : clamp(m, 0, 1), b = k < 1 ? [0, 1, 2].map(t => b0[t] * k + bg[t] * (1 - k)) : b0, Lwm = Lw * k + Lbg * (1 - k);
        const Lc = lum(c[0], c[1], c[2]), Lb = lum(b[0], b[1], b[2]), span = Math.max(1, Lwm - Lb), Cb = chroma(b);
        const tL = (Lc - Lb) / span;
        let t;
        if (chroma(b0) > 35) t = Math.min(tL * 1.3 + 0.1, 1 - chroma(c) / Math.max(1, Cb));
        else t = tL - 0.12;
        return clamp((t - (textured ? 0.45 : 0.3)) / 0.45, 0, 1);
      };
      // ——— Bords ———
      const edges = [], lines = [], tmpl = [], blurW = [];
      const R0 = Math.round(3.0 * mm); // zone des coins exclue des bords (ajustée plus bas avec le rayon mesuré)
      const bandA = Math.max(3, Math.round(0.45 * mm)), bandB = Math.max(bandA + 2, Math.round(0.9 * mm)), WD = Math.round(0.8 * mm), OMIN = -4, OMAX = Math.round(1.3 * mm);
      let lightFace = 0, lightN = 0;
      for (let e = 0; e < 4; e++) {
        const L = LEN[e], at = XY[e];
        // Couleur du bord le long du bord (bande de 0,45 à 0,9 mm), médiane glissante sur ±30 px.
        const raw = [];
        for (let s = 0; s < L; s++) { const cs = []; for (let d = bandA; d <= bandB; d++) cs.push(col(...at(s, d))); raw.push(medColor(cs)); }
        const bcol = [], Lin = [];
        for (let s = 0; s < L; s++) { const a = Math.max(0, s - 30), z = Math.min(L, s + 31), win = raw.slice(a, z); bcol.push(medColor(win)); Lin.push(lum(raw[s][0], raw[s][1], raw[s][2])); }
        const bMed = medColor(bcol.filter((_, s) => s > R0 && s < L - R0));
        const Dref = Math.max(30, dist(bMed, bg));
        const memb = membOf(bMed);
        // Contour au sous-pixel (croisement de 0,5 en venant du fond) et droite ajustée.
        const bs = [];
        for (let s = R0; s < L - R0; s += 2) {
          let prev = memb(col(...at(s, -p + 1)));
          for (let d = -p + 2; d <= 14; d++) {
            const m = memb(col(...at(s, d)));
            if (m >= 0.5 && prev < 0.5 && memb(col(...at(s, d + 1))) >= 0.5) { bs.push([s, d - 1 + (0.5 - prev) / Math.max(1e-6, m - prev)]); break; }
            prev = m;
          }
        }
        let line = { a: 0, k: 0 };
        if (bs.length > 20) {
          let pts = bs;
          for (let it = 0; it < 4; it++) {
            const n = pts.length; let sx = 0, sy = 0, sxx = 0, sxy = 0;
            pts.forEach(([s, v]) => { sx += s; sy += v; sxx += s * s; sxy += s * v; });
            const k = (n * sxy - sx * sy) / Math.max(1e-9, n * sxx - sx * sx), a = (sy - k * sx) / n;
            line = { a: a, k: k };
            const res = bs.map(([s, v]) => Math.abs(v - (a + k * s))), lim = Math.max(0.8, median(res) * 3);
            pts = bs.filter((q, i) => res[i] <= lim);
            if (pts.length < 20) break;
          }
        }
        lines.push(line);
        const eAt = s => line.a + line.k * s;
        // Membre « démélangé » du fond : couleur de la carte sous le flou du contour.
        const prof = (s, oo) => { const d = eAt(s) + oo, d0 = Math.floor(d), t = d - d0, c0 = col(...at(s, d0)), c1 = col(...at(s, d0 + 1)); return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t]; };
        // Profil propre : médiane de l'appartenance à chaque décalage du contour.
        const T = [];
        for (let oo = OMIN; oo <= OMAX; oo++) { const v = []; for (let s = R0; s < L - R0; s += 3) v.push(memb(prof(s, oo))); T.push(median(v)); }
        tmpl.push(T);
        // Couleur normale à chaque profondeur (médiane des colonnes, démélangée du fond) : dégradés imprimés près du
        // contour (biseau argenté, liseré) ; le blanchiment est un écart à cette couleur, pas à la couleur du bord seule.
        const Tc = [];
        for (let oo = -1; oo <= OMAX; oo++) {
          const cs = [];
          for (let s = R0; s < L - R0; s += 3) { const c = prof(s, oo), m = memb(c); if (m >= 0.3) cs.push(m < 1 ? [0, 1, 2].map(t => (c[t] - (1 - m) * bg[t]) / m) : c); }
          Tc.push(cs.length > 10 ? medColor(cs) : null);
        }
        // Largeur du flou : de 10 % à 90 % du profil.
        const i10 = T.findIndex(v => v >= 0.1), i90 = T.findIndex(v => v >= 0.9);
        blurW.push(i10 >= 0 && i90 >= 0 ? i90 - i10 : 3);
        const lightE = Lw - lum(bMed[0], bMed[1], bMed[2]) < 30 && chroma(bMed) <= 35;
        lightN++; if (lightE) lightFace++;
        // Lisibilité du bord : bordure unie (écart des couleurs de la bande à leur médiane glissante) et assez
        // différente du fond. Sinon (illustration jusqu'au bord, bordure sombre sur fond sombre) : bord « illisible »,
        // ni blanchiment ni manque comptés sur cette face (l'autre face décide).
        const texs = []; for (let s = R0 + 1; s < L - R0; s += 3) texs.push(dist(raw[s], bcol[s]));
        const tex = median(texs);
        const unread = tex > 16 || Dref < 55;
        const Tb = medColor(bcol), TcOf = oo => { const c = Tc[clamp(Math.round(oo), -1, OMAX) + 1]; return c ? [c[0] - Tb[0], c[1] - Tb[1], c[2] - Tb[2]] : [0, 0, 0]; };
        edges.push({ e: e, line: line, L: L, at: at, eAt: eAt, prof: prof, T: T, memb: memb, bcol: bcol, Lin: Lin, light: lightE, bMed: bMed, TcOf: TcOf, unread: unread, tex: tex, contrast: Dref });
      }
      // ——— Coins : rayon mesuré, matière manquante, blanchiment ———
      // Repère d'un coin : u, v = profondeurs sous les deux bords qui s'y rejoignent (contour ajusté) ; forme idéale = arc
      // de rayon rc tangent aux deux bords ; profondeur signée sd sous ce contour (négative hors de la carte).
      const CE = [[0, 2], [0, 3], [1, 2], [1, 3]]; // bords (horizontal, vertical) de chaque coin
      const CS = [[0, 0], [1, 0], [0, 1], [1, 1]]; // côté : 0 = début du bord, 1 = fin
      const T0 = tmpl.map(T => T);
      const tAt = (T, sd) => { const f = sd - OMIN; if (f <= 0) return T[0]; if (f >= T.length - 1) return T[T.length - 1]; const i = Math.floor(f), t = f - i; return T[i] + (T[i + 1] - T[i]) * t; };
      const cornerBox = (ci, rmax) => {
        const [eh, ev] = CE[ci], [sh, sv] = CS[ci], Eh = edges[eh], Ev = edges[ev], n = Math.ceil(rmax + 1.2 * mm) + 4, pts = [];
        // Parcours en coordonnées (i, j) depuis la pointe du coin, vers l'intérieur.
        for (let j = -4; j < n; j++) for (let i = -4; i < n; i++) {
          const sH = sh ? Eh.L - 1 - i : i, sV = sv ? Ev.L - 1 - j : j;
          // Point du coin : position i le long du bord horizontal, j le long du bord vertical (repère image).
          const x = ci % 2 ? p + W - 1 - i : p + i, y = ci > 1 ? p + H - 1 - j : p + j;
          const v = (ci > 1 ? (p + H - 1 - y) : (y - p)) - Eh.eAt(sH), u = (ci % 2 ? (p + W - 1 - x) : (x - p)) - Ev.eAt(sV);
          pts.push({ x: x, y: y, u: u, v: v });
        }
        return pts;
      };
      const sdOf = (u, v, rc) => (u < rc && v < rc ? rc - Math.hypot(rc - u, rc - v) : Math.min(u, v));
      const cornerData = [0, 1, 2, 3].map(ci => {
        const [eh, ev] = CE[ci], T = T0[eh].map((v, i) => (v + T0[ev][i]) / 2);
        // Couleur du bord près du coin : médianes glissantes des deux bords voisins, juste après l'arrondi (une
        // impression qui déborde sur le bord près du coin, bandeau « Supporter », ne la fausse pas).
        const Eh = edges[eh], Ev = edges[ev], sAt = (E2, side) => clamp(Math.round(side ? E2.L - 1 - 4.5 * mm : 4.5 * mm), 0, E2.L - 1);
        const bC = medColor([Eh.bcol[sAt(Eh, CS[ci][0])], Ev.bcol[sAt(Ev, CS[ci][1])], Eh.bMed, Ev.bMed]), membC = membOf(bC);
        const pts = cornerBox(ci, 3.8 * mm);
        pts.forEach(q => { q.c = col(q.x, q.y); q.m = membC(q.c); });
        // Rayon : celui dont la forme colle le mieux à la photo (2,2 à 3,8 mm).
        let best = { r: 2.9 * mm, err: Infinity };
        for (let r = 2.2 * mm; r <= 3.8 * mm; r += 0.05 * mm) {
          let err = 0;
          for (const q of pts) { if (q.u > r + 3 || q.v > r + 3) continue; const sd = sdOf(q.u, q.v, r); if (sd > 4 || sd < -4) continue; err += Math.abs(tAt(T, sd) - q.m); }
          if (err < best.err) best = { r: r, err: err };
        }
        return { ci: ci, T: T, pts: pts, rFit: best.r, err: best.err, bC: bC };
      });
      // Rayon de la carte : moyenne des deux coins les mieux ajustés (un coin abîmé colle mal à tout arc).
      const byErr = cornerData.slice().sort((a, z) => a.err - z.err);
      const rc = clamp((byErr[0].rFit + byErr[1].rFit) / 2, 2.5 * mm, 3.3 * mm);
      const corners = cornerData.map(cd => {
        const { ci, T, pts } = cd, n = Math.round(rc + 1.2 * mm);
        // Grille du coin (depuis la pointe) : appartenance, manque par rapport à la forme idéale, distance au fond vu.
        let gone = 0, white = 0;
        const nb = Math.ceil(rc + 1.2 * mm) + 8, NB = nb * nb, ox = ci % 2 ? p + W - 1 : p, oy = ci > 1 ? p + H - 1 : p;
        const cmap = new Array(NB), def = new Float32Array(NB), dmap = new Float32Array(NB).fill(1e9);
        pts.forEach(q => {
          q.sd = sdOf(q.u, q.v, rc); q.in = q.u <= n && q.v <= n;
          const i = Math.abs(q.x - ox) + 4, j = Math.abs(q.y - oy) + 4;
          if (i < 0 || j < 0 || i >= nb || j >= nb) return;
          const k = j * nb + i; cmap[k] = q; def[k] = q.sd > -1 ? tAt(T, q.sd) - q.m : 0;
        });
        // Matière manquante : pixels où la carte devrait être et où l'on voit le fond, reliés au fond extérieur (une
        // impression sombre près du coin, entourée du bord, n'est pas une cassure).
        const seen = new Uint8Array(NB), st = [];
        for (let k = 0; k < NB; k++) { const q = cmap[k]; if (q && q.sd < -2 && q.m < 0.5) { seen[k] = 1; st.push(k); } }
        while (st.length) {
          const k = st.pop(), i = k % nb, j = (k / nb) | 0;
          [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([di, dj]) => { const i2 = i + di, j2 = j + dj; if (i2 < 0 || j2 < 0 || i2 >= nb || j2 >= nb) return; const k2 = j2 * nb + i2; if (seen[k2] || !cmap[k2]) return; if (cmap[k2].m < 0.5) { seen[k2] = 1; st.push(k2); } });
        }
        let bgIn = 0;
        for (let k = 0; k < NB; k++) { const q = cmap[k]; if (seen[k] && q && q.in && q.sd > 1 && q.sd < 1.5 * mm && dist(q.c, bg) < bgTol) bgIn++; }
        if (bgIn >= 3) for (let k = 0; k < NB; k++) { const q = cmap[k]; if (seen[k] && q && q.in && q.sd > -1 && q.sd < 1.5 * mm && def[k] > 0.25) gone += def[k]; }
        // Distance de chanfrein au fond vu, relié à l'extérieur (un symbole sombre imprimé près du coin n'est pas le
        // bord de la carte).
        for (let k = 0; k < NB; k++) if (seen[k]) dmap[k] = 0;
        for (let j = 0; j < nb; j++) for (let i = 0; i < nb; i++) { const k = j * nb + i; if (i > 0) dmap[k] = Math.min(dmap[k], dmap[k - 1] + 1); if (j > 0) dmap[k] = Math.min(dmap[k], dmap[k - nb] + 1); if (i > 0 && j > 0) dmap[k] = Math.min(dmap[k], dmap[k - nb - 1] + 1.414); if (i < nb - 1 && j > 0) dmap[k] = Math.min(dmap[k], dmap[k - nb + 1] + 1.414); }
        for (let j = nb - 1; j >= 0; j--) for (let i = nb - 1; i >= 0; i--) { const k = j * nb + i; if (i < nb - 1) dmap[k] = Math.min(dmap[k], dmap[k + 1] + 1); if (j < nb - 1) dmap[k] = Math.min(dmap[k], dmap[k + nb] + 1); if (i < nb - 1 && j < nb - 1) dmap[k] = Math.min(dmap[k], dmap[k + nb + 1] + 1.414); if (i > 0 && j < nb - 1) dmap[k] = Math.min(dmap[k], dmap[k + nb - 1] + 1.414); }
        // Couleur locale du bord : pixels entre 0,6 et 1,1 mm du vrai contour ; correction de profondeur : couleur
        // normale des deux bords voisins à la même distance du contour.
        // Couleur du bord près du coin : médianes glissantes des deux bords voisins, juste après l'arrondi (une
        // impression qui déborde sur le bord près du coin, bandeau « Supporter », ne la fausse pas).
        const Eh = edges[CE[ci][0]], Ev = edges[CE[ci][1]], b = cd.bC;
        const lightC = (Lw - lum(b[0], b[1], b[2]) < 30 && chroma(b) <= 35) || Eh.light && Ev.light;
        const wf = new Float32Array(NB);
        for (let k = 0; k < NB; k++) {
          const q = cmap[k];
          if (!q || !q.in || q.m < 0.7 || dmap[k] > 0.8 * mm + 0.5) continue;
          const o0 = dmap[k] - 0.5, dh = Eh.TcOf(o0), dv = Ev.TcOf(o0), rb = [0, 1, 2].map(t => b[t] + (dh[t] + dv[t]) / 2);
          wf[k] = whiteOf(q.c, rb, Math.min(1, q.m));
        }
        // Blanchiment relié au contour : il part du bord de la carte (un motif clair imprimé plus loin ne compte pas).
        const seenW = new Uint8Array(NB);
        for (let k = 0; k < NB; k++) { if (wf[k] > 0.35 && dmap[k] <= 3 && cmap[k] && cmap[k].m >= 0.85) { seenW[k] = 1; st.push(k); } }
        while (st.length) {
          const k = st.pop(), i = k % nb, j = (k / nb) | 0;
          white += wf[k];
          [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([di, dj]) => { const i2 = i + di, j2 = j + dj; if (i2 < 0 || j2 < 0 || i2 >= nb || j2 >= nb) return; const k2 = j2 * nb + i2; if (!seenW[k2] && wf[k2] > 0.2) { seenW[k2] = 1; st.push(k2); } });
        }
        if (o.dbg) { const hot = []; for (let k = 0; k < NB; k++) if (seenW[k] && hot.length < 12) hot.push({ x: cmap[k].x, y: cmap[k].y, c: cmap[k].c.map(Math.round), m: +cmap[k].m.toFixed(2), d: +dmap[k].toFixed(1), wf: +wf[k].toFixed(2) }); (o.dbg.corners = o.dbg.corners || [])[ci] = { b: b.map(Math.round), Lw: Lw, light: lightC, white: white, gone: gone, hot: hot, tc: [Eh.TcOf(0), Eh.TcOf(3), Ev.TcOf(0), Ev.TcOf(3)].map(v => v.map(Math.round)) }; }
        const unreadC = Eh.unread || Ev.unread;
        const wmm = lightC || unreadC ? 0 : white / (mm * mm), gmm = unreadC ? 0 : gone / (mm * mm), eff = wmm + 3 * gmm;
        return { name: CORNER_NAMES[ci], score: fromT(eff, CORNER_T), f: eff, eff: eff, white: wmm, gone: gmm, light: lightC, unread: unreadC, r: cd.rFit / mm };
      });
      // ——— Bords : colonnes, éclats, entailles ———
      const edgeOut = edges.map(E => {
        // Zone des coins (jusqu'à 1,2 mm après l'arrondi) laissée aux coins : un coin écrasé n'est pas compté deux fois.
        const { e, L, at, eAt, prof, T, memb, bcol, Lin } = E, s0 = Math.round(rc + 1.2 * mm) + 2, s1 = L - s0;
        // Éclaircissement de la bande intérieure par rapport à la médiane longue (±60 px) : reflet ou lumière, s'il continue
        // plus loin dans la carte (à 1,8 mm) ; sinon c'est un blanchiment profond, compté.
        const base = [], Ld = [], baseD = [], deep = Math.round(1.8 * mm);
        for (let s = 0; s < L; s++) { const c = prof(s, deep); Ld.push(lum(c[0], c[1], c[2])); }
        for (let s = 0; s < L; s++) { const a = Math.max(0, s - 60), z = Math.min(L, s + 61); base.push(median(Lin.slice(a, z))); baseD.push(median(Ld.slice(a, z))); }
        const colW = new Float32Array(L), colG = new Float32Array(L), skip = new Uint8Array(L);
        for (let s = s0; s < s1; s++) {
          if (Lin[s] - base[s] > 12 && Ld[s] - baseD[s] > 8) { skip[s] = 1; continue; }
          // Matière manquante et blanchiment reliés au contour : ils commencent dans le premier quart de millimètre et
          // se suivent sans interruption vers l'intérieur.
          let w = 0, g = 0, gOn = 0, gOff = 0, wOn = 0, wOff = 0, bgSeen = 0;
          for (let oo = -1; oo <= OMAX; oo++) {
            const c = prof(s, oo), m = memb(c), want = T[oo - OMIN];
            // Manque : le fond continue sans interruption depuis l'extérieur (une impression sombre derrière une
            // bande de carte n'en est pas un) ; arrêt au premier pixel de carte.
            if (gOff < 1) {
              if (m < 0.5) { if (want - m > 0.25) { g += want - m; gOn = 1; if (oo >= 1 && dist(c, bg) < bgTol) bgSeen = 1; } } else gOff = 1;
            }
            if (wOff < 2 && oo <= WD) {
              let v = 0;
              if (m >= 0.7) { const d0 = E.TcOf(oo), rb = [0, 1, 2].map(t => bcol[s][t] + d0[t]); v = whiteOf(c, rb, Math.min(1, m)); }
              // Départ : un pixel bien dans la carte (appartenance ≥ 0,85) nettement blanc, dans le premier quart de mm.
              if (wOn ? v > 0.2 : v > 0.35 && m >= 0.85) { w += v; wOn = 1; wOff = 0; } else if (wOn || oo > 3) wOff++;
            }
            if (gOff >= 1 && (wOff >= 2 || oo > WD)) break;
          }
          // Matière manquante seulement si le fond lui-même apparaît là où la carte devrait être (une illustration
          // sombre jusqu'au bord n'en est pas une).
          colW[s] = w; colG[s] = bgSeen ? g : 0;
        }
        // Éclats : colonnes blanchies (au moins 0,06 mm de profondeur) ou entaillées (0,1 mm), trous de 3 px comblés.
        const wmin = (textured ? 1.2 : 0.7), gmin = 1.2, runs = [];
        let cur = null, gap = 0;
        for (let s = s0; s < s1; s++) {
          const hit = (!E.light && colW[s] > wmin) || colG[s] > gmin;
          if (hit) { if (!cur) cur = { a: s, z: s, w: 0, g: 0, n: 0 }; cur.z = s; gap = 0; }
          else if (cur && ++gap > 3) { runs.push(cur); cur = null; gap = 0; }
          if (cur) { cur.w += E.light ? 0 : colW[s]; cur.g += colG[s]; if (hit) cur.n++; }
        }
        if (cur) runs.push(cur);
        const chips = E.unread ? [] : runs.filter(r => r.w + r.g >= 2.5).map(r => ({ t: (r.a + r.z) / 2 / L, len: (r.z - r.a + 1) / mm, white: r.w / (mm * mm), gone: r.g / (mm * mm) }));
        if (o.dbg) (o.dbg.edges = o.dbg.edges || [])[e] = { line: line_of(E), runs: runs.map(r => [r.a, r.z, +r.w.toFixed(1), +r.g.toFixed(1)]), light: E.light, bMed: E.bMed.map(Math.round), T: E.T.map(v => +v.toFixed(2)) };
        const len = chips.reduce((a, c) => a + c.len, 0), gone = chips.reduce((a, c) => a + c.gone, 0), eff = len + 4 * gone;
        const unread = skip.reduce((a, v) => a + v, 0) / Math.max(1, s1 - s0);
        return { name: EDGE_NAMES[e], score: fromT(eff, EDGE_T), f: eff, eff: eff, len: len, gone: gone, chips: chips, light: E.light, unread: E.unread, skip: unread, tex: +E.tex.toFixed(1), contrast: Math.round(E.contrast) };
      });
      // Repères pour l'écran (fractions de la carte) : coins et éclats.
      const marks = [];
      corners.forEach((c, ci) => { if (c.score < 9.5) marks.push({ kind: 'coin', x: ci % 2 ? 0.97 : 0.03, y: ci > 1 ? 0.98 : 0.02, score: c.score }); });
      edgeOut.forEach((E, e) => E.chips.forEach(ch => { const sc = fromT(ch.len + 4 * ch.gone, EDGE_T); if (sc >= 9.5 && E.score >= 9.5) return; marks.push({ kind: 'bord', x: e < 2 ? ch.t : e === 2 ? 0.012 : 0.988, y: e < 2 ? (e === 0 ? 0.01 : 0.99) : ch.t, score: E.score }); }));
      return { corners: corners, edges: edgeOut, light: lightFace >= 3, rc: rc / mm, blur: median(blurW), bg: bg, white: Lw, marks: marks };
    }

    // ——— 3c. Surface (refaite le 2026-11-29) ———
    // Sur une seule photo de face, un défaut de surface ne se voit que là où la carte est unie : bordure, zone de texte,
    // verso (tourbillon doux). Dans un dessin, un reflet ou un détail clair ressemble à une tache : la note de surface
    // n'est donnée que si 30 % au moins de la face est lisible, sinon « à vérifier » (part lisible annoncée).
    //  1. Reflets écartés : tache presque blanche, plus claire que son voisinage large et d'au moins 4 mm² (une petite
    //     marque claire n'est pas un reflet). Pourtour (3,5 mm) et coins (8 mm) laissés aux coins et aux bords.
    //  2. Départs de marque : pixel nettement plus clair ou plus sombre qu'un anneau uni autour de lui, à 3 échelles
    //     (anneaux de 4 à 9 et 8 à 13 px ; 10 à 20 px ; 20 à 40 px pour les voiles clairs). Une lettre, un trait du
    //     dessin ont d'autres motifs dans leur anneau et ne partent pas.
    //  3. De la plus forte à la plus faible, chaque marque grandit depuis son pic sur les pixels repérés de même teinte
    //     encore à un tiers de ce pic du fond, plus 2 px de bord (une rayure qui traverse un arc plus clair du verso
    //     ne déborde pas dans l'arc).
    //  4. Contrôles par marque : écart au fond (25 niveaux au cœur, 15 en moyenne ; 22 et 14 pour un trait), plus net
    //     dans une zone chargée (45 niveaux, 1,2 mm au recto, 1 mm au verso) ; compacité (tache pleine ; un mot imprimé
    //     est fait de traits) ; anneau autour d'une tache uni une fois son dégradé retiré (20 % au plus de pixels à
    //     plus de 15 niveaux). Une rayure est claire : un trait sombre est imprimé, ou l'ombre d'un pli.
    //  5. Forme (axes d'inertie) : rayure (fine, 4 fois plus longue que large, 1,5 mm et plus), pli (trait clair de
    //     12 mm et plus doublé d'un trait sombre parallèle, son ombre), éraflure (voile clair large et doux), tache
    //     (marque pleine de 0,75 à 4,5 mm). Gravité en mm, comme le banc d'essai : rayure 0,6 + longueur/8, éraflure
    //     0,5 + diamètre/4, tache 1 + diamètre/2, pli 6 + longueur/10 ; barème SURF_T.
    // Banc d'essai (e2e/bench-pregrade.mjs, 60 cartes, graine 2) : 0,47 fausse marque par face (2,56 avant), 18 % des
    // faces propres signalées (37,5 % avant), mais 16 % des défauts visibles retrouvés (20 % avant) : beaucoup sont
    // dans le dessin, où une photo ne permet pas de trancher (surface « à vérifier »).
    const SURF_T = [[0.01, 10], [0.9, 9], [2, 8], [3.5, 7], [5.5, 6], [8, 5], [12, 4], [Infinity, 3]];
    function boxBlur(src, W, H, r) {
      const tmp = new Float32Array(W * H), out = new Float32Array(W * H);
      for (let y = 0; y < H; y++) { let s = 0; const o = y * W; for (let x = -r; x <= r; x++) s += src[o + clamp(x, 0, W - 1)]; for (let x = 0; x < W; x++) { tmp[o + x] = s / (2 * r + 1); s += src[o + clamp(x + r + 1, 0, W - 1)] - src[o + clamp(x - r, 0, W - 1)]; } }
      for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[clamp(y, 0, H - 1) * W + x]; for (let y = 0; y < H; y++) { out[y * W + x] = s / (2 * r + 1); s += tmp[clamp(y + r + 1, 0, H - 1) * W + x] - tmp[clamp(y - r, 0, H - 1) * W + x]; } }
      return out;
    }
    // Moyenne et écart-type de l'anneau (RI, RO) autour de chaque pixel, pixels très différents écrêtés (clip).
    function ringStats(G, W, H, RI, RO, clip) {
      const n = W * H, AO = (2 * RO + 1) ** 2, AI = (2 * RI + 1) ** 2, AR = AO - AI;
      const M0 = boxBlur(G, W, H, RO), M1 = boxBlur(G, W, H, RI), Gc = new Float32Array(n), G2 = new Float32Array(n);
      for (let i = 0; i < n; i++) { const m0 = (M0[i] * AO - M1[i] * AI) / AR, v = clamp(G[i], m0 - clip, m0 + clip); Gc[i] = v; G2[i] = v * v; }
      const MO = boxBlur(Gc, W, H, RO), MI = boxBlur(Gc, W, H, RI), QO = boxBlur(G2, W, H, RO), QI = boxBlur(G2, W, H, RI);
      const mean = new Float32Array(n), sd = new Float32Array(n);
      for (let i = 0; i < n; i++) { const m = (MO[i] * AO - MI[i] * AI) / AR; mean[i] = m; sd[i] = Math.sqrt(Math.max(0, (QO[i] * AO - QI[i] * AI) / AR - m * m)); }
      return { mean: mean, sd: sd };
    }
    // Image réduite d'un facteur f (moyenne des pixels).
    function shrink(G, W, H, f) {
      const w = Math.floor(W / f), h = Math.floor(H / f), out = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) s += G[(y * f + j) * W + x * f + i]; out[y * w + x] = s / (f * f); }
      return { G: out, w: w, h: h };
    }
    function surface(card, opt) {
      const o = opt || {}, back = !!o.back, W = card.width, H = card.height, n = W * H, d = card.data, mm = W / 63;
      const G0 = new Float32Array(n), burn = new Uint8Array(n);
      for (let i = 0; i < n; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; G0[i] = lum(r, g, b); if (r >= 248 && g >= 248 && b >= 248) burn[i] = 1; }
      // 1. Reflets : tache très claire (presque blanche) et large (2 mm au moins) ; une petite marque claire n'en est pas un.
      const B6 = boxBlur(G0, W, H, 6), B40 = boxBlur(G0, W, H, 40), gl = new Uint8Array(n), keepGl = new Float32Array(n);
      for (let i = 0; i < n; i++) gl[i] = (B6[i] - B40[i] > 22 && B6[i] > 215) || burn[i] ? 1 : 0;
      const gq = [], gseen = new Uint8Array(n), gMin = Math.round(4 * mm * mm);
      for (let i0 = 0; i0 < n; i0++) {
        if (!gl[i0] || gseen[i0]) continue;
        const comp = []; gq.length = 0; gq.push(i0); gseen[i0] = 1;
        while (gq.length) { const j = gq.pop(); comp.push(j); const x = j % W, y = (j / W) | 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const x2 = x + dx, y2 = y + dy; if (x2 < 0 || y2 < 0 || x2 >= W || y2 >= H) return; const j2 = y2 * W + x2; if (gl[j2] && !gseen[j2]) { gseen[j2] = 1; gq.push(j2); } }); }
        if (comp.length >= gMin) comp.forEach(j => { keepGl[j] = 1; });
      }
      const glD = boxBlur(keepGl, W, H, 6), glare = new Uint8Array(n);
      let glareN = 0;
      for (let i = 0; i < n; i++) if (glD[i] > 0.02) { glare[i] = 1; glareN++; }
      // Bande du pourtour (3,5 mm) et coins (8 mm) laissés à l'usure des coins et des bords.
      const m = Math.round(3.5 * mm), mc = Math.round(8 * mm), ok = new Uint8Array(n);
      for (let y = m; y < H - m; y++) for (let x = m; x < W - m; x++) if (!((x < mc || x >= W - mc) && (y < mc || y >= H - mc)) && !glare[y * W + x]) ok[y * W + x] = 1;
      // 2. Marques : pixel nettement plus clair ou plus sombre qu'un anneau uni autour de lui, à 3 échelles : plein format
      //    (anneaux de 4 à 9 et 8 à 13 px : rayures, petites taches), moitié (10 à 20 px : taches jusqu'à 4 mm), quart
      //    (20 à 40 px : voiles clairs, éraflures). Une lettre, un trait du dessin ont d'autres motifs dans leur anneau.
      const G = G0, A = ringStats(G, W, H, 4, 9, 18), B = ringStats(G, W, H, 8, 13, 22);
      const resp = new Float32Array(n), bgv = new Float32Array(n), scl = new Uint8Array(n);
      const put = (i, dd, bg, f) => { if (Math.abs(dd) > Math.abs(resp[i])) { resp[i] = dd; bgv[i] = bg; scl[i] = f; } };
      for (let i = 0; i < n; i++) {
        if (!ok[i]) continue;
        const sA = A.sd[i], sB = B.sd[i], dA = G[i] - A.mean[i], dB = G[i] - B.mean[i];
        if (sA <= 6 && dA > Math.max(14, 3.2 * sA)) put(i, dA, A.mean[i], 1);
        if (sA <= 6 && -dA > Math.max(16, 3.5 * sA)) put(i, dA, A.mean[i], 1);
        if (sB <= 8 && dB > Math.max(16, 3.2 * sB)) put(i, dB, B.mean[i], 1);
        if (sB <= 7 && -dB > Math.max(16, 3.5 * sB)) put(i, dB, B.mean[i], 1);
      }
      [[2, 5, 10, 5.5, 16, 16], [4, 5, 10, 5, 14, 99]].forEach(([f, ri, ro, sdMax, minL, minD]) => {
        const R = shrink(G, W, H, f), Q = ringStats(R.G, R.w, R.h, ri, ro, 18);
        for (let y = ro; y < R.h - ro; y++) for (let x = ro; x < R.w - ro; x++) {
          const k = y * R.w + x, sd = Q.sd[k], dd = R.G[k] - Q.mean[k];
          if (sd > sdMax || !(dd > Math.max(minL, 3 * sd) || -dd > Math.max(minD, 3.5 * sd))) continue;
          for (let j = 0; j < f; j++) for (let i2 = 0; i2 < f; i2++) { const i = (y * f + j) * W + x * f + i2; if (ok[i]) put(i, dd, Q.mean[k], f); }
        }
      });
      // 3. Fond chargé (dessin, holo) : part des pixels sans anneau uni sur 5 mm ; un défaut y doit être plus net.
      const rough = new Float32Array(n);
      let area = 0, smooth = 0;
      for (let y = m; y < H - m; y++) for (let x = m; x < W - m; x++) { const i = y * W + x; area++; if (A.sd[i] > 6 && B.sd[i] > 8) rough[i] = 1; else if (ok[i]) smooth++; }
      const busy = boxBlur(rough, W, H, 30);
      // 4. De la plus forte à la plus faible, chaque marque grandit depuis son pic jusqu'aux pixels qui s'écartent encore
      //    du fond d'au moins un tiers de ce pic ; une marque posée sur une bande plus claire ne se mêle pas à la bande.
      const lab = new Int32Array(n), q = [], grown = [], found = [], seeds = [];
      for (let i = 0; i < n; i++) if (resp[i]) seeds.push(i);
      seeds.sort((a2, b2) => Math.abs(resp[b2]) - Math.abs(resp[a2]));
      const reach = Math.round(30 * mm);
      let next = 0;
      seeds.forEach(i0 => {
        if (lab[i0]) return;
        const sg = resp[i0] > 0 ? 1 : -1, pk = Math.abs(resp[i0]), bg0 = bgv[i0], thr = Math.max(6, pk / 3), sx = i0 % W, sy = (i0 / W) | 0, all = [i0];
        next++; q.length = 0; q.push(i0); lab[i0] = next;
        // Croissance sur les pixels repérés eux aussi (même teinte) : une rayure qui traverse un arc plus clair du verso
        // ne déborde pas dans l'arc ; puis 2 px de bord ajoutés (pixels encore à un tiers du pic du fond).
        while (q.length) {
          const j = q.pop(), x = j % W, y = (j / W) | 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const x2 = x + dx, y2 = y + dy; if (x2 < 0 || y2 < 0 || x2 >= W || y2 >= H || Math.abs(x2 - sx) > reach || Math.abs(y2 - sy) > reach) continue;
            const j2 = y2 * W + x2; if (lab[j2] || !ok[j2] || !resp[j2] || (resp[j2] > 0) !== (sg > 0) || sg * (G[j2] - bg0) < thr) continue;
            lab[j2] = next; all.push(j2); q.push(j2);
          }
        }
        for (let pass = 0, from = 0; pass < 2; pass++) {
          const to = all.length;
          for (let t = from; t < to; t++) {
            const j = all[t], x = j % W, y = (j / W) | 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              const x2 = x + dx, y2 = y + dy; if (x2 < 0 || y2 < 0 || x2 >= W || y2 >= H) continue;
              const j2 = y2 * W + x2; if (lab[j2] || !ok[j2] || sg * (G[j2] - bg0) < thr) continue;
              lab[j2] = next; all.push(j2);
            }
          }
          from = to;
        }
        grown.push({ px: all, sg: sg, pk: pk, f: scl[i0], bg: bg0 });
      });
      const dbg = o.dbg ? (o.dbg.surf = []) : null;
      // Anneau autour d'une marque (de 3 px à 3 + w px de son bord) : une vraie marque est posée sur un fond uni ; un
      // motif imprimé (lettre, contour, détail du dessin) a d'autres motifs ou une autre couleur tout autour.
      const ringOf = (px, pk) => {
        let x0 = W, x1 = 0, y0 = H, y1 = 0;
        px.forEach(j => { const x = j % W, y = (j / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
        const w = clamp(Math.round(0.5 * Math.sqrt(px.length)), 6, 18), g = 3 + w;
        const bx0 = Math.max(0, x0 - g), by0 = Math.max(0, y0 - g), bx1 = Math.min(W - 1, x1 + g), by1 = Math.min(H - 1, y1 + g), bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
        const dist = new Float32Array(bw * bh).fill(1e6);
        px.forEach(j => { dist[(((j / W) | 0) - by0) * bw + (j % W) - bx0] = 0; });
        for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
          const i = y * bw + x; let v = dist[i];
          if (x > 0) v = Math.min(v, dist[i - 1] + 1);
          if (y > 0) { v = Math.min(v, dist[i - bw] + 1); if (x > 0) v = Math.min(v, dist[i - bw - 1] + 1.41); if (x < bw - 1) v = Math.min(v, dist[i - bw + 1] + 1.41); }
          dist[i] = v;
        }
        for (let y = bh - 1; y >= 0; y--) for (let x = bw - 1; x >= 0; x--) {
          const i = y * bw + x; let v = dist[i];
          if (x < bw - 1) v = Math.min(v, dist[i + 1] + 1);
          if (y < bh - 1) { v = Math.min(v, dist[i + bw] + 1); if (x < bw - 1) v = Math.min(v, dist[i + bw + 1] + 1.41); if (x > 0) v = Math.min(v, dist[i + bw - 1] + 1.41); }
          dist[i] = v;
        }
        // Fond de l'anneau corrigé de son dégradé (plan ajusté), puis part des pixels à plus de 15 niveaux de ce plan.
        const xs = [], ys = [], vs = [];
        for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const dd = dist[y * bw + x], gi = (y + by0) * W + x + bx0; if (dd >= 3 && dd <= g && ok[gi]) { xs.push(x); ys.push(y); vs.push(G[gi]); } }
        const N = vs.length; if (N < 20) return null;
        let sx = 0, sy = 0, sv = 0; for (let i = 0; i < N; i++) { sx += xs[i]; sy += ys[i]; sv += vs[i]; }
        const mx = sx / N, my = sy / N, mv = sv / N;
        let sxx = 0, syy = 0, sxy = 0, sxv = 0, syv = 0;
        for (let i = 0; i < N; i++) { const dx = xs[i] - mx, dy = ys[i] - my, dv = vs[i] - mv; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; sxv += dx * dv; syv += dy * dv; }
        const det = sxx * syy - sxy * sxy, a = det > 1e-6 ? (sxv * syy - syv * sxy) / det : 0, b = det > 1e-6 ? (syv * sxx - sxv * sxy) / det : 0;
        const res = vs.map((v, i) => v - (mv + a * (xs[i] - mx) + b * (ys[i] - my))), sorted = res.map(Math.abs).sort((p1, p2) => p1 - p2);
        let bad = 0; res.forEach(r => { if (Math.abs(r) > 15) bad++; });
        let mb = 0; px.forEach(j => { mb += G[j] - (mv + a * ((j % W) - bx0 - mx) + b * (((j / W) | 0) - by0 - my)); });
        return { bad: bad / N, mad: sorted[N >> 1], cm: Math.abs(mb / px.length) };
      };
      const lines = [];
      grown.forEach(gb => {
        const k = gb.px.length; if (k < 12) return;
        let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sc = 0;
        gb.px.forEach(j => { const x = j % W, y = (j / W) | 0; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; sc += gb.sg * (G[j] - gb.bg); });
        const mx = sx / k, my = sy / k, cxx = sxx / k - mx * mx, cyy = syy / k - my * my, cxy = sxy / k - mx * my;
        const tr = cxx + cyy, det = cxx * cyy - cxy * cxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det)), l1 = tr / 2 + disc, l2 = Math.max(0, tr / 2 - disc);
        const major = Math.sqrt(12 * l1) + 1, minor = Math.sqrt(12 * l2) + 1, ang = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
        const elong = major / Math.max(1, minor), lenMm = major / mm, dMm = 2 * Math.sqrt(k / Math.PI) / mm, contrast = sc / k, soft = contrast / Math.max(1, gb.pk);
        // Compacité : surface rapportée à l'ellipse de mêmes moments (tache pleine ≈ 1 ; mot ou motif fait de traits : bas).
        const solid = k / Math.max(1, 4 * Math.PI * Math.sqrt(Math.max(0.25, l1) * Math.max(0.25, l2)));
        const bz = busy[Math.round(my) * W + Math.round(mx)], loud = bz > (back ? 0.6 : 0.3), dark = gb.sg < 0;
        // Trait imprimé (filet horizontal ou vertical de la maquette) : long, parfaitement droit et aligné.
        const axis = Math.min(Math.abs(Math.sin(ang)), Math.abs(Math.cos(ang))) < 0.04;
        let kind = null, sev = 0;
        // Marque assez visible (écart au fond de 25 niveaux au cœur, 15 en moyenne ; trait fin : 22 et 14) ; plus nette
        // encore dans un dessin. En dessous : variation d'éclairage, grain du papier ou de la photo.
        const thin = elong >= 4;
        // Traits longs gardés à part : un pli est un trait clair doublé d'un trait sombre parallèle (son ombre).
        if (thin && lenMm >= 8 && minor / mm <= 1.2) lines.push({ x: mx, y: my, ang: ang, len: lenMm, dark: dark });
        if (dbg && gb.pk >= 12) dbg.push({ sol: +solid.toFixed(2), x: +(mx / W).toFixed(3), y: +(my / H).toFixed(3), d: +dMm.toFixed(1), len: +lenMm.toFixed(1), el: +elong.toFixed(1), c: Math.round(contrast), pk: Math.round(gb.pk), soft: +soft.toFixed(2), bz: +bz.toFixed(2), dark: dark, n: k });
        if (gb.pk < (loud ? 45 : thin ? 22 : 25) || contrast < (thin ? 14 : 15)) return;
        const rg = ringOf(gb.px, gb.pk);
        if (dbg && dbg.length) Object.assign(dbg[dbg.length - 1], { rb: rg ? +rg.bad.toFixed(2) : null, mad: rg ? +rg.mad.toFixed(1) : null, cm: rg ? Math.round(rg.cm) : null });
        // Trait fin : pas de contrôle d'anneau (une rayure traverse souvent du texte ou un arc du verso).
        if (!thin && (!rg || rg.bad > 0.2 || rg.mad > 8)) return;
        const widthMm = minor / mm;
        if (gb.f === 4) {
          // Voile large : éraflure seulement (douce, ramassée) ; une bande nette du motif (arc du verso) est écartée.
          if (dark || soft > 0.8 || elong > 2.4 || dMm < 1.5 || dMm > 8 || solid < 0.7) return;
          kind = 'éraflure'; sev = 0.5 + dMm / 4;
        } else if (elong >= 4 && lenMm >= (loud ? 2.5 : 1.5)) {
          // Une rayure est claire (le vernis éraflé renvoie la lumière) ; un trait sombre est imprimé, ou l'ombre d'un pli.
          if ((axis && lenMm > 6) || widthMm > 1.2 || dark) return;
          kind = 'rayure'; sev = 0.6 + lenMm / 8;
        } else if (elong < 4 && dMm <= 4.5) {
          if (dMm < (loud ? (back ? 1 : 1.2) : 0.75) || solid < 0.75) return;
          // Éraflure : voile clair et doux (fort au centre, fondu vers le bord) ; tache : marque franche.
          if (!dark && dMm >= 1.5 && soft < 0.55) { kind = 'éraflure'; sev = 0.5 + dMm / 4; }
          else { kind = 'tache'; sev = 1 + dMm / 2; }
        }
        if (kind && dbg && dbg.length) dbg[dbg.length - 1].kind = kind;
        if (kind) found.push({ kind: kind, ang: ang, x: mx / W, y: my / H, size: k, len: +lenMm.toFixed(1), d: +dMm.toFixed(1), dark: dark, sev: +sev.toFixed(2), contrast: Math.round(contrast), peak: Math.round(gb.pk), soft: +soft.toFixed(2), busy: +bz.toFixed(2), el: +elong.toFixed(1), rb: rg ? +rg.bad.toFixed(2) : null, mad: rg ? +rg.mad.toFixed(1) : null, cm: rg ? Math.round(rg.cm) : null, sol: +solid.toFixed(2) });
      });
      // Pli : trait de 12 mm et plus avec, tout près (2 mm) et dans le même sens, un trait de l'autre teinte.
      found.forEach(f => {
        if (f.kind !== 'rayure' || f.len < 12) return;
        const fx = f.x * W, fy = f.y * H, fa = lines.find(l => l.dark !== f.dark && l.len >= 0.5 * f.len && Math.abs(Math.sin(l.ang - (f.ang || 0))) < 0.15
          && Math.abs(-(l.x - fx) * Math.sin(f.ang) + (l.y - fy) * Math.cos(f.ang)) < 2 * mm && Math.abs((l.x - fx) * Math.cos(f.ang) + (l.y - fy) * Math.sin(f.ang)) < f.len * mm / 2);
        if (fa) { f.kind = 'pli'; f.sev = +(6 + f.len / 10).toFixed(2); }
      });
      found.forEach(f => { delete f.ang; });
      // Un pli et son ombre : une seule marque.
      for (let i = found.length - 1; i >= 0; i--) { const f = found[i]; if (f.kind === 'rayure' && found.some(p2 => p2 !== f && p2.kind === 'pli' && Math.hypot((p2.x - f.x) * 63, (p2.y - f.y) * 88) < 3)) found.splice(i, 1); }
      found.sort((a, b2) => b2.sev - a.sev);
      // Micro-marques (2026-11-30, porteur : « une carte sortie de booster sur fond noir obtient 5 ; dès qu'il voit une
      // poussière il descend la note ») : fibre ou poussière probable = trait clair très court (moins de 3 mm) ou court et
      // courbe (moins de 5 mm, peu plein), point clair de moins de 1,5 mm (sombre : moins de 1 mm, point d'impression
      // probable), voile de moins de 1,5 mm. Elles ne baissent la surface que nombreuses
      // (3 et plus : 9,5 ; 6 et plus : 9) ; les vraies marques (rayure longue, tache, éraflure, pli) comptent entières.
      found.forEach(f => { f.micro = f.kind !== 'pli' && ((f.kind === 'rayure' && (f.len < 3 || (f.sol < 0.6 && f.len < 5))) || (f.kind === 'tache' && f.d < (f.dark ? 1 : 1.5)) || (f.kind === 'éraflure' && f.d < 1.5)); });
      const real = found.filter(f => !f.micro), micro = found.length - real.length;
      const sev = real.reduce((s, f) => s + f.sev, 0);
      let score = fromT(sev, SURF_T);
      if (micro >= 6) score = Math.min(score, 9); else if (micro >= 3) score = Math.min(score, 9.5);
      found.sort((a, b2) => (a.micro === b2.micro ? b2.sev - a.sev : a.micro ? 1 : -1));
      return { score: score, sev: +sev.toFixed(2), micro: micro, defects: found.slice(0, 12), count: real.length, readable: area ? smooth / area : 0, glare: glareN / n };
    }

    // ——— Une face : tout le contrôle d'une carte recadrée ———
    // opt : { pad, p } (image recadrée avec sa marge de fond, cropPad) pour mesurer le contour des coins et des bords.
    function face(card, opt) {
      const c = centering(card), w = wear(card, c, opt), s = surface(card, opt);
      return { centering: c, wear: w, surface: s, sharp: sharpness(card), glare: glare(card) };
    }

    // ——— 4. Note finale ———
    // Coins et bords réels (2026-11-29) : un coin ou un bord de la carte se voit au recto et au verso (verso retourné
    // de gauche à droite) ; sa note est celle de la face où il est le plus abîmé. Critère : le coin (ou le bord) le plus
    // abîmé, un demi-point de moins si 3 au moins sont touchés (barème de PSA : « léger effilochage sur un ou deux coins »
    // → 8, « sur plusieurs coins » → 7). Surface : la plus faible des deux faces.
    // Note = moyenne des critères, sans dépasser le plus faible + 1 ni le centrage ; arrondie au demi-point.
    const MIRROR = { 'haut gauche': 'haut droit', 'haut droit': 'haut gauche', 'bas gauche': 'bas droit', 'bas droit': 'bas gauche', haut: 'haut', bas: 'bas', gauche: 'droit', droit: 'gauche' };
    function physical(front, back, key) {
      const F = front ? front.wear[key] : null, B = back ? back.wear[key] : null, base = F || B.map(x => Object.assign({}, x, { name: MIRROR[x.name] }));
      return base.map(x => {
        const f = F ? F.find(y => y.name === x.name) : null, b = B ? B.find(y => y.name === MIRROR[x.name]) : null;
        // Face illisible (bordure absente ou trop proche du fond) : l'autre face décide.
        const seen = [f, b].filter(y => y && !y.unread), list = seen.length ? seen : [f, b].filter(Boolean);
        const worst = list.reduce((a, y) => (y.score < a.score ? y : a));
        return { name: x.name, score: worst.score, side: worst === f ? 'recto' : 'verso', front: f, back: b, unread: !seen.length };
      });
    }
    function critOf(items) { const s = items.map(x => x.score).sort((a, b) => a - b), lo = s[0], n = s.filter(v => v < 10 && v <= lo + 0.5).length; return Math.max(1, lo - (n >= 3 ? 0.5 : 0)); }
    function grade(front, back) {
      const faces = [front, back].filter(Boolean);
      const cen = centerScore(front && front.centering.ok ? front.centering.worst : null, back && back.centering.ok ? back.centering.worst : null);
      const pc = physical(front, back, 'corners'), pe = physical(front, back, 'edges');
      // Défaut isolé (2026-11-30, porteur : « la plupart des gens utiliseront l'outil avec des cartes sorties de booster, en
      // très bon état ») : un seul coin (ou bord) touché sur les 8 vus, les autres parfaits → poussière ou reflet possible,
      // un cran de mieux (jusqu'à 9,5 ; un demi-point sous 8, un vrai défaut reste bas).
      const flawed = pc.concat(pe).filter(x => x.score < 10).length;
      const lift = v => (flawed === 1 && v < 10 ? Math.min(9.5, v + (v >= 8 ? 1 : 0.5)) : v);
      const corners = lift(critOf(pc)), edges = lift(critOf(pe));
      // Surface notée seulement si elle est lisible (au moins 30 % de zones unies sur chaque face) ; sinon « à vérifier ».
      const sure = faces.every(f => f.surface.readable >= 0.3);
      const surf = Math.min(...faces.map(f => f.surface.score));
      const subs = { centering: cen, corners: corners, edges: edges, surface: sure ? surf : null };
      const vals = Object.values(subs).filter(v => v !== null), avg = vals.reduce((a, b) => a + b, 0) / vals.length, lo = Math.min(...vals);
      let g = Math.min(avg, lo + 1);
      if (cen !== null) g = Math.min(g, cen);
      g = clamp(half(g), 1, 10);
      // Fiabilité : netteté, reflets, centrage mesuré, surface lisible, coins lisibles (bord coloré).
      let r = 1;
      faces.forEach(f => {
        if (f.sharp < 40) r -= 0.25; else if (f.sharp < 90) r -= 0.1;
        if (f.glare.part > 0.01) r -= 0.2; else if (f.glare.part > 0.003) r -= 0.08;
        if (!f.centering.ok) r -= 0.15;
        if (f.surface.readable < 0.3) r -= 0.08;
        if (f.wear.light) r -= 0.1;
      });
      if (faces.length < 2) r -= 0.3;
      r = clamp(r, 0, 1);
      const rel = r >= 0.72 ? 'bonne' : r >= 0.45 ? 'moyenne' : 'faible', sigma = rel === 'bonne' ? 0.35 : rel === 'moyenne' ? 0.6 : 0.9;
      const span = rel === 'bonne' ? 0.5 : rel === 'moyenne' ? 1 : 1.5;
      return { grade: g, subs: subs, surfaceSeen: surf, surfaceSure: sure, reliability: rel, rel: r, sigma: sigma, low: clamp(g - span, 1, 10), high: clamp(g + span, 1, 10), corners: pc, edges: pe };
    }

    // ——— 5. Barèmes des entreprises (porteur, 2026-11-14) ———
    const SCALES = {
      PSA: [
        ['10', 'Gem Mint', 'Parfaite', 'Carte quasi parfaite sur les quatre critères. Centrage d’environ 55/45 ou mieux au recto et 75/25 au verso. Aucun défaut visible à l’œil nu.'],
        ['9', 'Mint', 'Proche du parfait', 'Carte de très haute qualité, avec un seul tout petit défaut mineur (souvent un centrage un peu plus décalé ou une infime imperfection sur un coin ou un bord).'],
        ['8', 'Near Mint-Mint (NM-MT)', 'Très belle carte', 'Léger défaut visible seulement en y prêtant attention (un coin légèrement émoussé ou un petit éclat sur le bord).'],
        ['7', 'Near Mint (NM)', 'Très bon état', 'Très bon état général, avec quelques menues imperfections d’usure légère sur les coins ou de fines rayures sur la surface.'],
        ['6', 'Excellent-Mint (EX-MT)', 'Usure un peu plus évidente', 'Coins émoussés modérément, micro-rayures de surface ou légère décoloration.'],
        ['5', 'Excellent (EX)', 'Usure visible', 'Usure visible sur les bords et les coins, quelques défauts ou traces sur la surface, mais la carte reste propre d’aspect.'],
        ['4', 'Very Good-Excellent (VG-EX)', 'Défauts marqués', 'Présentation correcte mais défauts plus marqués (coins bien arrondis, traces d’usure ou plis légers tolérés selon le cas).'],
        ['3', 'Very Good (VG)', 'Usure bien visible', 'Usure bien visible sur l’ensemble de la carte (coins émoussés, plis ou usure de surface plus prononcée).'],
        ['2', 'Good (GD)', 'Usure importante', 'Usure significative sur toute la surface, coins très endommagés, plis ou détériorations notables.'],
        ['1', 'Poor', 'Mauvais état', 'Dommages sévères (plis majeurs, surface très abîmée, déchirures ou usure extrême).']
      ],
      PCA: [
        ['10+', 'Collector', 'Étiquette noire', 'Carte parfaite en tous points : les 4 sous-notes à 10, aucun défaut d’usine ni de manipulation, et les 3 experts d’accord. Centrage parfait, 50/50 au recto et au verso. Palier suprême.'],
        ['10', 'Gem Mint', 'Quasiment parfaite', 'Niveau de conservation exceptionnel, défauts invisibles à l’œil nu.'],
        ['9,5', 'Neuf Sup’ (Mint)', 'Quasi parfaite', 'Au plus un micro-point blanc d’origine ou une infime variation. Très fréquent sur les éditions récentes.'],
        ['9', 'Near Mint', 'Proche du neuf', 'Un ou deux très légers défauts minimes.'],
        ['8', 'Excellent - Near Mint', 'Bon état général', 'Légères marques d’usure ou petits éclats sur les bords ou les coins.'],
        ['7', 'Excellent', 'Bon état général', 'Légères marques d’usure ou petits éclats sur les bords ou les coins.'],
        ['6', 'Very Good', 'Usure visible', 'Usure visible et prononcée (frottements, petits plis légers ou coins émoussés).'],
        ['5', 'Good', 'Usure visible', 'Usure visible et prononcée (frottements, petits plis légers ou coins émoussés).'],
        ['4', 'Light Played', 'Usure visible', 'Usure visible et prononcée (frottements, petits plis légers ou coins émoussés).'],
        ['3', 'Played', 'Dommages importants', 'Pliures majeures, usure sévère de la surface ou des bords, altérations lourdes.'],
        ['2', 'Played', 'Dommages importants', 'Pliures majeures, usure sévère de la surface ou des bords, altérations lourdes.'],
        ['1', 'Poor', 'Dommages importants', 'Pliures majeures, usure sévère de la surface ou des bords, altérations lourdes.']
      ],
      CCC: [
        ['10 Black Label', 'Pristine', 'Parfait (aucun défaut)', 'Carte absolument irréprochable : 4 sous-notes à 10, aucune micro-imperfection tolérée, même à la loupe.'],
        ['10 Gold Label', 'Pristine', 'Parfait (1 imperfection minime)', 'État exceptionnel : 3 sous-notes à 10 et 1 à 9,5. Défaut quasi invisible à l’œil nu (un micro-point blanc ou un très léger décentrage).'],
        ['10', 'Gem Mint', 'Neuf+', 'Carte sortie de booster en très bel état : deux 10 et deux 9,5, ou trois 10 avec un centrage à 9.'],
        ['9,5', 'Gem Mint', 'Neuf+', 'Très proche de la perfection, avec de légères imperfections de sortie d’usine ou un léger décentrage.'],
        ['9', 'Mint', 'Neuf', 'Carte neuve avec un ou deux défauts mineurs (un léger point blanc sur un coin ou une micro-rayure).'],
        ['8,5', 'Near Mint', 'Proche du neuf', 'Quelques petits défauts visibles en y regardant de près (légère usure des bords ou de la surface).'],
        ['8', 'Exc. - NM', 'Exc. - NM', 'Bien conservée mais avec plusieurs défauts mineurs (points blancs sur les coins ou les bords, légères rayures).'],
        ['7', 'Excellent', 'Excellent', 'Usure légère liée à une manipulation : micro-rayures visibles, bords légèrement blanchis, petits défauts sur les coins.'],
        ['6', 'Very Good', 'Très bon', 'Usure modérée : rayures plus marquées, blanchiment visible sur les côtés, coins légèrement émoussés.'],
        ['5', 'Good', 'Bon', 'Usure prononcée, perte de brillance, rayures multiples et début éventuel de micro-pliures.'],
        ['4', 'Fair', 'Correct', 'Carte ayant beaucoup servi : pliures légères, coins abîmés, nombreux défauts de surface.'],
        ['3', 'Light Played', 'Légèrement usée', 'Carte fortement jouée : plis marqués, bords très blanchis ou effrités.'],
        ['2', 'LP - PR', 'Usée', 'Carte très abîmée : plis profonds, coins dédoublés, surface très dégradée.'],
        ['1', 'Poor', 'Mauvais', 'État critique : carte déchirée en partie, froissée, tachée ou ayant subi des dégâts d’eau importants.']
      ]
    };
    const scaleOf = (co, key) => { const r = SCALES[co].find(x => x[0] === key); return r ? { key: r[0], name: r[1], short: r[2], text: r[3] } : null; };
    // Loi normale : part de N(g, s) entre a et b.
    const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
    const cdf = (x, g, s) => (x === Infinity ? 1 : x === -Infinity ? 0 : 0.5 * (1 + erf((x - g) / (s * Math.SQRT2))));
    const share = (a, b, g, s) => Math.max(0, cdf(b, g, s) - cdf(a, g, s));
    // ——— 5 bis. Une note par entreprise, selon ses propres règles (2026-11-30, porteur : « ne définis pas une note
    // globale mais une note générale par entreprise : PSA, puis PCA, puis CCC ») ———
    // Mesures communes (centrage recto et verso, coin et bord réels, surface) ; chaque entreprise les lit à sa façon :
    //  • CCC (cccgrading.com, « Grading scale ») : 4 sous-notes ; note finale = la plus basse, rehaussée d'un cran de
    //    l'échelle si elle est seule à ce niveau ; 10 = deux 9,5 et deux 10, ou centrage 9 et trois 10 ; Gold Label =
    //    trois 10 et un 9,5 ; Black Label = quatre 10 ; centrage noté de 8 à 10 (centrage à 8 et le reste ≥ 9,5 → 9 ;
    //    sous 8 : « Off-centered », centrage non compté) ; défauts d'usine minimisés (points d'impression non comptés).
    //  • PSA (barème officiel, sans sous-notes) : notes entières ; paliers : chaque défaut plafonne la note (le plus marqué
    //    décide, un seul défaut mineur pour un 9) ; centrage toléré jusqu'à 60/40 au recto et 75/25 au verso pour un 10
    //    (paliers officiels : 65/35 et 90/10 pour un 9, 70/30 pour un 8…) ; un pli plafonne à 4.
    //  • PCA (pcagrade.com, fiche « How to determine your grade with subgrades ») : 3 experts notent à l'aveugle ; règle
    //    de la fiche (tout égal à 10 → 10+, trois 10 et un 9,5 → 10, coins décisifs…) ; défauts d'usine minorés (centrage,
    //    points d'impression comptés à moitié) ; 10 et 10+ seulement avec un centrage de 60/40 et 75/25 au moins ; 10+
    //    seulement si les 3 experts donnent 10+ et avec un centrage à 50/50 au recto et au verso (porteur, 2026-11-30 ;
    //    à 2 points près, précision de la photo : 52/48 au plus). Échelle : 1 à 8, 9, 9,5, 10, 10+.
    // Note affichée = règles appliquées aux mesures ; chances = mêmes règles sur 400 tirages autour des mesures (écart
    // selon la fiabilité), tirages fixés par les mesures (même carte, même résultat).
    const STEPS = { CCC: [1, 2, 3, 4, 5, 6, 7, 8, 8.5, 9, 9.5, 10], PCA: [1, 2, 3, 4, 5, 6, 7, 8, 9, 9.5, 10], PSA: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] };
    const snap = (v, st) => { let r = st[0]; st.forEach(x => { if (v >= x - 1e-9) r = x; }); return r; };
    const up = (v, st) => { const i = st.indexOf(snap(v, st)); return st[Math.min(st.length - 1, i + 1)]; };
    const fr2 = v => String(v).replace('.', ',');
    const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const gauss = r => { const u = Math.max(1e-9, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    // Gravité d'une marque de surface (comme surface()) ; point d'impression probable : petite tache sombre (≤ 1,2 mm).
    const defSev = d => (d.sev !== undefined ? d.sev : d.kind === 'pli' ? 6 + (d.len || 12) / 10 : d.kind === 'rayure' ? 0.6 + (d.len || 2) / 8 : d.kind === 'éraflure' ? 0.5 + (d.d || 2) / 4 : 1 + (d.d || 1) / 2);
    const isOrigin = d => d.kind === 'tache' && d.dark && (d.d || 0) <= 1.2;
    const surfFrom = (lists, w) => Math.min(...lists.map(L => { const n = L.filter(d => d.micro).length; let v = fromT(L.filter(d => !d.micro).reduce((a, d) => a + defSev(d) * (isOrigin(d) ? w : 1), 0), SURF_T); if (n >= 6) v = Math.min(v, 9); else if (n >= 3) v = Math.min(v, 9.5); return v; }));
    // Centrage selon chaque entreprise (part du côté le plus large, recto / verso).
    const CCC_CEN = [[10, 55, 65], [9.5, 60, 70], [9, 65, 75], [8.5, 70, 80], [8, 80, 90]];
    const PCA_CEN = [[10, 55, 70], [9.5, 60, 75], [9, 65, 85], [8, 70, 90], [7, 75, 90], [6, 80, 90], [5, 85, 90], [4, 90, 90]];
    const PSA_CEN = [[10, 60, 75], [9, 65, 90], [8, 70, 90], [7, 75, 90], [6, 80, 90], [5, 85, 90], [4, 85, 90], [3, 90, 90], [2, 90, 90]];
    const cenBy = (table, f, b, low) => { if (f === null && b === null) return null; for (const [g, a, c] of table) if ((f === null || f <= a) && (b === null || b <= c)) return g; return low; };
    const cenTxt = v => (v === null || v === undefined ? '—' : Math.round(v) + '/' + (100 - Math.round(v)));

    // CCC : règle de la note la plus basse.
    function cccRule(s) {
      const vals = [s.centering, s.corners, s.edges, s.surface].filter(v => v !== null && v !== 'off');
      const all = vals.length === 4, ten = vals.filter(v => v >= 10).length, nine5 = vals.filter(v => v === 9.5).length, cse = [s.corners, s.edges, s.surface];
      if (all && ten === 4) return { key: '10 Black Label', why: 'Les 4 sous-notes sont à 10 : Black Label.' };
      if (all && ten === 3 && nine5 === 1) return { key: '10 Gold Label', why: 'Trois 10 et un seul 9,5 : Gold Label.' };
      if (all && ten === 2 && nine5 === 2) return { key: '10', why: 'Deux 10 et deux 9,5 : Gem Mint 10.' };
      if (s.centering === 9 && cse.every(v => v >= 10)) return { key: '10', why: 'Centrage à 9 et trois 10 : Gem Mint 10.' };
      if (s.centering === 8 && cse.every(v => v >= 9.5)) return { key: '9', why: 'Centrage à 8 mais tout le reste à 9,5 ou plus : 9.' };
      if (!all && vals.length === 3 && vals.every(v => v >= 10)) return { key: '10', why: 'Coins, bords et surface à 10 (centrage hors barème).' };
      const lo = Math.min(...vals), n = vals.filter(v => v === lo).length;
      if (n >= 2) return { key: fr2(lo), why: 'Note la plus basse (' + fr2(lo) + ') partagée par ' + n + ' critères : la note finale reste ' + fr2(lo) + '.' };
      const g = Math.min(9.5, up(lo, STEPS.CCC));
      return { key: fr2(g), why: 'Note la plus basse (' + fr2(lo) + ') sur un seul critère : rehaussée d\'un cran, ' + fr2(g) + '.' };
    }
    // PCA : la fiche officielle, pour un expert.
    function pcaRule(s, cenOk, cen50) {
      const C = s.corners, E = s.edges, S = s.surface, K = s.centering === null ? 10 : s.centering, v4 = [K, C, E, S];
      let g, why;
      const ten = v4.filter(v => v >= 10).length;
      if (v4.every(v => v === v4[0])) { g = v4[0] >= 10 ? '10+' : v4[0]; why = v4[0] >= 10 ? 'Les 4 sous-notes à 10' : 'Les 4 sous-notes égales'; }
      else if (ten === 3 && v4.some(v => v === 9.5)) { g = 10; why = 'Trois 10 et un 9,5'; }
      else if (C >= 10 && E >= 10 && S >= 10) { g = K === 9 ? 10 : 9.5; why = 'Coins, bords et surface à 10, centrage à ' + fr2(K); }
      else {
        const m = Math.min(C, E, S), n = [C, E, S].filter(v => v === m).length;
        if (n >= 2) { g = m; why = 'Note la plus basse partagée'; }
        else if (C === m && C === 9.5) { g = K >= 9.5 ? 10 : 9.5; why = 'Coins à 9,5 seulement'; }
        else { g = up(m, STEPS.PCA); why = 'Note la plus basse sur un seul critère, rehaussée d\'un cran'; }
      }
      if (!cenOk && (g === '10+' || g >= 10)) { g = 9.5; why += ' ; centrage au-delà de 60/40 ou 75/25 : pas de 10'; }
      else if (g === '10+' && cen50 === false) { g = 10; why += ' ; centrage pas à 50/50 : 10 et non 10+'; }
      return { g: g, why: why };
    }
    const pcaNum = g => (g === '10+' ? 10.25 : g);
    // PSA : paliers.
    const psaOf = c => (c >= 10 ? 10 : Math.max(1, Math.ceil(c) - 1));
    const psaSurf = c => (c >= 10 ? 10 : c >= 9 ? 9 : Math.max(1, Math.round(c) - 1));
    function psaRule(m, cen) {
      const caps = [['coins', psaOf(m.corners)], ['bords', psaOf(m.edges)], ['surface', psaSurf(m.surface)]];
      let worst = caps.reduce((a, x) => (x[1] < a[1] ? x : a)), g = worst[1], why;
      const flaws = caps.filter(x => x[1] < 10).length;
      // Plusieurs micro-défauts (9,5) : toujours 9 (2026-11-30, porteur : outil trop sévère sur les cartes neuves).
      why = g >= 10 ? 'Aucun défaut repéré sur les coins, les bords et la surface.' : 'Le défaut le plus marqué (' + worst[0] + ') plafonne la note à ' + g + '.';
      if (m.pli) { if (g > 4) { g = 4; why = 'Pli repéré sur la surface : PSA plafonne à 4.'; } }
      if (cen !== null && cen < g) { g = cen; why = 'Centrage ' + cenTxt(m.fr) + ' au recto, ' + cenTxt(m.br) + ' au verso : palier PSA ' + cen + ' au plus.'; }
      return { key: String(g), why: why };
    }
    // Mesures → les 3 notes (m : fr, br, corners, edges, surface, surfAll, surfCcc, surfPca, pli).
    function gradeOf(m, ev) {
      const fr = m.fr, br = m.br;
      // PSA
      const psaCen = cenBy(PSA_CEN, fr, br, 1);
      const P = psaRule({ corners: m.corners, edges: m.edges, surface: m.surfAll, pli: m.pli, fr: fr, br: br }, psaCen);
      // CCC
      const cc = cenBy(CCC_CEN, fr, br, 'off');
      const cs = { centering: cc, corners: snap(m.corners, STEPS.CCC), edges: snap(m.edges, STEPS.CCC), surface: snap(m.surfCcc, STEPS.CCC) };
      const C = cccRule(cs);
      // PCA : 3 experts (petits écarts tirés une fois pour toutes), puis synthèse.
      const pcen = cenBy(PCA_CEN, fr, br, 3), cenOk = (fr === null || fr <= 60) && (br === null || br <= 75), cen50 = (fr === null || fr <= 52) && (br === null || br <= 52);
      const ps = { centering: pcen, corners: snap(m.corners, STEPS.PCA), edges: snap(m.edges, STEPS.PCA), surface: snap(m.surfPca, STEPS.PCA) };
      const shift = (v, d) => { const st = STEPS.PCA, i = st.indexOf(snap(v, st)); return st[clamp(i + d, 0, st.length - 1)]; };
      const exps = (ev || [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]).map(dv => pcaRule({ centering: pcen === null ? null : shift(pcen, dv[0]), corners: shift(ps.corners, dv[1]), edges: shift(ps.edges, dv[2]), surface: shift(ps.surface, dv[3]) }, cenOk, cen50));
      let pk;
      if (exps.every(x => x.g === '10+')) pk = '10+';
      else { const mean = exps.reduce((a, x) => a + Math.min(10, pcaNum(x.g)), 0) / 3; pk = fr2(snap(mean + 0.17, STEPS.PCA)); }
      return { PSA: { key: P.key, why: P.why, cen: psaCen }, PCA: { key: pk, subs: ps, experts: exps.map(x => (x.g === '10+' ? '10+' : fr2(x.g))), why: exps[0].why, cenOk: cenOk, cen50: cen50 },
        CCC: { key: C.key, subs: cs, why: C.why, off: cc === 'off' } };
    }
    // Écarts des 3 experts PCA : un cran de plus ou de moins de temps en temps, fixés par les mesures.
    function experts(r) { return [0, 1, 2].map(() => [0, 1, 2, 3].map(k => { const u = r(); return u < 0.03 ? -1 : u > 0.98 ? 1 : 0; })); }
    // Mesures lues sur une analyse (faces) ou sur une analyse enregistrée (historique).
    function measures(o) {
      const lists = [o.defF || [], o.defB || []], sure = o.sure !== false;
      const sAll = o.surface === null || o.surface === undefined ? (o.surfSeen || 10) : o.surface;
      return { fr: o.fr, br: o.br, corners: o.corners, edges: o.edges, surfAll: sAll,
        surfCcc: sure ? Math.max(sAll, surfFrom(lists, 0)) : sAll, surfPca: sure ? Math.max(sAll, surfFrom(lists, 0.5)) : sAll,
        pli: sure && lists.some(L => L.some(d => d.kind === 'pli')), sigma: o.sigma || 0.6, sure: sure };
    }
    function graders(o) {
      const m = measures(o);
      const seed = Math.round((m.fr || 50) * 31 + (m.br || 50) * 17 + m.corners * 101 + m.edges * 211 + m.surfAll * 401 + m.surfPca * 7);
      const ev = experts(rng(Math.imul(seed, 2654435761)));
      const det = gradeOf(m, ev), cnt = { PSA: {}, PCA: {}, CCC: {} }, r = rng(seed ^ 0x5bd1e995), N = 400;
      // Incertitude : chaque mesure reste à son niveau le plus souvent, sinon un cran au-dessous (ou au-dessus) ; la note
      // affichée reste ainsi la plus probable quand la fiabilité est bonne ou moyenne.
      const stay = m.sigma <= 0.35 ? 0.86 : m.sigma <= 0.6 ? 0.78 : 0.62;
      const jit = v => { const u = r(); if (u < stay) return v; const dn = u < stay + (1 - stay) * (v >= 10 ? 1 : 0.65); return clamp(v + (dn ? -0.5 : 0.5) * (r() < 0.75 ? 1 : 2), 1, 10); };
      for (let i = 0; i < N; i++) {
        const k = m.sigma / 0.35, j = v => (v === null ? null : Math.max(50, v + gauss(r) * k));
        const sa = jit(m.surfAll), dS = sa - m.surfAll;
        const g = gradeOf({ fr: j(m.fr), br: j(m.br), corners: jit(m.corners), edges: jit(m.edges), surfAll: sa, surfCcc: clamp(m.surfCcc + dS, 1, 10), surfPca: clamp(m.surfPca + dS, 1, 10), pli: m.pli }, experts(r));
        ['PSA', 'PCA', 'CCC'].forEach(co => { cnt[co][g[co].key] = (cnt[co][g[co].key] || 0) + 1; });
      }
      const out = {};
      ['PSA', 'PCA', 'CCC'].forEach(co => {
        const list = SCALES[co].map(x => x[0]).map(key => Object.assign({ key: key, p: (cnt[co][key] || 0) / N }, scaleOf(co, key)));
        list.best = list.find(x => x.key === det[co].key) || list[0];
        list.rule = det[co];
        out[co] = list;
      });
      out.sure = m.sure;
      return out;
    }
    // Analyse en cours : mêmes mesures que la note (G) et marques des deux faces.
    function companies(G, front, back) {
      return graders({ fr: front && front.centering.ok ? front.centering.worst : null, br: back && back.centering.ok ? back.centering.worst : null,
        corners: G.subs.corners, edges: G.subs.edges, surface: G.subs.surface, surfSeen: G.surfaceSeen, sure: G.surfaceSure, sigma: G.sigma,
        defF: front ? front.surface.defects : [], defB: back ? back.surface.defects : [] });
    }

    // État estimé dans les 6 états de l'app (correspondance du barème CCC : 9 à 10 Mint, 8 à 8,5 Near Mint, 6 à 7
    // Excellent, 4 à 5 Good, 2 à 3 Played, 1 Poor).
    const stateOf = g => (g >= 9 ? 'MT' : g >= 8 ? 'NM' : g >= 6 ? 'EX' : g >= 4 ? 'GD' : g >= 2 ? 'PL' : 'PO');

    // Gain d'une gradation : valeur gradée attendue (chances × valeur de chaque note) − valeur brute − coût.
    // coef(co, key) : coefficient de la note sur la cote Near Mint (null : pas de valeur pour cette note).
    function worth(dist, raw, rawState, coef, cost) {
      let exp = 0, pk = 0;
      dist.forEach(x => { const c = coef(x.key); if (c !== null && c !== undefined) { exp += x.p * raw * c; pk += x.p; } else exp += x.p * rawState; });
      const best = dist.best, idx = dist.indexOf(best), below = dist.slice(idx + 1).find(x => x.p > 0.02) || best;
      const valAt = x => { const c = coef(x.key); return c !== null && c !== undefined ? raw * c : rawState; };
      const known = cost !== null && cost !== undefined && cost >= 0, k = known ? cost : 0;
      const gain = exp - rawState - k, gainLow = valAt(below) - rawState - k;
      const verdict = gainLow > 0 ? 'oui' : gain > 0 ? 'avoir' : 'non';
      return { expected: exp, bestValue: valAt(best), gain: gain, gainLow: gainLow, below: below, verdict: verdict, costKnown: known };
    }

    // ——— Tarifs de gradation (porteur, 2026-11-14, D4) ———
    // PSA : le palier se choisit selon la valeur déclarée (plafond par palier) ; si la note fait dépasser le plafond,
    // PSA facture la différence avec le palier supérieur (surtaxe). Retour depuis l'Allemagne : 25 à 60 € par commande.
    // PCA et CCC : prix selon la valeur déclarée et la formule choisie (délai). Prix à l'unité (PCA moins cher dès 10 cartes).
    const FEES = {
      PSA: { auto: true, ship: 25,
        shipNote: 'Retour depuis l’Allemagne : 25 à 60 € par commande, selon le nombre de cartes et l’assurance.',
        note: 'Surtaxe : si ta carte obtient une note qui fait dépasser sa valeur au-delà du plafond du palier, PSA facture la différence avec le palier supérieur avant de te la renvoyer.',
        tiers: [['Value', 450, 34.99, '90 à 100 jours ouvrés'], ['Standard', 900, 49.99, '70 à 80 jours ouvrés'], ['Priority', 1300, 69.99, '50 à 60 jours ouvrés'],
          ['Express', 2200, 199, '25 à 30 jours ouvrés'], ['Super Express', 4500, 349, '25 à 30 jours ouvrés'], ['Premier', 9000, 599, '25 à 30 jours ouvrés'],
          ['Premium 1', 22000, 999, '25 à 30 jours ouvrés']] },
      PCA: { ship: 0, services: [['classic', 'Classic', '6 mois'], ['fast', 'Fast', '1 mois'], ['fastp', 'Fast+', '1 semaine'], ['excelsior', 'Excelsior', '1 jour']],
        bounds: [250, 1000, 10000], labels: ['1 € à 249 €', '250 € à 999 €', '1 000 € à 9 999 €', 'plus de 10 000 €'],
        prices: [[12.9, 19.9, 49.9, 149], [24.9, 39.9, 99.9, 199], [79.9, 149, 199, 249], [390, 490, null, null]],
        notes: { classic: 'Dès 10 cartes : 10,90 € (jusqu’à 249 €) ou 22,90 € (250 à 999 €) par carte.', excelsior: 'Excelsior : dépôt en main propre à l’atelier PCA seulement.' } },
      CCC: { ship: 0, services: [['eco', 'Eco', '≈ 25 jours ouvrés'], ['express', 'Express', '10 jours'], ['super', 'Super-Express', '3 jours'], ['ultra', 'Ultra-Express', 'jour même']],
        bounds: [50.5, 100.5, 500.5], labels: ['1 € à 50 €', '51 € à 100 €', '101 € à 500 €', '501 € et plus'],
        prices: [[20, 25, 40, 60], [23, 28, 43, 63], [27, 32, 47, 67], [31, 36, 51, 71]], notes: {} }
    };
    // Prix d'une gradation pour une valeur déclarée : { price (null = sur devis ou indisponible), tier, label, days, svc }.
    function fee(co, svc, declared) {
      const F = FEES[co], v = Math.max(0, declared || 0);
      if (!F) return null;
      if (F.auto) {
        const t = F.tiers.find(x => v <= x[1]);
        if (!t) return { price: null, tier: 'Premium 2 à 10', label: 'au-delà de 22 000 €', days: '25 à 30 jours ouvrés', quote: true };
        return { price: t[2], tier: t[0], label: 'jusqu’à ' + t[1].toLocaleString('fr-FR') + ' €', days: t[3], cap: t[1] };
      }
      const si = Math.max(0, F.services.findIndex(x => x[0] === svc)), s = F.services[si];
      let ti = F.bounds.findIndex(b => v < b); if (ti < 0) ti = F.bounds.length;
      const price = F.prices[ti][si];
      return { price: price, tier: s[1], label: F.labels[ti], days: s[2], svc: s[0], quote: price === null };
    }
    // « Ça vaut le coup ? » avec les tarifs : valeur déclarée = valeur estimée à la note la plus probable ; chaque note
    // coûte le palier de max(déclarée, valeur à cette note) chez PSA (surtaxe), le palier de la déclarée ailleurs.
    function worthFees(co, svc, dist, raw, rawState, coef, ship) {
      const valAt = x => { const c = coef(x.key); return c !== null && c !== undefined ? raw * c : rawState; };
      const best = dist.best, idx = dist.indexOf(best), below = dist.slice(idx + 1).find(x => x.p > 0.02) || best;
      const declared = valAt(best), base = fee(co, svc, declared), auto = !!FEES[co].auto;
      const feeOf = x => { if (!auto) return base.price; const f = fee(co, svc, Math.max(declared, valAt(x))); return f.price; };
      let exp = 0, expFee = 0, known = base.price !== null;
      dist.forEach(x => { exp += x.p * valAt(x); const f = feeOf(x); if (f === null) known = false; else expFee += x.p * f; });
      const k = Math.max(0, Number(ship) || 0);
      const top = dist.filter(x => x.p >= 0.03).reduce((a, x) => (valAt(x) > valAt(a) ? x : a), best);
      const upFee = auto ? feeOf(top) : base.price, upcharge = auto && known && upFee > base.price ? { key: top.key, value: valAt(top), fee: upFee, diff: upFee - base.price, tier: fee(co, svc, valAt(top)).tier } : null;
      const gain = exp - rawState - expFee - k, gainBest = declared - rawState - (known ? base.price : 0) - k, gainLow = valAt(below) - rawState - (feeOf(below) || 0) - k;
      const verdict = !known ? 'devis' : gainLow > 0 ? 'oui' : gain > 0 ? 'avoir' : 'non';
      return { expected: exp, declared: declared, bestValue: declared, fee: base, expFee: expFee, ship: k, upcharge: upcharge, gain: gain, gainBest: gainBest, gainLow: gainLow,
        below: below, verdict: verdict, costKnown: known, cost: (known ? base.price : 0) + k, roi: known && base.price + k > 0 ? gain / (base.price + k) : null };
    }

    // ——— Compteur (porteur, 2026-11-14) ———
    // DropiPass : 60 par mois (100 jusqu'au 2026-11-14, porteur : « Pré-gradation 60/mois » dans l'offre), remises à zéro le
    // 1er. Admin : illimité. Sans DropiPass : fermée (2026-11-20, porteur : « bloque-la comme l'historique du prix, il faut
    // le DropiPass pour pouvoir la faire 60 fois par mois » ; avant : 1 tous les 3 jours).
    const FREE_EVERY = 3 * 86400e3, PREMIUM_MONTH = 60;
    const monthKey = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
    function quota(o) {
      if (o.admin) return { left: Infinity, max: Infinity, mode: 'admin' };
      if (o.premium) {
        const used = o.month === monthKey(o.now) ? o.used || 0 : 0, d = new Date(o.now);
        return { left: Math.max(0, PREMIUM_MONTH - used), max: PREMIUM_MONTH, used: used, mode: 'premium', reset: new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() };
      }
      return { left: 0, max: 0, mode: 'locked' };
    }
    // Pré-gradation faite : nouvel état du compteur.
    function spend(o) {
      if (o.premium) { const mk = monthKey(o.now); return { pgMonth: mk, pgUsed: (o.month === mk ? o.used || 0 : 0) + 1, pgLast: o.now }; }
      return { pgLast: o.now };
    }

    return { sharpness: sharpness, glare: glare, findCard: findCard, crop: crop, cropPad: cropPad, unpad: unpad, centering: centering, centerScore: centerScore, wear: wear,
      physical: physical, CORNER_T: CORNER_T, EDGE_T: EDGE_T,
      surface: surface, face: face, grade: grade, companies: companies, graders: graders, cccRule: cccRule, pcaRule: pcaRule, STEPS: STEPS, stateOf: stateOf, worth: worth, quota: quota, spend: spend,
      monthKey: monthKey, SCALES: SCALES, FEES: FEES, fee: fee, worthFees: worthFees, scaleOf: scaleOf, CENTER_STEPS: CENTER_STEPS, FREE_EVERY: FREE_EVERY, PREMIUM_MONTH: PREMIUM_MONTH };
  })();
