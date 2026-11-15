-- Paperless Society — anonymous order funnel.
-- Counts how many visits reach each step (homepage → order form steps → placed → paid),
-- so the admin page can show where people drop off. Each visit is a random id made fresh
-- in the page (no cookies, nothing stored on the visitor's device, no IP or personal data).
-- Rows are deleted after 90 days.

create table public.funnel_events (
  session    text not null check (session ~ '^([0-9a-f-]{36}|PS-[A-F0-9]{6})$'),
  event      text not null check (event in ('home', 'what', 'qty', 'design', 'details', 'review', 'placed', 'to_stripe', 'paid')),
  created_at timestamptz not null default now(),
  primary key (session, event)
);
create index funnel_events_created_idx on public.funnel_events (created_at);
alter table public.funnel_events enable row level security;
-- No policies: nobody reads or writes the table directly.

create function public.log_funnel_event(p_session text, p_event text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.funnel_events (session, event) values (p_session, p_event)
  on conflict do nothing;
$$;
revoke all on function public.log_funnel_event(text, text) from public;
grant execute on function public.log_funnel_event(text, text) to anon, authenticated;

-- Admin only: visits reaching each step in the last p_days days
create function public.funnel_summary(p_days int default 30)
returns table (event text, visits bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select f.event, count(*)::bigint
    from public.funnel_events f
   where public.is_admin()
     and f.created_at > now() - make_interval(days => least(greatest(p_days, 1), 90))
   group by f.event;
$$;
revoke all on function public.funnel_summary(int) from public, anon;
grant execute on function public.funnel_summary(int) to authenticated;

-- Keep 90 days only
select cron.schedule('funnel-cleanup', '23 3 * * *',
  $cron$ delete from public.funnel_events where created_at < now() - interval '90 days' $cron$);
