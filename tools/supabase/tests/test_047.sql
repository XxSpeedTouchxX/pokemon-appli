-- Tests de 047_alerte_cherche.sql (après 033, 036 et 047) : alerte « Je la cherche » quand une carte arrive dans une vitrine.
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.fails(q text, msg text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
grant execute on function pg_temp.check(boolean, text), pg_temp.fails(text, text) to authenticated, anon;
-- Comptes : V (vend, Vendeur47), C (cherche, Chercheur47), D (cherche aussi, case décochée), J (moins de 15 ans, cherche).
do $$ declare r record; begin
  for r in select * from (values ('00000000-0000-0000-0000-0000000f4701'::uuid, 'Vendeur47', '25-35'), ('00000000-0000-0000-0000-0000000f4702'::uuid, 'Chercheur47', '25-35'),
                                  ('00000000-0000-0000-0000-0000000f4703'::uuid, 'Discret47', '25-35'), ('00000000-0000-0000-0000-0000000f4704'::uuid, 'Junior47', 'u15')) v(id, ps, age) loop
    insert into auth.users (id, email) values (r.id, lower(r.ps) || '@test.fr') on conflict do nothing;
    update public.profiles set pseudo = r.ps, age_range = r.age, status = 'active' where id = r.id;
    if not found then insert into public.profiles (id, pseudo, age_range) values (r.id, r.ps, r.age); end if;
  end loop; end $$;
delete from public.want_alerts where user_id::text like '%f470%';
delete from public.wants where user_id::text like '%f470%';
delete from public.showcase where user_id::text like '%f470%';
delete from public.push_sent where user_id::text like '%f470%';

-- A. Table fermée aux joueurs.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4702', false);
set role authenticated;
select pg_temp.check(pg_temp.fails($$select * from public.want_alerts$$, 'permission denied'), 'alertes : table illisible pour un joueur');
select pg_temp.check((public.wants_set(array['sv08-238', 'base1-4'])->>'n')::int = 2, 'C cherche Pikachu-ex et Dracaufeu');
select public.push_subscribe('https://fcm.googleapis.com/fcm/send/c47', repeat('F', 87), repeat('e', 22));
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4703', false);
set role authenticated;
select public.wants_set(array['sv08-238']);
select public.push_subscribe('https://fcm.googleapis.com/fcm/send/d47', repeat('G', 87), repeat('f', 22), null, '{"wants": false}');
select pg_temp.check((public.push_prefs_set('{"wants": false}'))->>'wants' = 'false', 'case « Une carte que je cherche est dispo » décochée');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4704', false);
set role authenticated; select public.wants_set(array['sv08-238']); reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4701', false);
set role authenticated; select public.wants_set(array['sv08-238']); reset role;
-- Junior n'a pas le droit d'échanger : sa liste ne peut pas exister côté serveur (wants_set passe, l'alerte non).

-- B. V met Pikachu-ex en vitrine sans la proposer : pas d'alerte.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4701', false);
set role authenticated;
select public.showcase_set('[{"ref":"sv08-238|FR|NM|","card_id":"sv08-238","name":"Pikachu-ex","lang":"FR","cond":"NM"}]');
reset role;
select pg_temp.check(not exists (select 1 from public.want_alerts where card_id = 'sv08-238'), 'carte seulement montrée : aucune alerte');
select pg_temp.check((select card_name from public.showcase where user_id = '00000000-0000-0000-0000-0000000f4701') = 'Pikachu-ex', 'nom de la carte gardé avec la vitrine');

-- C. Puis « Pour trade » : alerte pour C et D, jamais pour V lui-même ni pour le moins de 15 ans.
set role authenticated;
select public.showcase_set('[{"ref":"sv08-238|FR|NM|","card_id":"sv08-238","name":"Pikachu-ex","lang":"FR","cond":"NM","trade":true}]');
reset role;
select pg_temp.check((select array_agg(user_id order by user_id) from public.want_alerts where card_id = 'sv08-238')
  = array['00000000-0000-0000-0000-0000000f4702', '00000000-0000-0000-0000-0000000f4703']::uuid[], 'Pour trade : alerte pour C et D seulement (ni le vendeur, ni un moins de 15 ans)');
set role authenticated;
select public.showcase_set('[{"ref":"sv08-238|FR|NM|","card_id":"sv08-238","name":"Pikachu-ex","lang":"FR","cond":"NM","trade":true}]');
select public.showcase_set('[{"ref":"sv08-238|FR|NM|","card_id":"sv08-238","name":"Pikachu-ex","lang":"FR","cond":"NM","trade":true}]');
reset role;
select pg_temp.check((select count(*) from public.want_alerts where card_id = 'sv08-238') = 2, 'vitrine renvoyée telle quelle : pas d''alerte en double');

-- D. Notification : 14 h, texte, lien ; rien la nuit ; une seule fois ; case décochée respectée.
select pg_temp.check((select count(*) from public.push_due('2026-12-04 03:00:00+01') where kind = 'want') = 0, 'rien à 3 h du matin');
update public.want_alerts set created_at = '2026-11-28 14:00:00+01' where card_id = 'sv08-238';
select pg_temp.check((select count(*) from public.push_due('2026-12-04 14:00:00+01') where kind = 'want') = 0, 'alerte de plus de 3 jours : pas envoyée');
delete from public.push_sent where user_id::text like '%f470%';
update public.want_alerts set created_at = '2026-12-04 13:50:00+01' where card_id = 'sv08-238';
create temp table w2 as select * from public.push_due('2026-12-04 14:00:00+01') where kind = 'want';
select pg_temp.check((select count(*) from w2) = 1 and (select user_id from w2) = '00000000-0000-0000-0000-0000000f4702', 'une notification pour C ; aucune pour D (case décochée)');
select pg_temp.check((select title from w2) = 'Une carte que tu cherches est dispo !', 'titre : « Une carte que tu cherches est dispo ! »');
select pg_temp.check((select body from w2) = 'Pikachu-ex est dans la vitrine de Vendeur47. Entre en contact pour l’échanger ou l’acheter.', 'texte : carte, dresseur, entrer en contact');
select pg_temp.check((select url from w2) = './?cherche=sv08-238', 'lien vers les propositions de la carte');
select pg_temp.check((select count(*) from public.push_due('2026-12-04 14:05:00+01') where kind = 'want') = 0, 'deuxième passage : rien en double');

-- E. Dans l'app : alertes non vues rendues une fois, avec le dresseur.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4702', false);
set role authenticated;
create temp table t1 as select public.want_alerts_take() as j;
select pg_temp.check(jsonb_array_length((select j from t1)) = 1 and (select j->0->>'card_id' from t1) = 'sv08-238'
  and (select j->0->'seller'->>'pseudo' from t1) = 'Vendeur47', 'app : l''alerte avec la carte et le dresseur');
select pg_temp.check(jsonb_array_length(public.want_alerts_take()) = 0, 'app : alerte rendue une seule fois');
reset role;

-- F. Retirée puis remise en vitrine : pas de nouvelle alerte avant 30 jours ; à vendre chez un autre dresseur : nouvelle alerte.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4701', false);
set role authenticated;
select public.showcase_set('[]');
select public.showcase_set('[{"ref":"sv08-238|FR|NM|","card_id":"sv08-238","name":"Pikachu-ex","lang":"FR","cond":"NM","trade":true}]');
reset role;
select pg_temp.check((select count(*) from public.want_alerts where card_id = 'sv08-238' and seen_at is null and user_id = '00000000-0000-0000-0000-0000000f4702') = 0, 'remise en vitrine le même mois : pas de nouvelle alerte');
update public.want_alerts set created_at = now() - interval '31 days' where card_id = 'sv08-238';
set role authenticated;
select public.showcase_set('[]');
select public.showcase_set('[{"ref":"sv08-238|FR|NM|","card_id":"sv08-238","name":"Pikachu-ex","lang":"FR","cond":"NM","trade":true}]');
reset role;
select pg_temp.check((select count(*) from public.want_alerts where card_id = 'sv08-238' and seen_at is null and created_at > now() - interval '1 minute') = 2, 'après 30 jours : alerte réveillée');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4703', false);
set role authenticated;
select public.trade_adult_confirm();
select public.showcase_set('[{"ref":"base1-4|FR|EX|","card_id":"base1-4","name":"Dracaufeu","lang":"FR","cond":"EX","sale":true,"price":250}]');
reset role;
select pg_temp.check(exists (select 1 from public.want_alerts where card_id = 'base1-4' and user_id = '00000000-0000-0000-0000-0000000f4702'
  and seller = '00000000-0000-0000-0000-0000000f4703'), 'À vendre chez D : alerte pour C');

-- G. Carte retirée de la vitrine avant que l'app la montre : pas affichée.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4703', false);
set role authenticated; select public.showcase_set('[]'); reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f4702', false);
set role authenticated;
select pg_temp.check(not exists (select 1 from jsonb_array_elements(public.want_alerts_take()) e where e->>'card_id' = 'base1-4'), 'carte plus en vitrine : alerte pas montrée');
select pg_temp.check(pg_temp.fails($$select * from public.push_due()$$, 'permission denied'), 'un joueur ne lance pas l''envoi');
reset role;

-- H. Compte effacé : ses alertes partent avec lui (effacement en cascade, comme 033).
select pg_temp.check((select bool_and(c.confdeltype = 'c') from pg_constraint c where c.conrelid = 'public.want_alerts'::regclass and c.contype = 'f') , 'alertes effacées avec le compte (celui qui cherche comme celui qui propose)');
