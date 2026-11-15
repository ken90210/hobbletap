-- Paperless Society → GoHighLevel CRM, one-way contact sync (Supabase is the master).
--
-- How it works
--   1. Triggers drop a tiny event into crm_outbox when an account is confirmed, an order is
--      placed or paid, or a website form is sent. Nothing here ever calls the CRM, and any
--      error is swallowed so it can never block a sign-up, order or enquiry.
--   2. The crm-sync Edge Function (the only thing holding the CRM token) claims events,
--      re-reads the source row, upserts the contact, saves the CRM contact ID, adds tags.
--   3. The function does nothing until the CRM_SYNC_MODE secret is set to "test" or "live".
--
-- One CRM contact per email address (an account and its orders/enquiries share one contact).
-- Only service_role can read or change any of this.

-- ── Marketing consent on orders (enquiries keep it in details, accounts in user metadata) ──
alter table public.orders add column if not exists marketing_consent boolean not null default false;
alter table public.orders add column if not exists consent_at timestamptz;

-- ── One row per CRM contact we manage ──
create table if not exists public.crm_contacts (
  email                text primary key,
  user_id              uuid unique references auth.users (id) on delete set null,
  crm_contact_id       text unique,
  marketing_consent    boolean not null default false,
  consent_at           timestamptz,
  consent_source       text,
  registration_tagged_at timestamptz,          -- guard: "new-registration" is added once only
  first_synced_at      timestamptz,
  last_synced_at       timestamptz,
  erased_at            timestamptz            -- set on an erasure request: never sync again
);

-- ── Outbox: one row per thing that happened, processed at most once ──
create table if not exists public.crm_outbox (
  id              uuid primary key default gen_random_uuid(),
  event_type      text not null check (event_type in ('registration', 'order_placed', 'order_paid', 'enquiry')),
  source_table    text not null,
  source_id       text not null,
  email           text,                        -- match key, so test mode can pick test records only
  status          text not null default 'pending'
                    check (status in ('pending', 'processing', 'succeeded', 'retry_scheduled', 'dead_letter', 'skipped')),
  attempts        int not null default 0,
  next_attempt_at timestamptz not null default now(),
  locked_until    timestamptz,
  error_category  text,                        -- short, no personal data
  crm_contact_id  text,
  created_at      timestamptz not null default now(),
  processed_at    timestamptz,
  unique (event_type, source_table, source_id) -- the same event can never be queued twice
);
create index if not exists crm_outbox_due on public.crm_outbox (next_attempt_at) where status in ('pending', 'retry_scheduled', 'processing');

alter table public.crm_contacts enable row level security;
alter table public.crm_outbox   enable row level security;
revoke all on public.crm_contacts, public.crm_outbox from public, anon, authenticated;
grant all on public.crm_contacts, public.crm_outbox to service_role;

-- ── Secret so only the database can call the crm-sync function ──
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'crm_sync_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'crm_sync_secret',
                                'Lets the database call the crm-sync Edge Function');
  end if;
end $$;

create or replace function public.crm_sync_check_secret(p_secret text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select decrypted_secret = p_secret from vault.decrypted_secrets
                    where name = 'crm_sync_secret' limit 1), false);
$$;
revoke all on function public.crm_sync_check_secret(text) from public, anon, authenticated;
grant execute on function public.crm_sync_check_secret(text) to service_role;

-- Nudge the function to process the queue now (asynchronous; failures only warn)
create or replace function public.crm_sync_kick()
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://swuqjoieffvplsslswwe.supabase.co/functions/v1/crm-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-crm-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'crm_sync_secret' limit 1)),
    body := '{}'::jsonb);
exception when others then
  raise warning 'crm sync kick failed: %', sqlerrm;
end; $$;
revoke all on function public.crm_sync_kick() from public, anon, authenticated;

create or replace function public.crm_enqueue(p_type text, p_table text, p_id text, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.crm_outbox (event_type, source_table, source_id, email)
  values (p_type, p_table, p_id, nullif(lower(btrim(coalesce(p_email, ''))), ''))
  on conflict (event_type, source_table, source_id) do nothing;
  perform public.crm_sync_kick();
exception when others then
  raise warning 'crm enqueue failed: %', sqlerrm;
end; $$;
revoke all on function public.crm_enqueue(text, text, text, text) from public, anon, authenticated;

-- ── Triggers ──
-- Accounts: once the email address is confirmed (stops fake sign-ups reaching the CRM)
create or replace function public.crm_on_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null
     and (tg_op = 'INSERT' or old.email_confirmed_at is null) then
    perform public.crm_enqueue('registration', 'auth.users', new.id::text, new.email);
  end if;
  return new;
exception when others then
  raise warning 'crm user trigger: %', sqlerrm;
  return new;
end; $$;
revoke all on function public.crm_on_user() from public, anon, authenticated;
drop trigger if exists crm_sync_user on auth.users;
create trigger crm_sync_user after insert or update of email_confirmed_at on auth.users
  for each row execute function public.crm_on_user();

create or replace function public.crm_on_order()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.crm_enqueue('order_placed', 'orders', new.id::text, new.email);
  elsif new.status = 'paid' and old.status is distinct from 'paid' then
    perform public.crm_enqueue('order_paid', 'orders', new.id::text, new.email);
  end if;
  return new;
exception when others then
  raise warning 'crm order trigger: %', sqlerrm;
  return new;
end; $$;
revoke all on function public.crm_on_order() from public, anon, authenticated;
drop trigger if exists crm_sync_order on public.orders;
create trigger crm_sync_order after insert or update of status on public.orders
  for each row execute function public.crm_on_order();

create or replace function public.crm_on_enquiry()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.crm_enqueue('enquiry', 'enquiries', new.id::text, new.email);
  return new;
exception when others then
  raise warning 'crm enquiry trigger: %', sqlerrm;
  return new;
end; $$;
revoke all on function public.crm_on_enquiry() from public, anon, authenticated;
drop trigger if exists crm_sync_enquiry on public.enquiries;
create trigger crm_sync_enquiry after insert on public.enquiries
  for each row execute function public.crm_on_enquiry();

-- ── Orders with consent: wraps submit_order_v2 so the consent is saved in the same transaction ──
create or replace function public.submit_order_v3(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  r := public.submit_order_v2(p);
  if coalesce((p->>'marketing_consent')::boolean, false) then
    update public.orders set marketing_consent = true, consent_at = now()
     where reference = r->>'reference';
  end if;
  return r;
end; $$;
revoke all on function public.submit_order_v3(jsonb) from public;
grant execute on function public.submit_order_v3(jsonb) to anon, authenticated;

-- ── Worker helpers (service_role only) ──
-- Claim due events; expired locks are reclaimed. p_email_like limits test mode to test records.
create or replace function public.crm_claim_events(p_limit int, p_email_like text default null)
returns setof public.crm_outbox language plpgsql security definer set search_path = '' as $$
begin
  return query
  update public.crm_outbox o
     set status = 'processing', attempts = o.attempts + 1, locked_until = now() + interval '2 minutes'
   where o.id in (
     select id from public.crm_outbox
      where ((status in ('pending', 'retry_scheduled') and next_attempt_at <= now())
          or (status = 'processing' and locked_until < now()))
        and (p_email_like is null or email like p_email_like)
      order by created_at
      limit greatest(1, least(p_limit, 50))
      for update skip locked)
  returning o.*;
end; $$;
revoke all on function public.crm_claim_events(int, text) from public, anon, authenticated;
grant execute on function public.crm_claim_events(int, text) to service_role;

-- Retry anything still waiting every 5 minutes (cheap no-op while the sync is off)
do $$ begin
  perform cron.unschedule('crm-sync-retry') where exists (select 1 from cron.job where jobname = 'crm-sync-retry');
  perform cron.schedule('crm-sync-retry', '*/5 * * * *', 'select public.crm_sync_kick()');
end $$;
