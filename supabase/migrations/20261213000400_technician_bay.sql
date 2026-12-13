-- Technician and bay tracking.
-- Lets the studio see which car is in which bay, who is working on it,
-- and how many cars are in the building and in process right now.
--
--   bookings.technician   who is working on the car (free text, staff only)
--   bookings.bay          which bay the car is in (1..shop_settings.bays)
--   shop_settings.bays    how many working bays the studio has. Separate from
--                         bay_limit, which caps bookings per day.
-- bookings is already staff-only, so the new columns are too.

alter table public.bookings
  add column if not exists technician text,
  add column if not exists bay smallint check (bay is null or bay > 0);

alter table public.shop_settings
  add column if not exists bays smallint not null default 4 check (bays between 1 and 50);
