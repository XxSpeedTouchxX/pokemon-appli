-- Tests de 072_giveaway.sql.
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.refuse(q text, m text) returns text language plpgsql as $$
begin begin execute q; exception when others then if sqlerrm like m then return 'OK refus : ' || m; end if; raise exception 'ÉCHEC : « % » au lieu de « % »', sqlerrm, m; end; raise exception 'ÉCHEC : accepté, attendu « % »', m; end; $$;
create or replace function pg_temp.me(k int) returns void language sql as $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f72' || lpad(k::text, 2, '0'), false); $$;
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000f72' || lpad(k::text, 2, '0'))::uuid, 'gw' || k || '@gmail.com' from generate_series(0, 9) k on conflict do nothing;
update auth.users set email_confirmed_at = now() - interval '1 day' where email ~ '^gw[0-9]@';
update public.profiles p set status = 'active', pseudo = 'Dresseur' || substr(u.email, 3, 1) from auth.users u where u.id = p.id and u.email ~ '^gw[0-9]@';
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000f7200';
insert into public.admin_unlocks (user_id, until) values ('00000000-0000-0000-0000-0000000f7200', now() + interval '1 day') on conflict (user_id) do update set until = excluded.until;
insert into public.premium (user_id, status, period_end) select id, 'active', now() + interval '90 days' from auth.users where email ~ '^gw[1-6]@' on conflict do nothing;
update auth.users set email_confirmed_at = null where email = 'gw6@gmail.com'; -- 6 : adresse pas vérifiée ; 7 à 9 : sans DropiPass
insert into public.push_subs (user_id, endpoint, p256dh, auth) select id, 'https://push.exemple/' || email, repeat('a', 87), repeat('b', 22) from auth.users where email ~ '^gw[0-5]@' on conflict do nothing;

-- Dates : toutes les 3 semaines, le dimanche à 21 h 30, été comme hiver.
select pg_temp.check(public._gw_next('2026-12-31') = timestamptz '2027-01-17 20:30+00' and public._gw_next('2027-01-17 20:30+00') = timestamptz '2027-02-07 20:30+00', 'dates : 17 janvier puis 7 février');
select pg_temp.check(bool_and(extract(isodow from public._gw_next(d) at time zone 'Europe/Paris') = 7 and to_char(public._gw_next(d) at time zone 'Europe/Paris', 'HH24:MI') = '21:30'), 'toujours un dimanche à 21 h 30') from generate_series(timestamptz '2027-01-01', timestamptz '2028-06-01', interval '10 days') d;

-- Fermé : les joueurs ne voient rien, l'admin est en essai.
select pg_temp.me(1); set role authenticated;
select pg_temp.check(public.giveaway_state() = '{"on": false}', 'fermé : invisible pour un joueur');
select pg_temp.refuse('select public.admin_giveaway()', 'Réservé aux admins');
select pg_temp.refuse('select public.admin_giveaway_draw(gen_random_uuid())', 'Réservé aux admins');
select pg_temp.refuse('select * from public.giveaway_claims', 'permission denied%');
select pg_temp.refuse('select public.giveaway_mails_claim()', 'permission denied%');
select pg_temp.me(0);
select pg_temp.check((public.giveaway_state()->>'test')::boolean and public.giveaway_state()#>>'{cur,lot}' = 'Booster Règne Delta', 'essai visible par l''admin');
select pg_temp.refuse(format('select public.admin_giveaway_draw(%L)', public.giveaway_state()#>>'{cur,id}'), 'Aucun participant%');
select pg_temp.check((public.giveaway_join((public.giveaway_state()#>>'{cur,id}')::uuid)#>>'{cur,in}')::boolean, 'essai : l''admin participe');
select pg_temp.check(public.admin_giveaway_draw((public.giveaway_state()#>>'{cur,id}')::uuid)#>>'{list,0,winner,pseudo}' = 'Dresseur0', 'essai : tirage possible tout de suite');
select pg_temp.check((public.giveaway_state()#>>'{cur,closed}')::boolean and public.giveaway_state()->>'mine' is null, 'résultat gardé secret avant l''annonce');
select pg_temp.check(jsonb_array_length(public.admin_giveaway_announce((public.giveaway_state()#>>'{cur,id}')::uuid)->'list') = 2, 'annonce : le suivant est ouvert');
select pg_temp.check(public.giveaway_state()#>>'{mine,lot}' = 'Booster Règne Delta', 'essai : écran « Tu as gagné »');

-- Ouverture : essais effacés, premier vrai tirage.
select pg_temp.check((x->>'open')::boolean and jsonb_array_length(x->'list') = 1 and not (x#>>'{list,0,test}')::boolean and jsonb_array_length(x#>'{list,0,entries}') = 0 and (x#>>'{list,0,draw_at}')::timestamptz > now() + interval '3 days', 'ouvert à tous, essais effacés') from (select public.admin_giveaway_open(true) as x) q;
select pg_temp.check(public.admin_giveaway_lot((public.giveaway_state()#>>'{cur,id}')::uuid, 'Booster 30 ans', 'img/shop-booster-30-anniversaire.webp')#>>'{list,0,lot}' = 'Booster 30 ans', 'lot changé');
select pg_temp.refuse(format('select public.admin_giveaway_lot(%L, ''Lot'', ''https://x.fr/a.png'')', public.giveaway_state()#>>'{cur,id}'), 'Visuel inconnu');
select pg_temp.refuse(format('select public.giveaway_join(%L)', public.giveaway_state()#>>'{cur,id}'), 'Les comptes admin ne participent pas%');
select set_config('gw.id', public.giveaway_state()#>>'{cur,id}', false);
-- Joueurs.
do $$ begin for k in 1..5 loop perform pg_temp.me(k); perform public.giveaway_join(current_setting('gw.id')::uuid); perform public.giveaway_join(current_setting('gw.id')::uuid); end loop; end $$;
select pg_temp.check((public.giveaway_state()#>>'{cur,n}')::int = 5 and (public.giveaway_state()#>>'{cur,in}')::boolean, '5 inscrits, une participation par compte');
select pg_temp.me(6); select pg_temp.refuse(format('select public.giveaway_join(%L)', current_setting('gw.id')), 'Vérifie d%');
select pg_temp.me(7); select pg_temp.refuse(format('select public.giveaway_join(%L)', current_setting('gw.id')), 'Le giveaway est réservé au DropiPass');
select pg_temp.check((public.giveaway_state()#>>'{on}')::boolean and not (public.giveaway_state()#>>'{pass}')::boolean, 'sans DropiPass : visible mais fermé');
select pg_temp.refuse(format('select public.giveaway_claim(%L, ''A B C'', ''1 rue de la Paix'', ''75000'', ''Paris'', '''', true)', current_setting('gw.id')), 'Ce lot n%');
select pg_temp.me(0);
select pg_temp.refuse(format('select public.admin_giveaway_draw(%L)', current_setting('gw.id')), 'Le tirage s''ouvre dimanche%');
select pg_temp.refuse('select public.admin_giveaway_open(false)', 'Des dresseurs participent%');
-- 21 h 30 passé ; le joueur 1 n'a plus le DropiPass, le 2 est suspendu.
reset role;
update public.giveaways set draw_at = now() - interval '1 minute' where id = current_setting('gw.id')::uuid;
update public.premium set period_end = now() - interval '10 days' where user_id = '00000000-0000-0000-0000-0000000f7201';
update public.profiles set status = 'suspended' where id = '00000000-0000-0000-0000-0000000f7202';
select pg_temp.check((select count(*) = 1 from public.push_due((select d + case when d < now() then interval '1 day' else interval '0' end from (select date_trunc('day', now()) + interval '13 hours' as d) z), 2000) where kind = 'gadm') , '21 h 30 : l''admin est prévenu que le tirage l''attend');
insert into public.premium (user_id, status, period_end) values ('00000000-0000-0000-0000-0000000f7208', 'active', now() + interval '9 days') on conflict do nothing;
set role authenticated;
select pg_temp.me(8); select pg_temp.refuse(format('select public.giveaway_join(%L)', current_setting('gw.id')), 'Les participations sont fermées');
select pg_temp.me(0);
select pg_temp.refuse(format('select public.admin_giveaway_lot(%L, ''Autre lot'', ''img/a.webp'')', current_setting('gw.id')), 'Les participations sont fermées%');
select pg_temp.refuse(format('select public.admin_giveaway_announce(%L)', current_setting('gw.id')), 'Lance d%');
select pg_temp.check((public.admin_giveaway()#>>'{list,0,left}')::int = 3, 'encore 3 participants valables sur 5');
select pg_temp.check(public.admin_giveaway_draw(current_setting('gw.id')::uuid)#>>'{list,0,winner,pseudo}' in ('Dresseur3', 'Dresseur4', 'Dresseur5'), 'gagnant parmi les participants valables');
select pg_temp.refuse(format('select public.admin_giveaway_draw(%L)', current_setting('gw.id')), 'Indique la raison%');
reset role; select set_config('gw.w1', winner::text, false) from public.giveaways where id = current_setting('gw.id')::uuid; set role authenticated;
select set_config('request.jwt.claim.sub', current_setting('gw.w1'), false);
select pg_temp.check(public.giveaway_state()->>'mine' is null and (public.giveaway_state()#>>'{cur,closed}')::boolean, 'le gagnant ne sait rien avant l''annonce');
select pg_temp.me(0);
select pg_temp.check(x between now() + interval '119 hours' and now() + interval '121 hours', 'annonce : 5 jours pour l''adresse') from (select (public.admin_giveaway_announce(current_setting('gw.id')::uuid)#>>'{list,0,deadline}')::timestamptz as x) q;
select pg_temp.refuse(format('select public.admin_giveaway_draw(%L, ''autre'')', current_setting('gw.id')), 'Le gagnant a encore le temps%');
select pg_temp.refuse(format('select public.admin_giveaway_sent(%L)', current_setting('gw.id')), 'L''adresse n%');
reset role;
select pg_temp.check(x->0->>'kind' = 'win' and jsonb_array_length(x) = 1, 'e-mail au gagnant') from (select public.giveaway_mails_claim() as x) q;
select pg_temp.check(public.giveaway_mails_claim() = '[]', 'un seul e-mail');
create temp table gwp as select * from public.push_due((select d + case when d < now() then interval '1 day' else interval '0' end from (select date_trunc('day', now()) + interval '13 hours' as d) z), 2000);
select pg_temp.check((select count(*) filter (where kind = 'gwin') = 1 and count(*) filter (where kind = 'gres') = 4 from gwp), 'notifications : 1 gagnant, 4 participants');
select pg_temp.check(not exists (select 1 from public.push_due((select d + case when d < now() then interval '1 day' else interval '0' end from (select date_trunc('day', now()) + interval '13 hours' as d) z), 2000) where kind like 'g%'), 'jamais deux fois');
-- 5 jours sans adresse : un autre gagnant.
update public.giveaways set deadline = now() - interval '1 minute' where id = current_setting('gw.id')::uuid; set role authenticated;
select set_config('request.jwt.claim.sub', current_setting('gw.w1'), false);
select pg_temp.refuse(format('select public.giveaway_claim(%L, ''Jean Test'', ''1 rue de la Paix'', ''75000'', ''Paris'', '''', true)', current_setting('gw.id')), 'Les 5 jours sont passés');
select pg_temp.me(0);
select public.admin_giveaway_draw(current_setting('gw.id')::uuid) is not null as retirage;
reset role;
select pg_temp.check(winner::text <> current_setting('gw.w1') and status = 'drawn', 'autre gagnant, à annoncer') from public.giveaways where id = current_setting('gw.id')::uuid;
select pg_temp.check((select array_agg(among order by id) = '{3,2}' and max(reason) like 'Pas d%' from public.giveaway_draws where giveaway_id = current_setting('gw.id')::uuid), 'tirages notés avec leur raison');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f7200', false); set role authenticated;
select public.admin_giveaway_announce(current_setting('gw.id')::uuid) is not null as annonce; reset role;
select set_config('gw.w2', winner::text, false) from public.giveaways where id = current_setting('gw.id')::uuid; set role authenticated;
select set_config('request.jwt.claim.sub', current_setting('gw.w2'), false);
select pg_temp.refuse(format('select public.giveaway_claim(%L, ''Jean Test'', ''1 rue de la Paix'', ''7500'', ''Paris'', '''', true)', current_setting('gw.id')), 'Le code postal%');
select pg_temp.refuse(format('select public.giveaway_claim(%L, ''Jean Test'', ''1 rue de la Paix'', ''75000'', ''Paris'', '''', false)', current_setting('gw.id')), 'Coche la case%');
select pg_temp.check(public.giveaway_claim(current_setting('gw.id')::uuid, 'Jean Test', '1 rue de la Paix', '75 000', 'Paris', '', true)#>>'{mine,claim,zip}' = '75000', 'adresse enregistrée');
select set_config('request.jwt.claim.sub', current_setting('gw.w1'), false);
select pg_temp.check(public.giveaway_state()#>>'{res,pseudo}' is not null and public.giveaway_state()::text not like '%rue de la Paix%', 'les autres voient le pseudo, jamais l''adresse');
select pg_temp.me(0);
select pg_temp.check(public.admin_giveaway()#>>'{list,0,claim,city}' = 'Paris' and not (public.admin_giveaway()#>>'{list,0,can_redraw}')::boolean, 'adresse reçue côté admin');
select pg_temp.check(jsonb_array_length(public.admin_giveaway_sent(current_setting('gw.id')::uuid)->'list') = 1, 'envoyé : reste le suivant');
reset role;
select pg_temp.check((select array_agg(e->>'kind') = '{ship}' from jsonb_array_elements(public.giveaway_mails_claim()) e), 'e-mail « ton lot est parti »');
update public.giveaways set sent_at = now() - interval '91 days' where id = current_setting('gw.id')::uuid; set role authenticated;
select public.admin_giveaway() is not null as relu; reset role;
select pg_temp.check((select count(*) = 0 from public.giveaway_claims), 'adresse effacée 90 jours après l''envoi');
delete from public.premium where user_id = current_setting('gw.w2')::uuid;
select set_config('request.jwt.claim.sub', current_setting('gw.w2'), false); set role authenticated;
select public.delete_my_account() is not null as supprime; reset role;
select pg_temp.check((select winner is null from public.giveaways where id = current_setting('gw.id')::uuid), 'compte supprimé : pas d''erreur');
