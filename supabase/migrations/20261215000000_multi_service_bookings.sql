-- One booking can hold several services (PPF + tint + ceramic + detailing …).
-- package_id stays the first service, so older screens keep working; the rest
-- go in extra_packages. create_booking() prices every service server-side.

alter table public.bookings
  add column if not exists extra_packages jsonb not null default '[]'::jsonb;

drop function if exists public.create_booking(text,text,text,text,text,text,text,text,jsonb,jsonb,date);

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
  v_price    numeric;
  v_addons   numeric;
  v_panels   boolean;
  v_credits  jsonb;
  v_stage    text;
  v_row      public.bookings;
  v_id       text;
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
     or jsonb_typeof(coalesce(p_extra_packages, '[]')) <> 'array'
     or jsonb_array_length(coalesce(p_panels, '[]')) > 50 or jsonb_array_length(coalesce(p_addons, '[]')) > 50
     or jsonb_array_length(coalesce(p_extra_packages, '[]')) > 15 then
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

  v_price   := coalesce(public.package_price(v_pkg, p_vehicle_size, v_settings.size_multipliers), 0);
  v_panels  := coalesce(v_pkg.panel_select, false);
  v_credits := coalesce(v_pkg.credits, '{}'::jsonb);

  for v_id in select distinct jsonb_array_elements_text(coalesce(p_extra_packages, '[]')) loop
    continue when v_id = p_package_id;
    select * into v_extra from public.packages where id = v_id;
    if not found then raise exception 'Unknown package'; end if;
    v_extras  := v_extras || to_jsonb(v_id);
    v_price   := v_price + coalesce(public.package_price(v_extra, p_vehicle_size, v_settings.size_multipliers), 0);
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
    left(p_vehicle_year, 4), upper(trim(p_vehicle_reg)), p_vehicle_size, p_package_id, v_extras,
    case when v_panels then coalesce(p_panels, '[]') else '[]'::jsonb end,
    coalesce(p_addons, '[]'), p_booking_date,
    coalesce(v_stage, 'Booked'),
    v_credits,
    round(v_price + v_addons)
  ) returning * into v_row;

  return v_row;
end $function$;

revoke all on function public.create_booking(text,text,text,text,text,text,text,text,jsonb,jsonb,date,jsonb) from public;
grant execute on function public.create_booking(text,text,text,text,text,text,text,text,jsonb,jsonb,date,jsonb) to anon, authenticated;

-- Tracking shows every service on the booking.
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
  )
  from public.bookings b
  where public.clean_plate(b.vehicle_reg) = public.clean_plate(p_plate)
    and length(regexp_replace(coalesce(p_phone_last4, ''), '\D', '', 'g')) = 4
    and public.digits_last4(b.customer_phone) = regexp_replace(p_phone_last4, '\D', '', 'g')
  order by b.created_at desc
  limit 1
$$;

