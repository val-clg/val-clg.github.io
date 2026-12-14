-- Encore plus de récompenses : emotes, sons de Hype, couleurs de manette, effets d'arrivée en vocal,
-- finitions de carte de joueur et vitrine de 3 clips épinglés sur le profil.
-- À appliquer après 05-plus-de-recompenses-niveaux.sql :
--   supabase db query --remote=<projet> --yes -f supabase/06-emotes-sons-manettes-vitrine.sql
-- Peut être relancé sans risque.

-- On ne peut porter que ce qu'on possède : la base nettoie les cosmétiques à chaque enregistrement.
--   frame, title, banner, color, pad, hype, join, card : un objet possédé
--   emotes : la liste des packs d'emotes possédés (sert à afficher les emotes de chacun)
--   pins   : jusqu'à 3 de ses propres clips, si on a débloqué la Vitrine
create or replace function profiles_keep_xp() returns trigger language plpgsql security definer set search_path = public as $$
declare k text; v text; clean jsonb := '{}'::jsonb; arr jsonb;
begin
  if coalesce(current_setting('klutchy.reward', true), '') <> 'on' and coalesce(auth.role(), '') in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then new.xp := 0; else new.xp := old.xp; end if;
  end if;
  if jsonb_typeof(new.cosmetics) <> 'object' then new.cosmetics := '{}'::jsonb; end if;
  for k, v in select key, value from jsonb_each_text(new.cosmetics) loop
    if k in ('frame', 'title', 'banner', 'color', 'pad', 'hype', 'join', 'card') and v is not null and v <> ''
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
end $$;

insert into quests (id, period, cat, label, metric, goal, xp, item, qty, diff, sort) values
  -- carrière
  ('c_clip3',     'once', 'Créateur', 'Publie 3 clips', 'clips', 3, 80, 'u_vitrine', 1, 1, 2),
  ('c_clip25',    'once', 'Créateur', 'Publie 25 clips', 'clips', 25, 400, 'k_glitch', 1, 3, 4),
  ('c_msgs50',    'once', 'Social', 'Envoie 50 messages', 'msgs', 50, 100, 'e_rage', 1, 1, 3),
  ('c_msgs5000',  'once', 'Social', 'Envoie 5 000 messages', 'msgs', 5000, 1500, 'e_legend', 1, 4, 9),
  ('c_hub3',      'once', 'Social', 'Rejoins 3 QG', 'hubs', 3, 120, 'j_teleport', 1, 2, 4),
  ('c_like500',   'once', 'Social', 'Like 500 clips', 'likes_given', 500, 500, 'p_rouge', 1, 3, 9),
  ('c_lobby25',   'once', 'Social', 'Rejoins 25 lobbies', 'lobbies', 25, 700, 'p_camo', 1, 4, 10),
  ('c_hype10',    'once', 'Hype', 'Distribue 10 Hypes', 'hypes_given', 10, 80, 's_laser', 1, 1, 2),
  ('c_hype250',   'once', 'Hype', 'Distribue 250 Hypes', 'hypes_given', 250, 800, 's_corne', 1, 4, 8),
  ('c_epic3',     'once', 'Hype', 'Fais monter 3 clips au rang Épique', 'epic_clip', 3, 500, 'e_clutch', 1, 3, 6),
  ('c_views50k',  'once', 'Audience', 'Atteins 50 000 vues au total', 'views_got', 50000, 1200, 'k_or', 1, 4, 8),
  ('c_login14',   'once', 'Fidélité', 'Viens 14 jours', 'logins', 14, 250, 's_levelup', 1, 2, 3),
  ('c_cos25',     'once', 'Fidélité', 'Débloque 25 cosmétiques', 'cosmetics', 25, 800, 'p_prisme', 1, 4, 6),
  -- paliers de niveau encore libres
  ('l_7',  'once', 'Niveau', 'Atteins le niveau 7',  'level', 7,  0, 'e_gg', 1, 2, 7),
  ('l_9',  'once', 'Niveau', 'Atteins le niveau 9',  'level', 9,  0, 's_coin', 1, 2, 9),
  ('l_11', 'once', 'Niveau', 'Atteins le niveau 11', 'level', 11, 0, 'p_glacier', 1, 2, 11),
  ('l_13', 'once', 'Niveau', 'Atteins le niveau 13', 'level', 13, 0, 'j_eclair', 1, 2, 13),
  ('l_16', 'once', 'Niveau', 'Atteins le niveau 16', 'level', 16, 0, 'k_givre', 1, 3, 16),
  ('l_19', 'once', 'Niveau', 'Atteins le niveau 19', 'level', 19, 0, 'p_carbone', 1, 3, 19),
  ('l_24', 'once', 'Niveau', 'Atteins le niveau 24', 'level', 24, 0, 's_arcade', 1, 3, 24),
  ('l_26', 'once', 'Niveau', 'Atteins le niveau 26', 'level', 26, 0, 'j_glitch', 1, 3, 26),
  ('l_32', 'once', 'Niveau', 'Atteins le niveau 32', 'level', 32, 0, 'k_holo', 1, 4, 32),
  ('l_38', 'once', 'Niveau', 'Atteins le niveau 38', 'level', 38, 0, 'p_or', 1, 4, 38),
  ('l_42', 'once', 'Niveau', 'Atteins le niveau 42', 'level', 42, 0, 's_boss', 1, 4, 42),
  ('l_55', 'once', 'Niveau', 'Atteins le niveau 55', 'level', 55, 0, 'j_onde', 1, 4, 55)
on conflict (id) do update set period = excluded.period, cat = excluded.cat, label = excluded.label, metric = excluded.metric,
  goal = excluded.goal, xp = excluded.xp, item = excluded.item, qty = excluded.qty, diff = excluded.diff, sort = excluded.sort;
