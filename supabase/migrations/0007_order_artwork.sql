-- Paperless Society — Customer artwork uploads on orders
-- Customers upload up to 3 files (PNG, JPG, WebP or PDF, 20 MB each) in the order quiz.
-- Files go straight from the browser into a private bucket. Only admins can open them.
-- Nobody can list, overwrite or delete files from the site.

alter table public.orders add column artwork_paths text[] not null default '{}';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-artwork', 'order-artwork', false, 20971520,
        array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "Customers upload order artwork" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'order-artwork'
    and name ~ '^pending/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp|pdf)$'
  );
create policy "Admins view order artwork" on storage.objects
  for select to authenticated
  using (bucket_id = 'order-artwork' and public.is_admin());

-- submit_order: unchanged, plus artwork_paths (checked: right shape, really uploaded, not used by another order)
create or replace function public.submit_order(p jsonb)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_ref text; v_count text := p->>'card_count'; v_aud text := p->>'audience'; v_pkg text := p->>'package';
  v_unit numeric; v_qty int; v_type text;
  v_art text[] := '{}';
  v_path text;
begin
  v_unit := case v_pkg when 'card' then 20 when 'profile' then 30 when 'complete' then 60 when 'offer80' then 80 end;
  if v_unit is null then raise exception 'Unknown package'; end if;
  v_qty := case when v_count in ('1','2','3','4') then v_count::int end;
  v_type := case when v_qty is null or v_aud in ('team','mixed') then 'quote' else 'checkout' end;

  if jsonb_typeof(p->'artwork_paths') = 'array' then
    if jsonb_array_length(p->'artwork_paths') > 3 then
      raise exception 'Upload up to 3 artwork files.';
    end if;
    for v_path in select jsonb_array_elements_text(p->'artwork_paths') loop
      if v_path !~ '^pending/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp|pdf)$'
         or not exists (select 1 from storage.objects where bucket_id = 'order-artwork' and name = v_path)
         or exists (select 1 from public.orders where v_path = any(artwork_paths)) then
        raise exception 'One of the artwork files didn''t upload properly. Remove it and add it again.';
      end if;
      if not v_path = any(v_art) then v_art := v_art || v_path; end if;
    end loop;
  end if;

  loop
    v_ref := 'PS-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from public.orders where reference = v_ref);
  end loop;
  insert into public.orders (reference, user_id, order_type, card_count, audience, package, unit_price_gbp, total_gbp, design, print_name, print_company, design_notes, customer_name, email, phone, address_line1, address_line2, city, postcode, status, artwork_paths)
  values (v_ref, auth.uid(), v_type, v_count, v_aud, v_pkg, v_unit, case when v_type = 'checkout' then v_unit * v_qty end,
    p->>'design', nullif(trim(p->>'print_name'), ''), nullif(trim(p->>'print_company'), ''), nullif(trim(p->>'design_notes'), ''),
    trim(p->>'customer_name'), lower(trim(p->>'email')), nullif(trim(p->>'phone'), ''),
    trim(p->>'address_line1'), nullif(trim(p->>'address_line2'), ''), trim(p->>'city'), upper(trim(p->>'postcode')),
    case when v_type = 'checkout' then 'awaiting_payment' else 'submitted' end,
    v_art);
  return v_ref;
end; $function$;
