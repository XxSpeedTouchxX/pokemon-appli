  // ——— Scan : langue de la carte (2027-01-01, porteur : « quand on scanne une carte japonaise, que le scan sorte
  // directement la carte japonaise, et pareil pour l'anglaise ») ———
  // Le dessin est le même dans toutes les langues : c'est le texte imprimé qui décide. Calcul pur (sans page), testé par
  // e2e/bench-lang.mjs sur de vraies cartes dans les 3 langues. Trois indices s'additionnent :
  //   - mots français ou anglais courants des cartes, lus par le modèle français (attaques, nom, bas de la carte) ;
  //   - mots et suites de kana japonais, lus par le modèle japonais (seulement si rien de français ni d'anglais) ;
  //   - numéro imprimé : « 076/106 » est celui de la carte japonaise, « 122/191 » celui de la carte française.
  const ScanLang = (function () {
    const fold = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const set = t => new Set(t.split(' '));
    const FR = set('les des une vous votre vos cette ces attaque attaques inflige degats carte cartes energie energies lancez piece pile face faces pendant adversaire evolution niveau faiblesse resistance retraite dans pour sur qui que est sont pouvez choisissez piochez melangez ensuite defausse defaussez dresseur tour prochain supplementaires chaque base actif banc nombre ajoutez placez cherchez montrez obtenez jusqu regle avec lorsque toutes tous deja main avant utiliser talent soin soignez multiplies aux pas peut joue jouer autant evolue');
    const EN = set('the this that your you attack attacks does damage card cards energy flip coin coins heads tails during opponent opponents weakness retreat cost evolves from stage basic each may put draw then shuffle discard trainer turn next more rule when with has any all into bench benched active search reveal hand before once ability heal times number for are can not only play take prize counter counters knocked');
    const JA = ['ダメ', 'メージ', 'エネル', 'ネルギ', 'ポケモ', 'ケモン', '自分', '相手', 'この', 'その', 'コイン', 'ワザ', '山札', '手札', 'カード', 'バトル', 'ベンチ', '弱点', '抵抗', 'にげ', '進化', 'たね', 'サイド', '枚', 'する', 'した', 'ない', 'なら', 'から', 'まで', 'オモテ', 'ウラ', '投げ', '選び', '追加', 'つけ', 'トラッシ', '使え', '特性', '番', 'とき'];
    // Mots d'un texte latin reconnus dans chaque langue (au plus 2 fois le même).
    function words(text) {
      const n = { fr: 0, en: 0 }, seen = {};
      fold(text).split(/[^a-z]+/).forEach(w => {
        if (w.length < 3 || (seen[w] = (seen[w] || 0) + 1) > 2) return;
        if (FR.has(w)) n.fr += w.length > 4 ? 1.5 : 1;
        if (EN.has(w)) n.en += w.length > 4 ? 1.5 : 1;
      });
      return n;
    }
    // Japonais : mots courants des cartes, et suites d'au moins 4 kana (« ー » à part : le modèle en voit dans les traits).
    function kana(text) {
      const t = String(text || '').replace(/[ \t]+/g, '');
      let n = 0;
      JA.forEach(w => { if (t.indexOf(w) >= 0) n += w.length > 1 ? 1.5 : 0.5; });
      // Une vraie suite a peu de « ー » et peu de kana répétés (dans un dessin ou un trait, le modèle en lit de longues, monotones).
      const real = (t.match(/[ぁ-んァ-ヶー]{4,}/g) || []).map(r => r.replace(/ー/g, '')).filter(r => r.length >= 3 && new Set(r).size / r.length >= 0.6);
      real.forEach(r => { const u = new Set(r).size; if (u >= 3) n += Math.min(2, u / 3); });
      // Lettres latines lues par le modèle japonais : des kana isolés au hasard. Un vrai texte japonais a surtout des kana à la suite.
      const all = (t.match(/[ぁ-んァ-ヶ一-龠]/g) || []).length, run = real.join('').length;
      return all ? n * Math.min(1, Math.pow(run / all, 2) * 4) : 0;
    }
    // Nom imprimé lu dans la bande du haut : ressemblance (0 à 1) avec un nom du catalogue, mot à mot.
    function near(text, name) {
      const N = fold(name).replace(/[^a-z]+/g, ' ').trim().split(' ').filter(w => w.length > 3 && w !== 'mega').sort((a, b) => b.length - a.length)[0];
      if (!N) return 0;
      let best = 0;
      const T = fold(text).replace(/[^a-z]+/g, ' ');
      T.split(' ').forEach(w => { if (w.length >= N.length - 2) for (let k = 0; k + Math.min(N.length, w.length) <= w.length; k++) best = Math.max(best, 1 - ScanCore.lev(w.slice(k, k + N.length), N) / N.length); });
      return best;
    }
    // o : { la : texte lu par le modèle français (nom, attaques, bas), top : bande du nom seule, ja : texte lu par le modèle
    // japonais (facultatif), fr, en : noms du catalogue, num : numéro lu (ScanCore.parseNumber), nFr, nJa : numéros imprimés }.
    // Réponse : { lang : 'FR' | 'EN' | 'JP' | '', sure, fr, en, jp }. Sans indice clair : lang vide, à l'appelant de décider.
    function decide(o) {
      const w = words(o.la), top = (o.top || '') + '\n' + (o.topJa || ''), a = near(top, o.fr), b = near(top, o.en), same = fold(o.fr) === fold(o.en);
      let fr = w.fr, en = w.en, jp = o.ja ? kana(o.ja) : 0;
      // Mots souvent collés ou coupés à la lecture (« Énergie Feu de base », « Basic », LÉGENDE).
      const q = fold(o.la + top).replace(/[^a-z]+/g, '');
      if (/debase|legende/.test(q)) fr += 3; else if (/legend(?!e)/.test(q)) en += 2;
      if (!same && Math.max(a, b) >= 0.7) { if (a > b + 0.1) fr += 3; else if (b > a + 0.1) en += 3; }
      if (Math.max(a, b) >= 0.7) jp -= 6; // un nom en lettres latines, bien lu : pas une carte japonaise
      const P = n => { const m = /^0*(\d+)\/0*(\d+)/.exec(n || ''); return m ? m[1] + '/' + m[2] : ''; }, read = o.num || { pairs: [] };
      const has = n => !!P(n) && read.pairs.some(p => !p.pre && p.q >= 0.75 && p.n + '/' + p.T === P(n));
      if (P(o.nJa) !== P(o.nFr)) { if (has(o.nJa)) jp += 8; if (has(o.nFr)) jp -= 8; }
      if (read.lang === 'FR') fr += 3; else if (read.lang === 'EN') en += 3;
      const L = Math.max(fr, en), l = Math.min(fr, en), R = { fr: fr, en: en, jp: jp, lang: '', sure: false };
      if (L >= 3 && L >= 2 * l && jp < L + 4) { R.lang = fr > en ? 'FR' : 'EN'; R.sure = true; }
      else if (L < 3 && jp >= 4 && jp >= 3 * L) { R.lang = 'JP'; R.sure = true; }
      else if (o.end && jp >= 1.4 && L <= 1) R.lang = 'JP'; // tout a été lu : quelques suites de kana, rien de latin
      else if (L >= 1.5 && L > l && jp < 2) R.lang = fr > en ? 'FR' : 'EN';
      return R;
    }
    return { words: words, kana: kana, near: near, decide: decide };
  })();
