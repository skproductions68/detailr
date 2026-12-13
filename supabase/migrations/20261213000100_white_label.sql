-- Phase 1: white-label core
-- All studio identity lives in the single shop_settings row; packages,
-- panels and stages gain the fields a multi-service studio needs.
-- Run AFTER 20261213000000_security_lockdown.sql.

begin;

-- ── Studio identity (one row) ──────────────────────────────
alter table public.shop_settings
  add column if not exists logo_url          text  not null default '',
  add column if not exists theme             jsonb not null default '{}'::jsonb,
  add column if not exists locale            text  not null default 'en',
  add column if not exists timezone          text  not null default 'UTC',
  add column if not exists whatsapp          text  not null default '',
  add column if not exists address_label     text  not null default '',
  add column if not exists google_review_url text  not null default '',
  add column if not exists promo             jsonb,          -- { title, items: [{label, price}], valid_until }
  add column if not exists size_labels       jsonb,          -- optional display order of size classes
  add column if not exists demo_notice       text;           -- slim banner, e.g. "Demo prepared for …"
alter table public.shop_settings alter column shop_name set default 'Your Studio';
alter table public.shop_settings alter column tagline   set default 'Paint protection, ceramic and detailing';
alter table public.shop_settings alter column city      set default '';

-- ── Packages: categories, per-size prices, on-request pricing ──
alter table public.packages
  add column if not exists category         text    not null default 'PPF',
  add column if not exists price_on_request boolean not null default false,
  add column if not exists size_prices      jsonb   not null default '{}'::jsonb,  -- {"Sedan":149,"SUV":199}
  add column if not exists duration         text,
  add column if not exists panel_select     boolean not null default true,         -- customer picks PPF panels
  add column if not exists description      text;
alter table public.packages alter column brand drop not null;  -- services like tint or detailing have no film brand

-- ── Panels: display label + which 3D mesh they light up ──────
alter table public.panels
  add column if not exists label   text,
  add column if not exists mesh_id text;   -- Car3D mesh id; null = chip only
alter table public.panels alter column svg_path drop not null;
update public.panels set mesh_id = id where mesh_id is null
  and id in ('Bonnet','Roof','Trunk','Spoiler','Front Fenders','All Doors',
             'Rear Fenders','Pillar','Headlights','Taillights','Side Mirrors');

-- ── Stages: customer-facing explanation ───────────────────
alter table public.stages add column if not exists description text;

-- ── Bookings: colour + completion time (for the warranty card) ──
alter table public.bookings
  add column if not exists vehicle_color text,
  add column if not exists completed_at  timestamptz;

-- ── Pricing used by create_booking (mirrors src/pricing.js) ──
create or replace function public.package_price(p_pkg public.packages, p_size text, p_mults jsonb)
returns numeric language sql immutable
as $$
  select case
    when p_pkg.price_on_request then null
    when p_pkg.size_prices ? p_size then (p_pkg.size_prices ->> p_size)::numeric
    else p_pkg.base_price * coalesce((p_mults ->> p_size)::numeric, 1)
  end
$$;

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
  v_price    numeric;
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

  perform pg_advisory_xact_lock(hashtext('booking:' || p_booking_date::text));
  if (select count(*) from public.bookings where booking_date = p_booking_date)
       >= coalesce(v_settings.bay_limit, 6) then
    raise exception 'That date is fully booked';
  end if;

  v_price := public.package_price(v_pkg, p_vehicle_size, v_settings.size_multipliers);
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
    case when v_pkg.panel_select then coalesce(p_panels, '[]') else '[]'::jsonb end,
    coalesce(p_addons, '[]'), p_booking_date,
    coalesce(v_stage, 'Booked'),
    coalesce(v_pkg.credits, '{}'::jsonb),
    -- price on request: store add-ons only; the studio quotes the rest
    round(coalesce(v_price, 0) + v_addons)
  ) returning * into v_row;

  return v_row;
end $$;

revoke all on function public.create_booking(text,text,text,text,text,text,text,text,jsonb,jsonb,date) from public;
grant execute on function public.create_booking(text,text,text,text,text,text,text,text,jsonb,jsonb,date) to anon, authenticated;

-- Tracking also returns colour, completion time and the add-ons (for the warranty card)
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
    'vehicle_color', b.vehicle_color,
    'package_id',    b.package_id,
    'addons',        b.addons,
    'status',        b.status,
    'booking_date',  b.booking_date,
    'completed_at',  b.completed_at,
    'first_name',    split_part(b.customer_name, ' ', 1),
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'stage', p.stage, 'url', p.url, 'caption', p.caption, 'created_at', p.created_at)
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

-- Stamp completion when a booking reaches a final stage
create or replace function public.stamp_completed()
returns trigger language plpgsql
as $$
begin
  if new.status is distinct from old.status
     and exists (select 1 from public.stages where name = new.status and is_final) then
    new.completed_at := coalesce(new.completed_at, now());
  end if;
  return new;
end $$;

drop trigger if exists bookings_stamp_completed on public.bookings;
create trigger bookings_stamp_completed before update on public.bookings
  for each row execute function public.stamp_completed();

commit;
