-- Paperless Society — Order system v2
-- Pricing: £30 per physical NFC card + £80 per unique digital profile. UK delivery free.
-- Supports: card only, profile only, both; just me / several cards for me / a team;
-- one set of details per unique person; shared team branding; uploads; Stripe payment.
-- Old orders keep working (pricing_version 1).

alter table public.orders
  add column pricing_version int not null default 1,
  add column cards_qty int,
  add column profiles_qty int,
  add column same_info boolean,
  add column branding jsonb not null default '{}',
  add column people jsonb not null default '[]',
  add column delivery_gbp numeric(8,2) not null default 0,
  add column stripe_session_id text,
  add column paid_at timestamptz;

alter table public.orders drop constraint orders_card_count_check;
alter table public.orders add constraint orders_card_count_check check (card_count ~ '^([0-9]{1,3}|5\+)$');
alter table public.orders drop constraint orders_audience_check;
alter table public.orders add constraint orders_audience_check check (audience in ('me', 'me_multi', 'business', 'team', 'mixed'));
-- Profile-only orders have nothing to post
alter table public.orders alter column address_line1 drop not null;
alter table public.orders alter column city drop not null;
alter table public.orders alter column postcode drop not null;

-- ─────────────────────────────────────────────
-- Place an order (v2). Price is always worked out here, never taken from the browser.
-- ─────────────────────────────────────────────
create function public.submit_order_v2(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_kind   text := p->>'kind';           -- card | profile | both
  v_who    text := p->>'who';            -- me | me_multi | team
  v_qty    int;
  v_same   boolean;
  v_cards  int;
  v_profs  int;
  v_sets   int;
  v_total  numeric;
  v_people jsonb := coalesce(p->'people', '[]'::jsonb);
  v_brand  jsonb := coalesce(p->'branding', '{}'::jsonb);
  v_art    text[] := '{}';
  v_paths  text[] := '{}';
  v_path   text;
  v_person jsonb;
  v_key    text;
  v_val    jsonb;
  v_ref    text;
  v_email  text := lower(btrim(coalesce(p->>'email', '')));
  v_design text := coalesce(nullif(p->'branding'->>'design_style', ''), 'custom');
  v_person_keys text[] := array[
    'first_name','last_name','job_title','company','bio','photo_path',
    'email','mobile','phone','whatsapp','website','address',
    'linkedin','instagram','facebook','tiktok','youtube','x','other_social',
    'booking','google_review','portfolio','other_links',
    'logo_path','cover_path','brand_colours','design_notes',
    'card_name','card_company','card_title','card_url','card_colours','card_notes','card_artwork_path'];
  v_brand_keys text[] := array['shared','logo_path','cover_path','brand_colours','design_style','design_notes','card_colours'];
  v_path_re text := '^pending/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp|pdf)$';
begin
  if pg_column_size(p) > 400000 then raise exception 'That order is too large. Please email us instead.'; end if;
  if v_kind is null or v_kind not in ('card', 'profile', 'both') then raise exception 'Choose what you''d like to order.'; end if;
  if v_who is null or v_who not in ('me', 'me_multi', 'team') then raise exception 'Choose who you''re ordering for.'; end if;

  begin v_qty := coalesce(nullif(p->>'quantity', '')::int, 1);
  exception when others then raise exception 'Choose how many.'; end;
  if v_who = 'me' then v_qty := 1; end if;
  if v_qty < 1 or v_qty > 50 then raise exception 'Orders online go up to 50. For more, get in touch for a quote.'; end if;
  if v_who = 'me_multi' and v_qty < 2 then raise exception 'Choose 2 or more for several cards.'; end if;

  v_same := case v_who when 'me' then true when 'team' then (v_qty = 1)
                       else coalesce((p->>'same_info')::boolean, true) end;
  if v_who = 'me_multi' and v_kind = 'profile' then v_same := false; end if; -- several profiles = several people
  v_sets  := case when v_same then 1 else v_qty end;
  v_cards := case when v_kind in ('card', 'both') then v_qty else 0 end;
  v_profs := case when v_kind in ('profile', 'both') then v_sets else 0 end;
  v_total := 30 * v_cards + 80 * v_profs;

  -- Details: exactly one set per unique person/card design
  if jsonb_typeof(v_people) <> 'array' or jsonb_array_length(v_people) <> v_sets then
    raise exception 'Some details are missing. Go back and check each person.';
  end if;
  for v_person in select * from jsonb_array_elements(v_people) loop
    if jsonb_typeof(v_person) <> 'object' then raise exception 'Some details are missing.'; end if;
    for v_key, v_val in select * from jsonb_each(v_person) loop
      if not v_key = any(v_person_keys) or jsonb_typeof(v_val) <> 'string' or char_length(v_val #>> '{}') > 1000 then
        raise exception 'Some details weren''t in the right format.';
      end if;
      if v_key like '%_path' and v_val #>> '{}' <> '' then v_paths := v_paths || (v_val #>> '{}'); end if;
    end loop;
    if v_kind in ('profile', 'both') and btrim(coalesce(v_person->>'first_name', '')) = '' then
      raise exception 'Add a first name for every profile.';
    end if;
    if v_kind = 'card' and coalesce(v_person->>'card_url', '') !~* '^https?://[^\s]+$' then
      raise exception 'Add the web address each card should open, starting with https://';
    end if;
  end loop;

  if jsonb_typeof(v_brand) <> 'object' then raise exception 'Branding details weren''t in the right format.'; end if;
  for v_key, v_val in select * from jsonb_each(v_brand) loop
    if not v_key = any(v_brand_keys) or jsonb_typeof(v_val) <> 'string' or char_length(v_val #>> '{}') > 1000 then
      raise exception 'Branding details weren''t in the right format.';
    end if;
    if v_key like '%_path' and v_val #>> '{}' <> '' then v_paths := v_paths || (v_val #>> '{}'); end if;
  end loop;
  if v_design not in ('black', 'green', 'white', 'custom') then v_design := 'custom'; end if;

  if jsonb_typeof(p->'artwork_paths') = 'array' then
    if jsonb_array_length(p->'artwork_paths') > 3 then raise exception 'Upload up to 3 artwork files.'; end if;
    select coalesce(array_agg(x), '{}') into v_art from jsonb_array_elements_text(p->'artwork_paths') x;
    v_paths := v_paths || v_art;
  end if;

  -- Every upload must be real, uploaded through the form, and not used by another order
  if array_length(v_paths, 1) > 3 * v_sets + 10 then raise exception 'Too many files on one order.'; end if;
  foreach v_path in array v_paths loop
    if v_path !~ v_path_re
       or not exists (select 1 from storage.objects where bucket_id = 'order-artwork' and name = v_path)
       or exists (select 1 from public.orders o where v_path = any(o.artwork_paths)) then
      raise exception 'One of your files didn''t upload properly. Remove it and add it again.';
    end if;
  end loop;
  select coalesce(array_agg(distinct x), '{}') into v_paths from unnest(v_paths) x;

  -- Buyer
  if v_email !~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'Enter a valid email address.'; end if;
  if btrim(coalesce(p->>'customer_name', '')) = '' then raise exception 'Add your name.'; end if;
  if v_cards > 0 and (btrim(coalesce(p->>'address_line1', '')) = '' or btrim(coalesce(p->>'city', '')) = ''
                      or coalesce(p->>'postcode', '') !~ '^[A-Za-z0-9 ]{2,12}$') then
    raise exception 'Add the delivery address for your cards.';
  end if;

  loop
    v_ref := 'PS-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from public.orders where reference = v_ref);
  end loop;

  insert into public.orders (
    reference, user_id, order_type, card_count, audience, package, unit_price_gbp, total_gbp,
    design, print_name, print_company, design_notes,
    customer_name, email, phone, address_line1, address_line2, city, postcode, status,
    artwork_paths, pricing_version, cards_qty, profiles_qty, same_info, branding, people, delivery_gbp
  ) values (
    v_ref, auth.uid(), 'checkout', v_cards::text, v_who,
    case v_kind when 'both' then 'complete' else v_kind end,
    null, v_total,
    v_design,
    left(nullif(btrim(coalesce(v_people->0->>'card_name', concat_ws(' ', v_people->0->>'first_name', v_people->0->>'last_name'))), ''), 80),
    left(nullif(btrim(coalesce(v_people->0->>'card_company', v_people->0->>'company', '')), ''), 120),
    left(nullif(btrim(coalesce(v_brand->>'design_notes', '')), ''), 1000),
    left(btrim(p->>'customer_name'), 120), v_email, left(nullif(btrim(coalesce(p->>'phone', '')), ''), 30),
    case when v_cards > 0 then left(btrim(p->>'address_line1'), 200) end,
    case when v_cards > 0 then left(nullif(btrim(coalesce(p->>'address_line2', '')), ''), 200) end,
    case when v_cards > 0 then left(btrim(p->>'city'), 100) end,
    case when v_cards > 0 then upper(btrim(p->>'postcode')) end,
    'awaiting_payment',
    v_paths, 2, v_cards, v_profs, v_same, v_brand, v_people, 0
  );

  return jsonb_build_object('reference', v_ref, 'total', v_total, 'cards', v_cards, 'profiles', v_profs, 'email', v_email);
end;
$$;

revoke all on function public.submit_order_v2(jsonb) from public;
grant execute on function public.submit_order_v2(jsonb) to anon, authenticated;

-- ─────────────────────────────────────────────
-- Mark paid after Stripe confirms. Called by the website's server with a shared secret
-- kept in Vault (and in Vercel as ORDER_PAYMENT_SECRET). The amount must match.
-- ─────────────────────────────────────────────
create function public.mark_order_paid(p_ref text, p_session text, p_amount_pence bigint, p_secret text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ok boolean;
begin
  select coalesce((select decrypted_secret = p_secret from vault.decrypted_secrets where name = 'order_payment_secret' limit 1), false)
    into v_ok;
  if not v_ok then raise exception 'Not allowed'; end if;
  update public.orders
     set status = 'paid', paid_at = now(), stripe_session_id = p_session
   where reference = p_ref
     and status = 'awaiting_payment'
     and round(total_gbp * 100) = p_amount_pence;
  return found or exists (select 1 from public.orders where reference = p_ref and status <> 'awaiting_payment' and stripe_session_id = p_session);
end;
$$;
revoke all on function public.mark_order_paid(text, text, bigint, text) from public;
grant execute on function public.mark_order_paid(text, text, bigint, text) to anon, authenticated;

-- One-off: create the shared secret (value then copied into Vercel as ORDER_PAYMENT_SECRET)
-- (applied: a random 64-character secret stored in Vault as order_payment_secret, same value in Vercel as ORDER_PAYMENT_SECRET)

-- Lets a customer retry payment: needs both the reference and the email used on the order.
create function public.get_order_for_payment(p_ref text, p_email text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('reference', reference, 'email', email, 'cards', cards_qty, 'profiles', profiles_qty,
                            'total', total_gbp, 'status', status)
  from public.orders
  where reference = upper(btrim(p_ref)) and email = lower(btrim(p_email)) and pricing_version = 2
  limit 1;
$$;
revoke all on function public.get_order_for_payment(text, text) from public;
grant execute on function public.get_order_for_payment(text, text) to anon, authenticated;

-- The old quiz is gone; close its route so orders can only come in at the new prices.
revoke execute on function public.submit_order(jsonb) from anon, authenticated;
