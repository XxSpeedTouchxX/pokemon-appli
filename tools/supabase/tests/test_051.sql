-- Tests de 051_paliers_grades.sql (sur une base où 001 à 051 sont installés).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if not ok then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;

select pg_temp.check(obj_description('public.game_grades'::regclass, 'pg_class') like '051%', '051 installé (repère de 000_verifier.sql)');
select pg_temp.check((select string_agg(pk_earned::text, ',' order by i) from public.game_grades) = '0,1500,7500,25000,50000,150000', 'paliers : 0, 1 500, 7 500, 25 000, 50 000, 150 000 PK');
select pg_temp.check((select string_agg(comp || '/' || mega, ',' order by i) from public.game_grades) = '0/0,0/0,30/0,50/0,100/5,171/0', 'Pokémon et méga-évolutions demandés inchangés');
select pg_temp.check((select string_agg(booster_h || '/' || coin_h || '/' || safari_h, ',' order by i) from public.game_grades) = '24/0/0,20/24/0,12/12/24,8/8/12,6/6/6,4/4/4', 'délais des jeux inchangés');

-- Joueur avec 50 Pokémon et 20 000 PK : Collectionneur (Dresseur demande maintenant 25 000).
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000f5101', 'paliers51@gmail.com') on conflict do nothing;
insert into public.dex_unlocks (user_id, pokemon)
  select '00000000-0000-0000-0000-0000000f5101', g.n from public.game_pokemon g where not g.mega and g.price_pa > 0 order by g.price_pa, g.n limit 46
  on conflict do nothing;
update public.wallets set pk_earned = 20000 where user_id = '00000000-0000-0000-0000-0000000f5101';
select pg_temp.check(public._game_grade_natural('00000000-0000-0000-0000-0000000f5101') = 2, '20 000 PK et 50 Pokémon : Collectionneur');
update public.wallets set pk_earned = 25000 where user_id = '00000000-0000-0000-0000-0000000f5101';
select pg_temp.check(public._game_grade_natural('00000000-0000-0000-0000-0000000f5101') = 3, '25 000 PK et 50 Pokémon : Dresseur Pokémon');
-- Tout le Pokédex : Maître à 50 000, Grand maître à 150 000.
insert into public.dex_unlocks (user_id, pokemon) select '00000000-0000-0000-0000-0000000f5101', g.n from public.game_pokemon g on conflict do nothing;
update public.wallets set pk_earned = 49999 where user_id = '00000000-0000-0000-0000-0000000f5101';
select pg_temp.check(public._game_grade_natural('00000000-0000-0000-0000-0000000f5101') = 3, '49 999 PK, tout le Pokédex : encore Dresseur Pokémon');
update public.wallets set pk_earned = 50000 where user_id = '00000000-0000-0000-0000-0000000f5101';
select pg_temp.check(public._game_grade_natural('00000000-0000-0000-0000-0000000f5101') = 4, '50 000 PK : Maître Pokémon');
update public.wallets set pk_earned = 149999 where user_id = '00000000-0000-0000-0000-0000000f5101';
select pg_temp.check(public._game_grade_natural('00000000-0000-0000-0000-0000000f5101') = 4, '149 999 PK : encore Maître Pokémon');
update public.wallets set pk_earned = 150000 where user_id = '00000000-0000-0000-0000-0000000f5101';
select pg_temp.check(public._game_grade_natural('00000000-0000-0000-0000-0000000f5101') = 5, '150 000 PK et tout le Pokédex : Grand maître Pokémon');
delete from public.dex_unlocks where user_id = '00000000-0000-0000-0000-0000000f5101';
