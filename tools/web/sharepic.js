  // ——— Image à partager de mon classeur (2027-01-02, porteur, point C6 : « pouvoir partager facilement son classeur ») ———
  // Bouton « Partager » dans « Mon classeur » : une image de 9 cartes avec la valeur et le logo, prête pour TikTok et
  // Instagram. Deux formats (Story 1080 × 1920, Publication 1080 × 1350), deux choix de cartes (les 9 plus chères ou la
  // page ouverte), prix affichés ou non. L'image est dessinée sur le téléphone ; rien n'est envoyé à Dropicards, aucun
  // pseudo n'y figure. Partage du téléphone si possible, sinon enregistrement ; sinon (app Android), image en plein écran.
  // Ce module partage la portée des autres : ses noms commencent par SHP_ ou shp.
  const SHP_NONE = { open: false };
  const SHP_FMT = { story: { w: 1080, h: 1920, name: 'Story, TikTok' }, post: { w: 1080, h: 1350, name: 'Publication' } };
  const SHP = { key: '', url: '', blob: null, state: '', imgs: new Map() };
  const shpLoad = url => {
    if (!SHP.imgs.has(url)) SHP.imgs.set(url, new Promise((ok, ko) => {
      const im = new Image(), t = setTimeout(() => ko(new Error('lent')), 12000);
      if (!/^data:/.test(url)) im.crossOrigin = 'anonymous';
      im.onload = () => { clearTimeout(t); ok(im); }; im.onerror = () => { clearTimeout(t); ko(new Error('visuel')); };
      im.src = url;
    }).catch(e => { SHP.imgs.delete(url); throw e; }));
    return SHP.imgs.get(url);
  };
  // Premier visuel qui se charge parmi plusieurs adresses ; carte dessinée par l'app en dernier.
  const shpCard = async c => {
    for (const u of c.urls) { try { return await shpLoad(u); } catch (e) { /* adresse suivante */ } }
    try { return await shpLoad(drawnCard(c.p)); } catch (e) { return null; }
  };
  const shpRound = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  // Texte à la taille voulue, réduit s'il est trop large.
  const shpText = (g, text, x, y, size, weight, color, max, font) => {
    let z = size;
    const set = () => { g.font = weight + ' ' + z + 'px ' + (font || '\'Plus Jakarta Sans\'') + ', sans-serif'; };
    set(); while (max && g.measureText(text).width > max && z > 14) { z -= 2; set(); }
    g.fillStyle = color; g.fillText(text, x, y);
  };
  const shpDraw = async o => {
    const F = SHP_FMT[o.fmt], cv = document.createElement('canvas'); cv.width = F.w; cv.height = F.h;
    const g = cv.getContext('2d'), story = o.fmt === 'story', mid = F.w / 2, n = o.cards.length;
    const fonts = document.fonts ? Promise.all(['700 80px Sora', '600 30px \'Plus Jakarta Sans\'', '700 30px \'Plus Jakarta Sans\''].map(f => document.fonts.load(f).catch(() => 0))) : 0;
    const [logo, ...pics] = await Promise.all([shpLoad('img/brand/dropicards-header.png').catch(() => null), ...o.cards.map(shpCard)]);
    await Promise.race([fonts, new Promise(r => setTimeout(r, 2500))]);
    const bg = g.createLinearGradient(0, 0, 0, F.h); bg.addColorStop(0, '#1A2544'); bg.addColorStop(0.55, '#0D1426'); bg.addColorStop(1, '#070B16');
    g.fillStyle = bg; g.fillRect(0, 0, F.w, F.h);
    const halo = g.createRadialGradient(mid, story ? 420 : 200, 40, mid, story ? 420 : 200, 760); halo.addColorStop(0, 'rgba(255, 214, 10, 0.20)'); halo.addColorStop(1, 'rgba(255, 214, 10, 0)');
    g.fillStyle = halo; g.fillRect(0, 0, F.w, F.h);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    // Story : rien d'important tout en haut ni tout en bas, où Instagram et TikTok posent leurs boutons.
    let y = story ? 170 : 44;
    if (logo) { const lw = story ? 560 : 440, lh = lw * logo.naturalHeight / logo.naturalWidth; g.drawImage(logo, mid - lw / 2, y, lw, lh); y += lh; }
    y += story ? 62 : 44; shpText(g, o.title, mid, y, story ? 36 : 30, 600, '#C9D3EA', F.w - 160);
    if (o.value) { y += story ? 96 : 76; shpText(g, o.value, mid, y, story ? 92 : 74, 700, '#FFD60A', F.w - 200, 'Sora'); }
    y += story ? 46 : 34;
    const bottom = story ? F.h - 300 : F.h - 84, cols = n === 1 ? 1 : n === 2 || n === 4 ? 2 : 3, rows = Math.ceil(n / cols), gap = story ? 20 : 16;
    const maxW = story ? 830 : 940, ratio = 825 / 600, w = Math.min((maxW - gap * (cols - 1)) / cols, ((bottom - y) - gap * (rows - 1)) / rows / ratio, 560), h = w * ratio;
    const top = y + Math.max(0, (bottom - y - h * rows - gap * (rows - 1)) / 2);
    o.cards.forEach((c, i) => {
      const r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols), x = mid - (inRow * w + (inRow - 1) * gap) / 2 + (i - r * cols) * (w + gap), cy = top + r * (h + gap), rad = w * 0.045;
      g.save(); g.shadowColor = 'rgba(0, 0, 0, 0.55)'; g.shadowBlur = 26; g.shadowOffsetY = 10; g.fillStyle = '#111A2C'; shpRound(g, x, cy, w, h, rad); g.fill(); g.restore();
      if (pics[i]) { g.save(); shpRound(g, x, cy, w, h, rad); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(pics[i], x, cy, w, h); g.restore(); }
      const pill = (t, py, bgc, fg, line) => {
        const fs = Math.round(w * 0.1); g.font = '700 ' + fs + 'px Sora, sans-serif';
        const pw = g.measureText(t).width + fs * 1.3, ph = fs * 1.75; g.fillStyle = bgc; shpRound(g, x + w / 2 - pw / 2, py, pw, ph, ph / 2); g.fill();
        if (line) { g.strokeStyle = line; g.lineWidth = 2; g.stroke(); }
        g.fillStyle = fg; g.fillText(t, x + w / 2, py + ph * 0.69);
      };
      if (c.grade) pill(c.grade, cy + w * 0.03, '#FFFFFF', '#12161F');
      if (c.price) pill(c.price, cy + h - w * 0.22, 'rgba(7, 11, 22, 0.92)', '#FFD60A', 'rgba(255, 214, 10, 0.55)');
    });
    const fy = story ? F.h - 222 : F.h - 34;
    shpText(g, o.foot, mid, fy, story ? 28 : 24, 600, '#C9D3EA', F.w - 140);
    return new Promise((ok, ko) => { try { cv.toBlob(b => (b ? ok(b) : ko(new Error('image'))), 'image/jpeg', 0.92); } catch (e) { ko(e); } });
  };
  const shpFile = () => { try { return typeof File === 'function' ? new File([SHP.blob], 'mon-classeur-dropicards.jpg', { type: 'image/jpeg' }) : null; } catch (e) { return null; } };
  const shpCan = f => { try { return !!(f && navigator.share && navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { return false; } };
  // App Android : ni partage ni téléchargement depuis la page ; l'image s'affiche en plein écran pour une capture.
  const shpShell = () => { try { return storeNative && !storeIos; } catch (e) { return false; } };
  proto.shpView = function (s, cards, page, money, g) {
    if (!s.hbShare) return SHP_NONE;
    const fmt = s.hbShFmt === 'post' ? 'post' : 'story', pick = s.hbShPick === 'page' && page.length ? 'page' : 'top', prices = s.hbShPrice === undefined || s.hbShPrice === null ? !s.masked : !!s.hbShPrice;
    const list = (pick === 'page' ? page : cards.slice().sort((a, b) => b.v - a.v)).slice(0, 9), eur = v => this.eur(v).replace(/[\u202f\u00a0]/g, ' ');
    const n = cards.reduce((t, e) => t + e.q, 0), total = cards.reduce((t, e) => t + e.v * e.q, 0);
    const pics = list.map(e => {
      const p = e.p, t = g.tile(e), la = edL(e.lang || '') !== 'FR' && t.photo ? [String(t.srcset || '').split(',').pop().trim().split(' ')[0], t.photo] : [];
      const own = String(p.imgHi || ''), u = la.concat([own.replace(/high\.png$/, 'high.webp'), own, p.img, p.fallbackHi, t.photo]);
      return { p: p, urls: [...new Set(u.filter(x => x && typeof x === 'string' && !/^drawn:/.test(x)))].slice(0, 5), grade: t.graded ? String(t.gradeName || '') : '', price: prices && e.v > 0 ? eur(cardVal(p, e.v)) : '' };
    });
    const day = String(TODAY).split('-').reverse().join('/');
    const o = { fmt: fmt, cards: pics, title: prices ? 'Valeur de mes ' + staPl(n, 'carte', 'cartes').replace(/^1 carte$/, 'cartes') : 'Mon classeur · ' + staPl(n, 'carte', 'cartes'), value: prices ? eur(total) : '', foot: prices ? 'dropicards.fr · valeurs estimées au ' + day : 'dropicards.fr · ' + day };
    const key = JSON.stringify([fmt, o.title, o.value, o.foot, pics.map(c => [c.urls[0], c.price, c.grade])]);
    if (SHP.key !== key) {
      SHP.key = key; SHP.state = 'wait'; SHP.blob = null; clearTimeout(SHP.t);
      SHP.t = setTimeout(() => shpDraw(o).then(b => {
        if (SHP.key !== key) return;
        if (SHP.url) URL.revokeObjectURL(SHP.url);
        SHP.blob = b; SHP.url = URL.createObjectURL(b); SHP.state = 'ok'; this.setState({ hbShAt: Date.now() });
      }).catch(() => { if (SHP.key === key) { SHP.state = 'err'; this.setState({ hbShAt: Date.now() }); } }), 30);
    }
    const ok = SHP.state === 'ok', file = ok ? shpFile() : null, share = shpCan(file), shell = !share && shpShell();
    const opt = (label, on, patch) => Object.assign({ label: label, on: on, pick: () => this.setState(patch) }, this.chip(on));
    return {
      open: true, close: () => this.setState({ hbShare: false, hbShBig: false }), ready: ok, wait: SHP.state === 'wait', err: SHP.state === 'err', url: SHP.url, post: fmt === 'post', imgCls: 'pkm-shp-img' + (fmt === 'post' ? ' pkm-shp-post' : ''),
      retry: () => { SHP.key = ''; this.setState({ hbShAt: Date.now() }); },
      fmts: Object.keys(SHP_FMT).map(k => opt(SHP_FMT[k].name, fmt === k, { hbShFmt: k })),
      picks: [opt('Mes plus chères', pick === 'top', { hbShPick: 'top' }), opt('La page ouverte', pick === 'page', { hbShPick: 'page' })],
      prices: prices, priceCls: 'pkm-shp-sw' + (prices ? ' pkm-shp-sw-on' : ''), flip: () => this.setState({ hbShPrice: !prices }),
      off: !ok, goLabel: !ok ? 'Préparation de l’image…' : share ? 'Partager l’image' : shell ? 'Afficher en plein écran' : 'Enregistrer l’image',
      note: shell ? 'Fais une capture d’écran de l’image pour la publier.' : '',
      go: () => {
        if (!ok) return;
        if (share) { navigator.share({ files: [file] }).catch(() => {}); return; }
        if (shell) { this.setState({ hbShBig: true }); return; }
        const a = document.createElement('a'); a.href = SHP.url; a.download = 'mon-classeur-dropicards.jpg'; document.body.appendChild(a); a.click(); a.remove();
      },
      canSave: ok && share && !storeNative, save: () => { const a = document.createElement('a'); a.href = SHP.url; a.download = 'mon-classeur-dropicards.jpg'; document.body.appendChild(a); a.click(); a.remove(); },
      big: !!s.hbShBig && ok, unbig: () => this.setState({ hbShBig: false })
    };
  };
  const shpBaseRender = proto.renderVals;
  proto.renderVals = function () {
    const r = shpBaseRender.call(this), k = r.ui && r.ui.isHome && r.home && r.home.hk;
    r.sta = k && k.sta || STA_NONE; r.shp = k && k.shp || SHP_NONE;
    return r;
  };
