-- Objectifs, XP, inventaire (boosts + cosmétiques) et boosts de clips.
-- À appliquer une fois : supabase db query --remote=<projet> --yes -f supabase/04-objectifs-boosts-cosmetiques.sql
-- Peut être relancé sans risque.
--
-- Principe anti-triche : l'appli ne donne jamais elle-même une récompense.
-- Elle demande à la base (claim_quest), qui recalcule la progression à partir des vraies tables
-- (likes, hypes, clips…) avant d'ajouter l'XP et les objets.

-- ============ XP et cosmétiques portés sur le profil ============
alter table profiles add column if not exists xp integer not null default 0;
alter table profiles add column if not exists cosmetics jsonb not null default '{}'::jsonb;

-- ============ catalogue des objectifs ============
create table if not exists quests (
  id text primary key,
  period text not null check (period in ('day', 'week', 'once')),
  cat text not null default '',
  label text not null,
  metric text not null,
  goal integer not null check (goal > 0),
  xp integer not null default 0,
  item text,                -- objet gagné (boost_rare, f_neon, t_rookie…) ou null
  qty integer not null default 1,
  diff smallint not null default 1, -- 1 facile, 2 moyen, 3 difficile, 4 extrême
  sort smallint not null default 0
);

-- objets gagnés : boosts (consommables) et cosmétiques (gardés à vie)
create table if not exists inventory (
  uid uuid references profiles on delete cascade,
  item text not null,
  qty integer not null default 0 check (qty >= 0),
  updated_at timestamptz not null default now(),
  primary key (uid, item)
);

-- objectifs déjà récupérés (period_key = jour, semaine ou 'once')
create table if not exists quest_claims (
  uid uuid references profiles on delete cascade,
  quest_id text references quests on delete cascade,
  period_key text not null,
  claimed_at timestamptz not null default now(),
  primary key (uid, quest_id, period_key)
);

-- boosts posés sur des clips : un clip boosté remonte dans « Pour toi » jusqu'à ends_at
create table if not exists boosts (
  id uuid primary key default gen_random_uuid(),
  clip_id uuid not null references clips on delete cascade,
  uid uuid not null references profiles on delete cascade,
  tier text not null check (tier in ('rare', 'epique', 'legendaire')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null
);
create index if not exists boosts_clip on boosts (clip_id, ends_at desc);
create index if not exists boosts_ends on boosts (ends_at desc);

alter table quests enable row level security;
alter table inventory enable row level security;
alter table quest_claims enable row level security;
alter table boosts enable row level security;

drop policy if exists "lire" on quests;          create policy "lire" on quests for select to authenticated using (true);
drop policy if exists "le sien" on inventory;    create policy "le sien" on inventory for select to authenticated using (uid = auth.uid());
drop policy if exists "les siens" on quest_claims; create policy "les siens" on quest_claims for select to authenticated using (uid = auth.uid());
drop policy if exists "lire" on boosts;          create policy "lire" on boosts for select to authenticated using (true);
-- aucune règle d'écriture : seules les fonctions ci-dessous écrivent dans ces tables

-- ============ l'XP et les cosmétiques ne se trichent pas ============
-- xp : seules les fonctions de la base le changent. cosmetics : on ne peut porter que ce qu'on possède.
create or replace function profiles_keep_xp() returns trigger language plpgsql security definer set search_path = public as $$
declare k text; v text; clean jsonb := '{}'::jsonb;
begin
  if coalesce(current_setting('klutchy.reward', true), '') <> 'on' and coalesce(auth.role(), '') in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then new.xp := 0; else new.xp := old.xp; end if;
  end if;
  if jsonb_typeof(new.cosmetics) <> 'object' then new.cosmetics := '{}'::jsonb; end if;
  for k, v in select key, value from jsonb_each_text(new.cosmetics) loop
    if k in ('frame', 'title', 'banner', 'color') and v is not null and v <> ''
       and exists (select 1 from inventory i where i.uid = new.id and i.item = v and i.qty > 0) then
      clean := clean || jsonb_build_object(k, v);
    end if;
  end loop;
  new.cosmetics := clean;
  return new;
end $$;
drop trigger if exists profiles_keep_xp on profiles;
create trigger profiles_keep_xp before insert or update on profiles for each row execute function profiles_keep_xp();

-- ============ périodes (heure de Paris) ============
create or replace function quest_since(p text) returns timestamptz language sql stable as $$
  select case p
    when 'day' then date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'
    when 'week' then date_trunc('week', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'
    else '-infinity'::timestamptz end
$$;
create or replace function quest_key(p text) returns text language sql stable as $$
  select case p
    when 'day' then to_char(now() at time zone 'Europe/Paris', 'YYYY-MM-DD')
    when 'week' then to_char(now() at time zone 'Europe/Paris', 'IYYY-"S"IW')
    else 'once' end
$$;

-- ============ progression d'un objectif, calculée depuis les vraies tables ============
create or replace function quest_metric(u uuid, m text, since timestamptz) returns integer
language plpgsql stable security definer set search_path = public as $$
declare n integer := 0;
begin
  case m
    when 'login' then n := 1;
    when 'likes_given' then select count(*) into n from likes where uid = u and created_at >= since;
    when 'hypes_given' then select count(*) into n from hypes where uid = u and created_at >= since;
    when 'comments' then select count(*) into n from comments where uid = u and created_at >= since;
    when 'clips' then select count(*) into n from clips where uid = u and created_at >= since;
    when 'follows' then select count(*) into n from follows where from_id = u and created_at >= since;
    when 'followers' then select count(*) into n from follows where to_id = u and created_at >= since;
    when 'likes_got' then select count(*) into n from likes l join clips c on c.id = l.clip_id where c.uid = u and l.created_at >= since;
    when 'hypes_got' then select count(*) into n from hypes h join clips c on c.id = h.clip_id where c.uid = u and h.created_at >= since;
    when 'views_got' then select coalesce(sum(views), 0) into n from clips where uid = u;
    when 'games' then select count(distinct game) into n from clips where uid = u;
    when 'legend_clip' then select count(*) into n from clips c where c.uid = u and (select count(*) from hypes h where h.clip_id = c.id) >= 15;
    when 'msgs' then
      select (select count(*) from messages where uid = u and not sys and created_at >= since)
           + (select count(*) from hub_messages where uid = u and created_at >= since)
           + (select count(*) from lobby_messages where uid = u and created_at >= since) into n;
    when 'lobbies' then select count(*) into n from lobby_members where uid = u and joined_at >= since;
    when 'hubs' then select count(*) into n from hub_members where uid = u and joined_at >= since;
    when 'boosts_used' then select count(*) into n from boosts where uid = u and starts_at >= since;
    when 'logins' then select count(*) into n from quest_claims where uid = u and quest_id = 'd_login' and claimed_at >= since;
    when 'quests_day' then select count(*) into n from quest_claims qc join quests q on q.id = qc.quest_id
                           where qc.uid = u and q.period = 'day' and q.metric <> 'quests_day' and qc.claimed_at >= since;
    when 'quests_week' then select count(*) into n from quest_claims qc join quests q on q.id = qc.quest_id
                           where qc.uid = u and q.period = 'week' and q.metric <> 'quests_week' and qc.claimed_at >= since;
    else n := 0;
  end case;
  return n;
end $$;
revoke all on function quest_metric(uuid, text, timestamptz) from public, anon, authenticated;

-- tous les objectifs avec ma progression (un seul appel pour l'écran Objectifs)
create or replace function my_quests() returns table (id text, progress integer, claimed boolean)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); q record;
begin
  if me is null then return; end if;
  for q in select * from quests loop
    id := q.id;
    progress := least(q.goal, quest_metric(me, q.metric, quest_since(q.period)));
    claimed := exists (select 1 from quest_claims c where c.uid = me and c.quest_id = q.id and c.period_key = quest_key(q.period));
    return next;
  end loop;
end $$;
revoke all on function my_quests() from public, anon;
grant execute on function my_quests() to authenticated;

-- récupérer la récompense d'un objectif terminé
create or replace function claim_quest(q text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r quests; k text;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select * into r from quests where id = q;
  if not found then raise exception 'unknown_quest'; end if;
  if quest_metric(me, r.metric, quest_since(r.period)) < r.goal then raise exception 'quest_not_done'; end if;
  k := quest_key(r.period);
  insert into quest_claims (uid, quest_id, period_key) values (me, r.id, k) on conflict do nothing;
  if not found then raise exception 'already_claimed'; end if;
  perform set_config('klutchy.reward', 'on', true);
  update profiles set xp = xp + r.xp where id = me;
  perform set_config('klutchy.reward', 'off', true);
  if r.item is not null then
    insert into inventory (uid, item, qty) values (me, r.item, r.qty)
      on conflict (uid, item) do update set qty = case when inventory.item like 'boost_%' then inventory.qty + excluded.qty else greatest(inventory.qty, 1) end, updated_at = now();
  end if;
  return jsonb_build_object('xp', r.xp, 'item', r.item, 'qty', r.qty);
end $$;
revoke all on function claim_quest(text) from public, anon;
grant execute on function claim_quest(text) to authenticated;

-- poser un boost sur un de ses clips : rare 1 h, épique 6 h, légendaire 24 h (s'ajoute au boost en cours)
create or replace function use_boost(clip uuid, tier text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); dur interval; start timestamptz; fin timestamptz;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  dur := case tier when 'rare' then interval '1 hour' when 'epique' then interval '6 hours' when 'legendaire' then interval '24 hours' end;
  if dur is null then raise exception 'unknown_boost'; end if;
  if not exists (select 1 from clips where id = clip and uid = me) then raise exception 'not_your_clip'; end if;
  update inventory set qty = qty - 1, updated_at = now() where uid = me and item = 'boost_' || tier and qty > 0;
  if not found then raise exception 'no_boost'; end if;
  select greatest(now(), coalesce(max(ends_at), now())) into start from boosts where clip_id = clip;
  fin := start + dur;
  insert into boosts (clip_id, uid, tier, starts_at, ends_at) values (clip, me, tier, now(), fin);
  return fin;
end $$;
revoke all on function use_boost(uuid, text) from public, anon;
grant execute on function use_boost(uuid, text) to authenticated;

-- ============ les objectifs ============
-- (relancer ce fichier met à jour le catalogue)
insert into quests (id, period, cat, label, metric, goal, xp, item, qty, diff, sort) values
  -- du jour
  ('d_login',     'day', 'Du jour', 'Passe faire un tour sur Klutchy', 'login', 1, 20, null, 1, 1, 1),
  ('d_like5',     'day', 'Du jour', 'Like 5 clips', 'likes_given', 5, 30, null, 1, 1, 2),
  ('d_hype1',     'day', 'Du jour', 'Mets une Hype sur 1 clip', 'hypes_given', 1, 30, null, 1, 1, 3),
  ('d_comment3',  'day', 'Du jour', 'Commente 3 clips', 'comments', 3, 40, null, 1, 2, 4),
  ('d_post1',     'day', 'Du jour', 'Publie 1 clip', 'clips', 1, 60, null, 1, 2, 5),
  ('d_combo',     'day', 'Du jour', 'Termine 4 objectifs du jour', 'quests_day', 4, 50, 'boost_rare', 1, 3, 6),
  -- de la semaine
  ('w_logins',    'week', 'Semaine', 'Viens 5 jours dans la semaine', 'logins', 5, 100, 'boost_rare', 1, 2, 1),
  ('w_like30',    'week', 'Semaine', 'Like 30 clips', 'likes_given', 30, 100, null, 1, 2, 2),
  ('w_social20',  'week', 'Semaine', 'Envoie 20 messages (privés, QG ou lobbies)', 'msgs', 20, 80, null, 1, 2, 3),
  ('w_lobby2',    'week', 'Semaine', 'Rejoins 2 lobbies', 'lobbies', 2, 80, null, 1, 2, 4),
  ('w_hype10',    'week', 'Semaine', 'Mets une Hype sur 10 clips', 'hypes_given', 10, 150, 'boost_epique', 1, 3, 5),
  ('w_post3',     'week', 'Semaine', 'Publie 3 clips', 'clips', 3, 150, 'boost_epique', 1, 3, 6),
  ('w_likes50',   'week', 'Semaine', 'Récolte 50 j''aime sur tes clips', 'likes_got', 50, 250, 'boost_legendaire', 1, 4, 7),
  -- carrière : créateur
  ('c_clip1',     'once', 'Créateur', 'Publie ton premier clip', 'clips', 1, 50, 't_rookie', 1, 1, 1),
  ('c_clip10',    'once', 'Créateur', 'Publie 10 clips', 'clips', 10, 200, 'f_neon', 1, 2, 2),
  ('c_games3',    'once', 'Créateur', 'Publie des clips sur 3 jeux différents', 'games', 3, 150, 't_polyvalent', 1, 2, 3),
  ('c_clip50',    'once', 'Créateur', 'Publie 50 clips', 'clips', 50, 600, 'b_topo', 1, 4, 4),
  -- carrière : hype et rangs
  ('c_hype25',    'once', 'Hype', 'Distribue 25 Hypes', 'hypes_given', 25, 200, 't_hype', 1, 2, 1),
  ('c_hypegot20', 'once', 'Hype', 'Reçois 20 Hypes sur tes clips', 'hypes_got', 20, 300, 'f_prism', 1, 3, 2),
  ('c_legend',    'once', 'Hype', 'Fais monter un clip au rang Légendaire', 'legend_clip', 1, 800, 'f_legend', 1, 4, 3),
  -- carrière : audience
  ('c_views1k',   'once', 'Audience', 'Atteins 1 000 vues au total', 'views_got', 1000, 250, 't_viral', 1, 2, 1),
  ('c_fol10',     'once', 'Audience', 'Gagne 10 abonnés', 'followers', 10, 200, 'n_ice', 1, 2, 2),
  ('c_fol100',    'once', 'Audience', 'Gagne 100 abonnés', 'followers', 100, 500, 'b_scan', 1, 3, 3),
  ('c_views10k',  'once', 'Audience', 'Atteins 10 000 vues au total', 'views_got', 10000, 800, 'n_sunset', 1, 4, 4),
  -- carrière : social
  ('c_follow10',  'once', 'Social', 'Abonne-toi à 10 joueurs', 'follows', 10, 100, 'b_grid', 1, 1, 1),
  ('c_comment50', 'once', 'Social', 'Écris 50 commentaires', 'comments', 50, 250, 't_bavard', 1, 2, 2),
  ('c_msgs200',   'once', 'Social', 'Envoie 200 messages', 'msgs', 200, 300, 'n_violet', 1, 3, 3),
  ('c_hub1',      'once', 'Social', 'Rejoins un QG', 'hubs', 1, 60, 't_squad', 1, 1, 4),
  -- carrière : fidélité
  ('c_login7',    'once', 'Fidélité', 'Viens 7 jours', 'logins', 7, 150, 'f_pixel', 1, 2, 1),
  ('c_login30',   'once', 'Fidélité', 'Viens 30 jours', 'logins', 30, 500, 'b_carbon', 1, 3, 2),
  ('c_boost1',    'once', 'Fidélité', 'Booste un de tes clips', 'boosts_used', 1, 80, 't_booster', 1, 1, 3),
  ('c_login100',  'once', 'Fidélité', 'Viens 100 jours', 'logins', 100, 1500, 't_legende', 1, 4, 4)
on conflict (id) do update set period = excluded.period, cat = excluded.cat, label = excluded.label, metric = excluded.metric,
  goal = excluded.goal, xp = excluded.xp, item = excluded.item, qty = excluded.qty, diff = excluded.diff, sort = excluded.sort;
