-- Mode invité : un visiteur sans compte (rôle « anon ») peut REGARDER, jamais écrire.
-- Il voit les clips, les profils (colonnes publiques seulement), les jeux, les j'aime, les Hypes,
-- les commentaires et les abonnements. Rien d'autre : pas de messages, pas de notifications,
-- pas d'âge (profile_private), pas d'identifiants de jeu (profiles.tags), pas de rôle de modérateur.
-- Les clips et commentaires masqués par la modération restent invisibles, comme les comptes suspendus.
-- Peut être relancé sans risque.

-- profils : uniquement les colonnes publiques (les colonnes non listées restent fermées aux visiteurs)
revoke select on profiles from anon;
grant select (id, handle, name, bio, avatar_url, verified, xp, cosmetics, created_at) on profiles to anon;
drop policy if exists "visiteurs" on profiles;
create policy "visiteurs" on profiles for select to anon using (not banned);

grant select on games, clips, likes, hypes, comments, follows to anon;

drop policy if exists "visiteurs" on games;    create policy "visiteurs" on games    for select to anon using (true);
drop policy if exists "visiteurs" on clips;    create policy "visiteurs" on clips    for select to anon using (not hidden);
drop policy if exists "visiteurs" on likes;    create policy "visiteurs" on likes    for select to anon using (true);
drop policy if exists "visiteurs" on hypes;    create policy "visiteurs" on hypes    for select to anon using (true);
drop policy if exists "visiteurs" on comments; create policy "visiteurs" on comments for select to anon using (not hidden);
drop policy if exists "visiteurs" on follows;  create policy "visiteurs" on follows  for select to anon using (true);
