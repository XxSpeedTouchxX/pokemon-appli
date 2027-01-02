// Tests de la fonction « notify » (index.ts) sous Node, sans réseau : un faux Brevo en mémoire, et la vraie base de
// test locale (PostgreSQL avec 001 à 017, et 043 pour l'e-mail du joueur, voir tools/supabase/README.md). Jamais sur le
// vrai serveur ni le vrai Brevo.
//   node tools/supabase/functions/notify/test.mjs        (PGPORT=5499, PGDB=t7, PGHOST=/tmp par défaut)
import { execFileSync } from 'node:child_process';
import { makeHandler, buildMail, buildPlayerMail, buildSecurityMail, buildTrialMail, buildGiveawayMail, buildBugMail, refOf } from './index.ts';

const PORT = process.env.PGPORT || '5499', DB = process.env.PGDB || 't7', HOST = process.env.PGHOST || '/tmp';
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
const sql = (q, role) => execFileSync('runuser', ['-u', 'postgres', '--', 'psql', '-h', HOST, '-p', PORT, '-d', DB, '-tAq', '-v', 'ON_ERROR_STOP=1',
  '-c', (role ? 'set role ' + role + '; ' : '') + q], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const lit = v => v === null || v === undefined ? 'null' : typeof v === 'boolean' || typeof v === 'number' ? String(v) : Array.isArray(v) ? "array[" + v.map(x => "'" + x + "'").join(',') + "]::uuid[]" : "'" + String(v).replace(/'/g, "''") + "'";
const out = t => t === '' ? null : /^[{[]/.test(t) ? JSON.parse(t) : /^\d+$/.test(t) ? Number(t) : t;

// Rien en attente au départ (achats des tests précédents déjà signalés).
sql("select public.shop_mark_sent((select array_agg((e->>'id')::uuid) from jsonb_array_elements(public.shop_pending(50)) e))", 'service_role');
const HAS043 = sql("select to_regprocedure('public.shop_player_pending(integer)') is not null") === 't';
if (HAS043) sql("select public.shop_player_mark_sent((select array_agg((e->>'id')::uuid) from jsonb_array_elements(public.shop_player_pending(50)) e))", 'service_role');
const email = 'notify-' + process.pid + '@test.fr';
const UID = sql("insert into auth.users (email, email_confirmed_at) values (" + lit(email) + ", now() - interval '8 days') returning id");
sql("update public.profiles set pseudo = 'Ondine' where id = " + lit(UID));
const tokens = { 'tok-ok': { id: UID, email: email } };

const B = { mails: [], down: false, no043: false };
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
async function fakeFetch(url, init = {}) {
  const u = new URL(url), h = init.headers || {};
  if (u.hostname === 'api.brevo.com') {
    if (h['api-key'] !== 'xkeysib-faux') return reply(401, { message: 'Key not found' });
    if (B.down) return reply(500, { message: 'down' });
    B.mails.push(JSON.parse(init.body)); return reply(201, { messageId: '<m' + B.mails.length + '>' });
  }
  if (u.pathname === '/auth/v1/user') { const t = String(h.Authorization || '').replace(/^Bearer /, ''); return tokens[t] ? reply(200, tokens[t]) : reply(401, { msg: 'bad jwt' }); }
  if (h.Authorization !== 'Bearer service-key') return reply(401, { msg: 'not service' });
  const rpc = u.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
  if (rpc && /^shop_player_/.test(rpc[1]) && (B.no043 || !HAS043)) return reply(404, { code: 'PGRST202', message: 'Could not find the function' });
  if (rpc) {
    const a = JSON.parse(init.body || '{}');
    try { return new Response(JSON.stringify(out(sql('select public.' + rpc[1] + '(' + Object.keys(a).map(k => k + ' => ' + lit(a[k])).join(', ') + ')::text', 'service_role')))); }
    catch (e) { return reply(400, { message: String(e.stderr || e.message) }); }
  }
  return reply(404, {});
}
const env = { BREVO_API_KEY: 'xkeysib-faux', SUPABASE_URL: 'http://kong:8000', SUPABASE_ANON_KEY: 'anon-key', SUPABASE_SERVICE_ROLE_KEY: 'service-key' };
const handle = makeHandler(k => env[k], fakeFetch);
const call = (tok) => handle(new Request('http://x/notify/shop', { method: 'POST', headers: tok ? { Authorization: 'Bearer ' + tok } : {}, body: '{}' }));

let r = await call(null);
ok('sans connexion : refusé (401)', r.status === 401);
r = await call('tok-ok'); let j = await r.json();
ok('rien à signaler : aucun e-mail', r.status === 200 && j.sent === 0 && B.mails.length === 0);
// Achat d'un ticket Bronze puis d'un ETB (comme buy_item).
sql("insert into public.tickets (user_id, item, cost_pk, draw_at) values (" + lit(UID) + ", 'ticket-bronze', 500, public._game_next_draw('2w', now()))");
r = await call('tok-ok'); j = await r.json();
const m1 = B.mails[0] || {};
ok('ticket Bronze : un e-mail envoyé à contact@dropicards.fr', r.status === 200 && j.sent === 1 && m1.to && m1.to[0].email === 'contact@dropicards.fr' && m1.sender.email === 'noreply@dropicards.fr');
ok('objet : « [Dropicards] Nouveau Ticket Bronze · Ondine »', m1.subject === '[Dropicards] Nouveau Ticket Bronze · Ondine');
ok('contenu : joueur, e-mail, tirage, nombre de tickets', /Ondine · notify-/.test(m1.textContent) && /Tirage : [a-z]+ 1 [a-zéû]+ 20\d\d/.test(m1.textContent) && /Tickets de ce joueur pour ce tirage : 1/.test(m1.textContent));
r = await call('tok-ok'); j = await r.json();
ok('le même achat ne repart pas', j.sent === 0 && B.mails.length === 1);
sql("insert into public.tickets (user_id, item, cost_pk, choice) values (" + lit(UID) + ", 'achat-etb-30', 50000, null)");
B.down = true;
r = await call('tok-ok');
ok('Brevo en panne : erreur 502, achat gardé', r.status === 502 && sql("select jsonb_array_length(public.shop_pending(50))", 'service_role') === '1');
B.down = false;
r = await call('tok-ok'); j = await r.json();
const m2 = B.mails[1] || {};
ok('au prochain appel : l’achat direct part (« Achat direct : Item rare »)', j.sent === 1 && /^\[Dropicards\] Achat direct : Item rare · Ondine$/.test(m2.subject || '') && /adresse de livraison/.test(m2.textContent || ''));
// E-mail de félicitations au joueur (043, 2026-11-25).
const m3 = B.mails[2] || {};
ok('ticket de tirage : jamais d’e-mail au joueur', !B.mails.slice(0, 2).some(m => (m.tags || []).includes('pk-shop-joueur')));
ok('achat direct : e-mail de félicitations au joueur, à l’adresse de son compte', j.players === 1 && m3.to && m3.to[0].email === email && (m3.tags || []).includes('pk-shop-joueur') && m3.sender.email === 'noreply@dropicards.fr');
ok('« Répondre » écrit à contact@dropicards.fr', !!m3.replyTo && m3.replyTo.email === 'contact@dropicards.fr');
ok('objet : « Félicitations Ondine ! Ton item rare t’attend 🎉 »', m3.subject === 'Félicitations Ondine ! Ton item rare t’attend 🎉');
ok('le lot remontré : visuel, nom, PK, référence', /https:\/\/dropicards\.fr\/email\/lots\/etb-regne-delta\.png/.test(m3.htmlContent || '') && /Item rare/.test(m3.htmlContent || '')
  && /Obtenu avec 50 000 PK/.test(m3.htmlContent || '') && /Référence&nbsp;: <b[^>]*>DC-[0-9A-F]{8}<\/b>/.test(m3.htmlContent || ''));
ok('fiche : nom, prénom, adresse, code postal, ville, e-mail, téléphone', ['Nom', 'Prénom', 'Adresse', 'Code postal', 'Ville', 'Adresse e-mail', 'Numéro de téléphone']
  .every(f => (m3.htmlContent || '').includes('>' + f + '&nbsp;:<') && (m3.textContent || '').includes('\n' + f + ' : ')));
ok('bouton « Envoyer mes coordonnées » : e-mail prérempli vers contact@ avec la référence', /href="mailto:contact@dropicards\.fr\?subject=Mes%20coordonn%C3%A9es%20pour%20mon%20lot%20DC-[0-9A-F]{8}&amp;body=[^"]*Code%20postal%20%3A%20/.test(m3.htmlContent || ''));
const ref3 = refOf({ id: sql("select id from public.tickets where user_id = " + lit(UID) + " and item = 'achat-etb-30'") });
ok('même référence dans les deux e-mails (' + ref3 + ')', (m3.textContent || '').includes('Référence : ' + ref3) && (m2.textContent || '').includes('référence ' + ref3));
r = await call('tok-ok'); j = await r.json();
ok('l’e-mail du joueur ne repart pas', j.players === 0 && B.mails.length === 3);
// Sans 043 sur le serveur : l'e-mail à Dropicards part quand même ; une fois 043 installé, le joueur reçoit le sien.
sql("insert into public.tickets (user_id, item, cost_pk) values (" + lit(UID) + ", 'achat-booster', 10000)");
B.no043 = true;
r = await call('tok-ok'); j = await r.json();
ok('043 pas installé : e-mail à Dropicards envoyé, rien de cassé', r.status === 200 && j.sent === 1 && j.players === 0 && B.mails.length === 4);
B.no043 = false;
r = await call('tok-ok'); j = await r.json();
const m5 = B.mails[4] || {};
ok('043 là : le joueur reçoit l’e-mail de son booster', j.sent === 0 && j.players === 1 && m5.subject === 'Félicitations Ondine ! Ton booster Règne Delta t’attend 🎉' && /booster-regne-delta\.png/.test(m5.htmlContent || ''));
// Modèle seul : achat en mode Admin (0 PK), item rare choisi, caractères spéciaux.
const pm = buildPlayerMail({ id: '1234abcd-0000-0000-0000-000000000000', item: 'achat-rare', cost_pk: 0, price_pk: 25000, choice: 'Poster', pseudo: '<b>Sacha</b>', email: 'a@b.fr', bought_at: '2026-11-25T20:04:00Z' });
ok('achat d’admin (0 PK) : prix réel affiché', /Obtenu avec 25 000 PK/.test(pm.html) && /Obtenu avec 25 000 PK/.test(pm.text));
ok('item rare : choix affiché', /Ton choix&nbsp;: <b>Poster<\/b>/.test(pm.html) && /Item semi-rare \(Poster\)/.test(pm.text));
ok('pseudo échappé, référence DC-1234ABCD, date de Paris', /Félicitations &lt;b&gt;Sacha&lt;\/b&gt;/.test(pm.html) && !/<b>Sacha<\/b>/.test(pm.html) && pm.text.includes('DC-1234ABCD') && /mercredi 25 novembre 2026 à 21:04/.test(pm.text));
ok('sans pseudo : « Félicitations dresseur »', /^Félicitations dresseur ! /.test(buildPlayerMail({ id: 'x', item: 'achat-booster', cost_pk: 10000 }).subject));
delete env.BREVO_API_KEY;
r = await call('tok-ok');
ok('clé Brevo absente : 503, rien perdu', r.status === 503);
env.BREVO_API_KEY = 'xkeysib-faux';
ok('plusieurs achats : un seul e-mail récapitulatif', buildMail([{ item: 'ticket-or', cost_pk: 5000, pseudo: 'A', id: '1' }, { item: 'achat-booster', cost_pk: 7500, pseudo: 'B', id: '2' }]).subject === '[Dropicards] 2 nouveaux achats au PK shop');
ok('caractères spéciaux échappés dans l’e-mail', /&lt;b&gt;/.test(buildMail([{ item: 'ticket-or', pseudo: '<b>', id: '1' }]).html));
// E-mail de sécurité (056) : adresse déjà inscrite, inscription tentée.
const HAS056 = sql("select to_regprocedure('public.signup_attempt_due(text,text)') is not null") === 't';
if (HAS056) {
  sql('delete from public.signup_attempt_notices; delete from public.email_checks');
  const att = (mail, ip) => handle(new Request('http://x/notify/signup-attempt', { method: 'POST', headers: { 'x-forwarded-for': ip || '9.9.9.9' }, body: JSON.stringify({ email: mail }) }));
  const n0 = B.mails.length;
  r = await att(email.toUpperCase()); j = await r.json();
  const ms = B.mails[n0] || {};
  ok('inscription avec une adresse inscrite : e-mail de sécurité au titulaire', r.status === 200 && j.ok === true && ms.to && ms.to[0].email === email && (ms.tags || []).includes('securite-inscription'));
  ok('e-mail de sécurité : pseudo, « Me connecter », rien n’a changé', /Bonjour Ondine/.test(ms.textContent || '') && /\/\?connexion=1/.test(ms.htmlContent || '') && /aucun nouveau compte/.test(ms.textContent || ''));
  r = await att(email); j = await r.json();
  ok('deuxième essai le même jour : pas de second e-mail, même réponse', j.ok === true && B.mails.length === n0 + 1);
  r = await att('inconnu-' + process.pid + '@test.fr'); j = await r.json();
  ok('adresse inconnue : même réponse, aucun e-mail (rien ne fuit)', j.ok === true && B.mails.length === n0 + 1);
  r = await att('pas-une-adresse'); j = await r.json();
  ok('adresse mal écrite : rien envoyé', j.ok === true && B.mails.length === n0 + 1);
  sql('delete from public.signup_attempt_notices; delete from public.email_checks');
}
ok('modèle de sécurité : pseudo échappé', /Bonjour &lt;i&gt;/.test(buildSecurityMail({ pseudo: '<i>' }).html));
// Rappel de fin d'essai (061).
if (sql("select to_regprocedure('public.trial_reminders_claim(integer)') is not null") === 't') {
  sql("select public.trial_reminders_claim(50)", 'service_role');
  sql("insert into public.premium (user_id, store, plan, status, period_end, next_cents, next_currency) values (" + lit(UID) + ", 'apple', 'year', 'trialing', now() + interval '40 hours', 6999, 'eur') on conflict (user_id) do update set status = 'trialing', cancel_at_period_end = false, period_end = excluded.period_end, trial_reminded_at = null, plan = 'year', next_cents = 6999, next_currency = 'eur'");
  const go = async () => (await handle(new Request('http://x/notify/trial', { method: 'POST', body: '{}' }))).json(), n0 = B.mails.length;
  B.down = true; const d = await go(); B.down = false;
  ok('fin d’essai, Brevo en panne : rien de perdu', d.sent === 0 && d.failed === 1 && B.mails.length === n0);
  const g = await go(), m = B.mails[n0] || {};
  ok('fin d’essai : e-mail au bon joueur, une seule fois', g.sent === 1 && m.to && m.to[0].email === email && (await go()).sent === 0 && B.mails.length === n0 + 1);
  ok('fin d’essai : prix, date, arrêt', /69,99\s€ par an/.test(m.textContent) && /se termine/.test(m.subject) && /apps\.apple\.com\/account\/subscriptions/.test(m.htmlContent) && /tu ne paieras rien/.test(m.textContent));
  sql('delete from public.premium where user_id = ' + lit(UID));
}
const tm = buildTrialMail({ pseudo: '<b>', ends_at: '2027-01-11T09:00:00Z', plan: 'month' });
ok('fin d’essai : sans prix connu, renvoi vers Apple ; pseudo échappé ; date et heure de Paris', /Le prix est affiché dans tes abonnements Apple/.test(tm.text) && /&lt;b&gt;/.test(tm.html) && tm.subject === 'Ton essai gratuit se termine lundi 11 janvier' && /avant dimanche 10 janvier à 09 h 00/.test(tm.text));
const tg = buildTrialMail({ pseudo: 'Ondine', ends_at: '2027-01-11T09:00:00Z', plan: 'month', cents: 999, cur: 'eur', store: 'google' });
ok('fin d’essai pris sur Android : Google Play, jamais Apple', /play\.google\.com\/store\/account\/subscriptions/.test(tg.html) && /compte Google/.test(tg.text) && /Play Store/.test(tg.text) && !/Apple|iPhone/.test(tg.html + tg.text));
// Giveaway (072).
if (sql("select to_regprocedure('public.giveaway_mails_claim(integer)') is not null") === 't') {
  sql("insert into public.giveaways (lot, img, draw_at, status, winner, announced_at, deadline) values ('Booster <test>', 'img/a.webp', now(), 'announced', " + lit(UID) + ", now(), now() + interval '5 days')");
  const go = async () => (await handle(new Request('http://x/notify/giveaway', { method: 'POST', body: '{}' }))).json(), n0 = B.mails.length;
  B.down = true; const d = await go(); B.down = false;
  ok('giveaway, Brevo en panne : rien de perdu', d.sent === 0 && d.failed === 1);
  const g = await go(), m = B.mails[n0] || {};
  ok('giveaway : e-mail au gagnant, une seule fois', g.sent === 1 && m.to && m.to[0].email === email && (await go()).sent === 0 && B.mails.length === n0 + 1);
  ok('giveaway : lot échappé, bouton vers le PK shop, 5 jours, aucun montant', /Booster &lt;test&gt;/.test(m.htmlContent) && /start=pkshop/.test(m.htmlContent) && /5 jours/.test(m.textContent) && !/€/.test(m.htmlContent));
  sql("update public.giveaways set status = 'sent', sent_at = now() where winner = " + lit(UID));
  ok('giveaway : e-mail « Ton lot est parti »', (await go()).sent === 1 && /^Ton lot est parti/.test(B.mails[n0 + 1].subject));
  sql('delete from public.giveaways');
} else ok('giveaway : modèle', /Tu as gagné/.test(buildGiveawayMail({ lot: 'X' }).subject));
// Bugs de la veille (078).
const bm = buildBugMail({ day: '2027-01-02', bugs: [{ k: 'js', m: 'TypeError : <b>x', w: 'app.js:3:120', v: 'v600', pages: ['scan', 'home'], devices: ['iPhone · iOS 26 · Safari'], opens: 3, hits: 9, fresh: true }, { k: 'affichage', m: 'y', v: 'v600', pages: ['jeux'], devices: [], opens: 1, hits: 1 }] });
ok('bugs : objet, nombre, nouveau, message échappé', bm.subject === 'Bugs Dropicards, samedi 2 janvier : 2 bugs, dont 1 nouveau' && /&lt;b&gt;x/.test(bm.html) && !/<b>x/.test(bm.html) && /4 ouvertures/.test(bm.text) && /scan, home/.test(bm.text));
if (sql("select to_regprocedure('public.bug_mail_claim()') is not null") === 't' && Number(sql("select extract(hour from now() at time zone 'Europe/Paris')")) >= 8) {
  sql("delete from public.bug_mails; delete from public.bug_totals; insert into public.bug_totals values ((now() at time zone 'Europe/Paris')::date - 1, 'js', 'TypeError : essai', '', 'scan', 'v600', 'Android', 4, 2)");
  const go = async () => (await handle(new Request('http://x/notify/bugs', { method: 'POST', body: '{}' }))).json(), n0 = B.mails.length;
  B.down = true; const d = await go(); B.down = false;
  ok('bugs, Brevo en panne : rien de perdu', d.failed === 1 && B.mails.length === n0);
  const g = await go(), m = B.mails[n0] || {};
  ok('bugs : un seul e-mail, à contact@ seulement', g.sent === 1 && m.to.length === 1 && m.to[0].email === (process.env.NOTIFY_TO || 'contact@dropicards.fr') && /TypeError : essai/.test(m.textContent) && (await go()).sent === 0 && B.mails.length === n0 + 1);
  sql('delete from public.bug_mails; delete from public.bug_totals');
  ok('jour sans bug : aucun e-mail', (await go()).sent === 0 && B.mails.length === n0 + 1);
}
r = await handle(new Request('http://x/notify/autre', { method: 'POST' }));
ok('chemin inconnu : 404', r.status === 404);
console.log(res.join('\n'));
if (res.some(x => x.startsWith('✗'))) process.exit(1);
