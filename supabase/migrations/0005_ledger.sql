-- Paperless Society — Private partner ledger (Ken and Mark only)
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 0001–0004 to have been run first.
--
-- How it's protected:
--   • Only ledger members can read anything (Row Level Security).
--   • Nobody writes to the tables directly. Every change goes through a
--     function below that checks the rules: one record per transaction,
--     the other partner approves, approved entries are never edited
--     (mistakes are fixed with a correcting entry), every action is logged.
--   • Receipts live in a private storage bucket only members can open.
--   • Members are added by the site owner from the SQL Editor, never from the site.

-- ─────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────
create table public.ledgers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(name) between 1 and 80),
  structure   text not null default 'Informal joint venture' check (char_length(structure) <= 80),
  created_at  timestamptz not null default now()
);

create table public.ledger_members (
  ledger_id   uuid not null references public.ledgers (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  label       text not null check (char_length(label) between 1 and 40),
  -- Share of costs and income this partner carries. All members add up to 100.
  cost_share  numeric(5,2) not null check (cost_share between 0 and 100),
  joined_at   timestamptz not null default now(),
  primary key (ledger_id, user_id)
);
create index ledger_members_user_idx on public.ledger_members (user_id);

create table public.ledger_entries (
  id                 uuid primary key default gen_random_uuid(),
  ledger_id          uuid not null references public.ledgers (id) on delete cascade,
  entry_type         text not null check (entry_type in ('spend', 'income', 'settle')),
  entry_date         date not null,
  description        text not null check (char_length(description) between 1 and 160),
  -- Pence. Negative only on a correcting entry.
  amount_pence       bigint not null check (amount_pence <> 0 and abs(amount_pence) <= 100000000),
  vat_pence          bigint not null default 0,
  -- % of this transaction that belongs to this ledger's venture
  ledger_share       smallint not null default 100 check (ledger_share between 1 and 100),
  category           text check (char_length(category) <= 60),
  -- Spend: who paid. Income: who received it. NULL = the business account.
  paid_by            uuid references auth.users (id),
  settle_from        uuid references auth.users (id),
  settle_to          uuid references auth.users (id),
  purpose            text check (char_length(purpose) <= 1000),
  -- A label for the accountant, not a ruling
  tax_treatment      text not null default 'review'
                     check (tax_treatment in ('review', 'running', 'capital', 'private')),
  is_capital         boolean not null default false,
  is_pre_trading     boolean not null default false,
  is_mixed_use       boolean not null default false,
  receipt_path       text,
  no_receipt_reason  text check (char_length(no_receipt_reason) <= 300),
  status             text not null default 'pending'
                     check (status in ('pending', 'approved', 'disputed', 'withdrawn')),
  corrects_id        uuid references public.ledger_entries (id),
  corrected_by_id    uuid references public.ledger_entries (id),
  created_by         uuid not null references auth.users (id),
  created_at         timestamptz not null default now(),
  check (entry_type <> 'settle'
         or (settle_from is not null and settle_to is not null and settle_from <> settle_to))
);
create index ledger_entries_ledger_idx on public.ledger_entries (ledger_id, entry_date desc, created_at desc);

-- Audit trail: append-only
create table public.ledger_events (
  id          bigint generated always as identity primary key,
  ledger_id   uuid not null references public.ledgers (id) on delete cascade,
  entry_id    uuid references public.ledger_entries (id) on delete cascade,
  actor       uuid references auth.users (id),
  action      text not null,
  note        text check (char_length(note) <= 1000),
  created_at  timestamptz not null default now()
);
create index ledger_events_ledger_idx on public.ledger_events (ledger_id, created_at desc);

-- ─────────────────────────────────────────────
-- Membership check
-- ─────────────────────────────────────────────
create function public.is_ledger_member(p_ledger uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.ledger_members
    where ledger_id = p_ledger and user_id = auth.uid()
  );
$$;

-- For storage paths shaped "<ledger_id>/<file>"
create function public.is_ledger_member_path(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_folder text := split_part(p_name, '/', 1);
begin
  if v_folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.is_ledger_member(v_folder::uuid);
end;
$$;

-- ─────────────────────────────────────────────
-- Row Level Security: members read; nobody writes directly
-- ─────────────────────────────────────────────
alter table public.ledgers        enable row level security;
alter table public.ledger_members enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.ledger_events  enable row level security;

create policy "Members read their ledgers" on public.ledgers
  for select to authenticated using (public.is_ledger_member(id));
create policy "Members read fellow members" on public.ledger_members
  for select to authenticated using (public.is_ledger_member(ledger_id));
create policy "Members read entries" on public.ledger_entries
  for select to authenticated using (public.is_ledger_member(ledger_id));
create policy "Members read the audit trail" on public.ledger_events
  for select to authenticated using (public.is_ledger_member(ledger_id));

-- ─────────────────────────────────────────────
-- Add an entry
-- ─────────────────────────────────────────────
create function public.ledger_add_entry(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ledger  uuid;
  v_type    text   := p->>'entry_type';
  v_amount  bigint;
  v_vat     bigint;
  v_share   int;
  v_paid    uuid   := nullif(p->>'paid_by', '')::uuid;
  v_from    uuid   := nullif(p->>'settle_from', '')::uuid;
  v_to      uuid   := nullif(p->>'settle_to', '')::uuid;
  v_desc    text   := btrim(coalesce(p->>'description', ''));
  v_receipt text   := nullif(p->>'receipt_path', '');
  v_reason  text   := nullif(btrim(coalesce(p->>'no_receipt_reason', '')), '');
  v_tax     text   := coalesce(nullif(p->>'tax_treatment', ''), 'review');
  v_id      uuid;
begin
  begin
    v_ledger := (p->>'ledger_id')::uuid;
    v_amount := (p->>'amount_pence')::bigint;
    v_vat    := coalesce(nullif(p->>'vat_pence', '')::bigint, 0);
    v_share  := coalesce(nullif(p->>'ledger_share', '')::int, 100);
  exception when others then
    raise exception 'Check the amounts and try again.';
  end;

  if v_ledger is null or not public.is_ledger_member(v_ledger) then
    raise exception 'You are not a member of this ledger.';
  end if;
  if v_type is null or v_type not in ('spend', 'income', 'settle') then
    raise exception 'Choose spend, money in or settle-up.';
  end if;
  if v_amount is null or v_amount <= 0 or v_amount > 100000000 then
    raise exception 'Enter an amount above £0.';
  end if;
  if v_vat < 0 or v_vat > v_amount then
    raise exception 'VAT must be between £0 and the total.';
  end if;
  if (p->>'entry_date') is null or (p->>'entry_date') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Add the date.';
  end if;
  if (p->>'entry_date')::date > current_date + 1 then
    raise exception 'The date can''t be in the future.';
  end if;

  if v_type = 'settle' then
    if v_from is null or v_to is null or v_from = v_to then
      raise exception 'Choose two different partners.';
    end if;
    if not exists (select 1 from public.ledger_members where ledger_id = v_ledger and user_id = v_from)
       or not exists (select 1 from public.ledger_members where ledger_id = v_ledger and user_id = v_to) then
      raise exception 'Both people must be partners in this ledger.';
    end if;
    v_paid := null; v_share := 100; v_vat := 0; v_receipt := null;
    if v_desc = '' then v_desc := 'Settle-up'; end if;
  else
    v_from := null; v_to := null;
    if v_desc = '' then
      raise exception 'Add the supplier or a description.';
    end if;
    if v_paid is not null and not exists
       (select 1 from public.ledger_members where ledger_id = v_ledger and user_id = v_paid) then
      raise exception 'Choose who paid from the partners listed.';
    end if;
    if v_share < 1 or v_share > 100 then
      raise exception 'The share for this venture must be between 1 and 100%%.';
    end if;
  end if;

  if v_type = 'spend' and v_receipt is null and v_reason is null then
    raise exception 'Attach the receipt, or say why there isn''t one.';
  end if;
  if v_receipt is not null and split_part(v_receipt, '/', 1) <> v_ledger::text then
    raise exception 'That receipt doesn''t belong to this ledger.';
  end if;
  if v_tax not in ('review', 'running', 'capital', 'private') then
    v_tax := 'review';
  end if;

  insert into public.ledger_entries (
    ledger_id, entry_type, entry_date, description, amount_pence, vat_pence, ledger_share,
    category, paid_by, settle_from, settle_to, purpose, tax_treatment,
    is_capital, is_pre_trading, is_mixed_use, receipt_path, no_receipt_reason, created_by
  ) values (
    v_ledger, v_type, (p->>'entry_date')::date, left(v_desc, 160), v_amount, v_vat, v_share,
    case when v_type = 'income' then 'Sales income' else left(nullif(p->>'category', ''), 60) end,
    v_paid, v_from, v_to, left(nullif(btrim(coalesce(p->>'purpose', '')), ''), 1000),
    case when v_type = 'spend' then v_tax else 'review' end,
    v_type = 'spend' and coalesce((p->>'is_capital')::boolean, false),
    v_type = 'spend' and coalesce((p->>'is_pre_trading')::boolean, false),
    v_type = 'spend' and coalesce((p->>'is_mixed_use')::boolean, false),
    v_receipt, left(v_reason, 300), auth.uid()
  ) returning id into v_id;

  insert into public.ledger_events (ledger_id, entry_id, actor, action)
  values (v_ledger, v_id, auth.uid(), 'added this');
  return v_id;
end;
$$;

-- ─────────────────────────────────────────────
-- Approve, dispute, withdraw, or add a note
-- ─────────────────────────────────────────────
create function public.ledger_review(p_entry uuid, p_action text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  e       public.ledger_entries%rowtype;
  v_note  text := nullif(btrim(coalesce(p_note, '')), '');
  v_done  text;
begin
  select * into e from public.ledger_entries where id = p_entry for update;
  if not found or not public.is_ledger_member(e.ledger_id) then
    raise exception 'That entry wasn''t found.';
  end if;
  if v_note is not null and char_length(v_note) > 1000 then
    raise exception 'Keep the note under 1,000 characters.';
  end if;

  if p_action = 'approve' then
    if e.created_by = auth.uid() then
      raise exception 'The other partner needs to approve this entry.';
    end if;
    if e.status not in ('pending', 'disputed') then
      raise exception 'This entry can''t be approved now.';
    end if;
    update public.ledger_entries set status = 'approved' where id = e.id;
    v_done := 'approved';
  elsif p_action = 'dispute' then
    if e.created_by = auth.uid() then
      raise exception 'You can''t dispute your own entry. Withdraw it instead.';
    end if;
    if e.status <> 'pending' then
      raise exception 'Only entries waiting for approval can be disputed.';
    end if;
    if v_note is null then
      raise exception 'Say what''s wrong with this entry.';
    end if;
    update public.ledger_entries set status = 'disputed' where id = e.id;
    v_done := 'disputed';
  elsif p_action = 'withdraw' then
    if e.created_by <> auth.uid() then
      raise exception 'Only the partner who added this entry can withdraw it.';
    end if;
    if e.status not in ('pending', 'disputed') then
      raise exception 'Approved entries can''t be withdrawn. Add a correction instead.';
    end if;
    update public.ledger_entries set status = 'withdrawn' where id = e.id;
    if e.corrects_id is not null then
      update public.ledger_entries set corrected_by_id = null
      where id = e.corrects_id and corrected_by_id = e.id;
    end if;
    v_done := 'withdrew this';
  elsif p_action = 'note' then
    if v_note is null then
      raise exception 'Write a note first.';
    end if;
    v_done := 'added a note';
  else
    raise exception 'Unknown action.';
  end if;

  insert into public.ledger_events (ledger_id, entry_id, actor, action, note)
  values (e.ledger_id, e.id, auth.uid(), v_done, v_note);
end;
$$;

-- ─────────────────────────────────────────────
-- Correct an approved entry: adds an equal and
-- opposite entry for approval. The original stays.
-- ─────────────────────────────────────────────
create function public.ledger_correct(p_entry uuid, p_note text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  e      public.ledger_entries%rowtype;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_id   uuid;
begin
  select * into e from public.ledger_entries where id = p_entry for update;
  if not found or not public.is_ledger_member(e.ledger_id) then
    raise exception 'That entry wasn''t found.';
  end if;
  if e.status <> 'approved' then
    raise exception 'Only approved entries need a correction. Withdraw or dispute this one instead.';
  end if;
  if e.corrects_id is not null then
    raise exception 'This is already a correction.';
  end if;
  if e.corrected_by_id is not null then
    raise exception 'A correction already exists for this entry.';
  end if;
  if v_note is null then
    raise exception 'Say what was wrong with the original.';
  end if;

  insert into public.ledger_entries (
    ledger_id, entry_type, entry_date, description, amount_pence, vat_pence, ledger_share,
    category, paid_by, settle_from, settle_to, purpose, tax_treatment,
    is_capital, is_pre_trading, is_mixed_use, no_receipt_reason, corrects_id, created_by
  ) values (
    e.ledger_id, e.entry_type, e.entry_date, left('Correction: ' || e.description, 160),
    -e.amount_pence, -e.vat_pence, e.ledger_share,
    e.category, e.paid_by, e.settle_from, e.settle_to, left(v_note, 1000), e.tax_treatment,
    e.is_capital, e.is_pre_trading, e.is_mixed_use, 'Correction of an earlier entry', e.id, auth.uid()
  ) returning id into v_id;

  update public.ledger_entries set corrected_by_id = v_id where id = e.id;

  insert into public.ledger_events (ledger_id, entry_id, actor, action, note) values
    (e.ledger_id, e.id, auth.uid(), 'added a correction', v_note),
    (e.ledger_id, v_id, auth.uid(), 'added this correction', v_note);
  return v_id;
end;
$$;

-- ─────────────────────────────────────────────
-- Change cost shares (must cover every member and total 100)
-- ─────────────────────────────────────────────
create function public.ledger_set_shares(p_ledger uuid, p_shares jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total   numeric := 0;
  v_count   int;
  v_summary text;
  m         record;
  v_val     numeric;
begin
  if not public.is_ledger_member(p_ledger) then
    raise exception 'You are not a member of this ledger.';
  end if;
  select count(*) into v_count from public.ledger_members where ledger_id = p_ledger;
  if (select count(*) from jsonb_object_keys(p_shares)) <> v_count then
    raise exception 'Give a share for every partner.';
  end if;
  for m in select user_id, label from public.ledger_members where ledger_id = p_ledger loop
    begin
      v_val := (p_shares->>(m.user_id::text))::numeric;
    exception when others then
      v_val := null;
    end;
    if v_val is null or v_val < 0 or v_val > 100 then
      raise exception 'Each share must be between 0 and 100.';
    end if;
    v_total := v_total + v_val;
  end loop;
  if v_total <> 100 then
    raise exception 'The shares must add up to 100.';
  end if;

  update public.ledger_members
     set cost_share = (p_shares->>(user_id::text))::numeric
   where ledger_id = p_ledger;

  select string_agg(label || ' ' || trim(to_char(cost_share, 'FM990.##')) || '%', ', ' order by label)
    into v_summary from public.ledger_members where ledger_id = p_ledger;

  insert into public.ledger_events (ledger_id, actor, action, note)
  values (p_ledger, auth.uid(), 'changed the cost shares', v_summary);
end;
$$;

-- ─────────────────────────────────────────────
-- Owner-only: add a partner. Run from the SQL Editor; not callable from the site.
--   select public.ledger_admin_add_member('Paperless Society', 'you@example.com', 'Ken', 50);
-- ─────────────────────────────────────────────
create function public.ledger_admin_add_member(p_ledger_name text, p_email text, p_label text, p_share numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ledger uuid;
  v_user   uuid;
begin
  select id into v_ledger from public.ledgers where name = p_ledger_name;
  if v_ledger is null then
    insert into public.ledgers (name) values (p_ledger_name) returning id into v_ledger;
  end if;
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if v_user is null then
    raise exception 'No account uses %. Sign up on the site with that email first.', p_email;
  end if;
  insert into public.ledger_members (ledger_id, user_id, label, cost_share)
  values (v_ledger, v_user, p_label, p_share)
  on conflict (ledger_id, user_id) do update set label = excluded.label, cost_share = excluded.cost_share;
  insert into public.ledger_events (ledger_id, actor, action, note)
  values (v_ledger, null, 'added a partner', p_label);
end;
$$;

-- ─────────────────────────────────────────────
-- Function permissions
-- ─────────────────────────────────────────────
revoke all on function public.is_ledger_member(uuid)                      from public, anon, authenticated;
revoke all on function public.is_ledger_member_path(text)                 from public, anon, authenticated;
revoke all on function public.ledger_add_entry(jsonb)                     from public, anon, authenticated;
revoke all on function public.ledger_review(uuid, text, text)             from public, anon, authenticated;
revoke all on function public.ledger_correct(uuid, text)                  from public, anon, authenticated;
revoke all on function public.ledger_set_shares(uuid, jsonb)              from public, anon, authenticated;
revoke all on function public.ledger_admin_add_member(text, text, text, numeric) from public, anon, authenticated;

grant execute on function public.is_ledger_member(uuid)          to authenticated;
grant execute on function public.is_ledger_member_path(text)     to authenticated;
grant execute on function public.ledger_add_entry(jsonb)         to authenticated;
grant execute on function public.ledger_review(uuid, text, text) to authenticated;
grant execute on function public.ledger_correct(uuid, text)      to authenticated;
grant execute on function public.ledger_set_shares(uuid, jsonb)  to authenticated;

-- ─────────────────────────────────────────────
-- Private receipt storage: "<ledger_id>/<random>.<ext>"
-- Members can upload and view. Nobody can overwrite or delete from the site.
-- ─────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ledger-receipts', 'ledger-receipts', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "Ledger members view receipts" on storage.objects
  for select to authenticated
  using (bucket_id = 'ledger-receipts' and public.is_ledger_member_path(name));
create policy "Ledger members upload receipts" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'ledger-receipts' and public.is_ledger_member_path(name));

-- ─────────────────────────────────────────────
-- The first ledger
-- ─────────────────────────────────────────────
insert into public.ledgers (name, structure) values ('Paperless Society', 'Informal joint venture');
