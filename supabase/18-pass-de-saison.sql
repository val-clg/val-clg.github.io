-- Pass de saison : une ligne gratuite et une ligne payante (0,99 €, un achat par saison), et les packs de boosts (24 décembre 2026)
-- 1. Chaque saison a 30 paliers. L'XP des objectifs récupérés pendant la saison fait avancer le pass : 250 XP par palier.
-- 2. Douze cadres et bannières ne se gagnent plus dans les objectifs : ils sont sur la ligne payante. Ceux qui les ont déjà les gardent,
--    et les objectifs qui les donnaient donnent un boost ou des Super Hypes à la place.
-- 3. Un objet déjà possédé est remplacé par un boost épique : un palier n'est jamais vide.
-- 4. À la fin d'une saison, ce qui n'a pas été récupéré est donné tout seul à la visite suivante : personne ne perd ce qu'il a payé ou gagné.
-- 5. achat_valide : la seule porte d'entrée d'un achat. Réservée au serveur de paiement (service_role), jamais à l'appli.
-- À appliquer AVANT de publier la version 105 de l'appli. Peut être relancé sans risque.

/* ---------- 1. tables ---------- */
create table if not exists saisons (
  id integer primary key,
  nom text not null,
  debut timestamptz not null,
  fin timestamptz not null check (fin > debut)
);
create table if not exists pass_paliers (
  saison integer not null references saisons(id) on delete cascade,
  palier integer not null check (palier between 1 and 100),
  libre text, libre_qty integer not null default 1,
  prime text, prime_qty integer not null default 1,
  primary key (saison, palier)
);
create table if not exists pass_premium (
  uid uuid not null references profiles(id) on delete cascade,
  saison integer not null references saisons(id) on delete cascade,
  source text not null default 'achat',
  created_at timestamptz not null default now(),
  primary key (uid, saison)
);
create table if not exists pass_recus (
  uid uuid not null references profiles(id) on delete cascade,
  saison integer not null references saisons(id) on delete cascade,
  palier integer not null,
  ligne text not null check (ligne in ('libre', 'prime')),
  created_at timestamptz not null default now(),
  primary key (uid, saison, palier, ligne)
);
-- un achat reste noté même si le compte est supprimé (comptabilité), mais sans lien avec la personne
create table if not exists achats (
  ref text primary key,                                    -- identifiant du paiement chez le prestataire : un même paiement ne compte qu'une fois
  uid uuid references profiles(id) on delete set null,
  produit text not null,
  centimes integer not null check (centimes >= 0),
  created_at timestamptz not null default now()
);
create index if not exists achats_uid on achats(uid);
create index if not exists quest_claims_quand on quest_claims(uid, claimed_at);

alter table saisons enable row level security;
alter table pass_paliers enable row level security;
alter table pass_premium enable row level security;
alter table pass_recus enable row level security;
alter table achats enable row level security;
drop policy if exists "lire" on saisons;        create policy "lire" on saisons for select to authenticated using (true);
drop policy if exists "lire" on pass_paliers;   create policy "lire" on pass_paliers for select to authenticated using (true);
drop policy if exists "le sien" on pass_premium; create policy "le sien" on pass_premium for select to authenticated using (uid = auth.uid());
drop policy if exists "les siens" on pass_recus; create policy "les siens" on pass_recus for select to authenticated using (uid = auth.uid());
drop policy if exists "les siens" on achats;    create policy "les siens" on achats for select to authenticated using (uid = auth.uid());
-- aucune règle d'écriture : seules les fonctions ci-dessous écrivent dans ces tables
revoke insert, update, delete, truncate on saisons, pass_paliers, pass_premium, pass_recus, achats from anon, authenticated;
revoke all on saisons, pass_paliers, pass_premium, pass_recus, achats from anon;

/* ---------- 2. la saison 1 ---------- */
insert into saisons (id, nom, debut, fin) values
  (1, 'Saison 1', '2026-12-24 00:00 Europe/Paris', '2027-03-01 00:00 Europe/Paris')
on conflict (id) do update set nom = excluded.nom, debut = excluded.debut, fin = excluded.fin;

insert into pass_paliers (saison, palier, libre, libre_qty, prime, prime_qty) values
  (1,  1, 'boost_rare', 1,       'f_prism', 1),
  (1,  2, 'super_hype', 1,       null, 1),
  (1,  3, 'boost_rare', 1,       'b_portail', 1),
  (1,  4, null, 1,               'super_hype', 2),
  (1,  5, 'f_reacteur', 1,       null, 1),
  (1,  6, 'boost_rare', 1,       'f_lave', 1),
  (1,  7, null, 1,               'boost_epique', 1),
  (1,  8, 'super_hype', 1,       'b_lave', 1),
  (1,  9, 'boost_rare', 1,       null, 1),
  (1, 10, 'b_neoville', 1,       'super_hype', 2),
  (1, 11, null, 1,               'f_portail', 1),
  (1, 12, 'boost_epique', 1,     null, 1),
  (1, 13, 'boost_rare', 1,       'b_orliquide', 1),
  (1, 14, 'super_hype', 1,       null, 1),
  (1, 15, 'f_circuit', 1,        'boost_epique', 1),
  (1, 16, 'boost_rare', 1,       'f_orliquide', 1),
  (1, 17, null, 1,               'super_hype', 3),
  (1, 18, 'boost_epique', 1,     'b_orbite', 1),
  (1, 19, 'boost_rare', 1,       null, 1),
  (1, 20, 'b_epee', 1,           'boost_epique', 1),
  (1, 21, null, 1,               'f_couronne', 1),
  (1, 22, 'super_hype', 1,       null, 1),
  (1, 23, 'boost_rare', 1,       'super_hype', 3),
  (1, 24, 'boost_epique', 1,     'b_trounoir', 1),
  (1, 25, 'boost_rare', 1,       null, 1),
  (1, 26, null, 1,               'boost_legendaire', 1),
  (1, 27, 'super_hype', 2,       'b_dragon', 1),
  (1, 28, 'boost_epique', 1,     null, 1),
  (1, 29, 'boost_rare', 2,       'super_hype', 3),
  (1, 30, 'f_eclipse', 1,        'f_dragon', 1)
on conflict (saison, palier) do update set libre = excluded.libre, libre_qty = excluded.libre_qty, prime = excluded.prime, prime_qty = excluded.prime_qty;

/* ---------- 3. les objectifs qui donnaient un objet du pass ---------- */
update quests q set item = e.item, qty = e.qty from (values
  ('c_hypegot20', 'super_hype', 2), ('c_hypegot50', 'boost_epique', 2), ('c_hype250', 'boost_legendaire', 1), ('c_hype500', 'boost_legendaire', 2),
  ('c_xor', 'boost_legendaire', 1), ('c_xholo', 'boost_legendaire', 3), ('c_cos25', 'boost_epique', 3), ('c_xrayons', 'boost_rare', 2),
  ('c_find10', 'boost_legendaire', 2), ('l_40', 'boost_legendaire', 2), ('l_42', 'super_hype', 5), ('l_80', 'boost_legendaire', 5)
) as e(id, item, qty) where q.id = e.id;

/* ---------- 4. fonctions ---------- */
-- range un objet dans un inventaire et dit ce qui a vraiment été donné (un cosmétique déjà possédé devient un boost épique)
create or replace function pass_donner(u uuid, i text, n integer) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if i not like 'boost\_%' and i <> 'super_hype' and a_objet(u, i) then i := 'boost_epique'; n := 1; end if;
  insert into inventory (uid, item, qty) values (u, i, n)
    on conflict (uid, item) do update set updated_at = now(),
      qty = case when inventory.item like 'boost\_%' or inventory.item = 'super_hype' then inventory.qty + excluded.qty else greatest(inventory.qty, 1) end;
  return jsonb_build_object('item', i, 'qty', n);
end $$;
revoke all on function pass_donner(uuid, text, integer) from public, anon, authenticated;

create or replace function pass_xp(u uuid, s integer) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(q.xp), 0)::integer from quest_claims c join quests q on q.id = c.quest_id join saisons z on z.id = s
  where c.uid = u and c.claimed_at >= z.debut and c.claimed_at < z.fin;
$$;
revoke all on function pass_xp(uuid, integer) from public, anon, authenticated;

-- donne tout ce qui est atteint et pas encore reçu dans une saison
create or replace function pass_verser(u uuid, s integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; sortie jsonb := '[]'::jsonb; atteint integer := pass_xp(u, s) / 250; paye boolean := exists (select 1 from pass_premium where uid = u and saison = s);
begin
  for r in
    select palier, 'libre' as ligne, libre as item, libre_qty as qty from pass_paliers where saison = s and palier <= atteint and libre is not null
    union all
    select palier, 'prime', prime, prime_qty from pass_paliers where saison = s and palier <= atteint and prime is not null and paye
    order by 1, 2
  loop
    insert into pass_recus (uid, saison, palier, ligne) values (u, s, r.palier, r.ligne) on conflict do nothing;
    if found then sortie := sortie || pass_donner(u, r.item, r.qty); end if;
  end loop;
  return sortie;
end $$;
revoke all on function pass_verser(uuid, integer) from public, anon, authenticated;

-- l'état de mon pass. Verse d'abord ce qui restait d'une saison finie (« retard »).
create or replace function pass_etat() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); z saisons; v record; retard jsonb := '[]'::jsonb;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  for v in select id from saisons where fin <= now() and fin > now() - interval '1 year' order by id loop
    retard := retard || pass_verser(me, v.id);
  end loop;
  select * into z from saisons where debut <= now() and fin > now() order by id desc limit 1;
  if not found then return jsonb_build_object('saison', null, 'retard', retard); end if;
  return jsonb_build_object(
    'saison', z.id, 'nom', z.nom, 'fin', z.fin, 'xp', pass_xp(me, z.id), 'pas', 250, 'retard', retard,
    'paye', exists (select 1 from pass_premium where uid = me and saison = z.id),
    'recus', (select coalesce(jsonb_agg(palier || ':' || ligne), '[]'::jsonb) from pass_recus where uid = me and saison = z.id),
    'paliers', (select jsonb_agg(jsonb_build_object('n', palier, 'libre', libre, 'lq', libre_qty, 'prime', prime, 'pq', prime_qty) order by palier) from pass_paliers where saison = z.id));
end $$;
revoke all on function pass_etat() from public, anon;
grant execute on function pass_etat() to authenticated;

-- tout récupérer dans la saison en cours : la liste de ce qui a été donné
create or replace function pass_prendre() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s integer;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select id into s from saisons where debut <= now() and fin > now() order by id desc limit 1;
  if s is null then return '[]'::jsonb; end if;
  return pass_verser(me, s);
end $$;
revoke all on function pass_prendre() from public, anon;
grant execute on function pass_prendre() to authenticated;

/* ---------- 5. achats ----------
   Appelée seulement par le serveur de paiement, après un paiement confirmé. La même référence ne compte qu'une fois. */
create or replace function achat_valide(u uuid, p text, montant integer, reference text) returns boolean
language plpgsql security definer set search_path = public as $$
declare s integer;
begin
  if p not in ('pass', 'pack_rare', 'pack_epique', 'pack_legendaire') then raise exception 'produit_inconnu'; end if;
  insert into achats (ref, uid, produit, centimes) values (reference, u, p, montant) on conflict (ref) do nothing;
  if not found then return false; end if;
  if p = 'pass' then
    select id into s from saisons where debut <= now() and fin > now() order by id desc limit 1;
    if s is null then raise exception 'pas_de_saison'; end if;
    insert into pass_premium (uid, saison) values (u, s);  -- déjà acheté : erreur, le paiement est à rembourser
  else
    perform pass_donner(u, 'boost_' || substr(p, 6), 3);
  end if;
  return true;
end $$;
revoke all on function achat_valide(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function achat_valide(uuid, text, integer, text) to service_role;

-- l'équipe a le pass, pour pouvoir le montrer et l'essayer
insert into pass_premium (uid, saison, source) select id, 1, 'equipe' from profiles where handle in ('klutchy', 'val', 'dugg') on conflict do nothing;
