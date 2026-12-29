-- Chargement léger (version 114) : l'appli ne télécharge plus tous les profils, tous les abonnements et toutes les Hypes à chaque
-- ouverture. Elle reçoit les clips avec leurs auteurs, un résumé des Hypes par clip, et demande le reste quand on l'affiche.
-- Toutes ces fonctions ne font que lire, avec les droits de celui qui appelle (les règles RLS s'appliquent). Peut être relancé sans risque.

create index if not exists follows_to on follows (to_id);
create index if not exists hypes_uid on hypes (uid, created_at desc);
create index if not exists clips_uid on clips (uid, created_at desc);

-- les Hypes de chaque clip en nombres : total, dernières 24 h, 1 à 3 jours, 3 à 7 jours (une Super Hype compte pour 3).
-- Sans liste : les 500 clips les plus récents, les mêmes que ceux que charge l'appli.
create or replace function hypes_resume(ids uuid[] default null)
returns table (c uuid, n int, j1 int, j3 int, j7 int)
language sql stable security invoker set search_path = public as $$
  select h.clip_id, sum(h.w)::int,
    coalesce(sum(h.w) filter (where h.created_at > now() - interval '1 day'), 0)::int,
    coalesce(sum(h.w) filter (where h.created_at <= now() - interval '1 day' and h.created_at > now() - interval '3 days'), 0)::int,
    coalesce(sum(h.w) filter (where h.created_at <= now() - interval '3 days' and h.created_at > now() - interval '7 days'), 0)::int
  from hypes h
  where h.clip_id in (select k.id from clips k where ids is null or k.id = any(ids) order by k.created_at desc limit 500)
  group by h.clip_id;
$$;

-- abonnés et abonnements de quelques joueurs (100 au plus)
create or replace function joueurs_compte(ids uuid[])
returns table (id uuid, abonnes int, suivis int)
language sql stable security invoker set search_path = public as $$
  select i, (select count(*) from follows f where f.to_id = i)::int, (select count(*) from follows f where f.from_id = i)::int
  from unnest(ids[1:100]) i;
$$;

-- minuscules et sans accents, comme norm() dans js/app.js
create or replace function sans_accent(t text) returns text
language sql immutable security invoker set search_path = public as $$
  select translate(lower(coalesce(t, '')), 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy');
$$;

-- recherche de joueurs : chaque mot doit se trouver dans le nom, le pseudo, la bio ou (avec un compte) les pseudos de jeu.
-- Sans texte : les joueurs les plus suivis.
create or replace function chercher_joueurs(q text default '', n int default 30)
returns table (id uuid, abonnes int)
language plpgsql stable security invoker set search_path = public as $$
declare mots text[] := array(select m from regexp_split_to_table(left(sans_accent(q), 60), '[\s@#]+') m where m <> '');
begin
  n := least(greatest(coalesce(n, 30), 1), 50);
  if auth.uid() is null then -- les visiteurs n'ont pas le droit de lire les pseudos de jeu
    return query select p.id, (select count(*) from follows f where f.to_id = p.id)::int a from profiles p
      where not exists (select 1 from unnest(mots) m where strpos(sans_accent(p.name || ' ' || p.handle || ' ' || coalesce(p.bio, '')), m) = 0)
      order by a desc, p.created_at limit n;
  else
    return query select p.id, (select count(*) from follows f where f.to_id = p.id)::int a from profiles p
      where not p.banned and not exists (select 1 from unnest(mots) m
        where strpos(sans_accent(p.name || ' ' || p.handle || ' ' || coalesce(p.bio, '') || ' ' || coalesce((select string_agg(v, ' ') from jsonb_each_text(case when jsonb_typeof(p.tags) = 'object' then p.tags else '{}'::jsonb end) t(k, v)), '')), m) = 0)
      order by a desc, p.created_at limit n;
  end if;
end $$;

-- les clips qu'un joueur a hypés (les 200 derniers), et s'il était parmi les 3 premiers (« Repéré »)
create or replace function hypes_joueur(j uuid)
returns table (c uuid, premier boolean)
language sql stable security invoker set search_path = public as $$
  select h.clip_id, (select count(*) from hypes a where a.clip_id = h.clip_id and (a.created_at, a.uid) < (h.created_at, h.uid)) < 3
  from hypes h join clips k on k.id = h.clip_id
  where h.uid = j order by h.created_at desc limit 200;
$$;

-- nombre de membres de chaque QG visible
create or replace function qg_compte()
returns table (hub_id uuid, membres int)
language sql stable security invoker set search_path = public as $$
  select m.hub_id, count(*)::int from hub_members m group by m.hub_id;
$$;

grant execute on function hypes_resume(uuid[]), joueurs_compte(uuid[]), sans_accent(text), chercher_joueurs(text, int), hypes_joueur(uuid) to anon, authenticated;
revoke all on function qg_compte() from public, anon;
grant execute on function qg_compte() to authenticated;
