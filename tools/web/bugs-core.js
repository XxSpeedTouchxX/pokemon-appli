  // ——— Rapport de bug : nettoyage (2027-01-02, point J2), sans réseau ni écran ———
  // Partagé par bugs.js et par le petit script du haut de la page (app qui ne démarre pas). Testé par test_bugs.mjs.
  // Un message d'erreur peut contenir un morceau de donnée (« Unexpected token 'S', "Sacha…" is not valid JSON ») : tout
  // ce qui est entre guillemets, les adresses, les e-mails et les longs nombres sont remplacés, sauf les noms du code.
  // Pas de « (?<! » dans les expressions : Safari d'avant 16.4 refuserait tout le fichier.
  const bugWords = m => String(m || '').replace(/\s+/g, ' ')
    .replace(/\((reading|setting|evaluating) '([\w$.()[\] ]{1,60})'\)/g, '($1 $2)').replace(/\((?:near|evaluating|in) '.*'\)/g, '')
    .replace(/"[^"]*("|$)|“[^”]*(”|$)|«[^»]*(»|$)|`[^`]*(`|$)/g, '…').replace(/(^|[^\w])'[^']*('|$)/g, '$1…')
    .replace(/\b[a-z][\w+.-]*:\/\/\S*|\b(?:blob|data):\S*/gi, '(adresse)').replace(/\S*@\S*/g, '…').replace(/[0-9a-f]{8}-[0-9a-f-]{20,}/gi, '…').replace(/\d{4,}/g, '#')
    .replace(/[^\w\s.,:;()[\]{}$…#=<>!?+*/%’'éèêàçùôîûÉÀ-]/g, '').trim().slice(0, 140);
  const BUG_NATIVE = /^(Type|Reference|Range|Syntax|Internal|InvalidState|InvalidAccess|InvalidCharacter|QuotaExceeded|Security|NotSupported|NotFound|DataClone|IndexSize|Hierarchy|HierarchyRequest|Unknown|Encoding|Data|TransactionInactive|Version|Constraint)Error$/;
  // Erreur écrite par l'app ou renvoyée par le serveur : son texte peut citer un joueur, seul son code est gardé.
  const bugMsg = e => {
    if (!e || typeof e !== 'object') return 'Erreur sans détail';
    const n = String(e.name || ''), c = typeof e.code === 'string' && /^[a-z][a-z_]{1,23}$/.test(e.code) ? ' (' + e.code + ')' : '';
    return BUG_NATIVE.test(n) ? n + ' : ' + (bugWords(e.message) || 'sans détail') : 'Erreur de l’app' + c;
  };
  // Endroit : premier fichier du site dans la pile, sans adresse ni paramètre (« app.js:3:12345 »). '' : pas notre code.
  const bugPlace = (stack, file, line, col, origin) => {
    const re = /((?:https?|capacitor):\/\/[^\s()@]+?\.js)(?:\?[^\s():]*)?:(\d+):(\d+)/g, t = String(stack || '') + (file ? '\n' + file + ':' + (line || 0) + ':' + (col || 0) : '');
    let m;
    while ((m = re.exec(t))) if (m[1].indexOf(origin + '/') === 0) return m[1].slice(origin.length + 1).slice(-60) + ':' + m[2] + ':' + m[3];
    return '';
  };
  // Bruit connu : réseau coupé, lecture du son refusée, demande annulée, avertissement sans effet du navigateur.
  const bugNoise = (n, m) => /^(AbortError|NotAllowedError|NetworkError|TimeoutError)$/.test(n || '') || /ResizeObserver loop|Load failed|Failed to fetch|NetworkError|network connection|Importing a module script failed|Script error|cancelled|annulé/i.test(m || '');
  // Famille d'appareil seulement : « iPhone · iOS 26 · Safari ». Jamais le nom de navigateur entier (il distingue trop).
  const bugDevice = (ua, touch) => {
    const g = re => (re.exec(ua) || [])[1], ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1), ios = ipad || /iPhone|iPod/.test(ua), and = /Android/.test(ua);
    // iOS 26 : Safari annonce toujours « OS 18 » ; sa propre version (« Version/26 ») est la bonne.
    const os = ios ? (ipad ? 'iPad' : 'iPhone') + ' · iOS ' + (g(/Version\/(\d+)/) || g(/OS (\d+)_/) || '') : and ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : 'Autre';
    const nav = /DropicardsApp\//.test(ua) ? 'app' : /Instagram/.test(ua) ? 'Instagram' : /musical_ly|Bytedance|TikTok/i.test(ua) ? 'TikTok' : /FBA[NV]/.test(ua) ? 'Facebook' : /CriOS/.test(ua) ? 'Chrome' : /FxiOS|Firefox/.test(ua) ? 'Firefox' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Edg/.test(ua) ? 'Edge'
      : g(/Chrome\/(\d+)/) ? 'Chrome ' + g(/Chrome\/(\d+)/) : /Safari/.test(ua) ? 'Safari' : 'navigateur';
    return (os.trim() + ' · ' + nav).slice(0, 60);
  };
