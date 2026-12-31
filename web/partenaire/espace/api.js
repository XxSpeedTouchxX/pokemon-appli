// Appels au serveur de comptes (api.dropicards.fr) pour /p/ et /partenaire/espace/. La clé « anon » est publique, comme dans l'app.
const PA_API = (() => {
  let url = 'https://api.dropicards.fr';
  const key = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJzdXBhYmFzZSIsImlhdCI6MTc5Mzk1OTI2MCwiZXhwIjo0OTQ5NjMyODYwLCJyb2xlIjoiYW5vbiJ9.MHlBLPLkoVqE9-SnparqMbxnkG7cQpRngeSHC5HmZss';
  // Essais sur l'ordinateur de test seulement.
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) url = sessionStorage.getItem('test-cloud') || 'http://127.0.0.1:9';
  const req = async (path, o) => {
    let r;
    try { r = await fetch(url + path, { method: o.method || 'POST', headers: { apikey: key, 'Content-Type': 'application/json', Authorization: 'Bearer ' + (o.token || key) }, body: o.body ? JSON.stringify(o.body) : undefined, cache: 'no-store', keepalive: !!o.keep }); }
    catch (e) { const n = new Error('Impossible de joindre Dropicards. Vérifie ta connexion, puis réessaie.'); n.code = 'network'; throw n; }
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* réponse vide */ }
    if (!r.ok) { const n = new Error((j && (j.msg || j.message || j.error_description)) || 'Une erreur est survenue. Réessaie dans un instant.'); n.status = r.status; n.code = j && (j.error_code || j.code); throw n; }
    return j;
  };
  return { req: req, anon: (fn, body) => req('/rest/v1/rpc/' + fn, { body: body, keep: fn === 'partner_hit' }) };
})();
