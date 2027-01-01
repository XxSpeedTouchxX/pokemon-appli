  // ——— Demande d'avis dans l'app (2027-01-01, porteur : « un pop-up avec les étoiles à remplir pour noter l'application,
  // notamment juste après le passage du grade Recrue au grade Chasseur ») ———
  // La fenêtre à étoiles est celle d'Apple (StoreKit) ou de Google (Play In-App Review), ouverte par le module natif
  // « Avis » (AvisPlugin.swift, AvisPlugin.java) : Apple et Google interdisent les fenêtres d'avis maison, tout cadeau
  // contre un avis et toute question qui trierait les joueurs avant. Le téléphone décide seul s'il la montre (Apple :
  // 3 fois par an au plus) et ne dit jamais si un avis a été laissé : rien n'est donc affiché ni promis ici.
  // Moments : fin de l'animation du grade Chasseur (toujours), puis d'un grade suivant ou d'un Superbooster ouvert, à
  // 60 jours d'écart au moins. Site et versions de l'app sans le module : rien ne se passe.
  // Ce module partage la portée des autres : ses noms commencent par RV ou rv. Mémoire sur l'appareil : pkm-review-v1.
  const RV = { K: 'pkm-review-v1', GAP: 60 * 24 * 3600e3, CALM: 1200, SUPER: 4500, TRIES: 20, grade: null, pack: '', timer: 0 };
  const rvPlugin = () => {
    try { const a = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Avis; return storeNative && a && typeof a.demander === 'function' ? a : null; } catch (e) { return null; }
  };
  const rvLoad = () => { try { const v = JSON.parse(localStorage.getItem(RV.K) || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
  const rvSave = v => { try { localStorage.setItem(RV.K, JSON.stringify(v)); } catch (e) { /* stockage plein ou interdit */ } };
  // Rien d'autre à l'écran : ni animation, ni fenêtre, ni didacticiel.
  const rvCalm = s => !(s.gradeUp || s.paFx || s.pkUnlock || s.sheet || s.scanSheet || s.premOpen || s.fiId || s.tutoStep >= -1 || s.onb > 0) && !document.hidden;
  const rvAsk = (self, chasseur, wait, n) => {
    clearTimeout(RV.timer);
    if (!rvPlugin()) return;
    RV.timer = setTimeout(() => {
      const v = rvLoad(), now = Date.now(), p = rvPlugin();
      if (!p || (chasseur ? v.chasseur : v.at && now - v.at < RV.GAP)) return;
      if (!rvCalm(self.st())) { if (n < RV.TRIES) rvAsk(self, chasseur, 1500, n + 1); return; }
      rvSave(Object.assign(v, { at: now, n: (v.n || 0) + 1 }, chasseur ? { chasseur: 1 } : {}));
      try { const r = p.demander(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* fenêtre indisponible */ }
    }, wait);
  };
  const rvBase = Component.prototype.renderVals;
  Component.prototype.renderVals = function () {
    const s = this.st(), g = s.games || {}, was = RV.grade, pack = g.bPhase || '';
    if (was && !s.gradeUp) rvAsk(this, was.from < 1 && was.to === 1, RV.CALM, 0);
    else if (RV.pack === 'tear' && pack === 'reveal' && g.bJack) rvAsk(this, false, RV.SUPER, 0);
    RV.grade = s.gradeUp || null; RV.pack = pack;
    return rvBase.call(this);
  };
