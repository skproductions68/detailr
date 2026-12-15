-- New-booking alerts.
-- * shop_private: staff-only settings that must never be readable by the
--   public site (shop_settings is). Holds the WhatsApp numbers that get a
--   message when a customer books.
-- * bookings.alert_sent_at: stamped by the server (api/booking-alert) when the
--   WhatsApp alert goes out, so each booking is announced at most once.

create table if not exists public.shop_private (
  id int primary key default 1 check (id = 1),
  alert_whatsapp text[] not null default '{}',
  updated_at timestamptz not null default now()
);
insert into public.shop_private (id) values (1) on conflict (id) do nothing;

alter table public.shop_private enable row level security;
revoke all on public.shop_private from anon, authenticated;
grant select, update on public.shop_private to authenticated;

drop policy if exists staff_read_shop_private on public.shop_private;
create policy staff_read_shop_private on public.shop_private
  for select to authenticated using (public.is_staff());

drop policy if exists staff_update_shop_private on public.shop_private;
create policy staff_update_shop_private on public.shop_private
  for update to authenticated using (public.is_staff()) with check (public.is_staff());

alter table public.bookings add column if not exists alert_sent_at timestamptz;
