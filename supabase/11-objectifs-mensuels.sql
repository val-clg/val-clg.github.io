-- Objectifs mensuels : nouvelle période « month » (heure de Paris), à côté de « day », « week » et « once » (permanents).
-- Peut être relancé sans risque.

alter table quests drop constraint if exists quests_period_check;
alter table quests add constraint quests_period_check check (period in ('day', 'week', 'month', 'once'));

create or replace function quest_since(p text) returns timestamptz language sql stable as $$
  select case p
    when 'day' then date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'
    when 'week' then date_trunc('week', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'
    when 'month' then date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'
    else '-infinity'::timestamptz end
$$;
create or replace function quest_key(p text) returns text language sql stable as $$
  select case p
    when 'day' then to_char(now() at time zone 'Europe/Paris', 'YYYY-MM-DD')
    when 'week' then to_char(now() at time zone 'Europe/Paris', 'IYYY-"S"IW')
    when 'month' then to_char(now() at time zone 'Europe/Paris', 'YYYY-"M"MM')
    else 'once' end
$$;

insert into quests (id, period, cat, label, metric, goal, xp, item, qty, diff, sort) values
  ('m_logins',    'month', 'Mois', 'Viens 20 jours dans le mois', 'logins', 20, 300, 'boost_epique', 1, 3, 1),
  ('m_post10',    'month', 'Mois', 'Publie 10 clips', 'clips', 10, 300, 'boost_epique', 1, 3, 2),
  ('m_hype30',    'month', 'Mois', 'Mets une Hype sur 30 clips', 'hypes_given', 30, 250, null, 1, 2, 3),
  ('m_comment40', 'month', 'Mois', 'Commente 40 clips', 'comments', 40, 200, null, 1, 2, 4),
  ('m_lobby8',    'month', 'Mois', 'Rejoins 8 lobbies', 'lobbies', 8, 200, null, 1, 2, 5),
  ('m_hypesgot20','month', 'Mois', 'Reçois 20 Hypes sur tes clips', 'hypes_got', 20, 400, 'boost_legendaire', 1, 4, 6),
  ('m_likes200',  'month', 'Mois', 'Récolte 200 j''aime sur tes clips', 'likes_got', 200, 500, 'boost_legendaire', 1, 4, 7)
on conflict (id) do update set period = excluded.period, cat = excluded.cat, label = excluded.label, metric = excluded.metric,
  goal = excluded.goal, xp = excluded.xp, item = excluded.item, qty = excluded.qty, diff = excluded.diff, sort = excluded.sort;
