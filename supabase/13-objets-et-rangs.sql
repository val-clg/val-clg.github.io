-- Klutchy : rangs plus durs, tampons de clip et nouveaux objets (décembre 2026). Peut être relancé sans risque.
-- 1. Rangs des clips : Rare à 3 Hypes, Épique à 15, Légendaire à 50 (avant : 1, 5, 15). Mêmes seuils que TIERS dans js/app.js.
-- 2. Nouveau cosmétique « tampon de clip » (clé « sign » de profiles.cosmetics) : un tampon posé sur tes clips dans le fil.
-- 3. Nouveaux cadres, bannières, titres et tampons, chacun gagné par un objectif (js/objets.js et css/objets.css pour le dessin).

-- 1. progression des objectifs « Fais monter un clip au rang Épique / Légendaire »
CREATE OR REPLACE FUNCTION public.quest_metric(u uuid, m text, since timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n integer := 0;
begin
  case m
    when 'login' then n := 1;
    when 'level' then select lvl_of(xp) into n from profiles where id = u;
    when 'likes_given' then select count(*) into n from likes where uid = u and created_at >= since;
    when 'hypes_given' then select count(*) into n from hypes where uid = u and created_at >= since;
    when 'comments' then select count(*) into n from comments where uid = u and created_at >= since;
    when 'clips' then select count(*) into n from clips where uid = u and created_at >= since;
    when 'night_clip' then select count(*) into n from clips where uid = u and created_at >= since
                            and extract(hour from created_at at time zone 'Europe/Paris') < 5;
    when 'follows' then select count(*) into n from follows where from_id = u and created_at >= since;
    when 'followers' then select count(*) into n from follows where to_id = u and created_at >= since;
    when 'likes_got' then select count(*) into n from likes l join clips c on c.id = l.clip_id where c.uid = u and l.created_at >= since;
    when 'hypes_got' then select count(*) into n from hypes h join clips c on c.id = h.clip_id where c.uid = u and h.created_at >= since;
    when 'views_got' then select coalesce(sum(views), 0) into n from clips where uid = u;
    when 'games' then select count(distinct game) into n from clips where uid = u;
    when 'epic_clip' then select count(*) into n from clips c where c.uid = u and (select count(*) from hypes h where h.clip_id = c.id) >= 15;
    when 'legend_clip' then select count(*) into n from clips c where c.uid = u and (select count(*) from hypes h where h.clip_id = c.id) >= 50;
    when 'msgs' then
      select (select count(*) from messages where uid = u and not sys and created_at >= since)
           + (select count(*) from hub_messages where uid = u and created_at >= since)
           + (select count(*) from lobby_messages where uid = u and created_at >= since) into n;
    when 'lobbies' then select count(*) into n from lobby_members where uid = u and joined_at >= since;
    when 'hubs' then select count(*) into n from hub_members where uid = u and joined_at >= since;
    when 'boosts_used' then select count(*) into n from boosts where uid = u and starts_at >= since;
    when 'cosmetics' then select count(*) into n from inventory where uid = u and item not like 'boost_%' and qty > 0;
    when 'logins' then select count(*) into n from quest_claims where uid = u and quest_id = 'd_login' and claimed_at >= since;
    when 'quests_day' then select count(*) into n from quest_claims qc join quests q on q.id = qc.quest_id
                           where qc.uid = u and q.period = 'day' and q.metric <> 'quests_day' and qc.claimed_at >= since;
    when 'quests_week' then select count(*) into n from quest_claims qc join quests q on q.id = qc.quest_id
                           where qc.uid = u and q.period = 'week' and q.metric <> 'quests_week' and qc.claimed_at >= since;
    else n := 0;
  end case;
  return coalesce(n, 0);
end $function$;

-- 2. les cosmétiques portés : on ne garde que ce qu'on possède (ajout de « sign »)
CREATE OR REPLACE FUNCTION public.profiles_keep_xp()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare k text; v text; clean jsonb := '{}'::jsonb; arr jsonb;
begin
  if coalesce(current_setting('klutchy.reward', true), '') <> 'on' and coalesce(auth.role(), '') in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then new.xp := 0; else new.xp := old.xp; end if;
  end if;
  if jsonb_typeof(new.cosmetics) <> 'object' then new.cosmetics := '{}'::jsonb; end if;
  for k, v in select key, value from jsonb_each_text(new.cosmetics) loop
    if k in ('frame', 'title', 'banner', 'color', 'pad', 'hype', 'join', 'card', 'sign') and v is not null and v <> ''
       and exists (select 1 from inventory i where i.uid = new.id and i.item = v and i.qty > 0) then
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
end $function$;

-- 3. objectifs qui donnent les nouveaux objets
insert into quests (id, period, cat, label, metric, goal, xp, item, qty, diff, sort) values
  -- cadres
  ('c_like500',     'once', 'Social',   'Like 500 clips', 'likes_given', 500, 400, 'f_scotch', 1, 3, 20),
  ('c_games25',     'once', 'Créateur', 'Publie des clips sur 25 jeux différents', 'games', 25, 900, 'f_cartouche', 1, 4, 20),
  ('l_70',          'once', 'Niveau',   'Atteins le niveau 70', 'level', 70, 0, 'f_pv', 1, 4, 70),
  -- bannières
  ('c_lobby25',     'once', 'Social',   'Rejoins 25 lobbies', 'lobbies', 25, 500, 'b_manche', 1, 3, 21),
  ('c_login60',     'once', 'Fidélité', 'Viens 60 jours', 'logins', 60, 900, 'b_continue', 1, 4, 20),
  ('c_views250k',   'once', 'Audience', 'Atteins 250 000 vues au total', 'views_got', 250000, 3000, 'b_record', 1, 4, 20),
  -- titres
  ('c_hub5',        'once', 'Social',   'Rejoins 5 QG', 'hubs', 5, 250, 't_zerolag', 1, 2, 22),
  ('c_fol250',      'once', 'Audience', 'Gagne 250 abonnés', 'followers', 250, 900, 't_remontada', 1, 4, 21),
  ('c_login200',    'once', 'Fidélité', 'Viens 200 jours', 'logins', 200, 2500, 't_inarretable', 1, 4, 21),
  -- tampons de clip (posés sur tes clips dans le fil)
  ('c_clip5',       'once', 'Créateur', 'Publie 5 clips', 'clips', 5, 120, 'sg_oklm', 1, 1, 21),
  ('c_comment100',  'once', 'Social',   'Écris 100 commentaires', 'comments', 100, 250, 'sg_tkt', 1, 2, 23),
  ('c_hypegot50',   'once', 'Hype',     'Reçois 50 Hypes sur tes clips', 'hypes_got', 50, 600, 'sg_carre', 1, 3, 20),
  ('c_cos25',       'once', 'Fidélité',  'Débloque 25 objets', 'cosmetics', 25, 700, 'sg_zeroping', 1, 3, 20),
  ('c_hype500',     'once', 'Hype',     'Distribue 500 Hypes', 'hypes_given', 500, 1500, 'sg_premier', 1, 4, 21),
  ('l_80',          'once', 'Niveau',   'Atteins le niveau 80', 'level', 80, 0, 'sg_impossible', 1, 4, 80)
on conflict (id) do update set period = excluded.period, cat = excluded.cat, label = excluded.label, metric = excluded.metric,
  goal = excluded.goal, xp = excluded.xp, item = excluded.item, qty = excluded.qty, diff = excluded.diff, sort = excluded.sort;

-- l'équipe (@klutchy, @val, @dugg) a tous les objets, comme dans 10-cosmetiques-uniques.sql
insert into inventory (uid, item, qty)
select p.id, i.item, 1 from profiles p
cross join unnest(array['f_scotch', 'f_cartouche', 'f_pv', 'b_manche', 'b_continue', 'b_record', 't_zerolag', 't_remontada', 't_inarretable',
  'sg_oklm', 'sg_tkt', 'sg_carre', 'sg_zeroping', 'sg_premier', 'sg_impossible']) as i(item)
where p.handle in ('klutchy', 'val', 'dugg')
on conflict (uid, item) do update set qty = greatest(inventory.qty, 1), updated_at = now();
