-- Abuse hardening for the public site.
-- 1. Rate limits: guessing the 4 phone digits for a known plate, and filling
--    the calendar with fake bookings.
-- 2. The car's size (which sets the price) comes from the catalogue, not the browser.
-- 3. No negative prices, whatever a screen or script sends.
-- 4. The storage buckets only accept photos and videos, up to a size.

begin;

-- ── Rate limits ────────────────────────────────────────────
-- Private table: RLS on with no policies, no grants. Only the definer
-- functions below touch it. Visitor addresses are stored hashed, for a day.
create table if not exists public.rate_hits (
  id     bigint generated always as identity primary key,
  bucket text not null,
  at     timestamptz not null default now()
);
create index if not exists rate_hits_bucket_idx on public.rate_hits (bucket, at);
create index if not exists rate_hits_at_idx on public.rate_hits (at);
alter table public.rate_hits enable row level security;
revoke all on public.rate_hits from public, anon, authenticated;

create or replace function public.caller_key()
returns text language plpgsql stable set search_path = public
as $$
declare h jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
begin
  return md5(coalesce(h ->> 'cf-connecting-ip', trim(split_part(h ->> 'x-forwarded-for', ',', 1)), 'unknown'));
end $$;

create or replace function public.rate_count(p_bucket text, p_window interval)
returns bigint language sql stable security definer set search_path = public
as $$ select count(*) from public.rate_hits where bucket = p_bucket and at > now() - p_window $$;

create or replace function public.rate_hit(p_bucket text)
returns void language plpgsql security definer set search_path = public
as $$
begin
  delete from public.rate_hits where at < now() - interval '1 day';
  insert into public.rate_hits (bucket) values (p_bucket);
end $$;

revoke all on function public.caller_key() from public, anon, authenticated;
revoke all on function public.rate_count(text, interval) from public, anon, authenticated;
revoke all on function public.rate_hit(text) from public, anon, authenticated;

-- ── Tracking: only failed lookups count, so a customer watching their car
--    is never blocked. 10 misses per visitor per 15 minutes, 30 per plate per hour.
create or replace function public.track_booking(p_plate text, p_phone_last4 text)
returns jsonb
language plpgsql volatile security definer set search_path = public
as $$
declare
  v_who   text := 'track:' || public.caller_key();
  v_plate text := 'plate:' || md5(public.clean_plate(left(p_plate, 40)));
  v_out   jsonb;
begin
  if public.rate_count(v_who, interval '15 minutes') >= 10
     or public.rate_count(v_plate, interval '1 hour') >= 30 then
    raise exception 'Too many tries. Please wait and try again.';
  end if;

  select jsonb_build_object(
    'id',            b.id,
    'vehicle_make',  b.vehicle_make,
    'vehicle_model', b.vehicle_model,
    'vehicle_year',  b.vehicle_year,
    'vehicle_reg',   b.vehicle_reg,
    'vehicle_color', b.vehicle_color,
    'package_id',    b.package_id,
    'extra_packages', b.extra_packages,
    'addons',        b.addons,
    'status',        b.status,
    'booking_date',  b.booking_date,
    'completed_at',  b.completed_at,
    'first_name',    split_part(b.customer_name, ' ', 1),
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'stage', p.stage, 'url', p.url, 'caption', p.caption, 'created_at', p.created_at)
                       order by p.created_at)
        from public.booking_photos p where p.booking_id = b.id), '[]'::jsonb)
  ) into v_out
  from public.bookings b
  where public.clean_plate(b.vehicle_reg) = public.clean_plate(p_plate)
    and length(regexp_replace(coalesce(p_phone_last4, ''), '\D', '', 'g')) = 4
    and public.digits_last4(b.customer_phone) = regexp_replace(p_phone_last4, '\D', '', 'g')
  order by b.created_at desc
  limit 1;

  if v_out is null then
    perform public.rate_hit(v_who);
    perform public.rate_hit(v_plate);
  end if;
  return v_out;
end $$;

revoke all on function public.track_booking(text, text) from public;
grant execute on function public.track_booking(text, text) to anon, authenticated;

-- ── Booking: 5 an hour per visitor and 3 a day per phone (staff exempt),
--    and the size comes from the catalogue when the car is in it.
create or replace function public.create_booking(
  p_customer_name text, p_customer_phone text, p_vehicle_make text, p_vehicle_model text,
  p_vehicle_year text, p_vehicle_reg text, p_vehicle_size text, p_package_id text,
  p_panels jsonb, p_addons jsonb, p_booking_date date,
  p_extra_packages jsonb default '[]'::jsonb
)
returns public.bookings
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_pkg      public.packages;
  v_extra    public.packages;
  v_settings public.shop_settings;
  v_extras   jsonb := '[]'::jsonb;
  v_size     text;
  v_price    numeric;
  v_addons   numeric;
  v_panels   boolean;
  v_credits  jsonb;
  v_stage    text;
  v_row      public.bookings;
  v_id       text;
  v_who      text := 'book:' || public.caller_key();
  v_phone    text := 'phone:' || md5(regexp_replace(coalesce(p_customer_phone, ''), '\D', '', 'g'));
begin
  if coalesce(trim(p_customer_name), '') = '' or length(p_customer_name) > 100 then
    raise exception 'Please enter your name';
  end if;
  if length(regexp_replace(coalesce(p_customer_phone, ''), '\D', '', 'g')) not between 7 and 15
     or length(p_customer_phone) > 40 then
    raise exception 'Please enter a valid phone number';
  end if;
  if coalesce(public.clean_plate(p_vehicle_reg), '') = '' or length(p_vehicle_reg) > 20 then
    raise exception 'Please enter your registration plate';
  end if;
  if p_booking_date is null or p_booking_date < current_date or p_booking_date > current_date + 365 then
    raise exception 'Please choose a valid date';
  end if;
  if jsonb_typeof(coalesce(p_panels, '[]')) <> 'array' or jsonb_typeof(coalesce(p_addons, '[]')) <> 'array'
     or jsonb_typeof(coalesce(p_extra_packages, '[]')) <> 'array'
     or jsonb_array_length(coalesce(p_panels, '[]')) > 50 or jsonb_array_length(coalesce(p_addons, '[]')) > 50
     or jsonb_array_length(coalesce(p_extra_packages, '[]')) > 15
     or length(coalesce(p_panels, '[]')::text) > 4000 then
    raise exception 'Invalid selection';
  end if;

  if not public.is_staff() and (
       public.rate_count(v_who, interval '1 hour') >= 5
       or public.rate_count(v_phone, interval '1 day') >= 3) then
    raise exception 'Too many bookings. Please wait and try again.';
  end if;

  select * into v_pkg from public.packages where id = p_package_id;
  if not found then raise exception 'Unknown package'; end if;

  select * into v_settings from public.shop_settings where id = 1;

  select v.size into v_size from public.vehicles v
   where lower(v.make) = lower(trim(p_vehicle_make)) and lower(v.model) = lower(trim(p_vehicle_model))
   limit 1;
  v_size := coalesce(v_size, p_vehicle_size);
  if v_size is null or not coalesce(v_settings.size_multipliers ? v_size, false) then
    raise exception 'Please choose your vehicle size';
  end if;

  perform pg_advisory_xact_lock(hashtext('booking:' || p_booking_date::text));
  if (select count(*) from public.bookings where booking_date = p_booking_date)
       >= coalesce(v_settings.bay_limit, 6) then
    raise exception 'That date is fully booked';
  end if;

  v_price   := coalesce(public.package_price(v_pkg, v_size, v_settings.size_multipliers), 0);
  v_panels  := coalesce(v_pkg.panel_select, false);
  v_credits := coalesce(v_pkg.credits, '{}'::jsonb);

  for v_id in select distinct jsonb_array_elements_text(coalesce(p_extra_packages, '[]')) loop
    continue when v_id = p_package_id;
    select * into v_extra from public.packages where id = v_id;
    if not found then raise exception 'Unknown package'; end if;
    v_extras  := v_extras || to_jsonb(v_id);
    v_price   := v_price + coalesce(public.package_price(v_extra, v_size, v_settings.size_multipliers), 0);
    v_panels  := v_panels or coalesce(v_extra.panel_select, false);
    v_credits := coalesce(v_extra.credits, '{}'::jsonb) || v_credits;
  end loop;

  select coalesce(sum(a.price), 0) into v_addons
    from public.addons a
   where a.id in (select jsonb_array_elements_text(coalesce(p_addons, '[]')));
  select name into v_stage from public.stages
   where not coalesce(is_final, false) order by sort_order limit 1;

  insert into public.bookings (
    customer_name, customer_phone, vehicle_make, vehicle_model, vehicle_year,
    vehicle_reg, vehicle_size, package_id, extra_packages, panels, addons, booking_date,
    status, credits, total_price
  ) values (
    trim(p_customer_name), trim(p_customer_phone), left(p_vehicle_make, 60), left(p_vehicle_model, 60),
    left(p_vehicle_year, 4), upper(trim(p_vehicle_reg)), v_size, p_package_id, v_extras,
    case when v_panels then coalesce(p_panels, '[]') else '[]'::jsonb end,
    coalesce(p_addons, '[]'), p_booking_date,
    coalesce(v_stage, 'Booked'),
    v_credits,
    greatest(0, round(v_price + v_addons))
  ) returning * into v_row;

  perform public.rate_hit(v_who);
  perform public.rate_hit(v_phone);
  return v_row;
end $function$;

revoke all on function public.create_booking(text,text,text,text,text,text,text,text,jsonb,jsonb,date,jsonb) from public;
grant execute on function public.create_booking(text,text,text,text,text,text,text,text,jsonb,jsonb,date,jsonb) to anon, authenticated;

-- ── Prices can't go below zero ─────────────────────────────
alter table public.packages drop constraint if exists packages_price_not_negative;
alter table public.packages add constraint packages_price_not_negative check (base_price >= 0);
alter table public.addons drop constraint if exists addons_price_not_negative;
alter table public.addons add constraint addons_price_not_negative check (price >= 0);
alter table public.bookings drop constraint if exists bookings_total_not_negative;
alter table public.bookings add constraint bookings_total_not_negative check (total_price >= 0);

-- ── Uploads: photos and videos only ────────────────────────
update storage.buckets set
  file_size_limit = 52428800, -- 50 MB
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic','image/heif','video/mp4','video/quicktime','video/webm']
where id = 'stage-photos';
update storage.buckets set
  file_size_limit = 2097152, -- 2 MB
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/svg+xml','image/x-icon','image/vnd.microsoft.icon']
where id = 'studio-assets';

commit;
