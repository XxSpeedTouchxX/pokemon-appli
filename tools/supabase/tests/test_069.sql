-- Tests de 069_paliers_grades.sql (base où 001 à 069 sont installés ; relance 051 puis 069 pour vérifier les grades gardés).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
select pg_temp.check((select string_agg(pk_earned::text, ',' order by i) from public.game_grades) = '0,1500,7500,30000,100000,200000', 'paliers : 0, 1 500, 7 500, 30 000, 100 000, 200 000 PK');
select pg_temp.check((select string_agg(comp || '/' || mega, ',' order by i) from public.game_grades) = '0/0,0/0,30/0,50/0,100/5,171/0', 'Pokémon et méga-évolutions demandés inchangés');
select pg_temp.check((select string_agg(booster_h || '/' || safari_h || '/' || coin_h, ',' order by i) from public.game_grades) = '24/24/0,20/24/0,12/12/24,8/8/12,6/6/6,4/4/4', 'délais des jeux du porteur');
-- Retour aux anciens paliers, 6 joueurs avec tout le Pokédex, puis 069.
\ir ../051_paliers_grades.sql
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000f690' || k)::uuid, 'paliers69' || k || '@gmail.com' from generate_series(1, 6) k on conflict do nothing;
insert into public.dex_unlocks (user_id, pokemon) select ('00000000-0000-0000-0000-0000000f690' || k)::uuid, g.n from generate_series(1, 6) k, public.game_pokemon g on conflict do nothing;
update public.wallets w set pk_earned = v.pk, pk = 777 from (values (1, 24999), (2, 26000), (3, 60000), (4, 150000), (5, 210000), (6, 100)) v(k, pk) where w.user_id = ('00000000-0000-0000-0000-0000000f690' || v.k)::uuid;
\ir ../069_paliers_grades.sql
\ir ../069_paliers_grades.sql
select pg_temp.check((select string_agg(pk_earned || ':' || public._game_grade_natural(user_id), ',' order by user_id) from public.wallets where user_id::text like '%0f690_') = '24999:2,30000:3,100000:4,200000:5,210000:5,100:0', 'grades gardés, compteurs relevés seulement si besoin, rejouable');
select pg_temp.check((select bool_and(pk = 777) from public.wallets where user_id::text like '%0f690_'), 'solde de PK inchangé');
select pg_temp.check((select count(*) from public.admin_log where target_user::text like '%0f690_' and reason like '%069%') = 3, '3 comptes notés une seule fois au journal');
update public.wallets set pk_earned = 29999 where user_id = '00000000-0000-0000-0000-0000000f6901';
select pg_temp.check(public._game_grade_natural('00000000-0000-0000-0000-0000000f6901') = 2, '29 999 PK : encore Collectionneur');
update public.wallets set pk_earned = 30000 where user_id = '00000000-0000-0000-0000-0000000f6901';
select pg_temp.check(public._game_grade_natural('00000000-0000-0000-0000-0000000f6901') = 3, '30 000 PK : Dresseur Pokémon');
delete from public.dex_unlocks where user_id::text like '%0f690_';
