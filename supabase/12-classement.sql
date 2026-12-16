-- Classement calculé par la base : les clips les plus hypés sur une période, sans avoir à charger tous les clips dans l'appli.
-- Appelé par js/cloud.js (ranking). Les règles de lecture (RLS) s'appliquent : clips masqués exclus, visiteurs compris.
-- Peut être relancé sans risque.

create or replace function public.classement(depuis timestamptz default null, jeux text[] default null, n int default 30)
returns table (clip_id uuid, hypes bigint, likes bigint)
language sql stable security invoker set search_path = public as $$
  select c.id,
    (select count(*) from hypes h where h.clip_id = c.id and (depuis is null or h.created_at >= depuis)) as hypes,
    (select count(*) from likes l where l.clip_id = c.id) as likes
  from clips c
  where (jeux is null or c.game = any(jeux))
    and (depuis is null or c.created_at >= depuis
         or exists (select 1 from hypes h where h.clip_id = c.id and h.created_at >= depuis))
  order by 2 desc, 3 desc, c.views desc nulls last, c.created_at desc
  limit least(greatest(coalesce(n, 30), 1), 100);
$$;

grant execute on function public.classement(timestamptz, text[], int) to anon, authenticated;
