/* Inscription directe depuis le site : crée le compte Dropicards sur le même serveur que l'app
   (Supabase auto-hébergé, https://api.dropicards.fr), avec les mêmes champs que l'accueil de l'app
   (tools/web/cloud.js et start.js du dépôt pokemon-appli) : e-mail, mot de passe (8 caractères au moins),
   pseudo (2 à 24), tranche d'âge, newsletter. Le compagnon se choisit ensuite dans l'app, à la première connexion.
   La clé « anon » est publique par nature : la sécurité vient des règles de la base. */
(() => {
  const URL_API = 'https://api.dropicards.fr';
  const KEY = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJzdXBhYmFzZSIsImlhdCI6MTc5Mzk1OTI2MCwiZXhwIjo0OTQ5NjMyODYwLCJyb2xlIjoiYW5vbiJ9.MHlBLPLkoVqE9-SnparqMbxnkG7cQpRngeSHC5HmZss';
  const root = document.querySelector('[data-inscription]');
  if (!root) return;
  const f = root.querySelector('form[data-etape="compte"]'), fc = root.querySelector('form[data-etape="code"]');
  const msg = root.querySelector('[data-msg]'), ok = root.querySelector('[data-ok]');
  const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  let email = '';
  const say = (t, bad) => { msg.textContent = t || ''; msg.classList.toggle('is-bad', !!bad); };
  async function api(path, body) {
    const r = await fetch(URL_API + path, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch (e) { /* réponse vide */ }
    if (!r.ok) { const e = new Error((j && (j.msg || j.message || j.error_description)) || 'erreur'); e.code = j && (j.error_code || j.code); e.status = r.status; throw e; }
    return j;
  }
  const busy = (form, on) => form.querySelectorAll('button,input,select').forEach((el) => { el.disabled = on; });
  const done = () => { f.hidden = true; fc.hidden = true; ok.hidden = false; say(''); };
  const age = f.elements.age, news = f.elements.news;
  age.addEventListener('change', () => { const kid = age.value === 'u15'; news.closest('label').hidden = kid; if (kid) news.checked = false; });

  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const el = f.elements, pseudo = el.pseudo.value.trim(), pwd = el.password.value;
    email = el.email.value.trim().toLowerCase();
    if (pseudo.length < 2 || pseudo.length > 24) return say('Choisis un pseudo de dresseur de 2 à 24 caractères.', true);
    if (!MAIL.test(email)) return say('Entre une adresse e-mail valide.', true);
    if (pwd.length < 8) return say('Choisis un mot de passe de 8 caractères au moins.', true);
    if (!age.value) return say('Indique ta tranche d\'âge.', true);
    if (!el.cgu.checked) return say('Accepte les conditions d\'utilisation pour créer ton compte.', true);
    busy(f, true); say('Création de ton compte…');
    try {
      let taken = null;
      try { taken = await api('/rest/v1/rpc/email_taken', { p_email: email }); } catch (e) { /* le serveur ne sait pas répondre : on continue */ }
      if (taken === true) { busy(f, false); return say('Cette adresse a déjà un compte Dropicards : connecte-toi directement dans l\'app.', true); }
      const j = await api('/auth/v1/signup', { email, password: pwd, data: { pseudo, age_range: age.value, news_optin: news.checked && age.value !== 'u15' } });
      const u = j && (j.user || j);
      if (u && Array.isArray(u.identities) && u.identities.length === 0) { busy(f, false); return say('Cette adresse a déjà un compte Dropicards : connecte-toi directement dans l\'app.', true); }
      if (j && j.access_token) return done();
      f.hidden = true; fc.hidden = false; fc.elements.code.focus();
      say('Code envoyé à ' + email + ' (regarde aussi dans les spams ou le courrier indésirable).');
    } catch (e) {
      busy(f, false);
      if (e.code === 'user_already_exists') return say('Cette adresse a déjà un compte Dropicards : connecte-toi directement dans l\'app.', true);
      if (e.code === 'weak_password') return say('Mot de passe trop faible : ajoute des chiffres ou des lettres.', true);
      if (e.status === 429) return say('Trop d\'essais d\'un coup : réessaie dans quelques minutes.', true);
      say('Le serveur ne répond pas pour l\'instant. Réessaie, ou crée ton compte directement dans l\'app.', true);
    }
  });
  fc.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const code = fc.elements.code.value.replace(/\D/g, '');
    if (code.length < 6) return say('Entre le code à 6 chiffres reçu par e-mail.', true);
    busy(fc, true);
    try { await api('/auth/v1/verify', { type: 'signup', email, token: code }); done(); }
    catch (e) { busy(fc, false); say('Code incorrect ou expiré. Vérifie l\'e-mail ou demande un nouveau code.', true); }
  });
  root.querySelector('[data-renvoi]').addEventListener('click', async () => {
    try { await api('/auth/v1/resend', { type: 'signup', email }); say('Nouveau code envoyé à ' + email + '.'); } catch (e) { say('Patiente une minute avant de redemander un code.', true); }
  });
})();
