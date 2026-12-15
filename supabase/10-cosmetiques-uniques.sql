-- ============================================================================
-- Cosmétiques uniques et comptes de l'équipe. Peut être relancé sans risque.
--   Officiel (cadre, titre, bannière, pseudo) : seulement @klutchy, le compte officiel.
--   CEO (cadre, titre « CEO », bannière, pseudo « Diamant ») : seulement @val et @dugg.
--   Ces trois comptes reçoivent aussi tous les autres objets, et 10 boosts de chaque sorte.
-- Les objets uniques ne se gagnent jamais : aucun objectif ne les donne, et la base refuse
-- de les ajouter à un inventaire en dehors de ce fichier.
-- ============================================================================

-- garde-fou : un objet unique n'entre dans un inventaire que si ce fichier le demande
create or replace function inventory_keep_unique() returns trigger language plpgsql as $$
begin
  if new.item in ('f_officiel', 't_officiel', 'b_officiel', 'n_officiel', 'f_ceo', 't_ceo', 'b_ceo', 'n_ceo') and coalesce(current_setting('klutchy.unique', true), '') <> 'on' then
    raise exception 'objet_unique';
  end if;
  return new;
end $$;
drop trigger if exists inventory_keep_unique on inventory;
create trigger inventory_keep_unique before insert or update on inventory for each row execute function inventory_keep_unique();

begin;
select set_config('klutchy.unique', 'on', true);

-- tous les objets ordinaires pour les trois comptes de l'équipe
insert into inventory (uid, item, qty)
select p.id, i.item, 1 from profiles p
cross join unnest(array['f_neon', 'f_pixel', 'f_point', 'f_givre', 'f_prism', 'f_circuit', 'f_orbit', 'f_onde', 'f_legend', 'f_eclipse', 'f_braise', 'f_couronne', 't_rookie', 't_squad', 't_booster', 't_bavard', 't_polyvalent', 't_tryhard', 't_noctambule', 't_sniper', 't_hype', 't_viral', 't_clutch', 't_veteran', 't_collection', 't_legende', 't_mvp', 't_goat', 'b_grid', 'b_points', 'b_diag', 'b_lignes', 'b_scan', 'b_carbon', 'b_circuit', 'b_damier', 'b_topo', 'b_soleil', 'b_glitch', 'b_etoiles', 'n_ice', 'n_menthe', 'n_corail', 'n_sable', 'n_violet', 'n_rose', 'n_lagon', 'n_citron', 'n_sunset', 'n_or', 'n_chrome', 'n_prisme', 'e_gg', 'e_rage', 'e_clutch', 'e_legend', 's_coin', 's_laser', 's_levelup', 's_arcade', 's_boss', 's_corne', 'p_glacier', 'p_rouge', 'p_camo', 'p_carbone', 'p_or', 'p_prisme', 'j_eclair', 'j_glitch', 'j_teleport', 'j_onde', 'k_givre', 'k_holo', 'k_glitch', 'k_or', 'u_vitrine']) as i(item)
where p.handle in ('klutchy', 'val', 'dugg')
on conflict (uid, item) do update set qty = greatest(inventory.qty, 1), updated_at = now();

-- 10 boosts de chaque sorte (sans jamais en retirer)
insert into inventory (uid, item, qty)
select p.id, i.item, 10 from profiles p
cross join unnest(array['boost_rare', 'boost_epique', 'boost_legendaire']) as i(item)
where p.handle in ('klutchy', 'val', 'dugg')
on conflict (uid, item) do update set qty = greatest(inventory.qty, 10), updated_at = now();

-- les uniques
insert into inventory (uid, item, qty)
select p.id, i.item, 1 from profiles p
cross join unnest(array['f_officiel', 't_officiel', 'b_officiel', 'n_officiel']) as i(item)
where p.handle = 'klutchy'
on conflict (uid, item) do update set qty = 1, updated_at = now();

insert into inventory (uid, item, qty)
select p.id, i.item, 1 from profiles p
cross join unnest(array['f_ceo', 't_ceo', 'b_ceo', 'n_ceo']) as i(item)
where p.handle in ('val', 'dugg')
on conflict (uid, item) do update set qty = 1, updated_at = now();

-- équipés tout de suite (chacun peut ensuite changer depuis Objectifs › Collection)
update profiles set cosmetics = cosmetics || '{"frame": "f_officiel", "title": "t_officiel", "banner": "b_officiel", "color": "n_officiel"}'::jsonb where handle = 'klutchy';
update profiles set cosmetics = cosmetics || '{"frame": "f_ceo", "title": "t_ceo", "banner": "b_ceo", "color": "n_ceo"}'::jsonb where handle in ('val', 'dugg');

commit;
