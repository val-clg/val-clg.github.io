-- ============================================================================
-- Notifications push : chaque nouvelle notification (j'aime, commentaire, Hype, abonnement, lobby)
-- et chaque message privé appelle la fonction « push » (supabase/functions/push), qui prévient
-- les appareils de la personne. Peut être relancé sans risque.
-- ============================================================================
create extension if not exists pg_net with schema extensions;

-- les appareils où la personne a activé les notifications (un appareil = un abonnement)
create table if not exists push_subscriptions (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  uid uuid not null default auth.uid() references profiles on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_uid on push_subscriptions (uid);
alter table push_subscriptions enable row level security;
-- chacun gère ses appareils ; un appareil passe d'un compte à l'autre quand on change de compte
drop policy if exists "les siens" on push_subscriptions;
create policy "les siens" on push_subscriptions for select to authenticated using (uid = auth.uid());
drop policy if exists "ajouter" on push_subscriptions;
create policy "ajouter" on push_subscriptions for insert to authenticated with check (uid = auth.uid());
drop policy if exists "retirer" on push_subscriptions;
create policy "retirer" on push_subscriptions for delete to authenticated using (uid = auth.uid());

-- reprendre un appareil déjà enregistré par un autre compte du même téléphone
create or replace function push_register(p_endpoint text, p_p256dh text, p_auth text) returns void
language sql security definer set search_path = public as $$
  insert into push_subscriptions (endpoint, uid, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set uid = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
$$;
grant execute on function push_register(text, text, text) to authenticated;
create or replace function push_unregister(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint;
$$;
grant execute on function push_unregister(text) to authenticated;

-- chaque notification et chaque message n'est envoyé qu'une fois
alter table notifs add column if not exists pushed boolean not null default false;
alter table messages add column if not exists pushed boolean not null default false;

create or replace function push_call() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare k text;
begin
  -- rien à faire si personne n'a activé les notifications (les deux tables n'ont pas les mêmes colonnes : un bloc par table)
  if tg_table_name = 'notifs' then
    if not exists (select 1 from push_subscriptions where uid = new.to_id) then return new; end if;
    k := 'notif';
  else
    if new.sys then return new; end if;
    if not exists (
      select 1 from convo_members m join push_subscriptions s on s.uid = m.uid where m.convo_id = new.convo_id and m.uid <> new.uid
    ) then return new; end if;
    k := 'message';
  end if;
  perform net.http_post(
    url := 'https://pyrnslaiyxkdfbpmdefk.supabase.co/functions/v1/push',
    body := jsonb_build_object(k, new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  raise warning 'push_call : %', sqlerrm;
  return new; -- une notification ratée ne doit jamais empêcher d'aimer, commenter ou écrire
end $$;
drop trigger if exists push_call on notifs;   create trigger push_call after insert on notifs for each row execute function push_call();
drop trigger if exists push_call on messages; create trigger push_call after insert on messages for each row execute function push_call();
