-- Protection contre les abus (23 décembre 2026)
-- 1. Limites : chacun a un nombre d'actions par minute et par jour (compteurs dans limites_usage, qu'effacer un contenu ne remet pas à zéro).
-- 2. Filtre de textes : les propos haineux, sexuels, les incitations au suicide et les insultes graves sont refusés dans tout ce qui est
--    visible par d'autres joueurs. Les messages privés ne sont pas filtrés : on peut les signaler. Liste : table mots_interdits.
-- 3. Fichiers : upload_ticket(octets), demandé par le relais R2 avant chaque envoi. Plus aucun envoi dans le stockage Supabase.
-- 4. Signalements : un compte de moins de 24 h ne compte pas pour le masquage automatique.
-- Peut être relancé sans risque. À appliquer AVANT de redéployer le relais (outils/r2-videos).

-- ---------- 1. limites ----------
create table if not exists limites_usage (
  uid uuid not null references auth.users on delete cascade,
  quoi text not null,
  debut timestamptz not null,
  n bigint not null default 0,
  primary key (uid, quoi, debut)
);
alter table limites_usage enable row level security;            -- aucune règle : personne n'y accède depuis l'appli
revoke all on limites_usage from anon, authenticated;
create index if not exists limites_usage_jour on limites_usage (quoi, debut);

create or replace function compter(qui uuid, quoi_ text, par_minute bigint, par_jour bigint, plus bigint default 1) returns void
language plpgsql security definer set search_path = public as $$
declare total bigint; jour timestamptz := date_trunc('day', now());
begin
  if par_minute > 0 then
    insert into limites_usage as l (uid, quoi, debut, n) values (qui, quoi_ || ':min', date_trunc('minute', now()), plus)
      on conflict (uid, quoi, debut) do update set n = l.n + plus returning n into total;
    if total > par_minute then raise exception 'trop_vite'; end if;
  end if;
  insert into limites_usage as l (uid, quoi, debut, n) values (qui, quoi_, jour, plus)
    on conflict (uid, quoi, debut) do update set n = l.n + plus returning n into total;
  if total > par_jour then raise exception 'limite_jour'; end if;
  if total = plus then delete from limites_usage where uid = qui and debut < now() - interval '2 days'; end if; -- ménage, une fois par jour et par action
end $$;
revoke all on function compter(uuid, text, bigint, bigint, bigint) from public, anon, authenticated;

-- sans session (SQL lancé par l'équipe), aucune limite
create or replace function limiter() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then perform compter(auth.uid(), tg_table_name, tg_argv[0]::bigint, tg_argv[1]::bigint); end if;
  return new;
end $$;
revoke all on function limiter() from public, anon, authenticated;

do $$ declare r record; begin
  for r in select * from (values   -- table, par minute, par jour
    ('comments', 10, 300), ('messages', 40, 2000), ('hub_messages', 40, 2000), ('lobby_messages', 40, 2000),
    ('likes', 60, 2000), ('comment_likes', 60, 2000), ('saves', 60, 1000), ('follows', 30, 300), ('blocks', 30, 200),
    ('clips', 5, 30), ('games', 3, 10), ('hubs', 2, 5), ('hub_channels', 30, 100), ('hub_members', 20, 100),
    ('lobbies', 3, 30), ('lobby_members', 20, 200), ('convos', 10, 60), ('convo_members', 60, 300),
    ('reports', 5, 40), ('contact_messages', 2, 10), ('push_subscriptions', 10, 50)) v(t, m, j)
  loop
    execute format('drop trigger if exists a_limiter on %I', r.t);
    execute format('create trigger a_limiter before insert on %I for each row execute function limiter(%s, %s)', r.t, r.m, r.j);
  end loop;
end $$;

-- « Nous contacter » sans compte : 30 messages par heure au plus, tous visiteurs confondus
create or replace function limiter_contact() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.uid is null and (select count(*) from contact_messages where uid is null and created_at > now() - interval '1 hour') >= 30 then raise exception 'trop_vite'; end if;
  new.created_at := now();
  return new;
end $$;
revoke all on function limiter_contact() from public, anon, authenticated;
drop trigger if exists a_limiter_contact on contact_messages;
create trigger a_limiter_contact before insert on contact_messages for each row execute function limiter_contact();

-- ---------- 2. filtre de textes ----------
create table if not exists mots_interdits (
  mot text primary key,                       -- en minuscules, sans accent
  motif text not null default '',             -- expression calculée à partir du mot
  partout boolean not null default false,          -- vrai : refusé même collé à d'autres lettres dans un pseudo ou un nom
  noms_seulement boolean not null default false    -- vrai : permis dans une phrase, refusé dans un pseudo ou un nom
);
alter table mots_interdits enable row level security;
revoke all on mots_interdits from anon, authenticated;

-- « pute » devient p+u+t+e+s* : les lettres répétées ne trompent pas le filtre ; les doubles lettres du mot restent exigées
-- (sinon « Niger » serait refusé). Un espace accepte n'importe quel séparateur.
create or replace function motif_de(mot text) returns text language plpgsql immutable set search_path = public as $$
declare i int := 1; k int; c text; r text := '';
begin
  while i <= length(mot) loop
    c := substr(mot, i, 1); k := 1;
    while substr(mot, i + k, 1) = c loop k := k + 1; end loop;
    r := r || case when c = ' ' then '[^a-z0-9]+' else c || '{' || k || ',}' end;
    i := i + k;
  end loop;
  return r || 's*';
end $$;

-- minuscules, sans accent, lettres espacées recollées (« p u t e »)
create or replace function texte_simple(t text) returns text language sql immutable set search_path = public as $$
  select regexp_replace(translate(lower(coalesce(t, '')), 'àâäáãåéèêëíìîïóòôöõúùûüçñ_', 'aaaaaaeeeeiiiiooooouuuucn '), '\m([a-z0-9@$])[\s.*-]+(?=[a-z0-9@$]\M)', '\1', 'g');
$$;

create or replace function texte_interdit(t text, nom boolean default false) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare a text := texte_simple(t); b text := translate(a, '013457@$!', 'oieastasi'); colle text;
begin
  if a = '' then return false; end if;
  colle := regexp_replace(b, '[^a-z]+', '', 'g');
  return exists (select 1 from mots_interdits m
    where (not m.noms_seulement and (a ~ ('\m' || m.motif || '\M') or b ~ ('\m' || m.motif || '\M')))
       or (nom and m.partout and colle ~ replace(m.motif, '[^a-z0-9]+', '')));
end $$;
revoke all on function texte_interdit(text, boolean) from public, anon, authenticated;

insert into mots_interdits (mot, partout) values
  -- haine
  ('nigger', true), ('nigga', true), ('negre', false), ('negro', false), ('negresse', true), ('bougnoule', true), ('bougnoul', true), ('bicot', false),
  ('youpin', true), ('youpine', true), ('chinetoque', true), ('niakoue', true), ('bamboula', true), ('kike', false), ('faggot', true), ('tranny', true),
  ('pd', false), ('pede', false), ('tarlouze', true), ('gouine', true), ('travelo', true), ('sale noir', true), ('sale arabe', true), ('sale juif', true),
  ('sale gay', true), ('sale blanc', true), ('mort aux juifs', true), ('mort aux arabes', true), ('mort aux noirs', true), ('mort aux gays', true),
  ('heil hitler', true), ('sieg heil', true), ('white power', true), ('hitler', true),
  -- incitation au suicide
  ('kys', false), ('kill yourself', true), ('suicide toi', true), ('va te suicider', true), ('va te pendre', true), ('va te tuer', true), ('pends toi', true),
  -- sexuel, et protection des mineurs
  ('porno', true), ('pornhub', true), ('xvideos', true), ('xnxx', true), ('onlyfans', true), ('hentai', true), ('envoie tes nudes', true), ('envoie des nudes', true),
  ('send nudes', true), ('child porn', true), ('pedoporn', true), ('pedoporno', true),
  -- insultes graves
  ('fils de pute', true), ('fille de pute', true), ('fdp', false), ('ntm', false), ('nique ta mere', true), ('nique ta race', true), ('pute', false), ('salope', true),
  ('connasse', true), ('enculer', true), ('encule', true)
on conflict (mot) do update set partout = excluded.partout;
update mots_interdits set motif = motif_de(mot);
-- les jeux de la Seconde Guerre mondiale en parlent : permis dans une phrase
update mots_interdits set noms_seulement = true where mot = 'hitler';

-- tg_argv : les colonnes à contrôler ; à la modification, seulement celles qui changent
create or replace function texte_propre() returns trigger language plpgsql security definer set search_path = public as $$
declare col text; neuf jsonb := to_jsonb(new); vieux jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
begin
  if auth.uid() is null then return new; end if;
  foreach col in array tg_argv loop
    if tg_op = 'UPDATE' and neuf->>col is not distinct from vieux->>col then continue; end if;
    if texte_interdit(neuf->>col, col in ('handle', 'name')) then raise exception 'texte_interdit'; end if;
  end loop;
  return new;
end $$;
revoke all on function texte_propre() from public, anon, authenticated;

do $$ declare r record; begin
  for r in select * from (values
    ('comments', 't'), ('clips', 'cap'), ('hub_messages', 't'), ('lobby_messages', 't'), ('games', 'name'), ('convos', 'name'),
    ('hub_channels', 'name'), ('hubs', 'name, about'), ('lobbies', 'title, goal'), ('profiles', 'handle, name, bio, tags')) v(t, cols)
  loop
    execute format('drop trigger if exists a_texte on %I', r.t);
    execute format('create trigger a_texte before insert or update on %I for each row execute function texte_propre(%s)', r.t,
      (select string_agg(quote_literal(trim(x)), ', ') from unnest(string_to_array(r.cols, ',')) x));
  end loop;
end $$;

-- ---------- 3. fichiers ----------
-- Par joueur et par jour : 80 fichiers et 500 Mo. Pour tout Klutchy : 20 Go par jour, pour que la facture R2 ne puisse pas s'envoler.
create or replace function upload_ticket(octets bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); ko bigint := greatest(1, coalesce(octets, 0) / 1024);
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from profiles where id = me and banned) then raise exception 'compte_suspendu'; end if;
  if octets is null or octets <= 0 then raise exception 'taille_invalide'; end if;
  perform compter(me, 'fichiers', 10, 80);
  perform compter(me, 'fichiers_ko', 0, 500 * 1024, ko);
  if (select coalesce(sum(n), 0) from limites_usage where quoi = 'fichiers_ko' and debut = date_trunc('day', now())) > 20 * 1024 * 1024 then raise exception 'limite_generale'; end if;
end $$;
revoke all on function upload_ticket(bigint) from public, anon;
grant execute on function upload_ticket(bigint) to authenticated;

-- les fichiers neufs vont tous sur R2 : le stockage Supabase n'accepte plus d'envoi (les anciens fichiers restent lisibles)
drop policy if exists "respawn upload" on storage.objects;

-- ---------- 4. signalements ----------
create or replace function reports_autohide() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind in ('clip', 'comment')
     and (select count(distinct r.reporter) from reports r join profiles p on p.id = r.reporter
           where r.kind = new.kind and r.target = new.target and r.status = 'ouvert' and p.created_at < now() - interval '24 hours') >= 3 then
    perform set_config('klutchy.mod', 'on', true);
    if new.kind = 'clip' then update clips set hidden = true where id = new.target;
    else update comments set hidden = true where id = new.target; end if;
  end if;
  return new;
end $$;
