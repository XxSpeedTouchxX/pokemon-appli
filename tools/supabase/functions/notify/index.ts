// Fonction « notify » du serveur Supabase de Dropicards (2026-11-07, demande du porteur ; guide docs/30).
// Elle tourne dans le service « Edge Functions » de Supabase (Coolify), à l'adresse
//   https://api.dropicards.fr/functions/v1/notify/shop
// POST /notify/shop (joueur connecté) : envoie à l'adresse de Dropicards un e-mail avec les achats du PK shop pas encore
// signalés (tickets Bronze, Argent, Or et achats directs), lus dans la base (012_shop_notices.sql) ; l'app l'appelle
// juste après chaque achat. Un achat n'est signalé qu'une fois ; un envoi raté repart au prochain appel. Elle ne fait
// confiance qu'à la base : l'app ne fait que la réveiller.
// Depuis le 2026-11-25 (porteur) : chaque ACHAT DIRECT (booster, item rare, ETB) vaut aussi au JOUEUR un e-mail de
// félicitations, à l'adresse de son compte : le lot avec son visuel, et une fiche à renvoyer à Dropicards (nom, prénom,
// adresse, code postal, ville, adresse e-mail, téléphone) ; « Répondre » écrit à NOTIFY_TO. Liste lue dans la base
// (043_mail_joueur_lot.sql) : un e-mail par achat, jamais pour un ticket ; sans 043, seul l'e-mail à Dropicards part.
// Variables (Coolify, service des fonctions) — jamais dans le dépôt ni dans l'app :
//   BREVO_API_KEY   clé d'API Brevo (xkeysib-…), créée dans Brevo › SMTP et API › Clés API
//   NOTIFY_TO       adresse qui reçoit les achats (contact@dropicards.fr par défaut)
//   NOTIFY_FROM     expéditeur vérifié dans Brevo (noreply@dropicards.fr par défaut)
// POST /notify/signup-attempt (2026-12-20, 056) : e-mail de sécurité au titulaire d'une adresse déjà inscrite quand
// quelqu'un essaie d'y créer un compte (au plus un par 24 h, 5 par heure pour une connexion ; la base décide).
// POST /notify/trial (2026-12-28, 061) : e-mail 2 jours avant la fin de l'essai gratuit du DropiPass (appelée par la base
// toutes les heures ; chaque essai n'est prévenu qu'une fois, c'est la base qui décide).
// POST /notify/bugs (2027-01-02, 078) : chaque matin, les bugs de la veille à NOTIFY_TO, sans donnée sur les joueurs.
// POST /notify/giveaway (2026-12-31, 072) : « Tu as gagné » et « Ton lot est parti » au gagnant du giveaway du PK shop
// (appelée par l'app de l'admin et par la base tous les quarts d'heure ; la base décide, un seul e-mail de chaque).
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY : déjà fournis par Supabase au service.
// Testée sous Node (tools/supabase/functions/notify/test.mjs) avec un faux Brevo et la base locale.

const BREVO = 'https://api.brevo.com/v3/smtp/email';
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const fail = (status, msg) => json(status, { error: msg });
const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const when = iso => {
  if (!iso) return '';
  try { return new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }); } catch (e) { return String(iso); }
};
const NAMES = { 'ticket-bronze': 'Ticket Bronze', 'ticket-argent': 'Ticket Argent', 'ticket-or': 'Ticket Or', 'achat-booster': 'Booster de la série du moment', 'achat-rare': 'Item semi-rare', 'achat-etb-30': 'Item rare' };
const nameOf = p => NAMES[p.item] || p.label || p.item;

// Une ligne par achat : ce qu'il faut pour ajouter un ticket au tirage, ou préparer un envoi.
export function describe(p) {
  const who = (p.pseudo ? p.pseudo + ' · ' : '') + (p.email || 'adresse inconnue');
  const lines = p.kind === 'ticket' || /^ticket-/.test(p.item)
    ? [['Achat', nameOf(p) + ' (' + Number(p.cost_pk || 0).toLocaleString('fr-FR') + ' PK)'], ['Joueur', who], ['Tirage', when(p.draw_at)],
      ...(p.choice ? [['Carte choisie', String(p.choice)]] : []),
      ['Tickets de ce joueur pour ce tirage', String(p.count || 1)], ['Acheté le', when(p.bought_at)], ['Compte', p.user_id], ['Référence', p.id]]
    : [['Achat direct', nameOf(p) + (p.choice ? ' : ' + p.choice : '') + ' (' + Number(p.cost_pk || 0).toLocaleString('fr-FR') + ' PK)'], ['Joueur', who],
      ['À faire', 'recevoir son adresse de livraison (le joueur reçoit un e-mail de félicitations avec une fiche à renvoyer ici, référence ' + refOf(p) + ') et vérifier son identité'],
      ['Acheté le', when(p.bought_at)], ['Compte', p.user_id], ['Référence', p.id]];
  return lines;
}

// ——— E-mail de félicitations au joueur (043, 2026-11-25) ———
const SITE = 'https://dropicards.fr';
// Lots tels que le joueur les voit. À changer avec la série du moment, comme l'app (SHOP_BOOSTER_SERIES et SHOP_SERIES
// dans tools/web/pkshop.js). Visuels en PNG (lus par tous les logiciels d'e-mail), publiés sur dropicards.fr/email/lots/.
const LOTS = {
  'achat-booster': { name: 'Booster Pokémon Règne Delta', short: 'ton booster Règne Delta', line: 'Booster de la série du moment, avec Méga-Rayquaza', img: 'booster-regne-delta.png', w: 88, h: 160 },
  'achat-rare': { name: 'Item semi-rare', short: 'ton item semi-rare', line: 'De la série 30ᵉ anniversaire', img: 'item-rare-30-ans.png', w: 240, h: 135 },
  'achat-etb-30': { name: 'Item rare', short: 'ton item rare', line: 'Coffret Dresseur d’élite Règne Delta', img: 'etb-regne-delta.png', w: 240, h: 135 }
};
// Référence courte, la même dans l'e-mail du joueur et dans celui de Dropicards (DC- et les 8 premiers caractères).
export const refOf = p => 'DC-' + String(p.id || '').replace(/-/g, '').slice(0, 8).toUpperCase();
const FIELDS = ['Nom', 'Prénom', 'Adresse', 'Code postal', 'Ville', 'Adresse e-mail', 'Numéro de téléphone'];
const pk = n => Number(n || 0).toLocaleString('fr-FR').replace(/\s/g, '\u00a0');

export function buildPlayerMail(p, contact = 'contact@dropicards.fr') {
  const lot = LOTS[p.item] || { name: p.label || 'Ton lot', short: 'ton lot', line: '' };
  const who = p.pseudo || 'dresseur', ref = refOf(p), cost = Number(p.cost_pk) > 0 ? p.cost_pk : p.price_pk;
  const subject = 'Félicitations ' + who + ' ! ' + lot.short.charAt(0).toUpperCase() + lot.short.slice(1) + ' t’attend 🎉';
  const mailBody = 'Bonjour Dropicards,\r\n\r\nVoici mes coordonnées pour recevoir mon lot : ' + lot.name + (p.choice ? ' (' + p.choice + ')' : '') + ', référence ' + ref + '.\r\n\r\n'
    + FIELDS.map(f => f + ' : ').join('\r\n') + '\r\n\r\nMerci et à bientôt !\r\n' + (p.pseudo || '');
  const mailto = 'mailto:' + contact + '?subject=' + encodeURIComponent('Mes coordonnées pour mon lot ' + ref) + '&body=' + encodeURIComponent(mailBody);
  const F = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  const P = (t, s = '') => '<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#3A4560;' + s + '">' + t + '</p>';
  const step = (n, t) => '<tr><td width="38" valign="top" style="padding:0 10px 12px 0;"><span style="display:inline-block;width:28px;height:28px;line-height:28px;border-radius:14px;background:#FFD60A;border:2px solid #0B1120;text-align:center;font-size:14px;font-weight:800;color:#0B1120;">' + n + '</span></td>'
    + '<td valign="top" style="padding:4px 0 12px;font-size:15px;line-height:1.45;color:#0B1120;">' + t + '</td></tr>';
  const field = f => '<tr><td width="42%" style="padding:9px 8px 9px 0;font-size:14px;font-weight:700;color:#0B1120;white-space:nowrap;">' + esc(f) + '&nbsp;:</td>'
    + '<td style="padding:9px 0;border-bottom:1.5px dashed #C9BE96;">&nbsp;</td></tr>';
  const html = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(subject) + '</title></head>'
    + '<body style="margin:0;padding:0;background:#F4F1E6;">'
    + '<span style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F4F1E6;">Envoie-nous ton adresse en répondant à cet e-mail : on s’occupe du reste et ton lot part chez toi.</span>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F1E6;"><tr><td align="center" style="padding:24px 12px;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #E6DFC8;">'
    + '<tr><td align="center" style="background:#FFD60A;padding:22px 16px;"><img src="' + SITE + '/img/brand/dropicards-header.png" width="240" alt="Dropicards" style="display:block;width:240px;max-width:80%;height:auto;border:0;"></td></tr>'
    + '<tr><td style="padding:28px 26px 6px;font-family:' + F + ';color:#0B1120;">'
    + '<h1 style="margin:0 0 12px;font-size:24px;line-height:1.3;">Félicitations ' + esc(who) + '&nbsp;! 🎉</h1>'
    + P('Grâce à tes PK, tu viens d’obtenir ce lot au <b>PK shop</b> de Dropicards. Bravo, c’est bien mérité&nbsp;!')
    // Le lot, mis en avant.
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;background:#FFF7D1;border:2px solid #FFD60A;border-radius:16px;"><tr><td align="center" style="padding:20px 16px 18px;font-family:' + F + ';">'
    + (lot.img ? '<img src="' + SITE + '/email/lots/' + lot.img + '" width="' + lot.w + '" height="' + lot.h + '" alt="' + esc(lot.name) + '" style="display:block;margin:0 auto 14px;width:' + lot.w + 'px;height:' + lot.h + 'px;border:0;">' : '')
    + '<div style="font-size:19px;font-weight:800;line-height:1.3;color:#0B1120;">' + esc(lot.name) + '</div>'
    + (lot.line ? '<div style="margin-top:4px;font-size:14px;color:#5A6B8C;">' + esc(lot.line) + '</div>' : '')
    + (p.choice ? '<div style="margin-top:8px;font-size:15px;color:#0B1120;">Ton choix&nbsp;: <b>' + esc(p.choice) + '</b></div>' : '')
    + '<div style="margin-top:12px;"><span style="display:inline-block;padding:6px 14px;background:#0B1120;color:#FFD84D;border-radius:999px;font-size:14px;font-weight:800;">Obtenu avec ' + esc(pk(cost)) + ' PK</span></div>'
    + '<div style="margin-top:10px;font-size:13px;line-height:1.5;color:#5A6B8C;">' + esc(when(p.bought_at)) + '<br>Référence&nbsp;: <b style="color:#0B1120;">' + ref + '</b></div>'
    + '</td></tr></table>'
    // Ce qu'il reste à faire.
    + '<h2 style="margin:0 0 10px;font-size:19px;line-height:1.3;">Plus qu’une étape pour le recevoir 📦</h2>'
    + P('Pour qu’on puisse te l’envoyer chez toi, il nous manque juste tes coordonnées. C’est rapide&nbsp;:')
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px;font-family:' + F + ';">'
    + step(1, 'Touche le bouton <b>« Envoyer mes coordonnées »</b> ou <b>réponds simplement à cet e-mail</b>.')
    + step(2, 'Complète la fiche ci-dessous avec tes coordonnées.')
    + step(3, 'Envoie-la à <b>' + esc(contact) + '</b>&nbsp;: on prépare ton colis et on te prévient dès qu’il part.')
    + '</table>'
    // La fiche à remplir.
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border:2px dashed #0B1120;border-radius:14px;"><tr><td style="padding:16px 18px 10px;font-family:' + F + ';">'
    + '<div style="margin:0 0 6px;font-size:16px;font-weight:800;color:#0B1120;">📝 Mes coordonnées pour recevoir mon lot</div>'
    + '<div style="margin:0 0 6px;font-size:13px;color:#5A6B8C;">Lot&nbsp;: ' + esc(lot.name) + (p.choice ? ' (' + esc(p.choice) + ')' : '') + ' · Référence&nbsp;: ' + ref + '</div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + FIELDS.map(field).join('') + '</table>'
    + '</td></tr></table>'
    + '<p style="margin:0 0 10px;text-align:center;"><a href="' + esc(mailto) + '" style="display:inline-block;padding:14px 24px;background:#FFD60A;color:#0B1120;border:2px solid #0B1120;border-radius:12px;font-size:16px;font-weight:800;text-decoration:none;">Envoyer mes coordonnées ✉️</a></p>'
    + '<p style="margin:0 0 22px;text-align:center;font-size:13px;line-height:1.5;color:#6B7590;">Le bouton ne s’ouvre pas&nbsp;? Réponds à cet e-mail, ou écris à <a href="mailto:' + esc(contact) + '" style="color:#0B1120;font-weight:700;">' + esc(contact) + '</a> en recopiant la fiche.</p>'
    // Rassurer.
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;background:#EEF4FF;border-radius:12px;"><tr><td style="padding:12px 14px;font-family:' + F + ';font-size:13px;line-height:1.5;color:#3A4560;">'
    + '🔒 Tes coordonnées servent uniquement à t’envoyer ton lot. Dropicards ne te demandera jamais ton mot de passe ni tes coordonnées bancaires.</td></tr></table>'
    + P('À très vite sur Dropicards,<br><b style="color:#0B1120;">L’équipe Dropicards</b>', 'margin-bottom:6px;')
    + '</td></tr>'
    + '<tr><td style="padding:12px 26px 26px;font-family:' + F + ';font-size:12px;line-height:1.5;color:#6B7590;">'
    + 'Tu reçois cet e-mail parce que tu as obtenu un lot au PK shop avec ton compte Dropicards (' + esc(p.email || '') + ').<br>'
    + 'Dropicards est une application indépendante, non affiliée à Nintendo, GAME FREAK ou The Pokémon Company.'
    + '</td></tr></table></td></tr></table></body></html>';
  const text = 'Félicitations ' + who + ' ! 🎉\n\n'
    + 'Grâce à tes PK, tu viens d’obtenir ce lot au PK shop de Dropicards. Bravo, c’est bien mérité !\n\n'
    + 'Ton lot : ' + lot.name + (p.choice ? ' (' + p.choice + ')' : '') + '\n' + (lot.line ? lot.line + '\n' : '')
    + 'Obtenu avec ' + pk(cost) + ' PK, ' + when(p.bought_at) + '\nRéférence : ' + ref + '\n\n'
    + 'Plus qu’une étape pour le recevoir :\n'
    + '1. Réponds à cet e-mail (ou écris à ' + contact + ').\n2. Complète la fiche ci-dessous avec tes coordonnées.\n'
    + '3. Envoie-la : on prépare ton colis et on te prévient dès qu’il part.\n\n'
    + 'Mes coordonnées pour recevoir mon lot (référence ' + ref + ')\n' + FIELDS.map(f => f + ' : ').join('\n') + '\n\n'
    + 'Tes coordonnées servent uniquement à t’envoyer ton lot. Dropicards ne te demandera jamais ton mot de passe ni tes coordonnées bancaires.\n\n'
    + 'À très vite sur Dropicards,\nL’équipe Dropicards\n\n'
    + 'Dropicards est une application indépendante, non affiliée à Nintendo, GAME FREAK ou The Pokémon Company.';
  return { subject, html, text };
}
export function buildMail(list) {
  const first = list[0];
  const subject = list.length === 1
    ? '[Dropicards] ' + (/^ticket-/.test(first.item) ? 'Nouveau ' : 'Achat direct : ') + nameOf(first) + (first.choice ? ' (' + first.choice + ')' : '') + ' · ' + (first.pseudo || first.email || 'joueur')
    : '[Dropicards] ' + list.length + ' nouveaux achats au PK shop';
  const blocks = list.map(p => describe(p));
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#0B1120">'
    + '<p>' + (list.length === 1 ? 'Nouvel achat au PK shop :' : list.length + ' nouveaux achats au PK shop :') + '</p>'
    + blocks.map(b => '<table style="border-collapse:collapse;margin:0 0 16px;min-width:320px">' + b.map(([k, v]) =>
      '<tr><td style="padding:4px 12px 4px 0;color:#5A6B8C;vertical-align:top">' + esc(k) + '</td><td style="padding:4px 0;font-weight:bold">' + esc(v) + '</td></tr>').join('') + '</table>').join('')
    + '<p style="color:#5A6B8C;font-size:12px">E-mail automatique de l’app Dropicards. La liste complète d’un tirage reste disponible dans la base (fonction draw_entries).</p></div>';
  const text = blocks.map(b => b.map(([k, v]) => k + ' : ' + v).join('\n')).join('\n\n');
  return { subject, html, text };
}

// ——— E-mail de sécurité (056, 2026-12-20) : quelqu'un a essayé de créer un compte avec une adresse déjà inscrite ———
export function buildSecurityMail(p) {
  const who = p.pseudo || 'dresseur';
  const subject = 'Dropicards : quelqu’un a essayé de créer un compte avec ton adresse';
  const btn = (href, label) => '<a href="' + href + '" style="display:inline-block;margin:0 8px 8px 0;padding:12px 18px;background:#FFD60A;color:#0B1120;border:2px solid #0B1120;border-radius:12px;font-size:15px;font-weight:700;text-decoration:none;">' + label + '</a>';
  const html = '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#0B1120;max-width:560px">'
    + '<p style="margin:0 0 14px;">Bonjour ' + esc(who) + ',</p>'
    + '<p style="margin:0 0 14px;">Quelqu’un vient d’essayer de <b>créer un compte Dropicards</b> avec ton adresse e-mail. Ton compte existe déjà : aucun nouveau compte n’a été créé et rien n’a changé.</p>'
    + '<p style="margin:0 0 8px;"><b>C’était toi ?</b> Connecte-toi simplement. Mot de passe oublié ? Choisis-en un nouveau depuis la page de connexion de l’app.</p>'
    + '<p style="margin:0 0 16px;">' + btn(SITE + '/?connexion=1', 'Me connecter') + '</p>'
    + '<p style="margin:0 0 14px;"><b>Ce n’était pas toi ?</b> Tu n’as rien à faire : ton compte reste protégé par ton mot de passe. Si tu as un doute, change-le.</p>'
    + '<p style="margin:0;color:#5A6B8C;font-size:12px">E-mail de sécurité automatique, envoyé au plus une fois par jour. Dropicards ne te demandera jamais ton mot de passe par e-mail. Dropicards est une application indépendante, non affiliée à Nintendo, GAME FREAK ou The Pokémon Company.</p></div>';
  const text = 'Bonjour ' + who + ',\n\nQuelqu’un vient d’essayer de créer un compte Dropicards avec ton adresse e-mail. Ton compte existe déjà : aucun nouveau compte n’a été créé et rien n’a changé.\n\n'
    + 'C’était toi ? Connecte-toi simplement : ' + SITE + '/?connexion=1 (mot de passe oublié ? choisis-en un nouveau depuis la page de connexion).\n\n'
    + 'Ce n’était pas toi ? Tu n’as rien à faire : ton compte reste protégé par ton mot de passe. Si tu as un doute, change-le.\n\n'
    + 'E-mail de sécurité automatique, envoyé au plus une fois par jour. Dropicards ne te demandera jamais ton mot de passe par e-mail.';
  return { subject, html, text };
}

// ——— Fin de l'essai gratuit du DropiPass (061, 2026-12-28) : 2 jours avant le premier paiement ———
const TRIAL_PER = { month: 'par mois', quarter: 'tous les 3 mois', semester: 'tous les 6 mois', year: 'par an' };
const day = (t, o = {}) => new Date(t).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', ...o });
const APPLE_SUBS = 'https://apps.apple.com/account/subscriptions';
const GOOGLE_SUBS = 'https://play.google.com/store/account/subscriptions?package=fr.dropicards.app';
export function buildTrialMail(p) {
  // Essai pris dans l'app Android (071) : Google Play à la place d'Apple.
  const g = p.store === 'google', store = g ? 'Google' : 'Apple', subs = g ? GOOGLE_SUBS : APPLE_SUBS;
  const where = g ? 'Sur ton téléphone, ouvre le Play Store, touche ta photo, puis Paiements et abonnements, Abonnements.' : 'Sur ton iPhone, ouvre Réglages, touche ton nom, puis Abonnements.';
  const who = p.pseudo || 'dresseur', end = Date.parse(p.ends_at), date = day(end, { weekday: 'long' });
  const price = Number(p.cents) > 0 && p.cur ? new Intl.NumberFormat('fr-FR', { style: 'currency', currency: String(p.cur).toUpperCase() }).format(Number(p.cents) / 100) + ' ' + (TRIAL_PER[p.plan] || '') : '';
  // 24 h avant la fin (règle d'Apple), avec une heure de marge.
  const last = new Date(end - 25 * 3600000), stop = day(last, { weekday: 'long' }) + ' à ' + last.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).replace(':', ' h ');
  const subject = 'Ton essai gratuit se termine ' + date;
  const pay = price ? 'Le premier paiement sera de ' + price + ', sur ton compte ' + store + '.' : 'Le premier paiement se fera ce jour-là sur ton compte ' + store + '. Le prix est affiché dans tes abonnements ' + store + '.';
  const html = '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.55;color:#0B1120;max-width:560px">'
    + '<p style="margin:0 0 14px;">Bonjour ' + esc(who) + ',</p>'
    + '<p style="margin:0 0 14px;">Ton essai gratuit du DropiPass se termine <b>' + esc(date) + '</b>. ' + esc(pay) + '</p>'
    + '<p style="margin:0 0 6px;"><b>Tu veux continuer ?</b> Tu n’as rien à faire. Tu recevras aussi 30 jours de PK doublés au premier paiement.</p>'
    + '<p style="margin:0 0 16px;"><b>Tu préfères arrêter ?</b> Fais-le avant ' + esc(stop) + ' et tu ne paieras rien. Tu gardes tes avantages jusqu’à la fin de l’essai.</p>'
    + '<p style="margin:0 0 18px;"><a href="' + subs + '" style="display:inline-block;padding:13px 20px;background:#FFD60A;color:#0B1120;border:2px solid #0B1120;border-radius:12px;font-size:16px;font-weight:700;text-decoration:none;">Gérer mon abonnement</a></p>'
    + '<p style="margin:0 0 14px;font-size:14px;">Le bouton ne marche pas ? ' + where + '</p>'
    + '<p style="margin:0;color:#5A6B8C;font-size:12px">E-mail envoyé une seule fois, parce que tu as commencé un essai gratuit. Une question ? Réponds à cet e-mail. Dropicards est une application indépendante, non affiliée à Nintendo, GAME FREAK ou The Pokémon Company.</p></div>';
  const text = 'Bonjour ' + who + ',\n\nTon essai gratuit du DropiPass se termine ' + date + '. ' + pay + '\n\n'
    + 'Tu veux continuer ? Tu n’as rien à faire. Tu recevras aussi 30 jours de PK doublés au premier paiement.\n\n'
    + 'Tu préfères arrêter ? Fais-le avant ' + stop + ' et tu ne paieras rien. Tu gardes tes avantages jusqu’à la fin de l’essai.\n\n'
    + 'Gérer mon abonnement : ' + subs + '\n' + (g ? where : 'Ou sur ton iPhone : Réglages, ton nom, puis Abonnements.') + '\n\n'
    + 'E-mail envoyé une seule fois, parce que tu as commencé un essai gratuit. Une question ? Réponds à cet e-mail.';
  return { subject, html, text };
}

// ——— E-mails du giveaway (072, 2026-12-31) : le gagnant est annoncé, puis son lot est parti ———
export function buildGiveawayMail(p) {
  const who = p.pseudo || 'dresseur', lot = p.lot || 'ton lot', ship = p.kind === 'ship', end = Date.parse(p.deadline);
  const d = new Date(end), last = end ? d.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }) + ' à ' + d.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).replace(':', ' h ') : '';
  const url = SITE + '/?app=1&start=pkshop';
  const subject = ship ? 'Ton lot est parti : ' + lot : 'Tu as gagné le giveaway Dropicards : ' + lot;
  const lines = ship ? ['Ton lot du giveaway, ' + lot + ', est parti. Il arrive à l’adresse que tu nous as donnée.', 'Un souci à la réception ? Réponds à cet e-mail.']
    : ['Bravo, tu as été tiré au sort : ' + lot + ' est pour toi !', 'Donne ton adresse dans l’app, dans le PK shop' + (last ? ', avant le ' + last : '') + '. Tu as 5 jours : ensuite, un autre gagnant sera tiré au sort.', 'L’envoi est offert. Dropicards ne te demandera jamais de paiement ni ton mot de passe.'];
  const html = '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.55;color:#0B1120;max-width:560px"><p style="margin:0 0 14px;">Bonjour ' + esc(who) + ',</p>'
    + lines.map(l => '<p style="margin:0 0 14px;">' + esc(l) + '</p>').join('')
    + (ship ? '' : '<p style="margin:0 0 18px;"><a href="' + url + '" style="display:inline-block;padding:13px 20px;background:#FFD60A;color:#0B1120;border:2px solid #0B1120;border-radius:12px;font-size:16px;font-weight:700;text-decoration:none;">Donner mon adresse</a></p>')
    + '<p style="margin:0;color:#5A6B8C;font-size:12px">E-mail envoyé parce que tu as participé au giveaway du PK shop. Dropicards est une application indépendante, non affiliée à Nintendo, GAME FREAK ou The Pokémon Company.</p></div>';
  return { subject, html, text: 'Bonjour ' + who + ',\n\n' + lines.join('\n\n') + (ship ? '' : '\n\nDonner mon adresse : ' + url) + '\n\nDropicards' };
}

// ——— Bugs de la veille (078, 2027-01-02) : e-mail du matin à NOTIFY_TO, sans aucune donnée sur les joueurs ———
const BUG_KIND = { js: 'Erreur', promesse: 'Réponse non gérée', affichage: 'Page mal affichée', demarrage: 'App qui ne démarre pas' };
export function buildBugMail(p) {
  const all = Array.isArray(p.bugs) ? p.bugs : [], list = all.slice(0, 20), n = all.length, opens = all.reduce((t, b) => t + (Number(b.opens) || 0), 0), fresh = all.filter(b => b.fresh).length;
  const day = new Date(p.day + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
  const pl = (k, one, many) => k + ' ' + (k > 1 ? many : one), join = a => (a || []).join(', ');
  const subject = 'Bugs Dropicards, ' + day + ' : ' + pl(n, 'bug', 'bugs') + (fresh ? ', dont ' + pl(fresh, 'nouveau', 'nouveaux') : '');
  const head = pl(n, 'bug', 'bugs') + ' ' + day + ', sur ' + pl(opens, 'ouverture', 'ouvertures') + ' de l’app.';
  const foot = 'Pour faire corriger un bug, transfère ou copie cet e-mail à Claude. La liste complète est dans le mode Admin, rubrique « Bugs repérés ». Ce rapport ne contient aucune information sur les joueurs.';
  const rows = list.map(b => ({ t: (b.fresh ? 'NOUVEAU · ' : '') + (BUG_KIND[b.k] || 'Erreur') + ' · page : ' + join(b.pages), m: String(b.m || ''), l: pl(Number(b.opens) || 0, 'ouverture touchée', 'ouvertures touchées') + ', ' + (Number(b.hits) || 0) + ' fois. ' + join(b.devices), w: 'version ' + b.v + (b.w ? ', ' + b.w : '') }));
  const html = '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#0B1120;max-width:600px"><p style="margin:0 0 16px;"><b>' + esc(head) + '</b></p>'
    + rows.map(r => '<div style="margin:0 0 14px;padding:12px 14px;border:1px solid #D9DFEA;border-radius:10px;"><b>' + esc(r.t) + '</b><div style="margin:6px 0;font-family:monospace;font-size:13px;word-break:break-word;">' + esc(r.m) + '</div><div>' + esc(r.l) + '</div><div style="color:#5A6B8C;font-size:12px;word-break:break-all;">' + esc(r.w) + '</div></div>').join('')
    + (n > list.length ? '<p>Et ' + pl(n - list.length, 'autre', 'autres') + '.</p>' : '') + '<p style="margin:0;color:#5A6B8C;font-size:13px">' + esc(foot) + '</p></div>';
  const text = [head, ''].concat(rows.map(r => [r.t, r.m, r.l, r.w, ''].join('\n')), n > list.length ? ['Et ' + pl(n - list.length, 'autre', 'autres') + '.', ''] : [], foot).join('\n');
  return { subject, html, text };
}

export function makeHandler(env, fetchImpl = fetch) {
  const E = k => (env(k) || '').trim();
  const SB = E('SUPABASE_URL').replace(/\/+$/, '');
  // optional : une fonction absente de la base (script pas encore installé, réponse 404) renvoie null au lieu d'une erreur.
  async function rpc(name, args, optional = false) {
    const k = E('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetchImpl(SB + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    const txt = await res.text();
    if (optional && res.status === 404) { console.error('rpc', name, 'absente : installe 043_mail_joueur_lot.sql'); return null; }
    if (!res.ok) { console.error('rpc', name, res.status, txt); throw Object.assign(new Error('Base de données indisponible.'), { status: 500 }); }
    return txt ? JSON.parse(txt) : null;
  }
  async function userOf(req) {
    const auth = req.headers.get('authorization') || '';
    if (!/^Bearer\s+\S+$/.test(auth)) return null;
    const res = await fetchImpl(SB + '/auth/v1/user', { headers: { apikey: E('SUPABASE_ANON_KEY'), Authorization: auth } });
    if (!res.ok) return null;
    const u = await res.json().catch(() => null);
    return u && u.id ? u : null;
  }
  async function shop(req) {
    const u = await userOf(req);
    if (!u) return fail(401, 'Connecte-toi à ton compte Dropicards.');
    const key = E('BREVO_API_KEY');
    if (!key) return fail(503, 'L’envoi des e-mails n’est pas encore configuré sur le serveur.');
    const contact = E('NOTIFY_TO') || 'contact@dropicards.fr', sender = { name: 'Dropicards', email: E('NOTIFY_FROM') || 'noreply@dropicards.fr' };
    const brevo = async body => {
      const res = await fetchImpl(BREVO, { method: 'POST', headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) console.error('Brevo', res.status, await res.text().catch(() => ''));
      return res.ok;
    };
    let failed = false, n = 0, players = 0;
    // 1. E-mail à Dropicards : tous les achats pas encore signalés (012).
    const list = await rpc('shop_pending', { lim: 20 }) || [];
    if (list.length) {
      const m = buildMail(list);
      if (await brevo({ sender, to: [{ email: contact }], subject: m.subject, htmlContent: m.html, textContent: m.text, tags: ['pk-shop'] }))
        n = await rpc('shop_mark_sent', { ids: list.map(p => p.id) });
      else failed = true;
    }
    // 2. E-mail de félicitations à chaque joueur qui vient de faire un achat direct (043) ; « Répondre » écrit à Dropicards.
    const mine = await rpc('shop_player_pending', { lim: 20 }, true) || [];
    const done = [];
    for (const p of mine) {
      const m = buildPlayerMail(p, contact);
      if (await brevo({ sender, to: [{ email: p.email }], replyTo: { email: contact, name: 'Dropicards' }, subject: m.subject, htmlContent: m.html, textContent: m.text, tags: ['pk-shop-joueur'] })) done.push(p.id);
      else failed = true;
    }
    if (done.length) players = await rpc('shop_player_mark_sent', { ids: done });
    if (failed) return fail(502, 'E-mail non envoyé : il repartira au prochain achat.');
    return json(200, { sent: list.length, marked: n, players });
  }
  // POST /notify/signup-attempt { email } (sans compte : l'inscription vient d'échouer, adresse déjà inscrite). Réponse
  // toujours { ok: true } : elle ne dit jamais si l'adresse existe. La base (056) décide s'il faut prévenir le titulaire.
  async function signupAttempt(req) {
    const b = await req.json().catch(() => ({}));
    const email = String((b && b.email) || '').trim().toLowerCase().slice(0, 254);
    const key = E('BREVO_API_KEY');
    if (!key || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json(200, { ok: true });
    const ip = String(req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || '').split(',')[0].trim();
    const d = await rpc('signup_attempt_due', { p_email: email, p_ip: ip || null }, true);
    if (!d || !d.due || !d.email) return json(200, { ok: true });
    const m = buildSecurityMail(d);
    const res = await fetchImpl(BREVO, { method: 'POST', headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'Dropicards', email: E('NOTIFY_FROM') || 'noreply@dropicards.fr' }, to: [{ email: d.email }], subject: m.subject, htmlContent: m.html, textContent: m.text, tags: ['securite-inscription'] }) });
    if (!res.ok) console.error('Brevo', res.status, await res.text().catch(() => ''));
    return json(200, { ok: true });
  }
  // POST /notify/trial : appelable par tous sans risque (la base ne donne que les essais à prévenir, une seule fois).
  async function trial() {
    const key = E('BREVO_API_KEY');
    if (!key) return fail(503, 'BREVO_API_KEY pas réglée');
    const list = (await rpc('trial_reminders_claim', { lim: 20 }, true)) || [];
    const failed = [];
    for (const p of list) {
      const m = buildTrialMail(p);
      const res = await fetchImpl(BREVO, { method: 'POST', headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ sender: { name: 'Dropicards', email: E('NOTIFY_FROM') || 'noreply@dropicards.fr' }, to: [{ email: p.email }], replyTo: { email: E('NOTIFY_TO') || 'contact@dropicards.fr', name: 'Dropicards' },
          subject: m.subject, htmlContent: m.html, textContent: m.text, tags: ['essai-rappel'] }) }).catch(() => null);
      if (!res || !res.ok) { failed.push(p.user_id); console.error('Brevo', res ? res.status : 'injoignable'); }
    }
    if (failed.length) await rpc('trial_reminders_release', { ids: failed });
    return json(200, { sent: list.length - failed.length, failed: failed.length });
  }
  // POST /notify/giveaway : comme /notify/trial, sans risque (la base ne donne que le gagnant à prévenir, une fois).
  async function giveaway() {
    const key = E('BREVO_API_KEY');
    if (!key) return fail(503, 'BREVO_API_KEY pas réglée');
    const list = (await rpc('giveaway_mails_claim', { lim: 20 }, true)) || [];
    let failed = 0;
    for (const p of list) {
      const m = buildGiveawayMail(p);
      const res = await fetchImpl(BREVO, { method: 'POST', headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ sender: { name: 'Dropicards', email: E('NOTIFY_FROM') || 'noreply@dropicards.fr' }, to: [{ email: p.email }], replyTo: { email: E('NOTIFY_TO') || 'contact@dropicards.fr', name: 'Dropicards' },
          subject: m.subject, htmlContent: m.html, textContent: m.text, tags: ['giveaway'] }) }).catch(() => null);
      if (!res || !res.ok) { failed++; console.error('Brevo', res ? res.status : 'injoignable'); await rpc('giveaway_mail_release', { gid: p.id, uid: p.user_id, k: p.kind }); }
    }
    return json(200, { sent: list.length - failed, failed });
  }
  // POST /notify/bugs : sans risque non plus (la base ne donne les bugs de la veille qu'une fois, à NOTIFY_TO seulement).
  async function bugs() {
    const key = E('BREVO_API_KEY');
    if (!key) return fail(503, 'BREVO_API_KEY pas réglée');
    const p = await rpc('bug_mail_claim', {}, true);
    if (!p || !p.day) return json(200, { sent: 0 });
    const m = buildBugMail(p), contact = { email: E('NOTIFY_TO') || 'contact@dropicards.fr', name: 'Dropicards' };
    const res = await fetchImpl(BREVO, { method: 'POST', headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'Dropicards', email: E('NOTIFY_FROM') || 'noreply@dropicards.fr' }, to: [contact], subject: m.subject, htmlContent: m.html, textContent: m.text, tags: ['bugs'] }) }).catch(() => null);
    if (!res || !res.ok) { console.error('Brevo', res ? res.status : 'injoignable'); await rpc('bug_mail_release', { d: p.day }); return json(200, { sent: 0, failed: 1 }); }
    return json(200, { sent: 1 });
  }
  return async req => {
    try {
      const path = new URL(req.url).pathname.replace(/\/+$/, '');
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' } });
      if (req.method === 'POST' && /\/notify\/shop$/.test(path)) return await shop(req);
      if (req.method === 'POST' && /\/notify\/signup-attempt$/.test(path)) return await signupAttempt(req);
      if (req.method === 'POST' && /\/notify\/trial$/.test(path)) return await trial();
      if (req.method === 'POST' && /\/notify\/giveaway$/.test(path)) return await giveaway();
      if (req.method === 'POST' && /\/notify\/bugs$/.test(path)) return await bugs();
      return fail(404, 'Chemin inconnu');
    } catch (e) {
      return fail(e && e.status ? e.status : 500, (e && e.message) || 'Erreur du serveur.');
    }
  };
}

if (typeof Deno !== 'undefined') Deno.serve(makeHandler(k => Deno.env.get(k)));
