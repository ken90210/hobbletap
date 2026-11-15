-- Paperless Society — email the team about every new order, and again when it's paid.
-- A trigger on public.orders calls the order-alert Edge Function through pg_net, with a
-- secret kept in Vault. The call is asynchronous and wrapped so it can never block or
-- fail an order.

create extension if not exists pg_net;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'order_alert_secret',
                           'Lets the database call the order-alert Edge Function');

create or replace function public.order_alert_check_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select decrypted_secret = p_secret from vault.decrypted_secrets
      where name = 'order_alert_secret' limit 1),
    false);
$$;
revoke all on function public.order_alert_check_secret(text) from public, anon, authenticated;
grant execute on function public.order_alert_check_secret(text) to service_role;

create or replace function public.order_alert_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event text;
begin
  if tg_op = 'INSERT' then
    v_event := 'new';
  elsif new.status = 'paid' and old.status is distinct from 'paid' then
    v_event := 'paid';
  else
    return new;
  end if;

  begin
    perform net.http_post(
      url := 'https://swuqjoieffvplsslswwe.supabase.co/functions/v1/order-alert',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-alert-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'order_alert_secret' limit 1)
      ),
      body := jsonb_build_object('id', new.id, 'event', v_event)
    );
  exception when others then
    raise warning 'order alert not sent for %: %', new.reference, sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.order_alert_notify() from public, anon, authenticated;

drop trigger if exists order_alert on public.orders;
create trigger order_alert
  after insert or update of status on public.orders
  for each row execute function public.order_alert_notify();
