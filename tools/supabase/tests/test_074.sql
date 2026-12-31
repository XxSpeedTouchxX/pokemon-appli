-- Tests de 074_boite_offerte.sql (boîte offerte : toujours 2XP PK 2 jours).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f7401', 'joueur74@gmail.com') on conflict do nothing;
update public.profiles set status = 'active' where id = '00000000-0000-0000-0000-0000000f7401';
insert into public.mystery_gifts (user_id, boxes) values ('00000000-0000-0000-0000-0000000f7401', 12) on conflict (user_id) do update set boxes = 12;
update public.wallets set pa = 50, pk = 100 where user_id = '00000000-0000-0000-0000-0000000f7401';
create temp table g(k int, req uuid, r jsonb); grant all on g to authenticated;
create temp table w0 as select pa, pk, pk_earned from public.wallets where user_id = '00000000-0000-0000-0000-0000000f7401';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f7401', false);
set role authenticated;
insert into g select 1, u, public.open_gift_box(u) from (select gen_random_uuid() u) x;
select pg_temp.check((select r->>'lot' = 'xp-2' and (r->>'xp_days')::int = 2 and (r->>'free_boxes')::int = 11 from g where k = 1), 'lot : 2XP PK 2 jours, une boîte de moins, sans DropiPass');
select pg_temp.check((select abs(extract(epoch from (r->>'until')::timestamptz - now() - interval '2 days')) < 60 from g where k = 1), 'fin du 2XP dans 2 jours');
select pg_temp.check((public.pk_boost_state()->>'on')::boolean, '2XP PK actif pour les jeux');
insert into g select 2, req, public.open_gift_box(req) from g where k = 1;
select pg_temp.check((select (public.mystery_state()->>'free_boxes')::int) = 11, 'même demande envoyée deux fois : une seule boîte ouverte');
insert into g select 10 + i, gen_random_uuid(), public.open_gift_box(gen_random_uuid()) from generate_series(1, 11) i;
select pg_temp.check((select bool_and(r->>'lot' = 'xp-2') and count(*) = 11 from g where k > 10), '11 autres boîtes : toujours le même lot');
select pg_temp.check((select abs(extract(epoch from max((r->>'until')::timestamptz) - now() - interval '24 days')) < 60 from g where k > 10), 'les jours s''ajoutent (12 boîtes : 24 jours)');
do $$ begin perform public.open_gift_box(gen_random_uuid()); raise exception 'ÉCHEC : boîte ouverte sans en avoir'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; raise notice 'OK plus de boîte : refusé (%)', sqlerrm; end $$;
reset role;
select pg_temp.check((select (w.pa, w.pk, w.pk_earned) = (o.pa, o.pk, o.pk_earned) from public.wallets w, w0 o where w.user_id = '00000000-0000-0000-0000-0000000f7401'), 'aucun PA ni PK débité ou donné');
select pg_temp.check(not exists (select 1 from public.dex_unlocks where user_id = '00000000-0000-0000-0000-0000000f7401' and pokemon in (382, 383, 384)) and not exists (select 1 from public.scan_bonus where user_id = '00000000-0000-0000-0000-0000000f7401' and scans > 0) and not exists (select 1 from public.pa_boosts where user_id = '00000000-0000-0000-0000-0000000f7401'), 'ni légendaire, ni scans, ni 2XP PA');
select pg_temp.check((select count(*) from public.mystery_lots) = 8 and not exists (select 1 from public.mystery_lots where id = 'xp-2'), 'boîte payée : lots inchangés');
select pg_temp.check(not has_function_privilege('anon', 'public.open_gift_box(uuid)', 'execute') and has_function_privilege('authenticated', 'public.open_gift_box(uuid)', 'execute'), 'droits : comptes connectés seulement');
