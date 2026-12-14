-- Payments and deposits, check-in record, and UAE tax invoice details.
--
--   shop_settings.tax_number  the studio's TRN; when set, invoices are titled
--                             "Tax Invoice" and show it
--   shop_settings.vat_rate    VAT % included in prices (null = the usual rate
--                             for the currency, e.g. 5 for AED)
--   bookings.amount_paid      sum of payments, kept in step by a trigger
--   bookings.check_in         { at, odometer, fuel, damage: [panel ids],
--                               damage_note, belongings, note }
--   payments                  each deposit, payment or refund on a booking
-- Everything new on bookings and payments is staff-only (bookings already is).

alter table public.shop_settings
  add column if not exists tax_number text,
  add column if not exists vat_rate numeric(5,2) check (vat_rate is null or (vat_rate >= 0 and vat_rate <= 50));

alter table public.bookings
  add column if not exists amount_paid bigint not null default 0,
  add column if not exists check_in jsonb;

create table if not exists public.payments (
  id bigint generated always as identity primary key,
  booking_id bigint not null references public.bookings(id) on delete cascade,
  amount bigint not null check (amount > 0),
  kind text not null default 'payment' check (kind in ('deposit', 'payment', 'refund')),
  method text not null default 'card' check (method in ('cash', 'card', 'transfer', 'link', 'other')),
  paid_at timestamptz not null default now(),
  note text,
  created_by uuid default auth.uid()
);
create index if not exists payments_booking_idx on public.payments(booking_id);

alter table public.payments enable row level security;
drop policy if exists staff_all_payments on public.payments;
create policy staff_all_payments on public.payments for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
revoke all on public.payments from anon;

-- Keep bookings.amount_paid equal to deposits + payments - refunds
create or replace function public.sync_booking_paid()
returns trigger language plpgsql security definer set search_path = public as $$
declare b_id bigint := coalesce(new.booking_id, old.booking_id);
begin
  update public.bookings set amount_paid = coalesce((
    select sum(case when kind = 'refund' then -amount else amount end)
      from public.payments where booking_id = b_id), 0)
  where id = b_id;
  if tg_op = 'UPDATE' and old.booking_id is distinct from new.booking_id then
    update public.bookings set amount_paid = coalesce((
      select sum(case when kind = 'refund' then -amount else amount end)
        from public.payments where booking_id = old.booking_id), 0)
    where id = old.booking_id;
  end if;
  return null;
end $$;
revoke all on function public.sync_booking_paid() from public, anon, authenticated;

drop trigger if exists payments_sync on public.payments;
create trigger payments_sync after insert or update or delete on public.payments
  for each row execute function public.sync_booking_paid();
