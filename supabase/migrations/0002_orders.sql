-- Paperless Society — Orders from the website's order quiz
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 0001_profiles.sql to have been run first.

create table public.orders (
  id             uuid primary key default gen_random_uuid(),
  reference      text not null unique,
  user_id        uuid references auth.users (id) on delete set null,
  order_type     text not null check (order_type in ('checkout', 'quote')),
  card_count     text not null check (card_count in ('1', '2', '3', '4', '5+')),
  audience       text not null check (audience in ('me', 'business', 'team', 'mixed')),
  package        text not null check (package in ('card', 'profile', 'complete', 'offer80')),
  unit_price_gbp numeric(8,2),
  total_gbp      numeric(8,2),
  design         text not null check (design in ('black', 'green', 'white', 'custom')),
  print_name     text check (char_length(print_name) <= 80),
  print_company  text check (char_length(print_company) <= 120),
  design_notes   text check (char_length(design_notes) <= 1000),
  customer_name  text not null check (char_length(customer_name) between 1 and 120),
  email          text not null check (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  phone          text check (char_length(phone) <= 30),
  address_line1  text not null check (char_length(address_line1) between 1 and 200),
  address_line2  text check (char_length(address_line2) <= 200),
  city           text not null check (char_length(city) between 1 and 100),
  postcode       text not null check (char_length(postcode) between 2 and 12),
  -- Only the Stripe webhook (later) or an admin should move this past 'submitted'
  status         text not null default 'submitted'
                 check (status in ('submitted', 'awaiting_payment', 'paid', 'in_production', 'shipped', 'delivered', 'cancelled')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index orders_user_idx on public.orders (user_id);
create index orders_created_idx on public.orders (created_at desc);

create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

-- Locked down: nobody writes directly. Signed-in customers can read their own orders.
alter table public.orders enable row level security;

create policy "Customers read own orders" on public.orders
  for select to authenticated using (user_id = auth.uid());

-- The only way in: validates the order, sets the price on the server, returns a reference.
create function public.submit_order(p jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref     text;
  v_count   text := p->>'card_count';
  v_aud     text := p->>'audience';
  v_pkg     text := p->>'package';
  v_unit    numeric;
  v_qty     int;
  v_type    text;
begin
  -- Prices live here, not in the browser
  v_unit := case v_pkg when 'card' then 20 when 'profile' then 30 when 'complete' then 60 when 'offer80' then 80 end;
  if v_unit is null then raise exception 'Unknown package'; end if;

  v_qty := case when v_count in ('1','2','3','4') then v_count::int end;
  v_type := case when v_qty is null or v_aud in ('team','mixed') then 'quote' else 'checkout' end;

  loop
    v_ref := 'PS-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from public.orders where reference = v_ref);
  end loop;

  insert into public.orders (
    reference, user_id, order_type, card_count, audience, package,
    unit_price_gbp, total_gbp, design, print_name, print_company, design_notes,
    customer_name, email, phone, address_line1, address_line2, city, postcode,
    status
  ) values (
    v_ref, auth.uid(), v_type, v_count, v_aud, v_pkg,
    v_unit, case when v_type = 'checkout' then v_unit * v_qty end,
    p->>'design', nullif(trim(p->>'print_name'), ''), nullif(trim(p->>'print_company'), ''), nullif(trim(p->>'design_notes'), ''),
    trim(p->>'customer_name'), lower(trim(p->>'email')), nullif(trim(p->>'phone'), ''),
    trim(p->>'address_line1'), nullif(trim(p->>'address_line2'), ''), trim(p->>'city'), upper(trim(p->>'postcode')),
    case when v_type = 'checkout' then 'awaiting_payment' else 'submitted' end
  );

  return v_ref;
end;
$$;

revoke all on function public.submit_order(jsonb) from public;
grant execute on function public.submit_order(jsonb) to anon, authenticated;
