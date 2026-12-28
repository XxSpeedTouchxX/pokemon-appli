// Tests de la fonction « attribution » (index.ts) sous Node, sans réseau : un faux Apple AdServices en mémoire, et la
// vraie base de test locale (PostgreSQL avec 001 à 060). Jamais sur le vrai serveur ni le vrai Apple.
//   node tools/supabase/functions/attribution/test.mjs        (PGPORT=5499, PGDB=t54 par défaut)
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { makeHandler } from './index.ts';

const PORT = process.env.PGPORT || '5499', DB = process.env.PGDB || 't54';
const res = []; const ok = (l, c) => res.push((c ? '✓ ' : '✗ ') + l);
const sql = (q, role) => execFileSync('runuser', ['-u', 'postgres', '--', 'psql', '-h', '/tmp', '-p', PORT, '-d', DB, '-tAq', '-v', 'ON_ERROR_STOP=1',
  '-c', (role ? 'set role ' + role + '; ' : '') + q], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const lit = v => v === null || v === undefined ? 'null' : typeof v === 'boolean' || typeof v === 'number' ? String(v) : typeof v === 'object' ? "'" + JSON.stringify(v).replace(/'/g, "''") + "'::jsonb" : "'" + String(v).replace(/'/g, "''") + "'";
const out = t => t === '' ? null : t === 't' ? true : t === 'f' ? false : /^[{[]/.test(t) ? JSON.parse(t) : t;
const R = String(Date.now()).slice(-8);
const mk = tag => sql("insert into auth.users (email, email_confirmed_at) values (" + lit('ads-' + tag + '-' + R + '@test.fr') + ", now()) returning id");
const A = mk('a'), B = mk('b');
const tokens = { 'tok-a': { id: A }, 'tok-b': { id: B } };
const row = id => out(sql("select row_to_json(a)::text from public.ad_attributions a where install_id = " + lit(id)));

// ——— Faux Apple AdServices : chaque jeton a sa suite de réponses ———
const S = { answers: {}, calls: [], bodies: [], waits: [] };
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const AD = { attribution: true, orgId: 40669820, campaignId: 542370539, conversionType: 'Download', clickDate: '2026-12-26T10:12Z', adGroupId: 542317095, countryOrRegion: 'FR', keywordId: 87675432, adId: 542317136, claimType: 'Click', supplyPlacement: 'APPSTORE_SEARCH_RESULTS' };
async function fakeFetch(url, init = {}) {
  const u = new URL(url), h = init.headers || {};
  if (u.hostname === 'api-adservices.apple.com') {
    S.calls.push(u.pathname); S.bodies.push({ ct: h['Content-Type'], body: init.body });
    const q = S.answers[init.body] || [];
    const a = q.length > 1 ? q.shift() : q[0];
    if (!a) return reply(404, {});
    if (a === 'throw') throw new Error('réseau');
    return reply(a.status, a.body || {});
  }
  if (u.pathname === '/auth/v1/user') { const t = String(h.Authorization || '').replace(/^Bearer /, ''); return tokens[t] ? reply(200, tokens[t]) : reply(401, {}); }
  if (h.Authorization !== 'Bearer service-key') return reply(401, { msg: 'not service' });
  const rpc = u.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
  if (rpc) {
    const a = JSON.parse(init.body || '{}');
    try { return new Response(JSON.stringify(out(sql('select public.' + rpc[1] + '(' + Object.keys(a).map(k => k + ' => ' + lit(a[k])).join(', ') + ')::text', 'service_role')))); }
    catch (e) { const t = String(e.stderr || e.message), m = t.match(/ERROR:\s+(.*)/); return reply(400, { code: 'P0001', message: m ? m[1].trim() : t }); }
  }
  return reply(404, {});
}
const ENV = { SUPABASE_URL: 'http://kong:8000', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service-key' };
const handle = makeHandler(k => ENV[k], fakeFetch, async ms => { S.waits.push(ms); });
const call = async (route, body, tok, ip) => {
  const r = await handle(new Request('https://api.dropicards.fr/functions/v1/attribution/' + route, { method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json', 'x-forwarded-for': ip || '10.0.0.1' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) }));
  return { status: r.status, j: await r.json().catch(() => null) };
};
const TK = n => 'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo' + n + R; // jeton factice (base64)

// 1. Pub Apple Ads, joueur pas connecté : jeton en texte brut, rangé « attributed », sans compte.
const i1 = randomUUID();
S.answers[TK(1)] = [{ status: 200, body: AD }];
let r = await call('token', { installId: i1, token: TK(1) });
ok('pub : réponse « attributed », pas encore reliée', r.status === 200 && r.j.ok && r.j.status === 'attributed' && r.j.linked === false);
ok('jeton envoyé à Apple en texte brut (POST /api/v1/, text/plain)', S.calls[0] === '/api/v1/' && S.bodies[0].ct === 'text/plain' && S.bodies[0].body === TK(1));
let a = row(i1);
ok('campagne, groupe, mot-clé, pays, date du clic, conversion rangés', a && a.status === 'attributed' && Number(a.campaign_id) === 542370539 && Number(a.ad_group_id) === 542317095
  && Number(a.keyword_id) === 87675432 && a.country === 'FR' && a.conversion_type === 'Download' && a.user_id === null);
ok('le jeton n’est jamais gardé en base', !sql("select row_to_json(a)::text from public.ad_attributions a where install_id = " + lit(i1)).includes(TK(1)));
// 2. Inscription ensuite : rattachement au compte.
r = await call('link', { installId: i1 }, 'tok-a');
ok('lien après la connexion : installation reliée au compte', r.status === 200 && r.j.linked && r.j.status === 'attributed' && row(i1).user_id === A);
r = await call('link', { installId: i1 }, 'tok-b');
ok('un autre compte ne peut pas reprendre l’installation', r.status === 200 && !r.j.linked && row(i1).user_id === A);
r = await call('link', { installId: i1 });
ok('lien sans compte refusé (401)', r.status === 401);
// 3. Joueur connecté dès l'envoi, sans pub : « organic » relié.
const i2 = randomUUID();
S.answers[TK(2)] = [{ status: 200, body: { attribution: false } }];
r = await call('token', { installId: i2, token: TK(2) }, 'tok-b');
ok('sans pub : « organic », relié au compte connecté', r.j.status === 'organic' && r.j.linked && row(i2).user_id === B && row(i2).campaign_id === null);
// 4. 404 : 3 nouveaux essais à 5 s d'intervalle, puis réponse.
const i3 = randomUUID();
S.answers[TK(3)] = [{ status: 404 }, { status: 404 }, { status: 200, body: AD }];
S.calls = []; S.waits = [];
r = await call('token', { installId: i3, token: TK(3) });
ok('404 puis 404 puis 200 : 3 demandes, attentes de 5 s, « attributed »', r.j.status === 'attributed' && S.calls.length === 3 && S.waits.length === 2 && S.waits.every(w => w === 5000));
// 5. Toujours 404 : 4 demandes au plus, « pending ».
const i4 = randomUUID();
S.answers[TK(4)] = [{ status: 404 }];
S.calls = []; S.waits = [];
r = await call('token', { installId: i4, token: TK(4) });
ok('toujours 404 : 1 + 3 essais, « pending » (l’app renverra)', r.j.status === 'pending' && S.calls.length === 4 && S.waits.length === 3 && row(i4).tries === 1);
S.answers[TK(4)] = [{ status: 200, body: AD }];
r = await call('token', { installId: i4, token: TK(4) });
ok('renvoi plus tard : rangé « attributed »', r.j.status === 'attributed' && row(i4).tries === 2);
// 6. 400 : jeton invalide, abandon immédiat.
const i5 = randomUUID();
S.answers[TK(5)] = [{ status: 400 }];
S.calls = [];
r = await call('token', { installId: i5, token: TK(5) });
ok('400 : « invalid », une seule demande', r.j.status === 'invalid' && S.calls.length === 1);
S.answers[TK(10)] = [{ status: 200, body: AD }];
r = await call('token', { installId: i5, token: TK(10) });
ok('nouveau jeton après un refus : rangé « attributed », clic et emplacement gardés', r.j.status === 'attributed' && row(i5).claim_type === 'Click' && row(i5).placement === 'APPSTORE_SEARCH_RESULTS');
// 7. Apple en panne (500, réseau) : « pending ».
const i6 = randomUUID();
S.answers[TK(6)] = ['throw'];
r = await call('token', { installId: i6, token: TK(6) });
ok('Apple injoignable : « pending »', r.status === 200 && r.j.status === 'pending');
// 8. Résultat définitif jamais remplacé par un second jeton.
S.answers[TK(7)] = [{ status: 200, body: { attribution: false } }];
r = await call('token', { installId: i1, token: TK(7) });
ok('second jeton pour une installation rangée : résultat inchangé', r.j.status === 'attributed' && Number(row(i1).campaign_id) === 542370539);
// 9. Demandes invalides.
r = await call('token', { installId: 'pas-un-uuid', token: TK(8) });
ok('numéro d’installation invalide refusé (400)', r.status === 400);
r = await call('token', { installId: randomUUID(), token: 'x' });
ok('jeton trop court refusé (400)', r.status === 400);
r = await call('token', { installId: randomUUID(), token: '<script>alert(1)</script>xxxxxxxxxx' });
ok('jeton aux caractères interdits refusé (400)', r.status === 400);
r = await call('inconnu', {});
ok('chemin inconnu (404)', r.status === 404);
// 10. Limite : 20 envois par minute et par adresse.
let last = null;
for (let i = 0; i < 21; i++) last = await call('token', { installId: 'x', token: 'x' }, null, '10.9.9.9');
ok('plus de 20 envois par minute : 429', last.status === 429);
// 11. Serveur sans 054 : message clair.
const handle2 = makeHandler(k => ENV[k], async (url, init) => new URL(url).hostname === 'api-adservices.apple.com' ? reply(200, AD) : (new URL(url).pathname.startsWith('/rest/') ? reply(404, { message: 'Could not find the function public.ad_attr_record' }) : reply(401, {})));
const r2 = await handle2(new Request('https://x/functions/v1/attribution/token', { method: 'POST', body: JSON.stringify({ installId: randomUUID(), token: TK(9) }) }));
ok('054 pas installé : 503 avec un message clair', r2.status === 503 && /054/.test((await r2.json()).error));

console.log(res.join('\n'));
const bad = res.filter(l => l.startsWith('✗')).length;
console.log('\n' + (res.length - bad) + ' / ' + res.length + ' tests réussis');
process.exit(bad ? 1 : 0);
