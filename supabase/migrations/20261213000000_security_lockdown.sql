-- Security lockdown (v2, pre-Phase 1)
--
-- Before: anyone holding the public anon key could read every booking (names,
-- phones), list every stage photo, read shop_settings.admin_password, and ANY
-- signed-up auth user could edit the catalogue and bookings.
--
-- After:
--   * Staff = rows in public.staff. Only staff can read or change bookings,
--     photos, catalogue and settings.
--   * Customers book through create_booking() (price and bay limit are
--     computed server-side) and track through track_booking(plate, phone last 4),
--     which returns only that booking and its photos.
--   * Booking capacity is exposed as full_dates() only, never as rows.
--   * admin_password is dropped (it was unused; auth is Supabase Auth).
--
-- Every existing auth user is enrolled as staff. Review that list before
-- applying to a project that has accounts which should NOT be staff.

begin;

-- ── Staff ──────────────────────────────────────────────────
create table if not exists public.staff (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.staff enable row level security;

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;

revoke all on function public.is_staff() from public;
grant execute on function public.is_staff() to anon, authenticated;

drop policy if exists staff_read_self on public.staff;
create policy staff_read_self on public.staff
  for select to authenticated using (user_id = auth.uid());

insert into public.staff (user_id) select id from auth.users
on conflict do nothing;

-- ── Catalogue tables: public read, staff write ─────────────
do $$
declare t text;
begin
  foreach t in array array['packages','addons','vehicles','panels','stages'] loop
    execute format('drop policy if exists auth_insert_%1$s on public.%1$s', t);
    execute format('drop policy if exists auth_update_%1$s on public.%1$s', t);
    execute format('drop policy if exists auth_delete_%1$s on public.%1$s', t);
    execute format('drop policy if exists staff_write_%1$s on public.%1$s', t);
    execute format(
      'create policy staff_write_%1$s on public.%1$s for all to authenticated
         using (public.is_staff()) with check (public.is_staff())', t);
  end loop;
end $$;

-- ── Shop settings ──────────────────────────────────────────
alter table public.shop_settings drop column if exists admin_password;
drop policy if exists auth_update_shop_settings on public.shop_settings;
drop policy if exists staff_update_shop_settings on public.shop_settings;
create policy staff_update_shop_settings on public.shop_settings
  for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- ── Bookings: staff only ───────────────────────────────────
drop policy if exists public_read_bookings   on public.bookings;
drop policy if exists public_insert_bookings on public.bookings;
drop policy if exists auth_update_bookings   on public.bookings;
drop policy if exists auth_delete_bookings   on public.bookings;
drop policy if exists staff_all_bookings     on public.bookings;
create policy staff_all_bookings on public.bookings
  for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- ── Booking photos: staff only (customers get them via track_booking) ──
drop policy if exists public_read_booking_photos on public.booking_photos;
drop policy if exists auth_insert_booking_photos on public.booking_photos;
drop policy if exists auth_delete_booking_photos on public.booking_photos;
drop policy if exists staff_all_booking_photos   on public.booking_photos;
create policy staff_all_booking_photos on public.booking_photos
  for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- ── Storage: the bucket stays public so photo URLs still load, but anon can
--    no longer LIST the bucket, and only staff can upload or delete. ──
drop policy if exists public_read_stage_photos on storage.objects;
drop policy if exists auth_upload_stage_photos on storage.objects;
drop policy if exists auth_delete_stage_photos on storage.objects;
drop policy if exists staff_all_stage_photos   on storage.objects;
create policy staff_all_stage_photos on storage.objects
  for all to authenticated
  using (bucket_id = 'stage-photos' and public.is_staff())
  with check (bucket_id = 'stage-photos' and public.is_staff());

-- ── Helpers ────────────────────────────────────────────────
create or replace function public.clean_plate(p text)
returns text language sql immutable
as $$ select upper(regexp_replace(coalesce(p, ''), '[\s-]', '', 'g')) $$;

create or replace function public.digits_last4(p text)
returns text language sql immutable
as $$ select right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 4) $$;

-- ── create_booking: the only way the public can add a booking ──
create or replace function public.create_booking(
  p_customer_name  text,
  p_customer_phone text,
  p_vehicle_make   text,
  p_vehicle_model  text,
  p_vehicle_year   text,
  p_vehicle_reg    text,
  p_vehicle_size   text,
  p_package_id     text,
  p_panels         jsonb,
  p_addons         jsonb,
  p_booking_date   date
)
returns public.bookings
language plpgsql security definer set search_path = public
as $$
declare
  v_pkg      public.packages;
  v_settings public.shop_settings;
  v_mult     numeric;
  v_addons   numeric;
  v_stage    text;
  v_row      public.bookings;
begin
  if coalesce(trim(p_customer_name), '') = '' or length(p_customer_name) > 100 then
    raise exception 'Please enter your name';
  end if;
  if length(regexp_replace(coalesce(p_customer_phone, ''), '\D', '', 'g')) not between 7 and 15 then
    raise exception 'Please enter a valid phone number';
  end if;
  if coalesce(public.clean_plate(p_vehicle_reg), '') = '' or length(p_vehicle_reg) > 20 then
    raise exception 'Please enter your registration plate';
  end if;
  if p_booking_date is null or p_booking_date < current_date or p_booking_date > current_date + 365 then
    raise exception 'Please choose a valid date';
  end if;
  if jsonb_typeof(coalesce(p_panels, '[]')) <> 'array' or jsonb_typeof(coalesce(p_addons, '[]')) <> 'array'
     or jsonb_array_length(coalesce(p_panels, '[]')) > 50 or jsonb_array_length(coalesce(p_addons, '[]')) > 50 then
    raise exception 'Invalid selection';
  end if;

  select * into v_pkg from public.packages where id = p_package_id;
  if not found then raise exception 'Unknown package'; end if;

  select * into v_settings from public.shop_settings where id = 1;

  -- Serialise bookings per date so two customers can't both take the last bay
  perform pg_advisory_xact_lock(hashtext('booking:' || p_booking_date::text));
  if (select count(*) from public.bookings where booking_date = p_booking_date)
       >= coalesce(v_settings.bay_limit, 6) then
    raise exception 'That date is fully booked';
  end if;

  v_mult := coalesce((v_settings.size_multipliers ->> p_vehicle_size)::numeric, 1);
  select coalesce(sum(a.price), 0) into v_addons
    from public.addons a
   where a.id in (select jsonb_array_elements_text(coalesce(p_addons, '[]')));
  select name into v_stage from public.stages
   where not coalesce(is_final, false) order by sort_order limit 1;

  insert into public.bookings (
    customer_name, customer_phone, vehicle_make, vehicle_model, vehicle_year,
    vehicle_reg, vehicle_size, package_id, panels, addons, booking_date,
    status, credits, total_price
  ) values (
    trim(p_customer_name), trim(p_customer_phone), left(p_vehicle_make, 60), left(p_vehicle_model, 60),
    left(p_vehicle_year, 4), upper(trim(p_vehicle_reg)), p_vehicle_size, p_package_id,
    coalesce(p_panels, '[]'), coalesce(p_addons, '[]'), p_booking_date,
    coalesce(v_stage, 'Decontamination'),
    coalesce(v_pkg.credits, '{"wash":0,"towel":0,"shampoo":0}'),
    round(v_pkg.base_price * v_mult + v_addons)
  ) returning * into v_row;

  return v_row;  -- only ever the caller's own new booking
end $$;

revoke all on function public.create_booking(text,text,text,text,text,text,text,text,jsonb,jsonb,date) from public;
grant execute on function public.create_booking(text,text,text,text,text,text,text,text,jsonb,jsonb,date) to anon, authenticated;

-- ── track_booking: plate + last 4 digits of the phone used to book ──
create or replace function public.track_booking(p_plate text, p_phone_last4 text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'id',            b.id,
    'vehicle_make',  b.vehicle_make,
    'vehicle_model', b.vehicle_model,
    'vehicle_year',  b.vehicle_year,
    'vehicle_reg',   b.vehicle_reg,
    'package_id',    b.package_id,
    'status',        b.status,
    'booking_date',  b.booking_date,
    'first_name',    split_part(b.customer_name, ' ', 1),
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'stage', p.stage, 'url', p.url, 'caption', p.caption)
                       order by p.created_at)
        from public.booking_photos p where p.booking_id = b.id), '[]'::jsonb)
  )
  from public.bookings b
  where public.clean_plate(b.vehicle_reg) = public.clean_plate(p_plate)
    and length(regexp_replace(coalesce(p_phone_last4, ''), '\D', '', 'g')) = 4
    and public.digits_last4(b.customer_phone) = regexp_replace(p_phone_last4, '\D', '', 'g')
  order by b.created_at desc
  limit 1
$$;

revoke all on function public.track_booking(text, text) from public;
grant execute on function public.track_booking(text, text) to anon, authenticated;

-- ── full_dates: which upcoming dates are at the bay limit ──
create or replace function public.full_dates()
returns setof date
language sql stable security definer set search_path = public
as $$
  select b.booking_date
    from public.bookings b
   where b.booking_date >= current_date
   group by b.booking_date
  having count(*) >= coalesce((select bay_limit from public.shop_settings where id = 1), 6)
$$;

revoke all on function public.full_dates() from public;
grant execute on function public.full_dates() to anon, authenticated;

commit;
