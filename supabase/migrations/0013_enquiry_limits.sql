-- Hobble Tap: limits on the enquiry form, checked in the database so they also cover anyone who
-- skips the website and calls submit_enquiry directly.
--   * 3 enquiries an hour from one email address
--   * 200 an hour in total
--   * at most 30 alert emails an hour. Later enquiries are still saved and show on /admin/enquiries.
create index if not exists enquiries_email_idx on public.enquiries (email, created_at desc);

create or replace function public.submit_enquiry(p jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_email text := lower(trim(p->>'email'));
begin
  if pg_column_size(p) > 20000 then raise exception 'Too long'; end if;
  perform pg_advisory_xact_lock(hashtext('submit_enquiry'));  -- so a burst sent at once is still counted
  if (select count(*) from public.enquiries where email = v_email and created_at > now() - interval '1 hour') >= 3
     or (select count(*) from public.enquiries where created_at > now() - interval '1 hour') >= 200 then
    raise exception 'too_many_enquiries';
  end if;
  insert into public.enquiries (kind, name, email, phone, company, message, details)
  values (
    p->>'kind', left(trim(p->>'name'), 120), v_email,
    left(nullif(trim(p->>'phone'), ''), 30), left(nullif(trim(p->>'company'), ''), 120),
    left(nullif(trim(p->>'message'), ''), 2000), coalesce(p->'details', '{}'::jsonb)
  );
  return true;
end; $$;

create or replace function public.enquiry_alert_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.enquiries where created_at > now() - interval '1 hour') > 30 then return new; end if;
  perform net.http_post(
    url := 'https://swuqjoieffvplsslswwe.supabase.co/functions/v1/enquiry-alert',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-alert-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'order_alert_secret' limit 1)
    ),
    body := jsonb_build_object('id', new.id)
  );
  return new;
exception when others then
  raise warning 'enquiry alert not sent for %: %', new.id, sqlerrm;
  return new;
end;
$$;
