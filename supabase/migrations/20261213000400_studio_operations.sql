-- Studio operations: money, job details, stock and costs.
-- DRAFT: not applied. Needs the owner's OK before it runs on the database.
--
-- Adds
--   shop_settings  VAT rate, tax registration number, invoice numbering
--   bookings       payment status and amount paid, invoice number, technician,
--                  bay, check-in record (odometer, existing damage), job notes
--   payments       each deposit, payment or refund against a booking
--   stock_items    film rolls, coatings and consumables, with reorder level
--   stock_moves    stock in, and stock used on a job
--   expenses       running costs, for profit in Reports
-- Everything new is staff-only (public.is_staff()); customers see none of it.

-- ── Settings ──────────────────────────────────────────────
alter table public.shop_settings
  add column if not exists vat_rate numeric(5,2) not null default 5,
  add column if not exists tax_number text,
  add column if not exists invoice_prefix text not null default 'INV-',
  add column if not exists next_invoice_no integer not null default 1001;

-- ── Bookings: payment and job details ─────────────────────
alter table public.bookings
  add column if not exists amount_paid bigint not null default 0,
  add column if not exists payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'deposit', 'paid', 'refunded')),
  add column if not exists invoice_no text unique,
  add column if not exists technician text,
  add column if not exists bay smallint,
  add column if not exists check_in jsonb,          -- { odometer, fuel, damage: [..], notes, signed_at }
  add column if not exists notes text;

-- ── Payments ──────────────────────────────────────────────
create table if not exists public.payments (
  id bigint generated always as identity primary key,
  booking_id bigint not null references public.bookings(id) on delete cascade,
  amount bigint not null,                           -- negative for a refund
  method text not null check (method in ('cash', 'card', 'transfer', 'link', 'other')),
  kind text not null default 'payment' check (kind in ('deposit', 'payment', 'refund')),
  paid_at timestamptz not null default now(),
  note text,
  created_by uuid default auth.uid()
);
create index if not exists payments_booking_idx on public.payments(booking_id);

-- Keep bookings.amount_paid and payment_status in step with payments
create or replace function public.sync_booking_payment()
returns trigger language plpgsql security definer set search_path = public as $$
declare b_id bigint := coalesce(new.booking_id, old.booking_id);
declare paid bigint;
declare total bigint;
begin
  select coalesce(sum(amount), 0) into paid from public.payments where booking_id = b_id;
  select total_price into total from public.bookings where id = b_id;
  update public.bookings set
    amount_paid = paid,
    payment_status = case
      when paid <= 0 and exists (select 1 from public.payments where booking_id = b_id and kind = 'refund') then 'refunded'
      when paid <= 0 then 'unpaid'
      when total > 0 and paid >= total then 'paid'
      else 'deposit' end
  where id = b_id;
  return null;
end $$;
drop trigger if exists payments_sync on public.payments;
create trigger payments_sync after insert or update or delete on public.payments
  for each row execute function public.sync_booking_payment();

-- Issue the next invoice number for a booking (once)
create or replace function public.issue_invoice(p_booking_id bigint)
returns text language plpgsql security definer set search_path = public as $$
declare n integer; declare pre text; declare existing text;
begin
  if not public.is_staff() then raise exception 'staff only'; end if;
  select invoice_no into existing from public.bookings where id = p_booking_id;
  if existing is not null then return existing; end if;
  update public.shop_settings set next_invoice_no = next_invoice_no + 1
    returning next_invoice_no - 1, invoice_prefix into n, pre;
  update public.bookings set invoice_no = pre || n where id = p_booking_id;
  return pre || n;
end $$;
revoke all on function public.issue_invoice(bigint) from public;
grant execute on function public.issue_invoice(bigint) to authenticated;

-- ── Stock ─────────────────────────────────────────────────
create table if not exists public.stock_items (
  id bigint generated always as identity primary key,
  name text not null,                               -- e.g. "N-Shield Gloss 60in roll"
  brand text,
  kind text not null default 'film' check (kind in ('film', 'coating', 'tint', 'consumable')),
  unit text not null default 'm',                   -- m, ml, pcs
  on_hand numeric(12,2) not null default 0,
  reorder_level numeric(12,2) not null default 0,
  unit_cost numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.stock_moves (
  id bigint generated always as identity primary key,
  item_id bigint not null references public.stock_items(id) on delete cascade,
  booking_id bigint references public.bookings(id) on delete set null,
  qty numeric(12,2) not null,                       -- positive in, negative used
  reason text not null default 'used' check (reason in ('received', 'used', 'waste', 'count')),
  moved_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index if not exists stock_moves_item_idx on public.stock_moves(item_id);

create or replace function public.sync_stock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.stock_items set on_hand = (
    select coalesce(sum(qty), 0) from public.stock_moves where item_id = coalesce(new.item_id, old.item_id)
  ) where id = coalesce(new.item_id, old.item_id);
  return null;
end $$;
drop trigger if exists stock_moves_sync on public.stock_moves;
create trigger stock_moves_sync after insert or update or delete on public.stock_moves
  for each row execute function public.sync_stock();

-- ── Expenses ──────────────────────────────────────────────
create table if not exists public.expenses (
  id bigint generated always as identity primary key,
  spent_on date not null default current_date,
  category text not null,                           -- rent, wages, stock, utilities, marketing, other
  amount bigint not null,
  note text,
  created_at timestamptz not null default now()
);

-- ── Access: staff only ────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['payments', 'stock_items', 'stock_moves', 'expenses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists staff_all_%1$s on public.%1$s', t);
    execute format('create policy staff_all_%1$s on public.%1$s for all to authenticated
                      using (public.is_staff()) with check (public.is_staff())', t);
  end loop;
end $$;
