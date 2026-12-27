-- Hobble Tap: email the team about every new website enquiry (including free sticker requests).
-- Same pattern and same Vault secret as 0009_order_alerts. The call is asynchronous and wrapped,
-- so it can never block or fail an enquiry.
create or replace function public.enquiry_alert_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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
revoke all on function public.enquiry_alert_notify() from public, anon, authenticated;

create trigger enquiry_alert
  after insert on public.enquiries
  for each row execute function public.enquiry_alert_notify();
