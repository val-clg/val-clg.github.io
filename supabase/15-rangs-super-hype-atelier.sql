-- Rangs, « Repéré par », Super Hype, Atelier d'écusson et outils de montage (23 décembre 2026)
-- 1. Un clip qui change de rang prévient son auteur (notification « rank »), une seule fois par rang.
-- 2. « Repéré par » : les 3 premiers joueurs à avoir hypé un clip. S'il devient Épique ou Légendaire, ils sont prévenus
--    (notification « find ») et c'est compté dans leurs trouvailles.
-- 3. Super Hype : un objet gagné chaque semaine, qui compte pour 3 Hypes (hypes.w = 3) et ne se reprend pas.
-- 4. Pièces de l'Atelier (x_…) et outils de montage (u_ralenti, u_zoom, u_texte), à gagner dans les objectifs.
-- À appliquer AVANT de publier la version 102 de l'appli, qui lit hypes.w. Peut être relancé sans risque.
-- Les seuils (3, 15, 50) sont les mêmes que TIERS dans js/app.js.

alter table hypes add column if not exists w smallint not null default 1;
alter table hypes drop constraint if exists hypes_w_check;
alter table hypes add constraint hypes_w_check check (w in (1, 3));

create or replace function clip_hypes(c uuid) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(w), 0)::int from hypes where clip_id = c;
$$;
-- la place d'un joueur parmi ceux qui ont hypé ce clip (1 = le premier)
create or replace function hype_place(c uuid, u uuid) returns integer
language sql stable security definer set search_path = public as $$
  select 1 + count(*)::int from hypes x join hypes m on m.clip_id = x.clip_id and m.uid = u
   where x.clip_id = c and (x.created_at, x.uid) < (m.created_at, m.uid);
$$;
revoke all on function clip_hypes(uuid) from public, anon, authenticated;
revoke all on function hype_place(uuid, uuid) from public, anon, authenticated;

-- 3 Hypes par 24 h, jamais sur son propre clip. L'heure et le poids sont fixés ici : l'appli ne peut ni antidater
-- une Hype (pour passer premier ou contourner la limite), ni se donner une Super Hype.
create or replace function check_hype() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from clips where id = new.clip_id and uid = new.uid) then
    raise exception 'own_clip';
  end if;
  new.created_at := now();
  if coalesce(current_setting('klutchy.super', true), '') = 'on' then new.w := 3; return new; end if;
  new.w := 1;
  -- les 3 Hypes reviennent à minuit, heure de Paris (30 décembre 2026)
  if (select count(*) from hypes where uid = new.uid and w = 1 and created_at >= quest_since('day')) >= 3 then
    raise exception 'hype_limit';
  end if;
  return new;
end $$;

-- une Super Hype est dépensée : elle reste
drop policy if exists "unhyper" on hypes;
create policy "unhyper" on hypes for delete to authenticated using (uid = auth.uid() and w = 1);

alter table notifs drop constraint if exists notifs_type_check;
alter table notifs add constraint notifs_type_check check (type in ('like', 'comment', 'hype', 'follow', 'cmlike', 'lobby', 'referral', 'rank', 'find'));

create or replace function rank_on_hype() returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid; total int; avant int; rang text;
begin
  select uid into owner from clips where id = new.clip_id;
  if owner is null then return new; end if;
  total := clip_hypes(new.clip_id);
  avant := total - new.w + case when tg_op = 'UPDATE' then old.w else 0 end;
  rang := case when avant < 50 and total >= 50 then 'legendaire' when avant < 15 and total >= 15 then 'epique' when avant < 3 and total >= 3 then 'rare' end;
  if rang is null or exists (select 1 from notifs where type = 'rank' and clip_id = new.clip_id and text = rang) then return new; end if;
  insert into notifs (to_id, from_id, type, clip_id, text) values (owner, new.uid, 'rank', new.clip_id, rang);
  if rang <> 'rare' then
    insert into notifs (to_id, from_id, type, clip_id, text)
    select h.uid, owner, 'find', new.clip_id, rang from (select uid from hypes where clip_id = new.clip_id order by created_at, uid limit 3) h where h.uid <> owner;
  end if;
  return new;
end $$;
drop trigger if exists hypes_rank on hypes;
create trigger hypes_rank after insert or update of w on hypes for each row execute function rank_on_hype();

-- la notification d'une Super Hype le dit dès le départ : l'appli de l'auteur ajoute 3 Hypes au clip, et non 1
create or replace function notif_super() returns trigger language plpgsql set search_path = public as $$
begin
  if new.type = 'hype' and coalesce(current_setting('klutchy.super', true), '') = 'on' then new.text := 'super'; end if;
  return new;
end $$;
drop trigger if exists notifs_super on notifs;
create trigger notifs_super before insert on notifs for each row execute function notif_super();

-- dépenser une Super Hype ; une Hype déjà mise sur ce clip devient Super (et rend sa place dans la limite du jour)
create or replace function super_hype(clip uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); owner uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from profiles where id = me and banned) then raise exception 'banned'; end if;
  select uid into owner from clips where id = clip and not hidden;
  if owner is null then raise exception 'unknown_clip'; end if;
  if owner = me then raise exception 'own_clip'; end if;
  if exists (select 1 from hypes where clip_id = clip and uid = me and w = 3) then raise exception 'already_super'; end if;
  update inventory set qty = qty - 1, updated_at = now() where uid = me and item = 'super_hype' and qty > 0;
  if not found then raise exception 'no_super'; end if;
  perform set_config('klutchy.super', 'on', true);
  insert into hypes (clip_id, uid, w) values (clip, me, 3) on conflict (clip_id, uid) do update set w = 3;
  perform set_config('klutchy.super', 'off', true);
  update notifs set text = 'super' where type = 'hype' and from_id = me and clip_id = clip;
  return clip_hypes(clip);
end $$;
revoke all on function super_hype(uuid) from public, anon;
grant execute on function super_hype(uuid) to authenticated;

-- le Classement compte le poids des Hypes
create or replace function public.classement(depuis timestamptz default null, jeux text[] default null, n int default 30)
returns table (clip_id uuid, hypes bigint, likes bigint)
language sql stable security invoker set search_path = public as $$
  select c.id,
    (select coalesce(sum(h.w), 0) from hypes h where h.clip_id = c.id and (depuis is null or h.created_at >= depuis))::bigint as hypes,
    (select count(*) from likes l where l.clip_id = c.id) as likes
  from clips c
  where (jeux is null or c.game = any(jeux))
    and (depuis is null or c.created_at >= depuis
         or exists (select 1 from hypes h where h.clip_id = c.id and h.created_at >= depuis))
  order by 2 desc, 3 desc, c.views desc nulls last, c.created_at desc
  limit least(greatest(coalesce(n, 30), 1), 100);
$$;
grant execute on function public.classement(timestamptz, text[], int) to anon, authenticated;

-- compteur des objectifs : poids des Hypes et nouvelle mesure « finds » (le reste est la fonction en ligne au 23 décembre 2026)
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
    when 'hypes_got' then select coalesce(sum(h.w), 0) into n from hypes h join clips c on c.id = h.clip_id where c.uid = u and h.created_at >= since;
    when 'views_got' then select coalesce(sum(views), 0) into n from clips where uid = u;
    when 'games' then select count(distinct game) into n from clips where uid = u;
    when 'epic_clip' then select count(*) into n from clips c where c.uid = u and (select coalesce(sum(h.w), 0) from hypes h where h.clip_id = c.id) >= 15;
    when 'legend_clip' then select count(*) into n from clips c where c.uid = u and (select coalesce(sum(h.w), 0) from hypes h where h.clip_id = c.id) >= 50;
    when 'msgs' then
      select (select count(*) from messages where uid = u and not sys and created_at >= since)
           + (select count(*) from hub_messages where uid = u and created_at >= since)
           + (select count(*) from lobby_messages where uid = u and created_at >= since) into n;
    when 'lobbies' then select count(*) into n from lobby_members where uid = u and joined_at >= since;
    when 'hubs' then select count(*) into n from hub_members where uid = u and joined_at >= since;
    when 'boosts_used' then select count(*) into n from boosts where uid = u and starts_at >= since;
    when 'cosmetics' then select count(*) into n from inventory where uid = u and item not like 'boost_%' and item <> 'super_hype' and qty > 0;
    when 'logins' then select count(*) into n from quest_claims where uid = u and quest_id = 'd_login' and claimed_at >= since;
    when 'quests_day' then select count(*) into n from quest_claims qc join quests q on q.id = qc.quest_id
                           where qc.uid = u and q.period = 'day' and q.metric <> 'quests_day' and qc.claimed_at >= since;
    when 'quests_week' then select count(*) into n from quest_claims qc join quests q on q.id = qc.quest_id
                           where qc.uid = u and q.period = 'week' and q.metric <> 'quests_week' and qc.claimed_at >= since;
    when 'referrals' then select count(*) into n from referrals where by = u and created_at >= since;
    when 'finds' then select count(*) into n from hypes h join clips c on c.id = h.clip_id
                       where h.uid = u and not c.hidden and clip_hypes(h.clip_id) >= 15 and hype_place(h.clip_id, u) <= 3;
    else n := 0;
  end case;
  return coalesce(n, 0);
end $function$;
revoke all on function quest_metric(uuid, text, timestamptz) from public, anon, authenticated;

-- récupérer un objectif : les Super Hypes s'additionnent, comme les boosts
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
      on conflict (uid, item) do update set qty = case when inventory.item like 'boost_%' or inventory.item = 'super_hype' then inventory.qty + excluded.qty else greatest(inventory.qty, 1) end, updated_at = now();
  end if;
  return jsonb_build_object('xp', r.xp, 'item', r.item, 'qty', r.qty);
end $$;

-- la Super Hype de la semaine
update quests set item = 'super_hype', qty = 1 where id = 'w_like30';

insert into quests (id, period, cat, label, metric, goal, xp, item, qty, diff, sort) values
  -- outils de montage
  ('c_mtexte',   'once', 'Montage', 'Publie 2 clips',                       'clips', 2, 60, 'u_texte', 1, 1, 1),
  ('c_mzoom',    'once', 'Montage', 'Reçois 3 Hypes sur tes clips',         'hypes_got', 3, 80, 'u_zoom', 1, 1, 2),
  ('c_mralenti', 'once', 'Montage', 'Viens 5 jours',                        'logins', 5, 100, 'u_ralenti', 1, 2, 3),
  -- trouvailles
  ('c_find1',    'once', 'Trouvailles', 'Hype parmi les 3 premiers un clip qui devient Épique', 'finds', 1, 200, 'x_cible', 1, 2, 1),
  ('c_find3',    'once', 'Trouvailles', 'Repère 3 clips qui deviennent Épiques', 'finds', 3, 400, 't_denicheur', 1, 3, 2),
  ('c_find10',   'once', 'Trouvailles', 'Repère 10 clips qui deviennent Épiques', 'finds', 10, 1000, 'x_couronne', 1, 4, 3),
  -- pièces de l'Atelier
  ('c_xeclair',  'once', 'Atelier', 'Distribue 5 Hypes',                    'hypes_given', 5, 40, 'x_eclair', 1, 1, 1),
  ('c_xchevron', 'once', 'Atelier', 'Viens 3 jours',                        'logins', 3, 40, 'x_chevrons', 1, 1, 2),
  ('c_xfantome', 'once', 'Atelier', 'Écris 10 commentaires',                'comments', 10, 50, 'x_fantome', 1, 1, 3),
  ('c_xdamier',  'once', 'Atelier', 'Publie 4 clips',                       'clips', 4, 80, 'x_damier', 1, 2, 4),
  ('c_xdouble',  'once', 'Atelier', 'Rejoins 3 lobbies',                    'lobbies', 3, 80, 'x_double', 1, 2, 5),
  ('c_xflamme',  'once', 'Atelier', 'Reçois 5 Hypes sur tes clips',         'hypes_got', 5, 80, 'x_flamme', 1, 2, 6),
  ('c_xrayons',  'once', 'Atelier', 'Gagne 5 abonnés',                      'followers', 5, 80, 'x_rayons', 1, 2, 7),
  ('c_xcrane',   'once', 'Atelier', 'Récolte 25 j''aime sur tes clips',     'likes_got', 25, 120, 'x_crane', 1, 2, 8),
  ('c_xor',      'once', 'Atelier', 'Fais monter 2 clips au rang Épique',   'epic_clip', 2, 400, 'x_or', 1, 3, 9),
  ('c_xholo',    'once', 'Atelier', 'Fais monter 2 clips au rang Légendaire', 'legend_clip', 2, 1000, 'x_holo', 1, 4, 10)
on conflict (id) do update set period = excluded.period, cat = excluded.cat, label = excluded.label, metric = excluded.metric,
  goal = excluded.goal, xp = excluded.xp, item = excluded.item, qty = excluded.qty, diff = excluded.diff, sort = excluded.sort;

-- l'équipe (@klutchy, @val, @dugg) a tous les objets, comme dans 10-cosmetiques-uniques.sql, et une Super Hype pour essayer
insert into inventory (uid, item, qty)
select p.id, i.item, 1 from profiles p cross join unnest(array['super_hype', 'u_texte', 'u_zoom', 'u_ralenti', 't_denicheur', 'x_cible', 'x_couronne',
  'x_eclair', 'x_chevrons', 'x_fantome', 'x_damier', 'x_double', 'x_flamme', 'x_rayons', 'x_crane', 'x_or', 'x_holo']) as i(item)
where p.handle in ('klutchy', 'val', 'dugg')
on conflict (uid, item) do nothing;
