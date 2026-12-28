  // ——— Scanner 3 cartes avant de créer un compte (2026-12-28, stratégie validée par le porteur : « l'utilisateur scanne
  // d'abord quelques cartes et voit combien elles valent ») ———
  // Premier écran : « Scanner mes premières cartes » en tête, « Créer mon compte » juste dessous. Le visiteur n'a accès
  // qu'au scan d'une carte ; à la 3ᵉ carte dont il a vu la valeur, ou dès qu'il quitte le scan, la création du compte
  // s'ouvre avec le total de ses cartes. Les cartes ajoutées sont dans la collection de l'appareil : elles y restent une
  // fois le compte créé. La connexion reste obligatoire pour tout le reste de l'app (décision du 2026-11-07).
  // Un compte déjà connu sur l'appareil garde la page de connexion. Portée partagée : noms en GS_ ou gs.
  const gsProto = Component.prototype;
  const GS_KEY = 'pkm-guest-v1', GS_MAX = 3;
  const gsMem = (() => { try { return JSON.parse(localStorage.getItem(GS_KEY) || '{}') || {}; } catch (e) { return {}; } })();
  const gsSave = seen => { gsMem.seen = seen; try { localStorage.setItem(GS_KEY, JSON.stringify(gsMem)); } catch (e) { /* stockage indisponible */ } };
  const gsVals = () => Object.values(gsMem.seen || {}).map(v => Number(v) || 0);
  const gsKnown = s => !!(s.account && s.account.email);
  const gsCan = s => Cloud.on() && !Cloud.signedIn() && !gsKnown(s) && gsVals().length < GS_MAX;
  let gsOn = false, gsCur = '', gsEnding = false;

  gsProto.guestStart = function () {
    if (!gsCan(this.st())) return;
    gsOn = true; gsCur = ''; gsEnding = true; // gsEnding : rien n'est surveillé tant que le scan n'est pas ouvert
    this.setState({ onb: 0, screen: 'home', stack: [], sheet: null, scanSheet: false, obErr: '', obNote: '' });
    this.openScan();
    gsEnding = false;
  };
  // Fin de l'essai : la création du compte s'il a vu au moins une carte, sinon le premier écran.
  const gsEnd = inst => {
    gsOn = false; gsCur = '';
    inst.setState({ onb: gsVals().length ? 2 : 1, obMode: 'signup', obErr: '', obNote: '', screen: 'home', stack: [], sheet: null, scanSheet: false, scanPid: null });
  };
  // On laisse finir l'animation d'ajout au classeur (8 s au plus) avant d'ouvrir la création du compte.
  const gsFinish = (inst, n) => {
    if (!gsOn) return;
    if (n < 20 && document.querySelector('.pkm-afx')) { setTimeout(() => gsFinish(inst, n + 1), 400); return; }
    gsEnd(inst);
  };
  const gsWatch = inst => {
    if (!gsOn) return;
    const s = inst.st();
    if (Cloud.signedIn()) { gsOn = false; return; }
    if (s.screen === 'scan' && s.scanPid) { gsCur = s.scanPid; return; }
    if (gsCur && !s.scanAsk) { // scanAsk : « Pas la bonne carte ? »
      gsSave(Object.assign({}, gsMem.seen || {}, { [gsCur]: SCAN.cashK === gsCur ? Number(SCAN.cashV) || 0 : 0 }));
      gsCur = '';
    }
    if (gsEnding || !(s.screen !== 'scan' || gsVals().length >= GS_MAX)) return;
    gsEnding = true;
    SCAN.pauseUntil = Date.now() + 60000;
    setTimeout(() => gsFinish(inst, 0), s.screen === 'scan' ? 500 : 0);
  };

  const gsBaseOnb = gsProto.vOnb;
  gsProto.vOnb = function (x) {
    const r = gsBaseOnb.call(this, x), s = x.s, can = gsCan(s), vals = gsVals(), sum = vals.reduce((a, b) => a + b, 0);
    r.guest = { on: can, label: vals.length ? 'Continuer à scanner' : 'Scanner mes premières cartes', note: 'Gratuit, sans compte pour commencer', go: () => this.guestStart() };
    r.ctaCls = can ? 'pkm-gs-second' : '';
    if (vals.length && r.acc && r.acc.isSignup && Cloud.on() && !Cloud.signedIn() && !gsKnown(s)) {
      const n = vals.length;
      if (sum > 0) r.acc.title = n > 1 ? 'Tes ' + n + ' premières cartes valent ' + this.eur(sum) : 'Ta première carte vaut ' + this.eur(sum);
      r.acc.lead = 'Crée ton compte gratuit pour garder ta collection et scanner la suite.';
    }
    return r;
  };
  const gsBaseRender = gsProto.renderVals;
  gsProto.renderVals = function () {
    gsWatch(this);
    const r = gsBaseRender.call(this);
    try { document.documentElement.classList.toggle('pkm-guest', gsOn); } catch (e) { /* rien */ }
    return r;
  };
