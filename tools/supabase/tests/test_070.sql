-- Test de 070_stock_boosters.sql.
\set ON_ERROR_STOP 1
reset role;
do $$ begin
  if (select string_agg(item || ':' || qty || '/' || months, ',' order by item) from public.shop_stock) <> 'achat-booster:5/1,achat-etb-30:1/2,achat-rare:3/1' then raise exception 'ÉCHEC : stocks'; end if;
end $$;
select 'OK 5 boosters par mois, autres stocks inchangés';
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000f700' || k)::uuid, 'stock70' || k || '@gmail.com' from generate_series(1, 6) k on conflict do nothing;
update auth.users set email_confirmed_at = now() - interval '30 days' where email like 'stock70%';
update public.wallets set pk = 20000 where user_id::text like '%0f700_';
insert into public.premium (user_id, status, period_end) select id, 'active', now() + interval '20 days' from auth.users where email like 'stock70%' on conflict do nothing;
delete from public.tickets where item = 'achat-booster';
do $$ declare k int; begin
  for k in 1..6 loop
    perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000f700' || k, true);
    begin perform public.buy_item('achat-booster', gen_random_uuid()); if k = 6 then raise exception 'ÉCHEC : 6e booster vendu'; end if;
    exception when others then if k < 6 or sqlerrm not like 'Épuisé%' then raise; end if; end;
  end loop;
end $$;
select 'OK 5 boosters vendus, le 6e refusé (épuisé)';
