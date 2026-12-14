-- Plus de récompenses : nouveaux objectifs de carrière et récompenses aux paliers de niveau.
-- À appliquer après 04-objectifs-boosts-cosmetiques.sql :
--   supabase db query --remote=<projet> --yes -f supabase/05-plus-de-recompenses-niveaux.sql
-- Peut être relancé sans risque.

-- niveau à partir de l'XP (même calcul que l'appli : 100 XP pour le niveau 2, puis 50 de plus à chaque niveau)
create or replace function lvl_of(x integer) returns integer language plpgsql immutable as $$
declare lv integer := 1; need integer := 100; rest integer := coalesce(x, 0);
begin
  while rest >= need loop rest := rest - need; lv := lv + 1; need := need + 50; end loop;
  return lv;
end $$;

-- nouvelles mesures de progression
create or replace function quest_metric(u uuid, m text, since timestamptz) returns integer
language plpgsql stable security definer set search_path = public as $$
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
    when 'epic_clip' then select count(*) into n from clips c where c.uid = u and (select count(*) from hypes h where h.clip_id = c.id) >= 5;
    when 'legend_clip' then select count(*) into n from clips c where c.uid = u and (select count(*) from hypes h where h.clip_id = c.id) >= 15;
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
end $$;
revoke all on function quest_metric(uuid, text, timestamptz) from public, anon, authenticated;

insert into quests (id, period, cat, label, metric, goal, xp, item, qty, diff, sort) values
  -- carrière : nouveaux objectifs
  ('c_like100',    'once', 'Social', 'Like 100 clips', 'likes_given', 100, 150, 'n_corail', 1, 2, 5),
  ('c_comment200', 'once', 'Social', 'Écris 200 commentaires', 'comments', 200, 400, 'n_citron', 1, 3, 6),
  ('c_lobby10',    'once', 'Social', 'Rejoins 10 lobbies', 'lobbies', 10, 300, 'n_lagon', 1, 3, 7),
  ('c_msgs1000',   'once', 'Social', 'Envoie 1 000 messages', 'msgs', 1000, 600, 'f_onde', 1, 4, 8),
  ('c_night',      'once', 'Créateur', 'Publie un clip entre minuit et 5 h', 'night_clip', 1, 80, 't_noctambule', 1, 2, 5),
  ('c_games10',    'once', 'Créateur', 'Publie des clips sur 10 jeux différents', 'games', 10, 400, 'b_circuit', 1, 3, 6),
  ('c_clip100',    'once', 'Créateur', 'Publie 100 clips', 'clips', 100, 1200, 'b_glitch', 1, 4, 7),
  ('c_hype100',    'once', 'Hype', 'Distribue 100 Hypes', 'hypes_given', 100, 400, 't_sniper', 1, 3, 4),
  ('c_epic',       'once', 'Hype', 'Fais monter un clip au rang Épique', 'epic_clip', 1, 300, 't_clutch', 1, 3, 5),
  ('c_hypegot100', 'once', 'Hype', 'Reçois 100 Hypes sur tes clips', 'hypes_got', 100, 900, 'f_braise', 1, 4, 6),
  ('c_legend3',    'once', 'Hype', 'Fais monter 3 clips au rang Légendaire', 'legend_clip', 3, 1500, 't_mvp', 1, 4, 7),
  ('c_likesgot100','once', 'Audience', 'Récolte 100 j''aime sur tes clips', 'likes_got', 100, 250, 'b_diag', 1, 2, 5),
  ('c_fol500',     'once', 'Audience', 'Gagne 500 abonnés', 'followers', 500, 1500, 'n_chrome', 1, 4, 6),
  ('c_views100k',  'once', 'Audience', 'Atteins 100 000 vues au total', 'views_got', 100000, 2000, 'f_eclipse', 1, 4, 7),
  ('c_cos10',      'once', 'Fidélité', 'Débloque 10 cosmétiques', 'cosmetics', 10, 300, 't_collection', 1, 3, 5),
  -- paliers de niveau (l'XP sert à ça : chaque palier donne un objet)
  ('l_2',  'once', 'Niveau', 'Atteins le niveau 2',  'level', 2,  0, 'n_menthe', 1, 1, 2),
  ('l_3',  'once', 'Niveau', 'Atteins le niveau 3',  'level', 3,  0, 'boost_rare', 1, 1, 3),
  ('l_4',  'once', 'Niveau', 'Atteins le niveau 4',  'level', 4,  0, 'f_point', 1, 1, 4),
  ('l_5',  'once', 'Niveau', 'Atteins le niveau 5',  'level', 5,  0, 'b_points', 1, 1, 5),
  ('l_6',  'once', 'Niveau', 'Atteins le niveau 6',  'level', 6,  0, 't_tryhard', 1, 2, 6),
  ('l_8',  'once', 'Niveau', 'Atteins le niveau 8',  'level', 8,  0, 'n_sable', 1, 2, 8),
  ('l_10', 'once', 'Niveau', 'Atteins le niveau 10', 'level', 10, 0, 'f_givre', 1, 2, 10),
  ('l_12', 'once', 'Niveau', 'Atteins le niveau 12', 'level', 12, 0, 'b_lignes', 1, 2, 12),
  ('l_14', 'once', 'Niveau', 'Atteins le niveau 14', 'level', 14, 0, 'boost_epique', 1, 2, 14),
  ('l_15', 'once', 'Niveau', 'Atteins le niveau 15', 'level', 15, 0, 'n_rose', 1, 3, 15),
  ('l_18', 'once', 'Niveau', 'Atteins le niveau 18', 'level', 18, 0, 'f_circuit', 1, 3, 18),
  ('l_20', 'once', 'Niveau', 'Atteins le niveau 20', 'level', 20, 0, 't_veteran', 1, 3, 20),
  ('l_22', 'once', 'Niveau', 'Atteins le niveau 22', 'level', 22, 0, 'b_damier', 1, 3, 22),
  ('l_25', 'once', 'Niveau', 'Atteins le niveau 25', 'level', 25, 0, 'f_orbit', 1, 3, 25),
  ('l_28', 'once', 'Niveau', 'Atteins le niveau 28', 'level', 28, 0, 'boost_legendaire', 1, 3, 28),
  ('l_30', 'once', 'Niveau', 'Atteins le niveau 30', 'level', 30, 0, 'b_soleil', 1, 4, 30),
  ('l_35', 'once', 'Niveau', 'Atteins le niveau 35', 'level', 35, 0, 'n_or', 1, 4, 35),
  ('l_40', 'once', 'Niveau', 'Atteins le niveau 40', 'level', 40, 0, 'f_couronne', 1, 4, 40),
  ('l_45', 'once', 'Niveau', 'Atteins le niveau 45', 'level', 45, 0, 'b_etoiles', 1, 4, 45),
  ('l_50', 'once', 'Niveau', 'Atteins le niveau 50', 'level', 50, 0, 'n_prisme', 1, 4, 50),
  ('l_60', 'once', 'Niveau', 'Atteins le niveau 60', 'level', 60, 0, 't_goat', 1, 4, 60)
on conflict (id) do update set period = excluded.period, cat = excluded.cat, label = excluded.label, metric = excluded.metric,
  goal = excluded.goal, xp = excluded.xp, item = excluded.item, qty = excluded.qty, diff = excluded.diff, sort = excluded.sort;
