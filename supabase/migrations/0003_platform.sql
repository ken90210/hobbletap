-- Paperless Society — Platform modules
-- Admin, photos, buttons (reviews/menus/booking), NFC cards, analytics, leads,
-- family item tags, public city tags and website enquiries.
-- Needs 0001 and 0002 first.

-- ─────────────────────────────────────────────
-- Admins (by email). Only these accounts see /admin.
-- ─────────────────────────────────────────────
create table public.admins (
  email      text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- No policies: nobody reads this table directly.

insert into public.admins (email) values ('globalhobble@gmail.com');

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where a.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Short random codes for cards, e.g. K7Q2M9XD (no 0/O/1/I to avoid mix-ups)
create function public.gen_code(len int default 8) returns text
language plpgsql volatile set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  out text := '';
begin
  for i in 1..len loop
    out := out || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return out;
end; $$;

-- ─────────────────────────────────────────────
-- Profiles: admins can see all; customers can also see orders placed with their email
-- ─────────────────────────────────────────────
create policy "Admins read all profiles" on public.profiles
  for select to authenticated using ((select public.is_admin()));

create policy "Customers read orders placed with their email" on public.orders
  for select to authenticated using (email = lower((select auth.jwt()) ->> 'email'));
create policy "Admins read all orders" on public.orders
  for select to authenticated using ((select public.is_admin()));
create policy "Admins update orders" on public.orders
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ─────────────────────────────────────────────
-- Buttons: the link-tree part of a profile
-- (Google review first, next-visit discount, booking, menu, brochure, pay…)
-- ─────────────────────────────────────────────
create table public.profile_buttons (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles (id) on delete cascade,
  kind          text not null check (kind in ('review', 'discount', 'booking', 'menu', 'brochure', 'payment', 'custom')),
  label         text not null check (char_length(label) between 1 and 60),
  url           text not null check (url ~* '^https://'),
  display_order int  not null default 0,
  is_visible    boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index profile_buttons_profile_idx on public.profile_buttons (profile_id, display_order);
create trigger profile_buttons_touch before update on public.profile_buttons
  for each row execute function public.touch_updated_at();
alter table public.profile_buttons enable row level security;
create policy "Owners manage own buttons" on public.profile_buttons
  for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = profile_id and p.owner_user_id = (select auth.uid())))
  with check (exists (select 1 from public.profiles p where p.id = profile_id and p.owner_user_id = (select auth.uid())));

-- ─────────────────────────────────────────────
-- Family: tracked items (keys, bag, wallet, bike, passport…)
-- ─────────────────────────────────────────────
create table public.tracked_items (
  id              uuid primary key default gen_random_uuid(),
  owner_user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 60),
  finder_message  text check (char_length(finder_message) <= 300),
  contact_phone   text check (char_length(contact_phone) <= 30),
  contact_email   text check (char_length(contact_email) <= 254),
  is_lost         boolean not null default false,
  last_seen_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index tracked_items_owner_idx on public.tracked_items (owner_user_id);
create trigger tracked_items_touch before update on public.tracked_items
  for each row execute function public.touch_updated_at();
alter table public.tracked_items enable row level security;
create policy "Owners manage own items" on public.tracked_items
  for all to authenticated
  using (owner_user_id = (select auth.uid())) with check (owner_user_id = (select auth.uid()));

create table public.item_sightings (
  id          bigint generated always as identity primary key,
  item_id     uuid not null references public.tracked_items (id) on delete cascade,
  lat         double precision check (lat between -90 and 90),
  lng         double precision check (lng between -180 and 180),
  message     text check (char_length(message) <= 500),
  contact     text check (char_length(contact) <= 120),
  created_at  timestamptz not null default now()
);
create index item_sightings_item_idx on public.item_sightings (item_id, created_at desc);
alter table public.item_sightings enable row level security;
create policy "Owners read sightings of own items" on public.item_sightings
  for select to authenticated
  using (exists (select 1 from public.tracked_items t where t.id = item_id and t.owner_user_id = (select auth.uid())));

-- ─────────────────────────────────────────────
-- Public tags: landmarks, stations, parks, benches
-- ─────────────────────────────────────────────
create table public.places (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$'),
  name         text not null check (char_length(name) between 1 and 80),
  area         text check (char_length(area) <= 80),
  category     text not null default 'landmark' check (category in ('landmark', 'station', 'park', 'bench', 'museum', 'food', 'other')),
  description  text check (char_length(description) <= 1500),
  link_url     text check (link_url ~* '^https://'),
  lat          double precision check (lat between -90 and 90),
  lng          double precision check (lng between -180 and 180),
  is_published boolean not null default false,
  tap_count    int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger places_touch before update on public.places
  for each row execute function public.touch_updated_at();
alter table public.places enable row level security;
create policy "Anyone reads published places" on public.places
  for select to anon, authenticated using (is_published or (select public.is_admin()));
create policy "Admins insert places" on public.places
  for insert to authenticated with check ((select public.is_admin()));
create policy "Admins update places" on public.places
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins delete places" on public.places
  for delete to authenticated using ((select public.is_admin()));

-- ─────────────────────────────────────────────
-- NFC cards. The chip stores  https://<site>/c/<CODE>.
-- A card points at a profile, a family item, or a public place.
-- ─────────────────────────────────────────────
create table public.cards (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique check (code ~ '^[A-Z0-9]{6,12}$'),
  owner_user_id  uuid references auth.users (id) on delete set null,
  profile_id     uuid references public.profiles (id) on delete set null,
  item_id        uuid references public.tracked_items (id) on delete set null,
  place_id       uuid references public.places (id) on delete set null,
  label          text check (char_length(label) <= 60),
  is_active      boolean not null default true,
  tap_count      int not null default 0,
  last_tap_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint cards_one_target check (num_nonnulls(profile_id, item_id, place_id) <= 1)
);
create index cards_owner_idx   on public.cards (owner_user_id);
create index cards_profile_idx on public.cards (profile_id);
create index cards_item_idx    on public.cards (item_id);
create index cards_place_idx   on public.cards (place_id);
create trigger cards_touch before update on public.cards
  for each row execute function public.touch_updated_at();
alter table public.cards enable row level security;
create policy "Owners read own cards" on public.cards
  for select to authenticated using (owner_user_id = (select auth.uid()) or (select public.is_admin()));
create policy "Admins manage cards" on public.cards
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
-- Customers change their cards only through the functions below.

-- ─────────────────────────────────────────────
-- Analytics + leads
-- ─────────────────────────────────────────────
create table public.profile_events (
  id          bigint generated always as identity primary key,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('view', 'tap', 'qr', 'save', 'click', 'lead')),
  created_at  timestamptz not null default now()
);
create index profile_events_profile_idx on public.profile_events (profile_id, created_at desc);
alter table public.profile_events enable row level security;
create policy "Owners read own events" on public.profile_events
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = profile_id and p.owner_user_id = (select auth.uid())));

create table public.leads (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  email       text check (char_length(email) <= 254),
  phone       text check (char_length(phone) <= 30),
  message     text check (char_length(message) <= 1000),
  created_at  timestamptz not null default now(),
  constraint leads_contact check (email is not null or phone is not null)
);
create index leads_profile_idx on public.leads (profile_id, created_at desc);
alter table public.leads enable row level security;
create policy "Owners read own leads" on public.leads
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = profile_id and p.owner_user_id = (select auth.uid())));
create policy "Owners delete own leads" on public.leads
  for delete to authenticated
  using (exists (select 1 from public.profiles p where p.id = profile_id and p.owner_user_id = (select auth.uid())));

-- ─────────────────────────────────────────────
-- Website enquiries: contact, free paper audit, team quotes
-- ─────────────────────────────────────────────
create table public.enquiries (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('contact', 'paper_audit', 'team_quote')),
  name        text not null check (char_length(name) between 1 and 120),
  email       text not null check (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  phone       text check (char_length(phone) <= 30),
  company     text check (char_length(company) <= 120),
  message     text check (char_length(message) <= 2000),
  details     jsonb not null default '{}'::jsonb,
  status      text not null default 'new' check (status in ('new', 'in_progress', 'done')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index enquiries_created_idx on public.enquiries (created_at desc);
create trigger enquiries_touch before update on public.enquiries
  for each row execute function public.touch_updated_at();
alter table public.enquiries enable row level security;
create policy "Admins read enquiries" on public.enquiries
  for select to authenticated using ((select public.is_admin()));
create policy "Admins update enquiries" on public.enquiries
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ─────────────────────────────────────────────
-- Public profile now includes photo, logo and buttons
-- ─────────────────────────────────────────────
create or replace function public.get_public_profile(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'slug',         p.slug,
    'brand',        p.brand,
    'profile_type', p.profile_type,
    'display_name', p.display_name,
    'company_name', p.company_name,
    'job_title',    p.job_title,
    'biography',    p.biography,
    'website',      p.website,
    'avatar_url',   p.avatar_url,
    'logo_url',     p.logo_url,
    'email',        case when p.show_email   then p.email        end,
    'phone',        case when p.show_phone   then p.phone        end,
    'work_address', case when p.show_address then p.work_address end,
    'social_links', coalesce((
      select jsonb_agg(jsonb_build_object('platform', s.platform, 'url', s.url) order by s.display_order)
      from public.social_links s where s.profile_id = p.id and s.is_visible
    ), '[]'::jsonb),
    'buttons', coalesce((
      select jsonb_agg(jsonb_build_object('kind', b.kind, 'label', b.label, 'url', b.url) order by b.display_order)
      from public.profile_buttons b where b.profile_id = p.id and b.is_visible
    ), '[]'::jsonb)
  )
  from public.profiles p
  where p.slug = lower(p_slug) and p.status = 'published';
$$;

-- ─────────────────────────────────────────────
-- Functions visitors can call (validated, minimal)
-- ─────────────────────────────────────────────

-- Count a view / QR scan / contact save / button click on a published profile
create function public.log_profile_event(p_slug text, p_kind text)
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_kind not in ('view', 'qr', 'save', 'click') then return; end if;
  select id into v_id from public.profiles where slug = lower(p_slug) and status = 'published';
  if v_id is not null then
    insert into public.profile_events (profile_id, kind) values (v_id, p_kind);
  end if;
end; $$;

-- "Share your details" form on a profile
create function public.submit_lead(p_slug text, p_name text, p_email text, p_phone text, p_message text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_email text := nullif(lower(trim(p_email)), ''); v_phone text := nullif(trim(p_phone), '');
begin
  select id into v_id from public.profiles where slug = lower(p_slug) and status = 'published';
  if v_id is null then return false; end if;
  if v_email is null and v_phone is null then raise exception 'Add an email or phone number'; end if;
  if v_email is not null and v_email !~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'Invalid email'; end if;
  insert into public.leads (profile_id, name, email, phone, message)
  values (v_id, left(trim(p_name), 120), v_email, left(v_phone, 30), left(nullif(trim(p_message), ''), 1000));
  insert into public.profile_events (profile_id, kind) values (v_id, 'lead');
  return true;
end; $$;

-- Website forms
create function public.submit_enquiry(p jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into public.enquiries (kind, name, email, phone, company, message, details)
  values (
    p->>'kind', left(trim(p->>'name'), 120), lower(trim(p->>'email')),
    left(nullif(trim(p->>'phone'), ''), 30), left(nullif(trim(p->>'company'), ''), 120),
    left(nullif(trim(p->>'message'), ''), 2000), coalesce(p->'details', '{}'::jsonb)
  );
  return true;
end; $$;

-- A card was tapped: log it and say where to send the visitor
create function public.resolve_card(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.cards; v_slug text; v_status text;
begin
  select * into c from public.cards where code = upper(p_code);
  if c.id is null then return jsonb_build_object('type', 'unknown'); end if;
  if not c.is_active then return jsonb_build_object('type', 'disabled'); end if;

  update public.cards set tap_count = tap_count + 1, last_tap_at = now() where id = c.id;

  if c.profile_id is not null then
    select slug, status into v_slug, v_status from public.profiles where id = c.profile_id;
    if v_status = 'published' then
      insert into public.profile_events (profile_id, kind) values (c.profile_id, 'tap');
      return jsonb_build_object('type', 'profile', 'slug', v_slug);
    end if;
    return jsonb_build_object('type', 'unpublished');
  elsif c.item_id is not null then
    update public.tracked_items set last_seen_at = now() where id = c.item_id;
    insert into public.item_sightings (item_id) values (c.item_id);
    return jsonb_build_object('type', 'item', 'code', c.code);
  elsif c.place_id is not null then
    update public.places set tap_count = tap_count + 1 where id = c.place_id returning slug into v_slug;
    return jsonb_build_object('type', 'place', 'slug', v_slug);
  end if;
  return jsonb_build_object('type', 'unassigned', 'claimable', c.owner_user_id is null);
end; $$;

-- What a finder sees when they tap a family item tag
create function public.get_item_public(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'name', t.name, 'is_lost', t.is_lost, 'finder_message', t.finder_message,
    'contact_phone', t.contact_phone, 'contact_email', t.contact_email
  )
  from public.cards c join public.tracked_items t on t.id = c.item_id
  where c.code = upper(p_code) and c.is_active;
$$;

-- Finder chooses to share where they found it
create function public.report_sighting(p_code text, p_lat double precision, p_lng double precision, p_message text, p_contact text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_item uuid;
begin
  select item_id into v_item from public.cards where code = upper(p_code) and is_active and item_id is not null;
  if v_item is null then return false; end if;
  insert into public.item_sightings (item_id, lat, lng, message, contact)
  values (v_item, p_lat, p_lng, left(nullif(trim(p_message), ''), 500), left(nullif(trim(p_contact), ''), 120));
  update public.tracked_items set last_seen_at = now() where id = v_item;
  return true;
end; $$;

-- ─────────────────────────────────────────────
-- Functions for signed-in customers
-- ─────────────────────────────────────────────

-- Make a new card link for yourself (for blank NFC cards / stickers you write yourself)
create function public.create_my_card(p_label text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_code text; v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if (select count(*) from public.cards where owner_user_id = v_uid) >= 50 then
    raise exception 'Card limit reached';
  end if;
  loop
    v_code := public.gen_code(8);
    exit when not exists (select 1 from public.cards where code = v_code);
  end loop;
  insert into public.cards (code, owner_user_id, label) values (v_code, v_uid, left(nullif(trim(p_label), ''), 60));
  return v_code;
end; $$;

-- Claim a pre-printed card by the code on its back
create function public.claim_card(p_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); c public.cards;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  select * into c from public.cards where code = upper(trim(p_code));
  if c.id is null then return false; end if;
  if c.owner_user_id is not null and c.owner_user_id <> v_uid then return false; end if;
  if c.place_id is not null then return false; end if;
  update public.cards set owner_user_id = v_uid where id = c.id;
  return true;
end; $$;

-- Point one of your cards at a profile, an item, or nothing
create function public.assign_card(p_code text, p_profile_id uuid, p_item_id uuid, p_label text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if p_profile_id is not null and p_item_id is not null then raise exception 'Choose one target'; end if;
  if p_profile_id is not null and not exists (select 1 from public.profiles where id = p_profile_id and owner_user_id = v_uid) then
    raise exception 'Profile not found';
  end if;
  if p_item_id is not null and not exists (select 1 from public.tracked_items where id = p_item_id and owner_user_id = v_uid) then
    raise exception 'Item not found';
  end if;
  update public.cards
     set profile_id = p_profile_id, item_id = p_item_id, place_id = null,
         label = left(nullif(trim(p_label), ''), 60)
   where code = upper(p_code) and owner_user_id = v_uid;
  return found;
end; $$;

create function public.release_card(p_code text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.cards set owner_user_id = null, profile_id = null, item_id = null, label = null
   where code = upper(p_code) and owner_user_id = auth.uid();
  return found;
end; $$;

-- Admin: make a batch of blank card codes for printing
create function public.admin_create_cards(p_count int, p_place_id uuid default null)
returns setof text language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_count < 1 or p_count > 500 then raise exception 'Between 1 and 500'; end if;
  for i in 1..p_count loop
    loop
      v_code := public.gen_code(8);
      exit when not exists (select 1 from public.cards where code = v_code);
    end loop;
    insert into public.cards (code, place_id) values (v_code, p_place_id);
    return next v_code;
  end loop;
end; $$;

-- Admin overview numbers
create function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'accounts',       (select count(*) from auth.users),
    'profiles',       (select count(*) from public.profiles),
    'live_profiles',  (select count(*) from public.profiles where status = 'published'),
    'orders',         (select count(*) from public.orders),
    'paid_orders',    (select count(*) from public.orders where status in ('paid','in_production','shipped','delivered')),
    'revenue_gbp',    (select coalesce(sum(total_gbp), 0) from public.orders where status in ('paid','in_production','shipped','delivered')),
    'cards',          (select count(*) from public.cards),
    'taps_30d',       (select count(*) from public.profile_events where kind = 'tap' and created_at > now() - interval '30 days'),
    'new_enquiries',  (select count(*) from public.enquiries where status = 'new')
  );
end; $$;

-- Lock down: nothing public by default, then grant exactly what's needed
revoke all on function public.gen_code(int) from public;
revoke all on function public.log_profile_event(text, text) from public;
revoke all on function public.submit_lead(text, text, text, text, text) from public;
revoke all on function public.submit_enquiry(jsonb) from public;
revoke all on function public.resolve_card(text) from public;
revoke all on function public.get_item_public(text) from public;
revoke all on function public.report_sighting(text, double precision, double precision, text, text) from public;
revoke all on function public.create_my_card(text) from public;
revoke all on function public.claim_card(text) from public;
revoke all on function public.assign_card(text, uuid, uuid, text) from public;
revoke all on function public.release_card(text) from public;
revoke all on function public.admin_create_cards(int, uuid) from public;
revoke all on function public.admin_stats() from public;

grant execute on function public.log_profile_event(text, text) to anon, authenticated;
grant execute on function public.submit_lead(text, text, text, text, text) to anon, authenticated;
grant execute on function public.submit_enquiry(jsonb) to anon, authenticated;
grant execute on function public.resolve_card(text) to anon, authenticated;
grant execute on function public.get_item_public(text) to anon, authenticated;
grant execute on function public.report_sighting(text, double precision, double precision, text, text) to anon, authenticated;
grant execute on function public.create_my_card(text) to authenticated;
grant execute on function public.claim_card(text) to authenticated;
grant execute on function public.assign_card(text, uuid, uuid, text) to authenticated;
grant execute on function public.release_card(text) to authenticated;
grant execute on function public.admin_create_cards(int, uuid) to authenticated;
grant execute on function public.admin_stats() to authenticated;

-- ─────────────────────────────────────────────
-- Photos and logos: public bucket, each user writes only inside their own folder
-- ─────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy "Users upload to own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users update own files" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users delete own files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
