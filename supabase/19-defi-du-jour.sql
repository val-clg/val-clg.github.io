-- Défi du jour (29 décembre 2026)
-- 1. Chaque jour un thème, le même pour tous les jeux. Un défi va de 19 h la veille à 19 h le jour même (heure de Paris) :
--    à 19 h, le podium sort et le thème suivant commence.
-- 2. Un clip par joueur et par défi (defi_participer), publié pendant le défi.
-- 3. Le vote : deux clips tirés par la base, on choisit le meilleur (defi_paire, defi_vote). La base garde la paire donnée :
--    on ne peut ni choisir qui on départage, ni passer une paire, ni voter deux fois pour la même, ni voter pour soi.
-- 4. Les résultats ne se voient pas avant 19 h : les compteurs (duels, gagnes) ne sont pas lisibles depuis l'appli.
-- 5. Clôture : defi_cloturer, lancée à 19 h par pg_cron, et au besoin par la première personne qui ouvre l'appli ensuite.
-- Changer le thème d'un jour à venir : update defis set titre = '…', aide = '…' where jour = '2027-01-15';
-- À appliquer AVANT de publier la version 109 de l'appli. Peut être relancé sans risque.

/* ---------- 1. tables ---------- */
create table if not exists defis (
  jour date primary key,
  titre text not null check (char_length(titre) between 3 and 32),
  aide text not null check (char_length(aide) <= 90),
  clos boolean not null default false
);
create table if not exists defi_clips (
  jour date not null references defis(jour) on delete cascade,
  uid uuid not null references profiles(id) on delete cascade,
  clip_id uuid not null unique references clips(id) on delete cascade,
  duels integer not null default 0,
  gagnes integer not null default 0,
  place integer,                                   -- donnée à la clôture, vide pour un clip que personne n'a départagé
  created_at timestamptz not null default now(),
  primary key (jour, uid)
);
create table if not exists defi_votes (
  uid uuid not null references profiles(id) on delete cascade,
  jour date not null references defis(jour) on delete cascade,
  a uuid not null, b uuid not null check (a < b),  -- toujours dans le même ordre : une paire ne se vote qu'une fois
  gagnant uuid not null check (gagnant in (a, b)),
  created_at timestamptz not null default now(),
  primary key (uid, a, b)
);
create index if not exists defi_votes_jour on defi_votes (jour, uid);
-- la paire donnée à chacun, en attente de sa réponse
create table if not exists defi_tirages (
  uid uuid primary key references profiles(id) on delete cascade,
  jour date not null, a uuid not null, b uuid not null
);

alter table defis enable row level security;
alter table defi_clips enable row level security;
alter table defi_votes enable row level security;
alter table defi_tirages enable row level security;
revoke all on defis, defi_clips, defi_votes, defi_tirages from anon, authenticated;
grant select (jour, titre, aide) on defis to anon, authenticated;
grant select (jour, uid, clip_id, place) on defi_clips to anon, authenticated;
drop policy if exists "lire" on defi_clips;
create policy "lire" on defi_clips for select to anon, authenticated using (exists (select 1 from clips c where c.id = clip_id)); -- un clip masqué ou bloqué par les règles de clips ne se voit pas ici non plus

/* ---------- 2. le jour du défi ---------- */
create or replace function defi_jour(t timestamptz default now()) returns date language sql stable set search_path = public as $$
  select ((t at time zone 'Europe/Paris') + interval '5 hours')::date;
$$;
create or replace function defi_debut(j date) returns timestamptz language sql stable set search_path = public as $$
  select ((j - 1) + time '19:00') at time zone 'Europe/Paris';
$$;
-- les thèmes à venir ne se devinent pas : seulement ceux déjà sortis
drop policy if exists "lire" on defis;
create policy "lire" on defis for select to anon, authenticated using (jour <= defi_jour());

/* ---------- 3. les thèmes : un moment de jeu, jamais un jeu précis ---------- */
with t(n, titre, aide) as (select row_number() over (), titre, aide from (values
  ('Ton pire fail', 'Le moment où tout s''est écroulé. Plus ça fait mal, mieux c''est.'),
  ('À la dernière seconde', 'Gagné, sauvé ou marqué quand il ne restait plus rien.'),
  ('Le bug le plus drôle', 'Le jeu a craqué avant toi.'),
  ('Seul contre tous', 'Toute l''équipe est tombée, sauf toi.'),
  ('Ton plus beau geste', 'Un seul mouvement, propre du début à la fin.'),
  ('Le plan qui a mal tourné', 'Sur le papier, c''était génial.'),
  ('Un coup de chance énorme', 'Tu ne l''as pas fait exprès, et ça se voit.'),
  ('Le travail d''équipe', 'Un moment qui ne marche qu''à plusieurs.'),
  ('La remontada', 'Vous étiez perdus, et pourtant.'),
  ('La plus belle vue', 'Un paysage, une lumière, un décor qui t''a arrêté.'),
  ('Le saut de ta vie', 'Il fallait oser. Réussi ou raté.'),
  ('Trahi par un pote', 'Avec des amis comme ça, pas besoin d''adversaires.'),
  ('Une esquive parfaite', 'Ça passait tout près, et tu n''y étais plus.'),
  ('Le boss qui t''a fait suer', 'Le dernier coup, après trop d''essais.'),
  ('Ta réaction en direct', 'On veut entendre ta voix à ce moment-là.'),
  ('La sortie de route', 'Voiture, cheval, avion ou jambes : ça a glissé.'),
  ('Trop rapide pour eux', 'Le temps qu''ils comprennent, c''était fini.'),
  ('L''ennemi le plus nul', 'Il a tout fait pour te laisser gagner.'),
  ('Le but de ta vie', 'Un ballon, un objectif, une ligne d''arrivée : tu l''as eu.'),
  ('Une technique bizarre', 'Personne ne joue comme ça. Et ça marche.'),
  ('Le sauvetage impossible', 'C''était fini pour lui. Tu es arrivé.'),
  ('Sans une égratignure', 'Zéro dégât, zéro erreur, zéro stress.'),
  ('La chute la plus longue', 'Tu as eu le temps d''y réfléchir en tombant.'),
  ('Ta première fois', 'Le premier essai sur un jeu, un niveau, un personnage.'),
  ('Le moment gênant', 'Tu espérais que personne n''enregistrait.'),
  ('Réflexe de chat', 'Tu as bougé avant de réfléchir.'),
  ('Le meilleur déguisement', 'Tenue, personnage ou création : montre ton style.'),
  ('Ta plus belle création', 'Construit, dessiné ou assemblé par toi.'),
  ('Le record battu', 'Un temps, un score, une distance : le tien.'),
  ('Tout le monde a crié', 'Le vocal ne s''en est jamais remis.'),
  ('La cachette parfaite', 'Ils sont passés devant toi sans te voir.'),
  ('Personne ne m''arrête', 'Tu as enchaîné, encore et encore.'),
  ('Le piège a marché', 'Tu l''as posé, tu as attendu, il est venu.'),
  ('Un vieux jeu, un vrai clip', 'Un jeu qui a plus de cinq ans et qui tient encore.'),
  ('Ton jeu de l''année', 'Le clip qui donne envie d''y jouer ce soir.'),
  ('La pire malchance', 'Tu avais tout bien fait. Le jeu n''était pas d''accord.'),
  ('Le combat de boss', 'Plus grand que toi, et alors.'),
  ('Au bord du vide', 'Il s''en est fallu d''un pixel.'),
  ('La fin de partie folle', 'Les trente dernières secondes que tu racontes encore.'),
  ('Le méchant a gagné', 'Joue le mauvais rôle, et joue-le bien.'),
  ('L''arrivée surprise', 'Personne ne t''attendait à cet endroit.'),
  ('Un truc que peu savent', 'Une astuce, un passage secret, un détail caché.'),
  ('Le duel', 'Toi, lui, et personne d''autre.')
) v(titre, aide))
insert into defis (jour, titre, aide)
select d::date, t.titre, t.aide from generate_series(date '2026-12-29', date '2028-12-31', interval '1 day') d
join t on t.n = 1 + (d::date - date '2026-12-29') % (select count(*) from t)
on conflict (jour) do nothing;

/* ---------- 4. les notifications du podium ---------- */
alter table notifs drop constraint if exists notifs_type_check;
alter table notifs add constraint notifs_type_check check (type in ('like', 'comment', 'hype', 'follow', 'cmlike', 'lobby', 'referral', 'rank', 'find', 'podium'));

/* ---------- 5. la clôture ---------- */
create or replace function defi_cloturer() returns integer language plpgsql security definer set search_path = public as $$
declare d record; n integer := 0; total integer; officiel uuid;
begin
  if not exists (select 1 from defis where jour < defi_jour() and not clos) then return 0; end if;
  if not pg_try_advisory_xact_lock(hashtext('defi_cloturer')) then return 0; end if; -- déjà en cours ailleurs
  select id into officiel from profiles where handle = 'klutchy';
  for d in select * from defis where jour < defi_jour() and not clos order by jour loop
    -- la note tient compte du nombre de duels : 1 gagné sur 1 ne passe pas devant 18 sur 20
    with r as (
      select dc.clip_id, row_number() over (order by (dc.gagnes + 2.0) / (dc.duels + 4) desc, dc.duels desc, dc.created_at, dc.clip_id) p
      from defi_clips dc join clips c on c.id = dc.clip_id join profiles u on u.id = dc.uid
      where dc.jour = d.jour and dc.duels > 0 and not c.hidden and not u.banned)
    update defi_clips x set place = r.p from r where x.clip_id = r.clip_id;
    get diagnostics total = row_count;
    update defis set clos = true where jour = d.jour;
    n := n + 1;
    -- ceux qui ont participé ou voté apprennent le résultat, seulement pour le défi qui vient de finir.
    -- texte : « place:total:thème », place 0 pour ceux qui ont seulement voté (ou jamais départagés)
    if total > 0 and officiel is not null and d.jour = defi_jour() - 1 then
      insert into notifs (to_id, from_id, type, clip_id, text)
      select q.uid, officiel, 'podium', dc.clip_id, coalesce(dc.place, 0) || ':' || total || ':' || d.titre
      from (select uid from defi_clips where jour = d.jour union select uid from defi_votes where jour = d.jour) q
      left join defi_clips dc on dc.jour = d.jour and dc.uid = q.uid
      where not exists (select 1 from profiles p where p.id = q.uid and p.banned);
    end if;
  end loop;
  delete from defi_tirages where jour < defi_jour();
  delete from defi_votes where jour < defi_jour() - 30;
  return n;
end $$;
revoke all on function defi_cloturer() from public, anon, authenticated;

create extension if not exists pg_cron;
-- 19 h à Paris, c'est 17 h (été) ou 18 h (hiver) en temps universel : lancée aux deux heures, la mauvaise ne trouve rien à faire
select cron.schedule('defi-cloture', '0 17,18 * * *', 'select public.defi_cloturer()');

/* ---------- 6. ce que l'appli appelle ---------- */
-- un clip que cette personne peut départager : du défi en cours, visible, pas à elle, aucun blocage entre les deux
create or replace function defi_votables(moi uuid, j date) returns table (clip_id uuid, duels integer) language sql stable security definer set search_path = public as $$
  select dc.clip_id, dc.duels from defi_clips dc join clips c on c.id = dc.clip_id join profiles u on u.id = dc.uid
  where dc.jour = j and dc.uid <> moi and not c.hidden and not u.banned
    and not exists (select 1 from blocks b where (b.uid = moi and b.blocked = dc.uid) or (b.uid = dc.uid and b.blocked = moi));
$$;
revoke all on function defi_votables(uuid, date) from public, anon, authenticated;

create or replace function defi_etat() returns jsonb language plpgsql security definer set search_path = public as $$
declare moi uuid := auth.uid(); j date := defi_jour(); r jsonb;
begin
  perform defi_cloturer(); -- filet de sécurité si la tâche de 19 h n'est pas passée
  select jsonb_build_object(
    'jour', d.jour, 'titre', d.titre, 'aide', d.aide, 'fin', defi_debut(j + 1),
    'clips', (select count(*) from defi_clips dc join clips c on c.id = dc.clip_id where dc.jour = j and not c.hidden),
    'moi', (select clip_id from defi_clips where jour = j and uid = moi),
    'votables', case when moi is null then 0 else (select count(*) from defi_votables(moi, j)) end,
    'mesvotes', (select count(*) from defi_votes where jour = j and uid = moi),
    'passes', coalesce((select jsonb_agg(p order by p->>'jour' desc) from (
      select jsonb_build_object('jour', x.jour, 'titre', x.titre, 'podium', (
        select jsonb_agg(jsonb_build_object('clip', dc.clip_id, 'uid', dc.uid, 'place', dc.place, 'gagnes', dc.gagnes, 'duels', dc.duels) order by dc.place)
        from defi_clips dc join clips c on c.id = dc.clip_id where dc.jour = x.jour and dc.place <= 3 and not c.hidden)) p
      from defis x where x.clos and x.jour >= j - 8
        and exists (select 1 from defi_clips dc join clips c on c.id = dc.clip_id where dc.jour = x.jour and dc.place <= 3 and not c.hidden)) s), '[]'::jsonb))
  into r from defis d where d.jour = j;
  return r;
end $$;
revoke all on function defi_etat() from public;
grant execute on function defi_etat() to anon, authenticated;

-- inscrire un clip qu'on vient de publier. Le jour est redonné par l'appli : un envoi qui finit après 19 h ne part pas dans le mauvais thème
create or replace function defi_participer(clip uuid, j date) returns void language plpgsql security definer set search_path = public as $$
declare moi uuid := auth.uid(); c record;
begin
  if moi is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from profiles where id = moi and banned) then raise exception 'banned'; end if;
  if j is distinct from defi_jour() then raise exception 'defi_fini'; end if;
  select * into c from clips where id = clip and uid = moi and not hidden;
  if c.id is null then raise exception 'unknown_clip'; end if;
  if c.created_at < defi_debut(j) or c.created_at > now() then raise exception 'defi_clip_ancien'; end if;
  if exists (select 1 from defi_clips where jour = j and uid = moi) then raise exception 'defi_deja'; end if;
  perform compter(moi, 'defi_clips', 5, 5); -- effacer son clip pour en remettre un autre : cinq fois par jour au plus
  insert into defi_clips (jour, uid, clip_id) values (j, moi, clip) on conflict do nothing;
end $$;
revoke all on function defi_participer(uuid, date) from public, anon;
grant execute on function defi_participer(uuid, date) to authenticated;

-- deux clips à départager : les moins vus d'abord, pour que chacun ait sa chance. La même paire revient tant qu'on n'a pas répondu
create or replace function defi_paire() returns jsonb language plpgsql security definer set search_path = public as $$
declare moi uuid := auth.uid(); jr date := defi_jour(); t record;
begin
  if moi is null then raise exception 'not_signed_in'; end if;
  select x.a, x.b into t from defi_tirages x where x.uid = moi and x.jour = jr
    and x.a in (select clip_id from defi_votables(moi, jr)) and x.b in (select clip_id from defi_votables(moi, jr));
  if t.a is null then
    with e as materialized (select clip_id, duels from defi_votables(moi, jr) order by duels, random() limit 60)
    select x.clip_id a, y.clip_id b into t from e x join e y on x.clip_id < y.clip_id
    where not exists (select 1 from defi_votes v where v.uid = moi and v.a = x.clip_id and v.b = y.clip_id)
    order by x.duels + y.duels + random() * 2 limit 1;
    if t.a is null then return null; end if;
    insert into defi_tirages (uid, jour, a, b) values (moi, jr, t.a, t.b) on conflict (uid) do update set jour = excluded.jour, a = excluded.a, b = excluded.b;
  end if;
  return case when random() < .5 then jsonb_build_array(t.a, t.b) else jsonb_build_array(t.b, t.a) end;
end $$;
revoke all on function defi_paire() from public, anon;
grant execute on function defi_paire() to authenticated;

-- voter, et recevoir la paire suivante
create or replace function defi_vote(gagnant uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare moi uuid := auth.uid(); t defi_tirages;
begin
  if moi is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from profiles where id = moi and banned) then raise exception 'banned'; end if;
  delete from defi_tirages x where x.uid = moi and x.jour = defi_jour() and defi_vote.gagnant in (x.a, x.b) returning * into t;
  if t.uid is null then raise exception 'defi_paire_perimee'; end if;
  perform compter(moi, 'defi_votes', 30, 300);
  insert into defi_votes (uid, jour, a, b, gagnant) values (moi, t.jour, t.a, t.b, defi_vote.gagnant);
  update defi_clips dc set duels = dc.duels + 1, gagnes = dc.gagnes + (dc.clip_id = defi_vote.gagnant)::int where dc.clip_id in (t.a, t.b);
  return defi_paire();
end $$;
revoke all on function defi_vote(uuid) from public, anon;
grant execute on function defi_vote(uuid) to authenticated;
