-- Cosmétiques 3D, retrait des tampons, des sons de Hype et de l'Atelier, et trois fonctions à débloquer (24 décembre 2026)
-- 1. Les objectifs qui donnaient un tampon (sg_…), un son (s_…) ou une pièce d'Atelier (x_…) donnent maintenant une bannière ou un cadre 3D.
--    Ceux qui avaient l'ancien objet reçoivent le nouveau ; les anciennes lignes d'inventaire restent mais ne comptent plus.
-- 2. « Statistiques » (u_stats) : les vues de chaque jour sont comptées dans clip_vues, lisibles seulement par l'auteur (clip_stats).
-- 3. « Publier plus tard » (u_plustard) : la date d'un clip peut être dans le futur, il reste invisible des autres jusque-là.
-- 4. « Clip en fond de profil » (u_fond) : clé « fond » des cosmétiques, un de ses propres clips.
-- À appliquer AVANT de publier la version 104 de l'appli. Peut être relancé sans risque.

/* ---------- 1. objectifs ---------- */
drop table if exists pg_temp.echange;
create temp table echange (quest text, ancien text, neuf text, cat text, sort int);
insert into echange values
  ('c_xeclair',   'x_eclair',    'b_arcade',    'Hype', 51),
  ('c_xchevron',  'x_chevrons',  'f_ronces',    'Fidélité', 51),
  ('c_xfantome',  'x_fantome',   'b_foret',     'Social', 51),
  ('c_xdamier',   'x_damier',    'b_ruelle',    'Créateur', 51),
  ('c_xdouble',   'x_double',    'b_chambre',   'Social', 52),
  ('c_xflamme',   'x_flamme',    'f_reacteur',  'Hype', 52),
  ('c_xrayons',   'x_rayons',    'b_orbite',    'Social', 53),
  ('c_xcrane',    'x_crane',     'f_anneau',    'Créateur', 52),
  ('c_xor',       'x_or',        'b_lave',      'Créateur', 53),
  ('c_xholo',     'x_holo',      'b_trounoir',  'Créateur', 54),
  ('c_hype10',    's_laser',     'b_glace',     null, null),
  ('l_9',         's_coin',      'f_glace',     null, null),
  ('c_clip5',     'sg_oklm',     'b_scene',     null, null),
  ('c_login14',   's_levelup',   'b_neoville',  null, null),
  ('l_24',        's_arcade',    'b_mercure',   null, null),
  ('c_comment100','sg_tkt',      'f_mercure',   null, null),
  ('c_find1',     'x_cible',     'b_epee',      null, null),
  ('c_hypegot50', 'sg_carre',    'f_lave',      null, null),
  ('c_hype250',   's_corne',     'b_orliquide', null, null),
  ('l_42',        's_boss',      'b_portail',   null, null),
  ('c_cos25',     'sg_zeroping', 'f_orliquide', null, null),
  ('c_find10',    'x_couronne',  'b_dragon',    null, null),
  ('c_hype500',   'sg_premier',  'f_portail',   null, null),
  ('l_80',        'sg_impossible','f_dragon',   null, null);
update quests q set item = e.neuf, qty = 1, cat = coalesce(e.cat, q.cat), sort = coalesce(e.sort, q.sort) from echange e where q.id = e.quest;
insert into inventory (uid, item, qty)
  select i.uid, e.neuf, 1 from inventory i join echange e on e.ancien = i.item where i.qty > 0
  on conflict (uid, item) do nothing;

insert into quests (id, period, cat, label, metric, goal, xp, item, qty, diff, sort) values
  ('c_ustats',    'once', 'Outils', 'Récolte 100 vues sur tes clips', 'views_got', 100, 60, 'u_stats', 1, 1, 1),
  ('c_uplustard', 'once', 'Outils', 'Viens 4 jours', 'logins', 4, 60, 'u_plustard', 1, 1, 2),
  ('c_ufond',     'once', 'Outils', 'Reçois 8 Hypes sur tes clips', 'hypes_got', 8, 100, 'u_fond', 1, 2, 3)
on conflict (id) do update set period = excluded.period, cat = excluded.cat, label = excluded.label, metric = excluded.metric,
  goal = excluded.goal, xp = excluded.xp, item = excluded.item, qty = excluded.qty, diff = excluded.diff, sort = excluded.sort;

-- l'équipe a tous les objets, comme dans 10-cosmetiques-uniques.sql
insert into inventory (uid, item, qty)
select p.id, i.item, 1 from profiles p cross join (select neuf as item from echange union select unnest(array['u_stats', 'u_plustard', 'u_fond'])) i
where p.handle in ('klutchy', 'val', 'dugg')
on conflict (uid, item) do nothing;
drop table pg_temp.echange;

create or replace function a_objet(u uuid, i text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from inventory where uid = u and item = i and qty > 0);
$$;
revoke all on function a_objet(uuid, text) from public, anon, authenticated;

/* ---------- 2. publier plus tard ----------
   La date de publication est fixée ici : maintenant, ou une date choisie si « Publier plus tard » est débloqué
   (30 jours au plus, 5 clips en attente au plus). Une fois publié, la date ne bouge plus. */
create or replace function clips_date() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'UPDATE' then
    if new.created_at is not distinct from old.created_at then return new; end if;
    if old.created_at <= now() then new.created_at := old.created_at; return new; end if;
  elsif new.created_at > now() + interval '1 minute' and (select count(*) from clips where uid = new.uid and created_at > now()) >= 5 then
    raise exception 'trop_programmes';
  end if;
  if new.created_at <= now() + interval '1 minute' then new.created_at := now(); return new; end if;
  if not a_objet(new.uid, 'u_plustard') then raise exception 'pas_debloque'; end if;
  if new.created_at > now() + interval '30 days' then raise exception 'trop_loin'; end if;
  return new;
end $$;
drop trigger if exists clips_date on clips;
create trigger clips_date before insert or update of created_at on clips for each row execute function clips_date();

drop policy if exists "lire" on clips;
create policy "lire" on clips for select to authenticated using ((not hidden and created_at <= now()) or uid = auth.uid() or is_mod());
drop policy if exists "visiteurs" on clips;
create policy "visiteurs" on clips for select to anon using (not hidden and created_at <= now());

/* ---------- 3. statistiques ---------- */
create table if not exists clip_vues (
  clip_id uuid not null references clips(id) on delete cascade,
  jour date not null default (now() at time zone 'Europe/Paris')::date,
  n integer not null default 0,
  primary key (clip_id, jour)
);
alter table clip_vues enable row level security; -- aucune règle : lisible seulement par clip_stats
revoke all on clip_vues from anon, authenticated;

create or replace function add_view(clip uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('respawn.add_view', 'on', true);
  update clips set views = views + 1 where id = clip and created_at <= now();
  if found then
    insert into clip_vues (clip_id, n) values (clip, 1) on conflict (clip_id, jour) do update set n = clip_vues.n + 1;
  end if;
  perform set_config('respawn.add_view', 'off', true);
end $$;
revoke all on function add_view(uuid) from public;
grant execute on function add_view(uuid) to anon, authenticated;

-- les 14 derniers jours d'un de ses clips, et ce qu'il a donné en tout
create or replace function clip_stats(clip uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); c clips; auj date := (now() at time zone 'Europe/Paris')::date;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into c from clips where id = clip and uid = me;
  if not found then raise exception 'unknown_clip'; end if;
  if not a_objet(me, 'u_stats') then raise exception 'pas_debloque'; end if;
  return jsonb_build_object(
    'vues', c.views,
    'jaime', (select count(*) from likes where clip_id = clip),
    'hypes', clip_hypes(clip),
    'commentaires', (select count(*) from comments where clip_id = clip and not hidden),
    'gardes', (select count(*) from saves where clip_id = clip),
    'abonnes', (select count(*) from follows f where f.to_id = me and f.created_at >= c.created_at
                  and exists (select 1 from likes l where l.clip_id = clip and l.uid = f.from_id union all select 1 from hypes h where h.clip_id = clip and h.uid = f.from_id)),
    'moyenne', (select round(avg(views)) from clips where uid = me and created_at <= now()),
    'jours', (select jsonb_agg(jsonb_build_object('j', d::date, 'v', coalesce(v.n, 0),
                'l', (select count(*) from likes l where l.clip_id = clip and (l.created_at at time zone 'Europe/Paris')::date = d::date),
                'h', (select coalesce(sum(h.w), 0) from hypes h where h.clip_id = clip and (h.created_at at time zone 'Europe/Paris')::date = d::date)) order by d)
              from generate_series(greatest(auj - 13, (c.created_at at time zone 'Europe/Paris')::date), auj, interval '1 day') d
              left join clip_vues v on v.clip_id = clip and v.jour = d::date));
end $$;
revoke all on function clip_stats(uuid) from public, anon;
grant execute on function clip_stats(uuid) to authenticated;

/* ---------- 4. cosmétiques portés : plus de son de Hype ni de tampon, et le clip en fond de profil ---------- */
create or replace function profiles_keep_xp() returns trigger language plpgsql security definer set search_path = public as $$
declare k text; v text; clean jsonb := '{}'::jsonb; arr jsonb;
begin
  if coalesce(current_setting('klutchy.reward', true), '') <> 'on' and coalesce(auth.role(), '') in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then new.xp := 0; else new.xp := old.xp; end if;
  end if;
  if jsonb_typeof(new.cosmetics) <> 'object' then new.cosmetics := '{}'::jsonb; end if;
  for k, v in select key, value from jsonb_each_text(new.cosmetics) loop
    if k in ('frame', 'title', 'banner', 'color', 'pad', 'join', 'card') and v is not null and v <> ''
       and exists (select 1 from inventory i where i.uid = new.id and i.item = v and i.qty > 0) then
      clean := clean || jsonb_build_object(k, v);
    end if;
    if k = 'fond' and v is not null and a_objet(new.id, 'u_fond') and exists (select 1 from clips c where c.id::text = v and c.uid = new.id) then
      clean := clean || jsonb_build_object(k, v);
    end if;
  end loop;
  if jsonb_typeof(new.cosmetics -> 'emotes') = 'array' then
    select coalesce(jsonb_agg(distinct e), '[]'::jsonb) into arr
      from jsonb_array_elements_text(new.cosmetics -> 'emotes') e
     where e like 'e\_%' and exists (select 1 from inventory i where i.uid = new.id and i.item = e and i.qty > 0);
    if jsonb_array_length(arr) > 0 then clean := clean || jsonb_build_object('emotes', arr); end if;
  end if;
  if jsonb_typeof(new.cosmetics -> 'pins') = 'array'
     and exists (select 1 from inventory i where i.uid = new.id and i.item = 'u_vitrine' and i.qty > 0) then
    select coalesce(jsonb_agg(p.x order by p.n), '[]'::jsonb) into arr from (
      select t.x, min(t.n) as n from jsonb_array_elements_text(new.cosmetics -> 'pins') with ordinality as t(x, n)
       where exists (select 1 from clips c where c.id::text = t.x and c.uid = new.id)
       group by t.x order by min(t.n) limit 3) p;
    if jsonb_array_length(arr) > 0 then clean := clean || jsonb_build_object('pins', arr); end if;
  end if;
  new.cosmetics := clean;
  return new;
end $$;

/* ---------- compteur des objectifs : un clip programmé compte à sa sortie, les anciens objets ne comptent plus ---------- */
do $maj$
declare f text;
begin
  select pg_get_functiondef('quest_metric(uuid,text,timestamptz)'::regprocedure) into f;
  if position('created_at <= now()' in f) = 0 then
    f := replace(f, 'from clips where uid = u and created_at >= since', 'from clips where uid = u and created_at <= now() and created_at >= since');
    f := replace(f, 'select count(distinct game) into n from clips where uid = u', 'select count(distinct game) into n from clips where uid = u and created_at <= now()');
    f := replace(f, 'item <> ''super_hype'' and qty > 0', 'item <> ''super_hype'' and item !~ ''^(s|sg|x)_'' and qty > 0');
    execute f;
  end if;
end $maj$;
