-- Musique d'un clip choisie dans la bibliothèque de sons (Openverse, licences CC0 / CC BY) :
-- titre, artiste, licence et lien vers la page de la musique, pour créditer l'artiste sur le clip.
-- Peut être relancé sans risque.
alter table clips add column if not exists music jsonb;
alter table clips drop constraint if exists clips_music_ok;
alter table clips add constraint clips_music_ok check (music is null or (jsonb_typeof(music) = 'object' and length(music::text) <= 600));
