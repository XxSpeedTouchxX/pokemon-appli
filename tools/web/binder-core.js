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
    return { map: map, same: same, merge: merge, sig: sig };
  })();
