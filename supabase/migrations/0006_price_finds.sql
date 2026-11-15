-- Paperless Society — Price finds + AI price checks for the partner ledger
-- Needs 0005_ledger.sql first.
--
-- Price finds are kept apart from the accounts: they are prices the partners
-- spotted, not money spent. An AI check (Supabase Edge Function "price-review")
-- reads the finds and recent spending and writes a recommendation.
-- The first check is run by a partner from /ledger/<id>/prices; after that
-- it also runs weekly (pg_cron, Mondays).

create table public.ledger_price_finds (
  id              uuid primary key default gen_random_uuid(),
  ledger_id       uuid not null references public.ledgers (id) on delete cascade,
  product         text not null check (char_length(product) between 1 and 120),
  supplier        text not null check (char_length(supplier) between 1 and 120),
  url             text check (url ~* '^https?://' and char_length(url) <= 500),
  price_pence     bigint not null check (price_pence > 0 and price_pence <= 100000000),
  quantity        int not null default 1 check (quantity between 1 and 1000000),
  delivery_pence  bigint not null default 0 check (delivery_pence between 0 and 10000000),
  includes_vat    boolean not null default true,
  found_on        date not null default current_date,
  note            text check (char_length(note) <= 500),
  created_by      uuid not null references auth.users (id),
  created_at      timestamptz not null default now()
);
create index ledger_price_finds_ledger_idx on public.ledger_price_finds (ledger_id, product, found_on desc);

create table public.ledger_price_reviews (
  id          uuid primary key default gen_random_uuid(),
  ledger_id   uuid not null references public.ledgers (id) on delete cascade,
  kind        text not null check (kind in ('first', 'manual', 'weekly')),
  summary     text not null check (char_length(summary) <= 20000),
  model       text,
  find_count  int not null default 0,
  created_by  uuid references auth.users (id),
  created_at  timestamptz not null default now()
);
create index ledger_price_reviews_ledger_idx on public.ledger_price_reviews (ledger_id, created_at desc);

alter table public.ledger_price_finds   enable row level security;
alter table public.ledger_price_reviews enable row level security;

create policy "Members read price finds" on public.ledger_price_finds
  for select to authenticated using (public.is_ledger_member(ledger_id));
create policy "Members read price checks" on public.ledger_price_reviews
  for select to authenticated using (public.is_ledger_member(ledger_id));

-- Writes only through these functions (reviews are written by the Edge Function)
create function public.ledger_add_price_find(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ledger uuid;
  v_price  bigint;
  v_qty    int;
  v_deliv  bigint;
  v_url    text := nullif(btrim(coalesce(p->>'url', '')), '');
  v_id     uuid;
begin
  begin
    v_ledger := (p->>'ledger_id')::uuid;
    v_price  := (p->>'price_pence')::bigint;
    v_qty    := coalesce(nullif(p->>'quantity', '')::int, 1);
    v_deliv  := coalesce(nullif(p->>'delivery_pence', '')::bigint, 0);
  exception when others then
    raise exception 'Check the price and quantity and try again.';
  end;
  if v_ledger is null or not public.is_ledger_member(v_ledger) then
    raise exception 'You are not a member of this ledger.';
  end if;
  if char_length(btrim(coalesce(p->>'product', ''))) = 0 then
    raise exception 'Say what the product is.';
  end if;
  if char_length(btrim(coalesce(p->>'supplier', ''))) = 0 then
    raise exception 'Add the supplier.';
  end if;
  if v_price is null or v_price <= 0 or v_price > 100000000 then
    raise exception 'Enter a price above £0.';
  end if;
  if v_qty < 1 or v_qty > 1000000 then
    raise exception 'Quantity must be at least 1.';
  end if;
  if v_deliv < 0 then
    raise exception 'Delivery can''t be negative.';
  end if;
  if v_url is not null and (v_url !~* '^https?://' or char_length(v_url) > 500) then
    raise exception 'The link should start with https://';
  end if;

  insert into public.ledger_price_finds (
    ledger_id, product, supplier, url, price_pence, quantity, delivery_pence,
    includes_vat, found_on, note, created_by
  ) values (
    v_ledger, left(btrim(p->>'product'), 120), left(btrim(p->>'supplier'), 120), v_url,
    v_price, v_qty, v_deliv,
    coalesce((p->>'includes_vat')::boolean, true),
    least(coalesce(nullif(p->>'found_on', '')::date, current_date), current_date + 1),
    left(nullif(btrim(coalesce(p->>'note', '')), ''), 500),
    auth.uid()
  ) returning id into v_id;

  insert into public.ledger_events (ledger_id, actor, action, note)
  values (v_ledger, auth.uid(), 'added a price find', left(btrim(p->>'product'), 120) || ' — ' || left(btrim(p->>'supplier'), 120));
  return v_id;
end;
$$;

-- Removing a find hides it (archived_at); nothing is deleted.
alter table public.ledger_price_finds add column archived_at timestamptz;

create function public.ledger_archive_price_find(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  f public.ledger_price_finds%rowtype;
begin
  select * into f from public.ledger_price_finds where id = p_id;
  if not found or not public.is_ledger_member(f.ledger_id) then
    raise exception 'That price find wasn''t found.';
  end if;
  if f.created_by <> auth.uid() then
    raise exception 'Only the partner who added it can remove it.';
  end if;
  update public.ledger_price_finds set archived_at = now() where id = p_id and archived_at is null;
  insert into public.ledger_events (ledger_id, actor, action, note)
  values (f.ledger_id, auth.uid(), 'removed a price find', f.product || ' — ' || f.supplier);
end;
$$;

revoke all on function public.ledger_add_price_find(jsonb)   from public, anon, authenticated;
revoke all on function public.ledger_archive_price_find(uuid) from public, anon, authenticated;
grant execute on function public.ledger_add_price_find(jsonb)   to authenticated;
grant execute on function public.ledger_archive_price_find(uuid) to authenticated;

-- ─────────────────────────────────────────────
-- Weekly check: pg_cron calls the Edge Function with a secret kept in Vault.
-- The function checks it with price_review_check_secret (service role only).
-- ─────────────────────────────────────────────
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'price_review_cron_secret',
                           'Lets pg_cron call the price-review Edge Function');

create function public.price_review_check_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select decrypted_secret = p_secret from vault.decrypted_secrets
      where name = 'price_review_cron_secret' limit 1),
    false);
$$;
revoke all on function public.price_review_check_secret(text) from public, anon, authenticated;
grant execute on function public.price_review_check_secret(text) to service_role;

-- Mondays 07:41 UTC
select cron.schedule(
  'ledger-weekly-price-check',
  '41 7 * * 1',
  $cron$
  select net.http_post(
    url     := 'https://swuqjoieffvplsslswwe.supabase.co/functions/v1/price-review',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'price_review_cron_secret')
    ),
    body    := '{"mode":"weekly"}'::jsonb,
    timeout_milliseconds := 120000
  );
  $cron$
);
