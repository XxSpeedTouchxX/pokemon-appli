
  // ——— Annonces eBay de la fiche (2026-12-13, « go » du porteur : fil d'annonces eBay officiel) ———
  // Bloc « Annonces eBay » de la fiche d'une carte ou d'un produit scellé, sous « Prix du marché » : annonces eBay France
  // en cours (photo, titre, prix demandé, livraison), lues par la fonction du serveur « ebay » (API officielle Browse
  // d'eBay, tools/supabase/functions/ebay) ; aucun scraping, aucune clé dans l'app.
  // Licence eBay : ces annonces ne comptent JAMAIS dans la cote et ne sont mêlées à aucun autre prix (bloc séparé,
  // toujours « prix demandé ») ; rien n'est gardé sur l'appareil ni en base, seulement en mémoire le temps de la session
  // (10 minutes). Chaque annonce ouvre eBay ; liens affiliés eBay Partner Network quand la campagne est réglée sur le
  // serveur (mention « Liens affiliés » alors affichée).
  // Ce module partage la portée des autres : ses noms commencent par EB / eb.
  const EB = { memo: new Map(), busy: new Set(), TTL: 10 * 60e3, ERR_TTL: 60e3, MAX: 8 };
  const ebEur = (n, cur) => (cur && cur !== 'EUR' ? Number(n).toFixed(2).replace('.', ',') + ' ' + cur
    : (Math.round(Number(n) * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' €');
  // Recherche envoyée au serveur : carte = nom imprimé + numéro (cardSearch, catalog.js), scellé = son nom.
  EB.query = (p, sealed) => String(sealed ? (p.name || '') : (p.tcg ? cardSearch(p) : '')).replace(/\s+/g, ' ').trim();
  EB.load = function (app, key, kind, q) {
    if (EB.busy.has(key) || typeof Cloud === 'undefined' || !Cloud.url || !Cloud.key) return;
    EB.busy.add(key);
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, t = ctl ? setTimeout(() => ctl.abort(), 15000) : 0;
    fetch(Cloud.url + '/functions/v1/ebay/search?kind=' + kind + '&q=' + encodeURIComponent(q), { headers: { apikey: Cloud.key, Authorization: 'Bearer ' + Cloud.key }, signal: ctl ? ctl.signal : undefined })
      .then(r => r.json().catch(() => null).then(j => {
        if (r.ok && j && j.ok && Array.isArray(j.items)) EB.memo.set(key, { at: Date.now(), items: j.items, aff: !!j.affiliate, more: j.more || '', fr: !!j.fr });
        else EB.memo.set(key, { at: Date.now(), err: (j && j.code === 'no_keys') ? 'Les annonces eBay arrivent très bientôt.' : (j && j.error) || 'Impossible de charger les annonces eBay.', off: !!(j && j.code === 'no_keys') || r.status === 404 });
      }))
      .catch(() => EB.memo.set(key, { at: Date.now(), err: 'Impossible de charger les annonces eBay. Vérifie ta connexion.' }))
      .finally(() => {
        clearTimeout(t); EB.busy.delete(key);
        if (EB.memo.size > 60) EB.memo.delete(EB.memo.keys().next().value);
        try { app.setState({ ebTick: Date.now() }); } catch (e) { /* fiche fermée */ }
      });
  };
  // Vue du bloc pour la fiche (fiView, fiche.js). Rien pour les articles de démo sans vraie référence.
  EB.view = function (app, p, sealed) {
    const off = { show: false, items: [] };
    if (!p || (!sealed && !p.tcg) || (sealed && !p.real)) return off;
    const q = EB.query(p, sealed);
    if (q.length < 2) return off;
    const kind = sealed ? 'sealed' : 'card', key = kind + '|' + q.toLowerCase();
    let m = EB.memo.get(key);
    if (m && Date.now() - m.at > (m.err ? EB.ERR_TTL : EB.TTL)) { EB.memo.delete(key); m = null; }
    if (!m) EB.load(app, key, kind, q);
    // Serveur sans la fonction « ebay » (pas encore installée) : bloc caché plutôt qu'une erreur.
    if (m && m.off) return off;
    const items = m && m.items ? m.items.slice(0, EB.MAX).map(it => ({
      key: it.id, title: it.title, price: ebEur(it.price, it.cur), href: it.url, img: it.img || '', hasImg: !!it.img,
      ship: it.ship === 0 ? 'Livraison gratuite' : typeof it.ship === 'number' ? '+ ' + ebEur(it.ship, it.cur) + ' de livraison' : '',
      hasShip: typeof it.ship === 'number', cond: it.cond || '', hasCond: !!it.cond,
      aria: 'Voir l’annonce ' + it.title + ' sur eBay, ' + ebEur(it.price, it.cur) + ' (nouvelle page)'
    })) : [];
    const loading = !m;
    const empty = loading ? 'Recherche des annonces eBay…' : m.err ? m.err : !items.length ? 'Aucune annonce eBay en cours pour ' + (sealed ? 'ce produit' : 'cette carte') + ' en ce moment.' : '';
    const more = (m && m.more) || 'https://www.ebay.fr/sch/i.html?_nkw=' + encodeURIComponent(q + (/pok[eé]mon/i.test(q) ? '' : ' pokemon'));
    return {
      show: true, items: items, hasItems: items.length > 0, loading: loading, isEmpty: !!empty, empty: empty,
      retry: !!(m && m.err), doRetry: () => { EB.memo.delete(key); try { app.setState({ ebTick: Date.now() }); } catch (e) { /* fiche fermée */ } },
      sub: items.length ? (m.fr ? 'Vendeurs en France · prix demandés' : 'Livrables en France · prix demandés') : 'Annonces en cours sur eBay.fr',
      moreUrl: more, moreLabel: 'Voir toutes les annonces sur eBay',
      foot: 'Prix demandés par les vendeurs eBay, jamais comptés dans la cote Dropicards. Dropicards ne vend rien : l’achat se fait sur eBay.',
      aff: !!(m && m.aff), affNote: 'Liens affiliés : Dropicards peut recevoir une commission d’eBay, sans frais en plus pour toi.'
    };
  };
  try { if (/[?&]debug\b/.test(location.search)) window.__pkmEb = EB; } catch (e) { /* adresse sans paramètres */ }
