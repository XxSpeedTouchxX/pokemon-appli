-- Tests de 076_trouve_ici.sql (base où 001 à 007 au moins, puis 076, sont installés).
\set ON_ERROR_STOP 1
reset role;
create or replace function pg_temp.check(ok boolean, label text) returns text language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; return 'OK ' || label; end; $$;
create or replace function pg_temp.as_user(u uuid, q text) returns text language plpgsql as $$
declare v text; begin perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true); set local role authenticated; execute q into v; reset role; return v; end; $$;
create or replace function pg_temp.fails(u uuid, q text, msg text) returns boolean language plpgsql as $$
begin perform pg_temp.as_user(u, q); return false; exception when others then return position(msg in sqlerrm) > 0; end; $$;
begin; -- tout est annulé à la fin : la base de test reste propre
insert into auth.users (id, email) values ('00000000-0000-0000-0076-000000000001', 'a@t076.fr'), ('00000000-0000-0000-0076-000000000002', 'b@t076.fr');
insert into public.profiles (id) select id from auth.users where email like '%@t076.fr' on conflict (id) do nothing;
\set a '''00000000-0000-0000-0076-000000000001'''
\set b '''00000000-0000-0000-0076-000000000002'''
select pg_temp.check(pg_temp.as_user(:a, 'select public.shop_finds()') = '[]', 'aucun signalement : liste vide');
select pg_temp.check((pg_temp.as_user(:a, $$select public.shop_find_add('n123', 'ETB')$$)::jsonb -> 0) @> '{"s":"n123","p":"ETB","n":1,"me":true}', 'signalement enregistré et rendu');
select pg_temp.check((pg_temp.as_user(:b, 'select public.shop_finds()')::jsonb -> 0) @> '{"s":"n123","n":1,"me":false}', 'visible par un autre joueur');
select pg_temp.check((select array_agg(k order by k) = '{at,me,n,p,s}' from jsonb_object_keys(pg_temp.as_user(:b, 'select public.shop_finds()')::jsonb -> 0) k), 'rien sur l''auteur');
select pg_temp.as_user(:b, $$select public.shop_find_add('n123', 'ETB')$$);
select pg_temp.check((pg_temp.as_user(:a, 'select public.shop_finds()')::jsonb -> 0) @> '{"n":2,"me":true}', 'deux joueurs : un seul total');
select pg_temp.check(pg_temp.fails(:a, $$select public.shop_find_add('n123', 'UPC')$$, 'déjà signalé'), 'une fois par boutique et par jour');
select pg_temp.check(pg_temp.fails(:a, $$select public.shop_find_add('n1; drop', 'UPC')$$, 'Boutique inconnue') and pg_temp.fails(:a, $$select public.shop_find_add(null, 'UPC')$$, 'Boutique inconnue')
  and pg_temp.fails(:a, $$select public.shop_find_add('n2', 'texte libre')$$, 'produits proposés'), 'boutique ou produit inventé refusé');
select pg_temp.as_user(:a, $$select public.shop_find_add('w$$ || i || $$', 'BST')$$) from generate_series(1, 4) i;
select pg_temp.check(pg_temp.fails(:a, $$select public.shop_find_add('w9', 'BST')$$, '5 signalements'), 'au plus 5 par jour');
select pg_temp.as_user(:a, $$select public.shop_find_undo('w1')$$);
select pg_temp.check(pg_temp.as_user(:b, 'select public.shop_finds()') not like '%w1%' and pg_temp.fails(:a, $$select public.shop_find_add('w9', 'BST')$$, '5 signalements'), 'annulé : plus visible, compte encore dans la limite');
select pg_temp.as_user(:a, $$select public.shop_find_add('w1', 'UPC')$$);
select pg_temp.check(pg_temp.as_user(:b, 'select public.shop_finds()') like '%w1%', 'la même boutique peut être signalée de nouveau après une annulation');
update public.profiles set status = 'suspended' where id = :a;
select pg_temp.check(pg_temp.as_user(:b, 'select public.shop_finds()') not like '%w2%' and pg_temp.fails(:a, $$select public.shop_find_add('w9', 'BST')$$, 'suspendu'), 'compte suspendu : signalements cachés, envoi refusé');
update public.profiles set status = 'active' where id = :a;
update public.shop_found set created_at = now() - interval '25 hours' where shop = 'w2';
update public.shop_found set created_at = now() - interval '49 hours' where shop = 'w3';
select pg_temp.check(pg_temp.as_user(:b, 'select public.shop_finds()') not like '%w2%', 'plus montré après 24 h');
select pg_temp.as_user(:b, $$select public.shop_find_add('r7', 'other')$$);
select pg_temp.check((select count(*) filter (where shop = 'w3') = 0 and count(*) filter (where shop = 'w2') = 1 from public.shop_found), 'effacé après 48 h');
select pg_temp.check(pg_temp.fails(:a, 'select count(*) from public.shop_found', 'permission') and pg_temp.fails(:a, $$insert into public.shop_found values ('00000000-0000-0000-0076-000000000002', 'n5', 'ETB')$$, 'permission'), 'table fermée');
select pg_temp.check(pg_temp.fails(null, 'select public.shop_finds()', 'Connecte-toi') and not has_function_privilege('anon', 'public.shop_finds()', 'execute') and not has_function_privilege('anon', 'public.shop_find_add(text,text)', 'execute'), 'visiteur refusé');
-- Comme delete_my_account (017) : le journal des PK du compte s'efface avec lui.
select set_config('dropicards.erase_user', :b, true);
delete from auth.users where id = :b;
select pg_temp.check((select count(*) = 0 from public.shop_found where user_id = :b), 'effacé avec le compte');
rollback;
