  // ——— Classeur en ligne : réunion de deux versions (2026-12-28, binder.js) ———
  // Calcul pur, sans écran ni réseau (test_binder.mjs). Un classeur = { purchases, sales } ; chaque achat ou vente a un « id ».
  // base = empreinte de chaque ligne à la dernière synchronisation : elle dit qui a ajouté, modifié ou retiré quoi.
  // Sans base (première synchronisation, téléphone vidé), rien n'est jamais considéré comme retiré : les deux s'additionnent.
  const BinderCore = (() => {
    const stable = v => Array.isArray(v) ? '[' + v.map(stable).join(',') + ']'
      : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v);
    const hash = str => {
      let a = 0xdeadbeef, b = 0x41c6ce57;
      for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
      a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
      b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
      return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
    };
    // Empreinte d'une ligne ; l'ordre des articles d'un même achat ne compte pas.
    const sig = r => hash(stable(Array.isArray(r.lines) ? Object.assign({}, r, { lines: r.lines.map(stable).sort() }) : r));
    // Même achat enregistré sous un autre numéro (union sans base) : date, articles et montant identiques.
    const twin = r => hash(stable(Object.assign({}, r, { id: 0, seq: 0, lines: Array.isArray(r.lines) ? r.lines.map(stable).sort() : 0 })));
    const LOST = 5; // lignes disparues d'un coup, sans geste du joueur, à partir desquelles on les remet
    const KINDS = [['purchases', 'p:', 'n'], ['sales', 's:', 'v']];
    const list = (b, k) => (b && Array.isArray(b[k]) ? b[k] : []).filter(r => r && r.id !== undefined);
    const map = b => { const o = {}; KINDS.forEach(([k, x]) => list(b, k).forEach(r => { o[x + r.id] = sig(r); })); return o; };
    const same = (a, b) => { const x = Object.keys(a), y = Object.keys(b); return x.length === y.length && x.every(k => a[k] === b[k]); };
    const top = b => KINDS.reduce((m, [k]) => list(b, k).reduce((n, r) => Math.max(n, Number(r.seq) || 0, Number(String(r.id).replace(/\D/g, '')) || 0), m), Number(b && b.seq) || 100);
    const merge = (base, mine, theirs) => {
      base = base || {};
      const first = !Object.keys(base).length, out = {};
      let seq = Math.max(top(mine), top(theirs));
      KINDS.forEach(([k, x, pre]) => {
        const M = list(mine, k), T = list(theirs, k), mById = new Map(M.map(r => [String(r.id), r])), tIds = new Set(T.map(r => String(r.id)));
        const res = [], moved = [], twins = {};
        T.forEach(t => {
          const b = base[x + t.id], ht = sig(t), m = mById.get(String(t.id));
          if (!m) { if (b && b === ht) return; res.push(t); if (first) { const w = twin(t); twins[w] = (twins[w] || 0) + 1; } return; } // retiré ici, inchangé là-bas
          const hm = sig(m);
          if (hm === ht || (b && hm === b)) { res.push(t); return; }
          if (b) { res.push(m); return; } // modifié ici (ou des deux côtés : ce téléphone l'emporte)
          res.push(t); moved.push(m); // deux ajouts différents sous le même numéro
          if (first) { const w = twin(t); twins[w] = (twins[w] || 0) + 1; }
        });
        M.forEach(m => { if (!tIds.has(String(m.id))) { const b = base[x + m.id]; if (!b || b !== sig(m)) moved.push(m); } });
        const used = new Set(res.map(r => String(r.id)));
        moved.forEach(m => {
          if (first) { const w = twin(m); if (twins[w]) { twins[w]--; return; } }
          let r = m;
          if (used.has(String(m.id))) { seq++; r = Object.assign({}, m, { id: pre + seq, seq: seq }); }
          used.add(String(r.id)); res.push(r);
        });
        out[k] = res;
      });
      out.seq = seq + 1;
      return out;
    };
    // Garde-fou (2027-01-02, porteur : « que l'utilisateur ne perde pas tout son classeur, quoi qu'il arrive ») : des lignes
    // connues du serveur qui manquent ici sans que le joueur les ait retirées (cut = retraits comptés par l'app) ne sont
    // pas une suppression. On les oublie de la base : la réunion les reprend alors du serveur.
    const guard = (base, mine, cut) => {
      const here = new Set(KINDS.reduce((l, [k, x]) => l.concat(list(mine, k).map(r => x + r.id)), [])), miss = Object.keys(base || {}).filter(k => !here.has(k));
      if (miss.length - (Number(cut) || 0) < LOST) return { base: base || {}, lost: 0 };
      const b = Object.assign({}, base); miss.forEach(k => { delete b[k]; });
      return { base: b, lost: miss.length };
    };
    // Remettre une copie : ajoute ce qui manque, ne retire et ne modifie rien.
    const add = (mine, copy) => {
      let seq = Math.max(top(mine), top(copy)), n = 0;
      const out = {};
      KINDS.forEach(([k, x, pre]) => {
        const M = list(mine, k), ids = new Map(M.map(r => [String(r.id), r])), tw = {}, arts = r => (r.lines || [r]).map(l => l.pid);
        const drop = r => { const w = twin(r); if (!tw[w]) return false; tw[w]--; return true; };
        M.forEach(m => { const w = twin(m); tw[w] = (tw[w] || 0) + 1; });
        // Même numéro et au moins un article commun : même ligne, déjà là (peut-être modifiée depuis).
        const rest = list(copy, k).filter(c => { const m = ids.get(String(c.id)); if (!m || !arts(c).some(p => arts(m).indexOf(p) >= 0)) return true; drop(m); return false; });
        out[k] = M.concat(rest.filter(c => !drop(c)).map(c => { n++; if (!ids.has(String(c.id))) return c; seq++; return Object.assign({}, c, { id: pre + seq, seq: seq }); }));
      });
      out.seq = seq + 1; out.n = n;
      return out;
    };
    return { map: map, same: same, merge: merge, sig: sig, guard: guard, add: add, LOST: LOST };
  })();
