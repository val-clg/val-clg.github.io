-- ============================================================================
-- Modération : signaler, bloquer, masquer, bannir, formulaire de contact,
-- âge et conditions acceptées, suppression complète du compte.
-- Exigé par l'App Store (règle 1.2) et Google Play pour une appli où les gens publient.
-- Peut être relancé sans risque.
--
-- Donner le rôle de modérateur (seulement en SQL) :
--   update profiles set is_mod = true where handle = 'klutchy';
-- ============================================================================

-- ---------- colonnes ----------
alter table profiles add column if not exists is_mod boolean not null default false;
alter table profiles add column if not exists banned boolean not null default false;
alter table clips add column if not exists hidden boolean not null default false;
alter table comments add column if not exists hidden boolean not null default false;

-- ces colonnes ne se changent pas depuis l'appli : seulement en SQL ou par les fonctions de modération ci-dessous
create or replace function keep_mod_cols() returns trigger language plpgsql as $$
begin
  if coalesce(auth.role(), '') in ('authenticated', 'anon') and coalesce(current_setting('klutchy.mod', true), '') <> 'on' then
    if tg_table_name = 'profiles' then
      if tg_op = 'INSERT' then new.is_mod := false; new.banned := false; else new.is_mod := old.is_mod; new.banned := old.banned; end if;
    else
      if tg_op = 'INSERT' then new.hidden := false; else new.hidden := old.hidden; end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists keep_mod_cols on profiles; create trigger keep_mod_cols before insert or update on profiles for each row execute function keep_mod_cols();
drop trigger if exists keep_mod_cols on clips;    create trigger keep_mod_cols before insert or update on clips for each row execute function keep_mod_cols();
drop trigger if exists keep_mod_cols on comments; create trigger keep_mod_cols before insert or update on comments for each row execute function keep_mod_cols();

create or replace function is_mod() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_mod from profiles where id = auth.uid()), false)
$$;
grant execute on function is_mod() to authenticated;

-- ---------- contenu masqué : invisible pour tous sauf son auteur et les modérateurs ----------
drop policy if exists "lire" on clips;    create policy "lire" on clips for select to authenticated using (not hidden or uid = auth.uid() or is_mod());
drop policy if exists "lire" on comments; create policy "lire" on comments for select to authenticated using (not hidden or uid = auth.uid() or is_mod());

-- un commentaire peut être effacé par son auteur, par l'auteur du clip ou par un modérateur
drop policy if exists "supprimer le sien" on comments;
create policy "supprimer le sien" on comments for delete to authenticated
  using (uid = auth.uid() or is_mod() or exists (select 1 from clips c where c.id = clip_id and c.uid = auth.uid()));
drop policy if exists "modération" on clips;          create policy "modération" on clips for delete to authenticated using (is_mod());
drop policy if exists "modération" on hub_messages;   create policy "modération" on hub_messages for delete to authenticated using (is_mod());
drop policy if exists "modération" on lobby_messages; create policy "modération" on lobby_messages for delete to authenticated using (is_mod());
-- les modérateurs effacent aussi le fichier vidéo d'un clip retiré
drop policy if exists "modération" on storage.objects;
create policy "modération" on storage.objects for delete to authenticated using (bucket_id in ('clips', 'images') and is_mod());

-- ---------- compte suspendu : ne peut plus rien publier ----------
create or replace function forbid_banned() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and exists (select 1 from profiles where id = auth.uid() and banned) then
    raise exception 'compte_suspendu';
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['clips', 'comments', 'messages', 'hub_messages', 'lobby_messages', 'hubs', 'lobbies'] loop
    execute format('drop trigger if exists forbid_banned on %I', t);
    execute format('create trigger forbid_banned before insert on %I for each row execute function forbid_banned()', t);
  end loop;
end $$;

-- ---------- blocages ----------
create table if not exists blocks (
  uid uuid not null default auth.uid() references profiles on delete cascade,
  blocked uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (uid, blocked),
  check (uid <> blocked)
);
alter table blocks enable row level security;
drop policy if exists "voir" on blocks;      create policy "voir" on blocks for select to authenticated using (uid = auth.uid() or blocked = auth.uid());
drop policy if exists "bloquer" on blocks;   create policy "bloquer" on blocks for insert to authenticated with check (uid = auth.uid());
drop policy if exists "débloquer" on blocks; create policy "débloquer" on blocks for delete to authenticated using (uid = auth.uid());

create or replace function blocked_between(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select a is not null and b is not null and exists (select 1 from blocks where (uid = a and blocked = b) or (uid = b and blocked = a))
$$;

-- bloquer retire les abonnements dans les deux sens
create or replace function blocks_cleanup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from follows where (from_id = new.uid and to_id = new.blocked) or (from_id = new.blocked and to_id = new.uid);
  return new;
end $$;
drop trigger if exists blocks_cleanup on blocks;
create trigger blocks_cleanup after insert on blocks for each row execute function blocks_cleanup();

-- deux personnes qui se sont bloquées ne peuvent plus interagir
create or replace function forbid_blocked() returns trigger language plpgsql security definer set search_path = public as $$
declare other uuid;
begin
  if tg_table_name = 'follows' then
    other := new.to_id; if blocked_between(new.from_id, other) then raise exception 'bloque'; end if;
  elsif tg_table_name in ('comments', 'likes', 'hypes') then
    select uid into other from clips where id = new.clip_id;
    if blocked_between(new.uid, other) then raise exception 'bloque'; end if;
  elsif tg_table_name = 'messages' then
    if exists (select 1 from convos c where c.id = new.convo_id and not c.is_group)
       and exists (select 1 from convo_members m where m.convo_id = new.convo_id and m.uid <> new.uid and blocked_between(new.uid, m.uid)) then
      raise exception 'bloque';
    end if;
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['follows', 'comments', 'likes', 'hypes', 'messages'] loop
    execute format('drop trigger if exists forbid_blocked on %I', t);
    execute format('create trigger forbid_blocked before insert on %I for each row execute function forbid_blocked()', t);
  end loop;
end $$;

-- ---------- signalements ----------
create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid default auth.uid() references profiles on delete set null,
  kind text not null check (kind in ('clip', 'comment', 'user', 'message', 'hub_message', 'lobby_message')),
  target uuid not null,
  target_uid uuid references profiles on delete set null,
  reason text not null check (reason in ('spam', 'haine', 'harcelement', 'sexuel', 'violence', 'mineur', 'dangereux', 'autre')),
  note text not null default '' check (char_length(note) <= 500),
  excerpt text not null default '' check (char_length(excerpt) <= 600),
  status text not null default 'ouvert' check (status in ('ouvert', 'traite', 'classe')),
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  handled_by uuid references profiles on delete set null
);
create unique index if not exists reports_once on reports (reporter, kind, target) where status = 'ouvert';
create index if not exists reports_open on reports (status, created_at desc);
alter table reports enable row level security;
drop policy if exists "signaler" on reports; create policy "signaler" on reports for insert to authenticated with check (reporter = auth.uid() and status = 'ouvert');
drop policy if exists "voir" on reports;     create policy "voir" on reports for select to authenticated using (reporter = auth.uid() or is_mod());

-- l'auteur et un extrait sont remplis par le serveur (on ne fait pas confiance à l'appli)
create or replace function reports_fill() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.excerpt := '';
  if new.kind = 'clip' then select uid, cap into new.target_uid, new.excerpt from clips where id = new.target;
  elsif new.kind = 'comment' then select uid, t into new.target_uid, new.excerpt from comments where id = new.target;
  elsif new.kind = 'user' then new.target_uid := new.target; select '@' || handle || ' · ' || name || ' · ' || bio into new.excerpt from profiles where id = new.target;
  elsif new.kind = 'message' then
    select uid, t into new.target_uid, new.excerpt from messages m where m.id = new.target and is_member(m.convo_id);
  elsif new.kind = 'hub_message' then select uid, t into new.target_uid, new.excerpt from hub_messages where id = new.target;
  elsif new.kind = 'lobby_message' then select uid, t into new.target_uid, new.excerpt from lobby_messages where id = new.target;
  end if;
  if new.target_uid is null then raise exception 'contenu_introuvable'; end if;
  if new.target_uid = new.reporter then raise exception 'pas_soi_meme'; end if;
  new.excerpt := left(coalesce(new.excerpt, ''), 600);
  return new;
end $$;
drop trigger if exists reports_fill on reports;
create trigger reports_fill before insert on reports for each row execute function reports_fill();

-- trois personnes différentes signalent le même clip ou commentaire : il est masqué en attendant la décision
create or replace function reports_autohide() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind in ('clip', 'comment')
     and (select count(distinct reporter) from reports where kind = new.kind and target = new.target and status = 'ouvert') >= 3 then
    perform set_config('klutchy.mod', 'on', true);
    if new.kind = 'clip' then update clips set hidden = true where id = new.target;
    else update comments set hidden = true where id = new.target; end if;
  end if;
  return new;
end $$;
drop trigger if exists reports_autohide on reports;
create trigger reports_autohide after insert on reports for each row execute function reports_autohide();

-- la file de modération : un contenu = une ligne, avec le nombre de signalements
create or replace function mod_queue() returns table (
  kind text, target uuid, target_uid uuid, excerpt text, reasons text[], notes text[], n bigint, first_at timestamptz,
  hidden boolean, video_url text, poster_url text
) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_mod() then raise exception 'reserve_moderateurs'; end if;
  return query
    select r.kind, r.target, max(r.target_uid::text)::uuid, max(r.excerpt), array_agg(distinct r.reason), array_remove(array_agg(nullif(r.note, '')), null),
           count(*), min(r.created_at),
           coalesce((select c.hidden from clips c where r.kind = 'clip' and c.id = r.target), (select m.hidden from comments m where r.kind = 'comment' and m.id = r.target), false),
           (select c.video_url from clips c where r.kind = 'clip' and c.id = r.target),
           (select c.poster_url from clips c where r.kind = 'clip' and c.id = r.target)
    from reports r where r.status = 'ouvert'
    group by r.kind, r.target order by min(r.created_at);
end $$;
grant execute on function mod_queue() to authenticated;

-- décision d'un modérateur : 'classer' (rien à redire, on rétablit), 'supprimer' (le contenu), 'bannir' (son auteur)
-- renvoie le chemin de la vidéo à effacer du stockage quand un clip est supprimé
create or replace function mod_act(p_kind text, p_target uuid, p_action text) returns text
language plpgsql security definer set search_path = public as $$
declare who uuid; path text;
begin
  if not is_mod() then raise exception 'reserve_moderateurs'; end if;
  perform set_config('klutchy.mod', 'on', true);
  if p_action = 'classer' then
    if p_kind = 'clip' then update clips set hidden = false where id = p_target; end if;
    if p_kind = 'comment' then update comments set hidden = false where id = p_target; end if;
    update reports set status = 'classe', handled_at = now(), handled_by = auth.uid() where kind = p_kind and target = p_target and status = 'ouvert';
  elsif p_action = 'supprimer' then
    if p_kind = 'clip' then delete from clips where id = p_target returning video_path into path;
    elsif p_kind = 'comment' then delete from comments where id = p_target;
    elsif p_kind = 'message' then delete from messages where id = p_target;
    elsif p_kind = 'hub_message' then delete from hub_messages where id = p_target;
    elsif p_kind = 'lobby_message' then delete from lobby_messages where id = p_target;
    end if;
    update reports set status = 'traite', handled_at = now(), handled_by = auth.uid() where kind = p_kind and target = p_target and status = 'ouvert';
  elsif p_action = 'bannir' then
    if p_kind = 'user' then who := p_target;
    else select target_uid into who from reports where kind = p_kind and target = p_target and target_uid is not null limit 1; end if;
    if who is null or who = auth.uid() then raise exception 'cible_invalide'; end if;
    update profiles set banned = true where id = who;
    update clips set hidden = true where uid = who;
    update comments set hidden = true where uid = who;
    update reports set status = 'traite', handled_at = now(), handled_by = auth.uid() where (target_uid = who or (kind = p_kind and target = p_target)) and status = 'ouvert';
  else
    raise exception 'action_inconnue';
  end if;
  return path;
end $$;
grant execute on function mod_act(text, uuid, text) to authenticated;

create or replace function mod_unban(p_uid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_mod() then raise exception 'reserve_moderateurs'; end if;
  perform set_config('klutchy.mod', 'on', true);
  update profiles set banned = false where id = p_uid;
  update clips set hidden = false where uid = p_uid;
  update comments set hidden = false where uid = p_uid;
end $$;
grant execute on function mod_unban(uuid) to authenticated;

-- ---------- formulaire « Nous contacter » (aussi sans compte, depuis la page de suppression) ----------
create table if not exists contact_messages (
  id uuid primary key default gen_random_uuid(),
  uid uuid default auth.uid() references profiles on delete set null,
  email text not null default '' check (char_length(email) <= 200),
  subject text not null default 'autre' check (subject in ('question', 'bug', 'signalement', 'compte', 'donnees', 'autre')),
  t text not null check (char_length(t) between 5 and 2000),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
alter table contact_messages enable row level security;
drop policy if exists "écrire" on contact_messages;
create policy "écrire" on contact_messages for insert to anon, authenticated with check ((uid is null or uid = auth.uid()) and not done);
drop policy if exists "modération" on contact_messages;
create policy "modération" on contact_messages for select to authenticated using (is_mod());
drop policy if exists "traiter" on contact_messages;
create policy "traiter" on contact_messages for update to authenticated using (is_mod());

-- ---------- âge et conditions : à part, visible seulement par la personne ----------
create table if not exists profile_private (
  id uuid primary key default auth.uid() references profiles on delete cascade,
  birth_year int check (birth_year between 1900 and 2100),
  parent_ok boolean not null default false,
  terms_version int not null default 0,
  terms_at timestamptz
);
alter table profile_private enable row level security;
drop policy if exists "le sien" on profile_private;
create policy "le sien" on profile_private for all to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- moins de 13 ans : refusé ; moins de 15 ans : accord d'un parent obligatoire (France)
create or replace function profile_private_check() returns trigger language plpgsql as $$
declare age int := extract(year from now())::int - new.birth_year;
begin
  if new.birth_year is null then raise exception 'age_requis'; end if;
  if age < 13 then raise exception 'trop_jeune'; end if;
  if age < 15 and not new.parent_ok then raise exception 'accord_parent'; end if;
  return new;
end $$;
drop trigger if exists profile_private_check on profile_private;
create trigger profile_private_check before insert or update on profile_private for each row execute function profile_private_check();

-- ---------- supprimer son compte efface aussi ses messages (et pas seulement le compte) ----------
create or replace function delete_my_account() returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then return; end if;
  delete from messages where uid = auth.uid();
  delete from hub_messages where uid = auth.uid();
  delete from lobby_messages where uid = auth.uid();
  delete from contact_messages where uid = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;
grant execute on function delete_my_account() to authenticated;
