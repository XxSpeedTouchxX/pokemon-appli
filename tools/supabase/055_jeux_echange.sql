-- 055 : Safari éclair et Cartes éclair échangent leur grade (2026-12-18, porteur : « inverse le fait de ne plus pouvoir
-- jouer au Safari éclair si tu n'es pas Collectionneur ; mets à la place le jeu où il faut retourner les cartes, au
-- grade Collectionneur ; et le Safari éclair débloqué dès le début de l'application »). Après 050 (Studio › SQL Editor ›
-- Run, puis 000_verifier.sql). Rejouable.
--   - Safari éclair : ouvert à tous les grades. Une partie toutes les 24 h (Recrue, Chasseur), 12 h (Collectionneur),
--     8 h (Dresseur Pokémon), 6 h (Maître Pokémon), 4 h (Grand maître Pokémon).
--   - Cartes éclair : fermé à la Recrue et au Chasseur, puis 24 h (Collectionneur), 12 h (Dresseur Pokémon), 6 h (Maître
--     Pokémon), 4 h (Grand maître Pokémon).
--   - Les mêmes valeurs que l'app (profile.js, PF_GRADES : safariH, coinH). Booster PK inchangé.
--   - Rien d'autre ne change : délais comptés depuis la dernière partie, notifications (push_due) et grade du mode Admin
--     (045) lisent la même table.
do $$ begin
  if to_regprocedure('public.memo_start(uuid)') is null then raise exception 'Installe d''abord 050 (install_049_050.sql)'; end if;
end $$;

-- 1. Délais de chaque grade (heures ; 0 = jeu fermé à ce grade). coin_h = Cartes éclair (ancienne pièce).
update public.game_grades g set coin_h = v.c, safari_h = v.s
from (values (0, 0, 24), (1, 0, 24), (2, 24, 12), (3, 12, 8), (4, 6, 6), (5, 4, 4)) as v(i, c, s)
where g.i = v.i;

-- 2. Cartes éclair : même départ qu'en 050, message du nouveau grade.
create or replace function public.memo_start(req uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := public._game_begin(); gr public.game_grades%rowtype; last timestamptz; old public.memo_rounds%rowtype; rid uuid; lay int[];
begin
  select * into old from public.memo_rounds x where x.user_id = uid and x.req = memo_start.req;
  if found then return jsonb_build_object('round', old.id, 'layout', to_jsonb(old.layout), 'server_now', now()); end if;
  select * into gr from public.game_grades where i = public._game_grade(uid);
  if coalesce(gr.coin_h, 0) = 0 then raise exception 'Cartes éclair s’ouvre au grade Collectionneur' using errcode = 'P0001'; end if;
  select max(at) into last from public.ledger where user_id = uid and kind = 'coin';
  if not public._game_free(uid) and last is not null and last + make_interval(hours => gr.coin_h) > now() then
    raise exception 'Cartes éclair pas encore prêt' using errcode = 'P0001';
  end if;
  select array_agg(p order by k) into lay from (select g % 6 as p, public._game_rand() as k from generate_series(0, 11) g) t;
  delete from public.memo_rounds x where x.user_id = uid and x.finished_at is null;
  insert into public.memo_rounds (user_id, req, layout) values (uid, memo_start.req, lay) returning id into rid;
  return jsonb_build_object('round', rid, 'layout', to_jsonb(lay), 'server_now', now());
end; $$;
revoke all on function public.memo_start(uuid) from public, anon;
grant execute on function public.memo_start(uuid) to authenticated;
comment on function public.memo_start(uuid) is '055 : Cartes éclair dès Collectionneur, Safari éclair dès Recrue';
