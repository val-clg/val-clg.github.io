-- Parrainage (19 décembre 2026) : chaque joueur a un lien d'invitation (?ref=son @). Un nouveau compte (moins de 7 jours)
-- qui arrive par ce lien est compté pour celui qui l'a invité. 1 ami = titre « Recruteur », 3 amis = cadre « Escouade »
-- (introuvable autrement). Peut être relancé sans risque.

create table if not exists referrals (
  uid uuid primary key references profiles(id) on delete cascade,   -- le nouveau venu (une seule fois)
  by uuid not null references profiles(id) on delete cascade,       -- celui qui l'a invité
  created_at timestamptz not null default now(),
  check (uid <> by)
);
create index if not exists referrals_by on referrals(by);
alter table referrals enable row level security;
drop policy if exists "mes parrainages" on referrals;
create policy "mes parrainages" on referrals for select to authenticated using (by = auth.uid() or uid = auth.uid());
revoke insert, update, delete on referrals from anon, authenticated;
grant select on referrals to authenticated;

-- notification « @x a rejoint Klutchy grâce à toi »
alter table notifs drop constraint if exists notifs_type_check;
alter table notifs add constraint notifs_type_check check (type in ('like', 'comment', 'hype', 'follow', 'cmlike', 'lobby', 'referral'));

-- appelée par l'appli juste après l'inscription, avec le @ trouvé dans le lien
create or replace function claim_referral(code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); host uuid; born timestamptz;
begin
  if me is null or code is null then return false; end if;
  select created_at into born from auth.users where id = me;
  if born is null or born < now() - interval '7 days' then return false; end if;  -- seulement les vrais nouveaux comptes
  select id into host from profiles where lower(handle) = lower(ltrim(trim(code), '@')) and not coalesce(banned, false);
  if host is null or host = me then return false; end if;
  insert into referrals (uid, by) values (me, host) on conflict (uid) do nothing;
  if not found then return false; end if;
  insert into notifs (to_id, from_id, type) values (host, me, 'referral');
  return true;
end $$;
revoke all on function claim_referral(text) from public, anon;
grant execute on function claim_referral(text) to authenticated;

-- compteur des objectifs : nouvelle mesure « referrals » (le reste est la fonction en ligne au 19 décembre 2026)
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
    when 'referrals' then select count(*) into n from referrals where by = u and created_at >= since;
    else n := 0;
  end case;
  return coalesce(n, 0);
end $function$;
revoke all on function quest_metric(uuid, text, timestamptz) from public, anon, authenticated;

insert into quests (id, period, cat, label, metric, goal, xp, item, qty, diff, sort) values
  ('c_ref1', 'once', 'Social', 'Fais venir un ami sur Klutchy avec ton lien', 'referrals', 1, 150, 't_recruteur', 1, 2, 30),
  ('c_ref3', 'once', 'Social', 'Fais venir 3 amis sur Klutchy avec ton lien', 'referrals', 3, 600, 'f_escouade', 1, 3, 31)
on conflict (id) do update set period = excluded.period, cat = excluded.cat, label = excluded.label, metric = excluded.metric,
  goal = excluded.goal, xp = excluded.xp, item = excluded.item, qty = excluded.qty, diff = excluded.diff, sort = excluded.sort;

-- l'équipe (@klutchy, @val, @dugg) a tous les objets, comme dans 10-cosmetiques-uniques.sql
insert into inventory (uid, item, qty)
select p.id, i.item, 1 from profiles p cross join unnest(array['t_recruteur', 'f_escouade']) as i(item)
where p.handle in ('klutchy', 'val', 'dugg')
on conflict (uid, item) do update set qty = greatest(inventory.qty, 1), updated_at = now();
