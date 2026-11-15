-- Paperless Society / Beep Bop — Milestone 1
-- One login → many profiles → many social links.
-- Run once in Supabase: SQL Editor → New query → paste → Run.

-- ─────────────────────────────────────────────
-- Profiles: each business or personal identity
-- ─────────────────────────────────────────────
create table public.profiles (
  id             uuid primary key default gen_random_uuid(),
  owner_user_id  uuid not null default auth.uid()
                 references auth.users (id) on delete cascade,
  brand          text not null check (brand in ('paperless', 'beepbop')),
  profile_type   text not null check (profile_type in ('business', 'personal', 'creator', 'other')),
  display_name   text not null check (char_length(display_name) between 1 and 80),
  slug           text not null unique
                 check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  company_name   text,
  job_title      text,
  email          text,
  phone          text,
  website        text,
  work_address   text,
  biography      text check (char_length(biography) <= 500),
  avatar_url     text,
  logo_url       text,
  -- Owner chooses what visitors can see (enforced server-side below)
  show_email     boolean not null default false,
  show_phone     boolean not null default false,
  show_address   boolean not null default false,
  status         text not null default 'draft'
                 check (status in ('draft', 'published', 'archived')),
  is_default     boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index profiles_owner_idx on public.profiles (owner_user_id);

-- Only one default profile per account
create unique index profiles_one_default_per_owner
  on public.profiles (owner_user_id) where is_default;

-- ─────────────────────────────────────────────
-- Social links: belong to one profile only
-- ─────────────────────────────────────────────
create table public.social_links (
  id             uuid primary key default gen_random_uuid(),
  profile_id     uuid not null references public.profiles (id) on delete cascade,
  platform       text not null check (platform in
                 ('linkedin', 'instagram', 'facebook', 'tiktok', 'youtube', 'x', 'website', 'other')),
  url            text not null check (url ~* '^https://'),
  display_order  int  not null default 0,
  is_visible     boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index social_links_profile_idx on public.social_links (profile_id, display_order);

-- ─────────────────────────────────────────────
-- Keep updated_at current
-- ─────────────────────────────────────────────
create function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger social_links_touch before update on public.social_links
  for each row execute function public.touch_updated_at();

-- Stop a profile being moved to another account
create function public.lock_profile_owner() returns trigger
language plpgsql as $$
begin
  if new.owner_user_id <> old.owner_user_id then
    raise exception 'Profile ownership cannot be changed';
  end if;
  return new;
end;
$$;

create trigger profiles_lock_owner before update on public.profiles
  for each row execute function public.lock_profile_owner();

-- ─────────────────────────────────────────────
-- Row Level Security: owners only.
-- There is deliberately NO public read policy —
-- visitors go through get_public_profile() below.
-- ─────────────────────────────────────────────
alter table public.profiles     enable row level security;
alter table public.social_links enable row level security;

create policy "Owners read own profiles" on public.profiles
  for select to authenticated using (owner_user_id = auth.uid());
create policy "Owners create own profiles" on public.profiles
  for insert to authenticated with check (owner_user_id = auth.uid());
create policy "Owners update own profiles" on public.profiles
  for update to authenticated
  using (owner_user_id = auth.uid()) with check (owner_user_id = auth.uid());
create policy "Owners delete own profiles" on public.profiles
  for delete to authenticated using (owner_user_id = auth.uid());

create policy "Owners manage own social links" on public.social_links
  for all to authenticated
  using (exists (select 1 from public.profiles p
                 where p.id = profile_id and p.owner_user_id = auth.uid()))
  with check (exists (select 1 from public.profiles p
                 where p.id = profile_id and p.owner_user_id = auth.uid()));

-- ─────────────────────────────────────────────
-- Public profile: the ONLY way visitors read data.
-- Returns published profiles only, and leaves out
-- any field the owner has hidden. No internal IDs.
-- ─────────────────────────────────────────────
create function public.get_public_profile(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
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
      select jsonb_agg(jsonb_build_object('platform', s.platform, 'url', s.url)
                       order by s.display_order)
      from public.social_links s
      where s.profile_id = p.id and s.is_visible
    ), '[]'::jsonb)
  )
  from public.profiles p
  where p.slug = lower(p_slug) and p.status = 'published';
$$;

revoke all on function public.get_public_profile(text) from public;
grant execute on function public.get_public_profile(text) to anon, authenticated;
